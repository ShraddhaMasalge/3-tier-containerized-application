from __future__ import annotations

import base64
import difflib
import io
import os
import shutil
import subprocess
import tempfile
import zipfile
from typing import Any, Dict, List, Optional, Tuple

import fitz  # PyMuPDF
import numpy as np
import pikepdf
from PIL import Image, ImageDraw, ImageEnhance, ImageOps


def hex_to_rgb(hex_color: str, default: Tuple[float, float, float] = (0.0, 0.0, 0.0)) -> Tuple[float, float, float]:
    if not hex_color:
        return default
    c = hex_color.strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        return default
    try:
        return (int(c[0:2], 16) / 255.0, int(c[2:4], 16) / 255.0, int(c[4:6], 16) / 255.0)
    except ValueError:
        return default


def parse_page_ranges(range_str: str, max_pages: int) -> List[int]:
    """Parse 1-based range string like '1-3, 5, 7-9' into sorted/ordered unique 0-based indices."""
    if not range_str or not range_str.strip():
        return list(range(max_pages))
    result: List[int] = []
    seen = set()
    for part in range_str.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            pieces = part.split("-", 1)
            start_s, end_s = pieces[0].strip(), pieces[1].strip()
            start = int(start_s) if start_s else 1
            end = int(end_s) if end_s else max_pages
            if start > end:
                start, end = end, start
            for p in range(max(1, start), min(max_pages, end) + 1):
                idx = p - 1
                if idx not in seen:
                    seen.add(idx)
                    result.append(idx)
        else:
            p = int(part)
            if 1 <= p <= max_pages:
                idx = p - 1
                if idx not in seen:
                    seen.add(idx)
                    result.append(idx)
    if not result:
        raise ValueError(f"No valid pages found in range '{range_str}' (document has {max_pages} pages).")
    return result


def parse_split_groups(range_str: str, max_pages: int) -> List[List[int]]:
    """Parse semicolon or comma separated ranges into separate PDF page groups."""
    raw_groups = [g.strip() for g in range_str.replace(";", ",").split(",") if g.strip()]
    if not raw_groups:
        return [[i] for i in range(max_pages)]
    groups: List[List[int]] = []
    for g in raw_groups:
        pages = parse_page_ranges(g, max_pages)
        groups.append(pages)
    return groups


def _doc_to_bytes(doc: fitz.Document, garbage: int = 3, deflate: bool = True) -> bytes:
    buf = io.BytesIO()
    doc.save(buf, garbage=garbage, deflate=deflate)
    return buf.getvalue()


def _normalize_rotation(page: fitz.Page) -> None:
    """Convert page visual rotation into unrotated coordinates for exact WYSIWYG edits."""
    if page.rotation != 0:
        try:
            page.remove_rotation()
        except Exception:
            pass


def generate_sample_pdf() -> bytes:
    """Generate a crisp 4-page sample PDF so users can explore the studio immediately."""
    doc = fitz.open()
    themes = [
        ("Welcome to PDF Studio", "Interactive All-in-One PDF Workspace", (0.29, 0.36, 0.90), "Page 1 — Try Rotate, Watermark, Crop, Sign, or Draw right on this page!"),
        ("Quarterly Product Metrics", "Performance Snapshot & Highlights", (0.06, 0.56, 0.45), "Page 2 — Great for testing Remove Pages, Extract, Reorder, or PDF to Excel."),
        ("Project Architecture Notes", "Design Decisions & Deployment Plan", (0.85, 0.35, 0.16), "Page 3 — Use AI Summarizer, Translate PDF, or PDF to Markdown on this content."),
        ("Review & Sign-Off", "Final Approval Checklist", (0.49, 0.25, 0.72), "Page 4 — Try Sign PDF to place your handwritten or typed signature below."),
    ]
    for idx, (title, subtitle, accent, tip) in enumerate(themes):
        page = doc.new_page(width=595, height=842)  # A4
        # Top banner
        page.draw_rect(fitz.Rect(0, 0, 595, 130), color=None, fill=accent)
        page.insert_text((45, 62), title, fontsize=24, fontname="helv", color=(1, 1, 1))
        page.insert_text((45, 95), subtitle, fontsize=13, fontname="helv", color=(0.94, 0.96, 1.0))
        page.insert_text((500, 50), f"0{idx + 1}", fontsize=30, fontname="helv", color=(1, 1, 1))

        # Body content
        y = 175
        page.insert_text((45, y), tip, fontsize=11, fontname="helv", color=(0.25, 0.28, 0.34))
        y += 38

        if idx == 0:
            body = [
                "PDF Studio unifies every editing, organizing, and repair tool into a single",
                "interactive tab so you can upload once and chain multiple changes together.",
                "",
                "Key Capabilities Included:",
                "  • Merge, Split, Remove, Extract & Drag-and-Drop Reorder Pages",
                "  • Repair corrupted PDF structures automatically",
                "  • Rotate pages, Add Page Numbers, Add Watermarks & Crop margins",
                "  • Annotate with Text, Freehand Drawing, Highlights, Shapes & Whiteout",
                "  • Compress, Convert To/From Office & Images, Unlock, Protect, Sign & Compare",
                "  • AI Summarizer, Translate PDF & PDF to Markdown",
            ]
            for line in body:
                page.insert_text((45, y), line, fontsize=11.5, fontname="helv", color=(0.18, 0.20, 0.25))
                y += 22
        elif idx == 1:
            # Draw simple table for PDF->Excel testing
            page.insert_text((45, y), "Region Performance Table (Q1 - Q4)", fontsize=14, fontname="helv", color=(0.12, 0.14, 0.18))
            y += 22
            headers = ["Region", "Q1 ($K)", "Q2 ($K)", "Q3 ($K)", "Q4 ($K)"]
            rows = [
                ["North America", "420", "485", "530", "610"],
                ["Europe", "310", "340", "395", "450"],
                ["Asia Pacific", "260", "305", "370", "445"],
                ["Latin America", "140", "165", "190", "235"],
                ["Total", "1130", "1295", "1485", "1740"],
            ]
            col_x = [45, 200, 290, 380, 470]
            page.draw_rect(fitz.Rect(45, y, 550, y + 28), color=accent, fill=accent)
            for cx, h in zip(col_x, headers):
                page.insert_text((cx + 8, y + 18), h, fontsize=11, fontname="helv", color=(1, 1, 1))
            y += 28
            for r_i, row in enumerate(rows):
                bg = (0.95, 0.97, 0.98) if r_i % 2 == 0 else (1, 1, 1)
                page.draw_rect(fitz.Rect(45, y, 550, y + 26), color=(0.82, 0.85, 0.89), fill=bg, width=0.5)
                for cx, val in zip(col_x, row):
                    page.insert_text((cx + 8, y + 17), val, fontsize=10.5, fontname="helv", color=(0.15, 0.18, 0.22))
                y += 26
            y += 30
            summary = (
                "Executive Summary: Overall revenue grew 54% year-over-year driven by strong "
                "enterprise adoption in North America and rapid expansion across Asia Pacific. "
                "Operating efficiency improved while maintaining high customer satisfaction scores."
            )
            page.insert_textbox(fitz.Rect(45, y, 550, y + 100), summary, fontsize=11.5, fontname="helv", color=(0.2, 0.22, 0.28))
        elif idx == 2:
            paragraphs = [
                ("1. FastAPI Backend", "Handles high-performance PDF transformations using PyMuPDF, pikepdf, pdf2docx, LibreOffice, and qpdf. Temporary files stay in memory or isolated tmpfs directories."),
                ("2. Unified Edit PDF Tab", "Instead of jumping between 11 separate pages, users load a document once and apply Rotate, Crop, Watermark, Page Numbers, Annotations, Merge, Split, Remove, Extract, Organize, and Repair seamlessly."),
                ("3. EC2 Ready Deployment", "Shipped with Dockerfile, docker-compose.yml, Nginx reverse proxy config (110MB uploads, 300s timeouts), and an automated Ubuntu EC2 setup script with systemd."),
            ]
            for heading, text in paragraphs:
                page.insert_text((45, y), heading, fontsize=13.5, fontname="helv", color=accent)
                y += 18
                page.insert_textbox(fitz.Rect(45, y, 550, y + 70), text, fontsize=11, fontname="helv", color=(0.2, 0.22, 0.28))
                y += 80
        else:
            checklist = [
                "[x] All selected tools verified and integrated",
                "[x] Unified Edit PDF workspace configured",
                "[x] Security tools (Unlock, Protect, Sign, Compare) enabled",
                "[x] EC2 Docker Compose & Nginx deployment files included",
            ]
            for item in checklist:
                page.insert_text((45, y), item, fontsize=12, fontname="helv", color=(0.16, 0.2, 0.25))
                y += 28
            y += 60
            page.draw_rect(fitz.Rect(45, y, 310, y + 100), color=(0.7, 0.72, 0.78), fill=(0.98, 0.98, 1.0), width=1, dashes="[4 4]")
            page.insert_text((58, y + 22), "Authorized Signature Area", fontsize=10, fontname="helv", color=(0.45, 0.48, 0.54))
            page.draw_line(fitz.Point(60, y + 78), fitz.Point(290, y + 78), color=(0.4, 0.42, 0.48), width=0.8)
            page.insert_text((350, y + 74), "Date: 2026-12-20", fontsize=11, fontname="helv", color=(0.25, 0.28, 0.34))

        # Footer
        page.draw_line(fitz.Point(45, 795), fitz.Point(550, 795), color=(0.86, 0.88, 0.92), width=0.6)
        page.insert_text((45, 814), "Generated by PDF Studio Sample Builder", fontsize=9, fontname="helv", color=(0.55, 0.58, 0.65))
        page.insert_text((505, 814), f"Page {idx + 1} / 4", fontsize=9, fontname="helv", color=(0.55, 0.58, 0.65))

    out = _doc_to_bytes(doc)
    doc.close()
    return out


def get_pdf_info(data: bytes, thumbnail_dpi: int = 42, include_thumbnails: bool = False) -> Dict[str, Any]:
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        info = {
            "page_count": doc.page_count,
            "is_encrypted": doc.is_encrypted,
            "needs_pass": doc.needs_pass,
            "size_bytes": len(data),
            "metadata": doc.metadata or {},
            "pages": [],
        }
        if not doc.needs_pass:
            for i in range(doc.page_count):
                p = doc[i]
                item: Dict[str, Any] = {
                    "index": i,
                    "number": i + 1,
                    "width": round(p.rect.width, 1),
                    "height": round(p.rect.height, 1),
                    "rotation": p.rotation,
                }
                if include_thumbnails:
                    pix = p.get_pixmap(dpi=thumbnail_dpi, alpha=False)
                    item["thumbnail"] = "data:image/jpeg;base64," + base64.b64encode(
                        pix.tobytes("jpeg", jpg_quality=72)
                    ).decode("ascii")
                info["pages"].append(item)
        return info
    finally:
        doc.close()


def render_page_png(data: bytes, page_index: int = 0, dpi: int = 120) -> bytes:
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        if page_index < 0 or page_index >= doc.page_count:
            raise ValueError(f"Page index {page_index} out of range (0..{doc.page_count - 1}).")
        dpi = max(36, min(300, dpi))
        pix = doc[page_index].get_pixmap(dpi=dpi, alpha=False)
        return pix.tobytes("png")
    finally:
        doc.close()


def merge_pdfs(files_bytes: List[bytes]) -> bytes:
    if len(files_bytes) < 2:
        raise ValueError("Please upload at least 2 PDF files to merge.")
    merged = fitz.open()
    try:
        for raw in files_bytes:
            src = fitz.open(stream=raw, filetype="pdf")
            try:
                if src.needs_pass:
                    raise ValueError("One of the PDF files is password-protected. Unlock it first.")
                merged.insert_pdf(src)
            finally:
                src.close()
        return _doc_to_bytes(merged)
    finally:
        merged.close()


def split_pdf(data: bytes, mode: str = "all", ranges: str = "", every_n: int = 1) -> Tuple[bytes, str, str]:
    """Returns (bytes, media_type, filename)."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        n = doc.page_count
        groups: List[Tuple[str, List[int]]] = []
        if mode == "ranges" and ranges.strip():
            parsed = parse_split_groups(ranges, n)
            for idx, pages in enumerate(parsed, start=1):
                groups.append((f"split_part_{idx}.pdf", pages))
        elif mode == "every" and every_n >= 1:
            step = max(1, int(every_n))
            part = 1
            for start in range(0, n, step):
                pages = list(range(start, min(n, start + step)))
                groups.append((f"split_part_{part}.pdf", pages))
                part += 1
        else:
            for i in range(n):
                groups.append((f"page_{i + 1}.pdf", [i]))

        if len(groups) == 1:
            out_doc = fitz.open()
            for p_idx in groups[0][1]:
                out_doc.insert_pdf(doc, from_page=p_idx, to_page=p_idx)
            out_bytes = _doc_to_bytes(out_doc)
            out_doc.close()
            return out_bytes, "application/pdf", groups[0][0]

        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for fname, pages in groups:
                out_doc = fitz.open()
                for p_idx in pages:
                    out_doc.insert_pdf(doc, from_page=p_idx, to_page=p_idx)
                zf.writestr(fname, _doc_to_bytes(out_doc))
                out_doc.close()
        return zip_buf.getvalue(), "application/zip", "split_pages.zip"
    finally:
        doc.close()


def remove_pages(data: bytes, pages_to_remove: List[int]) -> bytes:
    """pages_to_remove is 0-based."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        remove_set = set(pages_to_remove)
        keep = [i for i in range(doc.page_count) if i not in remove_set]
        if not keep:
            raise ValueError("Cannot remove all pages from the PDF.")
        doc.select(keep)
        return _doc_to_bytes(doc)
    finally:
        doc.close()


def extract_pages(data: bytes, pages_to_extract: List[int]) -> bytes:
    """pages_to_extract is 0-based."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        valid = [i for i in pages_to_extract if 0 <= i < doc.page_count]
        if not valid:
            raise ValueError("Please select at least one valid page to extract.")
        out = fitz.open()
        for idx in valid:
            out.insert_pdf(doc, from_page=idx, to_page=idx)
        res = _doc_to_bytes(out)
        out.close()
        return res
    finally:
        doc.close()


def organize_pages(data: bytes, order_items: List[Dict[str, Any]]) -> bytes:
    """
    Reorder, duplicate, delete, and rotate pages in one operation.
    order_items: [{"index": 0, "rotation": 90}, ...]
    """
    src = fitz.open(stream=data, filetype="pdf")
    out = fitz.open()
    try:
        if not order_items:
            raise ValueError("Document must have at least one page.")
        for item in order_items:
            idx = int(item.get("index", 0))
            if not (0 <= idx < src.page_count):
                continue
            out.insert_pdf(src, from_page=idx, to_page=idx)
            extra_rot = int(item.get("rotation", 0)) % 360
            if extra_rot:
                p = out[-1]
                p.set_rotation((p.rotation + extra_rot) % 360)
        if out.page_count == 0:
            raise ValueError("No valid pages remained after organizing.")
        return _doc_to_bytes(out)
    finally:
        out.close()
        src.close()


def rotate_pdf(data: bytes, angle: int = 90, pages: Optional[List[int]] = None, page_rotations: Optional[Dict[str, int]] = None) -> bytes:
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        if page_rotations:
            for k, v in page_rotations.items():
                idx = int(k)
                if 0 <= idx < doc.page_count:
                    p = doc[idx]
                    p.set_rotation((p.rotation + int(v)) % 360)
        else:
            targets = pages if pages is not None else list(range(doc.page_count))
            for idx in targets:
                if 0 <= idx < doc.page_count:
                    p = doc[idx]
                    p.set_rotation((p.rotation + int(angle)) % 360)
        return _doc_to_bytes(doc)
    finally:
        doc.close()


def add_page_numbers(
    data: bytes,
    position: str = "bottom-center",
    start_num: int = 1,
    fmt: str = "{n} / {total}",
    font_size: int = 11,
    color_hex: str = "#334155",
    margin: int = 28,
    skip_first: bool = False,
) -> bytes:
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        color = hex_to_rgb(color_hex, (0.2, 0.25, 0.33))
        total = doc.page_count
        for i, page in enumerate(doc):
            if skip_first and i == 0:
                continue
            _normalize_rotation(page)
            n = start_num + i - (1 if skip_first else 0)
            total_disp = start_num + total - 1 - (1 if skip_first else 0)
            label = fmt.replace("{n}", str(n)).replace("{total}", str(total_disp))
            rect = page.rect
            text_w = fitz.get_text_length(label, fontname="helv", fontsize=font_size)

            if "left" in position:
                x = rect.x0 + margin
            elif "right" in position:
                x = rect.x1 - margin - text_w
            else:
                x = rect.x0 + (rect.width - text_w) / 2.0

            if "top" in position:
                y = rect.y0 + margin + font_size
            else:
                y = rect.y1 - margin

            page.insert_text(
                fitz.Point(x, y),
                label,
                fontsize=font_size,
                fontname="helv",
                color=color,
                overlay=True,
            )
        return _doc_to_bytes(doc)
    finally:
        doc.close()


def _create_watermark_overlay(
    text: str,
    width: float,
    height: float,
    font_size: int,
    color_hex: str,
    opacity: float,
    angle: int,
    position: str = "center",
    tiled: bool = False,
) -> bytes:
    """Create crisp RGBA PNG watermark overlay so opacity & angle render identically everywhere."""
    scale = 2
    img_w = max(200, int(width * scale))
    img_h = max(200, int(height * scale))
    overlay = Image.new("RGBA", (img_w, img_h), (0, 0, 0, 0))

    r, g, b = [int(v * 255) for v in hex_to_rgb(color_hex, (0.4, 0.4, 0.4))]
    a = max(10, min(255, int(opacity * 255)))

    from PIL import ImageFont
    font = None
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "arialbd.ttf",
        "arial.ttf",
    ):
        try:
            font = ImageFont.truetype(candidate, int(font_size * scale))
            break
        except Exception:
            continue
    if font is None:
        try:
            font = ImageFont.load_default(size=int(font_size * scale))
        except TypeError:
            font = ImageFont.load_default()

    def make_stamp() -> Image.Image:
        probe = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
        pd = ImageDraw.Draw(probe)
        bbox = pd.textbbox((0, 0), text, font=font)
        tw = max(10, bbox[2] - bbox[0] + 40)
        th = max(10, bbox[3] - bbox[1] + 40)
        stamp = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        sd = ImageDraw.Draw(stamp)
        sd.text((20 - bbox[0], 20 - bbox[1]), text, font=font, fill=(r, g, b, a))
        return stamp.rotate(angle, expand=True, resample=Image.BICUBIC)

    stamp = make_stamp()
    sw, sh = stamp.size

    if tiled:
        step_x = max(sw + 80, int(img_w * 0.45))
        step_y = max(sh + 80, int(img_h * 0.30))
        for y in range(-sh // 2, img_h + sh, step_y):
            for x in range(-sw // 2, img_w + sw, step_x):
                overlay.alpha_composite(stamp, (x, y))
    else:
        if position == "top-left":
            pos = (40, 40)
        elif position == "top-right":
            pos = (img_w - sw - 40, 40)
        elif position == "bottom-left":
            pos = (40, img_h - sh - 40)
        elif position == "bottom-right":
            pos = (img_w - sw - 40, img_h - sh - 40)
        else:
            pos = ((img_w - sw) // 2, (img_h - sh) // 2)
        overlay.alpha_composite(stamp, pos)

    buf = io.BytesIO()
    overlay.save(buf, format="PNG")
    return buf.getvalue()


def add_watermark(
    data: bytes,
    text: str,
    font_size: int = 44,
    color_hex: str = "#64748b",
    opacity: float = 0.25,
    angle: int = 35,
    position: str = "center",
    tiled: bool = False,
    pages: Optional[List[int]] = None,
) -> bytes:
    if not text.strip():
        raise ValueError("Watermark text cannot be empty.")
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        targets = set(pages) if pages is not None else set(range(doc.page_count))
        cache: Dict[Tuple[int, int], bytes] = {}
        for i, page in enumerate(doc):
            if i not in targets:
                continue
            _normalize_rotation(page)
            key = (int(page.rect.width), int(page.rect.height))
            if key not in cache:
                cache[key] = _create_watermark_overlay(
                    text=text,
                    width=page.rect.width,
                    height=page.rect.height,
                    font_size=font_size,
                    color_hex=color_hex,
                    opacity=opacity,
                    angle=angle,
                    position=position,
                    tiled=tiled,
                )
            page.insert_image(page.rect, stream=cache[key], overlay=True)
        return _doc_to_bytes(doc)
    finally:
        doc.close()


def crop_pdf(
    data: bytes,
    left_pct: float = 0,
    top_pct: float = 0,
    right_pct: float = 0,
    bottom_pct: float = 0,
    pages: Optional[List[int]] = None,
) -> bytes:
    """Crop margins by percentage (0..45% each side)."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        lp = max(0.0, min(45.0, float(left_pct))) / 100.0
        tp = max(0.0, min(45.0, float(top_pct))) / 100.0
        rp = max(0.0, min(45.0, float(right_pct))) / 100.0
        bp = max(0.0, min(45.0, float(bottom_pct))) / 100.0
        targets = set(pages) if pages is not None else set(range(doc.page_count))

        for i, page in enumerate(doc):
            if i not in targets:
                continue
            _normalize_rotation(page)
            r = page.rect
            new_rect = fitz.Rect(
                r.x0 + r.width * lp,
                r.y0 + r.height * tp,
                r.x1 - r.width * rp,
                r.y1 - r.height * bp,
            )
            if new_rect.width < 20 or new_rect.height < 20:
                raise ValueError("Crop area is too small. Reduce the margins.")
            page.set_cropbox(new_rect)
        return _doc_to_bytes(doc)
    finally:
        doc.close()


def apply_annotations(data: bytes, annotations: List[Dict[str, Any]]) -> bytes:
    """
    Bake interactive canvas edits directly into the PDF.
    Coordinates are normalized (0..1 relative to visual page width/height).
    Supported types: text, rect, highlight, ellipse, line, freehand, whiteout, image
    """
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        normalized_pages = set()
        for ann in annotations:
            p_idx = int(ann.get("page", 0))
            if not (0 <= p_idx < doc.page_count):
                continue
            page = doc[p_idx]
            if p_idx not in normalized_pages:
                _normalize_rotation(page)
                normalized_pages.add(p_idx)

            r = page.rect
            w, h = r.width, r.height
            kind = ann.get("type", "")
            color = hex_to_rgb(ann.get("color", "#ef4444"))
            fill_hex = ann.get("fill")
            fill_color = hex_to_rgb(fill_hex) if fill_hex else None
            stroke_w = max(0.5, float(ann.get("strokeWidth", 2)))
            opacity = max(0.05, min(1.0, float(ann.get("opacity", 1.0))))

            if kind == "text":
                text = str(ann.get("text", "")).strip()
                if not text:
                    continue
                x = r.x0 + float(ann.get("x", 0.1)) * w
                y = r.y0 + float(ann.get("y", 0.1)) * h
                font_size = max(6, min(96, float(ann.get("fontSize", 16))))
                font_name = "helv"
                if ann.get("bold"):
                    font_name = "hebo"
                try:
                    page.insert_text(
                        fitz.Point(x, y + font_size),
                        text,
                        fontsize=font_size,
                        fontname=font_name,
                        color=color,
                        fill_opacity=opacity,
                        overlay=True,
                    )
                except TypeError:
                    page.insert_text(
                        fitz.Point(x, y + font_size),
                        text,
                        fontsize=font_size,
                        fontname=font_name,
                        color=color,
                        overlay=True,
                    )

            elif kind in ("rect", "highlight", "whiteout"):
                x0 = r.x0 + float(ann.get("x", 0)) * w
                y0 = r.y0 + float(ann.get("y", 0)) * h
                x1 = x0 + float(ann.get("w", 0.1)) * w
                y1 = y0 + float(ann.get("h", 0.05)) * h
                rect = fitz.Rect(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
                if kind == "whiteout":
                    page.draw_rect(rect, color=(1, 1, 1), fill=(1, 1, 1), width=0, overlay=True)
                elif kind == "highlight":
                    sh = page.new_shape()
                    sh.draw_rect(rect)
                    sh.finish(color=None, fill=color, fill_opacity=0.35, width=0)
                    sh.commit(overlay=True)
                else:
                    sh = page.new_shape()
                    sh.draw_rect(rect)
                    sh.finish(color=color, fill=fill_color, width=stroke_w, stroke_opacity=opacity, fill_opacity=opacity if fill_color else 0)
                    sh.commit(overlay=True)

            elif kind == "ellipse":
                x0 = r.x0 + float(ann.get("x", 0)) * w
                y0 = r.y0 + float(ann.get("y", 0)) * h
                x1 = x0 + float(ann.get("w", 0.1)) * w
                y1 = y0 + float(ann.get("h", 0.1)) * h
                rect = fitz.Rect(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
                sh = page.new_shape()
                sh.draw_oval(rect)
                sh.finish(color=color, fill=fill_color, width=stroke_w, stroke_opacity=opacity)
                sh.commit(overlay=True)

            elif kind == "line":
                p1 = fitz.Point(r.x0 + float(ann.get("x1", 0)) * w, r.y0 + float(ann.get("y1", 0)) * h)
                p2 = fitz.Point(r.x0 + float(ann.get("x2", 0.1)) * w, r.y0 + float(ann.get("y2", 0.1)) * h)
                page.draw_line(p1, p2, color=color, width=stroke_w, overlay=True)

            elif kind == "freehand":
                pts = ann.get("points", [])
                if len(pts) < 2:
                    continue
                fitz_pts = [fitz.Point(r.x0 + float(pt[0]) * w, r.y0 + float(pt[1]) * h) for pt in pts]
                sh = page.new_shape()
                sh.draw_polyline(fitz_pts)
                sh.finish(color=color, width=stroke_w, stroke_opacity=opacity, lineCap=1, lineJoin=1)
                sh.commit(overlay=True)

            elif kind == "image":
                img_b64 = ann.get("dataUrl", "")
                if "," in img_b64:
                    img_b64 = img_b64.split(",", 1)[1]
                if not img_b64:
                    continue
                img_bytes = base64.b64decode(img_b64)
                x0 = r.x0 + float(ann.get("x", 0.1)) * w
                y0 = r.y0 + float(ann.get("y", 0.1)) * h
                x1 = x0 + float(ann.get("w", 0.25)) * w
                y1 = y0 + float(ann.get("h", 0.1)) * h
                page.insert_image(fitz.Rect(x0, y0, x1, y1), stream=img_bytes, keep_proportion=True, overlay=True)

        return _doc_to_bytes(doc)
    finally:
        doc.close()


def repair_pdf(data: bytes) -> Tuple[bytes, Dict[str, Any]]:
    """Repair damaged PDF cross-reference tables and streams using qpdf, pikepdf, and PyMuPDF."""
    original_size = len(data)
    method = "PyMuPDF Structural Rewrite"
    repaired_bytes: Optional[bytes] = None
    notes: List[str] = []

    # 1. Try qpdf first if available on EC2
    if shutil.which("qpdf"):
        with tempfile.TemporaryDirectory() as tmp:
            in_path = os.path.join(tmp, "in.pdf")
            out_path = os.path.join(tmp, "out.pdf")
            with open(in_path, "wb") as f:
                f.write(data)
            proc = subprocess.run(
                ["qpdf", "--warning-exit-0", "--linearize", in_path, out_path],
                capture_output=True,
                text=True,
                timeout=60,
            )
            if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
                with open(out_path, "rb") as f:
                    repaired_bytes = f.read()
                method = "qpdf Linearized Rebuild"
                if proc.stderr.strip():
                    notes.append("Fixed structural warnings reported by qpdf.")

    # 2. Fallback to pikepdf recovery
    if repaired_bytes is None:
        try:
            with pikepdf.open(io.BytesIO(data), allow_overwriting_input=True) as pdf:
                out_buf = io.BytesIO()
                pdf.save(out_buf, linearize=False, fix_metadata_version=True)
                repaired_bytes = out_buf.getvalue()
                method = "pikepdf Object Graph Recovery"
                notes.append("Rebuilt cross-reference table and object streams.")
        except Exception as exc:
            notes.append(f"pikepdf note: {str(exc)[:120]}")

    # 3. Final pass with PyMuPDF garbage collection & stream cleaning
    src_bytes = repaired_bytes if repaired_bytes is not None else data
    doc = fitz.open(stream=src_bytes, filetype="pdf")
    try:
        page_count = doc.page_count
        out_buf = io.BytesIO()
        doc.save(out_buf, garbage=4, deflate=True, clean=True)
        final_bytes = out_buf.getvalue()
        notes.append("Cleaned orphaned objects and deflated content streams.")
    finally:
        doc.close()

    report = {
        "method": method,
        "page_count": page_count,
        "original_size": original_size,
        "repaired_size": len(final_bytes),
        "notes": notes,
        "status": "repaired",
    }
    return final_bytes, report


def compress_pdf(data: bytes, level: str = "medium") -> Tuple[bytes, Dict[str, Any]]:
    """Compress PDF using PyMuPDF image downsampling and stream optimization."""
    original_size = len(data)
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        presets = {
            "low": {"dpi_threshold": 240, "dpi_target": 180, "quality": 85},
            "medium": {"dpi_threshold": 150, "dpi_target": 120, "quality": 65},
            "high": {"dpi_threshold": 110, "dpi_target": 78, "quality": 45},
        }
        cfg = presets.get(level, presets["medium"])
        try:
            doc.rewrite_images(
                dpi_threshold=cfg["dpi_threshold"],
                dpi_target=cfg["dpi_target"],
                quality=cfg["quality"],
                lossy=True,
                lossless=True,
                bitonal=False,
                color=True,
                gray=True,
            )
        except Exception:
            pass

        buf = io.BytesIO()
        doc.save(
            buf,
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
        )
        compressed = buf.getvalue()
    finally:
        doc.close()

    # Never return a file larger than the original
    final_bytes = compressed if len(compressed) < original_size else data
    saved_bytes = max(0, original_size - len(final_bytes))
    saved_pct = round((saved_bytes / original_size) * 100, 1) if original_size else 0.0

    return final_bytes, {
        "original_size": original_size,
        "compressed_size": len(final_bytes),
        "saved_bytes": saved_bytes,
        "saved_percent": saved_pct,
        "level": level,
    }


def unlock_pdf(data: bytes, password: str = "") -> bytes:
    try:
        with pikepdf.open(io.BytesIO(data), password=password) as pdf:
            out_buf = io.BytesIO()
            pdf.save(out_buf)
            return out_buf.getvalue()
    except pikepdf.PasswordError:
        raise ValueError("Incorrect password. Please enter the valid PDF password to unlock.")


def protect_pdf(
    data: bytes,
    user_password: str,
    owner_password: str = "",
    allow_print: bool = True,
    allow_copy: bool = True,
    allow_modify: bool = False,
) -> bytes:
    if not user_password:
        raise ValueError("Please provide a password to protect the PDF.")
    owner_pw = owner_password or user_password
    with pikepdf.open(io.BytesIO(data)) as pdf:
        perms = pikepdf.Permissions(
            print_lowres=allow_print,
            print_highres=allow_print,
            extract=allow_copy,
            modify_annotation=allow_modify,
            modify_assembly=allow_modify,
            modify_form=allow_modify,
            modify_other=allow_modify,
        )
        enc = pikepdf.Encryption(user=user_password, owner=owner_pw, R=6, allow=perms)
        out_buf = io.BytesIO()
        pdf.save(out_buf, encryption=enc)
        return out_buf.getvalue()


def sign_pdf(
    data: bytes,
    signature_data_url: str,
    page_index: int = 0,
    x: float = 0.1,
    y: float = 0.72,
    width: float = 0.28,
    height: float = 0.11,
) -> bytes:
    return apply_annotations(
        data,
        [
            {
                "type": "image",
                "page": page_index,
                "x": x,
                "y": y,
                "w": width,
                "h": height,
                "dataUrl": signature_data_url,
            }
        ],
    )


def compare_pdfs(data_a: bytes, data_b: bytes, max_pages: int = 20) -> Dict[str, Any]:
    doc_a = fitz.open(stream=data_a, filetype="pdf")
    doc_b = fitz.open(stream=data_b, filetype="pdf")
    try:
        pages_a = doc_a.page_count
        pages_b = doc_b.page_count
        total = min(max(pages_a, pages_b), max_pages)

        full_text_a = "\n".join(doc_a[i].get_text("text") for i in range(pages_a)).splitlines()
        full_text_b = "\n".join(doc_b[i].get_text("text") for i in range(pages_b)).splitlines()

        diff_lines = list(
            difflib.unified_diff(
                full_text_a,
                full_text_b,
                fromfile="Document A",
                tofile="Document B",
                lineterm="",
                n=2,
            )
        )
        added = sum(1 for l in diff_lines if l.startswith("+") and not l.startswith("+++"))
        removed = sum(1 for l in diff_lines if l.startswith("-") and not l.startswith("---"))

        page_diffs = []
        for i in range(total):
            has_a = i < pages_a
            has_b = i < pages_b
            b64_a = None
            b64_b = None
            b64_diff = None
            diff_pct = 100.0 if (has_a != has_b) else 0.0

            if has_a:
                pix_a = doc_a[i].get_pixmap(dpi=72, alpha=False)
                img_a = Image.frombytes("RGB", [pix_a.width, pix_a.height], pix_a.samples)
                buf = io.BytesIO()
                img_a.save(buf, format="JPEG", quality=70)
                b64_a = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
            if has_b:
                pix_b = doc_b[i].get_pixmap(dpi=72, alpha=False)
                img_b = Image.frombytes("RGB", [pix_b.width, pix_b.height], pix_b.samples)
                buf = io.BytesIO()
                img_b.save(buf, format="JPEG", quality=70)
                b64_b = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

            if has_a and has_b:
                target_size = (img_a.width, img_a.height)
                img_b_resized = img_b.resize(target_size)
                arr_a = np.asarray(img_a, dtype=np.int16)
                arr_b = np.asarray(img_b_resized, dtype=np.int16)
                delta = np.abs(arr_a - arr_b).max(axis=2)
                changed = delta > 24
                diff_pct = round(float(changed.mean() * 100.0), 2)
                # Blend dimmed base with vivid coral highlight on changed pixels
                vis = (arr_a * 0.45 + 140).clip(0, 255).astype(np.uint8)
                vis[changed] = np.array([239, 68, 68], dtype=np.uint8)
                diff_img = Image.fromarray(vis)
                buf = io.BytesIO()
                diff_img.save(buf, format="JPEG", quality=72)
                b64_diff = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

            page_diffs.append({
                "page": i + 1,
                "diff_percent": diff_pct,
                "image_a": b64_a,
                "image_b": b64_b,
                "image_diff": b64_diff,
            })

        return {
            "pages_a": pages_a,
            "pages_b": pages_b,
            "added_lines": added,
            "removed_lines": removed,
            "diff_lines": diff_lines[:300],
            "page_diffs": page_diffs,
        }
    finally:
        doc_a.close()
        doc_b.close()


def pdf_to_jpg_zip(data: bytes, dpi: int = 150, quality: int = 88) -> Tuple[bytes, List[str]]:
    """Convert every page to JPEG, return (zip_bytes, preview_data_urls)."""
    doc = fitz.open(stream=data, filetype="pdf")
    dpi = max(72, min(300, int(dpi)))
    quality = max(40, min(98, int(quality)))
    previews: List[str] = []
    zip_buf = io.BytesIO()
    try:
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for i, page in enumerate(doc):
                pix = page.get_pixmap(dpi=dpi, alpha=False)
                jpg_bytes = pix.tobytes("jpeg", jpg_quality=quality)
                zf.writestr(f"page_{i + 1:03d}.jpg", jpg_bytes)
                if i < 12:
                    thumb = page.get_pixmap(dpi=60, alpha=False).tobytes("jpeg", jpg_quality=72)
                    previews.append("data:image/jpeg;base64," + base64.b64encode(thumb).decode("ascii"))
        return zip_buf.getvalue(), previews
    finally:
        doc.close()


def scan_images_to_pdf(images_bytes: List[bytes], filter_mode: str = "enhanced", page_size: str = "a4") -> bytes:
    """Apply document-scanner enhancement filter and assemble into a clean PDF."""
    if not images_bytes:
        raise ValueError("Please upload or capture at least one scanned image.")
    sizes = {
        "a4": (595, 842),
        "letter": (612, 792),
    }
    doc = fitz.open()
    try:
        for raw in images_bytes:
            img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
            if filter_mode == "grayscale":
                img = ImageOps.grayscale(img).convert("RGB")
            elif filter_mode == "bw":
                gray = ImageOps.grayscale(img)
                arr = np.asarray(gray)
                thresh = max(110, min(200, int(arr.mean() * 0.92)))
                bw = (arr > thresh).astype(np.uint8) * 255
                img = Image.fromarray(bw).convert("RGB")
            elif filter_mode == "enhanced":
                img = ImageEnhance.Contrast(img).enhance(1.38)
                img = ImageEnhance.Brightness(img).enhance(1.08)
                img = ImageEnhance.Sharpness(img).enhance(1.25)

            img_buf = io.BytesIO()
            img.save(img_buf, format="JPEG", quality=88)
            img_bytes = img_buf.getvalue()

            if page_size in sizes:
                pw, ph = sizes[page_size]
                if img.width > img.height:
                    pw, ph = ph, pw
                margin = 20
                page = doc.new_page(width=pw, height=ph)
                page.insert_image(fitz.Rect(margin, margin, pw - margin, ph - margin), stream=img_bytes, keep_proportion=True)
            else:
                # Fit page directly to image aspect
                w_pt = 595
                h_pt = w_pt * (img.height / max(1, img.width))
                page = doc.new_page(width=w_pt, height=h_pt)
                page.insert_image(page.rect, stream=img_bytes)

        return _doc_to_bytes(doc)
    finally:
        doc.close()
