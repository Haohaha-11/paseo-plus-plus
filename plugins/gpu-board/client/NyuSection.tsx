import { useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { NyuSnapshot, TorchPartitionStat } from "../shared/contracts";
import { TORCH_GPU_META_MAP, TORCH_RULES_NOTES } from "../shared/rules";
import type { GpuPalette } from "./palette";
import { ActionPill, Badge, GpuGrid, Panel, ProgressBar } from "./ui";
import { copyText, formatClock, formatMiBToGiB, MONO } from "./web";

type PartFilter = "all" | "stable" | "preempt";

function PartitionRow({ p, part }: { p: GpuPalette; part: TorchPartitionStat }) {
  const hasGroup = part.groupLimit !== null && part.groupUsed !== null;
  const groupFull = hasGroup && (part.groupUsed ?? 0) >= (part.groupLimit ?? 0);
  const quotaText = hasGroup ? `组 ${part.groupUsed}/${part.groupLimit}` : part.quotaNote;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: p.cardAlt,
      }}
    >
      <View style={{ minWidth: 132, flex: 1.2, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ color: p.text, fontSize: 12.5, fontWeight: "700", fontFamily: MONO }}>{part.name}</Text>
          <Badge p={p} label={part.preemptible ? "可抢占" : "稳"} tone={part.preemptible ? "amber" : "green"} />
        </View>
        <Text style={{ color: p.muted, fontSize: 11 }}>{part.howToEnter} · 取消线 &lt;{part.cancelPct}%</Text>
      </View>

      <View style={{ minWidth: 120, flex: 1.3 }}>
        <Text style={{ color: groupFull ? p.red : p.text, fontSize: 12, fontWeight: groupFull ? "700" : "500" }}>
          {quotaText}
        </Text>
      </View>

      <View style={{ minWidth: 110, flex: 1, flexDirection: "row", gap: 10, justifyContent: "flex-end" }}>
        <Text style={{ color: p.text, fontSize: 12, fontFamily: MONO }}>
          跑 {part.runningGpus === null ? "?" : part.runningGpus}
          {part.runningUsers !== null ? ` (${part.runningUsers}人)` : ""}
        </Text>
        <Text style={{ color: p.muted, fontSize: 12, fontFamily: MONO }}>
          排 {part.pendingJobs === null ? "?" : part.pendingJobs}
        </Text>
      </View>

      {part.myRunningGpus > 0 || part.myPendingJobs > 0 ? (
        <Badge p={p} label={`我 ${part.myRunningGpus}跑/${part.myPendingJobs}排`} tone="blue" mono />
      ) : null}
    </View>
  );
}

export function NyuSection({
  p,
  data,
  compact,
  refreshing,
  onRefresh,
}: {
  p: GpuPalette;
  data: NyuSnapshot;
  compact: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const toast = useToast();
  const [partFilter, setPartFilter] = useState<PartFilter>("all");
  const [showJobs, setShowJobs] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const { torch, maxwell } = data;

  async function handleCopy(cmd: string, label: string) {
    const ok = await copyText(cmd);
    toast.show(ok ? `已复制 ${label} SSH 命令` : "复制失败", { variant: ok ? "success" : "error" });
  }

  const filteredPartitions = torch.partitions.filter((item) => {
    if (partFilter === "stable") return !item.preemptible;
    if (partFilter === "preempt") return item.preemptible;
    return true;
  });

  const jobSummaryByName = new Map<string, { run: number; pend: number; held: number; gpus: number }>();
  for (const j of torch.myJobs) {
    const cur = jobSummaryByName.get(j.name) ?? { run: 0, pend: 0, held: 0, gpus: 0 };
    if (j.state === "R" || j.state === "CG") {
      cur.run += 1;
      cur.gpus += j.gpus;
    } else if (/held/i.test(j.reason)) {
      cur.held += 1;
    } else {
      cur.pend += 1;
    }
    jobSummaryByName.set(j.name, cur);
  }

  return (
    <View style={{ gap: 14 }}>
      {/* Header */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 18, fontWeight: "700" }}>NYU 算力集群 · Torch + Maxwell</Text>
            <Badge
              p={p}
              label={torch.ok ? `Torch ${torch.freeGpus}/${torch.totalGpus} 空` : torch.channelUp ? "Torch 采集异常" : "Torch 通道断开"}
              tone={torch.ok ? (torch.freeGpus > 0 ? "green" : "amber") : "red"}
              mono
            />
            <Badge
              p={p}
              label={maxwell.ok ? `Maxwell ${maxwell.freeGpus}/${maxwell.totalGpus} 空` : "Maxwell 离线"}
              tone={maxwell.ok ? (maxwell.freeGpus > 0 ? "green" : "amber") : "red"}
              mono
            />
          </View>
          <Text style={{ color: p.muted, fontSize: 12 }}>
            经 {data.miniTarget || "跳板机（未配置）"} 免密只读 · 采集于 {formatClock(data.collectedAt)}
            {torch.loginNode ? ` · ${torch.loginNode}` : ""}
            {torch.clusterTime ? ` · 集群时间 ${torch.clusterTime}` : ""}
          </Text>
        </View>

        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <ActionPill
            p={p}
            icon="BookOpen"
            label={showRules ? "收起规则速查" : "用卡规则速查"}
            onPress={() => setShowRules((v) => !v)}
          />
          <ActionPill
            p={p}
            icon="RefreshCw"
            label={refreshing ? "刷新中…" : "仅刷新 NYU"}
            disabled={refreshing}
            onPress={onRefresh}
          />
        </View>
      </View>

      {/* Shared account reminder */}
      <Panel p={p} style={{ borderColor: p.amber, backgroundColor: p.amberBg, paddingVertical: 10, gap: 4 }}>
        <Text style={{ color: p.amber, fontSize: 12.5, fontWeight: "700" }}>
          共用账号提醒（{torch.account}）
        </Text>
        <Text style={{ color: p.text, fontSize: 12, lineHeight: 18 }}>
          如果账号和别人共用，所有 GPU 作业共用每人上限（gpu48 / gpuplus / gpu168）。本看板严格只读；提交新作业、加卡或调整抢卡参数前请先确认。
        </Text>
      </Panel>

      {/* Optional Rules Drawer */}
      {showRules ? (
        <Panel p={p} style={{ gap: 10 }}>
          <Text style={{ color: p.text, fontSize: 15, fontWeight: "700" }}>NYU Torch 用卡规则速查（来源：吴极限 11-12 文档）</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {TORCH_RULES_NOTES.map((item) => (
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

      {/* Part A: NYU HPC Torch */}
      <Panel p={p} style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: p.text, fontSize: 16, fontWeight: "700" }}>NYU HPC · Torch Slurm</Text>
            <Badge p={p} label={torch.channelUp ? "cm-torch 在线" : "cm-torch 断开"} tone={torch.channelUp ? "green" : "red"} />
            {torch.fairShare ? <Badge p={p} label={`FairShare ${torch.fairShare}`} tone="muted" mono /> : null}
          </View>
          <ActionPill
            p={p}
            icon="Copy"
            label="复制 Torch SSH"
            onPress={() => void handleCopy(`ssh ${data.miniTarget} "ssh torch"`, "NYU Torch")}
          />
        </View>

        {!torch.ok ? (
          <View style={{ backgroundColor: p.redBg, borderRadius: 10, padding: 12, gap: 6 }}>
            <Text style={{ color: p.red, fontSize: 13, fontWeight: "700" }}>{torch.error || "Torch 暂不可用"}</Text>
            <Text style={{ color: p.muted, fontSize: 12, fontFamily: MONO }}>
              恢复方式：登录跳板机确认 VPN 已连接，然后手动执行 ssh -fN torch 完成 MFA。
            </Text>
          </View>
        ) : (
          <>
            {torch.warnings.length > 0 ? (
              <View style={{ backgroundColor: p.amberBg, borderRadius: 10, padding: 10, gap: 4 }}>
                {torch.warnings.map((w) => (
                  <Text key={w} style={{ color: p.amber, fontSize: 12 }}>
                    ⚠ {w}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Account Quota Row */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: p.muted, fontSize: 12, fontWeight: "600" }}>
                账号 {torch.account} 名额与当前作业
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {torch.quotas.map((q) => {
                  const lim = q.gpuLimit !== null ? `${q.gpuUsed ?? 0}/${q.gpuLimit} 卡` : `${q.gpuUsed ?? 0} 卡`;
                  const sub = q.submitLimit !== null ? ` · 作业 ${q.submitUsed ?? 0}/${q.submitLimit}` : "";
                  const near = q.gpuLimit !== null && q.gpuLimit > 0 && (q.gpuUsed ?? 0) >= q.gpuLimit;
                  return (
                    <Badge key={q.qos} p={p} label={`${q.qos}: ${lim}${sub}`} tone={near ? "red" : "blue"} mono />
                  );
                })}
                <Badge
                  p={p}
                  label={`在跑 ${torch.myRunningJobs} 作业 (${torch.myRunningGpus} 卡)`}
                  tone={torch.myRunningGpus > 0 ? "green" : "muted"}
                  mono
                />
                <Badge
                  p={p}
                  label={`排队 ${torch.myPendingJobs}${torch.myHeldJobs > 0 ? ` · Held ${torch.myHeldJobs}` : ""}`}
                  tone={torch.myPendingJobs > 25 ? "amber" : "muted"}
                  mono
                />
              </View>
            </View>

            {/* 6 GPU types supply grid */}
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <Text style={{ color: p.text, fontSize: 14, fontWeight: "700" }}>各卡型实时供给（共 {torch.totalGpus} 卡）</Text>
                <Text style={{ color: p.muted, fontSize: 11.5 }}>
                  空卡 {torch.freeGpus} · 预留(PLANNED) {torch.plannedGpus} · 维护 {torch.maintGpus}
                </Text>
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {torch.gpuTypes.map((gt) => {
                  const meta = TORCH_GPU_META_MAP[gt.key];
                  const ratio = gt.total > 0 ? gt.allocated / gt.total : 0;
                  const tone = gt.free >= 4 ? "green" : gt.free > 0 ? "amber" : "red";
                  return (
                    <View
                      key={gt.key}
                      style={{
                        flex: 1,
                        minWidth: compact ? "47%" : 210,
                        backgroundColor: p.cardAlt,
                        borderColor: gt.free > 0 ? p.borderStrong : p.border,
                        borderWidth: 1,
                        borderRadius: 12,
                        padding: 12,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                          <Text style={{ color: p.text, fontSize: 15, fontWeight: "700", fontFamily: MONO }}>{gt.label}</Text>
                          <Text style={{ color: p.muted, fontSize: 11 }}>{gt.vram}</Text>
                        </View>
                        {meta ? (
                          <Badge
                            p={p}
                            label={meta.priorityRank}
                            tone={meta.priorityRank.includes("#1") ? "green" : meta.priorityRank.includes("#2") ? "blue" : "muted"}
                          />
                        ) : null}
                      </View>

                      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                        <Text style={{ color: gt.free > 0 ? p.green : p.muted, fontSize: 20, fontWeight: "700", fontFamily: MONO }}>
                          {gt.free} 空
                        </Text>
                        <Text style={{ color: p.muted, fontSize: 11.5, fontFamily: MONO }}>
                          已用 {gt.allocated}/{gt.total}
                        </Text>
                      </View>

                      <ProgressBar p={p} ratio={ratio} tone={tone === "green" ? "green" : tone === "amber" ? "amber" : "red"} height={5} />

                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                        <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>2卡位 {gt.twoGpuSlots}</Text>
                        {gt.planned > 0 ? (
                          <Text style={{ color: p.amber, fontSize: 11, fontFamily: MONO }}>预留 {gt.planned}</Text>
                        ) : null}
                        {gt.maint > 0 ? (
                          <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>维护 {gt.maint}</Text>
                        ) : null}
                        {gt.runningUsers !== null ? (
                          <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }}>{gt.runningUsers}人用</Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 12 Accessible Partitions */}
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <Text style={{ color: p.text, fontSize: 14, fontWeight: "700" }}>
                  本账号可进队列（{filteredPartitions.length}/{torch.partitions.length}）
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {(
                    [
                      ["all", "全部"],
                      ["stable", "不可抢占(稳)"],
                      ["preempt", "可抢占(30m)"],
                    ] as const
                  ).map(([val, lbl]) => {
                    const active = partFilter === val;
                    return (
                      <Pressable
                        key={val}
                        onPress={() => setPartFilter(val)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: active ? p.accent : p.cardAlt,
                          borderWidth: 1,
                          borderColor: active ? p.accent : p.border,
                        }}
                      >
                        <Text style={{ color: active ? p.accentText : p.muted, fontSize: 11.5, fontWeight: "600" }}>{lbl}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 6 }}>
                {filteredPartitions.map((part) => (
                  <PartitionRow key={part.name} p={p} part={part} />
                ))}
              </View>
            </View>

            {/* Account jobs collapsible */}
            <View style={{ gap: 8 }}>
              <Pressable
                onPress={() => setShowJobs((v) => !v)}
                style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
              >
                <Text style={{ color: p.text, fontSize: 13.5, fontWeight: "700" }}>
                  账号 {torch.account} 当前 GPU 作业（{torch.myJobsTotal}）
                </Text>
                <Text style={{ color: p.accent, fontSize: 12, fontWeight: "600" }}>
                  {showJobs ? "收起明细" : "展开明细"}
                </Text>
              </Pressable>

              {jobSummaryByName.size > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {[...jobSummaryByName.entries()].map(([name, st]) => (
                    <Badge
                      key={name}
                      p={p}
                      label={`${name}: ${st.run}跑(${st.gpus}卡) ${st.pend}排${st.held > 0 ? ` ${st.held}held` : ""}`}
                      tone={st.run > 0 ? "green" : "muted"}
                      mono
                    />
                  ))}
                </View>
              ) : (
                <Text style={{ color: p.muted, fontSize: 12 }}>当前账号无活跃或排队 GPU 作业。</Text>
              )}

              {showJobs && torch.myJobs.length > 0 ? (
                <View style={{ gap: 5 }}>
                  {torch.myJobs.map((j) => (
                    <View
                      key={j.jobId}
                      style={{
                        backgroundColor: p.cardAlt,
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        flexDirection: "row",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <Text style={{ color: p.text, fontSize: 11.5, fontFamily: MONO }}>
                        {j.jobId} · {j.name} · {j.gpus}卡 · {j.qos}
                      </Text>
                      <Text style={{ color: j.state === "R" ? p.green : p.muted, fontSize: 11.5, fontFamily: MONO }}>
                        {j.state} · {j.partition} · {j.state === "R" ? `${j.elapsed}/${j.timeLimit} (${j.node})` : j.reason}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </>
        )}
      </Panel>

      {/* Part B: NYU Poly Maxwell */}
      <Panel p={p} style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
          <View style={{ gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Text style={{ color: p.text, fontSize: 16, fontWeight: "700" }}>NYU Poly · Maxwell 工作站</Text>
              {maxwell.ok ? (
                <Badge
                  p={p}
                  label={`${maxwell.freeGpus}/${maxwell.totalGpus} 空闲`}
                  tone={maxwell.freeGpus > 0 ? "green" : "amber"}
                  mono
                />
              ) : (
                <Badge p={p} label="离线" tone="red" />
              )}
            </View>
            <Text style={{ color: p.muted, fontSize: 12, fontFamily: MONO }}>
              {maxwell.hostname} · {maxwell.gpuModel}（48GB × 8）
            </Text>
          </View>
          <ActionPill p={p} icon="Copy" label="复制 SSH" onPress={() => void handleCopy(maxwell.sshCommand, "Poly Maxwell")} />
        </View>

        {!maxwell.ok ? (
          <Text style={{ color: p.red, fontSize: 12.5 }}>{maxwell.error || "连接失败"}</Text>
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {maxwell.cpus !== null ? (
                <Badge
                  p={p}
                  label={`CPU ${maxwell.cpus}c${maxwell.load1 !== null ? ` · load ${maxwell.load1.toFixed(1)}` : ""}`}
                  tone="muted"
                  mono
                />
              ) : null}
              {maxwell.memAvailGiB !== null && maxwell.memTotalGiB !== null ? (
                <Badge p={p} label={`内存 ${maxwell.memAvailGiB}/${maxwell.memTotalGiB} GiB 可用`} tone="muted" mono />
              ) : null}
            </View>

            <GpuGrid p={p} gpus={maxwell.gpus} compact={compact} />

            {maxwell.processes.length > 0 ? (
              <View style={{ gap: 5 }}>
                <Text style={{ color: p.muted, fontSize: 12, fontWeight: "600" }}>
                  在跑 GPU 进程（{maxwell.processes.length}）
                </Text>
                {maxwell.processes.slice(0, 10).map((proc) => (
                  <View
                    key={`${proc.pid}-${proc.gpuIndex ?? "x"}`}
                    style={{ backgroundColor: p.cardAlt, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, gap: 2 }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ color: p.text, fontSize: 11.5, fontFamily: MONO }}>
                        GPU {proc.gpuIndex ?? "?"}
                        {proc.user ? ` · ${proc.user}` : ""} · PID {proc.pid}
                      </Text>
                      <Text style={{ color: p.amber, fontSize: 11.5, fontWeight: "600", fontFamily: MONO }}>
                        {formatMiBToGiB(proc.usedMiB)}
                      </Text>
                    </View>
                    <Text style={{ color: p.muted, fontSize: 11, fontFamily: MONO }} numberOfLines={1}>
                      {proc.command}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </Panel>
    </View>
  );
}
