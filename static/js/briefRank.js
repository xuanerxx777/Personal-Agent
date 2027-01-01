const rollout = /发布|上线|内测|开放|降价|下线|预览|introducing|preview|available|rollout|launch|release|deprecat|retir|sunset|pricing/i;
const priority = ["模型价格", "API 更新", "模型能力"];
const version = /\b(?:gpt|claude(?: (?:opus|sonnet|haiku))?|gemini|grok|qwen|deepseek|llama|kimi|mistral|glm)[\s‑-]*v?\d+(?:\.\d+)*(?:[\s-]+(?:pro|mini|flash|lite|max|turbo|nano|opus|sonnet))?\b/gi;

function modelNames(title) {
  return (title.match(version) || []).map(model => model.toLowerCase().replace(/[\s‑-]/g, ""));
}

// Keep separate platform announcements: availability on one platform does not imply access on another.
export const priceWeight = 4;

export function rankBrief(snapshot, interests, weight = priceWeight) {
  const candidates = [];
  for (const article of snapshot.articles) {
    const matches = Object.keys(article.hits).filter(topic => interests.includes(topic));
    if (!matches.length) continue;
    const titleHit = matches.some(topic => article.hits[topic].where === "标题");
    const topic = priority.find(name => matches.includes(name)) || matches[0];
    const age = (Date.parse(snapshot.as_of) - Date.parse(article.published)) / 86400000;
    const freshness = age <= 3 ? 3 : age <= 7 ? 2 : 0;
    const announcement = rollout.test(article.title);
    const pricingBonus = matches.includes("模型价格") ? weight : 0;
    const score = (titleHit ? 4 : 2) + freshness + (announcement ? 3 : 0) + pricingBonus
      + Math.min(2, matches.length - 1);
    candidates.push({ ...article, topic, score, announcement });
  }
  candidates.sort((a, b) => b.score - a.score);
  const official = candidates.filter(item => item.official);
  const covered = new Set(official.flatMap(item =>
    modelNames(item.title).map(model => model + item.topic)));
  const secondary = candidates.filter(item => !item.official &&
    !modelNames(item.title).some(model => covered.has(model + item.topic)));
  const selected = spreadSources(official).concat(spreadSources(secondary)).slice(0, 5);
  return { selected, matched: candidates.length };
}

function spreadSources(items) {
  const chosen = [];
  const reserve = [];
  for (const item of items) {
    const fromSource = chosen.filter(other => other.source === item.source).length;
    if (fromSource < 2) chosen.push(item);
    else reserve.push(item);
    if (chosen.length === 5) break;
  }
  return chosen.concat(reserve);
}

const tasks = {
  "模型价格": "核对币种、计费单位和生效日期，用同一组输入和输出量估算一次请求的费用。",
  "API 更新": "对照接口文档，找出新增或停用的参数、适用模型和迁移期限。",
  "模型能力": "找出一项新增能力，写清它在哪个任务上有效，以及什么条件下会失效。",
  "智能体": "找出它能独立完成的步骤，以及第一次需要人确认的地方。",
  "搜索与检索": "用一个你已知答案的问题试搜，逐条核对引用能否支撑结论。",
  "多模态": "核对它接受的输入、能生成的输出，以及时长和格式限制。",
};

export function nextAction(article) {
  const topic = article.topic || Object.keys(article.hits)[0];
  if (topic === "模型价格" && /batch api/i.test(article.title)) {
    return "选一个可以延迟完成的任务，用相同的输入输出量对比批处理和实时调用的费用。";
  }
  if (topic === "模型价格" || topic === "API 更新") return tasks[topic];
  if (/private preview|early access|gated preview|内测|限量/i.test(article.title + " " + article.snippet)) {
    return "查清哪些账号可以申请、从哪个入口使用，再写下一个暂时无法覆盖的场景。";
  }
  if (/bedrock/i.test(article.title)) return "核对可用区域和模型 ID，判断你的应用能否在目标地域调用它。";
  if (/copilot/i.test(article.title)) return "查清支持的套餐和调用入口，区分编辑器里的能力与独立 API 能力。";
  if (/discovery|数据集|数据源/i.test(article.title)) return "检查它能否定位原始数据，记录来源和访问条件。";
  return tasks[topic] || "找出一处具体变化，判断谁会受益、在什么场景下值得试用。";
}

export function whyRead(article) {
  const hit = article.hits[article.topic];
  const signal = hit.where + "提到「" + hit.term + "」。";
  if (!article.official) return signal + "这是一条补充线索，能力和开放条件还需核对官方文档。";
  if (article.topic === "模型价格" && /half[- ]price|半价/i.test(hit.term)) {
    return hit.where + "提到半价推理，适用的任务可能因此降低单次调用成本。";
  }
  if (article.topic === "模型价格") return signal + "计费单位或价格的变化会影响不同模型的成本比较。";
  const text = article.title + " " + article.snippet;
  if (/private preview|early access|gated preview|内测|限量/i.test(text)) {
    return "公告提到了提前试用，开放范围和申请条件会影响产品验证的时间安排。";
  }
  if (/cross[- ]region inference|跨区域推理/i.test(text)) {
    return "跨区域推理会影响请求的处理地点，涉及数据驻留要求的产品值得关注。";
  }
  if (/full[- ]duplex|全双工/i.test(text)) {
    return "如果用户能在 AI 回答时继续说话，语音助手和视频辅导的交互方式都可以重新设计。";
  }
  if (article.topic === "API 更新") return signal + "这关系到开发者能否把新能力接入自己的产品。";
  if (/bedrock/i.test(text)) return "如果团队已使用 Amazon Bedrock，可以优先评估通过现有平台试用新模型的成本。";
  if (article.source === "AWS" || article.source === "GitHub") return signal + "这份平台公告有助于判断现有账号能否试用。";
  return signal + (article.announcement ? "发布方披露了更新，值得核对使用门槛。" : "可从发布方的案例了解能力边界。");
}
