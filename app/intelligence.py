from __future__ import annotations

import io
import math
import os
import re
from collections import Counter
from typing import Any, Dict, List

import fitz  # PyMuPDF
import httpx
from deep_translator import GoogleTranslator
from xhtml2pdf import pisa


STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "you", "your", "can", "will", "would", "could", "should", "into", "about", "there",
    "their", "they", "them", "been", "being", "also", "more", "some", "such", "than", "then", "when",
    "where", "which", "while", "what", "who", "how", "all", "any", "each", "other", "over", "under",
    "between", "through", "after", "before", "during", "without", "within", "using", "used", "use",
    "may", "might", "must", "our", "its", "one", "two", "three", "very", "just", "like", "make",
}


def extract_full_text(pdf_bytes: bytes) -> str:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        return "\n\n".join(page.get_text("text").strip() for page in doc if page.get_text("text").strip())
    finally:
        doc.close()


def _extractive_summarize(text: str, length: str = "medium") -> Dict[str, Any]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    words = re.findall(r"[A-Za-z][A-Za-z'-]{2,}", cleaned.lower())
    filtered = [w for w in words if w not in STOPWORDS]
    freq = Counter(filtered)
    top_keywords = [k for k, _ in freq.most_common(8)]

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) > 30]
    target_n = {"short": 3, "medium": 6, "detailed": 10}.get(length, 6)

    if not sentences:
        return {
            "summary": cleaned[:900] or "No extractable text found in this PDF.",
            "bullets": [],
            "keywords": top_keywords,
            "engine": "Built-in Smart Extractive Engine",
        }

    # Score sentences by normalized term frequency + light position bonus
    scored = []
    for idx, sent in enumerate(sentences):
        s_words = [w for w in re.findall(r"[A-Za-z][A-Za-z'-]{2,}", sent.lower()) if w not in STOPWORDS]
        if not s_words:
            continue
        score = sum(freq[w] for w in s_words) / math.sqrt(len(s_words))
        if idx < 3:
            score *= 1.18
        scored.append((score, idx, sent))

    chosen = sorted(scored, key=lambda x: x[0], reverse=True)[:target_n]
    chosen.sort(key=lambda x: x[1])
    bullets = [s for _, _, s in chosen]

    return {
        "summary": " ".join(bullets[: min(3, len(bullets))]),
        "bullets": bullets,
        "keywords": top_keywords,
        "engine": "Built-in Smart Extractive Engine (add GEMINI_API_KEY or OPENAI_API_KEY in .env for LLM mode)",
    }


async def summarize_pdf(pdf_bytes: bytes, length: str = "medium") -> Dict[str, Any]:
    text = extract_full_text(pdf_bytes)
    word_count = len(text.split())
    if not text.strip():
        return {
            "summary": "This PDF does not contain selectable text (it may be scanned images).",
            "bullets": [],
            "keywords": [],
            "word_count": 0,
            "reading_minutes": 0,
            "engine": "Text Extractor",
        }

    snippet = text[:28000]
    length_guide = {
        "short": "3 concise sentences and 3 bullet takeaways",
        "medium": "1 executive paragraph and 5-6 key bullet points",
        "detailed": "2 clear paragraphs and 8-10 detailed bullet takeaways",
    }.get(length, "1 executive paragraph and 5-6 key bullet points")
    prompt = (
        f"Summarize the following PDF document into {length_guide}. "
        f"Format cleanly with a 'Summary:' section and a 'Key Takeaways:' bullet list.\n\n{snippet}"
    )

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()

    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        try:
            async with httpx.AsyncClient(timeout=45) as client:
                resp = await client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                if resp.status_code == 200:
                    data = resp.json()
                    ai_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    fallback = _extractive_summarize(text, length)
                    return {
                        "summary": ai_text,
                        "bullets": [],
                        "keywords": fallback["keywords"],
                        "word_count": word_count,
                        "reading_minutes": max(1, round(word_count / 220)),
                        "engine": f"Gemini ({model})",
                    }
        except Exception:
            pass

    if openai_key:
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
        try:
            async with httpx.AsyncClient(timeout=45) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": prompt}],
                        "temperature": 0.3,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    ai_text = data["choices"][0]["message"]["content"]
                    fallback = _extractive_summarize(text, length)
                    return {
                        "summary": ai_text,
                        "bullets": [],
                        "keywords": fallback["keywords"],
                        "word_count": word_count,
                        "reading_minutes": max(1, round(word_count / 220)),
                        "engine": f"OpenAI ({model})",
                    }
        except Exception:
            pass

    res = _extractive_summarize(text, length)
    res["word_count"] = word_count
    res["reading_minutes"] = max(1, round(word_count / 220))
    return res


def _chunk_text(text: str, max_chars: int = 3800) -> List[str]:
    chunks: List[str] = []
    cur = ""
    for para in text.split("\n"):
        if len(cur) + len(para) + 1 > max_chars:
            if cur.strip():
                chunks.append(cur.strip())
            cur = para
        else:
            cur = (cur + "\n" + para) if cur else para
    if cur.strip():
        chunks.append(cur.strip())
    return chunks


async def translate_pdf(pdf_bytes: bytes, target_lang: str = "es", lang_name: str = "Spanish") -> Dict[str, Any]:
    text = extract_full_text(pdf_bytes)
    if not text.strip():
        raise ValueError("No selectable text found to translate in this PDF.")

    chunks = _chunk_text(text[:16000], max_chars=3600)
    translated_parts: List[str] = []
    engine = "Google Translate (deep-translator)"

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                for ch in chunks:
                    resp = await client.post(
                        url,
                        json={
                            "contents": [{
                                "parts": [{"text": f"Translate the following text accurately into {lang_name}. Preserve paragraph breaks and return only the translation:\n\n{ch}"}]
                            }]
                        },
                    )
                    if resp.status_code != 200:
                        raise RuntimeError("Gemini non-200")
                    translated_parts.append(resp.json()["candidates"][0]["content"]["parts"][0]["text"])
            engine = f"Gemini ({model})"
        except Exception:
            translated_parts = []

    if not translated_parts:
        translator = GoogleTranslator(source="auto", target=target_lang)
        for ch in chunks:
            translated_parts.append(translator.translate(ch))

    translated_text = "\n\n".join(translated_parts)
    return {
        "original_preview": text[:1200],
        "translated_text": translated_text,
        "target_lang": target_lang,
        "lang_name": lang_name,
        "engine": engine,
    }


def text_to_pdf_bytes(text: str, title: str = "Translated Document") -> bytes:
    """Render translated text into a clean downloadable PDF."""
    safe_title = title.replace("<", "&lt;").replace(">", "&gt;")
    safe_body = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
    html = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/>
<style>
  @page {{ size: A4; margin: 2cm; }}
  body {{ font-family: Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.55; color: #1e293b; }}
  h1 {{ font-size: 16pt; color: #312e81; border-bottom: 1px solid #cbd5e1; padding-bottom: 6pt; }}
</style></head>
<body><h1>{safe_title}</h1><div>{safe_body}</div></body></html>"""
    buf = io.BytesIO()
    pisa.CreatePDF(io.StringIO(html), dest=buf, encoding="utf-8")
    return buf.getvalue()


def pdf_to_markdown(pdf_bytes: bytes) -> Dict[str, Any]:
    """Convert PDF into structured Markdown detecting headings, bold emphasis, and paragraphs."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        font_sizes: List[float] = []
        pages_blocks = []
        for page in doc:
            d = page.get_text("dict")
            pages_blocks.append(d.get("blocks", []))
            for blk in d.get("blocks", []):
                if blk.get("type") != 0:
                    continue
                for line in blk.get("lines", []):
                    for span in line.get("spans", []):
                        txt = span.get("text", "").strip()
                        if txt:
                            font_sizes.append(round(span.get("size", 11.0), 1))

        body_size = Counter(font_sizes).most_common(1)[0][0] if font_sizes else 11.0
        md_sections: List[str] = []

        for p_idx, blocks in enumerate(pages_blocks, start=1):
            if p_idx > 1:
                md_sections.append(f"\n---\n<!-- Page {p_idx} -->\n")
            for blk in blocks:
                if blk.get("type") != 0:
                    continue
                para_lines: List[str] = []
                max_line_size = 0.0
                for line in blk.get("lines", []):
                    parts: List[str] = []
                    for span in line.get("spans", []):
                        txt = span.get("text", "")
                        if not txt.strip():
                            parts.append(txt)
                            continue
                        sz = span.get("size", body_size)
                        max_line_size = max(max_line_size, sz)
                        flags = span.get("flags", 0)
                        is_bold = bool(flags & 16)
                        is_italic = bool(flags & 2)
                        clean = txt.strip()
                        if sz <= body_size + 1.2:
                            if is_bold and is_italic:
                                clean = f"***{clean}***"
                            elif is_bold:
                                clean = f"**{clean}**"
                            elif is_italic:
                                clean = f"*{clean}*"
                        parts.append(clean)
                    joined = " ".join(p.strip() for p in parts if p.strip())
                    if joined:
                        para_lines.append(joined)

                block_text = " ".join(para_lines).strip()
                if not block_text:
                    continue

                if max_line_size >= body_size * 1.6:
                    md_sections.append(f"# {block_text}")
                elif max_line_size >= body_size * 1.28:
                    md_sections.append(f"## {block_text}")
                elif max_line_size >= body_size * 1.12 and len(block_text) < 120:
                    md_sections.append(f"### {block_text}")
                elif block_text.startswith(("•", "◦", "▪", "– ", "- ")):
                    md_sections.append("- " + block_text.lstrip("•◦▪–- ").strip())
                else:
                    md_sections.append(block_text)

        markdown = "\n\n".join(md_sections).strip()
        return {
            "markdown": markdown or "# Empty PDF\n\nNo extractable text was found.",
            "page_count": doc.page_count,
            "word_count": len(markdown.split()),
        }
    finally:
        doc.close()
