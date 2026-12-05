import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  gpuSnapshotSchema,
  type EbcloudSnapshot,
  type GpuSettings,
  type GpuSnapshot,
  type NyuSnapshot,
  type OneThingSnapshot,
} from "../shared/contracts";
import { collectEbcloud } from "./ebcloud";
import { collectNyu } from "./nyu";
import { collectOneThing } from "./onething";

export type RefreshScope = "all" | "onething" | "ebcloud" | "nyu";

const MIN_MANUAL_COOLDOWN_MS = 15_000;

function cachePath(): string {
  return path.join(os.homedir(), ".paseo", "plugin-data", "gpu-board", "snapshot.json");
}

function emptyOneThing(error = "等待首次采集…"): OneThingSnapshot {
  return {
    ok: false,
    enabled: true,
    error,
    collectedAt: "",
    elapsedMs: 0,
    totalGpus: 24,
    usedGpus: 0,
    freeGpus: 0,
    nodes: [],
  };
}

function buildSummary(
  onething: OneThingSnapshot,
  ebcloud: EbcloudSnapshot,
  nyu: NyuSnapshot,
): GpuSnapshot["summary"] {
  const onethingFree = onething.ok ? onething.freeGpus : 0;
  const onethingTotal = onething.enabled ? onething.totalGpus : 0;
  const ebcloudFree = ebcloud.ok ? ebcloud.freeGpus : 0;
  const ebcloudTotal = ebcloud.enabled ? ebcloud.totalGpus : 0;
  const torchFree = nyu.torch.ok ? nyu.torch.freeGpus : 0;
  const torchTotal = nyu.enabled ? nyu.torch.totalGpus : 0;
  const maxwellFree = nyu.maxwell.ok ? nyu.maxwell.freeGpus : 0;
  const maxwellTotal = nyu.enabled ? nyu.maxwell.totalGpus : 0;

  const totalSources = (onething.enabled ? 1 : 0) + (ebcloud.enabled ? 1 : 0) + (nyu.enabled ? 2 : 0);
  const onlineSources =
    (onething.ok ? 1 : 0) + (ebcloud.ok ? 1 : 0) + (nyu.torch.ok ? 1 : 0) + (nyu.maxwell.ok ? 1 : 0);

  return {
    immediateFree: onethingFree + ebcloudFree + maxwellFree,
    schedulableFree: onethingFree + ebcloudFree + maxwellFree + torchFree,
    totalTrackedGpus: onethingTotal + ebcloudTotal + torchTotal + maxwellTotal,
    onethingFree,
    onethingTotal,
    ebcloudFree,
    ebcloudTotal,
    torchFree,
    torchTotal,
    maxwellFree,
    maxwellTotal,
    onlineSources,
    totalSources,
  };
}

export class GpuMonitorService {
  private snapshot: GpuSnapshot | null = null;
  private inflight: Promise<GpuSnapshot> | null = null;
  private inflightScope: RefreshScope | null = null;
  private lastFetchAt = 0;
  private lastScopeAt: Record<RefreshScope, number> = { all: 0, onething: 0, ebcloud: 0, nyu: 0 };
  private bgTimer: ReturnType<typeof setTimeout> | null = null;
  private nextAutoRefreshAt = 0;
  private stopped = false;
  private currentIntervalSec = 180;
  private settingsReader: (() => Promise<GpuSettings>) | null = null;

  constructor() {
    this.loadDiskCache();
  }

  private loadDiskCache() {
    try {
      const file = cachePath();
      if (!fs.existsSync(file)) return;
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
      // Gracefully upgrade pre-OneThing disk snapshots so the screen opens instantly while OneThing fetches.
      if (raw && typeof raw === "object" && !("onething" in raw)) {
        raw.onething = emptyOneThing("正在补充采集 OneThing 4090…");
        const sum = (raw.summary as Record<string, unknown>) ?? {};
        raw.summary = { ...sum, onethingFree: 0, onethingTotal: 24 };
      }
      const parsed = gpuSnapshotSchema.safeParse(raw);
      if (parsed.success) {
        this.snapshot = parsed.data;
        const ts = Date.parse(parsed.data.collectedAt);
        if (Number.isFinite(ts)) this.lastFetchAt = ts;
      }
    } catch {
      // ignore corrupted cache
    }
  }

  private saveDiskCache(snap: GpuSnapshot) {
    try {
      const file = cachePath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snap, null, 2), "utf8");
      fs.renameSync(tmp, file);
    } catch {
      // best effort persistence
    }
  }

  isRefreshing(): boolean {
    return this.inflight !== null;
  }

  /** Start daemon-side periodic background polling so opening the screen is instant. */
  startBackgroundPolling(readSettings: () => Promise<GpuSettings>, initialIntervalSec: number) {
    this.settingsReader = readSettings;
    this.stopped = false;
    this.currentIntervalSec = Math.max(60, Math.min(3600, initialIntervalSec));

    const needImmediate =
      !this.snapshot ||
      !this.snapshot.onething.collectedAt ||
      Date.now() - this.lastFetchAt >= this.currentIntervalSec * 1000;

    if (needImmediate) {
      this.scheduleNextTick(1_500);
    } else {
      const remainingMs = Math.max(5_000, this.currentIntervalSec * 1000 - (Date.now() - this.lastFetchAt));
      this.scheduleNextTick(remainingMs);
    }
  }

  updatePollingInterval(intervalSec: number) {
    const clamped = Math.max(60, Math.min(3600, intervalSec));
    if (clamped === this.currentIntervalSec) return;
    this.currentIntervalSec = clamped;
    if (!this.stopped && this.settingsReader) {
      const remainingMs = Math.max(5_000, clamped * 1000 - Math.max(0, Date.now() - this.lastFetchAt));
      this.scheduleNextTick(remainingMs);
    }
  }

  stop() {
    this.stopped = true;
    if (this.bgTimer) {
      clearTimeout(this.bgTimer);
      this.bgTimer = null;
    }
    this.nextAutoRefreshAt = 0;
  }

  private scheduleNextTick(delayMs: number) {
    if (this.stopped) return;
    if (this.bgTimer) {
      clearTimeout(this.bgTimer);
      this.bgTimer = null;
    }
    const safeDelay = Math.max(1_000, delayMs);
    this.nextAutoRefreshAt = Date.now() + safeDelay;
    this.bgTimer = setTimeout(() => {
      void this.runBackgroundTick();
    }, safeDelay);
  }

  private async runBackgroundTick() {
    if (this.stopped || !this.settingsReader) return;
    try {
      const cfg = await this.settingsReader();
      this.currentIntervalSec = Math.max(60, Math.min(3600, cfg.refreshIntervalSec));
      if (!this.inflight) {
        await this.startRefresh(cfg, "all");
      } else {
        await this.inflight;
      }
    } catch {
      // Keep polling alive even if one cycle throws unexpectedly.
    } finally {
      if (!this.stopped) {
        this.scheduleNextTick(this.currentIntervalSec * 1000);
      }
    }
  }

  private startRefresh(settings: GpuSettings, scope: RefreshScope): Promise<GpuSnapshot> {
    if (this.inflight) return this.inflight;
    this.inflightScope = scope;
    const job = this.runRefresh(settings, scope).finally(() => {
      if (this.inflight === job) {
        this.inflight = null;
        this.inflightScope = null;
      }
      if (!this.stopped && this.settingsReader) {
        this.scheduleNextTick(this.currentIntervalSec * 1000);
      }
    });
    this.inflight = job;
    return job;
  }

  getSidebarSummary() {
    const snap = this.snapshot;
    if (!snap) {
      return {
        hasData: false,
        collectedAt: "",
        immediateFree: 0,
        torchFree: 0,
        onethingFree: 0,
        ebcloudFree: 0,
        maxwellFree: 0,
        onlineSources: 0,
        totalSources: 4,
        refreshing: this.isRefreshing(),
      };
    }
    return {
      hasData: true,
      collectedAt: snap.collectedAt,
      immediateFree: snap.summary.immediateFree,
      torchFree: snap.summary.torchFree,
      onethingFree: snap.summary.onethingFree,
      ebcloudFree: snap.summary.ebcloudFree,
      maxwellFree: snap.summary.maxwellFree,
      onlineSources: snap.summary.onlineSources,
      totalSources: snap.summary.totalSources,
      refreshing: this.isRefreshing(),
    };
  }

  async getSnapshot(
    settings: GpuSettings,
    opts: { refresh?: boolean; scope?: RefreshScope } = {},
  ): Promise<{
    snapshot: GpuSnapshot | null;
    fromCache: boolean;
    refreshing: boolean;
    refreshingScope: RefreshScope | null;
    nextAutoRefreshAt: string;
    refreshIntervalSec: number;
    cooldownRemainingSec: number;
    message: string;
  }> {
    const scope: RefreshScope = opts.scope ?? "all";
    const now = Date.now();
    const intervalSec = Math.max(60, Math.min(3600, settings.refreshIntervalSec));
    const ttlMs = intervalSec * 1000;
    const meta = () => ({
      refreshing: this.isRefreshing(),
      refreshingScope: this.inflightScope,
      nextAutoRefreshAt: this.nextAutoRefreshAt > 0 ? new Date(this.nextAutoRefreshAt).toISOString() : "",
      refreshIntervalSec: intervalSec,
    });

    // Non-forced reads ALWAYS return instantaneously (stale-while-revalidate).
    if (!opts.refresh) {
      const stale =
        !this.snapshot ||
        !this.snapshot.onething.collectedAt ||
        now - this.lastFetchAt >= ttlMs;

      if (stale && !this.inflight) {
        void this.startRefresh(settings, "all").catch(() => undefined);
      }

      return {
        snapshot: this.snapshot,
        fromCache: this.snapshot !== null,
        ...meta(),
        cooldownRemainingSec: 0,
        message: "",
      };
    }

    // Manual refresh: join inflight if already refreshing.
    if (this.inflight) {
      const snap = await this.inflight;
      return {
        snapshot: snap,
        fromCache: false,
        ...meta(),
        cooldownRemainingSec: 0,
        message: "",
      };
    }

    // Respect minimum cooldown on repeated manual refreshes (protects Torch login node).
    const lastForScope = Math.max(this.lastScopeAt[scope], scope === "all" ? this.lastFetchAt : 0);
    const elapsedSinceLast = now - lastForScope;
    if (this.snapshot && elapsedSinceLast < MIN_MANUAL_COOLDOWN_MS) {
      const remaining = Math.ceil((MIN_MANUAL_COOLDOWN_MS - elapsedSinceLast) / 1000);
      return {
        snapshot: this.snapshot,
        fromCache: true,
        ...meta(),
        cooldownRemainingSec: remaining,
        message: `刚刷新过，${remaining} 秒后再试（保护集群登录节点）`,
      };
    }

    const snap = await this.startRefresh(settings, scope);
    return {
      snapshot: snap,
      fromCache: false,
      ...meta(),
      cooldownRemainingSec: 0,
      message: "",
    };
  }

  private async runRefresh(settings: GpuSettings, scope: RefreshScope): Promise<GpuSnapshot> {
    const prev = this.snapshot;
    const runOt = scope === "all" || scope === "onething" || !prev || !prev.onething.collectedAt;
    const runEb = scope === "all" || scope === "ebcloud" || !prev;
    const runNyu = scope === "all" || scope === "nyu" || !prev;

    const [onething, ebcloud, nyu] = await Promise.all([
      runOt ? collectOneThing(settings) : Promise.resolve(prev.onething),
      runEb ? collectEbcloud(settings) : Promise.resolve(prev.ebcloud),
      runNyu ? collectNyu(settings) : Promise.resolve(prev.nyu),
    ]);

    const now = Date.now();
    const snap: GpuSnapshot = {
      collectedAt: new Date(now).toISOString(),
      onething,
      ebcloud,
      nyu,
      summary: buildSummary(onething, ebcloud, nyu),
    };

    this.snapshot = snap;
    this.lastFetchAt = now;
    if (runOt) this.lastScopeAt.onething = now;
    if (runEb) this.lastScopeAt.ebcloud = now;
    if (runNyu) this.lastScopeAt.nyu = now;
    if (runOt && runEb && runNyu) this.lastScopeAt.all = now;
    this.saveDiskCache(snap);
    return snap;
  }
}
