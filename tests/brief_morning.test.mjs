import test from "node:test";
import assert from "node:assert/strict";
import { editionFrom, morningDue, menuSummary } from "../static/js/briefMorning.js";

const now = new Date(2027, 0, 1, 9, 0);
const time = minutes => new Date(now.getTime() + minutes * 60_000);

test("local 09:00, late launches and wake, once per day", () => {
  assert(!morningDue(undefined, time(-1)));
  assert(morningDue(undefined, now));
  assert(morningDue(time(-1440).getTime(), time(200)));
  assert(morningDue(time(-1).getTime(), time(1)));
  assert(!morningDue(now.getTime(), time(450)));
  assert(!morningDue(now.getTime(), time(1439)));
  assert(morningDue(now.getTime(), time(1440)));
});

const story = (name, n, age) => ({
  url: "https://example.com/" + n, title: "Gemini " + n, title_zh: "Gemini 的更新 " + n,
  published: time(-age * 1440).toISOString(), source: name, official: name === "Google AI",
  hits: { "模型能力": { where: "标题", term: "Gemini" } },
});
const news = {
  as_of: now.toISOString(),
  sources: [{ name: "Google AI", status: "ok" }, { name: "爱范儿", status: "ok" },
    { name: "量子位", status: "error" }],
  articles: [story("Google AI", 1, 1), story("爱范儿", 2, 2), story("爱范儿", 3, 3), story("Google AI", 4, 9)],
};

test("freeze personalized picks, evidence by channel, and separate design hypotheses", () => {
  const edition = JSON.parse(JSON.stringify(editionFrom(news, ["模型能力"], now)));
  const [first] = edition.hot;
  assert.deepEqual(first.evidence.map(a => a.source), ["Google AI", "爱范儿"]);
  assert.equal(first.previous, 1);
  assert.equal(first.count, 2);
  assert(first.signal.includes("新增 爱范儿"));
  assert(first.title && first.feature && first.need && first.test);
  assert.equal(edition.failed[0], "量子位");
  const summary = menuSummary(edition);
  assert.equal(summary.headlines[0], "Google AI · Gemini 的更新 1");
  assert.deepEqual(summary.hot, ["Gemini 2 家"]);
  assert.equal(editionFrom(news, ["模型价格"], now).selected.length, 0);
});

test("outages and empty reads cannot overwrite a previous morning edition", () => {
  assert.equal(editionFrom({ ...news, sources: [{status:"error"}] }, [], now), null);
  assert.equal(editionFrom({ ...news, articles: [] }, [], now), null);
});

test("a matched story keeps a traceable feature cue and an experiment about that feature", () => {
  const example = { ...news.articles[0], title: "Gemini pop-ups in search" };
  const [idea] = editionFrom({ ...news, articles: [example] }, ["模型能力"], now).hot;
  assert.equal(idea.example.url, example.url);
  assert.equal(idea.example.keyword, "pop-ups");
  assert(idea.test.includes("打断"));
});
