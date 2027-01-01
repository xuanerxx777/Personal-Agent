# AI 玩意儿 · 第一课，怎样从一批文章里选出五条

一位 AI 产品经理早上打开工作台，想在有限时间里决定今天值得试哪个新功能。第一版把“值得”拆成三个可观察的信号。它是否涉及我关注的主题？能否定位模型能力、价格或 API 的变化？能不能回到来源核对？

## 跟着一条文章读代码

打开 [工作台](http://127.0.0.1:8787/brief)，先在「信息源」右侧点「筛选规则」，再打开「全部资讯」，选一篇你想跟进的文章。沿下面这条路径找出它入选或落选的原因。

| 环节 | 在产品里观察什么 | 对应实现 |
| --- | --- | --- |
| 信息收集 | 某个站点今天是否读取成功？缓存和刚抓到的内容时间有何差异？ | 上游 [工具注册表](../app/agent/tool_registry.py) 传递当前会话身份，[RSS 适配器](../app/crawl/adapters/feeds.py) 每源最多取 50 条，[抓取策略](../config/crawl_policy.yaml) 设定 30 分钟缓存 |
| 整理候选 | 发布日期早于 14 天的旧文章即使刚抓到也会被过滤。带有不同追踪参数的两个链接可能指向同一篇文章 | 新增 [collect](../app/agent/briefing.py) 解析发布时间，复用 [canonical_url](../app/crawl/cache.py) 规范链接，再按链接或标题去重 |
| 召回 | 标题或摘要能否匹配勾选的主题？中英文叫法都会影响结果 | [TOPICS](../app/agent/briefing.py) 保留具体命中词和所在位置 |
| 排序 | 同一来源能否占满五个位置？较早的官方发布有没有机会排在今天的评论前面？ | [rankBrief](../static/js/briefRank.js) 先排官方渠道，再补充其他来源。组内根据时效、命中位置、主题数量、价格加权和发布信号排序。相同模型的不同平台公告可以分别入选 |
| 学习 | 合上原文，能讲清原理、场景和局限吗？ | [工作台交互](../static/js/brief.js) 保存关注主题、收藏和知识卡，可将一张卡片导出为 Markdown |

原项目的 [自定义定时任务](../app/agent/schedules/custom.py) 让模型规划最多四次只读调用，再生成中文报告。「AI 玩意儿」使用独立的简报入口，打开时并行读取固定订阅源，再在浏览器对同一批候选重排。规则和模板足以跑通这一版，便于复现每一次选择。上游的 [对话记忆](../app/agent/context_assembler.py) 管理对话上下文，工作台的学习记录保存在当前浏览器，按网页会话区分。

## 第二课，扩充来源和调整排序各解决什么问题

在「信息源 → 筛选规则」里，用同一批资讯观察给价格线索加分前后的入选名次。这里有两个可独立验证的决定。

1. **扩充来源**。加入 OpenRouter 公告、TechCrunch AI 和 Product Hunt。OpenRouter 链接须来自发布方域名，才标记官方。后两者用于发现线索。识别「半价」「half-price」「cheaper」时还会检查是否涉及模型或 AI，减少无关促销进入候选。
2. **调整排序**。勾选「模型价格」时，相关候选在原分数上加 4 分。官方优先、同源分散和去重规则保持不变。取消关注模型价格会同时改变召回范围。要单独观察加权效果，应当保持关注不变，在「筛选规则」里对照两组结果。

2027 年 1 月 1 日的本地运行记录中，10 个订阅源返回 330 条资讯，过滤时间和无效条目后剩 181 条，去重后有 180 条，其中 35 条命中默认关注。两次排序的 35 条候选相同。[OpenRouter 的批处理公告](https://openrouter.ai/blog/announcements/batch-api-update/)从前五之外升到第 2 位。这说明权重改变了展示顺序。要判断推荐质量有没有提高，还需要对新入选与被替换的文章分别标注。下一次抓取时，资讯和排名都会变化。

## 第三课，从多渠道报道找到产品问题

**先看关注广度，再看变化方向。** 在 2027 年 1 月 1 日的这次样本里，Gemini 和 AI 智能体各有 3 家渠道提到。Gemini 从 1 家增至 3 家，AI 智能体从 4 家降至 3 家。点开 Gemini 可以看到 Google AI、爱范儿和 TechCrunch 的相关条目。检查关键词出现在标题还是摘要，区分专题报道和顺带提及。

1. [热点统计](../static/js/briefTrends.js)使用本次已去重的 14 天资讯，按原文标题与摘要匹配预设话题，比较两个连续的 7 天窗口。每个话题在每个窗口按来源名称去重。同一家发多篇只计一次，一篇可以同时涉及多个话题。
2. 官方渠道按订阅源和原文域名识别。媒体包括爱范儿、量子位、TechCrunch。Product Hunt 和 Hugging Face 等补充来源的文章可供阅读，不计入渠道数。按近 7 天渠道数降序，平局优先增量较大、官方渠道较多的话题。精选仍按个人关注和官方优先的规则排序。
3. 这项指标衡量订阅样本里的渠道覆盖。各源最多读取 50 篇，发布密集的源可能缺少前一周样本，转载也可能来自相同线索。不要据此推算用户规模或全网热度。判断趋势时，应抽查两个窗口的原文。
4. [解读与自测](../static/js/briefStudy.js)依据原文线索选择本地编写的概念讲解和选择题。遇到没有专门讲解的话题，练习判断证据边界。答对后在当前客户端记录完成状态，写知识卡仍由你自己完成。

**练习**　选择一条上升的话题，找出新增渠道报道的具体变化。写一句产品假设，明确目标用户、想改善的任务和验证指标。再写出一条会让你放弃该想法的证据。

## 第四课，从热点提出可验证的产品假设

报道增多可以提示下一步读什么。判断用户是否需要一个功能，还要观察真实行为。以助手的自动建议为例，在热点榜查看近期提到弹窗的文章，先核对原文，再区分三个问题。

| 问题 | 例子 |
| --- | --- |
| 可以借鉴什么功能？ | 给写作工具加场景开关，让用户选择自动建议或按需唤起。 |
| 哪种需求可能在变化？ | 助手进入常用工具后，部分用户可能更希望自己控制介入时机。 |
| 怎么判断这个推测？ | 让同一批用户在等难度任务中交替试用两种模式，比较打断次数、建议采纳率与完成时间。若打断减少但完成时间明显变长，需要重看设计。 |

[产品启发](../static/js/briefIdeas.js)来自人工编写的话题规则。匹配到具体线索时可跳转至来源，缺少对应线索时提供通用的选题建议。两期的渠道数是实际统计，功能建议和用户需求变化均需要验证。晨报保存生成时的证据，可在当天晚些时候与实时列表对照。

## 中文阅读与核对

[标题规则](../app/agent/brief_headlines.py)先识别发布、预览资格、价格变化和提问等句式。例如，私有预览译为「小范围预览」，申请后才能参加的预览译为「申请制预览」。Product Hunt 的标题通常是产品名，因此保留原名，翻译下面的功能介绍。

[本地翻译模块](../app/agent/brief_translation.py)用术语表处理易混的科技词汇，用占位符保护型号、价格和版本号。其余片段交给原有离线模型，按顺序检查最多三份候选译文。如果标记丢失或重复，且没有合格的候选，保留该字段的英文原文。标题和摘要分开处理，一处失败不影响另一处。搜索支持中英文，排序仍依据原始标题和摘要。知识卡内容由你填写，不参与翻译。

**核对练习**　选择一条提及价格的公告，切到「原文」，检查译文中的价格是降幅还是降价后的金额，适用对象和计费单位是否完整。标记检查只能防止部分遗漏，无法判断所有语义。点击「阅读原文」可核对完整公告。

[安装脚本](../scripts/install_brief_translation.py)将 [Argos 英译中 1.9](https://argos-net.com/v1/translate-en_zh-1_9.argosmodel) 放到 `DATA_DIR` 下。模型文件不随仓库分发。原模型 OPUS-MT 由 Jörg Tiedemann 和 Santhosh Thottingal 等人开发，参见 *OPUS-MT — Building open translation services for the World*（EAMT 2020），采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。

## 做一次自己的检索实验

只改变一个条件。选同一批文章，先看「全部资讯」里最新的五条，再看「今日简报」里推荐的五条。把两组文章合起来，重复出现的只判一次。每条按以下标准做选择。

- **A · 值得试**。能说出哪个用户任务可能变好，今天有条件做一次验证。
- **B · 值得跟进**。可能有用，但还需要等开放、核实价格或补充独立证据。
- **C · 可以跳过**。与当前任务无关，或没有提供有用的新信息。

两组都满五条时，分别计算前五条中 A 和 B 的合计占比，作为这次个人标注的 Precision@5。另记一条落选的 A，回到代码看它在哪一步消失。订阅源没有覆盖、关键词没匹配、得分排在第六，分别对应三个不同的改动。两组文章重叠时共用同一个标注。

| 日期 | 关注主题 | 最新五条中 A+B | 精选五条中 A+B | 漏掉的 A 及原因 | 本次学习改变了什么判断 |
| --- | --- | --- | --- | --- | --- |
| 待填写 |  |  |  |  |  |

## 第一张知识卡可以研究工作台自己

**原理**　先用中英文关键词把可能相关的文章找出来，再按来源、时效和发布信号决定顺序。推荐理由会提示跟进价值，例如试用资格对验证计划的影响。若标题提到同一模型版本，主题也相同，优先保留官方信息。模型厂商的发布与接入平台的开放公告可以并存。

**适用场景**　早上决定要继续核对哪项能力。比如看到某平台接入一个模型，先在平台公告核实可用地区，再查模型厂商的 API 文档，判断自己的应用有没有可用的调用入口。比较价格时，分别记下日期、计费单位、输入、输出和缓存条件。[OpenAI 定价](https://developers.openai.com/api/docs/pricing) · [Gemini 定价](https://ai.google.dev/gemini-api/docs/pricing) · [Claude 定价](https://platform.claude.com/docs/en/about-claude/pricing) · [Amazon Bedrock 定价](https://aws.amazon.com/bedrock/pricing/)

**局限**　文章摘要提到 API 只是检索线索。定价表可以直接更新，RSS 里可能没有相应公告。当前版本没有抓取定价表做前后比较，卡片提供的核对入口用于人工验证。相同事件的不同写法也可能绕过标题和版本匹配。

## 一道产品判断题

只勾选「模型价格」后，如果没有结果，怎么判断发生了什么？

- A　所有模型厂商都没有改价。
- B　本次可用订阅源在时间窗口内，没有命中定价规则的文章。
- C　模型推理出价格没有变化。

<details>
<summary>查看答案和下一步验证</summary>

选 B。先看信息源是否全部读取成功，再抽查已关注厂商的定价页。如果定价页有变化，回到「全部资讯」查原文。有文章却没入选就检查摘要和同义词。如果没有对应文章就需要补充来源。要回答具体哪一天改价，还需要可比的历史定价记录。

</details>

## 视觉素材

[星星、云朵与发芽团子](../static/brief-friends.png)由内置 imagegen 工具生成，使用透明背景。页面中的渐变、星光、导航与卡片由 CSS 绘制。

<details>
<summary>查看角色插画的生成提示词</summary>

Use case: stylized-concept. Create ONE isolated 3D mascot group illustration for a premium friendly AI reading app. True transparent background, very wide 2.6:1 panoramic landscape composition. Three unique adorable designer art toys are standing together in a tightly spaced little group, entirely visible with all feet, each playfully attentive. Hero center is a larger fluffy sky-blue cloud puff creature with 4 soft lobes, blush cheeks, tiny navy smiling mouth and two BIG oval ivory eyes with glossy dark pupils, wearing cream over-ear headphones with a little butter-yellow star on one side, holding an open pale violet book low in front with tiny mitten paws. At its left, a shorter sunny mango-yellow plump rounded five-point star creature wearing thin round dark brown spectacles, smiling with tiny black dot eyes, holding a small silver laptop. At right, a smaller pink round mochi creature with two little green sprout leaves on its head and glossy dark bead eyes, tiny smile, holding a small red-rimmed magnifying glass. Tiny stubby feet, plush soft velvety flocked fabric surface with tactile micro-fuzz, smooth pillowy volumetric forms, bright rich candy colors, subtly shaded edges, high-end studio product photography of handcrafted soft toys, gentle warm key light at upper left. Well-designed simple, joyful, memorable, collectable; angled slightly inward, the three characters on the same baseline with a little overlap, filling the width. Composition should be very wide and short with small margin around subject. Include tiny soft contact shadows immediately underneath their feet on transparent alpha. No background or backdrop, no floor, no checkerboard, no scenery, no text, no letters, no logos, no UI, no decoration around them. Only the cutout of three friends.

</details>
