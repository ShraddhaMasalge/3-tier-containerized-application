from __future__ import annotations

import os
from urllib.parse import quote

import boto3


def _bucket() -> str:
    name = os.getenv("DOCUMENTS_S3_BUCKET", "").strip()
    if not name:
        raise RuntimeError("Profile storage is not configured.")
    return name


def _key(user_id: str) -> str:
    return f"profiles/{quote(user_id, safe='')}/picture.jpg"


def _client():
    return boto3.client("s3", region_name=os.getenv("AWS_REGION", "").strip() or None)


def save_picture(user_id: str, content: bytes) -> None:
    _client().put_object(
        Bucket=_bucket(), Key=_key(user_id), Body=content, ContentType="image/jpeg",
        ServerSideEncryption="AES256", CacheControl="private, no-store",
    )


def get_picture(user_id: str) -> bytes | None:
    from botocore.exceptions import ClientError

    try:
        response = _client().get_object(Bucket=_bucket(), Key=_key(user_id))
        return response["Body"].read()
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") in {"NoSuchKey", "404", "NotFound"}:
            return None
        raise
