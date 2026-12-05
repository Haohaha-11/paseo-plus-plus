import fs from "node:fs";
import type { DirectNode, DiskUsage, EbcloudSnapshot, GpuDevice, GpuProc, GpuSettings } from "../shared/contracts";
import { resolveHomePath, runSsh, sanitizeCommandPreview } from "./ssh";

interface EbcloudNodeDef {
  id: string;
  label: string;
  port: number;
}

// Example nodes on one SSH gateway; edit to match your own machines.
const EBCLOUD_NODES: readonly EbcloudNodeDef[] = [
  { id: "a800x8-1", label: "a800x8-1", port: 2211 },
  { id: "a800x8-2", label: "a800x8-2", port: 2212 },
];

const NODE_PROBE_SCRIPT = `
echo "===HOST==="
hostname
echo "===CPU_LOAD==="
nproc 2>/dev/null || echo ""
cat /proc/loadavg 2>/dev/null || echo ""
echo "===MEM==="
grep -E '^(MemTotal|MemAvailable):' /proc/meminfo 2>/dev/null || true
echo "===DF_ROOT==="
df -PB1 / 2>/dev/null | tail -n 1 || true
echo "===DF_DATA==="
df -PB1 /root/data 2>/dev/null | tail -n 1 || true
findmnt -n -T /root/data -o SOURCE,FSTYPE 2>/dev/null || true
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

function parseDfLine(dfLine: string | undefined, mountFallback: string, findmntLine?: string): DiskUsage | null {
  if (!dfLine) return null;
  const cols = dfLine.trim().split(/\s+/);
  if (cols.length < 6) return null;
  const totalBytes = Number.parseInt(cols[1], 10);
  const usedBytes = Number.parseInt(cols[2], 10);
  const availBytes = Number.parseInt(cols[3], 10);
  const usePct = Number.parseFloat(cols[4].replace("%", ""));
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null;
  let source = cols[0];
  let fstype = "";
  if (findmntLine && findmntLine.trim()) {
    const fm = findmntLine.trim().split(/\s+/);
    if (fm[0]) source = fm[0];
    if (fm[1]) fstype = fm[1];
  }
  return {
    mount: cols[5] || mountFallback,
    source,
    fstype,
    totalBytes,
    usedBytes: Number.isFinite(usedBytes) ? usedBytes : 0,
    availBytes: Number.isFinite(availBytes) ? availBytes : 0,
    usePct: Number.isFinite(usePct) ? usePct : Math.round((usedBytes / totalBytes) * 100),
  };
}

async function probeNode(def: EbcloudNodeDef, host: string, knownHostsPath: string): Promise<DirectNode> {
  const hasKnownHosts = knownHostsPath.length > 0 && fs.existsSync(knownHostsPath);
  const sshCommand = hasKnownHosts
    ? `ssh -p ${def.port} -o UserKnownHostsFile="${knownHostsPath}" root@${host}`
    : `ssh -p ${def.port} root@${host}`;

  const res = await runSsh({
    target: `root@${host}`,
    port: def.port,
    knownHostsFile: hasKnownHosts ? knownHostsPath : undefined,
    strictHostKeyChecking: hasKnownHosts ? "yes" : "accept-new",
    connectTimeoutSec: 8,
    timeoutMs: 16_000,
    remoteCommand: "bash -s",
    stdin: NODE_PROBE_SCRIPT,
  });

  if (!res.ok) {
    return {
      id: def.id,
      label: def.label,
      host,
      port: def.port,
      lanIp: "",
      sshCommand,
      ok: false,
      error: res.error || "连接失败",
      hostname: "",
      gpuModel: "NVIDIA A800-SXM4-80GB",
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
  const hostname = (sec.HOST ?? []).map((x) => x.trim()).find(Boolean) ?? "";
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

  const rootDisk = parseDfLine((sec.DF_ROOT ?? []).find((l) => l.trim()), "/");
  const dataLines = (sec.DF_DATA ?? []).map((l) => l.trim()).filter(Boolean);
  const sharedDisk = parseDfLine(dataLines[0], "/root/data", dataLines[1]);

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
    const busId = cols[1];
    busToIndex.set(busId.toLowerCase(), index);
    rawGpus.push({
      index,
      name: cols[2],
      memUsedMiB: toNum(cols[3]) ?? 0,
      memTotalMiB: toNum(cols[4]) ?? 81920,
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
    const busId = cols[0].toLowerCase();
    const pid = Number.parseInt(cols[1], 10);
    if (!Number.isFinite(pid)) continue;
    const gpuIndex = busToIndex.get(busId) ?? null;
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
  const usedGpus = Math.max(0, totalGpus - freeGpus);

  return {
    id: def.id,
    label: def.label,
    host,
    port: def.port,
    lanIp: "",
    sshCommand,
    ok: true,
    error: "",
    hostname,
    gpuModel: gpus[0]?.name ?? "NVIDIA A800-SXM4-80GB",
    totalGpus,
    usedGpus,
    freeGpus,
    gpus,
    processes,
    cpus,
    load1,
    memTotalGiB: memTotalKiB !== null ? Math.round((memTotalKiB / 1024 / 1024) * 10) / 10 : null,
    memAvailGiB: memAvailKiB !== null ? Math.round((memAvailKiB / 1024 / 1024) * 10) / 10 : null,
    rootDisk,
    sharedDisk,
    extraDisks: [],
    elapsedMs: res.elapsedMs,
  };
}

export async function collectEbcloud(settings: GpuSettings): Promise<EbcloudSnapshot> {
  const started = Date.now();
  const collectedAt = new Date().toISOString();
  if (!settings.ebcloudEnabled) {
    return {
      ok: false,
      enabled: false,
      error: "已在设置中关闭 EBCloud 采集",
      collectedAt,
      elapsedMs: 0,
      totalGpus: 16,
      usedGpus: 0,
      freeGpus: 0,
      sharedDisk: null,
      nodes: [],
    };
  }

  const host = settings.ebcloudHost.trim();
  const knownHosts = resolveHomePath(settings.ebcloudKnownHosts);
  const nodes = await Promise.all(EBCLOUD_NODES.map((def) => probeNode(def, host, knownHosts)));

  const okNodes = nodes.filter((n) => n.ok);
  const totalGpus = nodes.reduce((s, n) => s + n.totalGpus, 0);
  const freeGpus = okNodes.reduce((s, n) => s + n.freeGpus, 0);
  const usedGpus = okNodes.reduce((s, n) => s + n.usedGpus, 0);
  const sharedDisk = okNodes.find((n) => n.sharedDisk)?.sharedDisk ?? null;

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
    sharedDisk,
    nodes,
  };
}
