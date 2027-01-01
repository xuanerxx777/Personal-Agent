"""The brief reuses protected retrieval and ranks publication time, not fetch time."""
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime

from app.agent import briefing
from app.data_access import current_user


def test_brief_collects_distinct_timestamped_public_sources():
    now = datetime(2026, 11, 1, tzinfo=timezone.utc)

    def entry(title, path, stamp):
        return {"url": "https://news.example/" + path, "title": title, "published_at": stamp,
                "snippet": "<p>知识库&nbsp;更新</p>", "fetched_at": now.isoformat()}

    rows = [
        entry("新智能体接入GPT", "one?utm_medium=feed", format_datetime(now)),
        entry("相同链接", "one#part", now.isoformat()),
        entry("新 智 能 体 接 入 GPT", "two", now.isoformat()),
        entry("超过时间范围", "old", (now - timedelta(days=15)).isoformat()),
        entry("明天", "future", (now + timedelta(days=1)).isoformat()),
        entry("日期未知", "unknown", None),
        {**entry("无效链接", "bad", now.isoformat()), "url": "javascript:alert(1)"},
    ]
    data = briefing.collect({"量子位": {"items": rows, "status": "ok"}}, now)
    assert data["duplicates"] == 2
    article, = data["articles"]
    assert article["url"] == "https://news.example/one"
    assert article["snippet"] == "知识库 更新"
    assert article["hits"]["智能体"]["where"] == "标题"
    assert article["hits"]["模型能力"]["term"] == "GPT"
    assert article["hits"]["搜索与检索"]["where"] == "摘要"


def test_brief_propagates_owner_and_reports_a_partial_outage(client, auth, uid, monkeypatch):
    def invoke(name, args, ctx):
        assert name == "fetch_feed" and current_user() == uid
        assert args["feed"] in briefing.FEEDS.values()
        if args["feed"] == briefing.FEEDS["爱范儿"]:
            return {"ok": False, "error": {"message": "upstream details"}}
        return {"data": {"items": [], "status": "ok", "cached": True}}

    monkeypatch.setattr(briefing.tool_registry, "invoke_tool", invoke)
    response = client.get("/api/brief", headers=auth(uid))
    assert response.status_code == 200
    sources = response.json()["data"]["sources"]
    assert [s["name"] for s in sources if s["status"] == "error"] == ["爱范儿"]
    assert "upstream details" not in response.text
    assert client.get("/api/brief?user_id=another", headers=auth(uid)).status_code == 404
    assert "__APP_VERSION__" not in client.get("/brief").text


def test_pricing_requires_model_context_and_official_link():
    now = datetime.now(timezone.utc)
    rows = [
        {"title": "New pricing for database storage", "url": "https://aws.amazon.com/storage"},
        {"title": "Bedrock API pricing", "url": "https://aws.amazon.com/bedrock"},
        {"title": "Claude API pricing", "url": "https://other.example/news"},
    ]
    for row in rows:
        row["published_at"] = now.isoformat()
    unrelated, valid, external = briefing.collect({"AWS": {"items": rows}}, now)["articles"]
    assert not unrelated["hits"]
    assert valid["official"] and set(valid["hits"]) == {"模型价格", "API 更新"}
    assert not external["official"]
