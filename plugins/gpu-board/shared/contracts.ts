import { defineRpc, defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const gpuSettings = defineSettings({
  id: "config",
  scope: "host",
  version: 1,
  schema: z.object({
    refreshIntervalSec: z.number().int().min(60).max(3600).default(180),
    onethingEnabled: z.boolean().default(false),
    onethingHost: z.string().default(""),
    onethingKnownHosts: z.string().default("~/.ssh/known_hosts"),
    onethingIdentityFile: z.string().default(""),
    ebcloudEnabled: z.boolean().default(false),
    ebcloudHost: z.string().default(""),
    ebcloudKnownHosts: z.string().default("~/.ssh/known_hosts"),
    nyuEnabled: z.boolean().default(false),
    nyuMiniTarget: z.string().default(""),
    nyuMiniIdentityFile: z.string().default(""),
    nyuTorchUser: z.string().default(""),
  }),
});
export type GpuSettings = z.infer<typeof gpuSettings.schema>;

export const gpuDeviceSchema = z.object({
  index: z.number(),
  name: z.string(),
  memUsedMiB: z.number(),
  memTotalMiB: z.number(),
  utilPct: z.number(),
  tempC: z.number().nullable().default(null),
  powerW: z.number().nullable().default(null),
  powerLimitW: z.number().nullable().default(null),
  free: z.boolean(),
});
export type GpuDevice = z.infer<typeof gpuDeviceSchema>;

export const gpuProcSchema = z.object({
  gpuIndex: z.number().nullable(),
  pid: z.number(),
  user: z.string().default(""),
  etime: z.string().default(""),
  usedMiB: z.number(),
  command: z.string(),
});
export type GpuProc = z.infer<typeof gpuProcSchema>;

export const diskUsageSchema = z.object({
  mount: z.string(),
  source: z.string().default(""),
  fstype: z.string().default(""),
  totalBytes: z.number(),
  usedBytes: z.number(),
  availBytes: z.number(),
  usePct: z.number(),
});
export type DiskUsage = z.infer<typeof diskUsageSchema>;

export const directNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  host: z.string(),
  port: z.number(),
  lanIp: z.string().default(""),
  sshCommand: z.string(),
  ok: z.boolean(),
  error: z.string().default(""),
  hostname: z.string().default(""),
  gpuModel: z.string().default(""),
  totalGpus: z.number(),
  usedGpus: z.number(),
  freeGpus: z.number(),
  gpus: z.array(gpuDeviceSchema).default([]),
  processes: z.array(gpuProcSchema).default([]),
  cpus: z.number().nullable().default(null),
  load1: z.number().nullable().default(null),
  memTotalGiB: z.number().nullable().default(null),
  memAvailGiB: z.number().nullable().default(null),
  rootDisk: diskUsageSchema.nullable().default(null),
  sharedDisk: diskUsageSchema.nullable().default(null),
  extraDisks: z.array(diskUsageSchema).default([]),
  elapsedMs: z.number().default(0),
});
export type DirectNode = z.infer<typeof directNodeSchema>;

export const ebcloudSnapshotSchema = z.object({
  ok: z.boolean(),
  enabled: z.boolean().default(true),
  error: z.string().default(""),
  collectedAt: z.string().default(""),
  elapsedMs: z.number().default(0),
  totalGpus: z.number(),
  usedGpus: z.number(),
  freeGpus: z.number(),
  sharedDisk: diskUsageSchema.nullable().default(null),
  nodes: z.array(directNodeSchema).default([]),
});
export type EbcloudSnapshot = z.infer<typeof ebcloudSnapshotSchema>;

export const onethingSnapshotSchema = z.object({
  ok: z.boolean(),
  enabled: z.boolean().default(true),
  error: z.string().default(""),
  collectedAt: z.string().default(""),
  elapsedMs: z.number().default(0),
  totalGpus: z.number(),
  usedGpus: z.number(),
  freeGpus: z.number(),
  nodes: z.array(directNodeSchema).default([]),
});
export type OneThingSnapshot = z.infer<typeof onethingSnapshotSchema>;

export const torchGpuTypeStatSchema = z.object({
  key: z.string(),
  label: z.string(),
  vram: z.string(),
  total: z.number(),
  allocated: z.number(),
  free: z.number(),
  planned: z.number(),
  maint: z.number(),
  twoGpuSlots: z.number(),
  runningUsers: z.number().nullable().default(null),
});
export type TorchGpuTypeStat = z.infer<typeof torchGpuTypeStatSchema>;

export const torchPartitionStatSchema = z.object({
  name: z.string(),
  gpuType: z.string(),
  preemptible: z.boolean(),
  howToEnter: z.string(),
  quotaNote: z.string(),
  cancelPct: z.number(),
  groupLimit: z.number().nullable().default(null),
  groupUsed: z.number().nullable().default(null),
  runningGpus: z.number().nullable().default(null),
  runningUsers: z.number().nullable().default(null),
  pendingJobs: z.number().nullable().default(null),
  myRunningGpus: z.number().default(0),
  myPendingJobs: z.number().default(0),
});
export type TorchPartitionStat = z.infer<typeof torchPartitionStatSchema>;

export const torchQosQuotaSchema = z.object({
  qos: z.string(),
  gpuLimit: z.number().nullable(),
  gpuUsed: z.number().nullable(),
  submitLimit: z.number().nullable(),
  submitUsed: z.number().nullable(),
});
export type TorchQosQuota = z.infer<typeof torchQosQuotaSchema>;

export const torchJobSchema = z.object({
  jobId: z.string(),
  name: z.string(),
  partition: z.string(),
  qos: z.string(),
  state: z.string(),
  elapsed: z.string(),
  timeLimit: z.string(),
  gpus: z.number(),
  reason: z.string(),
  node: z.string(),
});
export type TorchJob = z.infer<typeof torchJobSchema>;

export const torchSnapshotSchema = z.object({
  ok: z.boolean(),
  channelUp: z.boolean(),
  partial: z.boolean().default(false),
  warnings: z.array(z.string()).default([]),
  error: z.string().default(""),
  loginNode: z.string().default(""),
  clusterTime: z.string().default(""),
  account: z.string().default(""),
  fairShare: z.string().default(""),
  totalGpus: z.number().default(944),
  allocatedGpus: z.number().default(0),
  freeGpus: z.number().default(0),
  plannedGpus: z.number().default(0),
  maintGpus: z.number().default(0),
  gpuTypes: z.array(torchGpuTypeStatSchema).default([]),
  partitions: z.array(torchPartitionStatSchema).default([]),
  quotas: z.array(torchQosQuotaSchema).default([]),
  myRunningJobs: z.number().default(0),
  myRunningGpus: z.number().default(0),
  myPendingJobs: z.number().default(0),
  myHeldJobs: z.number().default(0),
  myJobsTotal: z.number().default(0),
  myJobs: z.array(torchJobSchema).default([]),
  elapsedMs: z.number().default(0),
});
export type TorchSnapshot = z.infer<typeof torchSnapshotSchema>;

export const nyuSnapshotSchema = z.object({
  ok: z.boolean(),
  enabled: z.boolean().default(true),
  miniReachable: z.boolean().default(false),
  miniTarget: z.string().default(""),
  error: z.string().default(""),
  collectedAt: z.string().default(""),
  elapsedMs: z.number().default(0),
  torch: torchSnapshotSchema,
  maxwell: directNodeSchema,
});
export type NyuSnapshot = z.infer<typeof nyuSnapshotSchema>;

export const gpuSnapshotSchema = z.object({
  collectedAt: z.string(),
  onething: onethingSnapshotSchema,
  ebcloud: ebcloudSnapshotSchema,
  nyu: nyuSnapshotSchema,
  summary: z.object({
    immediateFree: z.number(),
    schedulableFree: z.number(),
    totalTrackedGpus: z.number(),
    onethingFree: z.number(),
    onethingTotal: z.number(),
    ebcloudFree: z.number(),
    ebcloudTotal: z.number(),
    torchFree: z.number(),
    torchTotal: z.number(),
    maxwellFree: z.number(),
    maxwellTotal: z.number(),
    onlineSources: z.number(),
    totalSources: z.number(),
  }),
});
export type GpuSnapshot = z.infer<typeof gpuSnapshotSchema>;

export const snapshotRpc = defineRpc({
  name: "gpu-board.snapshot",
  input: z.object({
    refresh: z.boolean().optional(),
    scope: z.enum(["all", "onething", "ebcloud", "nyu"]).optional(),
  }),
  output: z.object({
    snapshot: gpuSnapshotSchema.nullable(),
    fromCache: z.boolean(),
    refreshing: z.boolean(),
    refreshingScope: z.enum(["all", "onething", "ebcloud", "nyu"]).nullable().default(null),
    nextAutoRefreshAt: z.string().default(""),
    refreshIntervalSec: z.number().default(180),
    cooldownRemainingSec: z.number(),
    message: z.string().default(""),
  }),
});

export const sidebarSummaryRpc = defineRpc({
  name: "gpu-board.sidebar-summary",
  input: z.object({}),
  output: z.object({
    hasData: z.boolean(),
    collectedAt: z.string(),
    immediateFree: z.number(),
    torchFree: z.number(),
    onethingFree: z.number(),
    ebcloudFree: z.number(),
    maxwellFree: z.number(),
    onlineSources: z.number(),
    totalSources: z.number(),
    refreshing: z.boolean(),
  }),
});
