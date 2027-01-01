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


def test_half_price_inference_is_official_only_on_publisher_domain():
    now = datetime.now(timezone.utc)
    rows = [
        {"title": "Half-price inference", "url": "https://openrouter.ai/blog/new"},
        {"title": "Half price Batch API for AI", "url": "https://other.example/news"},
        {"title": "Half-price storage", "url": "https://openrouter.ai/blog/other"},
    ]
    for row in rows:
        row["published_at"] = now.isoformat()
    official, external, unrelated = briefing.collect({"OpenRouter": {"items": rows}}, now)["articles"]
    assert official["official"] and official["hits"]["模型价格"]["term"] == "Half-price"
    assert not external["official"] and "模型价格" in external["hits"]
    assert not unrelated["hits"]


def test_translation_protects_identifiers_and_rejects_lost_or_repeated_values():
    from app.agent.brief_translation import _prepare, _restore

    text, terms = _prepare("GPT-4.1 costs $0.15 per 1M tokens on EC2.")
    assert text == "X1 costs X2 per X3 tokens on X4."
    assert _restore("X4 上 X1 每 X3 Token 收费 X2.", terms) == "EC2 上 GPT-4.1 每 1M Token 收费 $0.15。"
    assert _restore("X1 仅需 X2", terms) is None
    assert _restore("X1、X2、X2、X4", terms) is None


def test_translation_is_additive_and_recovers_without_a_model(monkeypatch, tmp_path):
    from collections import OrderedDict
    from app.agent import brief_translation as mt

    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    item = {"title": "New AI model", "snippet": "中文摘要"}
    assert mt.translate_articles([item]) == "missing"
    assert item == {"title": "New AI model", "snippet": "中文摘要"}
    folder = tmp_path / "translate-en_zh-1_9" / "model"
    folder.mkdir(parents=True)
    (folder / "model.bin").touch()
    monkeypatch.setattr(mt, "_cache", OrderedDict())
    monkeypatch.setattr(mt, "_batch", lambda pending, folder: mt._cache.update({"New AI model": "新模型"}))
    assert mt.translate_articles([item]) == "ready"
    assert item == {"title": "New AI model", "title_zh": "新模型", "snippet": "中文摘要"}
    missing = {"title": "Other update", "snippet": ""}
    assert mt.translate_articles([missing]) == "partial"
    assert missing["translation_incomplete"] and "title_zh" not in missing


def test_local_headlines_keep_conditions_units_and_product_names(tmp_path, monkeypatch):
    from app.agent import brief_translation as mt

    folder = tmp_path / "translate-en_zh-1_9" / "model"
    folder.mkdir(parents=True)
    (folder / "model.bin").touch()
    monkeypatch.setenv("BRIEF_MODEL_DIR", str(tmp_path))
    monkeypatch.setattr(mt, "_cache", {})
    cases = {
        "Claude 3.5 Sonnet is now generally available on Amazon Bedrock":
            "Claude 3.5 Sonnet 已在 Amazon Bedrock 正式上线",
        "NovaFlow 2.1 is now in private preview for GitHub Copilot":
            "NovaFlow 2.1 在 GitHub Copilot 开启小范围预览",
        "GPT-4.1 is now available to AWS customers in gated preview":
            "GPT-4.1 现面向 AWS 客户开放申请制预览",
        "OpenAI cuts API prices by 30% for developers":
            "OpenAI 将面向开发者的 API 价格下调 30%",
        "GPT-4.1 costs $0.15 per 1M tokens on EC2.": "在 EC2 上，GPT-4.1 每 1M 个 Token 收费 $0.15",
        "How we cut inference costs by 40%": "我们是如何将推理成本降低 40% 的",
        "How to get the AI pop-ups in your Google Docs to go away": "如何关闭 Google Docs 中的 AI 弹窗",
    }
    items = [{"title": text, "snippet": "中文摘要"} for text in cases]
    assert mt.translate_articles(items) == "ready"
    assert {item["title"]: item["title_zh"] for item in items} == cases
    assert all("snippet_zh" not in item for item in items)


def test_title_tone_and_taglines_do_not_overwrite_originals(tmp_path, monkeypatch):
    from collections import OrderedDict
    from app.agent import brief_translation as mt

    model = tmp_path / "translate-en_zh-1_9" / "model"
    model.mkdir(parents=True)
    (model / "model.bin").touch()
    monkeypatch.setenv("BRIEF_MODEL_DIR", str(tmp_path))
    question = "Is Gemini now available on Google Cloud?"
    negative = "Gemini is not available on AWS"
    assert mt.headline(negative) == ("{}", negative)
    assert mt.headline(question) == ("{}", question)
    monkeypatch.setattr(mt, "_cache", OrderedDict({
        question: "Gemini 已在 Google Cloud 上线吗？。",
        "Organize your tasks": "管理你的任务",
    }))
    product = {"title": "Things", "source": "Product Hunt", "snippet": "Organize your tasks"}
    story = {"title": question, "snippet": ""}
    assert mt.translate_articles([product, story]) == "ready"
    assert product["title"] == "Things" and "title_zh" not in product
    assert product["snippet_zh"] == "管理你的任务"
    assert story["title"] == question and story["title_zh"] == "Gemini 已在 Google Cloud 上线吗？"


def test_translation_retries_hypotheses_when_a_model_name_is_dropped(monkeypatch):
    from collections import OrderedDict
    from types import SimpleNamespace
    from app.agent import brief_translation as mt

    class Model:
        def encode(self, text, **kwargs):
            return [text]

        def translate_batch(self, batch, **kwargs):
            assert kwargs["num_hypotheses"] == 3
            return [SimpleNamespace(hypotheses=[["已上线"], ["X1和X1已上线"], ["X1已上线"]])]

    monkeypatch.setattr(mt, "_model", lambda folder: (Model(), Model()))
    monkeypatch.setattr(mt, "_cache", OrderedDict())
    mt._batch(["GPT-4.1 has launched"], None)
    assert mt._cache["GPT-4.1 has launched"] == "GPT-4.1 已上线"
