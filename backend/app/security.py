import hashlib
import hmac
import secrets

from itsdangerous import BadSignature, URLSafeSerializer, URLSafeTimedSerializer

from app.config import get_settings

API_KEY_PREFIX = "mpk_"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def _device_mark(secret: str) -> str:
    key = get_settings().secret_key.encode()
    return hmac.new(key, f"device-key:{secret}".encode(), hashlib.sha256).hexdigest()[:32]


def new_device_key() -> str:
    secret = new_token()
    return f"{secret}.{_device_mark(secret)}"


def is_device_key(value: str) -> bool:
    secret, _, mark = value.partition(".")
    return same(mark, _device_mark(secret))


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def same(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())


def new_api_key() -> str:
    return API_KEY_PREFIX + secrets.token_urlsafe(32)


def sign_session(token: str) -> str:
    return URLSafeSerializer(get_settings().secret_key, salt="mp-session").dumps(token)


def unsign_session(cookie: str) -> str | None:
    try:
        value = URLSafeSerializer(get_settings().secret_key, salt="mp-session").loads(cookie)
    except BadSignature:
        return None
    return value if isinstance(value, str) else None


def sign_oauth_state(data: dict) -> str:
    return URLSafeTimedSerializer(get_settings().secret_key, salt="mp-oauth").dumps(data)


def unsign_oauth_state(cookie: str, max_age: int = 600) -> dict | None:
    try:
        value = URLSafeTimedSerializer(get_settings().secret_key, salt="mp-oauth").loads(
            cookie, max_age=max_age
        )
    except BadSignature:
        return None
    return value if isinstance(value, dict) else None
