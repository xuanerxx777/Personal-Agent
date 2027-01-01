// These are design hypotheses to test, never a claim about an outlet's users.
// Prefer evidence in the most recent period, then use topic-level prompts.
const topics = {
  "AI 智能体": [
    "可接管的执行清单", "把任务拆成步骤，显示每步进度、暂停和接管按钮。发送或发布前单独确认。",
    "频繁交接任务的人，可能从关心助手会做什么，转向关心它做到哪一步、出错能否接手。",
    "让用户在多步任务中纠正一次错误。对比有无分步接管时的恢复耗时和整单重做次数。",
  ],
  "AI 视频": [
    "逐镜头重做", "把视频拆成可预览的分镜，锁定满意的片段，只重做选中的镜头。",
    "创作者试过一键生成后，可能更需要局部修改和风格一致，减少整片重做。",
    "让创作者只修改同一个镜头，对比整片重做和局部重做的耗时、重试次数与最终满意度。",
  ],
  "AI 搜索": [
    "观点对照阅读", "把原文证据放在回答旁边，突出不同来源的分歧，点击跳到对应段落。",
    "做调研的人可能从追求更快得到答案，转向要求能解释答案的依据。",
    "给出两份结论相反的资料。比较用户在普通摘要与证据对照页里识别分歧的正确率和核对耗时。",
  ],
  "模型价格": [
    "按任务估算费用", "输入每日任务数，分别显示实时处理、批处理和重试的预估费用，允许设置预算提醒。",
    "高频使用者可能更关心一件事做完要花多少钱，而非每百万 Token 的标价。",
    "让团队预估同一批任务的账单，对比看单价表和用估算器时的预算误差，核对重试费用。",
  ],
  "API 更新": [
    "升级影响预览", "用一组已脱敏的历史请求做回放，列出受影响字段，并给出迁移清单。",
    "维护现有产品的团队可能更需要提前判断升级风险，减少线上意外。",
    "在测试环境回放一次旧请求，比较有无迁移清单时发现不兼容项的数量和修复耗时。",
  ],
  "编程助手": [
    "变更审阅清单", "把代码改动按用户任务分组，逐组展示验证结果，允许分别接受或撤销。",
    "面对更大批量的自动改动，开发者可能更想快速判断哪些改动值得合并。",
    "请开发者审阅同一组改动，对比分组和整包展示时的漏检率与审阅时间。",
  ],
  "Claude": [
    "可用入口对照表", "按账号、地区和订阅方案列出可用入口，一键试跑同一段任务。",
    "横跨多个工具的人可能从关心新版本发布，转向先判断自己在哪里能用。",
    "给定地区和账号，请用户找到可用入口。比较使用对照表前后的首次成功调用耗时。",
  ],
  "Gemini": [
    "场景化助手开关", "在写作、搜索等场景分别提供按需调用和自动建议选项，记住用户的选择。",
    "当 AI 进入常用工具，部分用户可能更希望决定何时由助手介入。",
    "让同一批人分别试用自动弹出和按需唤起。比较每次写作中被打断的次数、建议采纳率和任务完成时间。",
  ],
  "GPT 系列": [
    "带样例的版本切换", "展示相同输入下的两份结果，标出耗时与费用，允许保留当前版本。",
    "依赖稳定工作流的人可能需要知道升级是否改善自己的任务，并且能随时退回。",
    "用同一组真实任务盲测新旧结果，记录用户选择升级的比例和试用后退回旧版的原因。",
  ],
  "具身智能": [
    "真实场景试用清单", "为演示加入任务条件、失败片段和人工接管记录，支持按自己的使用环境筛选案例。",
    "评估设备的人可能从关心演示有多惊艳，转向关心它在自己场景里能否持续完成任务。",
    "让试用者带着自己场景的约束选设备，对比只看演示和看清单两组，记录能提前识别几项不适用条件。",
  ],
  "模型接入": [
    "接入前自检", "先选择目标地区和账号类型，再显示权限缺口、可用模型与试调用入口。",
    "准备接入的人可能更需要快速确认阻碍上线的具体条件。",
    "用相同的账号权限限制做接入测试，比较自检前后首次成功调用耗时与无效重试次数。",
  ],
  "多模态": [
    "保留上下文切换输入", "允许用户在文字、语音、截图间切换，预览助手实际拿到的材料。",
    "表达复杂问题时，用户可能希望少重复描述，用最顺手的方式补充信息。",
    "让用户中途从语音切换到截图，对比保留上下文前后重复描述的次数与完成率。",
  ],
};

// More specific cues override a general topic prompt. Keep the actual source
// alongside each suggestion so a reader can judge whether it transfers.
const cues = [
  {
    match: /(?:pop[- ]?ups?|关闭.*建议|关闭.*助手|turn off|opt out)/i,
    topic: "Gemini", prompt: topics.Gemini,
  },
  {
    match: /本地部署|on.device|local inference/i, topic: "AI 视频",
    prompt: ["本地预览和云端精修", "先在本地生成低分辨率预览，再让用户挑选要上传精修的片段。",
      "视频创作者可能希望更早看到结果，也能自己决定哪些素材可以离开设备。",
      "保持素材和设备一致，对比首次可用预览耗时、上传量及用户放弃精修的比例。"],
  },
  {
    match: /AI.{0,12}导演|Agent.{0,12}导演|分镜/i, topic: "AI 视频", prompt: topics["AI 视频"],
  },
  {
    match: /批处理|batch api|半价|half.price/i, topic: "模型价格",
    prompt: ["用等待换成本", "提交任务时并列展示立即处理与稍后交付，明确价格、预计完成时间和取消入口。",
      "做批量摘要的人可能愿意延迟拿到结果，换取更低费用，前提是交付时间可预期。",
      "给同一组资料提供两种处理方式，观察延迟选项采用率、实际节省的费用和超时率。"],
  },
  {
    match: /跨区域|cross.region inference/i, topic: "模型接入",
    prompt: ["推理地区预览", "在模型选择页标出可能处理请求的地区，让团队先按自己的地区要求筛选。",
      "企业团队可能需要在试用前确认数据流向，减少后续返工。",
      "让用户根据固定的地区限制选模型，比较展示流向前后的误选率和完成时间。"],
  },
  {
    match: /实测|零样本|演示|demo/i, topic: "具身智能", prompt: topics["具身智能"],
  },
  {
    match: /flows|automation|自动化|workflow/i, topic: "AI 智能体", prompt: topics["AI 智能体"],
  },
];

export function productIdea(group) {
  const current = group.recent;
  const prior = group.previous;
  let example;
  let prompt = topics[group.name];
  for (const cue of cues) {
    if (cue.topic !== group.name) continue;
    const article = current.articles.find(a => current.publishers.has(a.source) &&
      cue.match.test(a.title + " " + a.snippet));
    if (!article) continue;
    const keyword = (article.title + " " + article.snippet).match(cue.match)[0];
    example = { source: article.source, url: article.url, title: article.title_zh || article.title, keyword };
    prompt = cue.prompt;
    break;
  }
  const [title, feature, need, test] = prompt;
  const added = [...current.publishers].filter(source => !prior.publishers.has(source));
  const missing = [...prior.publishers].filter(source => !current.publishers.has(source));
  const signal = [
    "覆盖渠道从 " + prior.publishers.size + " 家变为 " + current.publishers.size + " 家。",
    added.length && "近 7 天新增 " + added.join("、") + "。",
    missing.length && "近 7 天未再看到 " + missing.join("、") + " 的相关报道。",
  ].filter(Boolean).join("");
  return { title, feature, need, signal, test, example, version: 2 };
}

// Older saved editions predate the task-specific product experiments.
export function experimentFor(idea) {
  return !idea.version && topics[idea.name] ? topics[idea.name][3] : idea.test;
}
