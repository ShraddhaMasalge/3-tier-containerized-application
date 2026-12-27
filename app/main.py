from __future__ import annotations

import base64
import io
import json
import logging
import os
import shutil
from contextvars import ContextVar
from typing import List, Optional
from urllib.parse import quote

from dotenv import load_dotenv
from botocore.exceptions import ClientError
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from app import converters, document_store, intelligence, pdf_ops, profile_store
from app.auth import auth_is_configured, cognito_settings, verify_access_token

load_dotenv()

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "50"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
MAX_REQUEST_UPLOAD_MB = int(os.getenv("MAX_REQUEST_UPLOAD_MB", str(MAX_UPLOAD_MB)))
MAX_REQUEST_UPLOAD_BYTES = MAX_REQUEST_UPLOAD_MB * 1024 * 1024
_request_upload_bytes: ContextVar[int] = ContextVar("request_upload_bytes", default=0)
logger = logging.getLogger("pdf_studio")
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip() and o.strip() != "*"]

STATIC_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "static")

app = FastAPI(
    title="PDF Studio API",
    version="1.0.0",
    description="Interactive all-in-one PDF platform built for EC2 deployment.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Report", "Content-Disposition"],
)


@app.middleware("http")
async def request_safety_limits(request, call_next):
    """Apply an early request-size check and keep upload accounting request-local."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_REQUEST_UPLOAD_BYTES + 1024 * 1024:
                return JSONResponse(status_code=413, content={"detail": "Request exceeds the upload limit."})
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})
    token = _request_upload_bytes.set(0)
    try:
        if request.url.path.startswith("/api/") and request.url.path not in {"/api/health", "/api/config"}:
            if not auth_is_configured():
                return JSONResponse(status_code=503, content={"detail": "Sign-in is not configured yet."})
            authorization = request.headers.get("authorization", "")
            scheme, _, bearer = authorization.partition(" ")
            if scheme.lower() != "bearer" or not bearer:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Sign in to continue."},
                    headers={"WWW-Authenticate": "Bearer"},
                )
            try:
                claims = await verify_access_token(bearer)
            except ValueError:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Your session is invalid or expired. Sign in again."},
                    headers={"WWW-Authenticate": "Bearer"},
                )
            request.state.user_id = claims["sub"]
            request.state.user_email = claims.get("email", "")
            request.state.access_token = bearer
        return await call_next(request)
    finally:
        _request_upload_bytes.reset(token)


def _processing_error(exc: Exception, context: str = "Document processing failed") -> HTTPException:
    logger.warning("%s (%s)", context, type(exc).__name__, exc_info=True)
    return HTTPException(status_code=400, detail=f"{context}. Check the input and try again.")


def _service_error(exc: Exception, context: str) -> HTTPException:
    logger.error("%s (%s)", context, type(exc).__name__, exc_info=True)
    return HTTPException(status_code=503, detail=f"{context}. Please try again later.")


async def _read_upload(upload: UploadFile) -> bytes:
    """Read an uploaded file in bounded chunks to avoid unbounded memory growth."""
    chunks = []
    total = 0
    while True:
        chunk = await upload.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the {MAX_UPLOAD_MB} MB upload limit.",
            )
        request_total = _request_upload_bytes.get() + len(chunk)
        if request_total > MAX_REQUEST_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Combined uploads exceed the {MAX_REQUEST_UPLOAD_MB} MB request limit.",
            )
        _request_upload_bytes.set(request_total)
        chunks.append(chunk)
    if total == 0:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    return b"".join(chunks)


def _file_response(
    content: bytes,
    filename: str,
    media_type: str = "application/pdf",
    report: Optional[dict] = None,
) -> Response:
    # Strip path components and header control characters from client-derived names.
    filename = os.path.basename(filename or "download")
    filename = filename.replace("\r", "").replace("\n", "").replace('"', "'")
    safe_name = quote(filename)
    ascii_name = filename.encode("ascii", "ignore").decode("ascii") or "download"
    headers = {
        "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{safe_name}"
    }
    if report is not None:
        headers["X-Report"] = json.dumps(report)
    return Response(content=content, media_type=media_type, headers=headers)


# ---------------------------------------------------------------------------
# Health & Sample
# ---------------------------------------------------------------------------

@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "max_upload_mb": MAX_UPLOAD_MB,
        "capabilities": {
            "libreoffice": bool(shutil.which("libreoffice") or shutil.which("soffice")),
            "qpdf": bool(shutil.which("qpdf")),
            "ai_gemini": bool(os.getenv("GEMINI_API_KEY", "").strip()),
            "ai_openai": bool(os.getenv("OPENAI_API_KEY", "").strip()),
        },
    }


@app.get("/api/config")
async def public_config():
    settings = cognito_settings()
    return {
        "authentication_enabled": auth_is_configured(),
        "cognito_region": settings["region"],
        "cognito_client_id": settings["client_id"],
        "cognito_domain": settings["domain"],
        "document_retention_days": int(os.getenv("DOCUMENT_RETENTION_DAYS", "7")),
    }


@app.get("/api/documents")
async def list_user_documents(request: Request, include_all: bool = False):
    try:
        documents = await run_in_threadpool(
            document_store.list_documents, request.state.user_id, None if include_all else 8
        )
        return {"documents": documents}
    except Exception as exc:
        raise _service_error(exc, "Document history is unavailable")


class ProfileUpdate(BaseModel):
    name: str
    email: str


class PasswordUpdate(BaseModel):
    current_password: str
    new_password: str


class EmailVerification(BaseModel):
    code: str


def _cognito_profile(access_token: str) -> dict:
    import boto3

    region = cognito_settings()["region"]
    client = boto3.client("cognito-idp", region_name=region)
    result = client.get_user(AccessToken=access_token)
    attrs = {item["Name"]: item["Value"] for item in result.get("UserAttributes", [])}
    email = attrs.get("email", "")
    return {
        "username": result.get("Username") or email,
        "name": attrs.get("name", "").strip() or email.partition("@")[0],
        "email": email,
    }


def _profile_data(access_token: str, user_id: str) -> dict:
    profile = _cognito_profile(access_token)
    picture = profile_store.get_picture(user_id)
    profile["picture"] = f"data:image/jpeg;base64,{base64.b64encode(picture).decode('ascii')}" if picture else ""
    return profile


@app.get("/api/profile")
async def get_profile(request: Request):
    try:
        return await run_in_threadpool(_profile_data, request.state.access_token, request.state.user_id)
    except Exception as exc:
        raise _service_error(exc, "Profile could not be loaded")


@app.put("/api/profile")
async def update_profile(payload: ProfileUpdate, request: Request):
    name = payload.name.strip()
    email = payload.email.strip()
    if not name or len(name) > 120:
        raise HTTPException(status_code=400, detail="Display name must be 1 to 120 characters.")
    if len(email) > 254 or "@" not in email:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    try:
        def update():
            import boto3

            client = boto3.client("cognito-idp", region_name=cognito_settings()["region"])
            current_email = _cognito_profile(request.state.access_token).get("email", "")
            attrs = [{"Name": "name", "Value": name}, {"Name": "email", "Value": email}]
            update_result = client.update_user_attributes(AccessToken=request.state.access_token, UserAttributes=attrs)
            profile = _profile_data(request.state.access_token, request.state.user_id)
            profile["email_verification_pending"] = bool(update_result.get("CodeDeliveryDetails")) and current_email != email
            return profile

        return await run_in_threadpool(update)
    except Exception as exc:
        raise _service_error(exc, "Profile could not be updated")


@app.post("/api/profile/picture")
async def update_profile_picture(request: Request, file: UploadFile = File(...)):
    data = await file.read(3 * 1024 * 1024 + 1)
    if not data or len(data) > 3 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Choose an image smaller than 3 MB.")

    def process_picture():
        from PIL import Image, ImageOps, UnidentifiedImageError

        try:
            with Image.open(io.BytesIO(data)) as source:
                if source.format not in {"JPEG", "PNG", "WEBP"}:
                    raise ValueError("Choose a JPG, PNG, or WEBP image.")
                image = ImageOps.exif_transpose(source).convert("RGB")
                image.thumbnail((512, 512))
                output = io.BytesIO()
                image.save(output, format="JPEG", quality=86, optimize=True)
                content = output.getvalue()
        except Image.DecompressionBombError as exc:
            raise ValueError("Choose an image with smaller dimensions.") from exc
        except (UnidentifiedImageError, OSError) as exc:
            raise ValueError("That file could not be opened as an image.") from exc
        profile_store.save_picture(request.state.user_id, content)
        return f"data:image/jpeg;base64,{base64.b64encode(content).decode('ascii')}"

    try:
        picture = await run_in_threadpool(process_picture)
        return {"picture": picture}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise _service_error(exc, "Profile picture could not be saved")


@app.post("/api/profile/verify-email")
async def verify_profile_email(payload: EmailVerification, request: Request):
    code = payload.code.strip()
    if not code or len(code) > 32:
        raise HTTPException(status_code=400, detail="Enter the confirmation code from your email.")

    def verify():
        import boto3

        client = boto3.client("cognito-idp", region_name=cognito_settings()["region"])
        client.verify_user_attribute(AccessToken=request.state.access_token, AttributeName="email", Code=code)
        return _profile_data(request.state.access_token, request.state.user_id)

    try:
        profile = await run_in_threadpool(verify)
        return profile
    except ClientError as exc:
        code_name = exc.response.get("Error", {}).get("Code", "")
        if code_name in {"CodeMismatchException", "ExpiredCodeException", "InvalidParameterException"}:
            raise HTTPException(status_code=400, detail="That email confirmation code is invalid or expired.") from exc
        raise _service_error(exc, "Email could not be confirmed")
    except Exception as exc:
        raise _service_error(exc, "Email could not be confirmed")


@app.post("/api/profile/password")
async def update_password(payload: PasswordUpdate, request: Request):
    if not payload.current_password or len(payload.new_password) < 12:
        raise HTTPException(status_code=400, detail="Enter your current password and a new password with at least 12 characters.")

    def update():
        import boto3

        boto3.client("cognito-idp", region_name=cognito_settings()["region"]).change_password(
            PreviousPassword=payload.current_password,
            ProposedPassword=payload.new_password,
            AccessToken=request.state.access_token,
        )

    try:
        await run_in_threadpool(update)
        return {"updated": True}
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code in {"NotAuthorizedException", "InvalidPasswordException", "InvalidParameterException"}:
            raise HTTPException(status_code=400, detail="Password change failed. Check your current password and Cognito password requirements.") from exc
        raise _service_error(exc, "Password could not be updated")
    except Exception as exc:
        raise _service_error(exc, "Password could not be updated")


@app.post("/api/documents")
async def save_user_document(request: Request, file: UploadFile = File(...)):
    data = await _read_upload(file)
    if b"%PDF-" not in data[:1024]:
        raise HTTPException(status_code=400, detail="The uploaded file is not a valid PDF.")
    try:
        result = await run_in_threadpool(
            document_store.save_document, request.state.user_id, file.filename or "document.pdf", data
        )
        return result
    except Exception as exc:
        raise _service_error(exc, "Document could not be saved")


@app.get("/api/documents/{document_id}")
async def download_user_document(document_id: str, request: Request):
    try:
        data, filename = await run_in_threadpool(document_store.get_document, request.state.user_id, document_id)
        return _file_response(data, filename, media_type="application/pdf")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Document not found.") from exc
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") in {"NoSuchKey", "404", "NotFound"}:
            raise HTTPException(status_code=404, detail="Document not found.")
        raise _service_error(exc, "Document could not be downloaded")
    except Exception as exc:
        raise _service_error(exc, "Document could not be downloaded")


@app.delete("/api/documents/{document_id}", status_code=204)
async def delete_user_document(document_id: str, request: Request):
    try:
        await run_in_threadpool(document_store.delete_document, request.state.user_id, document_id)
        return Response(status_code=204)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Document not found.") from exc
    except Exception as exc:
        raise _service_error(exc, "Document could not be deleted")


@app.get("/api/sample-pdf")
async def sample_pdf():
    data = pdf_ops.generate_sample_pdf()
    return _file_response(data, "sample-pdf-studio.pdf")


@app.post("/api/pdf/info")
async def pdf_info(
    file: UploadFile = File(...),
    include_thumbnails: bool = Form(True),
    thumbnail_dpi: int = Form(44),
):
    data = await _read_upload(file)
    try:
        return pdf_ops.get_pdf_info(data, thumbnail_dpi=thumbnail_dpi, include_thumbnails=include_thumbnails)
    except Exception as exc:
        raise _processing_error(exc, "Could not read PDF")


@app.post("/api/pdf/render-page")
async def render_page(
    file: UploadFile = File(...),
    page_index: int = Form(0),
    dpi: int = Form(135),
):
    data = await _read_upload(file)
    try:
        png = pdf_ops.render_page_png(data, page_index=page_index, dpi=dpi)
        return Response(content=png, media_type="image/png")
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# Unified EDIT PDF Tab Endpoints (11 grouped tools)
# ---------------------------------------------------------------------------

@app.post("/api/edit/merge")
async def edit_merge(files: List[UploadFile] = File(...)):
    if len(files) < 2:
        raise HTTPException(status_code=400, detail="Please upload at least 2 PDF files to merge.")
    raw_list = [await _read_upload(f) for f in files]
    try:
        out = pdf_ops.merge_pdfs(raw_list)
        return _file_response(out, "merged.pdf", report={"merged_files": len(raw_list), "output_size": len(out)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/split")
async def edit_split(
    file: UploadFile = File(...),
    mode: str = Form("all"),
    ranges: str = Form(""),
    every_n: int = Form(1),
):
    data = await _read_upload(file)
    try:
        out_bytes, media_type, fname = pdf_ops.split_pdf(data, mode=mode, ranges=ranges, every_n=every_n)
        return _file_response(out_bytes, fname, media_type=media_type)
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/remove-pages")
async def edit_remove_pages(
    file: UploadFile = File(...),
    pages: str = Form(...),  # JSON array of 0-based indices OR range string
):
    data = await _read_upload(file)
    try:
        info = pdf_ops.get_pdf_info(data, include_thumbnails=False)
        parsed = _parse_pages_param(pages, info["page_count"])
        out = pdf_ops.remove_pages(data, parsed)
        return _file_response(out, "pages-removed.pdf", report={"removed_count": len(parsed)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/extract-pages")
async def edit_extract_pages(
    file: UploadFile = File(...),
    pages: str = Form(...),
):
    data = await _read_upload(file)
    try:
        info = pdf_ops.get_pdf_info(data, include_thumbnails=False)
        parsed = _parse_pages_param(pages, info["page_count"])
        out = pdf_ops.extract_pages(data, parsed)
        return _file_response(out, "extracted-pages.pdf", report={"extracted_count": len(parsed)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/organize")
async def edit_organize(
    file: UploadFile = File(...),
    order: str = Form(...),  # JSON list of {"index": int, "rotation": int}
):
    data = await _read_upload(file)
    try:
        items = json.loads(order)
        if not isinstance(items, list):
            raise ValueError("Order must be a JSON list.")
        out = pdf_ops.organize_pages(data, items)
        return _file_response(out, "organized.pdf", report={"page_count": len(items)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/rotate")
async def edit_rotate(
    file: UploadFile = File(...),
    angle: int = Form(90),
    pages: str = Form(""),
    page_rotations: str = Form(""),
):
    data = await _read_upload(file)
    try:
        rot_map = json.loads(page_rotations) if page_rotations.strip() else None
        page_list = None
        if not rot_map and pages.strip():
            info = pdf_ops.get_pdf_info(data, include_thumbnails=False)
            page_list = _parse_pages_param(pages, info["page_count"])
        out = pdf_ops.rotate_pdf(data, angle=angle, pages=page_list, page_rotations=rot_map)
        return _file_response(out, "rotated.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/page-numbers")
async def edit_page_numbers(
    file: UploadFile = File(...),
    position: str = Form("bottom-center"),
    start_num: int = Form(1),
    fmt: str = Form("{n} / {total}"),
    font_size: int = Form(11),
    color: str = Form("#334155"),
    margin: int = Form(28),
    skip_first: bool = Form(False),
):
    data = await _read_upload(file)
    try:
        out = pdf_ops.add_page_numbers(
            data,
            position=position,
            start_num=start_num,
            fmt=fmt,
            font_size=font_size,
            color_hex=color,
            margin=margin,
            skip_first=skip_first,
        )
        return _file_response(out, "numbered.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/watermark")
async def edit_watermark(
    file: UploadFile = File(...),
    text: str = Form("CONFIDENTIAL"),
    font_size: int = Form(44),
    color: str = Form("#64748b"),
    opacity: float = Form(0.25),
    angle: int = Form(35),
    position: str = Form("center"),
    tiled: bool = Form(False),
    pages: str = Form(""),
):
    data = await _read_upload(file)
    try:
        page_list = None
        if pages.strip():
            info = pdf_ops.get_pdf_info(data, include_thumbnails=False)
            page_list = _parse_pages_param(pages, info["page_count"])
        out = pdf_ops.add_watermark(
            data,
            text=text,
            font_size=font_size,
            color_hex=color,
            opacity=opacity,
            angle=angle,
            position=position,
            tiled=tiled,
            pages=page_list,
        )
        return _file_response(out, "watermarked.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/crop")
async def edit_crop(
    file: UploadFile = File(...),
    left_pct: float = Form(0),
    top_pct: float = Form(0),
    right_pct: float = Form(0),
    bottom_pct: float = Form(0),
    pages: str = Form(""),
):
    data = await _read_upload(file)
    try:
        page_list = None
        if pages.strip():
            info = pdf_ops.get_pdf_info(data, include_thumbnails=False)
            page_list = _parse_pages_param(pages, info["page_count"])
        out = pdf_ops.crop_pdf(
            data,
            left_pct=left_pct,
            top_pct=top_pct,
            right_pct=right_pct,
            bottom_pct=bottom_pct,
            pages=page_list,
        )
        return _file_response(out, "cropped.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/annotate")
async def edit_annotate(
    file: UploadFile = File(...),
    annotations: str = Form(...),  # JSON array
):
    data = await _read_upload(file)
    try:
        ann_list = json.loads(annotations)
        if not isinstance(ann_list, list):
            raise ValueError("Annotations must be a JSON array.")
        out = pdf_ops.apply_annotations(data, ann_list)
        return _file_response(out, "edited.pdf", report={"applied_edits": len(ann_list)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/edit/repair")
async def edit_repair(file: UploadFile = File(...)):
    data = await _read_upload(file)
    try:
        repaired, report = pdf_ops.repair_pdf(data)
        return _file_response(repaired, "repaired.pdf", report=report)
    except Exception as exc:
        raise _processing_error(exc, "PDF repair failed")


# ---------------------------------------------------------------------------
# Optimize PDF
# ---------------------------------------------------------------------------

@app.post("/api/optimize/compress")
async def optimize_compress(
    file: UploadFile = File(...),
    level: str = Form("medium"),
):
    data = await _read_upload(file)
    try:
        out, report = pdf_ops.compress_pdf(data, level=level)
        return _file_response(out, "compressed.pdf", report=report)
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# Convert TO PDF (+ Scan to PDF)
# ---------------------------------------------------------------------------

@app.post("/api/convert/images-to-pdf")
async def convert_images_to_pdf(
    files: List[UploadFile] = File(...),
    page_size: str = Form("a4"),
    orientation: str = Form("portrait"),
    margin: int = Form(18),
):
    raw_list = [await _read_upload(f) for f in files]
    try:
        out = converters.images_to_pdf(raw_list, page_size=page_size, orientation=orientation, margin_pt=margin)
        return _file_response(out, "images-to-pdf.pdf", report={"pages": len(raw_list)})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/scan-to-pdf")
async def convert_scan_to_pdf(
    files: List[UploadFile] = File(...),
    filter_mode: str = Form("enhanced"),
    page_size: str = Form("a4"),
):
    raw_list = [await _read_upload(f) for f in files]
    try:
        out = pdf_ops.scan_images_to_pdf(raw_list, filter_mode=filter_mode, page_size=page_size)
        return _file_response(out, "scanned-document.pdf", report={"pages": len(raw_list), "filter": filter_mode})
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/office-to-pdf")
async def convert_office_to_pdf(file: UploadFile = File(...)):
    data = await _read_upload(file)
    try:
        out = converters.office_to_pdf(data, file.filename or "document.docx")
        base_name = os.path.splitext(file.filename or "document")[0]
        return _file_response(out, f"{base_name}.pdf")
    except RuntimeError as exc:
        raise _service_error(exc, "Office conversion is unavailable")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/html-to-pdf")
async def convert_html_to_pdf(
    html: str = Form(""),
    file: Optional[UploadFile] = File(None),
):
    content = html
    if file is not None and file.filename:
        raw = await _read_upload(file)
        content = raw.decode("utf-8", errors="replace")
    try:
        out = converters.html_to_pdf(content)
        return _file_response(out, "html-document.pdf")
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# Convert FROM PDF
# ---------------------------------------------------------------------------

@app.post("/api/convert/pdf-to-jpg")
async def convert_pdf_to_jpg(
    file: UploadFile = File(...),
    dpi: int = Form(150),
    quality: int = Form(88),
):
    data = await _read_upload(file)
    try:
        zip_bytes, previews = pdf_ops.pdf_to_jpg_zip(data, dpi=dpi, quality=quality)
        return {
            "filename": "pdf-pages-jpg.zip",
            "size_bytes": len(zip_bytes),
            "previews": previews,
            "zip_base64": base64.b64encode(zip_bytes).decode("ascii"),
        }
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/pdf-to-word")
async def convert_pdf_to_word(file: UploadFile = File(...)):
    data = await _read_upload(file)
    try:
        out = converters.pdf_to_word(data)
        base_name = os.path.splitext(file.filename or "document")[0]
        return _file_response(
            out,
            f"{base_name}.docx",
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/pdf-to-pptx")
async def convert_pdf_to_pptx(
    file: UploadFile = File(...),
    dpi: int = Form(150),
):
    data = await _read_upload(file)
    try:
        out = converters.pdf_to_pptx(data, dpi=dpi)
        base_name = os.path.splitext(file.filename or "presentation")[0]
        return _file_response(
            out,
            f"{base_name}.pptx",
            media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        )
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/convert/pdf-to-excel")
async def convert_pdf_to_excel(file: UploadFile = File(...)):
    data = await _read_upload(file)
    try:
        out = converters.pdf_to_excel(data)
        base_name = os.path.splitext(file.filename or "tables")[0]
        return _file_response(
            out,
            f"{base_name}.xlsx",
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# PDF Security
# ---------------------------------------------------------------------------

@app.post("/api/security/unlock")
async def security_unlock(
    file: UploadFile = File(...),
    password: str = Form(""),
):
    data = await _read_upload(file)
    try:
        out = pdf_ops.unlock_pdf(data, password=password)
        return _file_response(out, "unlocked.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/security/protect")
async def security_protect(
    file: UploadFile = File(...),
    user_password: str = Form(...),
    owner_password: str = Form(""),
    allow_print: bool = Form(True),
    allow_copy: bool = Form(True),
    allow_modify: bool = Form(False),
):
    data = await _read_upload(file)
    try:
        out = pdf_ops.protect_pdf(
            data,
            user_password=user_password,
            owner_password=owner_password,
            allow_print=allow_print,
            allow_copy=allow_copy,
            allow_modify=allow_modify,
        )
        return _file_response(out, "protected.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/security/sign")
async def security_sign(
    file: UploadFile = File(...),
    signature_data_url: str = Form(...),
    page_index: int = Form(0),
    x: float = Form(0.1),
    y: float = Form(0.72),
    width: float = Form(0.28),
    height: float = Form(0.11),
):
    data = await _read_upload(file)
    try:
        out = pdf_ops.sign_pdf(
            data,
            signature_data_url=signature_data_url,
            page_index=page_index,
            x=x,
            y=y,
            width=width,
            height=height,
        )
        return _file_response(out, "signed.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/security/compare")
async def security_compare(
    file_a: UploadFile = File(...),
    file_b: UploadFile = File(...),
):
    data_a = await _read_upload(file_a)
    data_b = await _read_upload(file_b)
    try:
        return pdf_ops.compare_pdfs(data_a, data_b)
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# PDF Intelligence
# ---------------------------------------------------------------------------

@app.post("/api/ai/summarize")
async def ai_summarize(
    file: UploadFile = File(...),
    length: str = Form("medium"),
):
    data = await _read_upload(file)
    try:
        return await intelligence.summarize_pdf(data, length=length)
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/ai/translate")
async def ai_translate(
    file: UploadFile = File(...),
    target_lang: str = Form("es"),
    lang_name: str = Form("Spanish"),
):
    data = await _read_upload(file)
    try:
        return await intelligence.translate_pdf(data, target_lang=target_lang, lang_name=lang_name)
    except Exception as exc:
        raise _processing_error(exc)


class ExportPdfPayload(BaseModel):
    text: str
    title: str = "Translated Document"


@app.post("/api/ai/export-pdf")
async def ai_export_pdf(payload: ExportPdfPayload):
    try:
        out = intelligence.text_to_pdf_bytes(payload.text, title=payload.title)
        return _file_response(out, "translated-document.pdf")
    except Exception as exc:
        raise _processing_error(exc)


@app.post("/api/ai/pdf-to-markdown")
async def ai_pdf_to_markdown(file: UploadFile = File(...)):
    data = await _read_upload(file)
    try:
        return intelligence.pdf_to_markdown(data)
    except Exception as exc:
        raise _processing_error(exc)


# ---------------------------------------------------------------------------
# Helpers & Frontend Static Serving
# ---------------------------------------------------------------------------

def _parse_pages_param(raw: str, max_pages: int) -> List[int]:
    raw = (raw or "").strip()
    if raw.startswith("["):
        arr = json.loads(raw)
        return [int(i) for i in arr if 0 <= int(i) < max_pages]
    return pdf_ops.parse_page_ranges(raw, max_pages)


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return JSONResponse({"message": "PDF Studio API is running. Frontend missing."})
