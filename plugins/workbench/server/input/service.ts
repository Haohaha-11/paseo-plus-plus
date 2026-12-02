import fs from "node:fs";
import path from "node:path";
import type { Brief, InputState } from "../../shared/input";
import { briefSchema, ieltsProfileSchema, lessonContentSchema, wordSchema } from "../../shared/input";
import { z } from "zod";
import {
  allSources,
  collect,
  processItems,
  readBriefs,
  readItems,
  readPrefs,
  readSourceState,
  writeBrief,
  type AiPrefs,
} from "./ai";
import type { Source } from "./feeds";
import { IELTS_RESOURCES, dueWords, generatePlan, readIelts, reviewWord, streak, type IeltsData } from "./ielts";
import { readBailianKey, usage } from "./llm";
import { enrichBriefImages } from "./images";
import { addProjectSections } from "./trending";
import { mergeIntoReading, pollCollection, ZhihuError, type CollectionState } from "./zhihu";
import { mergeInbox, mpBookIdFromBiz, pullWeread, searchMpBook, WereadError } from "./weread";
import { latestFavExport, mergeFavs } from "./xhsImport";
import type { ReadingEntry } from "./reading";
import { CURRICULUM, MUSIC_RESOURCES, ensureLesson, readMusic, type MusicData } from "./music";
import { addDays, cnDate, cnMinutes, daysBetween, parseHm, resolveFolder, Store } from "./store";

export interface InputConfig {
  autoUpdate: boolean;
  folder: string;
  fastModel: string;
  writerModel: string;
  briefTime: string;
  ieltsTime: string;
  /** Public 知乎 collections to follow; items get the given status. */
  zhihuCollections?: Array<{ url: string; status: "待读" | "已读" }>;
  /** Pull new articles of the 公众号 on the 微信读书 shelf (needs secrets/weread-cookie.txt). */
  wereadSync?: boolean;
}

export type Task = "collect" | "brief" | "ielts" | "music" | "projects" | "zhihu" | "weread" | "all";

/** Where each reading source stands; shown on the reading page. */
export interface SourcesState {
  zhihu: { lastRunAt: string; lastError: string; added: number; collections: Record<string, CollectionState> };
  weread: { lastRunAt: string; lastError: string; added: number; accounts: number; pausedUntil: string; seen: string[]; since?: string; searchPausedUntil?: string; searchError?: string; latestOnly?: boolean };
  xhs: { lastImportAt: string; lastResult: string };
}

const WEREAD_SLOTS = ["07:30", "12:30", "20:30"];

interface RunLog {
  lastCollectAt: string;
  lastBriefDate: string;
  lastError: string;
  log: Array<{ at: string; task: string; ok: boolean; message: string }>;
}

const AGENTS_MD = `# 我的输入模块

这个文件夹是工作台「输入」模块的数据目录，由 Paseo 插件 Haoceanlab 维护。在这里开的 Paseo 会话会自动获得 \`hao_input_*\` 工具。

## 三个板块

- **AI 热点**：每 3 小时从 20 多个信源拉取（AIHOT 精选、OpenAI、DeepMind、HF、arXiv 等），预筛 → 两次独立打分 → 中文卡片；每天 08:00（北京时间）出早报。
- **雅思**：每天 06:30 生成当日计划（任务、写作题、口语卡、10 个新词），单词按间隔重复复习。
- **乐理**：24 课的说唱 beat 乐理路线，对齐 ForBeats 制作流程；一次学一课，学完进入下一课。

## 每日会话可以做的事

1. \`hao_input_status\` 看今天的整体状态和问题（信源报错、没生成的内容）。
2. 优化早报：\`hao_input_get\`（section=brief / items）读入选条目，改写后用 \`hao_input_update_brief\` 写回。
3. 调整选题口味：\`hao_input_set_prefs\` 改读者画像、关注方向、各级门槛，增删信源。
4. 雅思：根据 我的反馈改今天的任务、补词、记进度（\`hao_input_update_ielts\`）。
5. 乐理：改写或重新生成当前课、换课、记笔记（\`hao_input_update_music\`）。
6. 需要立刻重跑某一步：\`hao_input_run\`。

## 规则

- data/ 下的 JSON 只通过工具修改，不要直接编辑文件（插件会同时写）。
- 早报和课程内容只写有依据的事实，不编造链接、数字和歌曲分析。
- 模型调用走 dsh 配置的百炼接口（~/.dsh/.credentials.yaml 的 DASHSCOPE_API_KEY）。
`;

export class InputService {
  private store: Store;
  private running: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private config: InputConfig) {
    this.store = new Store(resolveFolder(config.folder));
    this.writeAgentsMd();
  }

  get folder(): string {
    return this.store.folder;
  }

  setConfig(config: InputConfig) {
    const folderChanged = resolveFolder(config.folder) !== this.store.folder;
    this.config = config;
    if (folderChanged) {
      this.store = new Store(resolveFolder(config.folder));
      this.writeAgentsMd();
    }
  }

  private writeAgentsMd() {
    const file = path.join(this.store.folder, "AGENTS.md");
    try {
      if (!fs.existsSync(file)) fs.writeFileSync(file, AGENTS_MD, "utf-8");
    } catch {
      /* the folder is still usable without the guide */
    }
  }

  private runLog(): RunLog {
    return this.store.read<RunLog>("runs", () => ({ lastCollectAt: "", lastBriefDate: "", lastError: "", log: [] }));
  }

  private record(task: string, ok: boolean, message: string) {
    this.store.update("runs", () => this.runLog(), (r) => ({
      ...r,
      lastError: ok ? r.lastError : `${task}：${message}`,
      log: [{ at: new Date().toISOString(), task, ok, message }, ...r.log].slice(0, 80),
    }));
  }

  /* ---------------- running ---------------- */

  start() {
    this.stop();
    const tick = () => void this.tick().catch(() => undefined);
    setTimeout(tick, 60_000);
    this.timer = setInterval(tick, 10 * 60_000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** What is due now, in Beijing time. Missed runs (machine asleep) catch up on the next tick. */
  async tick() {
    // Reading sources need no model key, so they run before the key check.
    if (this.config.autoUpdate) await this.syncSources().catch(() => undefined);
    if (!this.config.autoUpdate || this.running || !readBailianKey()) return;
    const now = cnMinutes();
    const today = cnDate();
    const runs = this.runLog();
    const sinceCollect = runs.lastCollectAt ? Date.now() - Date.parse(runs.lastCollectAt) : Infinity;
    if (now >= parseHm(this.config.ieltsTime, 390) && !readIelts(this.store).plans.some((p) => p.date === today)) {
      await this.run("ielts");
    }
    if (now >= parseHm(this.config.briefTime, 480) && runs.lastBriefDate !== today) {
      await this.run("brief");
    } else if (now >= 6 * 60 && sinceCollect >= 3 * 3600e3) {
      await this.run("collect");
    }
    const music = readMusic(this.store);
    if (!music.content[music.currentId]) await this.run("music");
  }

  /** Runs one task now; returns at once if something is already running. */
  async run(task: Task): Promise<{ ok: boolean; message: string }> {
    if (this.running) return { ok: false, message: `正在运行：${this.running}，稍后再试` };
    if (task === "zhihu" || task === "weread") {
      const message = await this.syncSources(task);
      return { ok: !/出错|失败|失效|限制/.test(message), message };
    }
    if (!readBailianKey()) return { ok: false, message: "没有可用的 API Key：在工作台设置里填，或配置 dsh 的百炼密钥" };
    this.running = task;
    const before = { ...usage };
    const messages: string[] = [];
    const log = (m: string) => messages.push(m);
    try {
      if (task === "collect" || task === "brief" || task === "all") {
        await collect(this.store, log);
        await processItems(this.store, { fast: this.config.fastModel }, log);
        this.store.update("runs", () => this.runLog(), (r) => ({ ...r, lastCollectAt: new Date().toISOString() }));
      }
      if (task === "brief" || task === "all") {
        const written = await writeBrief(this.store, { writer: this.config.writerModel }, log);
        this.store.update("runs", () => this.runLog(), (r) => ({ ...r, lastBriefDate: cnDate() }));
        if (written) {
          await addProjectSections(this.store, this.config.writerModel, log, written.date).catch((err) => log(`好项目失败：${(err as Error).message}`));
          log(`配图 ${await enrichBriefImages(this.store, written.date)} 张`);
        }
      }
      if (task === "projects") {
        const date = readBriefs(this.store)[0]?.date;
        if (!date) throw new Error("还没有早报，先生成今天的早报");
        await addProjectSections(this.store, this.config.writerModel, log, date);
        log(`配图 ${await enrichBriefImages(this.store, date)} 张`);
      }
      if (task === "ielts" || task === "all") await generatePlan(this.store, this.config.writerModel, log, task === "ielts");
      if (task === "music" || task === "all") {
        await ensureLesson(this.store, this.config.writerModel, readMusic(this.store).currentId, log);
      }
      const tokens = usage.promptTokens + usage.completionTokens - before.promptTokens - before.completionTokens;
      const message = `${messages.join("；") || "完成"}（${usage.calls - before.calls} 次模型调用，${tokens} tokens）`;
      this.record(task, true, message);
      return { ok: true, message };
    } catch (err) {
      const message = `${messages.join("；")}${messages.length ? "；" : ""}出错：${(err as Error).message ?? err}`.slice(0, 400);
      this.record(task, false, message);
      return { ok: false, message };
    } finally {
      this.running = null;
    }
  }

  /** Starts a task without waiting; the screen polls state while it runs. */
  runInBackground(task: Task): { ok: boolean; message: string } {
    if (this.running) return { ok: false, message: `正在运行：${this.running}` };
    void this.run(task);
    return { ok: true, message: "已开始，完成后自动刷新" };
  }

  /* ---------------- state ---------------- */

  /* ---------------- reading sources: 知乎 collections, 微信读书 shelf, 小红书 export ---------------- */

  private sourcesBusy = false;

  sourcesState(): SourcesState {
    const fallback: SourcesState = {
      zhihu: { lastRunAt: "", lastError: "", added: 0, collections: {} },
      weread: { lastRunAt: "", lastError: "", added: 0, accounts: 0, pausedUntil: "", seen: [] },
      xhs: { lastImportAt: "", lastResult: "" },
    };
    const s = this.store.read<Partial<SourcesState>>("sources-sync", () => fallback);
    return { zhihu: { ...fallback.zhihu, ...s.zhihu }, weread: { ...fallback.weread, ...s.weread }, xhs: { ...fallback.xhs, ...s.xhs } };
  }

  private saveSources(patch: (s: SourcesState) => SourcesState) {
    this.store.write("sources-sync", patch(this.sourcesState()));
  }

  /** The 微信读书 web session (written by the dedicated Edge window's capture script). */
  wereadCookieFile(): string {
    return path.join(this.store.folder, "weread", "session.txt");
  }

  /** Which sources are due now; `force` runs one regardless. Returns a short summary. */
  async syncSources(force?: "zhihu" | "weread"): Promise<string> {
    if (this.sourcesBusy) return "来源同步正在进行";
    this.sourcesBusy = true;
    const notes: string[] = [];
    try {
      const st = this.sourcesState();
      const collections = (this.config.zhihuCollections ?? []).filter((c) => c.url.trim());
      const zhihuDue = force === "zhihu" || (!force && collections.length > 0 && Date.now() - Date.parse(st.zhihu.lastRunAt || "0") >= 3 * 3600e3);
      if (zhihuDue) notes.push(await this.syncZhihu(collections));
      const slot = this.lastWereadSlot();
      const wereadDue =
        force === "weread" ||
        (!force &&
          this.config.wereadSync !== false &&
          fs.existsSync(this.wereadCookieFile()) &&
          slot !== null &&
          (st.weread.lastRunAt || "") < slot &&
          Date.now() >= Date.parse(st.weread.pausedUntil || "0"));
      if (wereadDue) notes.push(await this.syncWeread());
      return notes.join("；") || "没有到时间的来源";
    } finally {
      this.sourcesBusy = false;
    }
  }

  /** ISO time of the latest 微信读书 slot that has passed today (Beijing), or null before the first one. */
  private lastWereadSlot(): string | null {
    const now = cnMinutes();
    const passed = WEREAD_SLOTS.filter((hm) => parseHm(hm, 0) <= now);
    if (!passed.length) return null;
    return new Date(`${cnDate()}T${passed[passed.length - 1]}:00+08:00`).toISOString();
  }

  private async syncZhihu(collections: Array<{ url: string; status: "待读" | "已读" }>): Promise<string> {
    if (!collections.length) return "知乎：设置里还没填收藏夹";
    const st = this.sourcesState();
    const states = { ...st.zhihu.collections };
    let added = 0;
    const errors: string[] = [];
    for (const c of collections) {
      const key = c.url.trim();
      try {
        const res = await pollCollection({ collection: key, status: c.status, tags: [] }, states[key], { firstRunDays: 14 });
        states[key] = res.state;
        if (res.entries.length) {
          this.store.update<ReadingEntry[]>("reading", () => [], (prev) => {
            const merged = mergeIntoReading(prev, res.entries);
            added += merged.added;
            return merged.next as ReadingEntry[];
          });
        }
      } catch (err) {
        const msg = err instanceof ZhihuError ? err.message : (err as Error).message;
        errors.push(msg);
        states[key] = { ...(states[key] ?? { title: "", lastCollectTime: 0, seen: [] }), lastRunAt: new Date().toISOString(), lastError: msg } as CollectionState;
      }
    }
    const message = errors.length ? `知乎：新增 ${added} 条，出错 ${errors[0]}` : `知乎：新增 ${added} 条`;
    this.saveSources((s) => ({ ...s, zhihu: { lastRunAt: new Date().toISOString(), lastError: errors[0] ?? "", added, collections: states } }));
    this.record("zhihu", !errors.length, message);
    return message;
  }

  /**
   * 公众号 Hao follows, looked up by name with the official 微信读书 API (weread/agent-key.txt),
   * a few per run; their ids let the pull work without adding them to the shelf.
   */
  private async resolveFollowed(notes: string[]): Promise<Array<{ bookId: string; title: string }>> {
    type Follow = { names: string[]; resolved: Record<string, { bookId: string; title: string; at: string }>; notFound: string[] };
    const follow = this.store.read<Follow>("weread-follow", () => ({ names: [], resolved: {}, notFound: [] }));
    const keyFile = path.join(this.store.folder, "weread", "agent-key.txt");
    const st = this.sourcesState();
    const todo = follow.names.filter((n) => !follow.resolved[n] && !follow.notFound.includes(n));
    if (todo.length && fs.existsSync(keyFile) && Date.now() >= Date.parse(st.weread.searchPausedUntil || "0")) {
      const key = fs.readFileSync(keyFile, "utf-8").trim();
      let found = 0;
      for (const name of todo.slice(0, 5)) {
        try {
          const hit = await searchMpBook(key, name);
          if (hit) {
            follow.resolved[name] = { ...hit, at: new Date().toISOString() };
            found += 1;
          } else follow.notFound.push(name);
        } catch (err) {
          const e = err as WereadError;
          const why = e.code === -2041 ? "公众号搜索被微信读书限制，明天再试" : `公众号搜索出错：${e.message}`;
          notes.push(why);
          this.saveSources((s) => ({ ...s, weread: { ...s.weread, searchError: why, searchPausedUntil: new Date(Date.now() + 24 * 3600e3).toISOString() } }));
          break;
        }
        await new Promise((r) => setTimeout(r, 4000 + Math.random() * 3000));
      }
      if (found) notes.push(`找到 ${found} 个关注的号`);
      if (!notes.some((n) => n.startsWith("公众号搜索"))) this.saveSources((s) => ({ ...s, weread: { ...s.weread, searchError: "" } }));
      this.store.write("weread-follow", follow);
    }
    return Object.values(follow.resolved).map((r) => ({ bookId: r.bookId, title: r.title }));
  }

  /**
   * A pasted 公众号 article tells us its account id. If Hao follows that account in WeChat
   * (setup-results.json, the list copied from the 通讯录) or it is on the follow list, subscribe to it.
   */
  subscribeFromArticle(biz: string, name: string): string {
    const bookId = mpBookIdFromBiz(biz);
    const nick = name.trim();
    if (!bookId || !nick) return "";
    type Follow = { names: string[]; resolved: Record<string, { bookId: string; title: string; at: string }>; notFound: string[] };
    const follow = this.store.read<Follow>("weread-follow", () => ({ names: [], resolved: {}, notFound: [] }));
    if (follow.resolved[nick]) return "";
    let wechat: string[] = [];
    try {
      const setup = JSON.parse(fs.readFileSync(path.join(this.store.folder, "setup-results.json"), "utf-8")) as { wechat?: { accounts?: string[] } };
      wechat = setup.wechat?.accounts ?? [];
    } catch {
      // no copy of the WeChat follow list
    }
    const follows = follow.names.includes(nick) || wechat.some((w) => w === nick || (w.endsWith("…") && nick.startsWith(w.slice(0, -1))));
    if (!follows) return "";
    follow.resolved[nick] = { bookId, title: nick, at: new Date().toISOString() };
    if (!follow.names.includes(nick)) follow.names.push(nick);
    follow.notFound = follow.notFound.filter((n) => n !== nick);
    this.store.write("weread-follow", follow);
    return `已订阅「${nick}」，以后它的新文章会自动进来`;
  }

  /** How many 公众号 are on the follow list (data/weread-follow.json) and how many have been found. */
  followStatus(): { follow: number; resolved: number } {
    const f = this.store.read<{ names?: string[]; resolved?: Record<string, unknown> }>("weread-follow", () => ({}));
    return { follow: f.names?.length ?? 0, resolved: Object.keys(f.resolved ?? {}).length };
  }

  private async syncWeread(): Promise<string> {
    const file = this.wereadCookieFile();
    if (!fs.existsSync(file)) return "公众号：还没有微信读书 Cookie";
    const st = this.sourcesState();
    const notes: string[] = [];
    try {
      const extra = await this.resolveFollowed(notes);
      const { items, accounts, latestOnly } = await pullWeread(file, () => undefined, 40, extra);
      let added = 0;
      let nextState = { seen: st.weread.seen, since: st.weread.since };
      this.store.update<ReadingEntry[]>("reading", () => [], (prev) => {
        const merged = mergeInbox(prev as never, items, { seen: st.weread.seen, since: st.weread.since }, { maxNew: 40 });
        added = merged.added.length;
        nextState = merged.state;
        return merged.entries as unknown as ReadingEntry[];
      });
      if (latestOnly) notes.push("文章列表受限，每个号只取最新一篇");
      const message = (accounts ? `公众号：${accounts} 个号，新增 ${added} 篇` : "公众号：还没有可拉的号（书架为空，关注清单还没搜到）") + (notes.length ? `（${notes.join("；")}）` : "");
      this.saveSources((s) => ({ ...s, weread: { ...s.weread, ...nextState, lastRunAt: new Date().toISOString(), lastError: "", added, accounts, latestOnly, pausedUntil: "" } }));
      this.record("weread", true, message);
      return message;
    } catch (err) {
      const e = err as WereadError;
      const risk = e instanceof WereadError && [-2041, -2014].includes(e.code);
      const login = e instanceof WereadError && [-2010, -2012].includes(e.code);
      const base = login ? "公众号：微信读书登录失效，请在微信读书窗口重新扫码" : risk ? "公众号：微信读书限制了拉取，今天先停" : `公众号：出错 ${e.message}`.slice(0, 200);
      const message = base + (notes.length ? `（${notes.join("；")}）` : "");
      this.saveSources((s) => ({
        ...s,
        weread: { ...s.weread, lastRunAt: new Date().toISOString(), lastError: message, pausedUntil: risk ? new Date(Date.now() + 24 * 3600e3).toISOString() : s.weread.pausedUntil },
      }));
      this.record("weread", false, message);
      return message;
    }
  }

  /** Merges the newest 小红书 favourites export from Downloads, then files it under imports/. */
  importXhs(): { ok: boolean; message: string } {
    const found = latestFavExport();
    if (!found) return { ok: false, message: "「下载」文件夹里没有找到 haoceanlab-xhs-favs-*.json，先在小红书收藏页用脚本导出" };
    let result = { added: 0, updated: 0 };
    try {
      this.store.update<ReadingEntry[]>("reading", () => [], (prev) => {
        const merged = mergeFavs(prev, found.payload as never, new Date().toISOString(), cnDate());
        result = merged;
        return merged.entries.slice(0, 5000);
      });
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
    try {
      const dir = path.join(this.store.folder, "imports");
      fs.mkdirSync(dir, { recursive: true });
      fs.renameSync(found.file, path.join(dir, path.basename(found.file)));
    } catch {
      /* leave the file where it is */
    }
    const message = `小红书收藏：新增 ${result.added} 条，更新 ${result.updated} 条（${path.basename(found.file)}）`;
    this.saveSources((s) => ({ ...s, xhs: { lastImportAt: new Date().toISOString(), lastResult: message } }));
    this.record("xhs", true, message);
    return { ok: true, message };
  }

  private enriching = new Set<string>();

  /** Older briefs were written before pictures existed; look theirs up once, in the background. */
  private backfillImages(brief: Brief | null) {
    if (!brief || brief.imagesAt || this.enriching.has(brief.date)) return;
    this.enriching.add(brief.date);
    void enrichBriefImages(this.store, brief.date)
      .catch(() => 0)
      .finally(() => this.enriching.delete(brief.date));
  }

  state(briefDate?: string): InputState {
    const runs = this.runLog();
    const prefs = readPrefs(this.store);
    const briefs = readBriefs(this.store);
    const brief = (briefDate ? briefs.find((b) => b.date === briefDate) : briefs[0]) ?? null;
    this.backfillImages(brief);
    const since = new Date(Date.now() - 48 * 3600e3).toISOString();
    const items = readItems(this.store)
      .filter((i) => i.fetchedAt >= since && i.score !== null && i.score >= 50)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 60);
    const states = readSourceState(this.store);
    const ielts = readIelts(this.store);
    const today = cnDate();
    const music = readMusic(this.store);
    const doneIds = new Set(music.done.map((d) => d.id).filter((id) => CURRICULUM.some((l) => l.id === id)));
    return {
      folder: this.store.folder,
      keyFound: Boolean(readBailianKey()),
      autoUpdate: this.config.autoUpdate,
      running: this.running,
      lastError: runs.lastError,
      log: runs.log.slice(0, 12),
      ai: {
        brief,
        briefDates: briefs.map((b) => b.date),
        lastCollectAt: runs.lastCollectAt,
        items,
        sources: allSources(prefs).map((s) => ({
          id: s.id,
          name: s.name,
          tier: s.tier,
          enabled: states[s.id]?.enabled ?? s.enabled !== false,
          lastOkAt: states[s.id]?.lastOkAt ?? "",
          lastError: states[s.id]?.lastError ?? "",
          lastNew: states[s.id]?.lastNew ?? 0,
        })),
      },
      ielts: {
        profile: ielts.profile,
        plan: ielts.plans.find((p) => p.date === today) ?? null,
        due: dueWords(ielts, today).slice(0, 40),
        stats: {
          daysToExam: ielts.profile.examDate ? daysBetween(today, ielts.profile.examDate) : null,
          streak: streak(ielts, today),
          wordsLearning: ielts.vocab.filter((w) => w.stage < 6).length,
          wordsMastered: ielts.vocab.filter((w) => w.stage >= 6).length,
        },
        resources: IELTS_RESOURCES,
      },
      music: {
        curriculum: CURRICULUM.map((l) => ({ ...l, done: doneIds.has(l.id) })),
        currentId: music.currentId,
        content: music.content[music.currentId] ?? null,
        stepsDone: music.stepsDone[music.currentId] ?? [],
        completed: doneIds.size,
        resources: MUSIC_RESOURCES,
      },
    };
  }

  /* ---------------- actions ---------------- */

  ieltsTask(taskId: string, done: boolean) {
    const today = cnDate();
    this.store.update<IeltsData>("ielts", () => readIelts(this.store), (d) => ({
      ...readIelts(this.store),
      ...d,
      plans: (d.plans ?? []).map((p) => (p.date === today ? { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, done } : t)) } : p)),
    }));
    return { ok: true, message: done ? "已完成" : "已取消" };
  }

  ieltsWord(word: string, result: "know" | "forgot") {
    const next = reviewWord(readIelts(this.store), word, result);
    this.store.write("ielts", next);
    return { ok: true, message: result === "know" ? "记住了，下次间隔拉长" : "明天再复习" };
  }

  ieltsProfile(patch: Partial<IeltsData["profile"]>) {
    const data = readIelts(this.store);
    this.store.write("ielts", { ...data, profile: ieltsProfileSchema.parse({ ...data.profile, ...patch }) });
    return { ok: true, message: "已保存" };
  }

  music(action: { action: "complete"; lessonId: string; note: string } | { action: "goto"; lessonId: string } | { action: "step"; lessonId: string; index: number; done: boolean }) {
    const data = readMusic(this.store);
    let next: MusicData = data;
    if (action.action === "step") {
      const set = new Set(data.stepsDone[action.lessonId] ?? []);
      if (action.done) set.add(action.index);
      else set.delete(action.index);
      next = { ...data, stepsDone: { ...data.stepsDone, [action.lessonId]: [...set].sort((a, b) => a - b) } };
    } else if (action.action === "goto") {
      if (!CURRICULUM.some((l) => l.id === action.lessonId)) return { ok: false, message: "没有这一课" };
      next = { ...data, currentId: action.lessonId };
    } else {
      const index = CURRICULUM.findIndex((l) => l.id === action.lessonId);
      const following = CURRICULUM.slice(index + 1).find((l) => !data.done.some((d) => d.id === l.id));
      next = {
        ...data,
        done: [...data.done.filter((d) => d.id !== action.lessonId), { id: action.lessonId, date: cnDate(), note: action.note }],
        currentId: following?.id ?? data.currentId,
      };
    }
    this.store.write("music", next);
    if (next.currentId !== data.currentId && !next.content[next.currentId]) void this.run("music");
    return { ok: true, message: action.action === "complete" ? "这一课完成了，下一课正在准备" : "已更新" };
  }

  aiFeedback(itemId: string, value: "up" | "down" | null) {
    this.store.update("ai-items", () => readItems(this.store), (items) => items.map((i) => (i.id === itemId ? { ...i, feedback: value } : i)));
    return { ok: true, message: value ? "已记录，会用来调整选题口味" : "已撤销" };
  }

  /* ---------------- tools for the daily AI session ---------------- */

  statusForAgent() {
    const s = this.state();
    return {
      folder: s.folder,
      running: s.running,
      lastError: s.lastError,
      recentRuns: s.log.slice(0, 6),
      ai: {
        briefDate: s.ai.brief?.date ?? null,
        headline: s.ai.brief?.headline ?? null,
        sections: s.ai.brief?.sections.map((x) => `${x.title}（${x.items.length}）`) ?? [],
        selected48h: s.ai.items.filter((i) => i.selected).length,
        liked: s.ai.items.filter((i) => i.feedback === "up").map((i) => i.titleZh || i.title),
        disliked: s.ai.items.filter((i) => i.feedback === "down").map((i) => i.titleZh || i.title),
        failingSources: s.ai.sources.filter((x) => x.lastError).map((x) => `${x.name}：${x.lastError}`),
      },
      ielts: {
        profile: s.ielts.profile,
        today: s.ielts.plan
          ? { focus: s.ielts.plan.focus, tasks: s.ielts.plan.tasks.map((t) => `${t.done ? "✓" : "○"} ${t.title}`) }
          : null,
        dueWords: s.ielts.due.length,
        stats: s.ielts.stats,
      },
      music: {
        current: CURRICULUM.find((l) => l.id === s.music.currentId),
        completed: `${s.music.completed}/${CURRICULUM.length}`,
        contentReady: Boolean(s.music.content),
      },
    };
  }

  getSection(section: string, date?: string): unknown {
    switch (section) {
      case "brief":
        return (date ? readBriefs(this.store).find((b) => b.date === date) : readBriefs(this.store)[0]) ?? null;
      case "items":
        return readItems(this.store)
          .filter((i) => i.score !== null && (!date || i.fetchedAt.startsWith(date) || cnDate(new Date(i.fetchedAt)) === date))
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
          .slice(0, 80)
          .map(({ excerpt, ...rest }) => ({ ...rest, excerpt: excerpt.slice(0, 300) }));
      case "prefs":
        return readPrefs(this.store);
      case "sources":
        return this.state().ai.sources;
      case "ielts": {
        const d = readIelts(this.store);
        return { profile: d.profile, today: d.plans.find((p) => p.date === cnDate()) ?? null, recentPlans: d.plans.slice(1, 4), vocabCount: d.vocab.length, due: dueWords(d), journal: d.journal.slice(0, 10) };
      }
      case "music": {
        const m = readMusic(this.store);
        return { curriculum: CURRICULUM, currentId: m.currentId, done: m.done, current: m.content[m.currentId] ?? null };
      }
      default:
        throw new Error(`未知 section：${section}`);
    }
  }

  updateBrief(date: string | undefined, patch: Partial<Brief>) {
    const target = date ?? cnDate();
    const briefs = readBriefs(this.store);
    const existing = briefs.find((b) => b.date === target);
    const merged = briefSchema.parse({
      date: target,
      generatedAt: existing?.generatedAt ?? new Date().toISOString(),
      model: existing?.model ?? "AI 会话",
      headline: "",
      overview: "",
      sections: [],
      ...existing,
      ...patch,
      editedBy: "AI 会话",
      // Rewritten items arrive without pictures; look them up again.
      imagesAt: patch.sections || patch.mustRead ? "" : existing?.imagesAt ?? "",
    });
    this.store.write("ai-briefs", [merged, ...briefs.filter((b) => b.date !== target)].slice(0, 60));
    this.store.update("runs", () => this.runLog(), (r) => ({ ...r, lastBriefDate: r.lastBriefDate === target ? r.lastBriefDate : target === cnDate() ? target : r.lastBriefDate }));
    return merged;
  }

  setPrefs(patch: {
    reader?: string;
    interests?: string[];
    thresholds?: Partial<AiPrefs["thresholds"]>;
    addSources?: Source[];
    enableSourceIds?: string[];
    disableSourceIds?: string[];
  }) {
    const prefs = readPrefs(this.store);
    const next: AiPrefs = {
      ...prefs,
      reader: patch.reader ?? prefs.reader,
      interests: patch.interests ?? prefs.interests,
      thresholds: { ...prefs.thresholds, ...(patch.thresholds ?? {}) },
      extraSources: [...prefs.extraSources.filter((s) => !(patch.addSources ?? []).some((a) => a.id === s.id)), ...(patch.addSources ?? [])],
    };
    this.store.write("ai-prefs", next);
    if (patch.enableSourceIds?.length || patch.disableSourceIds?.length) {
      const states = readSourceState(this.store);
      for (const s of allSources(next)) {
        const enable = patch.enableSourceIds?.includes(s.id);
        const disable = patch.disableSourceIds?.includes(s.id);
        if (!enable && !disable) continue;
        const prev = states[s.id] ?? { id: s.id, enabled: true, lastOkAt: "", lastError: "", lastNew: 0, cursor: "" };
        states[s.id] = { ...prev, enabled: Boolean(enable) };
      }
      this.store.write("ai-sources", states);
    }
    return next;
  }

  updateIelts(patch: {
    profile?: Partial<IeltsData["profile"]>;
    plan?: { summary?: string; tasks?: IeltsData["plans"][number]["tasks"]; writing?: IeltsData["plans"][number]["writing"]; speaking?: IeltsData["plans"][number]["speaking"] };
    addWords?: Array<z.infer<typeof wordSchema>>;
    journal?: string;
  }) {
    const data = readIelts(this.store);
    const today = cnDate();
    const known = new Set(data.vocab.map((w) => w.word.toLowerCase()));
    const next: IeltsData = {
      ...data,
      profile: patch.profile ? ieltsProfileSchema.parse({ ...data.profile, ...patch.profile }) : data.profile,
      plans: data.plans.map((p) => (p.date === today && patch.plan ? { ...p, ...patch.plan } : p)),
      vocab: [
        ...data.vocab,
        ...(patch.addWords ?? [])
          .filter((w) => !known.has(w.word.toLowerCase()))
          .map((w) => ({ ...w, addedOn: today, due: addDays(today, 1), stage: 0, lapses: 0 })),
      ],
      journal: patch.journal ? [{ date: today, note: patch.journal }, ...data.journal].slice(0, 120) : data.journal,
    };
    this.store.write("ielts", next);
    return { ok: true, today: next.plans.find((p) => p.date === today) ?? null };
  }

  async updateMusic(patch: { currentId?: string; lessonId?: string; content?: unknown; regenerate?: boolean; note?: string }) {
    const data = readMusic(this.store);
    const lessonId = patch.lessonId ?? patch.currentId ?? data.currentId;
    let next: MusicData = { ...data };
    if (patch.currentId) {
      if (!CURRICULUM.some((l) => l.id === patch.currentId)) throw new Error("没有这一课");
      next.currentId = patch.currentId;
    }
    if (patch.content) {
      next.content = { ...next.content, [lessonId]: lessonContentSchema.parse({ generatedAt: new Date().toISOString(), model: "AI 会话", ...(patch.content as object) }) };
    }
    if (patch.note) next.done = [...next.done, { id: `${lessonId}-note`, date: cnDate(), note: patch.note }];
    this.store.write("music", next);
    if (patch.regenerate) await ensureLesson(this.store, this.config.writerModel, lessonId, () => undefined, true);
    return { ok: true, currentId: readMusic(this.store).currentId };
  }
}
