import { rankBrief } from "./briefRank.js?v=__APP_VERSION__";
import { trendsFor } from "./briefTrends.js?v=__APP_VERSION__";
import { productIdea } from "./briefIdeas.js?v=__APP_VERSION__";

// A morning edition keeps the selection and trend evidence as they were at
// generation. The live view can be reranked independently during the day.
export function morningDue(last, now) {
  const scheduled = new Date(now);
  scheduled.setHours(9, 0, 0, 0);
  return now >= scheduled && (!last || last < scheduled.getTime() || last > now.getTime());
}

export function editionFrom(snapshot, interests, now) {
  const sources = snapshot.sources.filter(s => s.status === "ok");
  if (!sources.length || !snapshot.articles.length) return null;
  const { selected } = rankBrief(snapshot, interests);
  const hot = trendsFor(snapshot).ranked.slice(0, 3).map(g => ({
    name: g.name, count: g.recent.publishers.size, previous: g.previous.publishers.size,
    ...productIdea(g),
    evidence: [...g.recent.publishers].map(source => {
      const article = g.recent.articles.find(a => a.source === source);
      return { source, url: article.url, title: article.title_zh || article.title };
    }),
  }));
  return { created: now.getTime(), selected, hot, sourceCount: sources.length,
    failed: snapshot.sources.filter(s => s.status !== "ok").map(s => s.name) };
}

export function menuSummary(edition) {
  return {
    created: edition.created,
    headlines: edition.selected.map(a => a.source + " · " + (a.title_zh || a.title)),
    hot: edition.hot.map(g => g.name + " " + g.count + " 家"),
    failed: edition.failed.length,
  };
}
