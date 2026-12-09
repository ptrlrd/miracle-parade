import hashlib
import hmac
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Protocol
from urllib.parse import quote, urlsplit

import httpx

from app.config import Settings, get_settings

KEY = re.compile(r"[a-z0-9][a-z0-9._-]*(?:/[a-z0-9][a-z0-9._-]*)*")
S3_TIMEOUT = 30


class StorageError(Exception):
    pass


class MissingObject(StorageError):
    pass


class Storage(Protocol):
    def put(self, key: str, data: bytes, content_type: str) -> None: ...

    def get(self, key: str) -> bytes: ...

    def delete(self, key: str) -> None: ...


def _checked(key: str) -> str:
    if not KEY.fullmatch(key) or ".." in key:
        raise StorageError("That is not a storage key.")
    return key


class LocalStorage:
    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)

    def _path(self, key: str) -> Path:
        return self.root / _checked(key)

    def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def get(self, key: str) -> bytes:
        try:
            return self._path(key).read_bytes()
        except FileNotFoundError as missing:
            raise MissingObject(key) from missing

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)


def _sign(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode(), hashlib.sha256).digest()


class S3Storage:
    def __init__(
        self,
        *,
        endpoint: str,
        bucket: str,
        access_key_id: str,
        secret_access_key: str,
        region: str = "auto",
        client: httpx.Client | None = None,
    ) -> None:
        self.endpoint = endpoint.rstrip("/")
        self.bucket = bucket
        self.access_key_id = access_key_id
        self.secret_access_key = secret_access_key
        self.region = region
        self.client = client or httpx.Client(timeout=S3_TIMEOUT)

    def _url(self, key: str) -> str:
        return f"{self.endpoint}/{self.bucket}/{quote(_checked(key), safe='/')}"

    def signed_headers(
        self, method: str, url: str, body: bytes, content_type: str | None, now: datetime
    ) -> dict[str, str]:
        parts = urlsplit(url)
        stamp = now.strftime("%Y%m%dT%H%M%SZ")
        day = now.strftime("%Y%m%d")
        digest = hashlib.sha256(body).hexdigest()
        headers = {"host": parts.netloc, "x-amz-content-sha256": digest, "x-amz-date": stamp}
        if content_type:
            headers["content-type"] = content_type
        names = sorted(headers)
        canonical = "\n".join(
            [
                method,
                parts.path,
                "",
                "".join(f"{name}:{headers[name]}\n" for name in names),
                ";".join(names),
                digest,
            ]
        )
        scope = f"{day}/{self.region}/s3/aws4_request"
        to_sign = "\n".join(
            ["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(canonical.encode()).hexdigest()]
        )
        key = _sign(f"AWS4{self.secret_access_key}".encode(), day)
        for part in (self.region, "s3", "aws4_request"):
            key = _sign(key, part)
        signature = hmac.new(key, to_sign.encode(), hashlib.sha256).hexdigest()
        headers["authorization"] = (
            f"AWS4-HMAC-SHA256 Credential={self.access_key_id}/{scope}, "
            f"SignedHeaders={';'.join(names)}, Signature={signature}"
        )
        del headers["host"]
        return headers

    def _send(
        self, method: str, key: str, body: bytes = b"", content_type: str | None = None
    ) -> httpx.Response:
        url = self._url(key)
        headers = self.signed_headers(method, url, body, content_type, datetime.now(UTC))
        try:
            return self.client.request(method, url, content=body or None, headers=headers)
        except httpx.HTTPError as wrong:
            raise StorageError(f"storage request failed: {wrong.__class__.__name__}") from wrong

    def put(self, key: str, data: bytes, content_type: str) -> None:
        response = self._send("PUT", key, data, content_type)
        if response.status_code >= 300:
            raise StorageError(f"storage refused the upload ({response.status_code})")

    def get(self, key: str) -> bytes:
        response = self._send("GET", key)
        if response.status_code == 404:
            raise MissingObject(key)
        if response.status_code >= 300:
            raise StorageError(f"storage refused the read ({response.status_code})")
        return response.content

    def delete(self, key: str) -> None:
        response = self._send("DELETE", key)
        if response.status_code >= 300 and response.status_code != 404:
            raise StorageError(f"storage refused the delete ({response.status_code})")


def s3_ready(settings: Settings) -> bool:
    return all(
        (
            settings.storage_s3_endpoint,
            settings.storage_s3_bucket,
            settings.storage_s3_access_key_id,
            settings.storage_s3_secret_access_key,
        )
    )


def storage_available(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    if settings.storage_backend == "s3":
        return s3_ready(settings)
    return settings.storage_backend == "local" and settings.environment != "production"


_cached: tuple[tuple[str, ...], Storage] | None = None


def get_storage() -> Storage:
    global _cached
    settings = get_settings()
    if not storage_available(settings):
        raise StorageError("File storage is not set up.")
    stamp = (
        settings.storage_backend,
        settings.storage_local_dir,
        settings.storage_s3_endpoint,
        settings.storage_s3_bucket,
        settings.storage_s3_access_key_id,
        settings.storage_s3_secret_access_key,
        settings.storage_s3_region,
    )
    if _cached is not None and _cached[0] == stamp:
        return _cached[1]
    store: Storage
    if settings.storage_backend == "s3":
        store = S3Storage(
            endpoint=settings.storage_s3_endpoint,
            bucket=settings.storage_s3_bucket,
            access_key_id=settings.storage_s3_access_key_id,
            secret_access_key=settings.storage_s3_secret_access_key,
            region=settings.storage_s3_region,
        )
    else:
        store = LocalStorage(settings.storage_local_dir)
    _cached = (stamp, store)
    return store
