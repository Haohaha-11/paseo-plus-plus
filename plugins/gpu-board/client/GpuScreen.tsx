import { useRpc, useSettings, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { gpuSettings, snapshotRpc } from "../shared/contracts";
import { EbcloudSection } from "./EbcloudSection";
import { NyuSection } from "./NyuSection";
import { OneThingSection } from "./OneThingSection";
import { buildPalette } from "./palette";
import { ActionPill, Badge, Panel, StatTile } from "./ui";
import { formatClock, formatTimeAgo } from "./web";

type ClusterTab = "all" | "onething" | "ebcloud" | "nyu";
type ScopeArg = "all" | "onething" | "ebcloud" | "nyu";

function formatIntervalLabel(sec: number): string {
  if (sec % 60 === 0) return `每 ${sec / 60} 分钟`;
  return `每 ${sec} 秒`;
}

function formatNextCountdown(iso: string, nowMs: number): string {
  if (!iso) return "";
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return "";
  const diff = Math.max(0, Math.round((target - nowMs) / 1000));
  if (diff <= 1) return "即将自动拉取";
  if (diff < 60) return `${diff} 秒后自动拉取`;
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return s > 0 ? `${m} 分 ${s} 秒后自动拉取` : `${m} 分钟后自动拉取`;
}

export function GpuScreen({ theme, layout }: PluginScreenProps) {
  const p = useMemo(() => buildPalette(theme), [theme]);
  const settings = useSettings(gpuSettings);
  const fetchSnapshot = useRpc(snapshotRpc);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<ClusterTab>("all");
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 5s purely for relative timestamp & next auto-pull countdown display.
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  const configuredSec = settings.status === "ready" ? settings.values.refreshIntervalSec : 180;

  // Non-blocking stale-while-revalidate read:
  // - Opens instantly (<10ms) from daemon cache.
  // - Polls every 2s while daemon is refreshing in the background, every 15s while idle (zero SSH).
  const query = useQuery({
    queryKey: ["gpu-board", "snapshot"],
    queryFn: () => fetchSnapshot({ refresh: false, scope: "all" }),
    refetchInterval: (q) => {
      const data = q.state.data;
      if (!data || !data.snapshot || data.refreshing) return 2_000;
      return 15_000;
    },
  });

  const refreshMutation = useMutation({
    mutationFn: (scope: ScopeArg) => fetchSnapshot({ refresh: true, scope }),
    onSuccess(res) {
      queryClient.setQueryData(["gpu-board", "snapshot"], res);
      void queryClient.invalidateQueries({ queryKey: ["gpu-board", "sidebar-summary"] });
      if (res.message) {
        toast.show(res.message);
      } else {
        toast.show("已刷新 GPU 状态", { variant: "success" });
      }
    },
    onError(err) {
      toast.show(`刷新失败：${err instanceof Error ? err.message : String(err)}`, { variant: "error" });
    },
  });

  const compact = layout.compact;
  const resp = query.data;
  const snap = resp?.snapshot ?? null;
  const bgRefreshing = Boolean(resp?.refreshing);
  const isManualRefreshing = refreshMutation.isPending;
  const isBusy = bgRefreshing || isManualRefreshing;
  const activeScope: ScopeArg | null = isManualRefreshing
    ? refreshMutation.variables
    : (resp?.refreshingScope ?? null);
  const refreshSec = resp?.refreshIntervalSec ?? configuredSec;
  const nextLabel = formatNextCountdown(resp?.nextAutoRefreshAt ?? "", nowMs);

  const gpu48 = snap?.nyu.torch.quotas.find((q) => q.qos === "gpu48");
  const gpu48Avail =
    gpu48 && gpu48.gpuLimit !== null ? Math.max(0, gpu48.gpuLimit - (gpu48.gpuUsed ?? 0)) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{
        padding: compact ? 14 : 24,
        paddingBottom: 48,
        gap: 18,
        maxWidth: 1360,
        width: "100%",
        alignSelf: "center",
      }}
    >
      {/* Top header */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <View style={{ gap: 4, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 24, fontWeight: "800" }}>能用的卡</Text>
            {snap ? (
              <Badge
                p={p}
                label={`${snap.summary.onlineSources}/${snap.summary.totalSources} 数据源在线`}
                tone={snap.summary.onlineSources === snap.summary.totalSources ? "green" : "amber"}
                mono
              />
            ) : null}
            {isBusy ? (
              <Badge
                p={p}
                label={activeScope && activeScope !== "all" ? `后台刷新 ${activeScope} 中…` : "后台自动更新中…"}
                tone="blue"
              />
            ) : (
              <Badge p={p} label={`${formatIntervalLabel(refreshSec)}自动拉`} tone="muted" />
            )}
          </View>
          <Text style={{ color: p.muted, fontSize: 12.5 }}>
            当前收录 3 组集群（OneThing 4090 · EBCloud 华北 1 A800 · NYU Torch & Maxwell）
            {snap ? ` · 更新于 ${formatTimeAgo(snap.collectedAt)} (${formatClock(snap.collectedAt)})` : ""}
            {!isBusy && nextLabel ? ` · ${nextLabel}` : ""}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <ActionPill
            p={p}
            primary
            icon="RefreshCw"
            label={isBusy ? "采集中…" : "全部刷新"}
            disabled={isBusy}
            onPress={() => refreshMutation.mutate("all")}
          />
        </View>
      </View>

      {/* Only shown on absolute first run ever before disk cache exists */}
      {!snap && !query.isError ? (
        <Panel p={p}>
          <Text style={{ color: p.text, fontSize: 14, fontWeight: "600" }}>首次启动：后台正在采集 3 组集群…</Text>
          <Text style={{ color: p.muted, fontSize: 12 }}>
            完成后快照会常驻内存与磁盘，之后每次打开都会秒开，并由后台{formatIntervalLabel(refreshSec)}自动更新。
          </Text>
        </Panel>
      ) : null}

      {query.isError && !snap ? (
        <Panel p={p} style={{ borderColor: p.red }}>
          <Text style={{ color: p.red, fontSize: 14, fontWeight: "700" }}>采集出错</Text>
          <Text style={{ color: p.muted, fontSize: 12.5 }}>
            {query.error instanceof Error ? query.error.message : String(query.error)}
          </Text>
        </Panel>
      ) : null}

      {snap ? (
        <>
          {/* Hero KPI Tiles */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <StatTile
              p={p}
              compact={compact}
              label="直连立即可用空卡"
              value={`${snap.summary.immediateFree} 张`}
              sub={`OneThing (${snap.summary.onethingFree}) + EBCloud (${snap.summary.ebcloudFree}) + Maxwell (${snap.summary.maxwellFree})`}
              tone={snap.summary.immediateFree > 0 ? "green" : "amber"}
            />
            <StatTile
              p={p}
              compact={compact}
              label="OneThing · RTX 4090"
              value={snap.onething.ok ? `${snap.summary.onethingFree} / ${snap.summary.onethingTotal}` : "离线"}
              sub="3×8 RTX 4090 24GB · Engine 组裸机"
              tone={snap.onething.ok ? (snap.summary.onethingFree > 0 ? "green" : "amber") : "red"}
            />
            <StatTile
              p={p}
              compact={compact}
              label="EBCloud 华北 1 · A800"
              value={snap.ebcloud.ok ? `${snap.summary.ebcloudFree} / ${snap.summary.ebcloudTotal}` : "离线"}
              sub={
                snap.ebcloud.sharedDisk
                  ? `/root/data 剩 ${(snap.ebcloud.sharedDisk.availBytes / 1024 ** 4).toFixed(2)} TiB`
                  : "2×8 A800-SXM4-80GB"
              }
              tone={snap.ebcloud.ok ? (snap.summary.ebcloudFree > 0 ? "green" : "amber") : "red"}
            />
            <StatTile
              p={p}
              compact={compact}
              label="NYU Torch · Slurm"
              value={snap.nyu.torch.ok ? `${snap.summary.torchFree} / ${snap.summary.torchTotal}` : "离线"}
              sub={
                snap.nyu.torch.ok
                  ? `全集群可调度空卡${gpu48Avail !== null ? ` · gpu48 剩 ${gpu48Avail}` : ""}`
                  : snap.nyu.torch.channelUp
                    ? "Slurm 查询失败"
                    : "cm-torch 通道断开"
              }
              tone={snap.nyu.torch.ok ? (snap.summary.torchFree > 0 ? "blue" : "amber") : "red"}
            />
            <StatTile
              p={p}
              compact={compact}
              label="NYU Poly · Maxwell"
              value={snap.nyu.maxwell.ok ? `${snap.summary.maxwellFree} / ${snap.summary.maxwellTotal}` : "离线"}
              sub="8 × RTX 6000 Ada 48GB"
              tone={snap.nyu.maxwell.ok ? (snap.summary.maxwellFree > 0 ? "green" : "amber") : "red"}
            />
          </View>

          {/* Filter Tabs */}
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {(
              [
                ["all", "全部集群 (3)"],
                ["onething", `OneThing 4090 (${snap.summary.onethingFree}/${snap.summary.onethingTotal})`],
                ["ebcloud", `EBCloud A800 (${snap.summary.ebcloudFree}/${snap.summary.ebcloudTotal})`],
                ["nyu", `NYU Torch & Maxwell (${snap.summary.torchFree}+${snap.summary.maxwellFree})`],
              ] as const
            ).map(([key, label]) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: active ? p.accent : p.card,
                    borderWidth: 1,
                    borderColor: active ? p.accent : p.border,
                  }}
                >
                  <Text style={{ color: active ? p.accentText : p.text, fontSize: 12.5, fontWeight: "600" }}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Cluster sections */}
          {tab === "all" || tab === "onething" ? (
            <OneThingSection
              p={p}
              data={snap.onething}
              compact={compact}
              refreshing={isBusy && (activeScope === "all" || activeScope === "onething")}
              onRefresh={() => refreshMutation.mutate("onething")}
            />
          ) : null}

          {tab === "all" || tab === "ebcloud" ? (
            <EbcloudSection
              p={p}
              data={snap.ebcloud}
              compact={compact}
              refreshing={isBusy && (activeScope === "all" || activeScope === "ebcloud")}
              onRefresh={() => refreshMutation.mutate("ebcloud")}
            />
          ) : null}

          {tab === "all" || tab === "nyu" ? (
            <NyuSection
              p={p}
              data={snap.nyu}
              compact={compact}
              refreshing={isBusy && (activeScope === "all" || activeScope === "nyu")}
              onRefresh={() => refreshMutation.mutate("nyu")}
            />
          ) : null}

          {/* Footer hint */}
          <Text style={{ color: p.muted, fontSize: 11.5, textAlign: "center", paddingTop: 8 }}>
            只读采集 · 后台{formatIntervalLabel(refreshSec)}自动拉取并缓存（打开秒开，可在 Paseo 设置 → 能用的卡 调整频率）
          </Text>
        </>
      ) : null}
    </ScrollView>
  );
}
