from urllib.parse import urlencode

import httpx

from app.config import Settings, get_settings

API = "https://discord.com/api/v10"
AUTHORIZE_URL = "https://discord.com/oauth2/authorize"
SCOPES = "identify guilds.members.read"


class DiscordError(Exception):
    pass


class DiscordClient:
    def __init__(self, settings: Settings | None = None):
        self.settings = settings or get_settings()

    def authorize_url(self, state: str) -> str:
        query = urlencode(
            {
                "client_id": self.settings.discord_client_id,
                "response_type": "code",
                "redirect_uri": self.settings.discord_redirect_uri,
                "scope": SCOPES,
                "state": state,
            }
        )
        return f"{AUTHORIZE_URL}?{query}"

    def exchange_code(self, code: str) -> str:
        response = httpx.post(
            f"{API}/oauth2/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": self.settings.discord_redirect_uri,
            },
            auth=(self.settings.discord_client_id, self.settings.discord_client_secret),
            timeout=10,
        )
        if response.status_code != 200:
            raise DiscordError(f"token exchange failed ({response.status_code})")
        return response.json()["access_token"]

    def fetch_user(self, access_token: str) -> dict:
        response = httpx.get(
            f"{API}/users/@me", headers={"Authorization": f"Bearer {access_token}"}, timeout=10
        )
        if response.status_code != 200:
            raise DiscordError(f"user lookup failed ({response.status_code})")
        return response.json()

    def fetch_member_roles(self, access_token: str, guild_id: str) -> list[str] | None:
        response = httpx.get(
            f"{API}/users/@me/guilds/{guild_id}/member",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        if response.status_code == 404:
            return None
        if response.status_code != 200:
            raise DiscordError(f"guild member lookup failed ({response.status_code})")
        return [str(role) for role in response.json().get("roles", [])]


def get_discord_client() -> DiscordClient:
    return DiscordClient()
