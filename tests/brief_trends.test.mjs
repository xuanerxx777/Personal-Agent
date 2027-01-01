import test from "node:test";
import assert from "node:assert/strict";
import { trendsFor } from "../static/js/briefTrends.js";
import { studyFor } from "../static/js/briefStudy.js";

const as_of = "2027-01-01T00:00:00Z";
let id = 0;
function item(source, title, days = 1, official = false) {
  return { source, title, official, snippet: "", hits: {}, url: "https://example.com/" + ++id,
    published: new Date(Date.parse(as_of) - days * 86400000).toISOString() };
}

test("count publishers once, separate platforms, compare equal windows", () => {
  const articles = [
    item("量子位", "AI 智能体"), item("量子位", "AI agents"), item("GitHub", "Coding agents", 3, true),
    item("TechCrunch", "AI agents", 7), item("Product Hunt", "AI agent"),
    item("AWS", "Amazon Connect agents handle calls", 1, true),
    item("爱范儿", "AI 智能体", 15), item("爱范儿", "AI 智能体", -1),
    item("爱范儿", "Gemini"), item("TechCrunch", "Gemini"), item("爱范儿", "Gemini", 3),
  ];
  const { ranked, byURL } = trendsFor({ as_of, articles });
  assert.deepEqual(ranked.map(g => g.name), ["Gemini", "AI 智能体", "编程助手"]);
  assert.equal(ranked[1].recent.publishers.size, 2);
  assert.equal(ranked[1].recent.official.size, 1);
  assert.equal(ranked[1].recent.media.size, 1);
  assert.equal(ranked[1].recent.articles.length, 4);
  assert.equal(ranked[1].previous.publishers.size, 1);
  assert(!byURL.has(articles[5].url));
});

test("unmatched and community-only coverage cannot generate a hot rank", () => {
  const articles = [item("Product Hunt", "Claude"), item("量子位", "天气")];
  const result = trendsFor({ as_of, articles });
  assert.equal(result.ranked.length, 0);
  assert.equal(result.byURL.get(articles[0].url)[0].recent.publishers.size, 0);
  assert(!result.byURL.has(articles[1].url));
});

test("reading guides select specific concepts before generic topics and give answer feedback", () => {
  for (const [title, name] of [["Batch API", "batch"], ["Private preview", "preview"],
    ["Full-duplex video", "duplex"], ["Amazon Bedrock with cross-region inference", "region"],
    ["Amazon Bedrock", "access"], ["New announcement", "evidence"]]) {
    const guide = studyFor(item("OpenAI", title));
    assert.equal(guide.id, name);
    assert.equal(new Set(guide.choices).size, 3);
    assert(guide.choices[guide.answer] && guide.reason && guide.idea && guide.technical && guide.simple);
  }
});
