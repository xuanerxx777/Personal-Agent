// Count distinct publishers in the loaded sample. A repeated mention, an extra
// article or a larger recommendation score never gives one outlet a second vote.
const media = new Set(["量子位", "爱范儿", "TechCrunch"]);
export function sourceType(article) {
  return article.official ? "官方" : media.has(article.source) ? "媒体" : "社区";
}

const week = 7 * 86400000;
const themes = [
  ["AI 智能体", /智能体|智能代理|Agent\s*导演|\b(?:ai|chat|coding|computer|autonomous|browser)[ -]agents?\b|\bagentic\b/i],
  ["AI 视频", /AI\s*(?:短剧|视频|动画)|文生视频|图生视频|视频生成|生成视频|video generation|full.duplex video|AI video|MAGI-\d/i],
  ["AI 搜索", /AI\s*搜索|智能检索|语义检索|\b(?:retrieval|embeddings?|RAG|semantic search|AI search)\b/i],
  ["模型价格", null],
  ["API 更新", null],
  ["编程助手", /编程助手|代码助手|AI 编程|\b(?:copilot|codex|claude code|cursor|coding agents?)\b/i],
  ["Claude", /claude/i],
  ["Gemini", /gemini/i],
  ["GPT 系列", /(?:chat)?gpt(?:\b|[-‑\d]|[\u3400-\u9fff])/i],
  ["具身智能", /具身|人形机器人|擎天柱|\b(?:humanoid|robotics|embodied AI)\b/i],
  ["模型接入", /amazon bedrock|模型接入|接入.{0,12}(?:模型|GPT|Claude|Gemini)/i],
  ["多模态", null],
];

function bucket() {
  return { articles: [], publishers: new Set(), official: new Set(), media: new Set() };
}

export function trendsFor(snapshot) {
  const now = Date.parse(snapshot.as_of);
  const groups = themes.map(([name, pattern]) => ({
    name, pattern, recent: bucket(), previous: bucket(),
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
