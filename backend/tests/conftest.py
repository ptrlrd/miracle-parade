import os
import re

os.environ.update(
    {
        "MP_ENVIRONMENT": "test",
        "MP_SECRET_KEY": "test-secret-key-not-used-anywhere-else",
        "MP_DISCORD_CLIENT_ID": "client-id",
        "MP_DISCORD_CLIENT_SECRET": "client-secret",
        "MP_DISCORD_GUILD_ID": "guild-1",
        "MP_DISCORD_ROLE_ADMIN": "role-admin",
        "MP_DISCORD_ROLE_EDITOR": "role-editor,role-editor-2",
        "MP_FRONTEND_URL": "http://frontend.test",
        "MP_LOCALES": "eng,chs,cht,fra,deu,spa,por,rus,jpn,kor,tha,vie,ind,tur,ita",
        "MP_CURRENT_PATCH": "",
        "MP_WRITE_RATE_LIMIT_PER_MINUTE": "1000",
        "MP_TRUSTED_PROXY_HOSTS": "testclient",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from app import db as database  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import get_session  # noqa: E402
from app.deps import (  # noqa: E402
    create_limiter,
    export_limiter,
    read_limiter,
    write_limiter,
)
from app.discord import get_discord_client  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.services import auth as auth_service  # noqa: E402
from app.services import name_index as name_index_module  # noqa: E402
from app.services import public as public_service  # noqa: E402
from app.services.importer import import_data  # noqa: E402
from tests.data import sample  # noqa: E402

ROLE_IDS = {
    "admin": ["role-admin"],
    "editor": ["role-editor"],
    "member": ["some-other-role"],
}


def _test_url() -> str:
    url = get_settings().test_database_url
    if not url:
        pytest.exit("MP_TEST_DATABASE_URL is not set (docker compose sets it for the api service)")
    if not url.rsplit("/", 1)[-1].split("?")[0].endswith("_test"):
        pytest.exit("Refusing to run: the test database name must end in _test")
    return url


@pytest.fixture(scope="session")
def engine():
    url = _test_url()
    engine = create_engine(url)
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    config = Config("alembic.ini")
    config.cmd_opts = type("Opts", (), {"x": [f"url={url}"]})()
    command.upgrade(config, "head")
    yield engine
    engine.dispose()


@pytest.fixture()
def session_factory(engine, monkeypatch, tmp_path):
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    write_limiter.reset()
    read_limiter.reset()
    export_limiter.reset()
    create_limiter.reset()
    public_service.name_cache.reset()
    public_service.name_index.configure(tmp_path / "search-index")
    public_service.name_index.blocking = True
    monkeypatch.setattr(name_index_module, "CHECK_SECONDS", 0)
    monkeypatch.setattr(name_index_module, "DUTY_CYCLE", 1.0)
    monkeypatch.setattr(name_index_module, "QUIET_SECONDS", 0)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(database, "SessionLocal", factory)
    return factory


@pytest.fixture()
def db(session_factory):
    with session_factory() as session:
        yield session


class FakeDiscord:
    def __init__(self):
        self.accounts: dict[str, dict] = {}
        self.calls: list[str] = []

    def register(self, code, *, discord_id, username, roles, avatar="abc123"):
        self.accounts[code] = {
            "id": discord_id,
            "username": username,
            "avatar": avatar,
            "roles": roles,
            "email": "someone@example.com",
        }

    def authorize_url(self, state):
        return f"https://discord.test/oauth2/authorize?state={state}"

    def exchange_code(self, code):
        self.calls.append("exchange_code")
        if code not in self.accounts:
            from app.discord import DiscordError

            raise DiscordError("bad code")
        return code

    def fetch_user(self, access_token):
        self.calls.append("fetch_user")
        account = self.accounts[access_token]
        return {k: account[k] for k in ("id", "username", "avatar", "email")}

    def fetch_member_roles(self, access_token, guild_id):
        self.calls.append(f"fetch_member_roles:{guild_id}")
        return self.accounts[access_token]["roles"]


@pytest.fixture()
def discord():
    return FakeDiscord()


@pytest.fixture()
def make_client(session_factory, discord):
    def override_session():
        session = session_factory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_discord_client] = lambda: discord
    clients = []

    def factory() -> TestClient:
        client = TestClient(app, follow_redirects=False)
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.close()
    app.dependency_overrides.clear()


@pytest.fixture()
def anon(make_client):
    return make_client()


class SignedIn:
    def __init__(self, client: TestClient):
        self.client = client
        self.csrf = client.get("/api/me").json()["csrfToken"]

    def get(self, url, **kwargs):
        return self.client.get(url, **kwargs)

    def post(self, url, json=None, **kwargs):
        headers = {"X-CSRF-Token": self.csrf, **kwargs.pop("headers", {})}
        return self.client.post(url, json=json, headers=headers, **kwargs)


def sign_in(client: TestClient, code: str, next_path: str | None = None):
    start = client.get("/api/auth/login", params={"next": next_path} if next_path else None)
    assert start.status_code == 302, start.text
    state = re.search(r"state=([^&]+)", start.headers["location"]).group(1)
    return client.get("/api/auth/callback", params={"code": code, "state": state})


@pytest.fixture()
def login(make_client, discord):
    def do(role: str, name: str | None = None, discord_id: str | None = None) -> SignedIn:
        name = name or role
        discord.register(
            name,
            discord_id=discord_id or f"id-{name}",
            username=name,
            roles=ROLE_IDS[role],
        )
        client = make_client()
        response = sign_in(client, name)
        assert response.status_code == 302, response.text
        return SignedIn(client)

    return do


class Bot:
    def __init__(self, client: TestClient, key: str):
        self.client, self.key = client, key
        self.headers = {"Authorization": f"Bearer {key}"}

    def get(self, url, **kwargs):
        return self.client.get(url, headers=self.headers, **kwargs)

    def post(self, url, json=None, **kwargs):
        return self.client.post(url, json=json, headers=self.headers, **kwargs)


@pytest.fixture()
def make_bot(make_client, db):
    def do(role: str = "member", name: str = "assistant", scopes=None) -> Bot:
        kwargs = {"scopes": scopes} if scopes is not None else {}
        _user, key = auth_service.create_bot(db, name, role, **kwargs)
        db.commit()
        return Bot(make_client(), key)

    return do


@pytest.fixture()
def seeded(db):
    report = import_data(db, sample())
    db.commit()
    return report
