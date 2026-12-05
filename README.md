<p align="center">
  <img src="docs/images/hero.jpg" alt="Paseo++" width="100%">
</p>

<h1 align="center">Paseo++</h1>

<p align="center">
  <b>集成到 Paseo 里的个人全栈工作台</b><br>
  多模型 · 多设备 · 多智能体，再加上自己的一天，都放进一个应用里
</p>

<p align="center">
  <a href="https://github.com/getpaseo/paseo"><img alt="Paseo" src="https://img.shields.io/badge/Paseo-%E2%89%A5%200.17.6-5B5BD6"></a>
  <img alt="Plugins" src="https://img.shields.io/badge/plugins-9%20own%20%2B%208%20community-0EA5E9">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white">
  <img alt="Platforms" src="https://img.shields.io/badge/tested-Windows%20%7C%20macOS-555">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-22C55E"></a>
</p>

<p align="center">
  简体中文 · <a href="README.en.md">English</a>
</p>

---

[Paseo](https://github.com/getpaseo/paseo) 是一个开源的 AI 编码智能体客户端：一个应用里同时跑 Claude Code、Codex、Gemini、Grok、DeepSeek 等智能体，Windows、Mac 和手机连着同一组会话。它最好玩的地方是**一切皆插件**：侧栏、页面、设置页、斜杠命令、生命周期钩子，都能用插件加进去。

我在它上面继续做了集成：先写了几个补体验的小插件，再把自己每天用的个人工作台（日程、AI 早报、阅读清单、雅思、乐理、知识库、博客、社媒、数字我、记账）整个做成了一个插件。**工作台的入口就在 Paseo 侧栏里，整个工作台也跑在 Paseo 里面。** 这套东西我叫它 Paseo++，这个仓库是它脱敏后的完整代码。

仓库里是我 Paseo 上的全部东西：**9 个自己写的插件**（含一个随仓库附带的 Ferry）、**8 个社区插件**（以子模块固定在我在用的版本）、**开屏动画、鲸鱼桌宠、暗色主题、Paseo 多账号配置**，再加一个**一条命令全部装好**的安装脚本。

> 演示视频里的画面、配音和背景音乐，都是这个工作台里的智能体做的。

## 目录

- [一眼看完](#一眼看完)
- [第一部分：Paseo 本身能做什么](#第一部分paseo-本身能做什么)
- [第二部分：Paseo++ 加了什么](#第二部分paseo-加了什么)
  - [插件一览](#插件一览)
  - [社区插件](#社区插件)
  - [额外的东西](#额外的东西)
  - [个人工作台](#个人工作台)
- [架构](#架构)
- [快速开始](#快速开始)
- [配置](#配置)
- [仓库结构](#仓库结构)
- [隐私与安全](#隐私与安全)
- [开发](#开发)
- [已知限制](#已知限制)
- [致谢](#致谢)
- [许可证](#许可证)

## 一眼看完

| | Paseo 自带 + 社区插件 | Paseo++ 新增（本仓库） |
|---|---|---|
| **多模型** | Claude Code、Codex、Gemini（Antigravity）、Grok、DeepSeek 等，各跑各的 harness | 会话自动起「[分类] 对象：动作」格式的标题 |
| **多设备** | Windows、Mac、手机连同一组会话，实时同步 | 远程文件：任何客户端都能浏览、打开主机和 SSH 集群上的文件 |
| **多智能体** | 主智能体派子智能体、模型之间接力 | 桌宠桥接：哪个智能体在干活、哪个在等你，桌面上的小鲸鱼会提醒 |
| **整理** | 置顶、看板、侧聊、技能库、PDF 阅读、额度显示 | 工作区分区（拖拽、自定义分区）、双击重命名、复制工作区 ID |
| **算力** | — | GPU 看板：几个集群的空卡、配额、磁盘和在跑作业，后台定时拉取 |
| **好看** | 主题系统 | Liang · DSH 暗色主题；Windows 上 Paseo 启动时播放开屏动画，之后半透明循环当背景 |
| **自己的一天** | — | 个人工作台：日程待办、AI 早报、阅读清单、雅思、乐理、知识库、博客与社媒、数字我、记账 |

## 第一部分：Paseo 本身能做什么

这部分是 Paseo 本身和社区插件的能力。社区插件不是我写的，以子模块收在 [`community-plugins/`](community-plugins)，见 [社区插件](#社区插件)。

<table>
  <tr>
    <td width="50%"><img src="docs/images/models.jpg" alt="多个模型并行规划"><br><sub><b>一个应用统一调度多家模型</b>：每个模型跑在自己的 harness 里，多个会话并行。</sub></td>
    <td width="50%"><img src="docs/images/devices.jpg" alt="三台设备同步"><br><sub><b>三端同步</b>：Windows 笔记本、Mac mini、手机连着同一个会话，在哪台上都能接着做。</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/team.jpg" alt="四个智能体合作做网页"><br><sub><b>智能体协作</b>：只说一句「做个网站」，主智能体自己拆活，派一个画图、一个排版、一个写文案。</sub></td>
    <td><img src="docs/images/features.jpg" alt="自带功能"><br><sub><b>自带与社区功能</b>：侧聊、任务看板、置顶分区、技能库、PDF 阅读、模型接力、子智能体、主题。</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/usage.jpg" alt="每台设备上的额度"><br><sub><b>额度</b>：每个账号还剩多少额度，每台设备上都看得到。</sub></td>
    <td><img src="docs/images/plugins.jpg" alt="一切皆插件"><br><sub><b>一切皆插件</b>：上面这些很多是社区作者写的插件，见 <a href="#致谢">致谢</a>。</sub></td>
  </tr>
</table>

## 第二部分：Paseo++ 加了什么

### 插件一览

| 插件 | 目录 | 作用 | 依赖 |
|---|---|---|---|
| **个人工作台** | [`plugins/workbench`](plugins/workbench) | 侧栏入口 + 原生页面，把下面的 Web 应用接进 Paseo；AI 早报、雅思、乐理在插件里每天自动更新；斜杠命令 `/spend` `/income` `/note` `/clue` | [`apps/workbench`](apps/workbench) 在跑；可选 DashScope（百炼）Key |
| **远程文件** | [`plugins/remote-files`](plugins/remote-files) | 像 VS Code Remote 一样浏览主机上任意文件：侧栏文件树、只读查看器（行号、跳行、图片、Markdown）、SSH 主机切换；接管聊天里打不开的路径链接；`/rf 路径[:行号]` | 可选：`~/.ssh/config` 里配好免密的主机 |
| **工作区分区** | [`plugins/workspace-zones`](plugins/workspace-zones) | 在 Paseo 默认分组旁加「置顶区 / 待会仔细看 / 继续推进」和任意自定义分区，拖拽排序，状态存在各自主机上，多端一致；`/zone` | — |
| **Quick UX** | [`plugins/quick-ux`](plugins/quick-ux) | 双击重命名工作区、智能体和终端标签；右键或 `/wsid` 复制工作区 ID | — |
| **会话自动命名** | [`plugins/session-titles`](plugins/session-titles) | 新会话第一条消息发出后，用本机 Codex CLI 生成 `[分类] 对象：动作` 格式的标题，分类表可按工作区路径定制 | 本机装有 Codex CLI |
| **桌宠桥接** | [`plugins/whale-pet-bridge`](plugins/whale-pet-bridge) | 把智能体的「工作中 / 等确认 / 完成 / 失败」写进 `~/.paseo/whale-pet/state.json`，任何桌宠都可以读 | 桌宠见 [`extras/whale-pet`](extras/whale-pet) |
| **能用的卡（GPU 看板）** | [`plugins/gpu-board`](plugins/gpu-board) | 侧栏里看各集群的空卡、显存、利用率、配额、磁盘余量和在跑作业；内置三类接入：SSH 网关后的多台机器、云厂商集群 + 共享盘、经跳板机的 Slurm 集群；daemon 后台定时拉取，全部只读 | Paseo ≥ 0.18.1；机器列表和主机按自己的改 |
| **Liang · DSH 主题** | [`plugins/liang-dsh-theme`](plugins/liang-dsh-theme) | 一套暗色主题：近黑底、暖棕侧栏、金色强调 | — |
| **Ferry**（随仓库附带） | [`plugins/ferry`](plugins/ferry) | 把一段对话换到另一个模型上接着做，再换回来：同一会话库直接续上、换回时只补缺的部分、其他情况按预算交接；`/ferry`。作者是 Ferry contributors，MIT，原样收录 | — |

<p align="center"><img src="docs/images/whale.jpg" alt="桌宠" width="80%"><br><sub>桌宠桥接 + 小鲸鱼：哪个智能体在干活、哪个在等我，它会提醒我。角色来自 <a href="https://github.com/yanzwzz">yanzwzz</a> 的 DSH whale girl pet。</sub></p>

### 社区插件

这 8 个是别人写的，我每天都在用。它们以 git 子模块放在 [`community-plugins/`](community-plugins)，固定在我装的那个版本，代码和授权以原仓库为准；安装脚本从 Paseo 插件市场装最新版。

| 插件 | 作者 | 作用 | 子模块 | 市场 ID |
|---|---|---|---|---|
| Better Paseo | RoundRedDot | 所有设备上的智能体放进一个任务看板；聊天时间线重绘成紧凑的行 | [`better-paseo`](community-plugins/better-paseo) | `roundreddot/better-paseo` |
| Side Chat 侧聊 | Moyf | 智能体干活时 `/btw` 旁问、`/side` 做小活、`/fork` 分叉，不打扰主会话 | [`paseo-sidechat`](community-plugins/paseo-sidechat) | `moyf/sidechat` |
| Annotations | neunzig-zehn | 像批注文档一样圈出回答里的某段，随下一条消息发回去 | [`paseo-annotations`](community-plugins/paseo-annotations) | `neunzig-zehn/annotations` |
| PDF and Office viewer | nkwib | 在 Paseo 里看智能体产出的 PDF、Office、表格，PDF 页批注发给智能体 | [`paseo-doc-viewer`](community-plugins/paseo-doc-viewer) | `nkwib/doc-viewer` |
| Token usage | a31521424 | 用 ccusage 统计各智能体的 token 用量和按 API 价折算的花费 | [`paseo-kit`](community-plugins/paseo-kit)（`plugins/ccusage-stats`） | `a31521424/ccusage-stats` |
| Paseo Accounts | jgreys | 同时挂多个订阅账号，一个到上限自动换到额度最多的那个 | [`paseo-accounts`](community-plugins/paseo-accounts) | `jgreys/accounts` |
| Skills | gpambrozio | 列出智能体能用的技能，渲染 SKILL.md，一键调用 | [`gpambrozio-paseo-plugins`](community-plugins/gpambrozio-paseo-plugins)（`skills`） | `gpambrozio/skills` |
| paseo-math | hoeunsu3 | 聊天里用 KaTeX 渲染 LaTeX 公式 | [`paseo-math`](community-plugins/paseo-math) | `git:https://github.com/hoeunsu3/paseo-math.git` |

### 额外的东西

| 内容 | 目录 | 说明 |
|---|---|---|
| **开屏动画**（Windows） | [`extras/boot-animation`](extras/boot-animation) | 检测到 Paseo 桌面端启动，就盖在它的窗口上播放开屏动画（Claude / Codex / Gemini 三套随机轮播），之后循环段半透明、点击穿透，一直当背景。不改 Paseo 的任何文件。改编自 [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations)，代码 GPL-3.0；视频素材不在仓库里，安装时从原仓库下载 |
| **鲸鱼桌宠**（macOS + Windows） | [`extras/whale-pet`](extras/whale-pet) | 读桌宠桥接写的状态文件：智能体开工、等你确认、跑了很久、完成、失败时有不同动画和提示；可拖到屏幕边上收起。角色和动画来自 [yanzwzz/dsh-whale-girl-pet](https://github.com/yanzwzz/dsh-whale-girl-pet)（MIT），构建脚本从那里抽帧 |
| **Paseo 配置示例** | [`config/`](config) | 多账号（同一个 Codex 换 `CODEX_HOME` 当第二个号）、Grok 和 DeepSeek Harness 通过 ACP 接入、预设的模型档位、中继 |
| **一键安装** | [`scripts/`](scripts) | `install.sh`（macOS / Linux）和 `install.ps1`（Windows），装全部插件或挑着装 |

### 个人工作台

工作台分两层：**Web 应用**（[`apps/workbench`](apps/workbench)，Next.js 15，数据存在本地 JSON）负责存数据、对接飞书和 GitHub；**Paseo 插件**（[`plugins/workbench`](plugins/workbench)）在 Paseo 里画原生界面，所以桌面端、网页端和手机上的 Paseo 都能打开它。

<p align="center"><img src="docs/images/workbench.jpg" alt="工作台在 Paseo 里" width="90%"><br><sub>入口在 Paseo 侧栏，整个工作台跑在 Paseo 里面。</sub></p>

| 模块 | 做什么 | 数据从哪来 |
|---|---|---|
| **今日** | 日期栏一点展开月历；今天的计划、飞书日程、日记里的待办 | 飞书日历、飞书日记（`lark-cli`，只读） |
| **AI 早报** | 每天早上生成一份图文早报：每条带原文分享图，arXiv 论文取第一张图；按你的画像和兴趣打分筛选 | 几十个 AI 机构博客和媒体的 RSS、arXiv、GitHub 等 + DashScope 兼容接口 |
| **阅读清单** | 公众号、小红书、知乎、微信读书的收藏统一管理 | 粘贴分享链接，或从知乎、微信读书、小红书收藏导入，存在本机 |
| **雅思 / 乐理** | 每日学习任务、间隔复习的词汇、官方免费备考资料；乐理按一套 beat 制作流程分课 | 插件内置课程与资料 + 模型生成的当日内容 |
| **知识库** | 飞书知识库的目录和文档在 Paseo 里直接读，图片走本机签名缓存 | 飞书 Wiki（`lark-cli`） |
| **蒸馏** | 值得学的人、正在学的主题，从「学」到「懂」到「用」 | 本地 JSON |
| **博客与社媒** | 写博客草稿并发布到 GitHub Pages 主页；各平台粉丝数，GitHub 和 B 站自动同步 | `gh`、公开 API、手动填写 |
| **Projects** | 项目列表，GitHub 仓库自动同步；可镜像一份飞书项目页 | `gh` / GitHub API、飞书 |
| **数字我** | 个人档案、时间线、技能、记忆条目 | 本地 JSON |
| **记账** | 账户、流水、订阅、目标、净资产走势；聊天框里 `/spend 38 午饭 微信` 直接记一笔，不会发给智能体 | 本地 JSON（不进 git） |

<table>
  <tr>
    <td width="33%"><img src="docs/images/calendar.jpg" alt="日程与待办"><br><sub>日程与待办</sub></td>
    <td width="33%"><img src="docs/images/reading.jpg" alt="阅读清单"><br><sub>阅读清单</sub></td>
    <td width="33%"><img src="docs/images/knowledge.jpg" alt="知识库"><br><sub>知识库</sub></td>
  </tr>
</table>

## 架构

```mermaid
flowchart LR
  subgraph Clients["Paseo 客户端"]
    W["Windows 桌面端"]
    M["Mac 桌面端 / 网页端"]
    P["手机"]
  end

  subgraph Host["常驻主机（例如 Mac mini）"]
    D["Paseo daemon"]
    subgraph Plugins["Paseo++ 插件"]
      WB["workbench"]
      RF["remote-files"]
      WZ["workspace-zones"]
      QU["quick-ux"]
      ST["session-titles"]
      WP["whale-pet-bridge"]
      GB["gpu-board"]
      FE["ferry"]
    end
    APP["apps/workbench<br/>Next.js · data/*.json"]
    A["Claude Code / Codex / Gemini / Grok / DeepSeek …"]
  end

  Clients <-->|"直连或 relay"| D
  D --- Plugins
  D --- A
  WB -- "HTTP + 口令" --> APP
  WB -- "早报 / 雅思 / 乐理" --> LLM["DashScope 兼容接口"]
  APP -- "lark-cli" --> F["飞书 日历 / 日记 / 知识库"]
  APP -- "gh / GitHub API" --> G["GitHub"]
  RF -- "ssh（只读）" --> S["SSH 主机 / 集群"]
  ST -- "codex exec" --> CX["Codex CLI"]
  WP -- "state.json" --> PET["桌宠（extras/whale-pet）"]
  GB -- "ssh（只读）" --> S
```

- 插件的服务端跑在 Paseo daemon 里，客户端界面由 Paseo 打包后发给每个连上来的客户端，所以手机上也能用。
- 工作台的口令只保存在 daemon 的插件设置里，只发给你填的那个地址。
- 远程文件只读：用 daemon 用户自己的权限读本机文件，用他自己的 ssh 免密登录 SSH 主机，内容只经 Paseo 的连接发给客户端。

## 快速开始

**前提**

- [Paseo](https://github.com/getpaseo/paseo) 0.17.6 或更新；GPU 看板要 0.18.1（作者在 0.18 上用，Windows 和 macOS 都试过）
- Node.js 20+（只有个人工作台的 Web 应用需要）
- 按需：飞书 CLI `lark-cli`（飞书日程、日记、知识库）、[`gh`](https://cli.github.com/)（GitHub）、DashScope Key（AI 早报）、Codex CLI（会话命名）

**1. 克隆**（带上子模块，社区插件的源码才会下来；只想装插件的话不带也行）

```bash
git clone --recursive https://github.com/Haohaha-11/paseo-plus-plus.git
cd paseo-plus-plus
```

**2. 一条命令装好全部插件**：先装 `plugins/` 里的 9 个，再从插件市场装 8 个社区插件，最后列出结果。Paseo 会自己打包插件，不需要先 `npm install`。

```bash
# macOS / Linux
scripts/install.sh
scripts/install.sh --own                    # 只装自己写的
scripts/install.sh --skip workbench         # 跳过某个（可重复）
scripts/install.sh -- --host <host:port 或配对链接>   # 装到另一台机器的 daemon
```

```powershell
# Windows（没有 paseo 命令时自动用 Paseo 桌面端自带的 CLI）
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Own -Skip workbench,gpu-board
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -PaseoHost <host:port 或配对链接>
```

也可以一个个装：`paseo plugin install ./plugins/remote-files`、`paseo plugin install moyf/sidechat`。

**可选：开屏动画和桌宠**

```powershell
# Windows 开屏动画：下载素材（约 180 MB）、编译、设开机自启
powershell -ExecutionPolicy Bypass -File extras\boot-animation\install.ps1
```

```bash
# 鲸鱼桌宠（macOS）：先拿到角色素材，再抽帧、编译
git clone https://github.com/yanzwzz/dsh-whale-girl-pet.git ../dsh-whale-girl-pet
extras/whale-pet/frames/extract.sh ../dsh-whale-girl-pet   # 需要带 libvpx 的 ffmpeg
extras/whale-pet/mac/build.sh                               # 装到 ~/Applications
```

Windows 上的桌宠：`extras\whale-pet\frames\extract.ps1 -Src <dsh-whale-girl-pet>`，再 `extras\whale-pet\win\build.ps1 -DshPet <dsh-whale-girl-pet>`。

**3. 跑个人工作台的 Web 应用**（只装 `workbench` 插件时需要）

```bash
cd apps/workbench
cp .env.example .env.local      # 至少设一个 HAOCEANLAB_PASSCODE
npm install
npm run build
npm run start                    # 默认只监听 127.0.0.1:3080
```

`data/` 里是几份示例数据，换成你自己的就行（见 [配置](#配置)）。

**4. 连起来**：Paseo 里打开 设置 → 插件 → Haoceanlab，填工作台地址（同一台机器就是 `http://127.0.0.1:3080`）和口令。侧栏出现「我的工作台」就好了。

> 想在手机或另一台电脑上用：工作台和 Paseo daemon 放在同一台常驻机器上，客户端通过 Paseo 自己的连接访问，不需要把 3080 端口暴露出去。

## 配置

### Web 应用（`apps/workbench/.env.local`）

| 变量 | 作用 |
|---|---|
| `HAOCEANLAB_PASSCODE` | 页面和 API 的口令。只在本机用可以不设，绑到局域网或公网时**必须**设 |
| `HAOCEANLAB_DATA_DIR` | 数据目录，默认 `./data`；用来让一个试验实例读写另一份数据 |
| `GITHUB_USER` | 同步哪个 GitHub 账号的仓库和粉丝；不设就取 `data/workspace.json` 里的主页链接 |
| `GITHUB_TOKEN` | 没有 `gh` 的环境里同步 GitHub（有 `gh` 时自动用它） |
| `HOMEPAGE_REPO` / `HOMEPAGE_URL` / `HOMEPAGE_GITHUB_REPO` | 博客页管理的 GitHub Pages 主页：本地克隆路径、网址、仓库名 |
| `DASHSCOPE_API_KEY` | AI 早报用的 Key，也可以在插件设置页填 |

### 数据（`apps/workbench/data/`）

| 文件 | 内容 | 进 git |
|---|---|---|
| `workspace.json` | 你的名字、主页、飞书链接、快捷链接 | 示例进，自己的建议别进 |
| `me.json` | 数字我的档案 | 同上 |
| `projects.json` `social.json` `distill.json` `knowledge.json` `diary.json` | 各模块数据 | 同上 |
| `finance.json` `feishu-diary.json` `feishu-projects.json` `blog-drafts.json` `kb-media/` | 记账、飞书镜像、草稿、图片缓存 | **不进**（已在 `.gitignore`） |

页面上的改动会立即写进这些 JSON；也可以直接编辑文件，页面重新获得焦点时会读到新内容。头像和插画在 `public/me/`，横幅背景在 `public/bg/`，换成自己的即可。

### Paseo 本身

[`config/paseo-config.example.json`](config/paseo-config.example.json) 是作者 `config.json` 的脱敏版：多账号、ACP 接入的 Grok 和 DeepSeek Harness、预设模型档位、中继。各字段的说明见 [`config/README.md`](config/README.md)。

### 插件设置

都在 Paseo 的 设置 → 插件 里：

- **Haoceanlab**：工作台地址和口令、模型 Key 和模型名、早报时间表、横幅文字、飞书链接、预算、社媒账号。早报的读者画像在设置页里改成你自己的。
- **远程文件**：链接接管模式（自动 / 总是 / 不接管）、是否显示点文件、SSH 配置路径、「在 VS Code / Cursor 中打开」用的 SSH 别名。
- **会话自动命名**：分类表在 [`plugins/session-titles/server/rules.ts`](plugins/session-titles/server/rules.ts)，按工作区路径匹配。
- **能用的卡**：三类接入默认都关着。机器列表在 [`server/onething.ts`](plugins/gpu-board/server/onething.ts)、[`server/ebcloud.ts`](plugins/gpu-board/server/ebcloud.ts) 顶部，主机、账号、known_hosts、私钥在设置页填，填好再打开。
- **Ferry**：交接预算、各提供方的会话库位置、斜杠别名等，见 [`plugins/ferry/README.md`](plugins/ferry/README.md)。

## 仓库结构

```text
paseo-plus-plus/
├── apps/
│   └── workbench/            个人工作台 Web 应用（Next.js 15 + React 19 + Tailwind v4）
│       ├── data/             示例数据（JSON，无数据库）
│       ├── public/           头像插画、背景图
│       └── src/
│           ├── app/          页面与 API 路由（store / github / feishu / blog / calendar …）
│           ├── components/   各模块客户端组件
│           └── lib/          数据读写、飞书与 GitHub 同步、记账、指标
├── plugins/                  自己写的插件（每个都能单独装）
│   ├── workbench/            工作台插件（client/ 原生界面，server/ 与 Web 应用通信、早报与学习内容）
│   ├── remote-files/         远程文件
│   ├── workspace-zones/      工作区分区
│   ├── quick-ux/             双击重命名、复制工作区 ID
│   ├── session-titles/       会话自动命名
│   ├── whale-pet-bridge/     桌宠状态桥接
│   ├── gpu-board/            能用的卡（GPU 看板）
│   ├── liang-dsh-theme/      Liang · DSH 主题
│   └── ferry/                Ferry（MIT，原样收录）
├── community-plugins/        8 个社区插件（git 子模块，固定版本）
├── extras/
│   ├── boot-animation/       Windows 开屏动画（GPL-3.0）
│   └── whale-pet/            鲸鱼桌宠：mac/、win/、frames/（抽帧脚本）
├── config/                   Paseo 配置示例
├── scripts/                  install.sh / install.ps1
└── docs/images/              README 配图
```

每个插件目录下的 `OVERVIEW.md` 是它在 Paseo 插件页里显示的说明。

## 隐私与安全

- **数据都在你自己的机器上。** Web 应用只读写本地 JSON，记账、飞书镜像、草稿和图片缓存默认不进 git。
- **插件是受信任、不沙箱的代码**，运行在 daemon 用户的权限下。装之前请读一遍源码，这也是 Paseo 对所有插件的要求。
- Web 应用默认只监听 `127.0.0.1`。改绑到其他地址前先设 `HAOCEANLAB_PASSCODE`；不建议直接暴露到公网。
- 远程文件只读，不写任何文件；文本最多显示前 2 MB，图片 12 MB，单个目录最多 3000 项。
- 这个仓库是从作者在用的版本脱敏而来：个人数据、设备和集群地址、端口、账号、内部项目名都已去掉或换成示例。
- GPU 看板、远程文件只读：不提交、不取消作业，不写远端文件。

## 开发

```bash
# Web 应用
cd apps/workbench && npm install && npm run dev        # http://127.0.0.1:3080
npm run typecheck

# 任意插件（依赖只用于类型检查）
cd plugins/remote-files && npm install && npm run typecheck

# 改完后让 daemon 重新加载
paseo plugin reload remote-files
paseo plugin logs remote-files
```

写新插件可以从 `paseo plugin init <目录>` 开始。Paseo++ 里的插件大多是让 Paseo 里的智能体对照官方插件文档直接写出来的，这也是最推荐的开发方式。

## 已知限制

- 界面文字以中文为主。
- 远程文件的聊天链接接管、Quick UX 的双击重命名依赖 Paseo 网页 / 桌面端的页面结构，Paseo 大版本更新后可能要跟着改；手机端不生效。
- 会话自动命名按默认安装位置找 Codex CLI（macOS 用 ChatGPT.app 自带的，Windows 用 npm 全局安装的），装在别处要改 [`index.server.ts`](plugins/session-titles/index.server.ts) 顶部的路径。
- 飞书相关功能依赖本机登录好的 `lark-cli`；不用飞书的话这些模块会显示为空，其余功能不受影响。
- Web 应用写本地文件，不能直接部署到 Vercel 这类只读文件系统的平台。
- GPU 看板要 Paseo 0.18.1；三类接入是按作者用的集群写的，接别的集群要改 `server/` 里对应的采集脚本。
- 开屏动画只有 Windows 版；视频素材首次安装时从原仓库下载，约 180 MB。
- 桌宠的帧要自己从角色素材生成（需要带 libvpx 的 ffmpeg），仓库里不放图片。
- 安装脚本从插件市场装社区插件，拿到的是最新版，可能比 `community-plugins/` 里固定的版本新。
- 仓库里两个插件的 ID 和作者机器上不同（`session-titles`、`gpu-board`），在作者自己的机器上重复安装会出现两份。

## 致谢

Paseo++ 搭在这些项目之上，谢谢作者们：

| 项目 | 作者 | 在 Paseo++ 里 |
|---|---|---|
| [Paseo](https://github.com/getpaseo/paseo) | getpaseo | 一切的基础 |
| [Better Paseo](https://github.com/RoundRedDot/better-paseo) | RoundRedDot | 社区插件，任务看板与时间线 |
| [Side Chat](https://github.com/Moyf/paseo-sidechat) | Moyf | 社区插件，侧聊 |
| [Paseo Accounts](https://github.com/jgreys/paseo-accounts) | jgreys | 社区插件，多账号与额度 |
| [Annotations](https://github.com/neunzig-zehn/paseo-annotations) | neunzig-zehn | 社区插件，批注 |
| [PDF and Office viewer](https://github.com/nkwib/paseo-doc-viewer) | nkwib | 社区插件，文档查看 |
| [Token usage](https://github.com/a31521424/paseo-kit) | a31521424 | 社区插件，token 用量 |
| [Skills](https://github.com/gpambrozio/paseo-plugins) | gpambrozio | 社区插件，技能库 |
| [paseo-math](https://github.com/hoeunsu3/paseo-math) | hoeunsu3 | 社区插件，聊天里渲染公式 |
| Ferry | Ferry contributors | 模型之间接力，MIT，收录在 `plugins/ferry` |
| [T3 Code](https://github.com/pingdotgg/t3code) | pingdotgg | 迁移到 Paseo 之前用的客户端，桌宠最早为它而做 |
| [ai-boot-animations](https://github.com/wynneceles/ai-boot-animations) | wynneceles | 开屏动画，`extras/boot-animation` 由它改编 |
| [DSH whale girl pet](https://github.com/yanzwzz/dsh-whale-girl-pet) | yanzwzz | 小鲸鱼角色与动画 |
| AIHOT | KKKKhazix | AI 早报的精选信息源之一 |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | simple-icons | 封面里的模型图标 |

社区插件都可以在 Paseo 的插件市场里直接安装。`community-plugins/` 里只是指向原仓库的子模块，代码不在本仓库里，授权以各自仓库为准。

## 许可证

| 部分 | 许可证 |
|---|---|
| 本仓库自己的代码：`apps/`、`plugins/`（除 `ferry`）、`extras/whale-pet`、`config/`、`scripts/` | [MIT](LICENSE) |
| `plugins/ferry` | MIT，© Ferry contributors，见 [`plugins/ferry/LICENSE`](plugins/ferry/LICENSE) |
| `extras/boot-animation` | GPL-3.0，改编自 wynneceles/ai-boot-animations，见 [`extras/boot-animation/LICENSE`](extras/boot-animation/LICENSE)；下载的视频素材遵循原作者在各 `ASSETS-LICENSE.md` 里的条款 |
| `community-plugins/*` | 子模块，以各自仓库为准 |
| 桌宠角色与动画 | yanzwzz/dsh-whale-girl-pet，MIT；仓库里不放图片 |
