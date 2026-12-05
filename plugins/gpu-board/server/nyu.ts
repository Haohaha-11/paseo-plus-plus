import type {
  DirectNode,
  GpuDevice,
  GpuProc,
  GpuSettings,
  NyuSnapshot,
  TorchGpuTypeStat,
  TorchJob,
  TorchPartitionStat,
  TorchQosQuota,
  TorchSnapshot,
} from "../shared/contracts";
import { TORCH_ACCESSIBLE_PARTITIONS, TORCH_GPU_META, TORCH_GPU_META_MAP } from "../shared/rules";
import { defaultIdentityFile, resolveHomePath, runSsh, sanitizeCommandPreview } from "./ssh";

const GPU_PARTITIONS_ARG =
  "a100,h100,h200,b200,l40s,rtx6000,a100_tandon,h100_tandon,h200_tandon,h200_public,b200_tandon_prem,l40s_public";

function buildMiniPythonScript(torchUser: string): string {
  const safeUser = torchUser.replace(/[^A-Za-z0-9_.-]/g, "");
  return `
import concurrent.futures, json, os, re, subprocess, time

TORCH_USER = ${JSON.stringify(safeUser)}
GPU_PARTS = ${JSON.stringify(GPU_PARTITIONS_ARG)}

TORCH_BASH = r'''
U=${safeUser}
echo "===TIME_HOST==="
date '+%F %T %Z'
hostname -s
echo "===SINFO_GPU==="
timeout 25 sinfo -h -N -p ${GPU_PARTITIONS_ARG} -O "NodeHost:16,StateCompact:14,Gres:32,GresUsed:44" < /dev/null | sort -u
echo "===SINFO_RC=$?==="
echo "===QOS_SACCTMGR==="
timeout 20 sacctmgr -nP show qos gpu48,gpuplus,gpu168 format=Name,MaxTRESPU,MaxSubmitPU < /dev/null 2>/dev/null
echo "===QOS_ASSOC==="
for q in gpu48 gpuplus gpu168; do
  line=$(timeout 15 scontrol show assoc_mgr flags=qos qos=$q < /dev/null 2>/dev/null | grep -A2 -E "^ +$U\\(" | tr '\\n' ' ')
  echo "QOS=$q|$line"
done
echo "===GRP_QUOTA==="
for q in a100_tandon h100_tandon; do
  val=$(timeout 15 scontrol show assoc_mgr flags=qos qos=$q < /dev/null 2>/dev/null | grep -oE 'gres/gpu=[0-9N]+\\([0-9]+\\)' | head -1)
  echo "GRP=$q|$val"
done
echo "===SQUEUE_SUMMARY==="
timeout 28 squeue -h -o "%P|%t|%b|%u|%r" < /dev/null | awk -F'|' '
$3 ~ /gpu/ {
  part=$1; st=$2; tres=$3; usr=$4; rsn=$5;
  n=1;
  if (match(tres, /[0-9]+$/)) n=substr(tres, RSTART)+0;
  if (st=="R" || st=="CG") {
    rg[part]+=n;
    if (!(part "|" usr in rpu)) { rpu[part "|" usr]=1; ru[part]++; }
    gt=part; sub(/_.*$/, "", gt);
    if (!(gt "|" usr in gtu)) { gtu[gt "|" usr]=1; gu[gt]++; }
  } else if (st=="PD") {
    if (rsn ~ /[Hh]eld/) { hp[part]++; } else { pp[part]++; }
  }
}
END {
  for (p in rg) printf "PART_R|%s|%d|%d\\n", p, rg[p], ru[p]+0;
  for (p in pp) printf "PART_P|%s|%d\\n", p, pp[p];
  for (g in gu) printf "GTYPE_U|%s|%d\\n", g, gu[g];
}'
echo "===SQUEUE_RC=$?==="
echo "===MY_JOBS==="
timeout 20 squeue -u "$U" -r -h -o "%i|%j|%P|%q|%t|%M|%l|%b|%r|%N" < /dev/null
echo "===MY_JOBS_RC=$?==="
echo "===FAIRSHARE==="
timeout 15 sshare -u "$U" -h -o Account,FairShare < /dev/null 2>/dev/null | grep tandon | awk '{print $NF}' | head -1
'''

def probe_torch():
    t0 = time.time()
    chk = subprocess.run(
        ["ssh", "-O", "check", "torch"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=5
    )
    if chk.returncode != 0:
        return {
            "ok": False,
            "channelUp": False,
            "error": "NYU Torch 通道（~/.ssh/cm-torch）未连接；请在跳板机上确认 VPN 后重新执行 ssh -fN torch",
            "elapsedMs": int((time.time() - t0) * 1000),
        }
    try:
        p = subprocess.run(
            ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "torch", "bash -s"],
            input=TORCH_BASH,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=65
        )
    except subprocess.TimeoutExpired:
        return {
            "ok": False,
            "channelUp": True,
            "error": "Torch Slurm 采集超时（>65s），调度器可能较忙，请稍后重试",
            "elapsedMs": int((time.time() - t0) * 1000),
        }
    if p.returncode != 0 and "===TIME_HOST===" not in p.stdout:
        msg = (p.stderr.strip().splitlines() or ["Torch SSH 执行失败"])[-1]
        return {
            "ok": False,
            "channelUp": False,
            "error": msg[:200],
            "elapsedMs": int((time.time() - t0) * 1000),
        }
    return {
        "ok": True,
        "channelUp": True,
        "raw": p.stdout,
        "elapsedMs": int((time.time() - t0) * 1000),
    }

MAXWELL_BASH = r'''
echo "===HOST==="
hostname
echo "===CPU_LOAD==="
nproc 2>/dev/null || echo ""
cat /proc/loadavg 2>/dev/null || echo ""
echo "===MEM==="
grep -E '^(MemTotal|MemAvailable):' /proc/meminfo 2>/dev/null || true
echo "===GPUS==="
nvidia-smi --query-gpu=index,pci.bus_id,name,memory.used,memory.total,utilization.gpu,temperature.gpu,power.draw,power.limit --format=csv,noheader,nounits 2>/dev/null || true
echo "===PROCS==="
nvidia-smi --query-compute-apps=gpu_bus_id,pid,process_name,used_memory --format=csv,noheader,nounits 2>/dev/null || true
echo "===PS==="
ps -eo pid=,user=,etime=,args= 2>/dev/null | head -n 400 || true
'''

def probe_maxwell():
    t0 = time.time()
    try:
        p = subprocess.run(
            ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=5", "maxwell", "bash -s"],
            input=MAXWELL_BASH,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=14
        )
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "Maxwell 探测超时（>14s，可能 NYU VPN 断开）", "elapsedMs": int((time.time() - t0) * 1000)}
    if p.returncode != 0:
        msg = (p.stderr.strip().splitlines() or ["Maxwell 连接失败（需 NYU VPN）"])[-1]
        return {"ok": False, "error": msg[:200], "elapsedMs": int((time.time() - t0) * 1000)}
    return {"ok": True, "raw": p.stdout, "elapsedMs": int((time.time() - t0) * 1000)}

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    ft = pool.submit(probe_torch)
    fm = pool.submit(probe_maxwell)
    print(json.dumps({"torch": ft.result(), "maxwell": fm.result()}, ensure_ascii=False))
`;
}

function parseSections(raw: string): Record<string, string[]> {
  const sections: Record<string, string[]> = {};
  let current = "";
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^===([A-Z0-9_]+)===$/);
    if (m) {
      current = m[1];
      sections[current] = [];
    } else if (current) {
      sections[current].push(line);
    }
  }
  return sections;
}

function toNum(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number.parseFloat(v.trim());
  return Number.isFinite(n) ? n : null;
}

function emptyTorch(account: string, error: string, channelUp = false, elapsedMs = 0): TorchSnapshot {
  return {
    ok: false,
    channelUp,
    partial: false,
    warnings: [],
    error,
    loginNode: "",
    clusterTime: "",
    account,
    fairShare: "",
    totalGpus: 944,
    allocatedGpus: 0,
    freeGpus: 0,
    plannedGpus: 0,
    maintGpus: 0,
    gpuTypes: [],
    partitions: [],
    quotas: [],
    myRunningJobs: 0,
    myRunningGpus: 0,
    myPendingJobs: 0,
    myHeldJobs: 0,
    myJobsTotal: 0,
    myJobs: [],
    elapsedMs,
  };
}

function emptyMaxwell(miniTarget: string, error: string, elapsedMs = 0): DirectNode {
  return {
    id: "nyu-maxwell",
    label: "Poly Maxwell",
    host: "maxwell.poly.edu",
    port: 22,
    lanIp: "",
    sshCommand: `ssh ${miniTarget} "ssh maxwell"`,
    ok: false,
    error,
    hostname: "maxwell.poly.edu",
    gpuModel: "NVIDIA RTX 6000 Ada Generation",
    totalGpus: 8,
    usedGpus: 0,
    freeGpus: 0,
    gpus: [],
    processes: [],
    cpus: null,
    load1: null,
    memTotalGiB: null,
    memAvailGiB: null,
    rootDisk: null,
    sharedDisk: null,
    extraDisks: [],
    elapsedMs,
  };
}

function parseMaxwellRaw(raw: string, miniTarget: string, elapsedMs: number): DirectNode {
  const sec = parseSections(raw);
  const hostname = (sec.HOST ?? []).map((x) => x.trim()).find(Boolean) ?? "maxwell.poly.edu";
  const cpuLines = (sec.CPU_LOAD ?? []).map((x) => x.trim()).filter(Boolean);
  const cpus = toNum(cpuLines[0]);
  const load1 = toNum((cpuLines[1] ?? "").split(/\s+/)[0]);

  let memTotalKiB: number | null = null;
  let memAvailKiB: number | null = null;
  for (const line of sec.MEM ?? []) {
    const m = line.match(/^(MemTotal|MemAvailable):\s+(\d+)/);
    if (!m) continue;
    if (m[1] === "MemTotal") memTotalKiB = Number.parseInt(m[2], 10);
    if (m[1] === "MemAvailable") memAvailKiB = Number.parseInt(m[2], 10);
  }

  const psMap = new Map<number, { user: string; etime: string; cmd: string }>();
  for (const line of sec.PS ?? []) {
    const m = line.trim().match(/^(\d+)\s+(\S+)\s+(\S+)\s+(.*)$/);
    if (m) {
      psMap.set(Number.parseInt(m[1], 10), {
        user: m[2],
        etime: m[3],
        cmd: sanitizeCommandPreview(m[4]),
      });
    }
  }

  const busToIndex = new Map<string, number>();
  const rawGpus: Array<Omit<GpuDevice, "free">> = [];
  for (const line of sec.GPUS ?? []) {
    if (!line.trim()) continue;
    const cols = line.split(",").map((x) => x.trim());
    if (cols.length < 6) continue;
    const index = Number.parseInt(cols[0], 10);
    if (!Number.isFinite(index)) continue;
    busToIndex.set(cols[1].toLowerCase(), index);
    rawGpus.push({
      index,
      name: cols[2],
      memUsedMiB: toNum(cols[3]) ?? 0,
      memTotalMiB: toNum(cols[4]) ?? 49140,
      utilPct: toNum(cols[5]) ?? 0,
      tempC: toNum(cols[6]),
      powerW: toNum(cols[7]),
      powerLimitW: toNum(cols[8]),
    });
  }

  const procByGpu = new Set<number>();
  const processes: GpuProc[] = [];
  for (const line of sec.PROCS ?? []) {
    if (!line.trim()) continue;
    const cols = line.split(",").map((x) => x.trim());
    if (cols.length < 4) continue;
    const pid = Number.parseInt(cols[1], 10);
    if (!Number.isFinite(pid)) continue;
    const gpuIndex = busToIndex.get(cols[0].toLowerCase()) ?? null;
    if (gpuIndex !== null) procByGpu.add(gpuIndex);
    const ps = psMap.get(pid);
    processes.push({
      gpuIndex,
      pid,
      user: ps?.user ?? "",
      etime: ps?.etime ?? "",
      usedMiB: toNum(cols[3]) ?? 0,
      command: ps?.cmd || sanitizeCommandPreview(cols[2]),
    });
  }

  const gpus: GpuDevice[] = rawGpus.map((g) => ({
    ...g,
    free: g.memUsedMiB < 1024 && g.utilPct < 5 && !procByGpu.has(g.index),
  }));
  const totalGpus = gpus.length || 8;
  const freeGpus = gpus.filter((g) => g.free).length;

  return {
    id: "nyu-maxwell",
    label: "Poly Maxwell",
    host: "maxwell.poly.edu",
    port: 22,
    lanIp: "",
    sshCommand: `ssh ${miniTarget} "ssh maxwell"`,
    ok: true,
    error: "",
    hostname,
    gpuModel: gpus[0]?.name ?? "NVIDIA RTX 6000 Ada Generation",
    totalGpus,
    usedGpus: Math.max(0, totalGpus - freeGpus),
    freeGpus,
    gpus,
    processes,
    cpus,
    load1,
    memTotalGiB: memTotalKiB !== null ? Math.round((memTotalKiB / 1024 / 1024) * 10) / 10 : null,
    memAvailGiB: memAvailKiB !== null ? Math.round((memAvailKiB / 1024 / 1024) * 10) / 10 : null,
    rootDisk: null,
    sharedDisk: null,
    extraDisks: [],
    elapsedMs,
  };
}

function parseTorchRaw(raw: string, account: string, elapsedMs: number): TorchSnapshot {
  const sec = parseSections(raw);
  const warnings: string[] = [];

  const timeLines = (sec.TIME_HOST ?? []).map((x) => x.trim()).filter(Boolean);
  const clusterTime = timeLines[0] ?? "";
  const loginNode = timeLines[1] ?? "";
  const fairShare = (sec.FAIRSHARE ?? []).map((x) => x.trim()).find(Boolean) ?? "";

  if (/===SINFO_RC=124===/.test(raw)) warnings.push("sinfo 节点查询超时，各卡型数据可能不完整");
  if (/===SQUEUE_RC=124===/.test(raw)) warnings.push("全集群 squeue 超时，分区在跑/排队人数暂缺");
  if (/===MY_JOBS_RC=124===/.test(raw)) warnings.push("本账号 squeue 超时，个人作业列表暂缺");

  // 1. Deduplicated GPU nodes from sinfo
  const nodeMap = new Map<string, { state: string; gres: string; used: string }>();
  for (const line of sec.SINFO_GPU ?? []) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 4 || !cols[2].includes("gpu:")) continue;
    nodeMap.set(cols[0], { state: cols[1], gres: cols[2], used: cols[3] });
  }

  const byType = new Map<
    string,
    { total: number; allocated: number; free: number; planned: number; maint: number; twoGpuSlots: number }
  >();
  for (const { state, gres, used } of nodeMap.values()) {
    const mTot = gres.match(/gpu:([a-z0-9]+):(\d+)/i);
    if (!mTot) continue;
    const key = mTot[1].toLowerCase();
    const tot = Number.parseInt(mTot[2], 10);
    const mUsed = used.match(/gpu:[a-z0-9]*:?(\d+)/i);
    const u = mUsed ? Number.parseInt(mUsed[1], 10) : 0;
    const rem = Math.max(0, tot - u);

    const acc = byType.get(key) ?? { total: 0, allocated: 0, free: 0, planned: 0, maint: 0, twoGpuSlots: 0 };
    acc.total += tot;
    acc.allocated += u;

    const stLower = state.toLowerCase();
    const isOut = /(drain|drng|down|inval|boot|maint|resv|fail|pow)/.test(stLower);
    const isPlanned = !isOut && (/(plan|plnd)/.test(stLower) || state.endsWith("-") || state.endsWith("+"));

    if (isOut) {
      acc.maint += rem;
    } else if (isPlanned) {
      acc.planned += rem;
    } else {
      acc.free += rem;
      if (rem >= 2) acc.twoGpuSlots += Math.floor(rem / 2);
    }
    byType.set(key, acc);
  }

  // 2. Cluster-wide squeue summary
  const partRunningGpus = new Map<string, number>();
  const partRunningUsers = new Map<string, number>();
  const partPendingJobs = new Map<string, number>();
  const gtypeRunningUsers = new Map<string, number>();
  const hasSqueueSummary = (sec.SQUEUE_SUMMARY ?? []).some((l) => l.trim().length > 0);
  for (const line of sec.SQUEUE_SUMMARY ?? []) {
    const parts = line.trim().split("|");
    if (parts[0] === "PART_R" && parts.length >= 4) {
      partRunningGpus.set(parts[1], Number.parseInt(parts[2], 10) || 0);
      partRunningUsers.set(parts[1], Number.parseInt(parts[3], 10) || 0);
    } else if (parts[0] === "PART_P" && parts.length >= 3) {
      partPendingJobs.set(parts[1], Number.parseInt(parts[2], 10) || 0);
    } else if (parts[0] === "GTYPE_U" && parts.length >= 3) {
      gtypeRunningUsers.set(parts[1].toLowerCase(), Number.parseInt(parts[2], 10) || 0);
    }
  }

  // 3. Group quotas (a100_tandon, h100_tandon)
  const grpQuota = new Map<string, { limit: number | null; used: number | null }>();
  for (const line of sec.GRP_QUOTA ?? []) {
    const m = line.match(/^GRP=([^|]+)\|(.*)$/);
    if (!m) continue;
    const gm = m[2].match(/gres\/gpu=([0-9N]+)\((\d+)\)/);
    if (gm) {
      grpQuota.set(m[1], {
        limit: gm[1] === "N" ? null : Number.parseInt(gm[1], 10),
        used: Number.parseInt(gm[2], 10),
      });
    }
  }

  // 4. Per-user QOS quotas (sacctmgr base + assoc_mgr live usage)
  const qosMap = new Map<string, TorchQosQuota>();
  for (const qName of ["gpu48", "gpuplus", "gpu168"]) {
    qosMap.set(qName, { qos: qName, gpuLimit: null, gpuUsed: 0, submitLimit: null, submitUsed: 0 });
  }
  for (const line of sec.QOS_SACCTMGR ?? []) {
    const cols = line.trim().split("|");
    if (cols.length < 3) continue;
    const q = qosMap.get(cols[0]);
    if (!q) continue;
    const gm = cols[1].match(/gres\/gpu=(\d+)/);
    if (gm) q.gpuLimit = Number.parseInt(gm[1], 10);
    const sm = Number.parseInt(cols[2], 10);
    if (Number.isFinite(sm)) q.submitLimit = sm;
  }
  for (const line of sec.QOS_ASSOC ?? []) {
    const m = line.match(/^QOS=([^|]+)\|(.*)$/);
    if (!m) continue;
    const q = qosMap.get(m[1]);
    if (!q || !m[2].trim()) continue;
    const gm = m[2].match(/gres\/gpu=([0-9N]+)\((\d+)\)/);
    if (gm) {
      if (gm[1] !== "N") q.gpuLimit = Number.parseInt(gm[1], 10);
      q.gpuUsed = Number.parseInt(gm[2], 10);
    }
    const sm = m[2].match(/MaxSubmitJobsPU=([0-9N]+)\((\d+)\)/);
    if (sm) {
      if (sm[1] !== "N") q.submitLimit = Number.parseInt(sm[1], 10);
      q.submitUsed = Number.parseInt(sm[2], 10);
    }
  }

  // 5. My jobs (the configured account)
  const myJobsAll: TorchJob[] = [];
  const myRunByPart = new Map<string, number>();
  const myPendByPart = new Map<string, number>();
  let myRunningJobs = 0;
  let myRunningGpus = 0;
  let myPendingJobs = 0;
  let myHeldJobs = 0;

  for (const line of sec.MY_JOBS ?? []) {
    if (!line.trim()) continue;
    const c = line.split("|");
    if (c.length < 9) continue;
    const tres = c[7] || "";
    if (!tres.includes("gpu")) continue;
    const gm = tres.match(/(\d+)$/);
    const gpus = gm ? Number.parseInt(gm[1], 10) : 1;
    const state = c[4] || "";
    const reason = c[8] || "";
    const partList = (c[2] || "").split(",").map((x) => x.trim()).filter(Boolean);

    if (state === "R" || state === "CG") {
      myRunningJobs += 1;
      myRunningGpus += gpus;
      for (const pName of partList) myRunByPart.set(pName, (myRunByPart.get(pName) ?? 0) + gpus);
    } else if (state === "PD") {
      if (/held/i.test(reason)) {
        myHeldJobs += 1;
      } else {
        myPendingJobs += 1;
        for (const pName of partList) myPendByPart.set(pName, (myPendByPart.get(pName) ?? 0) + 1);
      }
    }

    myJobsAll.push({
      jobId: c[0],
      name: c[1],
      partition: c[2],
      qos: c[3],
      state,
      elapsed: c[5],
      timeLimit: c[6],
      gpus,
      reason,
      node: c[9] ?? "",
    });
  }

  // Reconcile submitUsed from myJobsAll when assoc_mgr omitted an unused QOS
  for (const q of qosMap.values()) {
    const qJobs = myJobsAll.filter((j) => j.qos === q.qos);
    if (qJobs.length > 0 && (q.submitUsed ?? 0) === 0) {
      q.submitUsed = qJobs.length;
    }
    const qRunGpus = qJobs.filter((j) => j.state === "R" || j.state === "CG").reduce((s, j) => s + j.gpus, 0);
    if (qRunGpus > 0 && (q.gpuUsed ?? 0) === 0) {
      q.gpuUsed = qRunGpus;
    }
  }

  // Build ordered gpuTypes
  const orderedKeys = [...TORCH_GPU_META.map((m) => m.key), ...[...byType.keys()].filter((k) => !TORCH_GPU_META_MAP[k])];
  const gpuTypes: TorchGpuTypeStat[] = [];
  for (const key of orderedKeys) {
    const st = byType.get(key);
    if (!st) continue;
    const meta = TORCH_GPU_META_MAP[key];
    gpuTypes.push({
      key,
      label: meta?.label ?? key.toUpperCase(),
      vram: meta?.vram ?? "—",
      total: st.total,
      allocated: st.allocated,
      free: st.free,
      planned: st.planned,
      maint: st.maint,
      twoGpuSlots: st.twoGpuSlots,
      runningUsers: hasSqueueSummary ? gtypeRunningUsers.get(key) ?? 0 : null,
    });
  }

  // Build accessible partitions
  const partitions: TorchPartitionStat[] = TORCH_ACCESSIBLE_PARTITIONS.map((rule) => {
    const gq = grpQuota.get(rule.name);
    return {
      name: rule.name,
      gpuType: rule.gpuType,
      preemptible: rule.preemptible,
      howToEnter: rule.howToEnter,
      quotaNote: rule.quotaNote,
      cancelPct: rule.cancelPct,
      groupLimit: gq?.limit ?? null,
      groupUsed: gq?.used ?? null,
      runningGpus: hasSqueueSummary ? partRunningGpus.get(rule.name) ?? 0 : null,
      runningUsers: hasSqueueSummary ? partRunningUsers.get(rule.name) ?? 0 : null,
      pendingJobs: hasSqueueSummary ? partPendingJobs.get(rule.name) ?? 0 : null,
      myRunningGpus: myRunByPart.get(rule.name) ?? 0,
      myPendingJobs: myPendByPart.get(rule.name) ?? 0,
    };
  });

  const totalGpus = gpuTypes.reduce((s, g) => s + g.total, 0);
  const allocatedGpus = gpuTypes.reduce((s, g) => s + g.allocated, 0);
  const freeGpus = gpuTypes.reduce((s, g) => s + g.free, 0);
  const plannedGpus = gpuTypes.reduce((s, g) => s + g.planned, 0);
  const maintGpus = gpuTypes.reduce((s, g) => s + g.maint, 0);

  return {
    ok: gpuTypes.length > 0,
    channelUp: true,
    partial: warnings.length > 0,
    warnings,
    error: gpuTypes.length === 0 ? "未解析到 Torch GPU 节点数据" : "",
    loginNode,
    clusterTime,
    account,
    fairShare,
    totalGpus: totalGpus || 944,
    allocatedGpus,
    freeGpus,
    plannedGpus,
    maintGpus,
    gpuTypes,
    partitions,
    quotas: [...qosMap.values()],
    myRunningJobs,
    myRunningGpus,
    myPendingJobs,
    myHeldJobs,
    myJobsTotal: myJobsAll.length,
    myJobs: myJobsAll.slice(0, 60),
    elapsedMs,
  };
}

export async function collectNyu(settings: GpuSettings): Promise<NyuSnapshot> {
  const started = Date.now();
  const collectedAt = new Date().toISOString();
  const miniTarget = settings.nyuMiniTarget.trim();
  const account = settings.nyuTorchUser.trim();

  if (!settings.nyuEnabled) {
    return {
      ok: false,
      enabled: false,
      miniReachable: false,
      miniTarget,
      error: "已在设置中关闭 NYU 采集",
      collectedAt,
      elapsedMs: 0,
      torch: emptyTorch(account, "已关闭"),
      maxwell: emptyMaxwell(miniTarget, "已关闭"),
    };
  }

  const identityFile = resolveHomePath(settings.nyuMiniIdentityFile) || defaultIdentityFile();
  const res = await runSsh({
    target: miniTarget,
    identityFile: identityFile || undefined,
    strictHostKeyChecking: "yes",
    connectTimeoutSec: 8,
    timeoutMs: 75_000,
    remoteCommand: "python3 -",
    stdin: buildMiniPythonScript(account),
  });

  if (!res.ok) {
    const err = `连不上跳板机 (${miniTarget || "未配置"})：${res.error}`;
    return {
      ok: false,
      enabled: true,
      miniReachable: false,
      miniTarget,
      error: err,
      collectedAt,
      elapsedMs: res.elapsedMs,
      torch: emptyTorch(account, err, false, res.elapsedMs),
      maxwell: emptyMaxwell(miniTarget, err, res.elapsedMs),
    };
  }

  let parsed: {
    torch?: { ok?: boolean; channelUp?: boolean; raw?: string; error?: string; elapsedMs?: number };
    maxwell?: { ok?: boolean; raw?: string; error?: string; elapsedMs?: number };
  };
  try {
    parsed = JSON.parse(res.stdout.trim());
  } catch (err) {
    const msg = `解析跳板机采集输出失败：${err instanceof Error ? err.message : String(err)}`;
    return {
      ok: false,
      enabled: true,
      miniReachable: true,
      miniTarget,
      error: msg,
      collectedAt,
      elapsedMs: Date.now() - started,
      torch: emptyTorch(account, msg),
      maxwell: emptyMaxwell(miniTarget, msg),
    };
  }

  const tRaw = parsed.torch ?? {};
  const torch: TorchSnapshot =
    tRaw.ok && typeof tRaw.raw === "string"
      ? parseTorchRaw(tRaw.raw, account, tRaw.elapsedMs ?? 0)
      : emptyTorch(account, tRaw.error || "Torch 采集失败", Boolean(tRaw.channelUp), tRaw.elapsedMs ?? 0);

  const mRaw = parsed.maxwell ?? {};
  const maxwell: DirectNode =
    mRaw.ok && typeof mRaw.raw === "string"
      ? parseMaxwellRaw(mRaw.raw, miniTarget, mRaw.elapsedMs ?? 0)
      : emptyMaxwell(miniTarget, mRaw.error || "Maxwell 采集失败", mRaw.elapsedMs ?? 0);

  const ok = torch.ok || maxwell.ok;
  return {
    ok,
    enabled: true,
    miniReachable: true,
    miniTarget,
    error: ok ? "" : [torch.error, maxwell.error].filter(Boolean).join("；"),
    collectedAt,
    elapsedMs: Date.now() - started,
    torch,
    maxwell,
  };
}
