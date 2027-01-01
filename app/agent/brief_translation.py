"""Batched local translation for public brief text. Keep the source intact."""
from __future__ import annotations

from collections import OrderedDict
from functools import lru_cache
import logging
import os
from pathlib import Path
import re
import threading

log = logging.getLogger(__name__)
_lock = threading.Lock()
_cache: OrderedDict[str, str] = OrderedDict()
_HAN = re.compile(r"[\u3400-\u9fff]")
# Protect product identifiers and quantities from mistranslation, especially "Flash"
# and "Copilot". The X markers are only used inside the offline translation call.
_TERMS = re.compile(
    r"\b(?:Amazon Bedrock|GitHub Copilot|Moonshot AI|OpenRouter Batch API|Batch API|"
    r"OpenAI API|Google Cloud|Google AI|Hugging Face|Anthropic|OpenAI|OpenRouter|"
    r"ChatGPT|Claude(?: (?:Sonnet|Opus|Fable|Haiku|Mythos))?|Mythos|Gemini|DeepSeek|"
    r"Kimi(?: K\d+(?:\.\d+)*)?|GPT(?:[-‑]\w+(?:\.\w+)*)*|Codex|Llama|Qwen|"
    r"GitHub|AWS|API|LLM|SDK|BYOK|webhooks?)"
    r"(?: \d+(?:\.\d+)*)?(?: (?:Flash|Pro|Max|Mini|Lite|Astra))?(?!\w)"
    # Preserve identifiers such as EC2, 3D or M9gd as a unit.
    r"|\b(?:[a-z]+\d+\w*|\d+(?:\.\d+)?[a-z]+)\b"
    r"|[$€£]?\d+(?:[.,]\d+)*(?:%|[KMBT]\b)?", re.I | re.ASCII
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
        terms.append(match.group())
        return f"X{len(terms)}"

    # Reserve source identifiers like X1 as terms, too. A model must return
    # every marker once before we restore a product name or price.
    source = re.sub(r"\bpricier to build\b", "more expensive to build", text, flags=re.I)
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
    "我们兴奋地宣布，": "", "我们很兴奋地宣布，": "", "欧洲(欧盟)地理跨区域推理": "欧盟境内跨区域推理",
    "可以在实时监听和响应你时看到分享的内容": "能查看你分享的内容，同时实时聆听并回应",
    "开放权重模型组合": "开放权重模型阵容",
    "建造成本": "开发成本",
    "分页结果，图像生成，多模态输入": "分页结果、图像生成和多模态输入",
}


def _polish(text):
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r",(?=\s|\D)", "，", text)
    text = re.sub(r"(?<!\d)\.(?=\s|$)|\.$", "。", text)
    text = re.sub(r"\s+:\s+", "：", text)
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
    text = re.sub(r"现在与(.+?跨区域推理)一起在 (.+?) 上可以使用", r"已在 \2 上线，支持\1", text)
    text = re.sub(r"现在可以私自预览 ([^，。]+)", r"已在 \1 开启小范围预览", text)
    text = re.sub(r"用(.+?)来扩大我们的(.+?模型阵容)", r"丰富了平台的\2，同时保留了\1功能", text)
    text = re.sub(r"已发展到 (\d+) 模型的 ([\d.]+[KMBT]?) 请求和 ([\d.]+[KMBT]?) Token",
                  r"已覆盖 \1 个模型，累计处理 \2 次请求和 \3 个 Token", text)
    return text


def _batch(texts, folder):
    tokenizer, translator = _model(folder)
    prepared = [_prepare(text) for text in texts]
    tokens = [tokenizer.encode(source, out_type=str) for source, _ in prepared]
    results = translator.translate_batch(tokens, max_batch_size=12, beam_size=3,
                                         max_decoding_length=160, repetition_penalty=1.2)
    for original, (_, terms), result in zip(texts, prepared, results):
        output = "".join(result.hypotheses[0]).replace("▁", " ")
        translated = _restore(output, terms)
        if translated and _HAN.search(translated):
            _cache[original] = translated
            if len(_cache) > 4096:
                _cache.popitem(last=False)


def translate_articles(articles):
    """Share translations across requests for public feed strings only."""
    fields = [
        (item, key, item[key]) for item in articles for key in ("title", "snippet")
        if item[key] and not _HAN.search(item[key]) and re.search("[a-zA-Z]", item[key])
    ]
    if not fields:
        return "ready"
    folder = Path(os.getenv("BRIEF_MODEL_DIR") or os.getenv("DATA_DIR", "./data")) / "translate-en_zh-1_9"
    if not (folder / "model/model.bin").is_file():
        return "missing"
    with _lock:
        pending = list(dict.fromkeys(text for _, _, text in fields if text not in _cache))
        if pending:
            try:
                _batch(pending, folder)
            except Exception as exc:
                log.warning("Brief translation unavailable (%s)", type(exc).__name__)
        complete = True
        for item, key, text in fields:
            if text in _cache:
                item[key + "_zh"] = _cache[text]
                _cache.move_to_end(text)
            else:
                item["translation_incomplete"] = True
                complete = False
        return "ready" if complete else "partial"
