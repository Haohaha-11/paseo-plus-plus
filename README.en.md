<p align="center">
  <img src="docs/images/hero.jpg" alt="Paseo++" width="100%">
</p>

<h1 align="center">Paseo++</h1>

<p align="center">
  <b>A personal full-stack workbench, built into Paseo</b><br>
  Many models, many devices, many agents, and my own day, all in one app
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
  <a href="README.md">简体中文</a> · English
</p>

---

[Paseo](https://github.com/getpaseo/paseo) is an open-source client for AI coding agents. One app runs Claude Code, Codex, Gemini, Grok, DeepSeek and more, and my Windows laptop, Mac and phone all connect to the same sessions. Its best idea is that **everything is a plugin**: sidebar views, screens, settings pages, slash commands and lifecycle hooks can all be added by plugins.

I kept integrating things on top of it. First a few small plugins that smooth out daily use, then my whole personal workbench (calendar, AI morning brief, reading list, IELTS, music theory, knowledge base, blog, socials, a digital me, budgeting) as one plugin. **Its entry sits in Paseo's sidebar, and the whole workbench runs inside Paseo.** I call the result Paseo++. This repository is its complete code, with personal data removed.

It holds everything on my Paseo: **9 plugins of my own** (including Ferry, which ships with the repo), **8 community plugins** (as submodules pinned to the versions I run), **a boot animation, a desk pet, a dark theme and my multi-account Paseo config**, plus **one script that installs it all**.

> The demo video, its voice-over and its background music were all made by the agents in this workbench.

## At a glance

| | Paseo + community plugins | Added by Paseo++ (this repo) |
|---|---|---|
| **Models** | Claude Code, Codex, Gemini (Antigravity), Grok, DeepSeek… each in its own harness | Automatic `[category] subject: action` session titles |
| **Devices** | Windows, Mac and phone share the same live sessions | Remote Files: browse and open any file on the host or on SSH machines from any client |
| **Agents** | Lead agents spawn sub-agents; hand work between models | Desk-pet bridge: a little whale tells you which agent is working and which is waiting for you |
| **Organizing** | Pins, task board, side chats, skills, PDF reader, quota display | Workspace zones with drag and drop, double-click rename, copy workspace ID |
| **Compute** | — | GPU board: free GPUs, quotas, disks and running jobs across several clusters, refreshed in the background |
| **Looks** | Themes | The Liang · DSH dark theme; on Windows a boot animation plays when Paseo starts, then loops translucently as the background |
| **Your day** | — | Personal workbench: schedule, AI brief, reading list, IELTS, music theory, knowledge base, blog and socials, digital me, budgeting |

## Part 1: what Paseo already does

These come from Paseo itself and from community plugins. The community plugins are not mine; they live as submodules in [`community-plugins/`](community-plugins), see [Community plugins](#community-plugins).

<table>
  <tr>
    <td width="50%"><img src="docs/images/models.jpg" alt="Models planning in parallel"><br><sub><b>Many models, one app.</b> Each model runs in its own harness, and sessions work in parallel.</sub></td>
    <td width="50%"><img src="docs/images/devices.jpg" alt="Three devices in sync"><br><sub><b>Three devices in sync.</b> Pick up the same session on the laptop, the Mac mini or the phone.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/team.jpg" alt="Four agents build a page"><br><sub><b>Agents working together.</b> Say "build me a website" and the lead agent splits the job: artwork, layout, copy.</sub></td>
    <td><img src="docs/images/features.jpg" alt="Built-in features"><br><sub><b>Built in or from the community.</b> Side chats, task board, pinned zones, skills, PDF reader, handoffs, sub-agents, themes.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/usage.jpg" alt="Quota on every device"><br><sub><b>Quota everywhere.</b> Every account's remaining quota, on every device.</sub></td>
    <td><img src="docs/images/plugins.jpg" alt="Everything is a plugin"><br><sub><b>Everything is a plugin.</b> Many of the above are community plugins; see <a href="#acknowledgements">Acknowledgements</a>.</sub></td>
  </tr>
</table>

## Part 2: what Paseo++ adds

### Plugins

| Plugin | Folder | What it does | Needs |
|---|---|---|---|
| **Workbench** | [`plugins/workbench`](plugins/workbench) | Sidebar entry and native screens that bring the web app below into Paseo; the AI brief, IELTS and music-theory pages refresh daily inside the plugin; slash commands `/spend` `/income` `/note` `/clue` | [`apps/workbench`](apps/workbench) running; optional DashScope (Bailian) key |
| **Remote Files** | [`plugins/remote-files`](plugins/remote-files) | VS Code Remote–style browsing of any file on the host: sidebar tree, read-only viewer (line numbers, jump to line, images, Markdown), SSH host switcher; opens chat path links the client can't; `/rf path[:line]` | Optional: password-less hosts in `~/.ssh/config` |
| **Workspace Zones** | [`plugins/workspace-zones`](plugins/workspace-zones) | Adds built-in and custom zones next to Paseo's status groups, with drag and drop; zone state lives on each host, so every client agrees; `/zone` | — |
| **Quick UX** | [`plugins/quick-ux`](plugins/quick-ux) | Double-click to rename workspaces, agent and terminal tabs; copy a workspace ID from the menu or `/wsid` | — |
| **Session Titles** | [`plugins/session-titles`](plugins/session-titles) | After a new session's first message, names it `[category] subject: action` with the local Codex CLI; category tables can follow the workspace path | Codex CLI installed |
| **Whale Pet Bridge** | [`plugins/whale-pet-bridge`](plugins/whale-pet-bridge) | Writes agents' working / waiting / done / failed state to `~/.paseo/whale-pet/state.json` for any desk pet to read | See [`extras/whale-pet`](extras/whale-pet) |
| **GPU Board** | [`plugins/gpu-board`](plugins/gpu-board) | Free GPUs, memory, utilization, quotas, disk space and running jobs across clusters, in the sidebar; three built-in kinds: machines behind one SSH gateway, a cloud cluster with shared storage, and a Slurm cluster reached through a jump host; refreshed by the daemon in the background, all read-only | Paseo ≥ 0.18.1; edit the machine lists and hosts |
| **Liang · DSH theme** | [`plugins/liang-dsh-theme`](plugins/liang-dsh-theme) | A dark theme: near-black background, warm brown sidebar, gold accent | — |
| **Ferry** (ships with the repo) | [`plugins/ferry`](plugins/ferry) | Moves a conversation to another model and back: the same session where stores are shared, only what was missed when switching back, a budgeted handoff otherwise; `/ferry`. By Ferry contributors, MIT, included unchanged | — |

<p align="center"><img src="docs/images/whale.jpg" alt="Desk pet" width="80%"><br><sub>The bridge plus a little whale: it tells me which agent is working and which one is waiting for me. Character from <a href="https://github.com/yanzwzz">yanzwzz</a>'s DSH whale girl pet.</sub></p>

### Community plugins

These eight are by other people and I use them every day. They live as git submodules in [`community-plugins/`](community-plugins), pinned to the versions I run; their code and licenses are those of the original repos. The install script takes the latest versions from the Paseo marketplace.

| Plugin | Author | What it does | Submodule | Marketplace ID |
|---|---|---|---|---|
| Better Paseo | RoundRedDot | Every agent on one Tasks board across devices; a compact, faster chat timeline | [`better-paseo`](community-plugins/better-paseo) | `roundreddot/better-paseo` |
| Side Chat | Moyf | `/btw` to ask, `/side` for small tasks, `/fork` to clone, without touching the main session | [`paseo-sidechat`](community-plugins/paseo-sidechat) | `moyf/sidechat` |
| Annotations | neunzig-zehn | Comment on parts of an answer like reviewing a doc, and send the comments with your next message | [`paseo-annotations`](community-plugins/paseo-annotations) | `neunzig-zehn/annotations` |
| PDF and Office viewer | nkwib | Read PDFs, Office files and spreadsheets your agents produce; send PDF page notes to an agent | [`paseo-doc-viewer`](community-plugins/paseo-doc-viewer) | `nkwib/doc-viewer` |
| Token usage | a31521424 | Token usage and API-price cost of your agents, from ccusage | [`paseo-kit`](community-plugins/paseo-kit) (`plugins/ccusage-stats`) | `a31521424/ccusage-stats` |
| Paseo Accounts | jgreys | Several subscriptions side by side, switching automatically when one hits its limit | [`paseo-accounts`](community-plugins/paseo-accounts) | `jgreys/accounts` |
| Skills | gpambrozio | Lists an agent's skills, renders each SKILL.md and invokes it | [`gpambrozio-paseo-plugins`](community-plugins/gpambrozio-paseo-plugins) (`skills`) | `gpambrozio/skills` |
| paseo-math | hoeunsu3 | Renders LaTeX in chat with KaTeX | [`paseo-math`](community-plugins/paseo-math) | `git:https://github.com/hoeunsu3/paseo-math.git` |

### Extras

| What | Folder | Notes |
|---|---|---|
| **Boot animation** (Windows) | [`extras/boot-animation`](extras/boot-animation) | Plays a boot animation over the Paseo desktop window when it starts (Claude / Codex / Gemini, picked at random), then keeps the loop as a translucent, click-through background. Paseo's own files are never touched. Adapted from [wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations), code under GPL-3.0; the videos are not in this repo and are downloaded from the original on install |
| **Whale desk pet** (macOS + Windows) | [`extras/whale-pet`](extras/whale-pet) | Reads the bridge's state file and reacts when agents start, wait for you, run long, finish or fail; tuck it into a screen edge. Character and animations from [yanzwzz/dsh-whale-girl-pet](https://github.com/yanzwzz/dsh-whale-girl-pet) (MIT); the build scripts extract frames from it |
| **Paseo config example** | [`config/`](config) | Multiple accounts (a second Codex with its own `CODEX_HOME`), Grok and DeepSeek Harness over ACP, preset model profiles, relay |
| **One-step install** | [`scripts/`](scripts) | `install.sh` (macOS / Linux) and `install.ps1` (Windows): install everything or pick |

### The personal workbench

Two layers: a **web app** ([`apps/workbench`](apps/workbench), Next.js 15, data in local JSON files) stores data and talks to Feishu and GitHub; a **Paseo plugin** ([`plugins/workbench`](plugins/workbench)) draws native screens inside Paseo, so it opens in the desktop app, the web client and on the phone.

<p align="center"><img src="docs/images/workbench.jpg" alt="The workbench inside Paseo" width="90%"><br><sub>The entry is in Paseo's sidebar; the whole workbench runs inside Paseo.</sub></p>

| Module | What it does | Data source |
|---|---|---|
| **Today** | Tap the date for a month calendar; today's plan, Feishu events and diary to-dos | Feishu calendar and diary via `lark-cli` (read-only) |
| **AI brief** | A picture-magazine brief every morning: each story with its share image, arXiv papers with their first figure; scored against your profile and interests | RSS from dozens of AI labs and outlets, arXiv, GitHub… + any DashScope-compatible endpoint |
| **Reading list** | Saved posts from WeChat, Xiaohongshu, Zhihu and WeRead in one list | Paste share links, or import from Zhihu, WeRead and Xiaohongshu favourites; stored locally |
| **IELTS / music theory** | Daily study tasks, spaced-repetition vocabulary, official free prep material; music theory lessons follow a beat-making pipeline | Built-in courses and material + model-generated daily content |
| **Knowledge base** | Read your Feishu wiki tree and docs inside Paseo; images go through a locally signed cache | Feishu wiki via `lark-cli` |
| **Distill** | People worth learning from, and topics moving from learning to understanding to using | Local JSON |
| **Blog & socials** | Draft posts and publish them to a GitHub Pages homepage; follower counts, with GitHub and Bilibili synced automatically | `gh`, public APIs, manual entry |
| **Projects** | Project list with GitHub repos synced; optionally mirrors a Feishu project page | `gh` / GitHub API, Feishu |
| **Digital me** | Profile, timeline, skills, memory entries | Local JSON |
| **Budget** | Accounts, transactions, subscriptions, goals, net-worth trend; type `/spend 38 lunch wechat` in any composer to log an expense without sending it to the agent | Local JSON (never committed) |

<table>
  <tr>
    <td width="33%"><img src="docs/images/calendar.jpg" alt="Schedule and to-dos"><br><sub>Schedule and to-dos</sub></td>
    <td width="33%"><img src="docs/images/reading.jpg" alt="Reading list"><br><sub>Reading list</sub></td>
    <td width="33%"><img src="docs/images/knowledge.jpg" alt="Knowledge base"><br><sub>Knowledge base</sub></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart LR
  subgraph Clients["Paseo clients"]
    W["Windows desktop"]
    M["Mac desktop / web"]
    P["Phone"]
  end

  subgraph Host["Always-on host (e.g. a Mac mini)"]
    D["Paseo daemon"]
    subgraph Plugins["Paseo++ plugins"]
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

  Clients <-->|"direct or relay"| D
  D --- Plugins
  D --- A
  WB -- "HTTP + passcode" --> APP
  WB -- "brief / IELTS / music" --> LLM["DashScope-compatible API"]
  APP -- "lark-cli" --> F["Feishu calendar / diary / wiki"]
  APP -- "gh / GitHub API" --> G["GitHub"]
  RF -- "ssh (read-only)" --> S["SSH hosts / clusters"]
  ST -- "codex exec" --> CX["Codex CLI"]
  WP -- "state.json" --> PET["Desk pet (extras/whale-pet)"]
  GB -- "ssh (read-only)" --> S
```

- Plugin servers run inside the Paseo daemon; Paseo bundles each plugin's client UI and ships it to every connected client, phones included.
- The workbench passcode is stored only in the daemon's plugin settings and is sent only to the address you enter.
- Remote Files is read-only: it reads local files with the daemon user's permissions and reaches SSH hosts with that user's own password-less ssh.

## Quick start

**Requirements**

- [Paseo](https://github.com/getpaseo/paseo) 0.17.6 or later; the GPU board needs 0.18.1 (used daily on 0.18, on Windows and macOS)
- Node.js 20+ (only for the workbench web app)
- As needed: Feishu CLI `lark-cli`, [`gh`](https://cli.github.com/), a DashScope key (AI brief), Codex CLI (session titles)

**1. Clone** (with submodules, to get the community plugins' source; not needed just to install)

```bash
git clone --recursive https://github.com/Haohaha-11/paseo-plus-plus.git
cd paseo-plus-plus
```

**2. Install all plugins in one step.** The 9 in `plugins/` first, then the 8 community plugins from the marketplace, then a listing. Paseo bundles plugins itself, so no `npm install` is needed.

```bash
# macOS / Linux
scripts/install.sh
scripts/install.sh --own                    # only my own plugins
scripts/install.sh --skip workbench         # leave one out (repeatable)
scripts/install.sh -- --host <host:port or pairing URL>   # install on another machine's daemon
```

```powershell
# Windows (falls back to the CLI bundled with the Paseo desktop app when `paseo` is not on PATH)
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Own -Skip workbench,gpu-board
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -PaseoHost <host:port or pairing URL>
```

Or one at a time: `paseo plugin install ./plugins/remote-files`, `paseo plugin install moyf/sidechat`.

**Optional: boot animation and desk pet**

```powershell
# Windows boot animation: downloads the videos (about 180 MB), compiles, starts with Windows
powershell -ExecutionPolicy Bypass -File extras\boot-animation\install.ps1
```

```bash
# Whale desk pet on macOS: get the character assets, extract frames, build
git clone https://github.com/yanzwzz/dsh-whale-girl-pet.git ../dsh-whale-girl-pet
extras/whale-pet/frames/extract.sh ../dsh-whale-girl-pet   # needs ffmpeg with libvpx
extras/whale-pet/mac/build.sh                               # installs to ~/Applications
```

On Windows: `extras\whale-pet\frames\extract.ps1 -Src <dsh-whale-girl-pet>`, then `extras\whale-pet\win\build.ps1 -DshPet <dsh-whale-girl-pet>`.

**3. Run the workbench web app** (only needed for the `workbench` plugin)

```bash
cd apps/workbench
cp .env.example .env.local      # set at least HAOCEANLAB_PASSCODE
npm install
npm run build
npm run start                    # listens on 127.0.0.1:3080 only
```

`data/` holds small example files; replace them with your own (see [Configuration](#configuration)).

**4. Connect.** In Paseo, open Settings → Plugins → Haoceanlab and enter the workbench address (`http://127.0.0.1:3080` on the same machine) and the passcode. "我的工作台" (My workbench) appears in the sidebar.

> To use it from a phone or another computer, run the web app on the same always-on machine as the Paseo daemon. Clients reach it through Paseo's own connection, so port 3080 never needs to be exposed.

## Configuration

### Web app (`apps/workbench/.env.local`)

| Variable | Purpose |
|---|---|
| `HAOCEANLAB_PASSCODE` | Passcode for pages and API. Optional on localhost, **required** when bound to a LAN or public address |
| `HAOCEANLAB_DATA_DIR` | Data folder, default `./data`; lets a test instance use a copy of the data |
| `GITHUB_USER` | GitHub account to sync repos and followers from; defaults to the profile link in `data/workspace.json` |
| `GITHUB_TOKEN` | GitHub sync where `gh` isn't available (`gh` is used automatically when present) |
| `HOMEPAGE_REPO` / `HOMEPAGE_URL` / `HOMEPAGE_GITHUB_REPO` | The GitHub Pages homepage the Blog page manages: local clone, URL, repo name |
| `DASHSCOPE_API_KEY` | Key for the AI brief; can also be set on the plugin's settings page |

### Data (`apps/workbench/data/`)

| File | Contents | In git |
|---|---|---|
| `workspace.json` | Your name, homepage, Feishu links, quick links | Examples yes; your own, better not |
| `me.json` | Digital-me profile | Same |
| `projects.json` `social.json` `distill.json` `knowledge.json` `diary.json` | Module data | Same |
| `finance.json` `feishu-diary.json` `feishu-projects.json` `blog-drafts.json` `kb-media/` | Budget, Feishu mirrors, drafts, image cache | **Never** (already in `.gitignore`) |

Edits in the UI are written to these files at once; you can also edit them by hand and the page picks up changes when it regains focus. Avatar illustrations live in `public/me/`, banner backgrounds in `public/bg/`.

### Paseo itself

[`config/paseo-config.example.json`](config/paseo-config.example.json) is my `config.json` with personal details removed: multiple accounts, Grok and DeepSeek Harness over ACP, preset model profiles, relay. Field notes are in [`config/README.md`](config/README.md).

### Plugin settings

All under Settings → Plugins in Paseo:

- **Haoceanlab**: workbench address and passcode, model key and models, brief schedule, banner text, Feishu links, budget, social accounts. Change the brief's reader profile to your own here.
- **Remote Files**: link takeover (auto / always / off), dotfiles, SSH config path, SSH alias for "Open in VS Code / Cursor".
- **Session Titles**: category tables live in [`plugins/session-titles/server/rules.ts`](plugins/session-titles/server/rules.ts), matched by workspace path.
- **GPU Board**: all three kinds are off by default. Machine lists are at the top of [`server/onething.ts`](plugins/gpu-board/server/onething.ts) and [`server/ebcloud.ts`](plugins/gpu-board/server/ebcloud.ts); hosts, accounts, known_hosts and keys go on the settings page. Turn a kind on once it is filled in.
- **Ferry**: handoff budget, each provider's session store, slash alias and more; see [`plugins/ferry/README.md`](plugins/ferry/README.md).

## Repository layout

```text
paseo-plus-plus/
├── apps/
│   └── workbench/            Workbench web app (Next.js 15 + React 19 + Tailwind v4)
│       ├── data/             Example data (JSON, no database)
│       ├── public/           Avatar illustrations, backgrounds
│       └── src/
│           ├── app/          Pages and API routes (store / github / feishu / blog / calendar …)
│           ├── components/   Client components per module
│           └── lib/          Storage, Feishu and GitHub sync, budgeting, metrics
├── plugins/                  My plugins (each installs on its own)
│   ├── workbench/            Workbench plugin (client/ native UI, server/ web-app bridge, brief and study content)
│   ├── remote-files/
│   ├── workspace-zones/
│   ├── quick-ux/
│   ├── session-titles/
│   ├── whale-pet-bridge/
│   ├── gpu-board/
│   ├── liang-dsh-theme/
│   └── ferry/                Ferry (MIT, included unchanged)
├── community-plugins/        8 community plugins (git submodules, pinned)
├── extras/
│   ├── boot-animation/       Windows boot animation (GPL-3.0)
│   └── whale-pet/            Whale desk pet: mac/, win/, frames/ (frame extraction)
├── config/                   Paseo config example
├── scripts/                  install.sh / install.ps1
└── docs/images/              README images
```

Each plugin's `OVERVIEW.md` is the description Paseo shows on its plugin page.

## Privacy and security

- **Your data stays on your machine.** The web app only reads and writes local JSON; budget data, Feishu mirrors, drafts and the image cache are git-ignored.
- **Plugins are trusted, unsandboxed code** running as the daemon user. Read the source before installing, as Paseo asks for every plugin.
- The web app listens on `127.0.0.1` by default. Set `HAOCEANLAB_PASSCODE` before binding it anywhere else; exposing it to the public internet is not recommended.
- Remote Files never writes; it shows at most 2 MB of text, 12 MB images and 3000 entries per folder.
- This repo was derived from the version I use every day, with personal data, device and cluster addresses, ports, accounts and internal project names removed or replaced by examples.
- The GPU board and Remote Files are read-only: they never submit or cancel jobs or write remote files.

## Development

```bash
# Web app
cd apps/workbench && npm install && npm run dev        # http://127.0.0.1:3080
npm run typecheck

# Any plugin (dependencies are for type checking only)
cd plugins/remote-files && npm install && npm run typecheck

# Reload after changes
paseo plugin reload remote-files
paseo plugin logs remote-files
```

Start a new plugin with `paseo plugin init <dir>`. Most Paseo++ plugins were written by the agents inside Paseo, working from the official plugin docs, and that is still the recommended way to build one.

## Known limitations

- The UI is mostly in Chinese.
- Remote Files' chat-link takeover and Quick UX's double-click rename depend on the page structure of Paseo's web and desktop clients and may need updates after major Paseo releases; they do nothing on mobile.
- Session Titles looks for the Codex CLI in its default locations (bundled with ChatGPT.app on macOS, the global npm install on Windows); edit the paths at the top of [`index.server.ts`](plugins/session-titles/index.server.ts) otherwise.
- Feishu features need a signed-in `lark-cli` on the host; without Feishu those modules stay empty and everything else works.
- The web app writes local files, so it can't be deployed as-is to read-only platforms such as Vercel.
- The GPU board needs Paseo 0.18.1; its three kinds were written for the clusters I use, so other clusters need edits to the probe scripts in `server/`.
- The boot animation is Windows only; its videos (about 180 MB) are downloaded from the original repo on first install.
- Desk pet frames are generated from the character assets (needs ffmpeg with libvpx); no images are stored here.
- The install script takes community plugins from the marketplace, so you get their latest versions, which may be newer than the pinned submodules.
- Two plugin IDs differ from the ones on my own machines (`session-titles`, `gpu-board`); installing from the repo next to the old ones gives two copies.

## Acknowledgements

Paseo++ stands on these projects. Thank you:

| Project | Author | Role in Paseo++ |
|---|---|---|
| [Paseo](https://github.com/getpaseo/paseo) | getpaseo | The foundation |
| [Better Paseo](https://github.com/RoundRedDot/better-paseo) | RoundRedDot | Community plugin, tasks board and timeline |
| [Side Chat](https://github.com/Moyf/paseo-sidechat) | Moyf | Community plugin, side chats |
| [Paseo Accounts](https://github.com/jgreys/paseo-accounts) | jgreys | Community plugin, accounts and quota |
| [Annotations](https://github.com/neunzig-zehn/paseo-annotations) | neunzig-zehn | Community plugin, annotations |
| [PDF and Office viewer](https://github.com/nkwib/paseo-doc-viewer) | nkwib | Community plugin, document viewer |
| [Token usage](https://github.com/a31521424/paseo-kit) | a31521424 | Community plugin, token usage |
| [Skills](https://github.com/gpambrozio/paseo-plugins) | gpambrozio | Community plugin, skills |
| [paseo-math](https://github.com/hoeunsu3/paseo-math) | hoeunsu3 | Community plugin, math in chat |
| Ferry | Ferry contributors | Handoffs between models, MIT, included in `plugins/ferry` |
| [T3 Code](https://github.com/pingdotgg/t3code) | pingdotgg | The client I used before Paseo; the desk pet started there |
| [ai-boot-animations](https://github.com/wynneceles/ai-boot-animations) | wynneceles | Boot animations; `extras/boot-animation` is adapted from it |
| [DSH whale girl pet](https://github.com/yanzwzz/dsh-whale-girl-pet) | yanzwzz | The little whale and its animations |
| AIHOT | KKKKhazix | One of the AI brief's curated sources |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | simple-icons | Model icons on the cover |

Community plugins install straight from Paseo's plugin marketplace. `community-plugins/` only holds submodules that point to the original repos; their code is not in this repo and they keep their own licenses.

## License

| Part | License |
|---|---|
| This repo's own code: `apps/`, `plugins/` (except `ferry`), `extras/whale-pet`, `config/`, `scripts/` | [MIT](LICENSE) |
| `plugins/ferry` | MIT, © Ferry contributors, see [`plugins/ferry/LICENSE`](plugins/ferry/LICENSE) |
| `extras/boot-animation` | GPL-3.0, adapted from wynneceles/ai-boot-animations, see [`extras/boot-animation/LICENSE`](extras/boot-animation/LICENSE); the downloaded videos follow the author's terms in each `ASSETS-LICENSE.md` |
| `community-plugins/*` | Submodules; see each original repo |
| Desk pet character and animations | yanzwzz/dsh-whale-girl-pet, MIT; no images stored here |
