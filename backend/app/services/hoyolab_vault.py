import json
import logging
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field

from nacl.encoding import URLSafeBase64Encoder
from nacl.exceptions import CryptoError
from nacl.hash import sha256
from nacl.public import PrivateKey, PublicKey, SealedBox

from app.config import get_settings
from app.services.hoyolab_cookies import CookieError, HoyolabCookies, parse_cookies

logger = logging.getLogger("miracleparade.hoyolab")

KEY_ID_LENGTH = 16


class VaultError(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class SealedCookies:
    key_id: str
    secret: bytes = field(repr=False)


def new_keys() -> tuple[str, str]:
    private = PrivateKey.generate()
    return (
        private.public_key.encode(URLSafeBase64Encoder).decode(),
        private.encode(URLSafeBase64Encoder).decode(),
    )


def _load[Key: (PublicKey, PrivateKey)](kind: type[Key], text: str) -> Key:
    try:
        return kind(text.encode(), URLSafeBase64Encoder)
    except (CryptoError, TypeError, ValueError):
        pass
    raise VaultError("invalid_key")


def _key_id(key: PublicKey) -> str:
    return sha256(bytes(key)).decode()[:KEY_ID_LENGTH]


def _public_key() -> PublicKey:
    text = get_settings().hoyolab_public_key
    if not text:
        raise VaultError("no_public_key")
    return _load(PublicKey, text)


def _private_keys() -> Iterator[PrivateKey]:
    for position, text in enumerate(get_settings().hoyolab_private_key_list, start=1):
        try:
            yield _load(PrivateKey, text)
        except VaultError:
            logger.error("Skipped entry %d of MP_HOYOLAB_PRIVATE_KEYS: not a key", position)


def current_key_id() -> str:
    return _key_id(_public_key())


def holds_current_key() -> bool:
    current = current_key_id()
    return any(_key_id(key.public_key) == current for key in _private_keys())


def seal(user_id: uuid.UUID, cookies: HoyolabCookies) -> SealedCookies:
    key = _public_key()
    payload = json.dumps({"user_id": str(user_id), "cookies": cookies.as_dict()}).encode()
    return SealedCookies(key_id=_key_id(key), secret=SealedBox(key).encrypt(payload))


def _decrypt(sealed: SealedCookies) -> bytes:
    for key in _private_keys():
        if _key_id(key.public_key) != sealed.key_id:
            continue
        try:
            return SealedBox(key).decrypt(sealed.secret)
        except (CryptoError, TypeError, ValueError):
            break
    else:
        raise VaultError("unknown_key")
    raise VaultError("unreadable")


def _read_payload(plain: bytes) -> tuple[str, HoyolabCookies]:
    try:
        payload = json.loads(plain)
        return payload["user_id"], parse_cookies(payload["cookies"])
    except (CookieError, KeyError, TypeError, ValueError):
        pass
    raise VaultError("unreadable")


def unseal(user_id: uuid.UUID, sealed: SealedCookies) -> HoyolabCookies:
    owner, cookies = _read_payload(_decrypt(sealed))
    if owner != str(user_id):
        raise VaultError("wrong_user")
    return cookies


def rewrap(user_id: uuid.UUID, sealed: SealedCookies) -> SealedCookies:
    return seal(user_id, unseal(user_id, sealed))
