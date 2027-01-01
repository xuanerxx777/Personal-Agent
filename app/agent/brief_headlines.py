"""Translate headline structures separately from the prose inside them.

Only fixed format strings are used as templates. Feed text is always an argument.
An unknown structure goes to the same local model as ordinary sentences.
"""
from __future__ import annotations

import re

# In a release headline, these qualifiers change who can actually use the product.
_PREVIEW = {
    "private preview": "小范围预览",
    "gated preview": "申请制预览",
    "limited preview": "限量预览",
    "public preview": "公开预览",
    "preview": "预览",
    "early access": "抢先体验",
}
_FLAGS = re.I | re.ASCII


def headline(text: str) -> tuple[str, ...]:
    """Return a format string followed by the fragments to translate in one batch."""
    def match(pattern):
        return re.fullmatch(pattern, text, _FLAGS)

    # Never strip a question, an attribution, or a condition off an announcement.
    if text.endswith(("?", "!")):
        return "{}", text
    if m := match(r"When (.+?): (\d+) lessons for (.+?) in (\d{4})"):
        return "当{}时：给 {} 年{}的 {} 条经验", m[1], m[4], m[3], m[2]
    if m := match(r"(.+?)[’']s (\d{4}) year in review: (.+)"):
        return "{} {} 年回顾：{}", *m.groups()
    if m := match(r"(.+?): (?:a )?running list of (.+?) that didn[’']t make it"):
        return "{}：那些没能走下去的{}（持续更新）", *m.groups()
    if m := match(r"(.+?): our favorite (.+?) of (\d{4})"):
        return "{}：我们最喜欢的 {} 年{}", m[1], m[3], m[2]
    if m := match(r"(.+?): (.+)"):
        return "{}：{}", *m.groups()
    if m := match(r"(.+?)[’']s gift to (.+?) in (\d{4}) could be (.+)"):
        return "{} 年，{} 送给{}的“礼物”可能是{}", m[3], m[1], m[2], m[4]
    if re.search(r"\b(?:not|never|no longer|might|may|will be|could be)\b|n['’]t\b", text, _FLAGS):
        return "{}", text
    if m := match(r"(.+?) (?:is|are) now generally available (?:on|in) (.+)"):
        return "{} 已在 {} 正式上线", *m.groups()
    if m := match(r"(.+?) (?:is|are) now generally available"):
        return "{} 已正式开放", m[1]
    if m := match(r"(.+?) (?:(?:is|are) )?now available (?:on|in) (.+?) in (private|public|limited|gated) preview"):
        return "{} 在 {} 开启" + _PREVIEW[m[3].lower() + " preview"], m[1], m[2]
    if m := match(r"How we (?:cut|reduced|lowered) (.+?) by (\d+(?:\.\d+)?%)"):
        return "我们是如何将{}降低 {} 的", *m.groups()
    if m := match(r"(.+?) (cuts?|lowers?|raises?|increases?) (.+?) by (\d+(?:\.\d+)?%)(?: for (.+))?"):
        change = "下调" if m[2].lower().startswith(("cut", "lower")) else "上调"
        if m[5]:
            return "{} 将面向{}的{}" + change + " {}", m[1], m[5], m[3], m[4]
        return "{} 将{}" + change + " {}", m[1], m[3], m[4]
    if m := match(r"(.+?) costs ([$€£][\d.,]+) per ([\d.,]+[KMBT]?) tokens?(?: on (.+?))?\.?"):
        if m[4]:
            return "在 {} 上，{} 每 {} 个 Token 收费 {}", m[4], m[1], m[3], m[2]
        return "{} 每 {} 个 Token 收费 {}", m[1], m[3], m[2]
    if m := match(r"(.+?) launches (.+?) for (.+)"):
        return "{} 面向{}推出{}", m[1], m[3], m[2]
    if m := match(r"(.+?) is coming up with (.+?) that even (.+?) find (.+)"):
        return "{} 想出的{}连{}都觉得{}", *m.groups()
    if m := match(r"A (.+?) for another (machine|computer|robot)"):
        return "献给另一台{}的{}", m[2], m[1]
    if m := match(r"(.+?) has been (.+?), but in private, (.+)"):
        return "{} 一直{}，但私下里，{}", *m.groups()
    if m := match(r"(.+?) will get (.+?) to use,? and (.+?) to build,? in (\d{4})"):
        return "{} 年，{} 的使用成本将{}，开发成本将{}", m[4], m[1], m[2], m[3]
    if m := match(r"(\d+) ways to stick to (?:your )?(\d{4}) resolutions with (.+)"):
        return "用 {} 坚持践行 {} 年新年计划的 {} 种方法", m[3], m[2], m[1]
    if m := match(r"(.+?) (?:is|are) reportedly powered by (.+)"):
        return "据报道，{}背后有{}的助力", *m.groups()
    if m := match(r"(\d{4}) was the year (.+?) became a thing"):
        return "{} 年，{}开始成为一种现象", *m.groups()
    if m := match(r"(.+?) ends (\d{4}) on (.+)"):
        return "{}在{}中告别 {} 年", m[1], m[3], m[2]
    if m := match(r"(.+?) warns (.+?) that (.+?) would make (.+?) [‘'](.+?)[’']"):
        return "{} 警告{}，{}将使{}“{}”", *m.groups()
    preview = "|".join(_PREVIEW)
    available = r"(.+?) (?:(?:is|are) )?(?:now )?available"
    if m := match(available + rf" to (.+?) in ({preview})"):
        return "{} 现面向{}开放" + _PREVIEW[m[3].lower()], m[1], m[2]
    if m := match(rf"(.+?) (?:is |are )?now (?:available )?in ({preview}) (?:for|on|in) (.+)"):
        return "{} 在 {} 开启" + _PREVIEW[m[2].lower()], m[1], m[3]
    if m := match(available + r" on (.+?) with (.+)"):
        return "{} 已在 {} 上线，支持{}", *m.groups()
    if m := match(available + r" on (.+?) in (.+)"):
        return "{} 已在{}的 {} 上线", m[1], m[3], m[2]
    if m := match(available + r" (in|on) (.+)"):
        if m[3].lower() in _PREVIEW:
            return "{} 开启" + _PREVIEW[m[3].lower()], m[1]
        if region := re.fullmatch(r"(\d+) additional (?:AWS )?regions", m[3], _FLAGS):
            return "{} 新增 {} 个可用区域", m[1], region[1]
        if m[3].lower() == "additional regions":
            return "{} 已在更多区域上线", m[1]
        return "{} 已在{}上线", m[1], m[3]
    if m := match(r"Introducing (.+?) with (.+)"):
        return "推出 {}，支持{}", *m.groups()
    if m := match(r"Introducing (.+?) in (.+)"):
        return "在 {} 中推出 {}", m[2], m[1]
    if m := match(r"Introducing (.+)"):
        return "推出 {}", m[1]
    if m := match(r"(.+?) now supports? (.+? levels) from (\d+) to (\d+)"):
        return "{} 的{}现可设为 {} 至 {} 级", *m.groups()
    if m := match(r"(.+?) now supports? up to ([\d.,]+[KMBT]?) (.+)"):
        return "{} 现已支持最多 {} 个{}", *m.groups()
    if m := match(r"(.+?) now supports? (\w+) new locales for (.+)"):
        return "{} 为{}新增 {} 种语言和地区设置", m[1], m[3], m[2]
    if m := match(r"(.+?) now supports? (.+? roles) for (.+)"):
        return "{} 现已支持为 {} 配置{}", m[1], m[3], m[2]
    if m := match(r"(.+?) (?:now supports?|supports) (.+)"):
        return ("{} 现已支持{}" if " now " in text.lower() else "{} 支持{}"), *m.groups()
    if m := match(r"(.+?) (?:now )?lets? you (enable|disable) (.+?) for (.+)"):
        return "{} 允许你为{}" + ("启用" if m[2].lower() == "enable" else "停用") + "{}", m[1], m[4], m[3]
    if m := match(r"(.+?) (?:now )?lets? you (.+)"):
        return "{} 允许你{}", *m.groups()
    if m := match(r"(.+?) (?:now )?adds? (?:a detector for (.+)|(.+) detectors)"):
        return "{} 新增对 {} 的检测", m[1], m[2] or m[3]
    if m := match(r"(.+?) adds (\d+) new (.+?) for (.+)"):
        return "{} 为{}新增 {} 种{}", m[1], m[4], m[2], m[3]
    if m := match(r"(.+?) adds (.+)"):
        return "{} 新增{}", *m.groups()
    if m := match(r"(.+?) (?:app|application) (.+?) now works with (.+)"):
        return "{}应用 {} 现已支持与 {} 配合使用", *m.groups()
    if m := match(r"(.+?) now works with (.+)"):
        return "{} 现已支持与 {} 配合使用", *m.groups()
    if m := match(r"(.+?) (?:gets|finds) the right answer in (\d+(?:\.\d+)?%) fewer steps with (.+)"):
        return "使用 {} 后，{} 得出正确答案所需的步骤减少了 {}", m[3], m[1], m[2]
    if m := match(r"Up to (\d+(?:\.\d+)?)x faster (.+?) on (.+?) with (.+)"):
        return "借助 {}，{} 在{}上的运行速度最高可达原来的 {} 倍", m[4], m[2], m[3], m[1]
    if m := match(r"How to get (?:the )?(.+?) in (?:your )?(.+?) to go away"):
        return "如何关闭 {} 中的{}", m[2], m[1]
    if m := match(r"How we (built|created|designed) (.+?) (?:in|for) (.+)"):
        return "我们是如何为 {} " + ("设计" if m[1].lower() == "designed" else "打造") + " {} 的", m[3], m[2]
    if m := match(r"(\d+) of our (biggest|most helpful|best) (.+?) (?:of|in) (\d{4})"):
        adjective = {"biggest": "最重要", "most helpful": "最实用", "best": "最佳"}[m[2].lower()]
        return "我们在 {} 年" + adjective + "的 {} 项{}", m[4], m[1], m[3]
    if m := match(r"The latest (.+?) news we announced in ([a-z]+) (\d{4})"):
        return "{} 年{}，我们发布的最新 {} 动态", m[3], m[2], m[1]
    if m := match(r"(.+?)[’']s biggest startup bets since (\d{4}), (.+)"):
        return "{}：{} 自 {} 年以来对初创企业的最大几笔投资", m[3], m[1], m[2]
    if m := match(r"(?:A )?study finds (.+?) abandon (.+?) when (.+)"):
        return "研究发现，{}时，{}会放弃{}", m[3], m[1], m[2]
    if m := match(r"(?:A )?study finds (.+)"):
        return "研究发现，{}", m[1]
    if m := match(r"(.+?) says (.+?) could become more profitable than (.+)"):
        return "{} 表示，{}未来可能比{}更赚钱", *m.groups()
    if m := match(r"(.+?) says (?:it[’']s|it is) adding guardrails to prevent (.+?) from (.+)"):
        return "{} 表示，正新增防护措施，防止 {} {}", *m.groups()
    if m := match(r"(.+?) says (.+)"):
        return "{} 表示，{}", *m.groups()
    if m := match(r"(.+?) and more in (.+)"):
        return "{} 新增{}等功能", m[2], m[1]
    if m := match(r"(.+?) preview on by default and (.+)"):
        return "{}预览默认开启，另有{}", *m.groups()
    if m := match(r"(.+?) simplifies (.+?) for faster integration"):
        return "{} 简化 {}，加快集成速度", *m.groups()
    if m := match(r"(.+?) helps (.+?) make progress on decades-old problems"):
        return "{} 帮助{}在困扰多年的难题上取得进展", *m.groups()
    return "{}", text


# Only use ambiguous translations for a whole headline fragment, not inside arbitrary prose.
# For instance, Sonnet is usually a model but can also be a poem.
FRAGMENTS = {
    "api prices": "API 价格", "api pricing": "API 定价", "inference costs": "推理成本",
    "developers": "开发者", "tokens": "Token", "a new model": "新模型",
    "math": "数学思路", "experts": "专家", "strange": "奇怪",
    "the ai graveyard": "AI 墓地", "projects and startups": "项目和初创公司",
    "we dug, we pestered, we published": "我们深挖、追问，最终刊发",
    "selling a sunny story about ai": "对外描绘 AI 的美好前景",
    "its chief ai officer painted a different picture": "其首席 AI 官却给出了另一番描述",
    "xpeng ceo": "小鹏汽车 CEO", "its cars": "自家的汽车",
    "cheaper": "更低", "pricier": "更高", "more expensive": "更高",
    "announcements": "公告", "workers": "上班族", "search": "搜索",
    "more security holes to patch": "更多等着修补的安全漏洞",
    "popular to-do": "热门待办事项", "trump": "特朗普", "republicans": "共和党人",
    "chip export bill": "芯片出口法案", "attack on taiwan": "对台袭击", "inevitable": "不可避免",
    "weakening cryptography": "削弱加密保护", "asia-pacific": "亚太地区",
    "high cyber alert": "高度网络戒备", "north korean crypto hacks": "朝鲜针对加密货币的黑客攻击",
    "ai and social engineering": "AI 和社会工程手段",
    "safe medical advice": "原本安全的医疗建议", "users push back": "用户提出质疑",
    "ai pace-quitting": "因担忧 AI 发展过快而离职", "sonnet": "十四行诗", "machine": "机器",
    "laptops and phones": "笔记本电脑和手机", "voices": "语音", "from prompt to action": "从提示词到行动",
    "reliable and half-price inference at scale": "以半价提供可靠的大规模推理",
    "securing the inference supply chain": "保障推理供应链安全",
    "the agentic era": "智能体时代", "staying in the loop": "让人持续参与",
    "alerts for generic patterns": "针对通用匹配模式的警报",
    "organizations and ous in allowed amis": "在 Allowed AMIs 中使用组织和组织单元（OU）",
    "self-service account reopening": "自助重新开通账户",
    "changing database encryption with minimal downtime": "以极短的停机时间更改数据库加密设置",
    "fips mode for service-to-service communication": "在服务间通信中使用 FIPS 模式",
    "custom rule limits for individual security groups": "为单个安全组自定义规则数量上限",
    "shared managed login branding": "共用托管登录页面的品牌样式",
    "three-active multi-region cluster peering": "跨区域三活集群对等连接",
    "provider canary testing": "服务商金丝雀测试", "issue timeline": "议题时间线",
    "draft issue status": "议题草稿状态", "cases apis": "Cases API",
    "automations cron trigger": "自动化任务的定时触发器",
    "copilot for jetbrains": "JetBrains 版 Copilot",
    "physicists": "物理学家", "windows desktop os": "Windows 桌面操作系统",
    "provider security transparency": "服务商安全透明度", "secret scanning": "密钥扫描",
    "identity and access management (iam) roles": "身份与访问管理（IAM）角色",
    "agentic voice experiences": "智能体语音体验", "four": "四",
}
