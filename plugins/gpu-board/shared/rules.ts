export interface TorchGpuMeta {
  key: string;
  label: string;
  vram: string;
  priorityRank: string;
  priorityNote: string;
  cancelThresholdPct: number;
  warnThresholdPct: number;
  speedVsA100: string;
}

export interface TorchPartitionRule {
  name: string;
  gpuType: string;
  preemptible: boolean;
  howToEnter: string;
  quotaNote: string;
  capacityHint: number;
  hasGroupQuota: boolean;
  cancelPct: number;
}

/** Static NYU Torch GPU specs & priority rules (verified 2026-11 on a Tandon account). */
export const TORCH_GPU_META: readonly TorchGpuMeta[] = [
  {
    key: "a100",
    label: "A100",
    vram: "80 GB",
    priorityRank: "首选 #1",
    priorityNote: "抢占区峰值可抢 10–25 卡；不可抢占区 a100_tandon 组额度 60 卡",
    cancelThresholdPct: 50,
    warnThresholdPct: 70,
    speedVsA100: "1.0×",
  },
  {
    key: "h100",
    label: "H100",
    vram: "80 GB",
    priorityRank: "次选 #2",
    priorityNote: "取消线 60%（CPU/工具交替任务风险高于 A100）；h100_tandon 组额度 60 卡",
    cancelThresholdPct: 60,
    warnThresholdPct: 75,
    speedVsA100: "1.3×",
  },
  {
    key: "h200",
    label: "H200",
    vram: "141 GB",
    priorityRank: "次选 #2 (稳)",
    priorityNote: "h200_tandon 112 卡无组额度（占 gpu48，最稳主力）；取消线 60%",
    cancelThresholdPct: 60,
    warnThresholdPct: 75,
    speedVsA100: "未测",
  },
  {
    key: "b200",
    label: "B200",
    vram: "~180 GB",
    priorityRank: "第三 #3",
    priorityNote: "只有可抢占分区（跑满 30m 约 71% 被收回），取消线仅 10%，速度最快",
    cancelThresholdPct: 10,
    warnThresholdPct: 50,
    speedVsA100: "2.6×",
  },
  {
    key: "l40s",
    label: "L40S",
    vram: "46 GB",
    priorityRank: "小模型用",
    priorityNote: "46 GB 放不下 27B 级模型；l40s_public 208 卡全校公用",
    cancelThresholdPct: 50,
    warnThresholdPct: 70,
    speedVsA100: "—",
  },
  {
    key: "rtx6000",
    label: "RTX6000",
    vram: "Pro 6000",
    priorityRank: "一般不用",
    priorityNote: "仅可抢占分区 rtx6000（48 卡）",
    cancelThresholdPct: 50,
    warnThresholdPct: 70,
    speedVsA100: "—",
  },
];

export const TORCH_GPU_META_MAP: Record<string, TorchGpuMeta> = Object.fromEntries(
  TORCH_GPU_META.map((m) => [m.key, m]),
);

/** The 12 GPU partitions accessible to a Tandon account (verified 2026-11). */
export const TORCH_ACCESSIBLE_PARTITIONS: readonly TorchPartitionRule[] = [
  {
    name: "a100_tandon",
    gpuType: "a100",
    preemptible: false,
    howToEnter: "无 / P",
    quotaNote: "Tandon 组额度 60 卡 · 占 gpu48",
    capacityHint: 60,
    hasGroupQuota: true,
    cancelPct: 50,
  },
  {
    name: "a100",
    gpuType: "a100",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 172 卡",
    capacityHint: 172,
    hasGroupQuota: false,
    cancelPct: 50,
  },
  {
    name: "h100_tandon",
    gpuType: "h100",
    preemptible: false,
    howToEnter: "无 / P",
    quotaNote: "Tandon 组额度 60 卡 · 占 gpu48",
    capacityHint: 60,
    hasGroupQuota: true,
    cancelPct: 60,
  },
  {
    name: "h100",
    gpuType: "h100",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 60 卡",
    capacityHint: 60,
    hasGroupQuota: false,
    cancelPct: 60,
  },
  {
    name: "h200_tandon",
    gpuType: "h200",
    preemptible: false,
    howToEnter: "无 / P",
    quotaNote: "14 节点 112 卡 · 无组额度 · 占 gpu48",
    capacityHint: 112,
    hasGroupQuota: false,
    cancelPct: 60,
  },
  {
    name: "h200_public",
    gpuType: "h200",
    preemptible: false,
    howToEnter: "无 / P",
    quotaNote: "3 节点 24 卡 · 全校公用 · 占 gpu48",
    capacityHint: 24,
    hasGroupQuota: false,
    cancelPct: 60,
  },
  {
    name: "h200",
    gpuType: "h200",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 272 卡",
    capacityHint: 272,
    hasGroupQuota: false,
    cancelPct: 60,
  },
  {
    name: "b200_tandon_prem",
    gpuType: "b200",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "仅 2 节点 16 卡（与 PI 专属共用）",
    capacityHint: 16,
    hasGroupQuota: false,
    cancelPct: 10,
  },
  {
    name: "b200",
    gpuType: "b200",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 B200 · 最低优先级",
    capacityHint: 128,
    hasGroupQuota: false,
    cancelPct: 10,
  },
  {
    name: "l40s_public",
    gpuType: "l40s",
    preemptible: false,
    howToEnter: "无 / P",
    quotaNote: "52 节点 208 卡 · 全校公用 · 占 gpu48",
    capacityHint: 208,
    hasGroupQuota: false,
    cancelPct: 50,
  },
  {
    name: "l40s",
    gpuType: "l40s",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 272 卡",
    capacityHint: 272,
    hasGroupQuota: false,
    cancelPct: 50,
  },
  {
    name: "rtx6000",
    gpuType: "rtx6000",
    preemptible: true,
    howToEnter: "P / PO",
    quotaNote: "无组额度 · 全池 48 卡",
    capacityHint: 48,
    hasGroupQuota: false,
    cancelPct: 50,
  },
];

export const TORCH_RULES_NOTES: readonly { title: string; body: string }[] = [
  {
    title: "共用账号先确认",
    body: "如果账号和别人共用，gpu48 / gpuplus / gpu168 的上限也是共用的；提交新作业、加卡或改抢卡参数前先和对方确认。只读查询随时可跑。",
  },
  {
    title: "推荐抢卡优先级",
    body: "A100 → H100 / H200 → B200；L40S 仅放小模型（46 GB），RTX6000 一般不用。稳定不中断优先 h200_tandon（112 卡无组额度，占 gpu48）。",
  },
  {
    title: "30 分钟抢占与续跑要求",
    body: "可抢占分区（a100/h100/h200/b200/b200_tandon_prem/l40s/rtx6000）跑满 30 分钟后随时会被收回（SIGTERM 后 30s 强杀）并同号重排队，务必支持断点续跑且带 --open-mode=append。",
  },
  {
    title: "提交参数要点",
    body: "必须带 --account=<你的 Slurm 账号>，不手写 --partition（用 --constraint 选卡型）。P = --comment=\"preemption=yes;requeue=true\"；PO = 再加 preemption_partitions_only=yes；不能直接写 --qos=gpuplus。",
  },
  {
    title: "低利用率自动取消线",
    body: "A100 / L40S / RTX6000 < 50%，H100 / H200 < 60%，B200 < 10%。不要用 GPU 作业做纯 CPU 预处理或空转。",
  },
  {
    title: "断线恢复方式",
    body: "本插件只检查跳板机上的 ~/.ssh/cm-torch 复用通道，断线不会反复敲登录节点。断了需在跳板机上确认 VPN 在线并重新建立 ssh -fN torch（需人工过 MFA）。",
  },
];

export const ONETHING_RULES_NOTES: readonly { title: string; body: string }[] = [
  {
    title: "数据盘优先（无跨机共享）",
    body: "3 台裸机无跨机共享存储；每台已持久化挂载 /data1（7.0T Intel NVMe，3.0–3.3 GB/s）与 /data2（3.5T 三星 NVMe，2.4 GB/s），请按个人名字建目录（如 /data1/<你的名字>/），勿写满 880G 系统盘。",
  },
  {
    title: "25GbE 内网互传",
    body: "3 台位于同机房 25GbE 内网，跨机传模型/数据请走内网 rsync/scp（约 2 GB/s），远快于公网。",
  },
  {
    title: "软件环境与镜像源",
    body: "宿主机为 Ubuntu 裸机（驱动 580.196.07、CUDA 13.1、Docker，无预装 conda/PyTorch）。pypi.org 与 hf-mirror.com 可直连，huggingface.co / github.com 直连超时，建议 export HF_ENDPOINT=https://hf-mirror.com。",
  },
  {
    title: "适用场景提醒",
    body: "单卡多实例推理、模型评测、视频生成、数据清洗与单机 8 卡微调满血；4090 驱动关闭 P2P 且跨机仅单口 25GbE，不建议跨机拼 16/24 卡做重通信训练。",
  },
];
