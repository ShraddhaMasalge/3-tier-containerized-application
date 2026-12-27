from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote, unquote

import boto3


def _bucket() -> str:
    name = os.getenv("DOCUMENTS_S3_BUCKET", "").strip()
    if not name:
        raise RuntimeError("Document storage is not configured.")
    return name


def _client():
    region = os.getenv("AWS_REGION", "").strip() or None
    return boto3.client("s3", region_name=region)


def _prefix(user_id: str) -> str:
    return f"users/{quote(user_id, safe='')}/documents/"


def save_document(user_id: str, filename: str, content: bytes) -> dict[str, Any]:
    document_id = str(uuid.uuid4())
    key = _prefix(user_id) + document_id
    _client().put_object(
        Bucket=_bucket(),
        Key=key,
        Body=content,
        ContentType="application/pdf",
        ServerSideEncryption="AES256",
        Metadata={"filename": quote(filename, safe=""), "document-id": document_id},
    )
    return {"id": document_id, "filename": filename, "size_bytes": len(content), "created_at": datetime.now(timezone.utc).isoformat()}


def list_documents(user_id: str, limit: int | None = 8) -> list[dict[str, Any]]:
    client = _client()
    pages = client.get_paginator("list_objects_v2").paginate(Bucket=_bucket(), Prefix=_prefix(user_id))
    objects = [item for page in pages for item in page.get("Contents", [])]
    objects.sort(key=lambda item: item["LastModified"], reverse=True)
    results = []
    selected = objects if limit is None else objects[:limit]
    for item in selected:
        head = client.head_object(Bucket=_bucket(), Key=item["Key"])
        metadata = head.get("Metadata", {})
        results.append({
            "id": item["Key"].rsplit("/", 1)[-1],
            "filename": unquote(metadata.get("filename", "document.pdf")),
            "size_bytes": item["Size"],
            "created_at": item["LastModified"].astimezone(timezone.utc).isoformat(),
        })
    return results


def get_document(user_id: str, document_id: str) -> tuple[bytes, str]:
    key = _document_key(user_id, document_id)
    response = _client().get_object(Bucket=_bucket(), Key=key)
    return response["Body"].read(), unquote(response.get("Metadata", {}).get("filename", "document.pdf"))


def delete_document(user_id: str, document_id: str) -> None:
    _client().delete_object(Bucket=_bucket(), Key=_document_key(user_id, document_id))


def _document_key(user_id: str, document_id: str) -> str:
    try:
        safe_id = str(uuid.UUID(document_id))
    except (ValueError, AttributeError) as exc:
        raise ValueError("Invalid document identifier.") from exc
    return _prefix(user_id) + safe_id
