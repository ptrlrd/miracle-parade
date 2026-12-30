import re
from functools import lru_cache
from typing import Any, Literal, NamedTuple
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-insecure-change-me"
PUSH_HOSTS = (
    "fcm.googleapis.com,jmt17.google.com,updates.push.services.mozilla.com,"
    "*.push.apple.com,*.notify.windows.com"
)
GAME_LOCALES = "eng,chs,cht,fra,deu,spa,por,rus,jpn,kor,tha,vie,ind,tur,ita"
EVERYBODY = frozenset({"*", "all"})
LONGEST_GAP_SECONDS = 3600
DISCORD_ID = re.compile(r"[0-9]{17,20}")
BLANKS_AND_QUOTES = " \t\r\n\"'"
THIS_COMPUTER = frozenset({"localhost", "127.0.0.1", "::1"})


class HoyolabAccess(NamedTuple):
    everybody: bool
    discord_ids: frozenset[str]
    unreadable: int

    def includes(self, discord_id: str) -> bool:
        return self.everybody or discord_id in self.discord_ids


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="MP_", env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "postgresql+psycopg://mp:mp@localhost:5440/miracleparade"
    test_database_url: str = ""
    secret_key: str = DEV_SECRET

    discord_client_id: str = ""
    discord_client_secret: str = ""
    discord_redirect_uri: str = "http://localhost:8820/api/auth/callback"
    discord_guild_id: str = ""
    discord_role_admin: str = ""
    discord_role_editor: str = ""
    discord_review_webhook_url: str = ""
    discord_market_webhook_url: str = ""

    ask_url: str = ""
    ask_model: str = "glm"
    ask_key: str = ""
    ask_timeout: float = 20.0
    ask_cooldown: int = 5
    ask_overlay_sign_in: bool = False

    uid_import_enabled: bool = False
    uid_import_anonymous_enabled: bool = True
    uid_import_url: str = "https://enka.network/api/pp/uid/"
    uid_import_user_agent: str = "MiracleParade/1.0 (+https://miracleparade.com)"
    uid_import_timeout: float = 6.0
    studio_manifest_url: str = "https://cdn.miracleparade.com/icons/models/c/manifest.json"

    gg_api_key: SecretStr = Field(SecretStr(""), validation_alias="GG_API_KEY")
    glenns_goods_url: str = "https://glennsgoods.com"
    market_old_readings: Literal["show", "hide"] = "show"

    hoyolab_enabled: bool = False
    hoyolab_allowed_discord_ids: str = ""
    hoyolab_public_key: str = ""
    hoyolab_private_keys: SecretStr = SecretStr("")
    hoyolab_requests_per_day: int = Field(20_000, ge=1)
    hoyolab_request_gap_min_seconds: float = Field(
        4, ge=1, le=LONGEST_GAP_SECONDS, allow_inf_nan=False
    )
    hoyolab_request_gap_max_seconds: float = Field(
        9, ge=1, le=LONGEST_GAP_SECONDS, allow_inf_nan=False
    )
    hoyolab_checkin_skip_status: bool = False
    hoyolab_checkin_share: float = Field(0.5, ge=0, le=1)
    hoyolab_verify_share: float = Field(0.05, ge=0, le=1)
    hoyolab_captcha_accounts: int = Field(3, ge=1)
    hoyolab_captcha_share: float = Field(0.1, ge=0, le=1)
    hoyolab_captcha_pause_hours: float = Field(2, gt=0)
    hoyolab_captcha_pause_max_hours: float = Field(24, gt=0)
    hoyolab_probe_accounts: int = Field(5, ge=1)
    hoyolab_probe_captchas: int = Field(2, ge=1)
    hoyolab_discord_links_per_hour: int = Field(300, ge=0)

    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"
    trusted_proxy_hosts: str = ""

    cookie_secure: bool = False
    session_ttl_hours: int = 168

    locales: str = GAME_LOCALES
    current_patch: str = ""
    write_rate_limit_per_minute: int = 30
    read_rate_limit_per_minute: int = 300
    export_rate_limit_per_hour: int = 10
    create_rate_limit_per_minute: int = 3
    max_pending_per_member: int = 20
    sentry_dsn: str = ""
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    push_hosts: str = PUSH_HOSTS
    uploads_account_id: str = Field("", validation_alias="MPU_R2_ACCOUNT_ID")
    uploads_key_id: str = Field("", validation_alias="MPU_R2_ACCESS_KEY_ID")
    uploads_secret: str = Field("", validation_alias="MPU_R2_SECRET_ACCESS")
    uploads_bucket: str = Field("", validation_alias="MPU_R2_BUCKET")
    uploads_public_url: str = Field("", validation_alias="MPU_R2_PUBLIC_KEY")
    vapid_subject: str = "https://miracleparade.com"
    public_cache_seconds: int = 60
    search_index_dir: str = ""
    site_url: str = "https://miracleparade.com"
    indexnow_key: str = "b3ee35e866f901de8f1f0507f24bf5be"

    @property
    def locale_list(self) -> list[str]:
        return [x.strip() for x in self.locales.split(",") if x.strip()]

    @property
    def push_host_list(self) -> list[str]:
        return [x.strip().lower() for x in self.push_hosts.split(",") if x.strip()]

    @property
    def trusted_proxy_list(self) -> list[str]:
        return [x.strip() for x in self.trusted_proxy_hosts.split(",") if x.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]

    @field_validator("push_hosts", mode="before")
    @classmethod
    def _built_in_hosts_when_blank(cls, value: Any) -> Any:
        return PUSH_HOSTS if isinstance(value, str) and not value.strip() else value

    @field_validator("hoyolab_enabled", mode="before")
    @classmethod
    def _read_switch(cls, value: Any) -> Any:
        return value.strip(BLANKS_AND_QUOTES).lower() or False if isinstance(value, str) else value

    @property
    def hoyolab_access(self) -> HoyolabAccess:
        parts = re.split(r"[,;\s]+", self.hoyolab_allowed_discord_ids)
        entries = [entry for part in parts if (entry := part.strip(BLANKS_AND_QUOTES))]
        found = frozenset(entry for entry in entries if DISCORD_ID.fullmatch(entry))
        everybody = any(entry.lower() in EVERYBODY for entry in entries)
        unreadable = sum(entry not in found and entry.lower() not in EVERYBODY for entry in entries)
        return HoyolabAccess(everybody, found, unreadable)

    @property
    def hoyolab_request_gap(self) -> tuple[float, float]:
        return self.hoyolab_request_gap_min_seconds, self.hoyolab_request_gap_max_seconds

    def check_hoyolab(self) -> None:
        if not self.hoyolab_enabled:
            return
        access = self.hoyolab_access
        named = self.hoyolab_allowed_discord_ids.strip(BLANKS_AND_QUOTES)
        if named and not access.everybody and not access.discord_ids:
            raise RuntimeError(
                "MP_HOYOLAB_ALLOWED_DISCORD_IDS is set but names nobody: "
                "use * or all for everybody, or Discord IDs separated by commas"
            )
        if self.hoyolab_checkin_share + self.hoyolab_verify_share > 1:
            raise RuntimeError(
                "MP_HOYOLAB_CHECKIN_SHARE and MP_HOYOLAB_VERIFY_SHARE add up to more than 1"
            )
        shortest, longest = self.hoyolab_request_gap
        if longest < shortest:
            raise RuntimeError(
                "MP_HOYOLAB_REQUEST_GAP_MAX_SECONDS is below MP_HOYOLAB_REQUEST_GAP_MIN_SECONDS"
            )

    def check_partner_address(self) -> None:
        problem = "MP_GLENNS_GOODS_URL must be an https address with a host and nothing else"
        try:
            address = urlsplit(self.glenns_goods_url)
            host, _port = address.hostname, address.port
        except ValueError:
            raise RuntimeError(problem) from None
        local = host in THIS_COMPUTER and self.environment != "production"
        secure = address.scheme == "https" or (address.scheme == "http" and local)
        extras = address.path.strip("/") or address.query or address.fragment
        if not host or not secure or "@" in address.netloc or extras:
            raise RuntimeError(problem)

    @property
    def hoyolab_private_key_list(self) -> list[str]:
        keys = self.hoyolab_private_keys.get_secret_value()
        return [x.strip() for x in keys.split(",") if x.strip()]

    def check_startup(self) -> None:
        if self.environment != "development" and self.hoyolab_private_key_list:
            raise RuntimeError("MP_HOYOLAB_PRIVATE_KEYS belongs to the HoYoLAB worker only")
        self.check_hoyolab()
        self.check_partner_address()
        if self.environment != "production":
            return
        problems = []
        if self.secret_key == DEV_SECRET or len(self.secret_key) < 32:
            problems.append("MP_SECRET_KEY must be a random string of 32+ characters")
        if not self.cookie_secure:
            problems.append("MP_COOKIE_SECURE must be true")
        if problems:
            raise RuntimeError("Unsafe production settings: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
