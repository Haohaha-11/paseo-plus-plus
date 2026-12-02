import type { PluginPaseoApi, WorkspaceRef } from "@getpaseo/plugin/client";
import {
  LABEL_KEEP_GOING,
  LABEL_REVIEW_LATER,
  isUserZoneId,
  type UserZone,
  type UserZoneId,
  type ZoneId,
} from "../shared/zones";

let latestUserZones: readonly UserZone[] = [];
let createZoneOpener: (() => void) | null = null;

export function setRegisteredUserZones(zones: readonly UserZone[]): void {
  latestUserZones = zones;
}

export function getRegisteredUserZones(): readonly UserZone[] {
  return latestUserZones;
}

export function registerCreateZoneOpener(opener: (() => void) | null): void {
  createZoneOpener = opener;
}

export function triggerCreateZoneModal(): boolean {
  if (!createZoneOpener) return false;
  createZoneOpener();
  return true;
}

export interface MoveWorkspaceInput {
  paseo: PluginPaseoApi;
  workspaceRef: string | WorkspaceRef;
  currentPinned: boolean;
  currentLabels: readonly string[];
  targetZone: ZoneId | "auto";
  userZones?: readonly UserZone[];
}

function getAllCustomLabels(userZones: readonly UserZone[]): string[] {
  const labels = new Set<string>([LABEL_REVIEW_LATER, LABEL_KEEP_GOING]);
  for (let i = 0; i < userZones.length; i += 1) {
    labels.add(userZones[i].name);
  }
  return [...labels];
}

/**
 * Applies native Paseo pin/label mutations for zone moves.
 * Always adds the destination tag/pin before removing old tags so a failed RPC
 * never leaves the workspace without its previous zone.
 */
export async function applyWorkspaceZoneMutation({
  paseo,
  workspaceRef,
  currentPinned,
  currentLabels,
  targetZone,
  userZones,
}: MoveWorkspaceInput): Promise<void> {
  const zones = userZones ?? latestUserZones;
  const handle = paseo.workspaces.ref(workspaceRef);
  const allCustomLabels = getAllCustomLabels(zones);

  if (targetZone === "pinned") {
    if (!currentPinned) {
      await handle.setPinned(true);
    }
    for (const label of allCustomLabels) {
      if (currentLabels.includes(label)) {
        await handle.setLabel(label, { assigned: false });
      }
    }
    return;
  }

  let targetLabel: string | null = null;
  if (targetZone === "review_later") {
    targetLabel = LABEL_REVIEW_LATER;
  } else if (targetZone === "keep_going") {
    targetLabel = LABEL_KEEP_GOING;
  } else if (isUserZoneId(targetZone)) {
    const matched = zones.find((z) => z.id === targetZone);
    if (!matched) {
      throw new Error(`Unknown custom zone: ${targetZone}`);
    }
    targetLabel = matched.name;
  }

  if (targetLabel !== null) {
    if (!currentLabels.includes(targetLabel)) {
      await handle.setLabel(targetLabel, { assigned: true });
    }
    if (currentPinned) {
      await handle.setPinned(false);
    }
    for (const label of allCustomLabels) {
      if (label !== targetLabel && currentLabels.includes(label)) {
        await handle.setLabel(label, { assigned: false });
      }
    }
    return;
  }

  // Target is a status zone or explicit "auto": clear all custom zones.
  if (currentPinned) {
    await handle.setPinned(false);
  }
  for (const label of allCustomLabels) {
    if (currentLabels.includes(label)) {
      await handle.setLabel(label, { assigned: false });
    }
  }
}

export function parseZoneArgument(
  raw: string,
  userZones?: readonly UserZone[],
): ZoneId | "auto" | null {
  const trimmed = raw.trim();
  const arg = trimmed.toLowerCase();
  if (!arg) return null;
  if (arg === "pin" || arg === "pinned" || arg === "置顶" || arg === "置顶区" || arg === "置顶去") {
    return "pinned";
  }
  if (
    arg === "later" ||
    arg === "review" ||
    arg === "review_later" ||
    arg === "待会" ||
    arg === "待会看" ||
    arg === "待会仔细看"
  ) {
    return "review_later";
  }
  if (
    arg === "continue" ||
    arg === "keep" ||
    arg === "keep_going" ||
    arg === "push" ||
    arg === "继续" ||
    arg === "继续推进"
  ) {
    return "keep_going";
  }
  if (arg === "auto" || arg === "reset" || arg === "default" || arg === "默认" || arg === "恢复") {
    return "auto";
  }

  const zones = userZones ?? latestUserZones;
  const matched = zones.find((z) => z.name.trim().toLowerCase() === arg);
  if (matched) {
    return matched.id as UserZoneId;
  }
  return null;
}
