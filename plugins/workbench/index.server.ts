import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  aiFeedbackRpc,
  ieltsProfileRpc,
  ieltsTaskRpc,
  ieltsWordRpc,
  inputRunRpc,
  inputSettings,
  inputStateRpc,
  imageProxyRpc,
  llmInfoRpc,
  llmTestRpc,
  musicActionRpc,
  readingActionRpc,
  readingImportXhsRpc,
  readingListRpc,
} from "./shared/input";
import { addReading, readReading, removeReading, updateReading } from "./server/input/reading";
import { cnDate, resolveFolder, Store } from "./server/input/store";
import { DEFAULT_BASE_URL, readDshKey, setLlmOverrides, testLlm } from "./server/input/llm";
import { imageDataUri } from "./server/input/images";
import { InputService, type InputConfig } from "./server/input/service";
import { SESSION_PROMPT, inputTools } from "./server/input/tools";
import { call, type Connection } from "./server/haoceanlab";
import {
  blogActionRpc,
  blogListRpc,
  calendarRpc,
  captureRpc,
  connectionSettings,
  distillActionRpc,
  kbDocRpc,
  kbTreeRpc,
  socialAccountRpc,
  workActionRpc,
  overviewRpc,
  overviewSchema,
  projectsRpc,
  overlayQuietRpc,
  quickMoneyRpc,
  readWorkbenchSettingsRpc,
  saveWorkbenchSettingsRpc,
  syncDiaryRpc,
  workbenchSettingsSchema,
} from "./shared/contracts";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(connectionSettings);

  async function connection(): Promise<Connection> {
    const state = await settings.read();
    if (state.status !== "ready") throw new Error(`插件设置无效：${state.error}`);
    return state.values;
  }

  const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

  server.handle(overviewRpc, async () => {
    let baseUrl = "";
    try {
      const conn = await connection();
      baseUrl = conn.baseUrl.trim().replace(/\/+$/, "");
      const raw = await call<unknown>(conn, "/api/overview");
      const parsed = overviewSchema.safeParse(raw);
      if (!parsed.success) {
        return { ok: false as const, baseUrl, message: "工作台版本和插件对不上，先在 Mac 上更新 Haoceanlab" };
      }
      return { ok: true as const, baseUrl, data: parsed.data };
    } catch (err) {
      return { ok: false as const, baseUrl, message: message(err) };
    }
  });

  server.handle(quickMoneyRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message: string }>(await connection(), "/api/finance/quick", {
        method: "POST",
        body: input,
      });
      return { ok: Boolean(res.ok), message: res.message ?? "" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(captureRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message: string }>(await connection(), "/api/capture", {
        method: "POST",
        body: input,
      });
      return { ok: Boolean(res.ok), message: res.message ?? "" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(syncDiaryRpc, async () => {
    try {
      const res = await call<{ error?: string; days?: unknown[] }>(await connection(), "/api/feishu/diary", {
        method: "POST",
        timeoutMs: 70_000,
      });
      return res.error
        ? { ok: false, message: res.error }
        : { ok: true, message: `已从飞书同步 ${res.days?.length ?? 0} 天` };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(readWorkbenchSettingsRpc, async () => {
    try {
      const raw = await call<unknown>(await connection(), "/api/settings");
      const parsed = workbenchSettingsSchema.safeParse(raw);
      return parsed.success
        ? { ok: true as const, settings: parsed.data }
        : { ok: false as const, message: "工作台版本和插件对不上，先在 Mac 上更新 Haoceanlab" };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  server.handle(saveWorkbenchSettingsRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message?: string }>(await connection(), "/api/settings", {
        method: "PATCH",
        body: input,
      });
      return { ok: Boolean(res.ok), message: res.ok ? "已保存到工作台" : res.message ?? "保存失败" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(calendarRpc, async ({ from, to, refresh }) => {
    try {
      const qs = new URLSearchParams({ from, to, ...(refresh ? { refresh: "1" } : {}) });
      const res = await call<{ today: string; days: unknown[]; events: unknown[]; eventsError: string; diaryUrl?: string; error?: string }>(
        await connection(),
        `/api/calendar?${qs}`,
        { timeoutMs: 60_000 }
      );
      if (!Array.isArray(res.days)) return { ok: false as const, message: res.error ?? "工作台还没有日历接口，先在 Mac 上更新 Haoceanlab" };
      return { ok: true as const, today: res.today, days: res.days as never, events: res.events as never, eventsError: res.eventsError ?? "", diaryUrl: res.diaryUrl ?? "", works: ((res as { works?: unknown[] }).works ?? []) as never };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  server.handle(distillActionRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message: string }>(await connection(), "/api/distill", { method: "POST", body: input });
      return { ok: Boolean(res.ok), message: res.message ?? "" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(workActionRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message: string }>(await connection(), "/api/social/works", { method: "POST", body: input });
      return { ok: Boolean(res.ok), message: res.message ?? "" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(socialAccountRpc, async (input) => {
    try {
      const res = await call<{ ok: boolean; message: string }>(await connection(), "/api/social", { method: "PATCH", body: input });
      return { ok: Boolean(res.ok), message: res.message ?? "" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });

  server.handle(projectsRpc, async ({ refresh }) => {
    try {
      const res = await call<{ url?: string; title?: string; syncedAt?: string; error?: string; sections?: unknown[] }>(
        await connection(),
        `/api/projects/feishu${refresh ? "?refresh=1" : ""}`,
        { timeoutMs: 90_000 }
      );
      if (!Array.isArray(res.sections)) return { ok: false as const, message: res.error ?? "工作台还没有项目同步接口，先在 Mac 上更新 Haoceanlab" };
      return { ok: true as const, url: res.url ?? "", title: res.title ?? "", syncedAt: res.syncedAt ?? "", error: res.error ?? "", sections: res.sections as never };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  server.handle(kbTreeRpc, async ({ refresh }) => {
    try {
      const res = await call<{ ok: boolean; message?: string; title?: string; url?: string; nodes?: unknown[] }>(
        await connection(),
        `/api/knowledge${refresh ? "?refresh=1" : ""}`,
        { timeoutMs: 90_000 }
      );
      return res.ok && Array.isArray(res.nodes)
        ? { ok: true as const, title: res.title ?? "", url: res.url ?? "", nodes: res.nodes as never }
        : { ok: false as const, message: res.message ?? "读不到知识库" };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  server.handle(kbDocRpc, async ({ token, refresh }) => {
    try {
      const conn = await connection();
      const qs = new URLSearchParams({ token, ...(refresh ? { refresh: "1" } : {}) });
      const res = await call<{ ok: boolean; message?: string; title?: string; html?: string; url?: string }>(conn, `/api/knowledge/doc?${qs}`, { timeoutMs: 90_000 });
      if (!res.ok) return { ok: false as const, message: res.message ?? "读不到这一页" };
      // Pictures are served by the workbench; make their links absolute for the client.
      const base = conn.baseUrl.trim().replace(/\/+$/, "");
      const html = (res.html ?? "").replaceAll('src="/api/knowledge/media/', `src="${base}/api/knowledge/media/`);
      return { ok: true as const, title: res.title ?? "", html, url: res.url ?? "" };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  server.handle(blogListRpc, async () => {
    try {
      const res = await call<{ siteUrl?: string; posts?: unknown[]; drafts?: unknown[]; deploy?: unknown; error?: string }>(await connection(), "/api/blog", { timeoutMs: 30_000 });
      if (!Array.isArray(res.posts)) return { ok: false as const, message: res.error ?? "工作台还没有博客接口，先在 Mac 上更新 Haoceanlab" };
      return { ok: true as const, siteUrl: res.siteUrl ?? "", posts: res.posts as never, drafts: (res.drafts ?? []) as never, deploy: (res.deploy ?? null) as never };
    } catch (err) {
      return { ok: false as const, message: message(err) };
    }
  });

  // Every save is also kept on this computer first, so writing is never lost to a sleeping Mac.
  const blogBackup = (entry: Record<string, unknown>) => {
    try {
      const file = path.join(input.folder, "blog-backup.json");
      const list = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as Array<Record<string, unknown>>) : [];
      const key = entry.id || entry.sourceFile || "new";
      const next = [{ ...entry, key, savedAt: new Date().toISOString() }, ...list.filter((x) => x.key !== key)].slice(0, 30);
      fs.writeFileSync(file, JSON.stringify(next, null, 2), "utf-8");
    } catch {
      /* the backup is best effort */
    }
  };

  server.handle(blogActionRpc, async (req) => {
    if (req.action === "save") blogBackup(req);
    try {
      const res = await call<{ ok: boolean; message?: string; item?: unknown; html?: string; url?: string }>(await connection(), "/api/blog", {
        method: "POST",
        body: req,
        timeoutMs: req.action === "publish" ? 120_000 : 20_000,
      });
      return { ok: Boolean(res.ok), message: res.message ?? "", item: res.item as never, html: res.html, url: res.url };
    } catch (err) {
      if (req.action === "save") return { ok: false, localOnly: true, message: `Mac 连不上，已先存在这台电脑（${message(err)}）` };
      return { ok: false, message: message(err) };
    }
  });

  // PaseoBootAnimation fades its looping overlay out while this file keeps being touched.
  server.handle(overlayQuietRpc, async () => {
    const dir = path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "PaseoBootAnimation");
    if (!fs.existsSync(dir)) return { ok: false };
    const file = path.join(dir, "suppress");
    const now = new Date();
    try {
      fs.utimesSync(file, now, now);
    } catch {
      fs.writeFileSync(file, "Haoceanlab workbench is open\n");
    }
    return { ok: true };
  });

  /* ---------------- input module ---------------- */

  const inputConfigStore = server.registerSettings(inputSettings);
  const defaults: InputConfig = inputSettings.schema.parse({});
  const input = new InputService(defaults);
  input.start();
  const applyInputConfig = (state: Awaited<ReturnType<typeof inputConfigStore.read>>) => {
    if (state.status !== "ready") return;
    setLlmOverrides({ apiKey: state.values.apiKey, baseUrl: state.values.apiBaseUrl });
    input.setConfig(state.values);
  };
  void inputConfigStore.read().then(applyInputConfig);
  const unsubscribe = inputConfigStore.subscribe(applyInputConfig);

  server.handle(inputStateRpc, async ({ briefDate }) => input.state(briefDate));
  server.handle(llmInfoRpc, async () => ({
    dshKey: readDshKey() ?? "",
    envKey: Boolean(process.env.DASHSCOPE_API_KEY),
    defaultBaseUrl: DEFAULT_BASE_URL,
    folder: resolveFolder(""),
  }));
  server.handle(imageProxyRpc, async ({ url }) => {
    const dataUri = /^https?:\/\//i.test(url) ? await imageDataUri(url) : "";
    return { ok: Boolean(dataUri), dataUri };
  });
  // Daily reading input (公众号 / 小红书 / 知乎), kept with the rest of the input data on this machine.
  const readingStore = () => new Store(input.folder);
  server.handle(readingListRpc, async () => {
    const since = new Date(Date.now() - 90 * 864e5).toISOString();
    const src = input.sourcesState();
    const collections = (await inputConfigStore.read().then((st) => (st.status === "ready" ? st.values.zhihuCollections : []))).filter((c) => c.url.trim()).length;
    return {
      entries: readReading(readingStore()).filter((e) => e.createdAt >= since || e.status === "待读"),
      today: cnDate(),
      sources: {
        zhihu: { lastRunAt: src.zhihu.lastRunAt, lastError: src.zhihu.lastError, added: src.zhihu.added, collections },
        weread: {
          lastRunAt: src.weread.lastRunAt,
          lastError: src.weread.lastError,
          added: src.weread.added,
          accounts: src.weread.accounts,
          cookie: fs.existsSync(input.wereadCookieFile()),
          ...input.followStatus(),
          latestOnly: src.weread.latestOnly ?? false,
          searchError: src.weread.searchError ?? "",
        },
        xhs: src.xhs,
      },
    };
  });
  server.handle(readingImportXhsRpc, async () => input.importXhs());
  server.handle(readingActionRpc, async (req) => {
    try {
      if (req.action === "add") {
        const { mpBiz, ...entry } = await addReading(readingStore(), { text: req.text, platform: req.platform, takeaway: req.takeaway, title: req.title, status: req.status, tags: req.tags });
        const subscribed = mpBiz ? input.subscribeFromArticle(mpBiz, entry.author) : "";
        return { ok: true, entry, message: (entry.title ? `记下了：${entry.title}` : "记下了（标题没抓到，可以自己补）") + (subscribed ? `；${subscribed}` : "") };
      }
      if (req.action === "update") {
        updateReading(readingStore(), req.id, { title: req.title, takeaway: req.takeaway, platform: req.platform, status: req.status, tags: req.tags });
        return { ok: true, message: "已保存" };
      }
      removeReading(readingStore(), req.id);
      return { ok: true, message: "已删除" };
    } catch (err) {
      return { ok: false, message: message(err) };
    }
  });
  server.handle(llmTestRpc, async ({ apiKey, baseUrl, model }) => testLlm(apiKey, baseUrl, model));
  server.handle(inputRunRpc, async ({ task }) => input.runInBackground(task));
  server.handle(ieltsTaskRpc, async ({ taskId, done }) => input.ieltsTask(taskId, done));
  server.handle(ieltsWordRpc, async ({ word, result }) => input.ieltsWord(word, result));
  server.handle(ieltsProfileRpc, async (patch) => input.ieltsProfile(patch));
  server.handle(musicActionRpc, async (action) => input.music(action));
  server.handle(aiFeedbackRpc, async ({ itemId, value }) => input.aiFeedback(itemId, value));

  // Sessions opened inside the input folder get the tools and a short playbook.
  const tools = inputTools(() => input);
  const inside = (cwd: string) => {
    const norm = (p: string) => {
      const r = path.resolve(p);
      return process.platform === "win32" ? r.toLowerCase() : r;
    };
    const root = norm(input.folder);
    const here = norm(cwd || "");
    return here === root || here.startsWith(root + path.sep);
  };
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background || !inside(request.cwd)) return undefined;
    return {
      ...request,
      tools: [...request.tools, ...tools],
      appendSystemPrompt: [...(request.appendSystemPrompt ?? []), SESSION_PROMPT],
    };
  });

  return () => {
    input.stop();
    unsubscribe();
  };
}
