import test from "node:test";
import assert from "node:assert/strict";
import { rankBrief } from "../static/js/briefRank.js";

const price = "模型价格";
const capability = "模型能力";
const interests = [price, capability];
const as_of = "2026-12-29T00:00:00Z";
const titleHit = { where: "标题" };
const article = (n) => ({
  title: "Model " + n, source: "Source " + n, official: true, published: as_of,
  hits: { [capability]: titleHit },
});
const discounted = {
  ...article(6), published: "2026-12-20T00:00:00Z", hits: { [price]: titleHit },
};
const articles = [1, 2, 3, 4, 5].map(article);

test("pricing changes ranking without changing recall", () => {
  const snapshot = { as_of, articles: [...articles, discounted] };
  const baseline = rankBrief(snapshot, interests, 0);
  const weighted = rankBrief(snapshot, interests);
  assert.equal(weighted.matched, baseline.matched);
  assert.equal(baseline.selected.length, 5);
  assert(!baseline.selected.some(a => a.topic === price));
  assert.equal(weighted.selected[0].topic, price);
  assert(!rankBrief(snapshot, [capability]).selected.some(a => a.topic === price));
});

test("price and translated title cannot override source priority or original ranking signals", () => {
  const story = { ...discounted, official: false, title_zh: "模型发布" };
  const snapshot = { as_of, articles: [...articles, story] };
  const { selected } = rankBrief(snapshot, interests);
  assert(selected.every(a => a.official));
  const onlyPrice = rankBrief(snapshot, [price]).selected[0];
  assert.equal(onlyPrice.score, 8);
  assert.equal(onlyPrice.announcement, false);
});
