import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { RpcOutput } from "@getpaseo/plugin";
import { useSyncExternalStore } from "react";
import { hostInfoRpc } from "../shared/contracts";
import type { PathTarget } from "./paths";

export type HostInfo = RpcOutput<typeof hostInfoRpc>;

/**
 * State shared by this installation's panels, commands and link handler. Each host's installation
 * evaluates the client bundle on its own, so this module belongs to exactly one host.
 */
let client: PluginClientContext | null = null;
let hostInfo: HostInfo | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function bindClient(next: PluginClientContext | null) {
  client = next;
}

export async function refreshHostInfo(): Promise<HostInfo | null> {
  if (!client) return null;
  try {
    hostInfo = await client.rpc(hostInfoRpc, {});
    emit();
  } catch (err) {
    console.warn("[remote-files] host info failed", err);
  }
  return hostInfo;
}

export const getHostInfo = () => hostInfo;
export function useHostInfo(): HostInfo | null {
  return useSyncExternalStore(subscribe, getHostInfo, getHostInfo);
}

/** One viewer per workspace: what it shows, and where Back and Forward go. */
export interface ViewerState {
  readonly target: PathTarget | null;
  readonly back: readonly PathTarget[];
  readonly forward: readonly PathTarget[];
  /** Bumps on every navigation, so the same file opened twice re-scrolls to its line. */
  readonly nonce: number;
}
const EMPTY: ViewerState = { target: null, back: [], forward: [], nonce: 0 };
const viewers = new Map<string, ViewerState>();

export const getViewer = (workspaceId: string) => viewers.get(workspaceId) ?? EMPTY;
export function useViewer(workspaceId: string): ViewerState {
  return useSyncExternalStore(
    subscribe,
    () => getViewer(workspaceId),
    () => getViewer(workspaceId),
  );
}

export function navigate(workspaceId: string, target: PathTarget, options?: { replace?: boolean }) {
  rememberHost(target.host);
  const prev = getViewer(workspaceId);
  const back =
    !options?.replace && prev.target ? [...prev.back, prev.target].slice(-50) : prev.back;
  viewers.set(workspaceId, { target, back, forward: [], nonce: prev.nonce + 1 });
  emit();
}

export function goBack(workspaceId: string) {
  const prev = getViewer(workspaceId);
  const target = prev.back[prev.back.length - 1];
  if (!target) return;
  viewers.set(workspaceId, {
    target,
    back: prev.back.slice(0, -1),
    forward: prev.target ? [prev.target, ...prev.forward] : prev.forward,
    nonce: prev.nonce + 1,
  });
  emit();
}

export function goForward(workspaceId: string) {
  const prev = getViewer(workspaceId);
  const [target, ...rest] = prev.forward;
  if (!target) return;
  viewers.set(workspaceId, {
    target,
    back: prev.target ? [...prev.back, prev.target] : prev.back,
    forward: rest,
    nonce: prev.nonce + 1,
  });
  emit();
}

export function openInViewer(workspaceId: string, target: PathTarget) {
  navigate(workspaceId, target);
  client?.openPanel("viewer", { workspaceId });
}

export function openExplorer(workspaceId: string) {
  client?.openPanel("explorer", { workspaceId, location: "explorer" });
}

/** The absolute path the viewer last resolved, so the tree can mark the open file. */
const resolvedPaths = new Map<string, string>();
const getResolved = (workspaceId: string) => resolvedPaths.get(workspaceId) ?? "";
export function useResolvedPath(workspaceId: string): string {
  return useSyncExternalStore(
    subscribe,
    () => getResolved(workspaceId),
    () => getResolved(workspaceId),
  );
}
export function setResolvedPath(workspaceId: string, path: string) {
  if (resolvedPaths.get(workspaceId) === path) return;
  resolvedPaths.set(workspaceId, path);
  emit();
}

/** Explorer requests: "show this folder (on this SSH host) as the tree's root". */
export interface ExplorerRequest {
  root: string;
  host: string;
  nonce: number;
}
const explorerRoots = new Map<string, ExplorerRequest>();
export const getExplorerRequest = (workspaceId: string) => explorerRoots.get(workspaceId) ?? null;
export function useExplorerRequest(workspaceId: string) {
  return useSyncExternalStore(
    subscribe,
    () => getExplorerRequest(workspaceId),
    () => getExplorerRequest(workspaceId),
  );
}
export function revealInExplorer(workspaceId: string, target: { root: string; host?: string }) {
  const prev = explorerRoots.get(workspaceId);
  explorerRoots.set(workspaceId, { root: target.root, host: target.host ?? "", nonce: (prev?.nonce ?? 0) + 1 });
  emit();
  openExplorer(workspaceId);
}

/** SSH hosts used lately, newest first, offered first in host pickers. */
let recentHosts: readonly string[] = [];
const getRecentHosts = () => recentHosts;
export function useRecentHosts(): readonly string[] {
  return useSyncExternalStore(subscribe, getRecentHosts, getRecentHosts);
}
export function rememberHost(alias: string | undefined) {
  if (!alias || recentHosts[0] === alias) return;
  recentHosts = [alias, ...recentHosts.filter((a) => a !== alias)].slice(0, 8);
  emit();
}

/** Display preferences that live only in this client. */
let wrapLines = true;
export const getWrap = () => wrapLines;
export function useWrap(): boolean {
  return useSyncExternalStore(subscribe, getWrap, getWrap);
}
export function setWrap(next: boolean) {
  wrapLines = next;
  emit();
}
