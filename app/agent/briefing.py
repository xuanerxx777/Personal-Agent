"""Collect public feeds once per cache window, then explain every ranking signal."""
from __future__ import annotations

import asyncio
import re
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from time import monotonic

from fastapi import APIRouter

from app.agent import tool_registry
from app.agent.brief_translation import translate_articles
from app.crawl.cache import canonical_url
from app.crawl.errors import CrawlError
from app.crawl.http import public_url

router = APIRouter(prefix="/api/brief")
WINDOW_DAYS = 14
FEEDS = {
    "OpenAI": "https://openai.com/news/rss.xml",
    "Google AI": "https://blog.google/technology/ai/rss/",
    "AWS": "https://aws.amazon.com/about-aws/whats-new/recent/feed/",
    "GitHub": "https://github.blog/changelog/feed/",
    "OpenRouter": "https://openrouter.ai/announcements/feed.xml",
    "Hugging Face": "https://huggingface.co/blog/feed.xml",
    "TechCrunch": "https://techcrunch.com/category/artificial-intelligence/feed/",
    "Product Hunt": "https://www.producthunt.com/feed",
    "量子位": "https://www.qbitai.com/feed",
    "爱范儿": "https://www.ifanr.com/feed",
}
PUBLISHERS = {
    "OpenAI": "openai.com", "Google AI": "blog.google",
    "AWS": "aws.amazon.com", "GitHub": "blog.github.com",
    "OpenRouter": "openrouter.ai",
}
TOPICS = {
    "模型能力": r"大模型|模型发布|开源模型|语言模型|推理模型|\b(?:llms?|models|gemini|gemma|claude|grok|gpt|qwen|deepseek|llama|kimi|mistral|nova\s+\d|glm|lfm\d+)\b",
    "模型价格": r"降价|涨价|调价|定价|计费|价格调整|每百万|半价|\b(?:half[- ]price|pric(?:e|es|ing)|cheaper|cost reduction|per (?:million|1M) tokens)\b",
    "API 更新": r"接口更新|上下文窗口|调用限额|函数调用|\b(?:apis?|sdk|function calling|context window|rate limits?|token limits?)\b",
    "智能体": r"智能体|多代理|\b(?:agents?|agentic|copilot|mcp|automations?)\b|自动化",
    "搜索与检索": r"检索|知识库|向量库|搜索|知识图谱|搜推|\b(?:search|rag|retrieval|embeddings?|rerank\w*)\b",
    "多模态": r"多模态|文生图|文生视频|图像生成|视频生成|AI\s*(?:视频|短剧|绘画|动画|音乐)|语音合成|\b(?:multimodal|sora|image generation|video generation|text[- ]to[- ]speech)\b",
}
AI_CONTEXT = r"大模型|智能体|推理|语言模型|模型|豆包|千问|多模态|\b(?:ai|bedrock|chatgpt|copilot|sagemaker|llm|tokens?|codex|openai|anthropic|openrouter|inference)\b"


def _published(value):
    try:
        try:
            stamp = datetime.fromisoformat(value)
        except ValueError:
            stamp = parsedate_to_datetime(value)
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        return stamp.astimezone(timezone.utc)
    except (ValueError, TypeError, OverflowError, AttributeError):
        return None


def _plain(text):
    text = re.sub(r"<[^>]*>", " ", text or "")
    return " ".join(unescape(text).split())


def _article(row, source, now):
    published = _published(row.get("published_at"))
    if published is None or not now - timedelta(days=WINDOW_DAYS) <= published <= now:
        return None
    title = _plain(row.get("title"))[:300]
    if not title:
        return None
    try:
        host = public_url(row.get("url")).hostname
        url = canonical_url(row["url"])
    except CrawlError:
        return None
    snippet = _plain(row.get("snippet")).split("#欢迎关注")[0].strip()
    snippet = re.split(r"The post .* appeared first on", snippet)[0].strip()
    if source == "Product Hunt":
        snippet = re.sub(r"\s*Discussion\s*\|\s*Link\s*$", "", snippet)
    if snippet == title:
        snippet = ""
    official = source in PUBLISHERS and host == PUBLISHERS[source]
    if source == "GitHub" and host == "github.blog":
        official = True
    hits = {}
    for topic, pattern in TOPICS.items():
        # ASCII boundaries let English terms in Chinese text match, e.g. “用RAG检索”.
        match = re.search(pattern, title, re.I | re.ASCII)
        where = "标题"
        if not match:
            match = re.search(pattern, snippet[:220], re.I | re.ASCII)
            where = "摘要"
        if match:
            hits[topic] = {"term": match.group(), "where": where}
    # A cloud provider also publishes database, hosting and storage price changes.
    if "模型能力" not in hits and not re.search(AI_CONTEXT, title + " " + snippet[:220], re.I | re.ASCII):
        hits.pop("模型价格", None)
        hits.pop("API 更新", None)
    # Keep short sentences intact for the translation model.
    if len(snippet) > 220:
        ends = list(re.finditer(r"[。！？]|[.!?](?=\s)", snippet[:220]))
        if ends and ends[-1].end() >= 75:
            snippet = snippet[:ends[-1].end()]
        else:
            snippet = snippet[:220].rsplit(" ", 1)[0].rstrip() + "…"
    return {
        "url": url, "title": title, "source": source,
        "published": published.isoformat(), "official": official,
        "snippet": snippet,
        "hits": hits,
    }


def collect(results, now):
    sources, articles, urls, titles = [], [], set(), set()
    duplicates = 0
    for name, result in results.items():
        rows = result.get("items", [])
        sources.append({
            "name": name, "count": len(rows), "url": FEEDS[name],
            "status": result.get("status", "error"), "cached": result.get("cached", False),
            "fetched": rows[0].get("fetched_at") if rows else None,
        })
        for row in rows:
            item = _article(row, name, now)
            if not item:
                continue
            key = re.sub(r"\s+", "", item["title"].casefold())
            duplicate = item["url"] in urls or key in titles
            urls.add(item["url"])
            titles.add(key)
            if duplicate:
                duplicates += 1
            else:
                articles.append(item)
    articles.sort(key=lambda item: item["published"], reverse=True)
    return {"articles": articles, "sources": sources, "topics": list(TOPICS),
            "as_of": now.isoformat(), "window_days": WINDOW_DAYS, "duplicates": duplicates}


def _fetch(url):
    # Keep the per-session identity, audit and network policy of the normal tool path.
    result = tool_registry.invoke_tool("fetch_feed", {"feed": url}, {"deadline": monotonic() + 30})
    return result.get("data") or {"status": "error", "items": []}


@router.get("")
async def briefing():
    results = await asyncio.gather(*(asyncio.to_thread(_fetch, url) for url in FEEDS.values()))
    data = collect(dict(zip(FEEDS, results)), datetime.now(timezone.utc))
    data["translation"] = await asyncio.to_thread(translate_articles, data["articles"])
    return {"data": data}
