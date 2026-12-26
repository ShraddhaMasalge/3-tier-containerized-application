from __future__ import annotations

import io
import os
import shutil
import subprocess
import tempfile
from typing import List

import fitz  # PyMuPDF
import img2pdf
import openpyxl
import pdfplumber
from pdf2docx import Converter
from PIL import Image, ImageOps
from pptx import Presentation
from pptx.util import Inches
from xhtml2pdf import pisa


def images_to_pdf(
    images_bytes: List[bytes],
    page_size: str = "a4",
    orientation: str = "portrait",
    margin_pt: int = 18,
) -> bytes:
    """Convert one or more JPG/PNG/WEBP images into a single PDF."""
    if not images_bytes:
        raise ValueError("Please upload at least one image.")

    normalized_streams: List[bytes] = []
    for raw in images_bytes:
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw)))
        if img.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", img.size, (255, 255, 255))
            if img.mode == "P":
                img = img.convert("RGBA")
            bg.paste(img, mask=img.split()[-1] if img.mode == "RGBA" else None)
            img = bg
        else:
            img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=92)
        normalized_streams.append(buf.getvalue())

    if page_size == "fit":
        return img2pdf.convert(normalized_streams)

    page_dims = {
        "a4": (595.28, 841.89),
        "letter": (612.0, 792.0),
    }
    w_pt, h_pt = page_dims.get(page_size.lower(), page_dims["a4"])
    if orientation.lower() == "landscape":
        w_pt, h_pt = h_pt, w_pt

    margin = max(0, min(72, int(margin_pt)))
    doc = fitz.open()
    try:
        for stream in normalized_streams:
            page = doc.new_page(width=w_pt, height=h_pt)
            page.insert_image(
                fitz.Rect(margin, margin, w_pt - margin, h_pt - margin),
                stream=stream,
                keep_proportion=True,
            )
        buf = io.BytesIO()
        doc.save(buf, garbage=3, deflate=True)
        return buf.getvalue()
    finally:
        doc.close()


def office_to_pdf(file_bytes: bytes, original_filename: str) -> bytes:
    """Convert Word (.doc/.docx), PowerPoint (.ppt/.pptx), or Excel (.xls/.xlsx) to PDF via LibreOffice."""
    lo_bin = shutil.which("libreoffice") or shutil.which("soffice")
    if not lo_bin:
        raise RuntimeError(
            "LibreOffice is not installed on this server. Deploy with the provided Dockerfile or run deploy/ec2-setup.sh."
        )

    ext = os.path.splitext(original_filename or "document.docx")[1].lower() or ".docx"
    with tempfile.TemporaryDirectory() as tmp:
        in_path = os.path.join(tmp, f"input{ext}")
        out_dir = os.path.join(tmp, "out")
        os.makedirs(out_dir, exist_ok=True)
        with open(in_path, "wb") as f:
            f.write(file_bytes)

        proc = subprocess.run(
            [
                lo_bin,
                "--headless",
                "--nologo",
                "--nofirststartwizard",
                "--convert-to",
                "pdf",
                "--outdir",
                out_dir,
                in_path,
            ],
            capture_output=True,
            text=True,
            timeout=180,
            env={**os.environ, "HOME": tmp},
        )
        out_pdf = os.path.join(out_dir, "input.pdf")
        if not os.path.exists(out_pdf):
            detail = (proc.stderr or proc.stdout or "Unknown LibreOffice conversion error").strip()
            raise RuntimeError(f"Office conversion failed: {detail[:240]}")
        with open(out_pdf, "rb") as f:
            return f.read()


def html_to_pdf(html_content: str) -> bytes:
    """Convert HTML markup to PDF via xhtml2pdf."""
    if not html_content or not html_content.strip():
        raise ValueError("Please provide HTML content or upload an .html file.")

    # Wrap fragments cleanly in a styled HTML document
    lower = html_content.lower()
    if "<html" not in lower:
        html_content = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page {{ size: A4; margin: 1.8cm; }}
  body {{ font-family: Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #1e293b; }}
  h1, h2, h3 {{ color: #0f172a; margin-top: 16pt; }}
  table {{ width: 100%; border-collapse: collapse; margin: 12pt 0; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 6pt 8pt; text-align: left; }}
  th {{ background: #f1f5f9; }}
</style>
</head>
<body>
{html_content}
</body>
</html>"""

    buf = io.BytesIO()
    status = pisa.CreatePDF(io.StringIO(html_content), dest=buf, encoding="utf-8")
    if status.err:
        raise RuntimeError("HTML rendering encountered syntax errors. Please check your markup.")
    return buf.getvalue()


def pdf_to_word(pdf_bytes: bytes) -> bytes:
    """Convert PDF to editable .docx via pdf2docx."""
    with tempfile.TemporaryDirectory() as tmp:
        in_path = os.path.join(tmp, "input.pdf")
        out_path = os.path.join(tmp, "output.docx")
        with open(in_path, "wb") as f:
            f.write(pdf_bytes)
        cv = Converter(in_path)
        try:
            cv.convert(out_path)
        finally:
            cv.close()
        with open(out_path, "rb") as f:
            return f.read()


def pdf_to_pptx(pdf_bytes: bytes, dpi: int = 160) -> bytes:
    """Convert each PDF page into a crisp full-bleed PowerPoint slide (.pptx)."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    prs = Presentation()
    try:
        if doc.page_count == 0:
            raise ValueError("The uploaded PDF contains no pages.")
        first_rect = doc[0].rect
        aspect = first_rect.width / max(1.0, first_rect.height)
        prs.slide_height = Inches(7.5)
        prs.slide_width = Inches(min(13.33, max(5.0, 7.5 * aspect)))
        blank = prs.slide_layouts[6]

        for page in doc:
            pix = page.get_pixmap(dpi=max(96, min(220, dpi)), alpha=False)
            img_stream = io.BytesIO(pix.tobytes("png"))
            slide = prs.slides.add_slide(blank)

            # Fit while preserving aspect ratio centered on slide
            page_ratio = page.rect.width / max(1.0, page.rect.height)
            slide_ratio = prs.slide_width / prs.slide_height
            if page_ratio > slide_ratio:
                pic_w = prs.slide_width
                pic_h = int(pic_w / page_ratio)
                left = 0
                top = (prs.slide_height - pic_h) // 2
            else:
                pic_h = prs.slide_height
                pic_w = int(pic_h * page_ratio)
                top = 0
                left = (prs.slide_width - pic_w) // 2
            slide.shapes.add_picture(img_stream, left, top, width=pic_w, height=pic_h)

        out = io.BytesIO()
        prs.save(out)
        return out.getvalue()
    finally:
        doc.close()


def pdf_to_excel(pdf_bytes: bytes) -> bytes:
    """Extract tables (or structured text lines) from PDF into an Excel workbook (.xlsx)."""
    wb = openpyxl.Workbook()
    # Remove default sheet later if we add real ones
    default_ws = wb.active
    added_sheet = False

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for p_idx, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            if tables:
                for t_idx, table in enumerate(tables, start=1):
                    title = f"Page{p_idx}_T{t_idx}"[:31]
                    ws = wb.create_sheet(title=title)
                    added_sheet = True
                    for row in table:
                        ws.append([(cell.strip() if isinstance(cell, str) else "") for cell in row])
            else:
                text = (page.extract_text() or "").strip()
                if text:
                    title = f"Page{p_idx}_Text"[:31]
                    ws = wb.create_sheet(title=title)
                    added_sheet = True
                    for line in text.splitlines():
                        ws.append([line])

    if added_sheet:
        wb.remove(default_ws)
    else:
        default_ws.title = "Extracted"
        default_ws.append(["No readable tables or text were found in this PDF."])

    # Auto-fit reasonable column widths
    for ws in wb.worksheets:
        for col in ws.columns:
            max_len = 10
            col_letter = col[0].column_letter
            for cell in col[:100]:
                val = str(cell.value or "")
                max_len = max(max_len, min(60, len(val) + 2))
            ws.column_dimensions[col_letter].width = max_len

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
