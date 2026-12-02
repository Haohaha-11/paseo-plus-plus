import { Platform } from "react-native";
import {
  isCustomZone,
  isUserZoneId,
  isZoneId,
  type CustomZoneId,
  type UserZoneId,
  type ZoneId,
} from "../shared/zones";

interface WebRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

interface WebStyle {
  [key: string]: string;
}

interface WebNode {
  nodeType: number;
  textContent: string | null;
  parentElement: WebElement | null;
  isConnected?: boolean;
}

interface WebElement extends WebNode {
  tagName: string;
  style: WebStyle;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  isContentEditable?: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  closest(selector: string): WebElement | null;
  querySelector(selector: string): WebElement | null;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  getBoundingClientRect(): WebRect;
  appendChild<T extends WebNode>(node: T): T;
  remove(): void;
}

interface WebEvent {
  target: unknown;
  button?: number;
  clientX?: number;
  clientY?: number;
  key?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

interface WebDocument {
  body: WebElement | null;
  createElement(tagName: string): WebElement;
  querySelector(selector: string): WebElement | null;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  addEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    options?: boolean | { capture?: boolean; passive?: boolean },
  ): void;
  removeEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    options?: boolean | { capture?: boolean; passive?: boolean },
  ): void;
}

interface WebWindow {
  innerWidth?: number;
  innerHeight?: number;
  getSelection?(): { removeAllRanges?(): void } | null;
  getComputedStyle?(el: WebElement): { overflowY?: string; overflow?: string } | null;
  addEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    options?: boolean | { capture?: boolean; passive?: boolean },
  ): void;
  removeEventListener(
    type: string,
    listener: (event: WebEvent) => void,
    options?: boolean | { capture?: boolean; passive?: boolean },
  ): void;
}

interface WebGlobal {
  document?: WebDocument;
  window?: WebWindow;
  requestAnimationFrame?: (cb: () => void) => number;
  cancelAnimationFrame?: (id: number) => void;
  setTimeout: (cb: () => void, ms?: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
}

export interface DragPreviewState {
  draggingKey: string;
  sourceZone: ZoneId;
  sourceIndex: number;
  targetZone: ZoneId | null;
  targetIndex: number;
}

export interface DragDropPayload {
  workspaceKey: string;
  sourceZone: ZoneId;
  sourceIndex: number;
  targetZone: ZoneId;
  targetIndex: number;
}

export interface ZoneDragPreviewState {
  draggingZone: CustomZoneId;
  sourceIndex: number;
  targetIndex: number | null;
}

export interface ZoneDropPayload {
  zoneId: CustomZoneId;
  sourceIndex: number;
  targetIndex: number;
}

export interface GhostThemeColors {
  surface1: string;
  surface2: string;
  border: string;
  foreground: string;
  foregroundMuted: string;
  accent: string;
  accentForeground: string;
}

export interface SidebarDragControllerOptions {
  rootTestId: string;
  getRowTitle: (workspaceKey: string) => string;
  getZoneLabel: (zoneId: ZoneId) => string;
  getReleaseLabel: (zoneId: ZoneId) => string;
  getZoneReorderBadgeLabel?: () => string;
  getThemeColors: () => GhostThemeColors;
  onDragStateChange: (state: DragPreviewState | null) => void;
  onDrop: (payload: DragDropPayload) => void;
  onZoneDragStateChange?: (state: ZoneDragPreviewState | null) => void;
  onZoneDrop?: (payload: ZoneDropPayload) => void;
  onRowContextMenu?: (workspaceKey: string, sourceZone: ZoneId) => void;
  onRowDoubleClick?: (workspaceKey: string) => void;
  onZoneHeaderContextMenu?: (zoneId: UserZoneId) => void;
}

const DRAG_THRESHOLD_PX = 6;
const SCROLL_EDGE_PX = 44;
const SCROLL_MAX_STEP_PX = 14;
const ROW_PREFIX = "wsz-row::";
const ZONE_PREFIX = "wsz-zone::";
const ZONE_HEADER_PREFIX = "wsz-zone-header::";
const NODRAG_SELECTOR = '[data-testid^="wsz-nodrag"]';

function getWebGlobal(): WebGlobal | null {
  if (Platform.OS !== "web") return null;
  const g = globalThis as unknown as WebGlobal;
  if (!g.document || !g.window) return null;
  return g;
}

function isElement(node: unknown): node is WebElement {
  return Boolean(node && typeof node === "object" && (node as WebNode).nodeType === 1);
}

function isEditableElement(el: WebElement | null): boolean {
  let cur: WebElement | null = el;
  while (cur) {
    const tag = cur.tagName?.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || cur.isContentEditable) {
      return true;
    }
    const ce = cur.getAttribute("contenteditable");
    if (ce === "" || ce === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

export function makeZoneTestId(zoneId: ZoneId): string {
  return `${ZONE_PREFIX}${zoneId}`;
}

export function makeZoneHeaderTestId(zoneId: ZoneId): string {
  return `${ZONE_HEADER_PREFIX}${zoneId}`;
}

export function makeRowTestId(zoneId: ZoneId, workspaceKey: string, index: number): string {
  return `${ROW_PREFIX}${zoneId}::${encodeURIComponent(workspaceKey)}::${index}`;
}

function parseZoneTestId(testId: string | null): ZoneId | null {
  if (!testId || !testId.startsWith(ZONE_PREFIX)) return null;
  const raw = testId.slice(ZONE_PREFIX.length);
  return isZoneId(raw) ? raw : null;
}

function parseZoneHeaderTestId(testId: string | null): ZoneId | null {
  if (!testId || !testId.startsWith(ZONE_HEADER_PREFIX)) return null;
  const raw = testId.slice(ZONE_HEADER_PREFIX.length);
  return isZoneId(raw) ? raw : null;
}

function parseRowTestId(
  testId: string | null,
): { zoneId: ZoneId; workspaceKey: string; index: number } | null {
  if (!testId || !testId.startsWith(ROW_PREFIX)) return null;
  const parts = testId.slice(ROW_PREFIX.length).split("::");
  if (parts.length < 3) return null;
  const zoneRaw = parts[0];
  if (!isZoneId(zoneRaw)) return null;
  const index = Number.parseInt(parts[2], 10);
  if (Number.isNaN(index)) return null;
  try {
    return {
      zoneId: zoneRaw,
      workspaceKey: decodeURIComponent(parts[1]),
      index,
    };
  } catch {
    return null;
  }
}

function findScrollContainer(g: WebGlobal, rootEl: WebElement): WebElement | null {
  let cur: WebElement | null = rootEl;
  while (cur) {
    const style = g.window?.getComputedStyle?.(cur);
    const overflowY = style?.overflowY ?? style?.overflow ?? "";
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      cur.scrollHeight > cur.clientHeight + 2
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  if (rootEl.scrollHeight > rootEl.clientHeight + 2) {
    return rootEl;
  }
  return null;
}

function hitTestTarget(
  rootEl: WebElement,
  clientX: number,
  clientY: number,
): { targetZone: ZoneId; targetIndex: number } | null {
  const rootRect = rootEl.getBoundingClientRect();
  if (clientX < rootRect.left - 56 || clientX > rootRect.right + 56) {
    return null;
  }

  const zoneNodes = rootEl.querySelectorAll(`[data-testid^="${ZONE_PREFIX}"]`);
  const zones: Array<{ el: WebElement; zoneId: ZoneId; rect: WebRect }> = [];
  for (let i = 0; i < zoneNodes.length; i += 1) {
    const el = zoneNodes[i];
    const zoneId = parseZoneTestId(el.getAttribute("data-testid"));
    if (!zoneId) continue;
    zones.push({ el, zoneId, rect: el.getBoundingClientRect() });
  }
  if (zones.length === 0) return null;

  zones.sort((a, b) => a.rect.top - b.rect.top);

  let chosen = zones.find((z) => clientY >= z.rect.top && clientY <= z.rect.bottom) ?? null;

  if (!chosen) {
    // Allow generous hit forgiveness in gaps between zones or slightly above/below edges.
    let bestDist = Infinity;
    for (const z of zones) {
      const dist =
        clientY < z.rect.top
          ? z.rect.top - clientY
          : clientY > z.rect.bottom
            ? clientY - z.rect.bottom
            : 0;
      if (dist < bestDist) {
        bestDist = dist;
        chosen = z;
      }
    }
    if (bestDist > 40) {
      chosen = null;
    }
  }

  if (!chosen) return null;

  const rowNodes = chosen.el.querySelectorAll(`[data-testid^="${ROW_PREFIX}"]`);
  let insertIndex = 0;
  for (let i = 0; i < rowNodes.length; i += 1) {
    const rowRect = rowNodes[i].getBoundingClientRect();
    const midY = rowRect.top + rowRect.height / 2;
    if (clientY >= midY) {
      insertIndex = i + 1;
    }
  }

  return { targetZone: chosen.zoneId, targetIndex: insertIndex };
}

function getSortedCustomZoneRects(
  rootEl: WebElement,
): Array<{ el: WebElement; zoneId: CustomZoneId; rect: WebRect }> {
  const zoneNodes = rootEl.querySelectorAll(`[data-testid^="${ZONE_PREFIX}"]`);
  const zones: Array<{ el: WebElement; zoneId: CustomZoneId; rect: WebRect }> = [];
  for (let i = 0; i < zoneNodes.length; i += 1) {
    const el = zoneNodes[i];
    const zoneId = parseZoneTestId(el.getAttribute("data-testid"));
    if (!zoneId || !isCustomZone(zoneId)) continue;
    zones.push({ el, zoneId, rect: el.getBoundingClientRect() });
  }
  zones.sort((a, b) => a.rect.top - b.rect.top);
  return zones;
}

function hitTestCustomZoneIndex(
  rootEl: WebElement,
  clientX: number,
  clientY: number,
): number | null {
  const rootRect = rootEl.getBoundingClientRect();
  if (clientX < rootRect.left - 56 || clientX > rootRect.right + 56) {
    return null;
  }
  const zones = getSortedCustomZoneRects(rootEl);
  if (zones.length === 0) return null;

  let insertIndex = 0;
  for (let i = 0; i < zones.length; i += 1) {
    const midY = zones[i].rect.top + zones[i].rect.height / 2;
    if (clientY >= midY) {
      insertIndex = i + 1;
    }
  }
  return insertIndex;
}

interface BaseDragSession {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  dragging: boolean;
  ghostEl: WebElement | null;
  ghostBadgeEl: WebElement | null;
  prevBodyUserSelect: string;
  prevBodyCursor: string;
  scrollRafId: number | null;
}

interface WorkspaceDragSession extends BaseDragSession {
  kind: "workspace";
  workspaceKey: string;
  sourceZone: ZoneId;
  sourceIndex: number;
  targetZone: ZoneId | null;
  targetIndex: number;
}

interface ZoneDragSession extends BaseDragSession {
  kind: "zone";
  draggingZone: CustomZoneId;
  sourceIndex: number;
  targetIndex: number | null;
}

type ActiveDragSession = WorkspaceDragSession | ZoneDragSession;

export function attachSidebarDragController(
  options: SidebarDragControllerOptions,
): () => void {
  const g = getWebGlobal();
  const doc = g?.document;
  const win = g?.window;
  if (!g || !doc || !win) return () => {};

  let activeSession: ActiveDragSession | null = null;

  let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;
  let suppressClickHandler: ((e: WebEvent) => void) | null = null;

  const clearClickSuppression = () => {
    if (suppressClickTimer !== null) {
      g.clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
    if (suppressClickHandler) {
      win.removeEventListener("click", suppressClickHandler, true);
      suppressClickHandler = null;
    }
  };

  const armClickSuppression = () => {
    clearClickSuppression();
    suppressClickHandler = (event: WebEvent) => {
      event.preventDefault();
      event.stopPropagation();
      clearClickSuppression();
    };
    win.addEventListener("click", suppressClickHandler, true);
    suppressClickTimer = g.setTimeout(clearClickSuppression, 260);
  };

  const getRoot = (): WebElement | null =>
    doc.querySelector(`[data-testid="${options.rootTestId}"]`);

  const createGhost = (title: string): { ghostEl: WebElement; ghostBadgeEl: WebElement } => {
    const colors = options.getThemeColors();
    const ghostEl = doc.createElement("div");
    Object.assign(ghostEl.style, {
      position: "fixed",
      top: "0px",
      left: "0px",
      zIndex: "2147483647",
      pointerEvents: "none",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      maxWidth: "250px",
      padding: "7px 11px",
      borderRadius: "10px",
      backgroundColor: colors.surface1,
      color: colors.foreground,
      border: `1.5px solid ${colors.accent}`,
      boxShadow: "0 12px 28px rgba(0, 0, 0, 0.22)",
      fontSize: "12px",
      fontWeight: "600",
      lineHeight: "16px",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      opacity: "0.96",
      willChange: "transform",
    });

    const titleSpan = doc.createElement("span");
    titleSpan.textContent = title;
    Object.assign(titleSpan.style, {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      flex: "1",
      minWidth: "0",
    });

    const ghostBadgeEl = doc.createElement("span");
    Object.assign(ghostBadgeEl.style, {
      flexShrink: "0",
      padding: "2px 6px",
      borderRadius: "6px",
      backgroundColor: colors.accent,
      color: colors.accentForeground,
      fontSize: "10.5px",
      fontWeight: "600",
      whiteSpace: "nowrap",
      display: "none",
    });

    ghostEl.appendChild(titleSpan);
    ghostEl.appendChild(ghostBadgeEl);
    doc.body?.appendChild(ghostEl);
    return { ghostEl, ghostBadgeEl };
  };

  const positionGhost = (ghostEl: WebElement, x: number, y: number) => {
    const maxX = (win.innerWidth ?? 1200) - 260;
    const maxY = (win.innerHeight ?? 800) - 48;
    const left = Math.max(8, Math.min(x + 14, maxX));
    const top = Math.max(8, Math.min(y + 12, maxY));
    ghostEl.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  };

  const updateHit = (clientX: number, clientY: number) => {
    if (!activeSession || !activeSession.dragging) return;
    const rootEl = getRoot();
    if (!rootEl) return;

    if (activeSession.kind === "zone") {
      const nextIndex = hitTestCustomZoneIndex(rootEl, clientX, clientY);
      if (nextIndex !== activeSession.targetIndex) {
        activeSession.targetIndex = nextIndex;
        if (activeSession.ghostBadgeEl) {
          if (nextIndex !== null) {
            const label = options.getZoneReorderBadgeLabel?.();
            if (label) {
              activeSession.ghostBadgeEl.textContent = label;
              activeSession.ghostBadgeEl.style.display = "inline-block";
            }
          } else {
            activeSession.ghostBadgeEl.style.display = "none";
          }
        }
        options.onZoneDragStateChange?.({
          draggingZone: activeSession.draggingZone,
          sourceIndex: activeSession.sourceIndex,
          targetIndex: nextIndex,
        });
      }
      return;
    }

    const hit = hitTestTarget(rootEl, clientX, clientY);
    const nextZone = hit?.targetZone ?? null;
    const nextIndex = hit?.targetIndex ?? 0;

    if (
      nextZone !== activeSession.targetZone ||
      nextIndex !== activeSession.targetIndex
    ) {
      activeSession.targetZone = nextZone;
      activeSession.targetIndex = nextIndex;

      if (activeSession.ghostBadgeEl) {
        if (nextZone) {
          activeSession.ghostBadgeEl.textContent = `→ ${options.getZoneLabel(nextZone)}`;
          activeSession.ghostBadgeEl.style.display = "inline-block";
        } else {
          activeSession.ghostBadgeEl.style.display = "none";
        }
      }

      options.onDragStateChange({
        draggingKey: activeSession.workspaceKey,
        sourceZone: activeSession.sourceZone,
        sourceIndex: activeSession.sourceIndex,
        targetZone: nextZone,
        targetIndex: nextIndex,
      });
    }
  };

  const stopAutoScroll = () => {
    if (activeSession?.scrollRafId != null) {
      g.cancelAnimationFrame?.(activeSession.scrollRafId);
      activeSession.scrollRafId = null;
    }
  };

  const tickAutoScroll = () => {
    if (!activeSession || !activeSession.dragging) return;
    const rootEl = getRoot();
    if (rootEl) {
      const scroller = findScrollContainer(g, rootEl);
      if (scroller) {
        const rect = scroller.getBoundingClientRect();
        const y = activeSession.lastY;
        let delta = 0;
        if (y < rect.top + SCROLL_EDGE_PX) {
          const ratio = Math.min(1, (rect.top + SCROLL_EDGE_PX - y) / SCROLL_EDGE_PX);
          delta = -Math.ceil(ratio * SCROLL_MAX_STEP_PX);
        } else if (y > rect.bottom - SCROLL_EDGE_PX) {
          const ratio = Math.min(1, (y - (rect.bottom - SCROLL_EDGE_PX)) / SCROLL_EDGE_PX);
          delta = Math.ceil(ratio * SCROLL_MAX_STEP_PX);
        }
        if (delta !== 0) {
          scroller.scrollTop += delta;
          updateHit(activeSession.lastX, activeSession.lastY);
        }
      }
    }
    if (g.requestAnimationFrame) {
      activeSession.scrollRafId = g.requestAnimationFrame(tickAutoScroll);
    }
  };

  const cleanupSession = (commitDrop: boolean) => {
    const session = activeSession;
    if (!session) return;
    activeSession = null;

    win.removeEventListener("pointermove", onPointerMove, true);
    win.removeEventListener("pointerup", onPointerUp, true);
    win.removeEventListener("pointercancel", onPointerCancel, true);
    win.removeEventListener("keydown", onKeyDown, true);
    win.removeEventListener("blur", onWindowBlur);

    if (session.scrollRafId != null) {
      g.cancelAnimationFrame?.(session.scrollRafId);
    }
    if (session.ghostEl?.isConnected) {
      session.ghostEl.remove();
    }

    if (session.dragging) {
      if (doc.body) {
        doc.body.style.userSelect = session.prevBodyUserSelect;
        doc.body.style.cursor = session.prevBodyCursor;
      }
      armClickSuppression();

      if (session.kind === "zone") {
        options.onZoneDragStateChange?.(null);
        if (commitDrop && session.targetIndex !== null) {
          options.onZoneDrop?.({
            zoneId: session.draggingZone,
            sourceIndex: session.sourceIndex,
            targetIndex: session.targetIndex,
          });
        }
      } else {
        options.onDragStateChange(null);
        if (commitDrop && session.targetZone) {
          options.onDrop({
            workspaceKey: session.workspaceKey,
            sourceZone: session.sourceZone,
            sourceIndex: session.sourceIndex,
            targetZone: session.targetZone,
            targetIndex: session.targetIndex,
          });
        }
      }
    }
  };

  const onPointerMove = (event: WebEvent) => {
    if (!activeSession) return;
    const x = event.clientX ?? activeSession.lastX;
    const y = event.clientY ?? activeSession.lastY;
    activeSession.lastX = x;
    activeSession.lastY = y;

    if (!activeSession.dragging) {
      const dist = Math.hypot(x - activeSession.startX, y - activeSession.startY);
      if (dist < DRAG_THRESHOLD_PX) return;

      activeSession.dragging = true;
      win.getSelection?.()?.removeAllRanges?.();

      if (doc.body) {
        activeSession.prevBodyUserSelect = doc.body.style.userSelect ?? "";
        activeSession.prevBodyCursor = doc.body.style.cursor ?? "";
        doc.body.style.userSelect = "none";
        doc.body.style.cursor = "grabbing";
      }

      if (activeSession.kind === "zone") {
        const title = options.getZoneLabel(activeSession.draggingZone);
        const { ghostEl, ghostBadgeEl } = createGhost(title);
        const badgeLabel = options.getZoneReorderBadgeLabel?.();
        if (badgeLabel) {
          ghostBadgeEl.textContent = badgeLabel;
          ghostBadgeEl.style.display = "inline-block";
        }
        activeSession.ghostEl = ghostEl;
        activeSession.ghostBadgeEl = ghostBadgeEl;

        options.onZoneDragStateChange?.({
          draggingZone: activeSession.draggingZone,
          sourceIndex: activeSession.sourceIndex,
          targetIndex: activeSession.sourceIndex,
        });
      } else {
        const title = options.getRowTitle(activeSession.workspaceKey);
        const { ghostEl, ghostBadgeEl } = createGhost(title);
        activeSession.ghostEl = ghostEl;
        activeSession.ghostBadgeEl = ghostBadgeEl;

        options.onDragStateChange({
          draggingKey: activeSession.workspaceKey,
          sourceZone: activeSession.sourceZone,
          sourceIndex: activeSession.sourceIndex,
          targetZone: activeSession.sourceZone,
          targetIndex: activeSession.sourceIndex,
        });
      }

      if (g.requestAnimationFrame) {
        activeSession.scrollRafId = g.requestAnimationFrame(tickAutoScroll);
      }
    }

    event.preventDefault();
    if (activeSession.ghostEl) {
      positionGhost(activeSession.ghostEl, x, y);
    }
    updateHit(x, y);
  };

  const onPointerUp = () => {
    stopAutoScroll();
    cleanupSession(true);
  };

  const onPointerCancel = () => {
    stopAutoScroll();
    cleanupSession(false);
  };

  const onWindowBlur = () => {
    stopAutoScroll();
    cleanupSession(false);
  };

  const onKeyDown = (event: WebEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      stopAutoScroll();
      cleanupSession(false);
    }
  };

  const onPointerDown = (event: WebEvent) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!isElement(event.target)) return;
    if (isEditableElement(event.target)) return;
    if (event.target.closest(NODRAG_SELECTOR)) return;

    const rootEl = getRoot();
    if (!rootEl) return;
    const targetRoot = event.target.closest(`[data-testid="${options.rootTestId}"]`);
    if (!targetRoot) return;

    const rowEl = event.target.closest(`[data-testid^="${ROW_PREFIX}"]`);
    const x = event.clientX ?? 0;
    const y = event.clientY ?? 0;

    if (rowEl) {
      const parsed = parseRowTestId(rowEl.getAttribute("data-testid"));
      if (!parsed) return;

      cleanupSession(false);

      activeSession = {
        kind: "workspace",
        workspaceKey: parsed.workspaceKey,
        sourceZone: parsed.zoneId,
        sourceIndex: parsed.index,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        dragging: false,
        targetZone: null,
        targetIndex: parsed.index,
        ghostEl: null,
        ghostBadgeEl: null,
        prevBodyUserSelect: "",
        prevBodyCursor: "",
        scrollRafId: null,
      };
    } else if (options.onZoneDrop) {
      const headerEl = event.target.closest(`[data-testid^="${ZONE_HEADER_PREFIX}"]`);
      if (!headerEl) return;
      const zoneId = parseZoneHeaderTestId(headerEl.getAttribute("data-testid"));
      if (!zoneId || !isCustomZone(zoneId)) return;

      const customZones = getSortedCustomZoneRects(rootEl);
      const sourceIndex = customZones.findIndex((z) => z.zoneId === zoneId);
      if (sourceIndex < 0) return;

      cleanupSession(false);

      activeSession = {
        kind: "zone",
        draggingZone: zoneId,
        sourceIndex,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        dragging: false,
        targetIndex: sourceIndex,
        ghostEl: null,
        ghostBadgeEl: null,
        prevBodyUserSelect: "",
        prevBodyCursor: "",
        scrollRafId: null,
      };
    } else {
      return;
    }

    win.addEventListener("pointermove", onPointerMove, true);
    win.addEventListener("pointerup", onPointerUp, true);
    win.addEventListener("pointercancel", onPointerCancel, true);
    win.addEventListener("keydown", onKeyDown, true);
    win.addEventListener("blur", onWindowBlur);
  };

  const onContextMenu = (event: WebEvent) => {
    if (!options.onRowContextMenu && !options.onZoneHeaderContextMenu) return;
    if (!isElement(event.target)) return;
    if (isEditableElement(event.target)) return;
    if (!event.target.closest(`[data-testid="${options.rootTestId}"]`)) return;

    if (options.onRowContextMenu) {
      const rowEl = event.target.closest(`[data-testid^="${ROW_PREFIX}"]`);
      if (rowEl) {
        const parsed = parseRowTestId(rowEl.getAttribute("data-testid"));
        if (parsed) {
          event.preventDefault();
          event.stopPropagation();
          options.onRowContextMenu(parsed.workspaceKey, parsed.zoneId);
          return;
        }
      }
    }

    if (options.onZoneHeaderContextMenu) {
      const headerEl = event.target.closest(`[data-testid^="${ZONE_HEADER_PREFIX}"]`);
      if (headerEl) {
        const zoneId = parseZoneHeaderTestId(headerEl.getAttribute("data-testid"));
        if (zoneId && isUserZoneId(zoneId)) {
          event.preventDefault();
          event.stopPropagation();
          options.onZoneHeaderContextMenu(zoneId);
        }
      }
    }
  };

  const onDoubleClick = (event: WebEvent) => {
    if (!options.onRowDoubleClick) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!isElement(event.target)) return;
    if (isEditableElement(event.target)) return;
    if (event.target.closest(NODRAG_SELECTOR)) return;
    if (!event.target.closest(`[data-testid="${options.rootTestId}"]`)) return;

    const rowEl = event.target.closest(`[data-testid^="${ROW_PREFIX}"]`);
    if (!rowEl) return;
    const parsed = parseRowTestId(rowEl.getAttribute("data-testid"));
    if (!parsed) return;

    event.preventDefault();
    event.stopPropagation();
    win.getSelection?.()?.removeAllRanges?.();
    options.onRowDoubleClick(parsed.workspaceKey);
  };

  doc.addEventListener("pointerdown", onPointerDown, false);
  doc.addEventListener("contextmenu", onContextMenu, false);
  doc.addEventListener("dblclick", onDoubleClick, true);

  return () => {
    cleanupSession(false);
    clearClickSuppression();
    doc.removeEventListener("pointerdown", onPointerDown, false);
    doc.removeEventListener("contextmenu", onContextMenu, false);
    doc.removeEventListener("dblclick", onDoubleClick, true);
  };
}
