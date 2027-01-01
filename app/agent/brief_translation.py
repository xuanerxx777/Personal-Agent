"""Batched local translation for public brief text. Keep the source intact."""
from __future__ import annotations

from collections import OrderedDict
from functools import lru_cache
import logging
import os
from pathlib import Path
import re
import threading

from app.agent.brief_headlines import FRAGMENTS, headline

log = logging.getLogger(__name__)
_lock = threading.Lock()
_cache: OrderedDict[str, str] = OrderedDict()
_HAN = re.compile(r"[\u3400-\u9fff]")
# Use noun phrases, not single ambiguous words such as "agent", "key" or "Things".
# Preserve source spelling for brand names, model versions and units.
_NAMES = (
    r"Amazon (?:Bedrock|Connect(?: Customer(?: Profiles)?)?|EC2|RDS(?: Custom)?|Aurora(?: DSQL)?|"
    r"WorkSpaces(?: Applications)?|ECS Service Connect|SES|VPC|SQS|Cognito|S3 (?:Tables|Files))|"
    r"AWS (?:GovCloud|Quick|Organizations|Account Management|Payment Cryptography|IoT Core|"
    r"Network Security Manager|Deadline Cloud|Storage Gateway|Systems Manager Quick Setup|Control Tower)|"
    r"GitHub Copilot|Moonshot AI|OpenRouter Batch API|Batch API|OpenAI API|Google (?:Cloud|AI|Docs|TV)|"
    r"OpenAI Voyager|Voyager|Hugging Face|Anthropic|OpenAI|OpenRouter|"
    r"ChatGPT|Claude(?: (?:Sonnet|Opus|Fable|Haiku|Mythos|Code))?|Mythos|Gemini|DeepSeek|"
    r"Kimi(?: K\d+(?:\.\d+)*)?|GPT(?:[-‑]\w+(?:\.\w+)*)*|Codex|Llama|Qwen|"
    r"Daybreak(?: Red)?|Intelligent UI|Verified ZDR|Microsoft SQL Server|SQL Server|WorkSpaces Personal|"
    r"Perplexity|AWS PrivateLink|S3 File Gateway|GitHub\.com|Windows|Active Directory|"
    r"Microduck|Isaac Sim|Jetson Orin Nano|MCP|SARIF|Binance|BYOL|"
    r"PostgreSQL|Apache Iceberg|GitHub|AWS|API|LLM|SDK|BYOK|webhooks?|GDR|ZDR|AI|"
    r"Google|Meta|Nvidia|Hebbia|JetBrains|Copilot|Baseten|Confluent|CrowdStrike|GoDaddy|"
    r"TechCrunch|TypeScript|Notion|WebDAV|Rust|MacBook|iPhone|Banyan|DFlash\d+"
)
_PHRASES = {
    "AI startup founders": "AI 初创公司的创始人", "AI labs": "AI 实验室",
    "OpenAI Voyager program": "OpenAI Voyager 项目", "zero data retention": "零数据留存",
    "Blue/Green Deployments": "蓝绿部署", "FIPS mode": "FIPS 模式",
    "GitHub Copilot for JetBrains": "适用于 JetBrains 的 GitHub Copilot",
    "automations": "自动化任务", "cron trigger": "定时触发器", "worktrees": "工作树",
    "agentic": "智能体", "draft issue": "议题草稿", "safety cases": "安全论证",
    "usage explorer": "用量分析工具", "budget manager": "预算管理工具", "idle worker": "空闲工作节点",
    "canary testing": "金丝雀测试", "model slug": "模型标识符",
    "AI agents": "AI 智能体", "AI agent": "AI 智能体", "agentic AI": "智能体 AI",
    "AI chatbots": "AI 聊天机器人", "AI founders": "AI 创业者", "AI startups": "AI 初创企业",
    "coding agents": "编程智能体", "coding agent": "编程智能体", "chatbots": "聊天机器人",
    "humanoid robots": "人形机器人", "context window": "上下文窗口", "prompt caching": "提示词缓存",
    "full-duplex video": "全双工视频", "cyber-critical models": "网络安全关键模型",
    "EU cross-Region inference": "欧盟境内的跨区域推理", "cross-region inference": "跨区域推理",
    "real-time inference": "实时推理", "open weight models": "开放权重模型",
    "function calling": "函数调用", "rate limits": "调用频率限制", "image generation": "图像生成",
    "private preview": "小范围预览", "public preview": "公开预览", "gated preview": "申请制预览",
    "early access": "抢先体验", "general availability": "正式发布",
    "AI pop-ups": "AI 弹窗", "pop-ups": "弹窗", "startup bets": "对初创企业的投资",
    "scoops": "独家报道", "roadmap": "产品路线图", "running list": "持续更新的名单",
    "secret scanning": "密钥扫描", "code scanning": "代码扫描", "security groups": "安全组",
    "agent proficiency levels": "客服人员的技能等级", "proficiency levels": "技能等级",
    "after contact work": "通话后处理", "individual agents": "单个客服人员",
    "customer profiles": "客户资料", "agentic self-service": "智能体自助服务",
    "message attributes": "消息属性", "tips and prompts": "技巧和提示词",
    "XPeng": "小鹏汽车", "He Xiaopeng": "何小鹏", "CEO He Xiaopeng": "CEO 何小鹏",
    "Alexandr Wang": "Alexandr Wang", "humanoid robotics business": "人形机器人业务",
    "crypto exchange": "加密货币交易所", "vulnerability research": "漏洞研究",
    "binary reverse engineering": "二进制逆向工程", "cybersecurity model": "网络安全模型",
    "multimodal inputs": "多模态输入",
    "paginated results": "分页结果", "aggressive pricing": "激进定价",
    "Europe (EU) geographic cross-Region inference": "欧盟境内跨区域推理",
}
_LOOKUP = {term.casefold(): value for term, value in _PHRASES.items()}
_TERMS = re.compile(
    r"\b(?:" + "|".join(map(re.escape, sorted(_PHRASES, key=len, reverse=True))) + r")\b"
    r"|\b(?:" + _NAMES + r")(?: v?\d+(?:\.\d+)*)?"
    r"(?: (?:Flash|Pro|Max|Mini|Lite|Astra|Cyber|Sonnet|Opus|Haiku))?(?!\w)"
    r"|\b\d+(?:\.\d+)+-[a-z]+\.\d+\b|\bP-\d{3}\b|:tee\b"
    r"|\b(?:[a-z]+\d+\w*|\d+(?:\.\d+)?[a-z]+)\b"
    r"|[$€£]?\d+(?:[.,]\d+)*(?:%|[KMBT]\b| (?:million|billion|trillion)\b)?", re.I | re.ASCII
)
_PLACEHOLDER = re.compile(r"\bX\s?(\d+)\b", re.ASCII)


@lru_cache(maxsize=1)
def _model(folder):
    import ctranslate2
    import sentencepiece

    tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(folder / "sentencepiece.model"))
    translator = ctranslate2.Translator(str(folder / "model"), device="cpu", intra_threads=4)
    return tokenizer, translator


def _prepare(text):
    terms = []

    def protect(match):
        terms.append(_LOOKUP.get(match.group().casefold(), match.group()))
        return f"X{len(terms)}"

    # Reserve source identifiers like X1 as terms, too. A model must return
    # every marker once before we restore a product name or price.
    source = re.sub(r"\bpricier to build\b", "more expensive to build", text, flags=re.I)
    source = re.sub(r"\bballooning fortunes\b", "rapidly growing wealth", source, flags=re.I)
    source = re.sub(r"\ba job apocalypse\b", "mass unemployment", source, flags=re.I)
    source = re.sub(r"\bbring your own license\b", "use your own software license", source, flags=re.I)
    source = re.sub(r"\bpush back\b", "disagree", source, flags=re.I)
    source = re.sub(r"\bin the face of user resistance\b", "when users disagree", source, flags=re.I)
    return _TERMS.sub(protect, source), terms


def _restore(text, terms):
    if terms:
        indices = [int(m) for m in _PLACEHOLDER.findall(text)]
        if sorted(indices) != list(range(1, len(terms) + 1)):
            return None
        text = _PLACEHOLDER.sub(lambda m: " " + terms[int(m[1]) - 1] + " ", text)
    elif _PLACEHOLDER.search(text):
        return None
    return _polish(text)


# Recurrent terms in English launch announcements are ambiguous in general prose.
_GLOSSARY = {
    "推论": "推理", "全复式": "全双工", "私人预览": "私有预览", "令牌": "Token",
    "多模式输入": "多模态输入", "标定结果": "分页结果", "型号": "模型",
    "在尺度上可靠和半价推理": "以半价提供可靠的大规模推理",
    "供有限的客户群体使用": "仅向部分客户开放",
    "我们兴奋地宣布，": "", "我们很兴奋地宣布，": "",
    "可以在实时监听和响应你时看到分享的内容": "能查看你分享的内容，同时实时聆听并回应",
    "开放权重模型组合": "开放权重模型阵容",
    "建造成本": "开发成本", "多式联运投入": "多模态输入", "多式联运输入": "多模态输入",
    "服务对服务": "服务间", "您的": "你的", "您可以": "你可以", "您现在": "你现在",
    "脆弱性研究": "漏洞研究", "客户端运行时间": "客户端运行时", "五条课": "五条经验",
    "可以在实时聆听和响应你时看到分享的东西": "可以一边查看你分享的内容，一边实时聆听和回应",
    "人造机器人": "人形机器人", "初创公司创业者": "初创公司创始人",
    "乱七八糟的": "一团混乱的", "坚实的医疗建议": "可靠的医疗建议",
    "轮询的 API": "轮询 API", "投票 API": "轮询 API",
    "分页结果，图像生成，多模态输入": "分页结果、图像生成和多模态输入",
}


def _polish(text):
    text = re.sub(r"\s+", " ", text).strip()
    text = text.replace("?", "？").replace("!", "！")
    text = re.sub(r",(?=\s|\D)", "，", text)
    text = re.sub(r"(?<!\d)\.(?=\s|$)|\.$", "。", text)
    text = re.sub(r"\s*:\s+", "：", text)
    text = re.sub(r"(\d+) (AI 初创企业|初创公司)", r"\1 家 \2", text)
    text = re.sub(r"\s*([，。！？：、])\s*", r"\1", text)
    text = re.sub(r"(\d+)月的β", r" \1 月启动测试", text)
    text = re.sub(r"^在 (\d{4}) 中，", r"\1 年，", text)
    for term, replacement in _GLOSSARY.items():
        text = text.replace(term, replacement)
    text = re.sub(r"^缩放 (.+? API)：", r"\1 扩容：", text)
    text = re.sub(r"^用(全双工\w+?)引入 (.+)$", r"\2 发布，支持\1", text)
    text = re.sub(r"^(.+?) 现在在 (.+?) 的私有预览中$", r"\1 在 \2 开启小范围预览", text)
    text = re.sub(r"(?:现在可|可以)在 ([^，。]+?) 上(?:查阅|获得|找到)", r"已在 \1 上线", text)
    text = re.sub(r"现在可通过(.+?)在 (.+?) 上提供", r"已在 \2 上线，支持\1", text)
    text = re.sub(r"现在可以在 (.+?) 上与(.+?跨区域推理)", r"已在 \1 上线，支持\2", text)
    text = re.sub(r"现在与(.+?跨区域推理)(?:一起)?在 (.+?) 上可以使用", r"已在 \2 上线，支持\1", text)
    text = re.sub(r"现在可以私自预览 ([^，。]+)", r"已在 \1 开启小范围预览", text)
    text = re.sub(r"用(.+?)来扩大我们的(.+?模型阵容)", r"丰富了平台的\2，同时保留了\1功能", text)
    text = re.sub(r"现在在小范围预览中为 (.+?) 提供", r"已在 \1 开放小范围预览", text)
    text = re.sub(r"已(?:经)?发展到 ([\d.]+[KMBT]?) 请求和 ([\d.]+[KMBT]?) Token\s*横跨 (\d+) 模型",
                  r"已覆盖 \3 个模型，累计处理 \1 次请求和 \2 个 Token", text)
    text = re.sub(r"已(?:经)?发展到 (\d+) 模型的 ([\d.]+[KMBT]?) 请求和 ([\d.]+[KMBT]?) Token",
                  r"已覆盖 \1 个模型，累计处理 \2 次请求和 \3 个 Token", text)
    text = text.replace("拥有 webhooks，", "支持 webhooks、").replace("以及大规模 BYOK 支持", "也支持大规模使用 BYOK")
    text = re.sub(r"你的提供者无法读取你的提示词?", "服务商就无法读取你的提示词", text)
    return re.sub(r"([。？！])。+", r"\1", text).rstrip(",，")


def _batch(texts, folder):
    tokenizer, translator = _model(folder)
    prepared = [_prepare(text) for text in texts]
    tokens = [tokenizer.encode(source, out_type=str) for source, _ in prepared]
    results = translator.translate_batch(tokens, max_batch_size=12, beam_size=3, num_hypotheses=3,
                                         max_decoding_length=160, repetition_penalty=1.2)
    for original, (_, terms), result in zip(texts, prepared, results):
        for candidate in result.hypotheses:
            output = "".join(candidate).replace("▁", " ")
            translated = _restore(output, terms)
            if not translated or not _HAN.search(translated):
                continue
            _cache[original] = translated
            if len(_cache) > 4096:
                _cache.popitem(last=False)
            break


_MONTHS = "January February March April May June July August September October November December".split()


def _label(text):
    """Use title-only vocabulary on short phrases that lack sentence context."""
    if text.casefold() in FRAGMENTS:
        return FRAGMENTS[text.casefold()]
    if text.title() in _MONTHS:
        return str(_MONTHS.index(text.title()) + 1) + " 月"
    if m := re.fullmatch(r"Scaling (.+ API)", text, re.I):
        return m[1] + " 扩容"
    if m := re.fullmatch(r"([\w.-]+) ships your roadmap", text, re.I):
        return m[1] + " 抢先推出你规划中的功能"
    if m := re.fullmatch(r"([\w.-]+) drafters", text, re.I):
        return m[1] + " 草稿模型"
    if m := re.fullmatch(r"(AWS GovCloud) \((US|US-West|US-East)\)(?: Regions?)?", text):
        location = {"US": "美国", "US-West": "美国西部", "US-East": "美国东部"}
        return m[1] + "（" + location[m[2]] + "）"
    if m := re.fullmatch(r"how ([\w.-]+) tests and audits providers", text, re.I):
        return m[1] + " 如何测试和审核服务商"
    if m := re.fullmatch(r"(.+) on ([\w.-]+)", text):
        phrase = FRAGMENTS.get(m[1].casefold())
        if phrase:
            return m[2] + " 的" + phrase
    if text in {"Things", "Pill", "Slack", "Teams"} or re.fullmatch(
        r"[A-Z][a-z]+[A-Z][\w.-]*(?: v?\d+(?:\.\d+)*)?", text
    ):
        return text
    return _literal(text)


def _literal(text):
    """Short, standalone product names and units tend to disappear in translation."""
    source, terms = _prepare(text)
    if re.fullmatch(r"X\d+ and X\d+ in X\d+", source):
        return _restore("X3 中的 X1 和 X2", terms)
    if re.fullmatch(r"X\d+ from X\d+", source):
        return _restore("X2 的 X1", terms)
    if re.fullmatch(r"X\d+(?:(?:,? and |, | )X\d+)*", source):
        return _restore(source.replace(", and ", "和").replace(" and ", "和"), terms)
    if match := re.fullmatch(r"(X\d+) (instances|program|customers)", source, re.I):
        suffix = {"instances": "实例", "customers": "客户", "program": "项目"}
        return _restore(match[1] + suffix[match[2].lower()], terms)
    if re.fullmatch(r"(?:AWS|Amazon)(?: [A-Z][\w.-]*)+(?: \d+(?:\.\d+)*)?", text):
        return text
    return None


def _announcement(text):
    """Keep related quantities and access conditions together in release summaries."""
    source, terms = _prepare(text)
    if (len(terms) == 6 and terms[1].endswith("等级") and
            re.fullmatch(r"X1 now supports X2 from X3 to X4, up from X5 to X6\.", source, re.I)):
        return _restore("X1 将 X2 从 X5 至 X6 级扩展到 X3 至 X4 级。", terms)
    rules = (
        (r"Today, X1 from X2 is available on X3, expanding our open weight model portfolio "
         r"with the security and governance that customers rely on\.",
         "今天，X2 的 X1 已在 X3 上线。我们新增了这款开放权重模型，同时保留了客户依赖的安全和治理功能。"),
        (r"""Here['’]s what you need to do to get those pesky [“"]write with X1[”"] X2 to go away\.""",
         "想关掉烦人的“用 X1 写作”X2？可以这样做。"),
        (r"X1['’]s X2 is now available in X3 for X4 for a limited group of customers\.",
         "X1 的 X2 已在 X4 开放 X3，仅限部分客户使用。"),
        (r"Starting today, the X1 program from X2 is available to X3 customers in X4\.",
         "即日起，X2 的 X1 项目向 X3 客户开放 X4。"),
        (r"Starting today, eligible customers can access X1: X2 from X3 on X4\.",
         "即日起，符合条件的客户可在 X4 使用 X3 的 X1：X2。"),
        (r"Meet X1, X2['’]s newest X3 for X4 and X5, with X6 through X7\.",
         "认识一下 X1，这是 X2 最新的 X3，用于 X4 和 X5，可通过 X7 获得 X6 资格。"),
        (r"We['’]re excited to announce that X1['’]s X2 and X3 are now available on X4 with X5\.",
         "我们很高兴地宣布，X1 的 X2 和 X3 已在 X4 上线，支持 X5。"),
    )
    for pattern, translation in rules:
        if re.fullmatch(pattern, source, re.I):
            return _restore(translation, terms)
    return None


def _format(text):
    text = re.sub(r"(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])", "", text)
    text = re.sub(r"(?<=[\u3400-\u9fff])(?=[A-Za-z0-9$])|(?<=[A-Za-z0-9%])(?=[\u3400-\u9fff])", " ", text)
    text = re.sub(r"\s*([，。！？：、])\s*", r"\1", text)
    text = re.sub(r"” (?=[\u3400-\u9fff])", "”", text)
    return re.sub(r" +", " ", text).strip()


def _render(pattern, parts, original, title):
    if title:
        parts = [part.rstrip("。，,") for part in parts]
    text = _format(pattern.format(*parts))
    if original.endswith(("?", "!")):
        text = text.rstrip("。？！?!") + ("？" if original.endswith("?") else "！")
    return text


def translate_articles(articles):
    """Cache only public fragments. Assemble titles per field, without changing sources."""
    fields = []
    for item in articles:
        for key in ("title", "snippet"):
            text = item.get(key, "")
            if not text or _HAN.search(text) or not re.search("[a-zA-Z]", text):
                continue
            # Product Hunt titles are product names; the tagline describes the product.
            if key == "title" and item.get("source") == "Product Hunt":
                continue
            if key == "title":
                pattern, *parts = headline(text)
            else:
                pattern, parts = "{}", [text]
            fields.append((item, key, pattern, parts))
    if not fields:
        return "ready"
    folder = Path(os.getenv("BRIEF_MODEL_DIR") or os.getenv("DATA_DIR", "./data")) / "translate-en_zh-1_9"
    if not (folder / "model/model.bin").is_file():
        return "missing"
    # Only the neural translations are shared. A phrase such as "May" has
    # different meanings in a headline date and in a full sentence.
    fragments = dict.fromkeys((key, part) for _, key, _, parts in fields for part in parts)
    literals = {(key, part): (_label(part) if key == "title" else _announcement(part))
                for key, part in fragments}
    with _lock:
        pending = list(dict.fromkeys(part for (_, part), value in literals.items()
                                     if not value and part not in _cache))
        if pending:
            try:
                _batch(pending, folder)
            except Exception as exc:
                log.warning("Brief translation unavailable (%s)", type(exc).__name__)
        complete = True
        for item, key, pattern, parts in fields:
            values = [literals[key, part] or _cache.get(part) for part in parts]
            if all(values):
                translated = _render(pattern, values, item[key], key == "title")
                if translated != item[key]:
                    item[key + "_zh"] = translated
                for part in parts:
                    if part in _cache:
                        _cache.move_to_end(part)
            else:
                item["translation_incomplete"] = True
                complete = False
        return "ready" if complete else "partial"
