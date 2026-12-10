import asyncio
import json
import logging

import pytest
from aiohttp import web

from app import Settings, build_app

TOKEN = "shared-token-for-tests"
KEY = "real-upstream-key"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
TEXT = {
    "model": "glm",
    "messages": [
        {"role": "system", "content": "Answer from the excerpts only."},
        {
            "role": "user",
            "content": "Site excerpts:\n[1] Koi\n\nVisitor question:\nwhere is the secret koi",
        },
    ],
    "temperature": 0.2,
    "max_tokens": 400,
    "stream": False,
}
IMAGE_URL = "data:image/jpeg;base64," + "QUJD" * 40
VISION = {
    "model": "glm",
    "messages": [
        {"role": "system", "content": "Reply with JSON only."},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "List the items for sale in this screenshot as JSON."},
                {"type": "image_url", "image_url": {"url": IMAGE_URL}},
            ],
        },
    ],
    "temperature": 0,
    "max_tokens": 1500,
    "stream": False,
}


class Upstream:
    def __init__(self):
        self.requests = []
        self.plan = []
        self.delay = 0.0
        self.active = 0
        self.peak = 0
        self.reply = {
            "id": "chat-1",
            "choices": [
                {
                    "index": 0,
                    "finish_reason": "stop",
                    "message": {
                        "role": "assistant",
                        "reasoning_content": "The visitor asks about koi. Let me think step by step.",
                        "content": "<think>hidden plan</think>Koi swim in the pond at night.",
                    },
                }
            ],
            "usage": {"prompt_tokens": 40, "completion_tokens": 12, "total_tokens": 52},
        }

    async def handle(self, request):
        self.requests.append({"headers": dict(request.headers), "json": await request.json()})
        self.active += 1
        self.peak = max(self.peak, self.active)
        try:
            if self.delay:
                await asyncio.sleep(self.delay)
            status = self.plan.pop(0) if self.plan else 200
            if status == "drop":
                request.transport.close()
                return web.Response(status=500)
            if status != 200:
                return web.json_response({"error": {"message": "upstream says no"}}, status=status)
            return web.json_response(self.reply)
        finally:
            self.active -= 1


@pytest.fixture()
async def upstream(aiohttp_server):
    fake = Upstream()
    app = web.Application(client_max_size=20 * 1024 * 1024)
    app.router.add_post("/api/paas/v4/chat/completions", fake.handle)
    server = await aiohttp_server(app)
    fake.base = f"http://{server.host}:{server.port}/api/paas/v4"
    return fake


@pytest.fixture()
def helper(aiohttp_client, upstream):
    async def start(**changes):
        settings = Settings(
            **{
                "api_key": KEY,
                "api_base": upstream.base,
                "model": "glm-text",
                "vision_model": "glm-vision",
                "token": TOKEN,
                "timeout": 2.0,
                "queue_wait": 1.0,
                **changes,
            }
        )
        return await aiohttp_client(build_app(settings))

    return start


async def test_healthz_reports_models_without_secrets(helper):
    client = await helper()
    response = await client.get("/healthz")
    body = await response.json()
    assert response.status == 200
    assert body == {
        "status": "ok",
        "configured": True,
        "model": "glm-text",
        "visionModel": "glm-vision",
        "running": 0,
        "waiting": 0,
    }
    text = json.dumps(body)
    assert KEY not in text and TOKEN not in text
    bare = await helper(api_key="")
    assert (await (await bare.get("/healthz")).json())["configured"] is False


async def test_requests_need_the_shared_token(helper, upstream):
    client = await helper()
    for headers in (
        {},
        {"Authorization": "Bearer wrong"},
        {"Authorization": TOKEN},
        {"Authorization": f"Bearer {KEY}"},
    ):
        response = await client.post("/v1/chat/completions", json=TEXT, headers=headers)
        assert response.status == 401
        assert (await response.json())["error"]["message"] == "Unauthorized"
    assert upstream.requests == []


async def test_an_unconfigured_helper_answers_503(helper, upstream):
    for missing in ({"api_key": ""}, {"token": ""}):
        client = await helper(**missing)
        response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
        assert response.status == 503
    assert upstream.requests == []


async def test_a_text_request_goes_to_the_text_model_with_the_real_key(helper, upstream):
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 200
    body = await response.json()
    assert body["object"] == "chat.completion" and body["model"] == "glm-text"
    assert body["choices"] == [
        {
            "index": 0,
            "message": {"role": "assistant", "content": "Koi swim in the pond at night."},
            "finish_reason": "stop",
        }
    ]
    assert "reasoning" not in json.dumps(body) and "hidden plan" not in json.dumps(body)
    sent = upstream.requests[0]
    assert sent["headers"]["Authorization"] == f"Bearer {KEY}"
    assert TOKEN not in json.dumps(sent["headers"])
    assert sent["json"]["model"] == "glm-text" and sent["json"]["stream"] is False
    assert sent["json"]["messages"] == TEXT["messages"]
    assert sent["json"]["max_tokens"] == 2048 and sent["json"]["temperature"] == 0.2
    assert sent["json"]["reasoning_effort"] == "minimal"
    assert sent["json"]["thinking"] == {"type": "disabled"}


async def test_an_image_request_goes_to_the_vision_model(helper, upstream):
    client = await helper()
    response = await client.post("/v1/chat/completions", json=VISION, headers=AUTH)
    assert response.status == 200
    assert (await response.json())["model"] == "glm-vision"
    sent = upstream.requests[0]["json"]
    assert sent["model"] == "glm-vision"
    assert sent["messages"][1]["content"][1] == {
        "type": "image_url",
        "image_url": {"url": IMAGE_URL},
    }


async def test_thinking_is_switched_off_unless_the_environment_says_otherwise(
    helper, upstream, monkeypatch
):
    client = await helper()
    await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    sent = upstream.requests[0]["json"]
    assert sent["thinking"] == {"type": "disabled"} and sent["reasoning_effort"] == "minimal"
    for name in ("GLM_THINKING", "GLM_REASONING_EFFORT", "HELPER_MIN_TOKENS"):
        monkeypatch.delenv(name, raising=False)
    assert (Settings.from_env().thinking, Settings.from_env().min_tokens) == ("disabled", 2048)
    monkeypatch.setenv("GLM_THINKING", "")
    monkeypatch.setenv("HELPER_MIN_TOKENS", "600")
    assert (Settings.from_env().thinking, Settings.from_env().min_tokens) == ("", 600)

    plain = await helper(thinking="", reasoning_effort="")
    await plain.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    sent = upstream.requests[-1]["json"]
    assert "thinking" not in sent and "reasoning_effort" not in sent


async def test_a_refused_thinking_field_is_dropped_alone_and_remembered(helper, upstream):
    upstream.plan = [400]
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 200
    first, second = (entry["json"] for entry in upstream.requests)
    assert "reasoning_effort" in first and "reasoning_effort" not in second
    assert second["thinking"] == {"type": "disabled"}
    await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert len(upstream.requests) == 3
    third = upstream.requests[2]["json"]
    assert "reasoning_effort" not in third and third["thinking"] == {"type": "disabled"}


async def test_both_thinking_fields_can_be_refused_one_after_the_other(helper, upstream):
    upstream.plan = [400, 400]
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 200 and len(upstream.requests) == 3
    last = upstream.requests[2]["json"]
    assert "thinking" not in last and "reasoning_effort" not in last
    upstream.plan = [400]
    again = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert again.status == 502 and len(upstream.requests) == 4


@pytest.mark.parametrize(
    "reply",
    [
        {},
        {"choices": []},
        {"choices": [{"message": {"content": None}}]},
        {"choices": [{"message": {"content": "<think>only thoughts</think>"}}]},
        {"choices": [{"message": {"reasoning_content": "thoughts", "content": "  "}}]},
    ],
)
async def test_answers_without_final_text_are_refused(helper, upstream, reply):
    upstream.reply = reply
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 502
    assert "thoughts" not in await response.text()


async def test_content_sent_as_parts_is_joined(helper, upstream):
    upstream.reply = {
        "choices": [
            {
                "message": {
                    "content": [
                        {"type": "text", "text": "Part one. "},
                        {"type": "text", "text": "Part two."},
                    ]
                }
            }
        ]
    }
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert (await response.json())["choices"][0]["message"]["content"] == "Part one. Part two."


@pytest.mark.parametrize("failure", [500, 502, 503, 504, "drop"])
async def test_one_retry_on_a_transient_upstream_error(helper, upstream, failure):
    upstream.plan = [failure]
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 200
    assert len(upstream.requests) == 2


async def test_a_second_failure_is_reported_and_not_retried_again(helper, upstream):
    upstream.plan = [503, 503, 200]
    client = await helper()
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 502
    assert len(upstream.requests) == 2


async def test_rate_limits_and_bad_keys_are_not_retried(helper, upstream):
    client = await helper()
    upstream.plan = [429]
    limited = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert limited.status == 429 and limited.headers["Retry-After"] == "30"
    upstream.plan = [401]
    refused = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert refused.status == 503
    assert KEY not in await refused.text()
    assert len(upstream.requests) == 2


async def test_a_slow_model_times_out(helper, upstream):
    upstream.delay = 0.6
    client = await helper(timeout=0.2)
    response = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert response.status == 504
    assert len(upstream.requests) == 1


async def test_only_so_many_requests_run_at_once(helper, upstream):
    upstream.delay = 0.3
    client = await helper(max_concurrent=2, max_queue=10, queue_wait=5.0)
    responses = await asyncio.gather(
        *(client.post("/v1/chat/completions", json=TEXT, headers=AUTH) for _ in range(6))
    )
    assert [response.status for response in responses] == [200] * 6
    assert upstream.peak == 2


async def test_a_full_queue_answers_429_and_a_long_wait_503(helper, upstream):
    upstream.delay = 0.6
    client = await helper(max_concurrent=1, max_queue=1, queue_wait=0.2)
    responses = await asyncio.gather(
        *(client.post("/v1/chat/completions", json=TEXT, headers=AUTH) for _ in range(4))
    )
    statuses = sorted(response.status for response in responses)
    assert statuses.count(200) == 1
    assert set(statuses) <= {200, 429, 503} and 429 in statuses
    busy = next(response for response in responses if response.status in (429, 503))
    assert busy.headers["Retry-After"] == "10"
    assert len(upstream.requests) == 1

    later = await helper(max_concurrent=1, max_queue=5, queue_wait=0.1)
    slow = await asyncio.gather(
        *(later.post("/v1/chat/completions", json=TEXT, headers=AUTH) for _ in range(2))
    )
    assert sorted(response.status for response in slow) == [200, 503]


@pytest.mark.parametrize(
    "body",
    [
        [],
        {},
        {"messages": []},
        {"messages": "hello"},
        {"messages": [{"role": "robot", "content": "x"}]},
        {"messages": [{"role": "user", "content": 5}]},
        {"messages": [{"role": "user", "content": []}]},
        {"messages": [{"role": "user", "content": [{"type": "audio", "data": "x"}]}]},
        {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": "https://example.com/x.png"}}
                    ],
                }
            ]
        },
        {"messages": [{"role": "user", "content": "x"}] * 21},
    ],
)
async def test_malformed_requests_are_refused(helper, upstream, body):
    client = await helper()
    response = await client.post("/v1/chat/completions", json=body, headers=AUTH)
    assert response.status == 400
    assert upstream.requests == []


async def test_bodies_that_are_not_json_or_too_large_are_refused(helper, upstream):
    client = await helper(max_body_bytes=2000)
    broken = await client.post("/v1/chat/completions", data=b"{not json", headers=AUTH)
    assert broken.status == 400
    large = {**TEXT, "messages": [{"role": "user", "content": "x" * 5000}]}
    refused = await client.post("/v1/chat/completions", json=large, headers=AUTH)
    assert refused.status == 413
    assert upstream.requests == []


async def test_token_limits_are_raised_for_thinking_and_capped(helper, upstream):
    client = await helper()
    await client.post("/v1/chat/completions", json={**TEXT, "max_tokens": 100000}, headers=AUTH)
    await client.post(
        "/v1/chat/completions", json={**TEXT, "max_tokens": "many", "temperature": 9}, headers=AUTH
    )
    first, second = (entry["json"] for entry in upstream.requests)
    assert first["max_tokens"] == 4096
    assert second["max_tokens"] == 2048 and second["temperature"] == 1.0


async def test_logs_carry_no_key_question_or_image(helper, upstream, caplog):
    client = await helper()
    with caplog.at_level(logging.INFO, logger="miracleparade.helper"):
        await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
        await client.post("/v1/chat/completions", json=VISION, headers=AUTH)
        await client.post(
            "/v1/chat/completions", json=TEXT, headers={"Authorization": "Bearer wrong"}
        )
        upstream.plan = [503, 503]
        await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    lines = [json.loads(record.getMessage()) for record in caplog.records]
    assert [line["event"] for line in lines] == ["answered", "answered", "refused", "failed"]
    assert (
        lines[0]["model"] == "glm-text"
        and lines[0]["vision"] is False
        and lines[0]["attempts"] == 1
    )
    assert lines[1]["model"] == "glm-vision" and lines[1]["vision"] is True
    assert lines[0]["completion_tokens"] == 12 and "total_ms" in lines[0]
    text = caplog.text
    for secret in (KEY, TOKEN, "secret koi", "QUJD", "Koi swim", "hidden plan", "wrong"):
        assert secret not in text


async def test_the_answer_carries_the_upstream_time_and_reasoning_tokens(helper, upstream):
    client = await helper()
    plain = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert plain.headers["X-Upstream-Ms"].isdigit() and "X-Reasoning-Tokens" not in plain.headers
    upstream.reply = {
        **upstream.reply,
        "usage": {"completion_tokens": 40, "completion_tokens_details": {"reasoning_tokens": 28}},
    }
    thought = await client.post("/v1/chat/completions", json=TEXT, headers=AUTH)
    assert thought.headers["X-Reasoning-Tokens"] == "28"
