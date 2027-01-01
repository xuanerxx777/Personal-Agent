# AI 玩意儿 · macOS 桌面版

打开 `AI 玩意儿.app` 即可使用。独立窗口由 Swift、AppKit 和 WebKit 实现。应用自带 Python 服务和本地英译中模型，首次启动需联网读取公开订阅源，准备简报可能需要几十秒。打开和手动刷新时读取资讯，每个订阅源缓存 30 分钟。若有来源读取失败，页面会显示来源名，稍后按 ⌘R 可以重试。

| 操作 | 快捷键 |
| --- | --- |
| 今日简报、全部资讯、稍后阅读、知识卡 | ⌘1 至 ⌘4 |
| 搜索资讯 | ⌘F |
| 刷新简报 | ⌘R |
| 退出应用和本地服务 | ⌘Q |

首页右侧「热点榜」可以查看渠道变化、原文和产品启发。点击文章下方「解读与自测」可以看讲解和做题。原文链接在默认浏览器打开，导出知识卡时可以选择 Markdown 保存位置。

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
