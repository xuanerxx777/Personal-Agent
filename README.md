# Personal Agent · AI 玩意儿

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-blue.svg)](Dockerfile)
[![Version](https://img.shields.io/badge/version-0.8.2-informational.svg)](VERSION)
[![LangGraph](https://img.shields.io/badge/LangGraph-orchestration-111111.svg)](docs/agent-stack.md)
[![FastAPI](https://img.shields.io/badge/FastAPI-server-009688.svg)](app/main.py)
[![macOS](https://img.shields.io/badge/macOS-menubar-111111.svg)](desktop/README.md)

一个有长期记忆的个人助理底座，内置「AI 玩意儿」个人情报简报工作台。

陪你聊、记住你说过的事、替你起草、按时提醒——任何会产生后果的动作，都先给你一张确认卡。
每天从 10 个中英文订阅源里为你精选最多 5 条 AI 产品资讯：本地中文译文、推荐理由、热点榜和知识卡，一屏读完。

**AI 玩意儿工作台 · 今日简报**：中文译文、推荐理由、热点榜和学习进度同屏

![AI 玩意儿工作台，今日简报为你精选 5 条带推荐理由的资讯，右侧是热点榜、我的关注和学习进度](docs/brief-workspace.png)

**对话助手**：写草稿、建提醒、记事情，先出确认卡再行动

![AI 玩意儿对话助手首页，中间是问候语和写草稿、建提醒等常用操作入口](docs/chat.png)

## 30 秒开始

```sh
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -c requirements.lock
python scripts/install_brief_translation.py
uvicorn app.main:app --host 127.0.0.1 --port 8787
```

打开 [今日简报](http://127.0.0.1:8787/brief) 或 [对话助手](http://127.0.0.1:8787/)。需要 Python 3.12 和一份 `.env`（最少只填 `AUTH_SECRET`，见[配置](#配置)）。

也可以把这段话直接发给有 shell 权限的 AI Agent：

```text
帮我把 Personal Agent 跑起来：克隆仓库，创建 Python 3.12 虚拟环境，安装 requirements.txt 的依赖，
运行 scripts/install_brief_translation.py 下载本地翻译包，在 .env 里生成随机 AUTH_SECRET，
然后用 uvicorn 启动 app.main:app，最后打开 http://127.0.0.1:8787/brief 告诉我结果。
```

## 效果

- 📰 **每日情报简报**：10 个中英文订阅源、近 14 天资讯，每期最多精选 5 条，官方信息优先
- 🈶 **本地中文阅读**：英译中在本地运行，无需云端模型密钥，一键切换原文对照
- 💡 **推荐理由与下一步**：每条精选说明为什么值得看，并给出可执行的核对建议
- 🔥 **热点榜**：按近 7 天提及同一话题的不同渠道数排序，点开核对原文、命中词和渠道变化
- 🗂 **知识卡**：用自己的话记录原理、适用场景和局限，支持导出 Markdown
- 📝 **解读与自测**：通俗解释、技术原理、产品试验建议，再用一道题检验理解
- 🍎 **Mac 菜单栏晨报**：每天本地时间 09:00 生成，关窗常驻，睡眠错过唤醒补生成
- 🧠 **真的记得你**：姓名、偏好和随口提过的事沉淀成可查看、可修改、可遗忘的记忆卡
- ✅ **先确认，再行动**：写草稿、建定时任务、调用外部工具，统统先出确认卡
- 📨 **一个账号，多个入口**：网页会话即账号；飞书、微信绑定到同一份档案和记忆
- 🛡 **安全护栏内置**：出站防泄露、隐私脱敏、危机识别、轨迹日志，都有金标回归测试守着

## 适合 / 不适合

**✅ 合适**：AI 产品经理每天跟进行业动态；个人学习与知识沉淀；起草、提醒等个人事务；想要数据留在本地；基于底座二次开发。

**❌ 不合适**：多人协作的情报系统（知识卡按会话保存）；无人值守自动执行动作（有后果的动作必须确认）；大而全的资讯聚合（每期只精选 5 条，宁缺毋滥）。

## 常见使用场景

| 任务 | 推荐方式 |
|------|---------|
| 每天快速了解 AI 产品动态 | 打开「今日简报」，或装 Mac 版等 09:00 晨报 |
| 深入理解一条资讯 | 展开详情，看「解读与自测」，写一张知识卡 |
| 追踪一个话题的热度 | 热点榜看近 7 天渠道变化、可借鉴功能和需求假设 |
| 英文资讯读起来慢 | 切「中文」看本地译文，对照「原文」核对 |
| 写草稿 / 建提醒 | 对话助手发起，确认卡上定稿 |
| 二次开发 | 按 [CONTRIBUTING.md](CONTRIBUTING.md) 分五层入门 |

## 为什么是它

- **精选优于全量。** 不做信息流。从 182 条资讯里挑 5 条，每条都带推荐理由和下一步，读完就有收获。
- **官方信息优先。** 同一话题优先采用官方来源，媒体报道作补充；热点榜按渠道数排序，热度可核对。
- **本地优先。** 检索规则、英译中和解读都在本地运行，不上传你的阅读数据，简报链路不需要任何云端模型密钥。
- **真的记得你。** 记忆沉淀成一张张可查看、可修改、可遗忘的记忆卡，而不是藏在某个向量库里。
- **先确认，再行动。** 它不会替你发消息、发邮件、提交表单，也不会在聊天里收你的密码和手机号。
- **安全护栏是内置的，不是贴上去的。** 出站防泄露、隐私脱敏、危机识别、一次性确认凭证、全链路轨迹日志，都有金标回归测试。
- **拿来就能改。** 模型任意厂商可换，工具一个装饰器就能注册，渠道按接口加，[CONTRIBUTING.md](CONTRIBUTING.md) 按改动深度分五层带你入门。

## 核心功能

### AI 玩意儿 · 个人情报简报

从 10 个中英文订阅源里筛选近 14 天的资讯，每期最多 5 条，默认关注模型能力、模型价格和 API 更新。每条精选展示最多两行摘要、来源、话题热度和一行推荐理由，点击标题原地展开完整摘要、下一步和知识卡入口。中文译文由本地模型生成，可随时切换原文；收藏、显示语言和知识卡按会话保存在当前浏览器。

- **推荐理由与下一步**：为什么值得看 + 该做什么核对
- **知识卡**：记录原理、适用场景和局限，导出 Markdown 留档
- **解读与自测**：通俗解释、技术原理、产品试验建议，配一道题检验理解
- **学习进度**：知识卡与自测记录自动累计

细节与检索实验：[docs/brief.md](docs/brief.md) · 实现：[app/agent/briefing.py](app/agent/briefing.py) · 排序与学习建议：[static/js/briefRank.js](static/js/briefRank.js)

### 热点榜

右侧热点榜按最近 7 天提及同一话题的不同官方与媒体渠道数排序。点开可核对原文、命中词和前 7 天的渠道变化；每个话题都整理了可借鉴的功能、待验证的需求假设和实验方法，把「看到热点」和「怎么借鉴」放在一起。

### 对话、记忆与确认卡

- **带记忆的对话**：姓名、城市、职业、兴趣、偏好和随口提过的事，沉淀成记忆卡，随时查看、修改、遗忘
- **写作草稿**：邮件 / 消息 / 文章 / 笔记 → 确认卡（确认 / 带修改意见确认 / 拒绝并说明原因）
- **定时任务**：一次性提醒、自定义只读任务，结果进应用内收件箱，并推送到已绑定的飞书 / 微信
- **安全输入区**：密码、手机号一律不进聊天，转加密网页安全输入区，API 从不返回明文

### Mac 菜单栏晨报

手动打开 `AI 玩意儿.app`，菜单栏常驻太阳图标。每天本地时间 09:00 生成晨报：最多 5 条精选、3 个热点；关窗仍可运行，睡眠错过后唤醒补生成。「全部资讯」保留紧凑列表，每屏可扫读 4–5 条。晨报快照按会话保存，只保留最近一期，普通刷新不会改写当日已生成的晨报。

构建与使用详见 [desktop/README.md](desktop/README.md)。

### 多渠道接入

两个渠道默认都关。所有渠道走同一个网关：入站归一 → 绑定检查 → 隐私拦截 → 同一个 agent thread → 渲染 → 出站。

| 渠道 | 开关 | 接入方式 |
|------|------|----------|
| 飞书 | `FEISHU_ENABLED=1` + App ID / Secret | 官方 SDK 长连接，不需要公网地址，见 [docs/feishu-长连接.md](docs/feishu-长连接.md) |
| 微信 | `OPENCLAW_WECHAT_ENABLED=1` + Webhook Token | OpenClaw Gateway + [桥接插件](integrations/openclaw-personal-agent-bridge/README.md) |
| QQ 等 | 未实现 | 只留了 `ChannelAdapter` 接口，按 [CONTRIBUTING 第三层](CONTRIBUTING.md) 补 |

绑定走对话里的一次性链接；隐私不进聊天；草稿只发预览。细节见 [docs/channels.md](docs/channels.md)。

### 安全与隐私

这些不是「建议」，而是有测试守着的不变量：

- 身份只来自服务端签发的会话，`AUTH_SECRET` 缺失时所有 `/api` 返回 503
- 确认门禁：草稿、定时任务、外部工具全部过确认卡，一次性、参数绑定的确认凭证
- 出站防泄露 fail closed；密码、手机号在进入 LangGraph 之前就被拦下
- 网页抓取内容一律按不可信数据进提示词，防提示注入有专门测试
- 预算与失控检测：按任务难度限步数 / 时长 / token / 费用
- 轨迹日志入库前统一脱敏，用户以 HMAC 假名出现
- 金标回归 `tests/golden/` 覆盖安慰、危机、草稿、泄露、轨迹鉴权

改动前请读 [CONTRIBUTING.md](CONTRIBUTING.md) 的「不要动的东西」。

## 安装

### 网页版（三分钟）

```sh
git clone https://github.com/xuanerxx777/Personal-Agent.git && cd Personal-Agent
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -c requirements.lock
cp .env.example .env   # 至少填 AUTH_SECRET：python -c "import secrets; print(secrets.token_hex(32))"
python scripts/install_brief_translation.py   # 本地翻译包，约 70 MB，跳过可读原文
uvicorn app.main:app --host 127.0.0.1 --port 8787
```

| 页面 | 地址 |
|------|------|
| 对话助手 | http://127.0.0.1:8787/ |
| 今日简报 | http://127.0.0.1:8787/brief |
| 健康检查 | http://127.0.0.1:8787/health |

### Mac 桌面版

需要 macOS、Xcode Command Line Tools 和 Python 3.12，在项目根目录：

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -c requirements.lock pyinstaller==6.22.3
.venv/bin/python scripts/install_brief_translation.py
bash desktop/build.sh
open "dist/AI 玩意儿.app"
```

本地构建采用临时签名，尚未经过 Apple 公证。详见 [desktop/README.md](desktop/README.md)。

### Docker

```sh
docker build -t personal-agent .
docker run --rm -p 8787:8787 -e AUTH_SECRET=换成随机串 personal-agent
```

部署与运维（含 Postgres + RLS、Langfuse）见 [docs/deploy.md](docs/deploy.md)。

## 配置

完整键名与注释见 [`.env.example`](.env.example)。**不要提交填好的 `.env`。**

| 想要 | 需要填 |
|------|--------|
| 跑起来（简报 + 翻译 + 解读全本地） | `AUTH_SECRET` |
| 真模型对话 | `KIMI_API_KEY`，或 `LLM_FAST_*` / `LLM_STRONG_*` 指向任意 OpenAI 兼容接口 |
| 接飞书 / 微信 | `PUBLIC_BASE_URL`（HTTPS）+ 对应渠道开关 |
| 定时任务与提醒 | `PROACTIVE_ENABLED=1`、`PROACTIVE_TZ` |
| 管理后台与轨迹查询 | `HARNESS_ADMIN_TOKENS` |
| 向量记忆 / Langfuse / Postgres | 见 `.env.example` 与 [docs/](docs/) |

## 工作原理

```mermaid
flowchart LR
    subgraph 入口
        W[网页 · 工作台与对话]
        F[飞书长连接]
        X[微信 · OpenClaw 桥]
    end
    W & F & X --> G["渠道网关<br/>入站归一 · 绑定检查 · 隐私拦截"]
    G --> R[LangGraph Router]
    R --> C[chat]
    R --> D[draft → confirm]
    R --> P[profile]
    C & D & P --> T["工具注册表<br/>风险等级 · 确认门禁 · 超时 · 审计"]
    T --> L["LLM 网关<br/>FAST / STRONG · 模型链降级"]
    T --> M[("记忆<br/>档案 · 情节 · 摘要 · 可选向量")]
    C & D & P --> H["出站护栏<br/>防泄露 · 脱敏 · 轨迹日志"]
    H --> G
```

简报链路独立于模型网关：抓取与筛选在 [app/agent/briefing.py](app/agent/briefing.py)，英译中走本地模型（[app/agent/brief_translation.py](app/agent/brief_translation.py)），不依赖云端密钥。更完整的图和设计取舍：[docs/agent-stack.md](docs/agent-stack.md) · [docs/技术架构.md](docs/技术架构.md) · [docs/mmd/](docs/mmd/)。

## 目录结构

```
Personal-Agent/
├── app/                    ← 服务端：路由、编排、工具、护栏
│   ├── agent/                  ← LangGraph 子图、简报、记忆、调度
│   ├── gateway/                ← LLM 网关：FAST / STRONG、降级链
│   ├── channels/               ← Web / 飞书 / OpenClaw 渠道适配
│   └── prompts/                ← 版本化提示词，哈希被测试锁定
├── static/                 ← 原生 JS 前端：对话与简报工作台
├── desktop/                ← macOS 桌面版：菜单栏晨报、本地服务封装
├── scripts/                ← 翻译包安装、金标回归、冒烟测试
├── tests/                  ← 单元、集成与金标回归（golden/）
├── data/                   ← 本地数据库与翻译模型（不入库）
├── docs/                   ← 设计文档、检索实验与截图
├── integrations/           ← OpenClaw 微信桥接插件
└── CONTRIBUTING.md         ← 二次开发地图：五层改动路径
```

## 核心设计原则

1. **精选优于全量** — 每期最多 5 条，宁缺毋滥
2. **官方优先** — 同一话题官方来源优先，媒体作补充，热度可核对
3. **本地优先** — 检索、翻译、解读不依赖云端，阅读数据不出机器
4. **先确认，再行动** — 有后果的动作先出确认卡，隐私不进聊天
5. **记忆可审查** — 记忆卡可查看、可修改、可遗忘
6. **紧凑可扫读** — 一屏 4–5 条，两行摘要 + 一行推荐理由
7. **护栏是内置的** — 安全不变量有金标测试守着，改之前先读 CONTRIBUTING
8. **术语统一** — 中英不混译，一个概念一个叫法

## Roadmap

- 补充更多真实使用案例与截图
- 持续优化本地翻译质量与术语保护
- 扩展订阅源与话题覆盖
- 打通「资讯 → 知识卡 → 自测」的学习闭环
- 完善二次开发文档与示例工具

## FAQ

**简报和翻译需要云端模型密钥吗？**
不需要。抓取、筛选、英译中、解读与自测都在本地运行。只有对话能力需要模型 Key；不填也能启动，聊天走离线占位（mock），方便先看流程。

**数据存在哪里？**
服务端在本地 SQLite（`data/`）；收藏、显示语言和知识卡按会话保存在浏览器。Mac 版的数据库、日志和会话密钥在 `~/Library/Application Support/AIWanier/`，与网页版互不占用。重要笔记请导出备份。

**能接飞书 / 微信吗？**
能，默认关闭。飞书走官方 SDK 长连接（不需要公网地址），微信走 OpenClaw 桥。渠道账号通过一次性链接绑定到网页会话，共用档案和记忆。

**和上游 Personal Agent 什么关系？**
本项目基于 [hubooooooo/Personal-Agent](https://github.com/hubooooooo/Personal-Agent) 0.8.2（MIT）二次开发，沿用其会话、工具注册、记忆、渠道和安全护栏，新增「AI 玩意儿」简报工作台、热点榜、知识卡和 Mac 桌面版。

**Mac 版经过 Apple 公证了吗？**
没有。本地构建采用临时签名，尚未公证，适合自己机器使用。发布给其他用户前需核对可分发组件的授权与签名。

**怎么更新？**
`git pull` 后重新 `pip install -r requirements.txt -c requirements.lock`，翻译包有更新时再跑 `scripts/install_brief_translation.py`。

## 贡献

欢迎 Issue 和 PR。改动请优先：

- 改提示词新建 `app/prompts/<name>/v2.md`，不要改旧版本（哈希被测试锁定）
- 安全类改动必须跑 `AUTH_SECRET=x python tests/golden/run_golden.py --mode mock`，安全用例零失败
- 前端样式改动以 1360 × 820 内容区的扫读密度为准
- 把踩过的坑写进 `docs/` 对应文档

二次开发按改动深度分五层（换皮 / 加工具 / 加渠道 / 改记忆 / 改编排），入口文件和不能动的安全不变量见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## License

[MIT](LICENSE) © 基于 [hubooooooo/Personal-Agent](https://github.com/hubooooooo/Personal-Agent) 0.8.2 二次开发，保留其版权与许可声明。
