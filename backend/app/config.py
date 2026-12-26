from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-insecure-change-me"
GAME_LOCALES = "eng,chs,cht,fra,deu,spa,por,rus,jpn,kor,tha,vie,ind,tur,ita"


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

    hoyolab_enabled: bool = False
    hoyolab_allowed_discord_ids: str = ""
    hoyolab_public_key: str = ""
    hoyolab_private_keys: SecretStr = SecretStr("")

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
    def trusted_proxy_list(self) -> list[str]:
        return [x.strip() for x in self.trusted_proxy_hosts.split(",") if x.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]

    @property
    def hoyolab_allowed_list(self) -> list[str]:
        return [x.strip() for x in self.hoyolab_allowed_discord_ids.split(",") if x.strip()]

    @property
    def hoyolab_private_key_list(self) -> list[str]:
        keys = self.hoyolab_private_keys.get_secret_value()
        return [x.strip() for x in keys.split(",") if x.strip()]

    def check_startup(self) -> None:
        if self.environment != "development" and self.hoyolab_private_key_list:
            raise RuntimeError("MP_HOYOLAB_PRIVATE_KEYS belongs to the HoYoLAB worker only")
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
