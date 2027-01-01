# AI 玩意儿 · macOS 桌面版

手动打开 `AI 玩意儿.app`，菜单栏会出现太阳图标和「AI 玩意儿」。独立窗口由 Swift、AppKit 和 WebKit 实现。应用自带 Python 服务和本地英译中模型，首次启动需联网读取公开订阅源，准备简报可能需要几十秒。每个订阅源缓存 30 分钟。

### 每天 09:00 的晨报

- [菜单栏](MorningMenu.swift)按 [Mac 本地时间](MorningSchedule.swift)运行。点红色关闭按钮或按 ⌘W 后仍会运行。通过菜单栏可查看最多 5 条精选、3 个热点，打开工作台或立即重新生成。
- 按 ⌘Q 会完全退出。应用不注册登录项，重启电脑后需要手动打开。唤醒或当天首次打开已过 09:00 时会补生成当天的晨报。全量读取失败时保留上期，定时任务未完成会在 10 分钟后重试。部分来源读取失败时会标明缺失来源。
- [晨报快照](../static/js/briefMorning.js)按当前会话保存在 WebKit 本地存储中，只保留最近一期。「查看今日晨报」可以回看生成时的精选和渠道证据。普通刷新或调整关注不会改写当日已生成的晨报。菜单栏的「立即生成晨报」会在成功后替换上期。

### 紧凑阅读

「今日简报」每条精选显示最多两行摘要、来源、话题热度和一行推荐理由。点击标题或摘要原地展开，查看完整摘要、下一步和知识卡入口。「全部资讯」默认只显示一行摘要。点击来源直达原文，列表上方可以全部展开或收起。

| 操作 | 快捷键 |
| --- | --- |
| 今日简报、全部资讯、稍后阅读、知识卡 | ⌘1 至 ⌘4 |
| 搜索资讯 | ⌘F |
| 刷新简报 | ⌘R |
| 标题获得焦点后切换条目 | ↑ / ↓ |
| 展开或收起当前条目 | 回车或空格 |
| 收起当前条目 | Esc |
| 关闭窗口并常驻菜单栏 | ⌘W |
| 退出应用和本地服务 | ⌘Q |

首页右侧「热点榜」可以查看新增和减少的渠道、原文和产品启发。每个话题都有可借鉴的功能、待验证的需求假设和实验方法。点击文章下方「解读与自测」可以看讲解和做题。原文链接在默认浏览器打开，导出知识卡时可以选择 Markdown 保存位置。

布局参考 Apple 的 [macOS 设计指南](https://developer.apple.com/design/human-interface-guidelines/designing-for-macos) 与 [排版指南](https://developer.apple.com/design/human-interface-guidelines/typography)。使用系统字体时，在 1360 × 820 的内容区读完 5 条精选约需一屏半。「全部资讯」一屏可以完整显示 5 条折叠资讯，较小窗口通常为 4 条。

## 本地数据

- [窗口与菜单](main.swift)启动并管理[本地服务](server.py)，只监听 `127.0.0.1:18787`，使用每次启动单独生成的访问凭据。与开发用网页版的 8787 端口互不占用。
- 桌面服务的数据库、日志与会话密钥放在 `~/Library/Application Support/AIWanier/`。收藏、知识卡和自测通过记录按会话保存在应用的 WebKit 本地存储里，和普通浏览器分开。重要笔记请导出备份。
- 本地简报、翻译、解读和自测无需云端密钥。原项目的对话能力另需模型配置。桌面应用不读取开发目录里的 `.env`。
- 本地构建已在 Apple Silicon Mac 上验证，采用临时签名，尚未经过 Apple 公证。仓库不包含个人数据库、凭据、打包二进制或翻译模型。

## 从源码构建

使用 macOS、Xcode Command Line Tools 和 Python 3.12。在项目根目录执行以下命令。构建默认从 `data/` 读取翻译资源，另设目录时请在同一终端导出 `DATA_DIR`。

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -c requirements.lock pyinstaller==6.22.3
.venv/bin/python scripts/install_brief_translation.py
bash desktop/build.sh
open "dist/AI 玩意儿.app"
```

[构建脚本](build.sh)调用 [PyInstaller 脚本](freeze.sh)封装本地服务。仅修改静态页面或窗口代码时可以用 `bash desktop/build.sh --reuse-service` 复用已有的服务。发布给其他用户前还需核对可分发组件的授权与签名。翻译模型出处参见[项目说明](../docs/brief.md#中文阅读与核对)。
