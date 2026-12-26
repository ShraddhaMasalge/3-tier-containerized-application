from __future__ import annotations

import os
import time
from typing import Any

import httpx
import jwt
from jwt.algorithms import RSAAlgorithm


_jwks: dict[str, Any] = {}
_jwks_expires_at = 0.0


def cognito_settings() -> dict[str, str]:
    region = os.getenv("COGNITO_REGION", "").strip() or os.getenv("AWS_REGION", "").strip()
    pool_id = os.getenv("COGNITO_USER_POOL_ID", "").strip()
    client_id = os.getenv("COGNITO_APP_CLIENT_ID", "").strip()
    domain = os.getenv("COGNITO_DOMAIN", "").strip().rstrip("/")
    return {"region": region, "pool_id": pool_id, "client_id": client_id, "domain": domain}


def auth_is_configured() -> bool:
    settings = cognito_settings()
    return all(settings.values())


async def verify_access_token(token: str) -> dict[str, Any]:
    global _jwks, _jwks_expires_at
    if not auth_is_configured():
        raise ValueError("Cognito authentication is not configured.")

    settings = cognito_settings()
    issuer = f"https://cognito-idp.{settings['region']}.amazonaws.com/{settings['pool_id']}"
    jwks_url = f"{issuer}/.well-known/jwks.json"
    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if not kid or header.get("alg") != "RS256":
            raise ValueError("Unsupported token header.")

        if time.monotonic() >= _jwks_expires_at or kid not in _jwks:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(jwks_url)
                response.raise_for_status()
                keys = response.json().get("keys", [])
            _jwks = {key["kid"]: key for key in keys if key.get("kid")}
            _jwks_expires_at = time.monotonic() + 3600

        key_data = _jwks.get(kid)
        if not key_data:
            raise ValueError("Signing key not found.")
        public_key = RSAAlgorithm.from_jwk(key_data)
        claims = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            issuer=issuer,
            options={"verify_aud": False},
        )
        if claims.get("token_use") != "access" or claims.get("client_id") != settings["client_id"]:
            raise ValueError("Token is not an access token for this application.")
        if not claims.get("sub"):
            raise ValueError("Token has no user subject.")
        return claims
    except (jwt.PyJWTError, httpx.HTTPError, KeyError, TypeError) as exc:
        raise ValueError("Invalid or expired access token.") from exc
