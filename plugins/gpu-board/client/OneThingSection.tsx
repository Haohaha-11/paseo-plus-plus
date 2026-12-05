import { useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import type { DirectNode, OneThingSnapshot } from "../shared/contracts";
import { ONETHING_RULES_NOTES } from "../shared/rules";
import type { GpuPalette } from "./palette";
import { ActionPill, Badge, GpuGrid, Panel, ProgressBar } from "./ui";
import { copyText, formatBytes, formatClock, formatMiBToGiB, MONO } from "./web";

function OneThingNodeCard({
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
  const rootDisk = node.rootDisk;
  const rootLow = rootDisk !== null && rootDisk.availBytes < 80 * 1024 ** 3;

  return (
    <Panel p={p} style={{ flex: 1, minWidth: compact ? "100%" : 380 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
        <View style={{ gap: 3, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 16, fontWeight: "700", fontFamily: MONO }}>{node.label}</Text>
            <Badge p={p} label={`:${node.port}`} tone="muted" mono />
            {node.lanIp ? <Badge p={p} label={`25GbE ${node.lanIp}`} tone="muted" mono /> : null}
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
                label={`CPU ${node.cpus}T${node.load1 !== null ? ` · load ${node.load1.toFixed(1)}` : ""}`}
                tone="muted"
                mono
              />
            ) : null}
            {node.memAvailGiB !== null && node.memTotalGiB !== null ? (
              <Badge p={p} label={`内存 ${node.memAvailGiB}/${node.memTotalGiB} GiB 可用`} tone="muted" mono />
            ) : null}
            {rootDisk ? (
              <Badge
                p={p}
                label={`/ 剩 ${formatBytes(rootDisk.availBytes)} (${rootDisk.usePct}%)`}
                tone={rootLow ? "amber" : "muted"}
                mono
              />
            ) : null}
          </View>

          {node.extraDisks.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {node.extraDisks.map((d) => {
                const ratio = d.totalBytes > 0 ? d.usedBytes / d.totalBytes : 0;
                const tone = ratio > 0.88 ? "red" : ratio > 0.75 ? "amber" : "blue";
                return (
                  <View
                    key={d.mount}
                    style={{
                      flex: 1,
                      minWidth: 165,
                      backgroundColor: p.cardAlt,
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      gap: 5,
                    }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <Text style={{ color: p.text, fontSize: 11.5, fontWeight: "700", fontFamily: MONO }}>{d.mount}</Text>
                      <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>
                        剩 {formatBytes(d.availBytes)} / {formatBytes(d.totalBytes)}
                      </Text>
                    </View>
                    <ProgressBar p={p} ratio={ratio} tone={tone} height={5} />
                  </View>
                );
              })}
            </View>
          ) : null}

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
            <Text style={{ color: p.green, fontSize: 12 }}>当前无 GPU 计算进程，整机 8 张 4090 可直接使用。</Text>
          )}
        </>
      )}
    </Panel>
  );
}

export function OneThingSection({
  p,
  data,
  compact,
  refreshing,
  onRefresh,
}: {
  p: GpuPalette;
  data: OneThingSnapshot;
  compact: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [showNotes, setShowNotes] = useState(false);

  async function handleCopy(cmd: string, label: string) {
    const ok = await copyText(cmd);
    toast.show(ok ? `已复制 ${label} SSH 命令` : "复制失败", { variant: ok ? "success" : "error" });
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 18, fontWeight: "700" }}>OneThing 4090 集群（Engine 组）</Text>
            <Badge
              p={p}
              label={data.ok ? `${data.freeGpus} / ${data.totalGpus} 空闲` : data.enabled ? "离线" : "已关闭"}
              tone={data.ok ? (data.freeGpus > 0 ? "green" : "amber") : "red"}
              mono
            />
            <Badge p={p} label="3×8 RTX 4090 · 24GB" tone="violet" />
          </View>
          <Text style={{ color: p.muted, fontSize: 12 }}>
            裸金属直连（每台 /data1 7T + /data2 3.5T 本地 NVMe，25GbE 内网互通） · 采集于 {formatClock(data.collectedAt)}
            {data.elapsedMs > 0 ? ` (${(data.elapsedMs / 1000).toFixed(1)}s)` : ""}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <ActionPill
            p={p}
            icon="BookOpen"
            label={showNotes ? "收起使用须知" : "使用须知"}
            onPress={() => setShowNotes((v) => !v)}
          />
          <ActionPill
            p={p}
            icon="RefreshCw"
            label={refreshing ? "刷新中…" : "仅刷新 OneThing"}
            disabled={refreshing}
            onPress={onRefresh}
          />
        </View>
      </View>

      {data.error ? (
        <Panel p={p} style={{ borderColor: p.amber, paddingVertical: 10 }}>
          <Text style={{ color: p.amber, fontSize: 12.5 }}>{data.error}</Text>
        </Panel>
      ) : null}

      {showNotes ? (
        <Panel p={p} style={{ gap: 10 }}>
          <Text style={{ color: p.text, fontSize: 15, fontWeight: "700" }}>OneThing 4090 使用须知（Engine 组）</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {ONETHING_RULES_NOTES.map((item) => (
              <View
                key={item.title}
                style={{
                  flex: 1,
                  minWidth: compact ? "100%" : 280,
                  backgroundColor: p.cardAlt,
                  borderRadius: 10,
                  padding: 10,
                  gap: 4,
                }}
              >
                <Text style={{ color: p.text, fontSize: 12.5, fontWeight: "700" }}>{item.title}</Text>
                <Text style={{ color: p.muted, fontSize: 12, lineHeight: 17 }}>{item.body}</Text>
              </View>
            ))}
          </View>
        </Panel>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {data.nodes.map((node) => (
          <OneThingNodeCard key={node.id} p={p} node={node} compact={compact} onCopySsh={(cmd, l) => void handleCopy(cmd, l)} />
        ))}
      </View>
    </View>
  );
}
