import { useToast } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { DirectNode, EbcloudSnapshot } from "../shared/contracts";
import type { GpuPalette } from "./palette";
import { ActionPill, Badge, GpuGrid, Panel, ProgressBar } from "./ui";
import { copyText, formatBytes, formatClock, formatMiBToGiB, MONO } from "./web";

function NodeCard({
  p,
  node,
  compact,
  onCopySsh,
}: {
  p: GpuPalette;
  node: DirectNode;
  compact: boolean;
  onCopySsh: (cmd: string, label: string) => void;
}) {
  const disk = node.rootDisk;
  const rootLow = disk !== null && disk.availBytes < 5 * 1024 ** 3;
  return (
    <Panel p={p} style={{ flex: 1, minWidth: compact ? "100%" : 420 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
        <View style={{ gap: 3, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 16, fontWeight: "700", fontFamily: MONO }}>{node.label}</Text>
            <Badge p={p} label={`:${node.port}`} tone="muted" mono />
            {node.ok ? (
              <Badge
                p={p}
                label={`${node.freeGpus}/${node.totalGpus} 空闲`}
                tone={node.freeGpus > 0 ? "green" : "amber"}
                mono
              />
            ) : (
              <Badge p={p} label="离线" tone="red" />
            )}
          </View>
          <Text style={{ color: p.muted, fontSize: 12, fontFamily: MONO }}>
            {node.hostname || node.host} · {node.gpuModel}
          </Text>
        </View>
        <ActionPill p={p} icon="Copy" label="复制 SSH" onPress={() => onCopySsh(node.sshCommand, node.label)} />
      </View>

      {!node.ok ? (
        <Text style={{ color: p.red, fontSize: 12.5 }}>{node.error || "无法连接"}</Text>
      ) : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {node.cpus !== null ? (
              <Badge
                p={p}
                label={`CPU ${node.cpus}c${node.load1 !== null ? ` · load ${node.load1.toFixed(1)}` : ""}`}
                tone="muted"
                mono
              />
            ) : null}
            {node.memAvailGiB !== null && node.memTotalGiB !== null ? (
              <Badge p={p} label={`内存 ${node.memAvailGiB}/${node.memTotalGiB} GiB 可用`} tone="muted" mono />
            ) : null}
            {disk ? (
              <Badge
                p={p}
                label={`/ 可用 ${formatBytes(disk.availBytes)} (${disk.usePct}%)`}
                tone={rootLow ? "amber" : "muted"}
                mono
              />
            ) : null}
          </View>

          <GpuGrid p={p} gpus={node.gpus} compact={compact} />

          {node.processes.length > 0 ? (
            <View style={{ gap: 6, paddingTop: 4 }}>
              <Text style={{ color: p.muted, fontSize: 12, fontWeight: "600" }}>
                活跃 GPU 进程（{node.processes.length}）
              </Text>
              {node.processes.slice(0, 12).map((proc) => (
                <View
                  key={`${proc.pid}-${proc.gpuIndex ?? "x"}`}
                  style={{
                    backgroundColor: p.cardAlt,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    gap: 2,
                  }}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ color: p.text, fontSize: 11.5, fontWeight: "600", fontFamily: MONO }}>
                      GPU {proc.gpuIndex ?? "?"} · PID {proc.pid}
                      {proc.user ? ` · ${proc.user}` : ""}
                      {proc.etime ? ` · ${proc.etime}` : ""}
                    </Text>
                    <Text style={{ color: p.amber, fontSize: 11.5, fontWeight: "600", fontFamily: MONO }}>
                      {formatMiBToGiB(proc.usedMiB)}
                    </Text>
                  </View>
                  <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }} numberOfLines={2}>
                    {proc.command}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: p.green, fontSize: 12 }}>当前无 GPU 计算进程，整机 8 张 A800 可直接使用。</Text>
          )}
        </>
      )}
    </Panel>
  );
}

export function EbcloudSection({
  p,
  data,
  compact,
  refreshing,
  onRefresh,
}: {
  p: GpuPalette;
  data: EbcloudSnapshot;
  compact: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();

  async function handleCopy(cmd: string, label: string) {
    const ok = await copyText(cmd);
    toast.show(ok ? `已复制 ${label} SSH 命令` : "复制失败", { variant: ok ? "success" : "error" });
  }

  const shared = data.sharedDisk;
  const diskRatio = shared && shared.totalBytes > 0 ? shared.usedBytes / shared.totalBytes : 0;
  const diskTone = diskRatio > 0.88 ? "red" : diskRatio > 0.75 ? "amber" : "blue";

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 18, fontWeight: "700" }}>EBCloud 华北 1 · A800 共享盘</Text>
            <Badge
              p={p}
              label={data.ok ? `${data.freeGpus} / ${data.totalGpus} 空闲` : data.enabled ? "离线" : "已关闭"}
              tone={data.ok ? (data.freeGpus > 0 ? "green" : "amber") : "red"}
              mono
            />
            <Badge p={p} label="NVIDIA A800-SXM4-80GB" tone="blue" />
          </View>
          <Text style={{ color: p.muted, fontSize: 12 }}>
            直连 K8s 开发机实例（无 Slurm 队列） · 采集于 {formatClock(data.collectedAt)}
            {data.elapsedMs > 0 ? ` (${(data.elapsedMs / 1000).toFixed(1)}s)` : ""}
          </Text>
        </View>
        <ActionPill
          p={p}
          icon="RefreshCw"
          label={refreshing ? "刷新中…" : "仅刷新 EBCloud"}
          disabled={refreshing}
          onPress={onRefresh}
        />
      </View>

      {data.error ? (
        <Panel p={p} style={{ borderColor: p.amber, paddingVertical: 10 }}>
          <Text style={{ color: p.amber, fontSize: 12.5 }}>{data.error}</Text>
        </Panel>
      ) : null}

      {shared ? (
        <Panel p={p} style={{ gap: 8, paddingVertical: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Text style={{ color: p.text, fontSize: 13.5, fontWeight: "700" }}>共享盘 {shared.mount}</Text>
              {shared.fstype ? <Badge p={p} label={shared.fstype} tone="muted" mono /> : null}
            </View>
            <Text style={{ color: p.text, fontSize: 12.5, fontWeight: "600", fontFamily: MONO }}>
              可用 {formatBytes(shared.availBytes)} / 总计 {formatBytes(shared.totalBytes)}（已用 {shared.usePct}%）
            </Text>
          </View>
          <ProgressBar p={p} ratio={diskRatio} tone={diskTone} height={7} />
          {shared.source ? (
            <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }} numberOfLines={1}>
              {shared.source}
            </Text>
          ) : null}
        </Panel>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {data.nodes.map((node) => (
          <NodeCard key={node.id} p={p} node={node} compact={compact} onCopySsh={(cmd, l) => void handleCopy(cmd, l)} />
        ))}
      </View>
    </View>
  );
}
