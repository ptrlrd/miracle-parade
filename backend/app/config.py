from functools import lru_cache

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

    storage_backend: str = "local"
    storage_local_dir: str = "var/uploads"
    storage_s3_endpoint: str = ""
    storage_s3_bucket: str = ""
    storage_s3_access_key_id: str = ""
    storage_s3_secret_access_key: str = ""
    storage_s3_region: str = "auto"

    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000"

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
    vapid_subject: str = "https://miracleparade.com"
    public_cache_seconds: int = 60
    site_url: str = "https://miracleparade.com"
    indexnow_key: str = "b3ee35e866f901de8f1f0507f24bf5be"

    @property
    def locale_list(self) -> list[str]:
        return [x.strip() for x in self.locales.split(",") if x.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]

    def check_production(self) -> None:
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
