import { $, h, icon } from "./core.js?v=__APP_VERSION__";
import { api } from "./api.js?v=__APP_VERSION__";
import { ensureSession, sessionReady } from "./identity.js?v=__APP_VERSION__";
import { rankBrief, nextAction, whyRead, priceWeight } from "./briefRank.js?v=__APP_VERSION__";

import { sourceType, trendsFor } from "./briefTrends.js?v=__APP_VERSION__";
import { studyFor } from "./briefStudy.js?v=__APP_VERSION__";

import { productIdea, experimentFor } from "./briefIdeas.js?v=__APP_VERSION__";
import { editionFrom, menuSummary, morningDue } from "./briefMorning.js?v=__APP_VERSION__";

const sections = {
  today: ["今日简报", "sunrise"],
  all: ["全部资讯", "layers"],
  saved: ["稍后阅读", "bookmark"],
  notes: ["知识卡", "book"],
};
const brands = {
  "OpenRouter": ["OR", "#e8e3ff", "#6d4dcb"],
  "TechCrunch": ["TC", "#daf8e7", "#008343"],
  "Product Hunt": ["P", "#fe6440", "#fff"],
  "AWS": ["AW", "#fff1d8", "#89500f"],
  "OpenAI": ["O", "#e3eee8", "#23533f"],
  "Google AI": ["G", "#e8effe", "#3364ce"],
  "GitHub": ["GH", "#202925", "#fff"],
  "Hugging Face": ["HF", "#fff2c9", "#885a03"],
  "量子位": ["量", "#e4f5ff", "#0478b1"],
  "爱范儿": ["爱", "#ffebe8", "#c94432"],
};
const defaults = ["模型能力", "模型价格", "API 更新"];
let snapshot = { articles: [], sources: [], topics: [] };
let trends = trendsFor(snapshot);
let page = "today";
let source = "";
let busy = false;
let storageKey;
let preferences = { language: "zh", interests: defaults, passed: {}, saved: {}, notes: {} };
let messageTimer;

const button = (text, symbol, action, style = "tool") =>
  h("button", { type: "button", class: style, onClick: action }, [symbol && icon(symbol), text]);
const para = (text, style = "help") => h("p", { class: style, text });
const row = (text, value) => h("div", { class: "row" }, [text, h("strong", { text: value })]);
const count = records => Object.keys(records).length;
const dateText = (value, options) => new Date(value).toLocaleDateString("zh-CN", options);

function link(url, title, style = "") {
  const el = h("a", { class: style, target: "_blank", rel: "noopener noreferrer", text: title });
  if (/^https?:\/\//i.test(url)) el.href = url;
  return el;
}

function badge(name) {
  const [label, background, color] = brands[name] || [name[0], "#eee", "#333"];
  const node = h("span", { class: "badge", text: label, "aria-hidden": "true" });
  node.style.setProperty("--tint", background);
  node.style.setProperty("--label", color);
  return node;
}

function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $("toast").hidden = true; }, 2800);
}

function save(changes) {
  const next = { ...preferences, ...changes };
  try {
    if (!storageKey || !sessionReady()) throw new Error("session");
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    const message = "保存失败，请检查浏览器存储空间或刷新会话。";
    if ($("dialog").open) $("dialogBody").prepend(para(message));
    else toast(message);
    return false;
  }
  preferences = next;
  render();
  return true;
}

function showDialog(title, ...content) {
  $("dialogTitle").textContent = title;
  $("dialogBody").replaceChildren(...content);
  if (!$("dialog").open) $("dialog").showModal();
  $("dialog").scrollTop = 0;
}

function navigate(section, feed = "") {
  openRows.clear();
  page = section;
  source = feed;
  $("search").value = "";
  render();
  window.scrollTo(0, 0);
}

function navigation() {
  const counts = { saved: count(preferences.saved), notes: count(preferences.notes) };
  $("nav").replaceChildren(...Object.entries(sections).map(([key, [name, symbol]]) => {
    const entry = button(name, symbol, () => navigate(key), "");
    if (page === key) entry.setAttribute("aria-current", "page");
    if (counts[key]) entry.append(h("small", { text: counts[key] }));
    return entry;
  }));
  $("feeds").replaceChildren(...snapshot.sources.map(feed => {
    const ok = feed.status === "ok";
    const total = snapshot.articles.filter(item => item.source === feed.name).length;
    const entry = button("", null, () => navigate("all", feed.name),
      feed.name === source ? "source active" : "source");
    entry.append(badge(feed.name), feed.name, h("small", { text: ok ? total : "异常", class: ok ? "" : "error" }));
    return entry;
  }));
}

function topics(target) {
  target.replaceChildren(...snapshot.topics.map(name => {
    const selected = preferences.interests.includes(name);
    const entry = button(name, selected ? "check" : "plus", () => {
      const interests = selected ? preferences.interests.filter(item => item !== name)
        : [...preferences.interests, name];
      if (!interests.length) {
        entry.setAttribute("title", "请至少保留一个关注主题");
        if ($("dialog").open) $("topicHint").textContent = "请至少保留一个关注主题。";
        else toast("请至少保留一个关注主题");
        return;
      }
      if (save({ interests })) {
        if (target !== $("topics")) topics(target);
        target.children[snapshot.topics.indexOf(name)].focus({ preventScroll: true });
      }
    }, "topic");
    entry.setAttribute("aria-pressed", String(selected));
    return entry;
  }));
}

function coverage() {
  if (!snapshot.as_of) return "";
  const missing = preferences.interests.filter(topic =>
    !snapshot.articles.some(article => article.hits[topic]));
  if (!missing.length) return "";
  return "本期未匹配到「" + missing.join("」「") + "」相关条目。";
}

function showTopics() {
  const list = h("div", { class: "topic-list" });
  topics(list);
  showDialog("我的关注", list, h("p", { class: "help", id: "topicHint", text: coverage() || "选择主题后，精选会立即更新。" }));
}

function comparePrices(selected) {
  if (!preferences.interests.includes("模型价格")) return [];
  const baseline = rankBrief(snapshot, preferences.interests, 0).selected;
  const position = (items, url) => {
    const i = items.findIndex(a => a.url === url);
    return i < 0 ? "未入选" : "第 " + (i + 1) + " 名";
  };
  const prices = selected.filter(a => a.topic === "模型价格");
  const results = prices.map(a => row(a.source + " · " + display(a, "title"),
    position(baseline, a.url) + " → " + position(selected, a.url)));
  return [h("h3", { text: "价格加权有什么影响？" }),
    para("用同一批资讯比较排名。左侧不加分，右侧给价格线索加 " + priceWeight + " 分。"),
    ...(results.length ? results : [para("本期加权后仍没有价格类资讯入选。")])];
}

function pipeline() {
  const { matched, selected } = rankBrief(snapshot, preferences.interests);
  const total = snapshot.sources.reduce((sum, feed) => sum + feed.count, 0);
  const feeds = snapshot.sources.map(feed => {
    const status = feed.status !== "ok" ? "读取失败" : (feed.cached ? "缓存" : "已读取") + " · " + feed.count + " 条";
    return h("div", { class: "row" }, [link(feed.url, feed.name + " ↗"), status]);
  });
  showDialog("这期简报是怎么选的？",
    row("订阅源返回", total + " 条"),
    row("近 " + snapshot.window_days + " 天内，标题与链接有效", snapshot.articles.length + snapshot.duplicates),
    row("按链接和标题去重后", snapshot.articles.length),
    row("命中关注主题", matched),
    row("本期精选", selected.length),
    ...comparePrices(selected),
    h("h3", { text: "排序规则" }),
    para("优先展示来自 OpenAI、Google AI、AWS、OpenRouter 和 GitHub 官方渠道的相关条目。相同主题和模型版本已被官方覆盖时，跳过匹配到的二手报道。不同平台的开放条件可能不同，分别保留。"),
    para("组内按规则计分。标题命中 4 分，仅摘要命中 2 分。关注模型价格时，匹配该主题的文章加 " + priceWeight + " 分。发布、预览或停用等信号加 3 分。近 3 天加 3 分，4 至 7 天加 2 分。多命中一个主题加 1 分，最多加 2 分。同分优先新文章。每组先从每源选至多 2 条，再补足名额。"),
    h("h3", { text: "本期信息源" }), ...feeds,
    para("每个源最多读取最近 50 篇，缓存 30 分钟。点来源名称可查看订阅地址。"),
    h("footer", {}, [button("按时间查看候选", "layers", () => {
      $("dialog").close();
      navigate("all");
    }, "secondary")]));
}

function toggleSaved(article) {
  const saved = { ...preferences.saved };
  const exists = Boolean(saved[article.url]);
  if (exists) delete saved[article.url];
  else saved[article.url] = article;
  if (save({ saved })) toast(exists ? "已从稍后阅读移除" : "已加入稍后阅读");
}

function editNote(article) {
  const note = preferences.notes[article.url];
  const fields = [
    ["principle", "原理 · 用自己的话解释", "它是怎么工作的？哪些细节在原文里还没有说明？"],
    ["scenario", "适用场景", "谁在什么任务中能用上？请举一个具体例子。"],
    ["limits", "局限与开放条件", "哪些输入、套餐、地区或调用方式受限？哪些结论仍待核实？"],
  ];
  const form = h("form");
  const inputs = {};
  for (const [key, label, hint] of fields) {
    const input = h("textarea", { rows: 3, maxlength: 3000, placeholder: hint, value: note?.[key] || "" });
    inputs[key] = input;
    form.append(h("label", {}, [label, input]));
  }
  const footer = h("footer");
  if (note) {
    const remove = button("删除", null, () => {
      if (remove.textContent === "删除") {
        remove.textContent = "确认删除";
        return;
      }
      const notes = { ...preferences.notes };
      delete notes[article.url];
      if (save({ notes })) $("dialog").close();
    }, "remove");
    footer.append(remove);
  }
  const read = () => Object.fromEntries(fields.map(([key]) => [key, inputs[key].value.trim()]));
  const download = button("导出 Markdown", "download", () => {
    const values = read();
    const lines = ["# " + display(article, "title"), "[" + article.source + "](" + article.url + ") · " + article.published.slice(0, 10),
      "## 核对重点", nextAction(article)];
    if (article.title_zh && preferences.language === "zh") lines.splice(1, 0, article.title);
    for (const [key, label] of fields) lines.push("## " + label, values[key]);
    const url = URL.createObjectURL(new Blob([lines.join("\n\n")], { type: "text/markdown;charset=utf-8" }));
    const a = h("a", { href: url, download: "AI 玩意儿-" + display(article, "title").slice(0, 36).replace(/[\\/:*?"<>|]/g, "") + ".md" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "secondary");
  const submit = h("button", { type: "submit", class: "primary", text: "保存知识卡" });
  footer.append(download, submit);
  const hint = para("可以先存草稿。写完三项后计入学习进度，知识卡保存在当前浏览器。");
  form.append(hint, footer);
  form.onsubmit = event => {
    event.preventDefault();
    const values = read();
    if (!Object.values(values).some(Boolean)) {
      hint.textContent = "请至少填写一项。";
      inputs.principle.focus();
      return;
    }
    const updated = { ...values, article, updated: Date.now() };
    if (save({ notes: { ...preferences.notes, [article.url]: updated } })) {
      $("dialog").close();
      toast(isComplete(updated) ? "已完成一张知识卡" : "知识卡草稿已保存");
    }
  };
  showDialog("知识卡", h("h3", {}, [link(article.url, display(article, "title"))]), para(nextAction(article)), form);
}

function isComplete(note) {
  return Boolean(note?.principle?.trim() && note.scenario?.trim() && note.limits?.trim());
}

function display(item, key) {
  return preferences.language === "zh" && item[key + "_zh"] || item[key];
}

// Bring older bookmarks up to date without replacing the saved source or the user's notes.
function withTranslation(item) {
  const current = snapshot.articles.find(a => a.url === item.url && a.title === item.title);
  if (!current) return item;
  return { ...item, title_zh: current.title_zh || item.title_zh,
    snippet_zh: (current.snippet === item.snippet && current.snippet_zh) || item.snippet_zh };
}

function movement(group) {
  const diff = group.recent.publishers.size - group.previous.publishers.size;
  return h("span", { class: "delta " + (diff > 0 ? "up" : diff < 0 ? "down" : ""),
    text: diff ? (diff > 0 ? "↑ " : "↓ ") + Math.abs(diff) : "持平" });
}

function trendList(groups) {
  const list = h("div", { class: "trends" });
  for (const g of groups) {
    const bucket = g.recent;
    const position = trends.ranked.indexOf(g) + 1;
    const entry = button("", null, () => showTrend(g), "trend-entry");
    entry.append(h("span", { class: "rank", text: String(position).padStart(2, "0") }),
      h("span", { class: "trend-title" }, [h("strong", { text: g.name }),
        h("small", { text: bucket.official.size + " 官方 · " + bucket.media.size + " 媒体" })]),
      h("strong", { text: bucket.publishers.size + " 家" }), movement(g));
    list.append(entry);
  }
  if (!groups.length) list.append(para(busy ? "正在核对各渠道的报道…" : "近 7 天暂无可统计的报道。"));
  return list;
}

function allTrends() {
  showDialog("热点榜", para("按近 7 天提到话题的官方和媒体渠道数排序。箭头表示比前 7 天增减几家。同数时优先展示增长较多、官方渠道较多的话题。"),
    trendList(trends.ranked), para(method));
}

const method = "按原始标题与摘要中的关键词匹配。每个渠道每个话题只计一次，社区线索不计入。每源最多取 50 篇，缺稿、转载或抓取失败会影响结果。热度只代表本次样本的渠道覆盖，不代表全网浏览量。";

function showTrend(g) {
  const idea = productIdea(g);
  const stamp = new Date(snapshot.as_of).toLocaleString("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const content = [row("近 7 天 · " + g.recent.official.size + " 官方 / " + g.recent.media.size + " 媒体", g.recent.publishers.size + " 家"),
    row("前 7 天", g.previous.publishers.size + " 家"),
    para(idea.signal, "source-change"), ideaPanel(idea),
    para("统计截至 " + stamp + "。" + method)];
  for (const [label, bucket] of [["近 7 天", g.recent], ["前 7 天", g.previous]]) {
    const groups = new Map();
    for (const a of bucket.articles) {
      const channel = sourceType(a) + " · " + a.source;
      if (!groups.has(channel)) groups.set(channel, []);
      groups.get(channel).push(a);
    }
    const counted = [...groups.entries()].filter(([key]) => !key.startsWith("社区"));
    const community = [...groups.entries()].filter(([key]) => key.startsWith("社区"));
    const details = h("details", { class: "evidence", open: bucket === g.recent || !g.recent.articles.length },
      [h("summary", { text: label + " · " + bucket.publishers.size + " 家渠道" })]);
    if (!counted.length) details.append(para("这段时间的样本里没有官方或媒体报道。"));
    for (const [channel, items] of [...counted, ...community]) {
      details.append(h("h4", { text: channel + (channel.startsWith("社区") ? "（不计入热度）" : "") }));
      for (const a of items) {
        const keyword = g.pattern ? (a.title + " " + a.snippet).match(g.pattern)[0] : a.hits[g.name].term;
        const sourceLink = link(a.url, display(a, "title") + " ↗");
        sourceLink.append(h("small", { text: (a.title.includes(keyword) ? "标题" : "摘要") + "提到「" + keyword + "」" }));
        details.append(h("div", { class: "story" }, [
          h("time", { text: dateText(a.published, { month: "numeric", day: "numeric" }) }),
          sourceLink, button("解读", null, () => showGuide(a, g)),
        ]));
      }
    }
    content.push(details);
  }
  content.push(button("查看全部热点", "layers", allTrends, "secondary"));
  showDialog(g.name + " · 话题热度", ...content);
}

function heat(item) {
  const match = trends.byURL.get(item.url)?.[0];
  if (!match) return h("span", { class: "no-heat", text: "话题热度暂无数据" });
  const entry = button(match.name + " · 近 7 天 " + match.recent.publishers.size + " 家提及", "layers",
    () => showTrend(match), "heat");
  entry.title = "查看话题热度的渠道明细";
  entry.append(icon("arrow"));
  return entry;
}

function passed(article, guide = studyFor(article)) {
  return preferences.passed[article.url] === guide.id;
}

function showGuide(article, group) {
  const guide = studyFor(article);
  const related = group || trends.byURL.get(article.url)?.[0];
  const feedback = h("p", { role: "status", class: "feedback" });
  const quiz = h("section", { class: "quiz" }, [
    h("b", { text: "一分钟自测" }), h("p", { text: guide.question }),
  ]);
  const options = guide.choices.map((choice, i) => {
    const answer = button(String.fromCharCode(65 + i) + "　" + choice, null, () => {
      const correct = i === guide.answer;
      for (const other of options) other.classList.remove("incorrect", "correct");
      answer.classList.add(correct ? "correct" : "incorrect");
      feedback.textContent = (correct ? "答对了。" : "再想想。") + guide.reason;
      if (correct && !passed(article, guide)) {
        save({ passed: { ...preferences.passed, [article.url]: guide.id } });
      }
      feedback.scrollIntoView({ block: "nearest" });
    }, "answer");
    return answer;
  });
  quiz.append(...options, feedback);
  if (passed(article, guide)) feedback.textContent = "这道题你已经答对过，可以再练一次。";
  const footer = h("footer", {}, [
    group && button("返回热点", null, () => showTrend(group), "secondary"),
    button("写知识卡", "edit", () => editNote(article), "primary"),
  ]);
  showDialog("读懂这条 · " + guide.name,
    h("h3", {}, [link(article.url, display(article, "title") + " ↗")]),
    para(article.source + " · " + sourceType(article) + " · " + dateText(article.published) + "　以下为概念解读与试验建议"),
    ...(article.snippet ? [h("details", { class: "excerpt-toggle" }, [
      h("summary", { text: "回看资讯摘要" }), para(display(article, "snippet")),
    ])] : []),
    h("div", { class: "guide" }, [
      h("b", { text: "通俗解释" }), para(guide.simple, "explain"),
      h("b", { text: "技术原理" }), para(guide.technical, "explain"),
    ]),
    h("section", { class: "suggestion" }, [h("b", { text: "产品经理视角" }), para(guide.idea, "explain")]),
    ...(related ? [h("details", { class: "excerpt-toggle" }, [
      h("summary", { text: related.name + " · 功能借鉴与需求假设" }), ideaPanel(productIdea(related)),
    ])] : []),
    quiz, footer);
}

const desktop = matchMedia("(min-width: 720px)");
const openRows = new Set();
function updateRowControl() {
  const total = $("results").querySelectorAll(".headline").length;
  const expanded = total && !$("results").querySelector(".headline[aria-expanded=false]");
  $("toggleRows").hidden = !desktop.matches || !total;
  $("toggleRows").textContent = expanded ? "收起全部" : "展开全部";
}

function disclosure(card, item, title) {
  const heading = button("", null, () => {
    if (openRows.has(item.url)) openRows.delete(item.url);
    else openRows.add(item.url);
    syncRow();
    updateRowControl();
    if (card.getBoundingClientRect().bottom > innerHeight && openRows.has(item.url))
      card.scrollIntoView({ block: "nearest" });
  }, "headline");
  function syncRow() {
    const expanded = openRows.has(item.url);
    card.classList.toggle("compact", !expanded);
    heading.setAttribute("aria-expanded", String(expanded));
    heading.title = (expanded ? "收起详情" : "展开详情") + " · " + title;
  }
  syncRow();
  heading.append(h("span", { text: title }), icon("down"));
  heading.onkeydown = event => {
    const direction = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (direction) {
      event.preventDefault();
      const sibling = direction > 0 ? card.nextElementSibling : card.previousElementSibling;
      sibling?.querySelector(".headline")?.focus();
    }
    if (event.key === "Escape" && openRows.has(item.url)) heading.click();
  };
  card.onclick = event => {
    if (event.target.closest("button,a") || window.getSelection()?.toString()) return;
    heading.click();
  };
  return heading;
}

function articleCard(item) {
  const note = preferences.notes[item.url];
  const bookmarked = Boolean(preferences.saved[item.url]);
  const bookmark = button("", "bookmark", () => toggleSaved(item), "bookmark");
  bookmark.title = bookmarked ? "从稍后阅读移除" : "加入稍后阅读";
  bookmark.setAttribute("aria-label", bookmark.title);
  bookmark.setAttribute("aria-pressed", String(bookmarked));
  const original = link(item.url, "阅读原文");
  original.append(icon("upRight"));
  const topic = item.topic || Object.keys(item.hits)[0];
  const title = display(item, "title");
  const card = h("article", { class: "article" });
  const heatEntry = page !== "notes" && heat(item);
  card.append(
    h("div", { class: "meta" }, [
      badge(item.source), link(item.url, item.source, "publisher"),
      h("span", { class: item.official ? "verified" : "outlet" }, [item.official && icon("check"), sourceType(item)]),
      h("time", { datetime: item.published, text: dateText(item.published, { month: "short", day: "numeric" }) }),
      topic && h("span", { class: "tag", dataset: { topic }, text: topic }),
      desktop.matches && heatEntry, bookmark,
    ]),
    h("h3", {}, [desktop.matches ? disclosure(card, item, title) : link(item.url, title)]),
  );
  if (!desktop.matches && heatEntry) card.append(heatEntry);
  if (page === "notes") {
    card.append(para(note.principle || note.scenario || note.limits, "excerpt"));
  } else {
    if (item.snippet) card.append(para(display(item, "snippet"), "excerpt"));
    if (preferences.language === "zh" && item.translation_incomplete) {
      card.append(para("部分内容未能可靠翻译，已保留原文。"));
    }
    if (page === "today") {
      card.append(h("div", { class: "tips" }, [
        h("p", { class: "reason" }, [h("b", {}, [icon("sun"), "推荐理由"]), whyRead(item)]),
        h("p", { class: "task" }, [h("b", {}, [icon("target"), "下一步"]), nextAction(item)]),
      ]));
    }
  }
  card.append(h("div", { class: "actions" }, [original,
    page !== "notes" && button(passed(item) ? "自测已通过" : "解读与自测", passed(item) ? "check" : "book",
      () => showGuide(item), "study"),
    button(note ? (isComplete(note) ? "查看知识卡" : "继续写卡") : "写知识卡", note ? "book" : "edit", () => editNote(item), note ? "secondary" : "primary")]));
  return card;
}

function learning(selected) {
  const done = selected.filter(item => isComplete(preferences.notes[item.url])).length;
  const panel = $("learning");
  panel.replaceChildren(h("div", { class: "panel-head" }, [
    h("h2", { text: "学习进度" }), icon("book"),
  ]),
    h("div", { class: "stat" }, [h("strong", { text: done }), " / " + selected.length + " 张知识卡"]),
    h("div", { class: "progress" }, selected.map((_, i) => h("span", { class: i < done ? "done" : "" }))),
    para("本期自测已通过 " + selected.filter(item => passed(item)).length + " / " + selected.length + " 条。"),
    para(done ? "已有 " + done + " 条更新被你写成了知识卡。" : "选一条感兴趣的更新，写下它的原理、适用场景和局限。"));
}

function list({ selected } = rankBrief(snapshot, preferences.interests)) {
  let articles = selected;
  let heading = "为你精选";
  let empty = "当前主题下暂无更新，试试添加其他关注主题。";
  if (page === "all") {
    const query = $("search").value.trim().toLowerCase();
    articles = snapshot.articles.filter(a => (!source || source === a.source)
      && [a.title, a.title_zh, a.snippet, a.snippet_zh, a.source, ...Object.keys(a.hits)].join(" ").toLowerCase().includes(query));
    heading = "最新发布";
    empty = "没有找到匹配的文章。";
  } else if (page === "saved") {
    articles = Object.values(preferences.saved).reverse().map(withTranslation);
    heading = "已收藏";
    empty = "点击文章右上角的书签，就能留到稍后阅读。";
  } else if (page === "notes") {
    articles = Object.values(preferences.notes).sort((a, b) => b.updated - a.updated).map(note => withTranslation(note.article));
    heading = "最近记录";
    empty = "在感兴趣的文章下点「写知识卡」，记下自己的理解。";
  }
  $("section").replaceChildren(heading);
  if (articles.length) $("section").append(h("small", { text: articles.length }));
  $("results").replaceChildren(...articles.map(articleCard));
  updateRowControl();
  if (!articles.length) {
    const offline = !snapshot.sources.some(feed => feed.status === "ok");
    const blank = h("div", { class: "blank" });
    if (busy && offline && ["today", "all"].includes(page)) {
      blank.append(para("正在整理公开资料，首次加载可能需要半分钟。"));
    } else if (offline && ["today", "all"].includes(page)) {
      blank.append(para("暂时无法读取信息源。"), button("重新读取", "refresh", load, "secondary"));
    } else {
      blank.append(para(empty), page === "today" ? button("编辑关注", "sliders", showTopics, "secondary")
        : button("返回今日简报", "sunrise", () => navigate("today"), "secondary"));
    }
    $("results").append(blank);
  }
  learning(selected);
}

const nativeMenu = window.webkit?.messageHandlers?.wanier;
const workerMode = nativeMenu && new URLSearchParams(location.search).get("morning");
let morning;
let pendingMorning;
function readEdition() {
  try { return JSON.parse(localStorage.getItem(storageKey + ":morning") || "null"); }
  catch { return null; }
}

function displayEdition(edition) {
  morning = edition;
  const entry = $("morning");
  entry.hidden = !edition;
  if (edition) {
    const time = new Date(edition.created);
    entry.textContent = time.toDateString() === new Date().toDateString() ? "查看今日晨报" : "查看上期晨报";
    entry.title = "生成于 " + time.toLocaleString("zh-CN");
    nativeMenu?.postMessage({ type: "edition", ...menuSummary(edition) });
  }
}

function publishMorning(data) {
  if (!nativeMenu || !storageKey) return;
  const last = readEdition();
  const now = new Date();
  if (workerMode !== "force" && !morningDue(last?.created, now)) {
    if (workerMode && last) displayEdition(last);
    return;
  }
  const edition = editionFrom(data, preferences.interests, now);
  if (!edition) {
    nativeMenu.postMessage({ type: "failed" });
    return;
  }
  try {
    localStorage.setItem(storageKey + ":morning", JSON.stringify(edition));
    displayEdition(edition);
  } catch {
    nativeMenu.postMessage({ type: "failed" });
    toast("晨报保存失败，请检查本地存储。");
  }
}

function ideaPanel(idea) {
  return h("section", { class: "suggestion idea-panel" }, [
    idea.example && link(idea.example.url, "线索 · " + idea.example.source + " 提到「" +
      idea.example.keyword + "」↗", "idea-source"),
    h("b", {}, [icon("layers"), "值得借鉴的功能"]),
    h("h4", { text: idea.title }), para(idea.feature, "explain"),
    h("b", {}, [icon("search"), "用户需求变化", h("small", { text: "待验证" })]),
    para(idea.need, "explain"), h("b", {}, [icon("target"), "怎么验证"]), para(experimentFor(idea), "explain"),
  ]);
}

function showMorning(index = -1) {
  if (!storageKey) {
    pendingMorning = index;
    return;
  }
  if ($("dialog").open && $("dialogBody").querySelector("form")) return toast("请先保存正在编辑的知识卡。");
  morning = readEdition();
  if (!morning) return toast("晨报尚未生成，可以从菜单栏手动生成。");
  if (index >= 0 && morning.selected[index]) return showGuide(morning.selected[index]);
  const stamp = new Date(morning.created).toLocaleString("zh-CN",
    { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const content = [para(stamp + " 生成 · " + morning.sourceCount + " 个信息源 · 保留生成时的内容")];
  if (morning.failed.length) content.push(para("未读取 " + morning.failed.join("、")));
  content.push(h("h3", { text: "为你精选" }));
  if (!morning.selected.length) content.push(para("本期没有命中关注主题，看看下方热点。"));
  for (const article of morning.selected) {
    const story = button("", null, () => showGuide(article), "morning-story");
    story.append(badge(article.source), h("span", {}, [
      h("small", { text: article.source + " · " + article.topic }),
      h("strong", { text: display(article, "title") }), para(whyRead(article)),
    ]), icon("arrow"));
    content.push(story);
  }
  if (morning.hot.length) content.push(h("h3", { text: "热点与产品启发" }),
    para("按近 7 天的官方和媒体渠道数排序，对比前 7 天。需求变化是待验证的假设。"));
  for (const [i, g] of morning.hot.entries()) {
    content.push(h("details", { class: "evidence", open: i === 0 }, [
      h("summary", { text: g.name + " · " + g.count + " 家提及" }), para(g.signal), ideaPanel(g),
      ...g.evidence.map(a => h("div", { class: "morning-link" }, [link(a.url, a.source + " · " + a.title + " ↗")])),
    ]));
  }
  showDialog("我的晨报", ...content);
}

if (nativeMenu) {
  window.openMorning = showMorning;
  $("morning").onclick = () => showMorning();
  window.addEventListener("storage", event => {
    if (event.key === storageKey + ":morning" && !workerMode) {
      displayEdition(readEdition());
      if (!busy) load();
    }
  });
}

function updateDate() {
  const today = new Date();
  $("date").textContent = dateText(today, { year: "numeric", month: "long", day: "numeric" })
    + "  ·  " + dateText(today, { weekday: "long" });
}

function render() {
  updateDate();
  navigation();
  $("hotlist").replaceChildren(trendList(trends.ranked.slice(0, 4)));
  topics($("topics"));
  const message = coverage();
  $("coverage").textContent = message;
  $("coverage").hidden = !message;
  if ($("topicHint")) $("topicHint").textContent = message || "选择主题后，精选会立即更新。";
  $("title").textContent = source || sections[page][0];
  const ok = snapshot.sources.filter(s => s.status === "ok").length;
  const ranking = rankBrief(snapshot, preferences.interests);
  const intro = {
    today: "从 " + ok + " 个信息源的 " + snapshot.articles.length + " 条资讯中，为你精选 " + ranking.selected.length + " 条",
    all: "近 " + snapshot.window_days + " 天的文章，按发布时间排列",
    saved: "留给自己，稍后细读。",
    notes: "用自己的话讲清原理、适用场景和局限。",
  };
  $("intro").textContent = snapshot.as_of || page !== "today" ? intro[page] : "正在读取订阅源…";
  $("searchBox").hidden = page !== "all";
  $("pipeline").hidden = !snapshot.as_of;
  $("refresh").disabled = busy;
  $("refresh").title = busy ? "读取中" : "刷新简报";
  const chinese = preferences.language === "zh";
  $("chinese").setAttribute("aria-pressed", String(chinese));
  $("original").setAttribute("aria-pressed", String(!chinese));
  $("translationStatus").textContent = chinese && snapshot.translation === "missing"
    ? "未安装本地翻译模型，暂时显示原文。安装步骤见 README。" : "";
  list(ranking);
}

async function load() {
  if (busy) return;
  busy = true;
  $("notice").textContent = "";
  render();
  try {
    const user = await ensureSession();
    if (!storageKey) {
      storageKey = "brief.v1:" + user;
      try {
        const local = JSON.parse(localStorage.getItem(storageKey) || "{}");
        preferences = { ...preferences, ...local };
      } catch {
        toast("无法读取浏览器存储，本次使用默认关注。");
      }
      if (nativeMenu && !workerMode) displayEdition(readEdition());
      render();
      if (pendingMorning !== undefined) {
        showMorning(pendingMorning);
        pendingMorning = undefined;
      }
    }
    const { data } = await api.brief();
    const failures = data.sources.filter(feed => feed.status !== "ok");
    if (failures.length) {
      $("notice").textContent = failures.map(f => f.name).join("、") + " 读取失败，可稍后刷新重试。";
    }
    if (failures.length < data.sources.length || !snapshot.as_of) {
      snapshot = data;
      trends = trendsFor(snapshot);
      const interests = preferences.interests.filter(name => data.topics.includes(name));
      preferences.interests = interests.length ? interests : defaults;
    }
    else $("notice").textContent += " 当前保留上次结果。";
    publishMorning(data);
  } catch (error) {
    if (workerMode || morningDue(morning?.created, new Date())) nativeMenu?.postMessage({ type: "failed" });
    if (error.kind !== "session") $("notice").textContent = "读取失败，请检查连接后刷新。";
  } finally {
    busy = false;
    render();
  }
}

document.querySelectorAll("[data-icon]").forEach(el => el.replaceWith(icon(el.dataset.icon)));
$("find").onclick = () => {
  navigate("all");
  $("search").focus();
};
$("chinese").onclick = () => save({ language: "zh" });
$("original").onclick = () => save({ language: "original" });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateDate();
});
$("allTrends").onclick = allTrends;
$("mobileTrends").onclick = allTrends;
$("pipeline").onclick = pipeline;
$("refresh").onclick = load;
$("toggleRows").onclick = () => {
  const expand = Boolean($("results").querySelector(".headline[aria-expanded=false]"));
  for (const card of $("results").querySelectorAll(".article")) {
    const url = card.querySelector(".publisher").getAttribute("href");
    if (expand) openRows.add(url);
    else openRows.delete(url);
  }
  list();
};
desktop.addEventListener("change", () => list());
$("search").oninput = () => list();
$("mobileTopics").onclick = showTopics;
$("close").onclick = () => $("dialog").close();
$("reset").onclick = () => save({ interests: defaults });
load();
