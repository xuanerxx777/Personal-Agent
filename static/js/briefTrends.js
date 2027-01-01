// Count distinct publishers in the loaded sample. A repeated mention, an extra
// article or a larger recommendation score never gives one outlet a second vote.
const media = new Set(["量子位", "爱范儿", "TechCrunch"]);
export function sourceType(article) {
  return article.official ? "官方" : media.has(article.source) ? "媒体" : "社区";
}

const week = 7 * 86400000;
const themes = [
  ["AI 智能体", /智能体|智能代理|Agent\s*导演|\b(?:ai|chat|coding|computer|autonomous|browser)[ -]agents?\b|\bagentic\b/i, "挑一项重复工作，找出可以交给助手的第一步和需要你确认的最后一步。"],
  ["AI 视频", /AI\s*(?:短剧|视频|动画)|文生视频|图生视频|视频生成|生成视频|video generation|full.duplex video|AI video|MAGI-\d/i, "挑一个短视频任务，比较从想法到可用片段需要几次返工。"],
  ["AI 搜索", /AI\s*搜索|智能检索|语义检索|\b(?:retrieval|embeddings?|RAG|semantic search|AI search)\b/i, "给同一问题准备两份互相矛盾的资料，看看搜索结果会不会提示分歧。"],
  ["模型价格", null, "挑一个高频任务，把单次费用换算成每完成一次任务的成本，计入失败重试。"],
  ["API 更新", null, "查清现有产品需要改动的接口和上线前必须通过的兼容性测试。"],
  ["编程助手", /编程助手|代码助手|AI 编程|\b(?:copilot|codex|claude code|cursor|coding agents?)\b/i, "试一次从需求到代码审查的完整任务，记录人工接手最多的环节。"],
  ["Claude", /claude/i, "区分模型方发布、云平台接入和终端产品开放，检查你的账号能用到哪一步。"],
  ["Gemini", /gemini/i, "比较开发者接口和终端应用中同一功能的可用范围。"],
  ["GPT 系列", /(?:chat)?gpt(?:\b|[-‑\d]|[\u3400-\u9fff])/i, "用一组相同的真实问题比较版本，记录哪类任务最容易从升级中受益。"],
  ["具身智能", /具身|人形机器人|擎天柱|\b(?:humanoid|robotics|embodied AI)\b/i, "观察演示中的环境条件，想想离开布置好的场景后还需要哪些保护措施。"],
  ["模型接入", /amazon bedrock|模型接入|接入.{0,12}(?:模型|GPT|Claude|Gemini)/i, "把接入条件拆成地区、权限和计费三项，找出离实际试用最远的一项。"],
  ["多模态", null, "给同一个任务分别提供文字与图像，比较用户需要补充几次信息。"],
];

function bucket() {
  return { articles: [], publishers: new Set(), official: new Set(), media: new Set() };
}

export function trendsFor(snapshot) {
  const now = Date.parse(snapshot.as_of);
  const groups = themes.map(([name, pattern, idea]) => ({
    name, pattern, idea, recent: bucket(), previous: bucket(),
  }));
  const byURL = new Map();
  for (const article of snapshot.articles) {
    const age = now - Date.parse(article.published);
    if (!(age >= 0 && age <= 2 * week)) continue;
    const text = article.title + " " + (article.snippet || "");
    const matches = groups.filter(g => g.pattern ? g.pattern.test(text) : article.hits[g.name]);
    if (matches.length) byURL.set(article.url, matches);
    for (const group of matches) {
      const b = age < week ? group.recent : group.previous;
      b.articles.push(article);
      const type = sourceType(article);
      if (type === "社区") continue;
      b.publishers.add(article.source);
      b[type === "官方" ? "official" : "media"].add(article.source);
    }
  }
  const ranked = groups.filter(g => g.recent.publishers.size)
    .sort((a, b) => b.recent.publishers.size - a.recent.publishers.size ||
      a.previous.publishers.size - b.previous.publishers.size ||
      b.recent.official.size - a.recent.official.size);
  return { ranked, byURL };
}
