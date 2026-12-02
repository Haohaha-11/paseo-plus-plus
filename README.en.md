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
  <img alt="Plugins" src="https://img.shields.io/badge/plugins-6-0EA5E9">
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

> The demo video, its voice-over and its background music were all made by the agents in this workbench.

## At a glance

| | Paseo + community plugins | Added by Paseo++ (this repo) |
|---|---|---|
| **Models** | Claude Code, Codex, Gemini (Antigravity), Grok, DeepSeek… each in its own harness | Automatic `[category] subject: action` session titles |
| **Devices** | Windows, Mac and phone share the same live sessions | Remote Files: browse and open any file on the host or on SSH machines from any client |
| **Agents** | Lead agents spawn sub-agents; hand work between models | Desk-pet bridge: a little whale tells you which agent is working and which is waiting for you |
| **Organizing** | Pins, task board, side chats, skills, PDF reader, quota display | Workspace zones with drag and drop, double-click rename, copy workspace ID |
| **Your day** | — | Personal workbench: schedule, AI brief, reading list, IELTS, music theory, knowledge base, blog and socials, digital me, budgeting |

## Part 1: what Paseo already does

These come from Paseo and community plugins and are **not** part of this repo. They are here to show what Paseo++ is built on.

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
| **Whale Pet Bridge** | [`plugins/whale-pet-bridge`](plugins/whale-pet-bridge) | Writes agents' working / waiting / done / failed state to `~/.paseo/whale-pet/state.json` for any desk pet to read | A desk pet that reads the file |

<p align="center"><img src="docs/images/whale.jpg" alt="Desk pet" width="80%"><br><sub>The bridge plus a little whale: it tells me which agent is working and which one is waiting for me. Character from <a href="https://github.com/yanzwzz">yanzwzz</a>'s DSH whale girl pet.</sub></p>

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
    end
    APP["apps/workbench<br/>Next.js · data/*.json"]
    A["Claude Code / Codex / Gemini / Grok / DeepSeek …"]
  end

  Clients <-- "direct or relay" --> D
  D --- Plugins
  D --- A
  WB -- "HTTP + passcode" --> APP
  WB -- "brief / IELTS / music" --> LLM["DashScope-compatible API"]
  APP -- "lark-cli" --> F["Feishu calendar / diary / wiki"]
  APP -- "gh / GitHub API" --> G["GitHub"]
  RF -- "ssh (read-only)" --> S["SSH hosts / clusters"]
  ST -- "codex exec" --> CX["Codex CLI"]
  WP -- "state.json" --> PET["Desk pet"]
```

- Plugin servers run inside the Paseo daemon; Paseo bundles each plugin's client UI and ships it to every connected client, phones included.
- The workbench passcode is stored only in the daemon's plugin settings and is sent only to the address you enter.
- Remote Files is read-only: it reads local files with the daemon user's permissions and reaches SSH hosts with that user's own password-less ssh.

## Quick start

**Requirements**

- [Paseo](https://github.com/getpaseo/paseo) 0.17.6 or later (used daily on 0.18, on Windows and macOS)
- Node.js 20+ (only for the workbench web app)
- As needed: Feishu CLI `lark-cli`, [`gh`](https://cli.github.com/), a DashScope key (AI brief), Codex CLI (session titles)

**1. Clone**

```bash
git clone https://github.com/Haohaha-11/paseo-plus-plus.git
cd paseo-plus-plus
```

**2. Install plugins.** They are independent; pick the ones you want. Paseo bundles them itself, so no `npm install` is needed.

```bash
paseo plugin install ./plugins/remote-files
paseo plugin install ./plugins/workspace-zones
paseo plugin install ./plugins/quick-ux
paseo plugin install ./plugins/session-titles
paseo plugin install ./plugins/whale-pet-bridge
paseo plugin install ./plugins/workbench
paseo plugin ls
```

Add `--host <host:port or pairing URL>` to install on another machine's daemon.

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

### Plugin settings

All under Settings → Plugins in Paseo:

- **Haoceanlab**: workbench address and passcode, model key and models, brief schedule, banner text, Feishu links, budget, social accounts. Change the brief's reader profile to your own here.
- **Remote Files**: link takeover (auto / always / off), dotfiles, SSH config path, SSH alias for "Open in VS Code / Cursor".
- **Session Titles**: category tables live in [`plugins/session-titles/server/rules.ts`](plugins/session-titles/server/rules.ts), matched by workspace path.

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
├── plugins/
│   ├── workbench/            Workbench plugin (client/ native UI, server/ web-app bridge, brief and study content)
│   ├── remote-files/
│   ├── workspace-zones/
│   ├── quick-ux/
│   ├── session-titles/
│   └── whale-pet-bridge/
└── docs/images/              README images
```

Each plugin's `OVERVIEW.md` is the description Paseo shows on its plugin page.

## Privacy and security

- **Your data stays on your machine.** The web app only reads and writes local JSON; budget data, Feishu mirrors, drafts and the image cache are git-ignored.
- **Plugins are trusted, unsandboxed code** running as the daemon user. Read the source before installing, as Paseo asks for every plugin.
- The web app listens on `127.0.0.1` by default. Set `HAOCEANLAB_PASSCODE` before binding it anywhere else; exposing it to the public internet is not recommended.
- Remote Files never writes; it shows at most 2 MB of text, 12 MB images and 3000 entries per folder.
- This repo was derived from the version I use every day, with personal data, device addresses, accounts and internal project names removed or replaced by examples.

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
- The desk pet itself is not included (its character art has its own license); the bridge only writes the state file.

## Acknowledgements

Paseo++ stands on these projects. Thank you:

| Project | Author | Role in Paseo++ |
|---|---|---|
| [Paseo](https://github.com/getpaseo/paseo) | getpaseo | The foundation |
| Better Paseo | roundreddot | Community plugin |
| Side Chat | moyf | Community plugin |
| Paseo Accounts | jgreys | Community plugin, accounts and quota |
| Annotations | neunzig-zehn | Community plugin |
| PDF & Office viewer | nkwib | Community plugin |
| Token usage | a31521424 | Community plugin |
| Skills | gpambrozio | Community plugin |
| [paseo-math](https://github.com/hoeunsu3/paseo-math) | hoeunsu3 | Community plugin, math in chat |
| Ferry | Ferry contributors | Handoffs between models |
| [T3 Code](https://github.com/pingdotgg/t3code) | pingdotgg | The client I used before Paseo; the desk pet started there |
| ai-boot-animations | wynneceles | Boot animations in the demo video |
| DSH whale girl pet | yanzwzz | The little whale |
| AIHOT | KKKKhazix | One of the AI brief's curated sources |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | simple-icons | Model icons on the cover |

Community plugins install straight from Paseo's plugin marketplace. Their code is not in this repo and they keep their own licenses.

## License

The code in this repository is released under the [MIT](LICENSE) license. Third-party projects listed above are not included and keep their own licenses.
