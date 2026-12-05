import fs from "node:fs";
import type { DirectNode, DiskUsage, GpuDevice, GpuProc, GpuSettings, OneThingSnapshot } from "../shared/contracts";
import { defaultIdentityFile, resolveHomePath, runSsh, sanitizeCommandPreview } from "./ssh";

interface OneThingNodeDef {
  id: string;
  label: string;
  port: number;
  lanIp: string;
  expectedHostname: string;
}

// Example nodes behind one SSH gateway (port-forwarded); edit to match your own machines.
const ONETHING_NODES: readonly OneThingNodeDef[] = [
  { id: "ot-4090-1", label: "ot-4090-1", port: 2201, lanIp: "10.0.0.11", expectedHostname: "gpu-node-1" },
  { id: "ot-4090-2", label: "ot-4090-2", port: 2202, lanIp: "10.0.0.12", expectedHostname: "gpu-node-2" },
  { id: "ot-4090-3", label: "ot-4090-3", port: 2203, lanIp: "10.0.0.13", expectedHostname: "gpu-node-3" },
];

const NODE_PROBE_SCRIPT = `
echo "===HOST==="
hostname
echo "===CPU_LOAD==="
nproc 2>/dev/null || echo ""
cat /proc/loadavg 2>/dev/null || echo ""
echo "===MEM==="
grep -E '^(MemTotal|MemAvailable):' /proc/meminfo 2>/dev/null || true
echo "===DF_ALL==="
df -PB1 / /data1 /data2 2>/dev/null | tail -n +2 || true
echo "===GPUS==="
nvidia-smi --query-gpu=index,pci.bus_id,name,memory.used,memory.total,utilization.gpu,temperature.gpu,power.draw,power.limit --format=csv,noheader,nounits 2>/dev/null || true
echo "===PROCS==="
nvidia-smi --query-compute-apps=gpu_bus_id,pid,process_name,used_memory --format=csv,noheader,nounits 2>/dev/null || true
echo "===PS==="
ps -eo pid=,user=,etime=,args= 2>/dev/null | head -n 500 || true
`;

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

function parseDfLine(dfLine: string): DiskUsage | null {
  const cols = dfLine.trim().split(/\s+/);
  if (cols.length < 6) return null;
  const totalBytes = Number.parseInt(cols[1], 10);
  const usedBytes = Number.parseInt(cols[2], 10);
  const availBytes = Number.parseInt(cols[3], 10);
  const usePct = Number.parseFloat(cols[4].replace("%", ""));
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null;
  return {
    mount: cols[5],
    source: cols[0],
    fstype: "xfs",
    totalBytes,
    usedBytes: Number.isFinite(usedBytes) ? usedBytes : 0,
    availBytes: Number.isFinite(availBytes) ? availBytes : 0,
    usePct: Number.isFinite(usePct) ? usePct : Math.round((usedBytes / totalBytes) * 100),
  };
}

async function probeNode(
  def: OneThingNodeDef,
  host: string,
  knownHostsPath: string,
  identityFile: string,
): Promise<DirectNode> {
  const hasKnownHosts = knownHostsPath.length > 0 && fs.existsSync(knownHostsPath);
  const sshCommand = hasKnownHosts
    ? `ssh -p ${def.port} -o UserKnownHostsFile="${knownHostsPath}" root@${host}`
    : `ssh -p ${def.port} root@${host}`;

  const res = await runSsh({
    target: `root@${host}`,
    port: def.port,
    identityFile: identityFile || undefined,
    knownHostsFile: hasKnownHosts ? knownHostsPath : undefined,
    strictHostKeyChecking: hasKnownHosts ? "yes" : "accept-new",
    connectTimeoutSec: 8,
    timeoutMs: 15_000,
    remoteCommand: "bash -s",
    stdin: NODE_PROBE_SCRIPT,
  });

  if (!res.ok) {
    return {
      id: def.id,
      label: def.label,
      host,
      port: def.port,
      lanIp: def.lanIp,
      sshCommand,
      ok: false,
      error: res.error || "连接失败",
      hostname: def.expectedHostname,
      gpuModel: "NVIDIA GeForce RTX 4090",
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
      elapsedMs: res.elapsedMs,
    };
  }

  const sec = parseSections(res.stdout);
  const hostname = (sec.HOST ?? []).map((x) => x.trim()).find(Boolean) ?? def.expectedHostname;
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

  let rootDisk: DiskUsage | null = null;
  const extraDisks: DiskUsage[] = [];
  const seenMounts = new Set<string>();
  for (const line of sec.DF_ALL ?? []) {
    if (!line.trim()) continue;
    const d = parseDfLine(line);
    if (!d || seenMounts.has(d.mount)) continue;
    seenMounts.add(d.mount);
    if (d.mount === "/") {
      rootDisk = d;
    } else {
      extraDisks.push(d);
    }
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
      memTotalMiB: toNum(cols[4]) ?? 24564,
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
    id: def.id,
    label: def.label,
    host,
    port: def.port,
    lanIp: def.lanIp,
    sshCommand,
    ok: true,
    error: "",
    hostname,
    gpuModel: gpus[0]?.name ?? "NVIDIA GeForce RTX 4090",
    totalGpus,
    usedGpus: Math.max(0, totalGpus - freeGpus),
    freeGpus,
    gpus,
    processes,
    cpus,
    load1,
    memTotalGiB: memTotalKiB !== null ? Math.round((memTotalKiB / 1024 / 1024) * 10) / 10 : null,
    memAvailGiB: memAvailKiB !== null ? Math.round((memAvailKiB / 1024 / 1024) * 10) / 10 : null,
    rootDisk,
    sharedDisk: null,
    extraDisks,
    elapsedMs: res.elapsedMs,
  };
}

export async function collectOneThing(settings: GpuSettings): Promise<OneThingSnapshot> {
  const started = Date.now();
  const collectedAt = new Date().toISOString();
  if (!settings.onethingEnabled) {
    return {
      ok: false,
      enabled: false,
      error: "已在设置中关闭 OneThing 4090 采集",
      collectedAt,
      elapsedMs: 0,
      totalGpus: 24,
      usedGpus: 0,
      freeGpus: 0,
      nodes: [],
    };
  }

  const host = settings.onethingHost.trim();
  const knownHosts = resolveHomePath(settings.onethingKnownHosts);
  const identityFile = resolveHomePath(settings.onethingIdentityFile) || defaultIdentityFile();
  const nodes = await Promise.all(ONETHING_NODES.map((def) => probeNode(def, host, knownHosts, identityFile)));

  const okNodes = nodes.filter((n) => n.ok);
  const totalGpus = nodes.reduce((s, n) => s + n.totalGpus, 0);
  const freeGpus = okNodes.reduce((s, n) => s + n.freeGpus, 0);
  const usedGpus = okNodes.reduce((s, n) => s + n.usedGpus, 0);

  return {
    ok: okNodes.length > 0,
    enabled: true,
    error:
      okNodes.length === nodes.length
        ? ""
        : okNodes.length === 0
          ? nodes.map((n) => `${n.label}: ${n.error}`).join("；")
          : `部分节点离线（${okNodes.length}/${nodes.length} 在线）`,
    collectedAt,
    elapsedMs: Date.now() - started,
    totalGpus,
    usedGpus,
    freeGpus,
    nodes,
  };
}
