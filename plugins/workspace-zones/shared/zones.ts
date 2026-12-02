import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const LABEL_REVIEW_LATER = "待会仔细看";
export const LABEL_KEEP_GOING = "继续推进";

export const USER_ZONE_PREFIX = "user:";

export const CUSTOM_ZONE_IDS = ["pinned", "review_later", "keep_going"] as const;
export const STATUS_ZONE_IDS = ["needs_input", "failed", "attention", "running", "done"] as const;
export const ALL_ZONE_IDS = [...CUSTOM_ZONE_IDS, ...STATUS_ZONE_IDS] as const;

export type BuiltinCustomZoneId = (typeof CUSTOM_ZONE_IDS)[number];
export type CustomZoneId = BuiltinCustomZoneId | UserZoneId;
export type StatusZoneId = (typeof STATUS_ZONE_IDS)[number];
export type BuiltinZoneId = BuiltinCustomZoneId | StatusZoneId;
export type UserZoneId = `${typeof USER_ZONE_PREFIX}${string}`;
export type ZoneId = BuiltinZoneId | UserZoneId;

export const USER_ZONE_ICONS = [
  "Folder",
  "Tag",
  "Star",
  "Flag",
  "Flame",
  "Sparkles",
  "Rocket",
  "Layers",
  "Briefcase",
  "BookOpen",
  "Code",
  "Target",
] as const;

export const USER_ZONE_COLORS = [
  "#0D9488",
  "#2563EB",
  "#7C3AED",
  "#DB2777",
  "#EA580C",
  "#CA8A04",
  "#16A34A",
  "#DC2626",
  "#4F46E5",
  "#64748B",
] as const;

export const UserZoneSchema = z.object({
  id: z
    .string()
    .refine((v) => v.startsWith(USER_ZONE_PREFIX) && v.length > USER_ZONE_PREFIX.length && !v.includes("::")),
  name: z.string().trim().min(1).max(40),
  icon: z.string().default("Folder"),
  color: z.string().default("#0D9488"),
});

export type UserZone = z.infer<typeof UserZoneSchema>;

export const StatusOverrideSchema = z.object({
  zone: z.enum(STATUS_ZONE_IDS),
  baseIndicator: z.string(),
  baseStatusEnteredAt: z.string().nullable(),
});

export type StatusOverride = z.infer<typeof StatusOverrideSchema>;

export const WorkspaceZonesSettingsSchema = z.object({
  collapsed: z.array(z.string()).default([]),
  zoneOrder: z.record(z.string(), z.array(z.string())).default({}),
  customZoneOrder: z.array(z.string()).default([]),
  statusOverrides: z.record(z.string(), StatusOverrideSchema).default({}),
  hostFilter: z.string().nullable().default(null),
  userZones: z.array(UserZoneSchema).default([]),
});

export type WorkspaceZonesSettings = z.infer<typeof WorkspaceZonesSettingsSchema>;

export const DEFAULT_ZONE_SETTINGS: WorkspaceZonesSettings = {
  collapsed: [],
  zoneOrder: {},
  customZoneOrder: [],
  statusOverrides: {},
  hostFilter: null,
  userZones: [],
};

export const zoneSettings = defineSettings({
  id: "workspace-zones",
  scope: "device",
  version: 1,
  schema: WorkspaceZonesSettingsSchema,
});

export function isUserZoneId(value: string): value is UserZoneId {
  return (
    value.startsWith(USER_ZONE_PREFIX) &&
    value.length > USER_ZONE_PREFIX.length &&
    !value.includes("::")
  );
}

export function isBuiltinZoneId(value: string): value is BuiltinZoneId {
  return (ALL_ZONE_IDS as readonly string[]).includes(value);
}

export function isZoneId(value: string): value is ZoneId {
  return isBuiltinZoneId(value) || isUserZoneId(value);
}

export function isBuiltinCustomZone(zone: ZoneId): zone is BuiltinCustomZoneId {
  return (CUSTOM_ZONE_IDS as readonly string[]).includes(zone);
}

export function isCustomZone(zone: ZoneId): zone is CustomZoneId {
  return isBuiltinCustomZone(zone) || isUserZoneId(zone);
}

export function isStatusZone(zone: ZoneId): zone is StatusZoneId {
  return (STATUS_ZONE_IDS as readonly string[]).includes(zone);
}

export function createUserZoneId(): UserZoneId {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${USER_ZONE_PREFIX}${Date.now().toString(36)}_${rand}`;
}

const RESERVED_ZONE_NAMES = new Set([
  "置顶",
  "置顶区",
  "待会仔细看",
  "继续推进",
  "默认",
  "恢复",
  "pinned",
  "pin",
  "review later",
  "keep going",
  "auto",
  "default",
  "needs input",
  "failed",
  "ready for review",
  "running",
  "done",
  "需要输入",
  "失败",
  "待查看",
  "运行中",
  "已完成",
]);

export function isReservedZoneName(name: string): boolean {
  return RESERVED_ZONE_NAMES.has(name.trim().toLowerCase());
}

export function hexToSoftFill(hex: string, alpha = 0.09): string {
  const cleaned = hex.replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(13, 148, 136, ${alpha})`;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ZoneWorkspaceLike {
  readonly ref: { readonly key: string };
  readonly pinnedAt: string | null;
  readonly labels: readonly string[];
  readonly indicator: StatusZoneId;
  readonly statusEnteredAt: string | null;
  readonly lastPromptAt: string | null;
  readonly createdAt: string | null;
}

export function resolveNativeZone(
  workspace: ZoneWorkspaceLike,
  statusOverrides: Readonly<Record<string, StatusOverride>>,
  userZones: readonly UserZone[] = [],
): ZoneId {
  if (workspace.pinnedAt) return "pinned";
  if (workspace.labels.includes(LABEL_REVIEW_LATER)) return "review_later";
  if (workspace.labels.includes(LABEL_KEEP_GOING)) return "keep_going";

  for (let i = 0; i < userZones.length; i += 1) {
    const uz = userZones[i];
    if (workspace.labels.includes(uz.name)) {
      return uz.id as UserZoneId;
    }
  }

  const override = statusOverrides[workspace.ref.key];
  if (
    override &&
    override.baseIndicator === workspace.indicator &&
    override.baseStatusEnteredAt === (workspace.statusEnteredAt ?? null)
  ) {
    return override.zone;
  }

  return workspace.indicator;
}

export function resolveWorkspaceZone(
  workspace: ZoneWorkspaceLike,
  statusOverrides: Readonly<Record<string, StatusOverride>>,
  pendingOverrides: Readonly<Record<string, ZoneId>>,
  userZones: readonly UserZone[] = [],
): ZoneId {
  const pending = pendingOverrides[workspace.ref.key];
  if (pending) return pending;
  return resolveNativeZone(workspace, statusOverrides, userZones);
}

export function workspaceActivityMs(workspace: {
  readonly lastPromptAt: string | null;
  readonly statusEnteredAt: string | null;
  readonly createdAt: string | null;
  readonly pinnedAt: string | null;
}): number {
  const iso =
    workspace.lastPromptAt ??
    workspace.statusEnteredAt ??
    workspace.createdAt ??
    workspace.pinnedAt;
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortWorkspacesInZone<
  T extends {
    readonly ref: { readonly key: string };
    readonly lastPromptAt: string | null;
    readonly statusEnteredAt: string | null;
    readonly createdAt: string | null;
    readonly pinnedAt: string | null;
  },
>(items: readonly T[], manualOrder: readonly string[] | undefined): T[] {
  const orderMap = new Map<string, number>();
  if (manualOrder) {
    for (let i = 0; i < manualOrder.length; i += 1) {
      orderMap.set(manualOrder[i], i);
    }
  }
  return [...items].sort((a, b) => {
    const ai = orderMap.get(a.ref.key);
    const bi = orderMap.get(b.ref.key);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return workspaceActivityMs(b) - workspaceActivityMs(a);
  });
}

export function applyZoneOrderMove(
  prevOrder: Readonly<Record<string, readonly string[]>>,
  workspaceKey: string,
  sourceZone: ZoneId,
  targetZone: ZoneId,
  targetIndex: number,
  currentTargetKeys: readonly string[],
): Record<string, string[]> {
  const next: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(prevOrder)) {
    next[key] = list.filter((item) => item !== workspaceKey);
  }

  const baseTarget = currentTargetKeys.filter((item) => item !== workspaceKey);
  const clamped = Math.max(0, Math.min(targetIndex, baseTarget.length));
  baseTarget.splice(clamped, 0, workspaceKey);
  next[targetZone] = baseTarget;

  if (sourceZone !== targetZone && next[sourceZone]?.length === 0) {
    delete next[sourceZone];
  }
  return next;
}

export function resolveCustomZoneOrder(
  savedOrder: readonly string[] | undefined,
  userZones: readonly UserZone[],
): CustomZoneId[] {
  const available: CustomZoneId[] = [
    ...CUSTOM_ZONE_IDS,
    ...userZones.map((z) => z.id as UserZoneId),
  ];
  if (!savedOrder || savedOrder.length === 0) return available;

  const availableSet = new Set<string>(available);
  const seen = new Set<string>();
  const ordered: CustomZoneId[] = [];
  for (let i = 0; i < savedOrder.length; i += 1) {
    const id = savedOrder[i];
    if (availableSet.has(id) && !seen.has(id)) {
      seen.add(id);
      ordered.push(id as CustomZoneId);
    }
  }
  for (let i = 0; i < available.length; i += 1) {
    const id = available[i];
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  return ordered;
}

export function applyCustomZoneReorder(
  currentOrder: readonly CustomZoneId[],
  sourceZoneId: CustomZoneId,
  targetIndex: number,
): CustomZoneId[] {
  const sourceIndex = currentOrder.indexOf(sourceZoneId);
  if (sourceIndex < 0) return [...currentOrder];
  if (targetIndex === sourceIndex || targetIndex === sourceIndex + 1) {
    return [...currentOrder];
  }
  const next = [...currentOrder];
  next.splice(sourceIndex, 1);
  const adjusted = targetIndex > sourceIndex ? targetIndex - 1 : targetIndex;
  const clamped = Math.max(0, Math.min(adjusted, next.length));
  next.splice(clamped, 0, sourceZoneId);
  return next;
}

export function formatRelativeTime(iso: string | null, isZh: boolean): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return isZh ? "now" : "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth}mo`;
}

const BADGE_PALETTE = [
  "#2F855A",
  "#2B6CB0",
  "#6B46C1",
  "#B7791F",
  "#C05621",
  "#2C7A7B",
  "#9B2C2C",
  "#4C51BF",
];

export function getProjectBadgeColor(projectName: string): string {
  let hash = 0;
  for (let i = 0; i < projectName.length; i += 1) {
    hash = (hash * 31 + projectName.charCodeAt(i)) >>> 0;
  }
  return BADGE_PALETTE[hash % BADGE_PALETTE.length];
}

export function getProjectInitial(projectName: string): string {
  const trimmed = projectName.trim();
  if (!trimmed) return "W";
  return trimmed.charAt(0).toUpperCase();
}
