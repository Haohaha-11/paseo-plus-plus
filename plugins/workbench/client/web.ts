import { openExternalUrl } from "@getpaseo/plugin/client";
import { Platform } from "react-native";

// This plugin typechecks without the DOM library; declare only what this module touches.
interface WebStyle {
  [key: string]: string;
}
interface WebElement {
  style: WebStyle;
  textContent: string | null;
  type?: string;
  closest(selector: string): WebElement | null;
  contains?(node: unknown): boolean;
  appendChild<T>(node: T): T;
  remove(): void;
  addEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
  getBoundingClientRect(): { width: number; height: number };
}
interface WebEvent {
  target: unknown;
  button?: number;
  clientX?: number;
  clientY?: number;
  key?: string;
  preventDefault(): void;
  stopPropagation(): void;
}
interface WebStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
interface PaseoDesktopBridge {
  window?: {
    openNew?: (options?: { pendingOpenProjectPath?: string | null }) => Promise<unknown>;
  };
}
interface WebWindow {
  innerWidth?: number;
  innerHeight?: number;
  location?: { href?: string };
  localStorage?: WebStorage;
  paseoDesktop?: PaseoDesktopBridge;
  __haoceanlabWindowId?: string;
  open?(url?: string, target?: string, features?: string): unknown;
  addEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
}
interface WebDocument {
  body: WebElement | null;
  head: { appendChild(node: unknown): void };
  getElementById(id: string): unknown;
  createElement(tag: "link"): { id: string; rel: string; href: string };
  createElement(tag: "style"): { id: string; textContent: string };
  createElement(tag: string): WebElement;
  addEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, options?: boolean): void;
}

const g = globalThis as unknown as { document?: WebDocument; window?: WebWindow };

const HANDOFF_KEY = "haoceanlab:open-screen-new-window";
const HANDOFF_TTL_MS = 20_000;
const SIDEBAR_ITEM_SELECTOR = '[data-testid="plugin-sidebar-haoceanlab-home"]';

function getWindowId(): string {
  const win = g.window;
  if (!win) return "";
  if (!win.__haoceanlabWindowId) {
    win.__haoceanlabWindowId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
  return win.__haoceanlabWindowId;
}

/** On desktop and web, loads the workbench's display and handwriting fonts from the Mac. */
export function loadWorkbenchFonts(baseUrl: string) {
  const doc = g.document;
  if (Platform.OS !== "web" || !baseUrl || !doc) return;
  const id = "haoceanlab-fonts";
  if (doc.getElementById(id)) return;
  const link = doc.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `${baseUrl}/fonts/workbench.css`;
  doc.head.appendChild(link);
}

/** Font families to use: the web app's faces on desktop, system faces on phones. */
export const FONTS =
  Platform.OS === "web"
    ? {
        display: "Outfit, 'PingFang SC', 'Microsoft YaHei', sans-serif",
        hand: "'Long Cang', 'KaiTi', cursive",
        /** English handwriting for section titles. */
        script: "Caveat, 'Segoe Print', 'Long Cang', cursive",
        /** Classical quotes beside the titles. */
        quote: "'LXGW WenKai', 'Kaiti SC', 'STKaiti', 'KaiTi', serif",
      }
    : { display: undefined, hand: undefined, script: undefined, quote: undefined };

/** Opens a page of the Haoceanlab web app (for modules that have no in-app page yet). */
export function openWebPath(baseUrl: string, path: string) {
  if (baseUrl) void openExternalUrl(`${baseUrl}${path}`);
}

/** Opens 我的工作台 in a new Paseo desktop window (or new browser tab on web). */
export async function openWorkbenchInNewWindow(params?: Record<string, string>): Promise<boolean> {
  const win = g.window;
  if (Platform.OS !== "web" || !win) return false;
  const payload = JSON.stringify({
    screenId: "home",
    params: params ?? {},
    ts: Date.now(),
    fromWindowId: getWindowId(),
  });
  try {
    win.localStorage?.setItem(HANDOFF_KEY, payload);
  } catch {
    // storage unavailable; still open window
  }
  const openNew = win.paseoDesktop?.window?.openNew;
  if (typeof openNew === "function") {
    try {
      await openNew({});
      return true;
    } catch (err) {
      try {
        win.localStorage?.removeItem(HANDOFF_KEY);
      } catch {
        // ignore
      }
      console.warn("[haoceanlab] openNew window failed", err);
      return false;
    }
  }
  if (typeof win.open === "function") {
    win.open(win.location?.href ?? "/", "_blank");
    return true;
  }
  return false;
}

/** Consumes a pending new-window handoff written by a different Paseo window. */
export function consumeNewWindowHandoff(): { screenId: string; params: Record<string, string> } | null {
  const win = g.window;
  if (Platform.OS !== "web" || !win?.localStorage) return null;
  let raw: string | null = null;
  try {
    raw = win.localStorage.getItem(HANDOFF_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      screenId?: unknown;
      params?: unknown;
      ts?: unknown;
      fromWindowId?: unknown;
    };
    const ts = typeof parsed.ts === "number" ? parsed.ts : 0;
    if (!ts || Date.now() - ts > HANDOFF_TTL_MS) {
      win.localStorage.removeItem(HANDOFF_KEY);
      return null;
    }
    if (typeof parsed.fromWindowId === "string" && parsed.fromWindowId === getWindowId()) {
      return null;
    }
    win.localStorage.removeItem(HANDOFF_KEY);
    const params: Record<string, string> = {};
    if (parsed.params && typeof parsed.params === "object") {
      for (const [k, v] of Object.entries(parsed.params as Record<string, unknown>)) {
        if (typeof v === "string") params[k] = v;
      }
    }
    return {
      screenId: typeof parsed.screenId === "string" && parsed.screenId ? parsed.screenId : "home",
      params,
    };
  } catch {
    try {
      win.localStorage.removeItem(HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export interface ContextMenuThemeColors {
  surface1: string;
  surface2: string;
  border: string;
  foreground: string;
  foregroundMuted: string;
}

export interface SidebarContextMenuOptions {
  getThemeColors: () => ContextMenuThemeColors;
  getBaseUrl: () => string;
  onOpenHere: () => void;
  onOpenNewWindow: () => void;
  onOpenInBrowser: (baseUrl: string) => void;
}

/** Attaches a right-click context menu (and middle-click shortcut) to the sidebar item on web/desktop. */
export function attachSidebarContextMenu(options: SidebarContextMenuOptions): () => void {
  const doc = g.document;
  const win = g.window;
  if (Platform.OS !== "web" || !doc || !win) return () => {};

  let menuEl: WebElement | null = null;

  const closeMenu = () => {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    win.removeEventListener("pointerdown", onOutsidePointer, true);
    win.removeEventListener("keydown", onKeyDown, true);
    win.removeEventListener("blur", closeMenu);
    win.removeEventListener("scroll", closeMenu, true);
  };

  const onOutsidePointer = (event: WebEvent) => {
    if (menuEl && menuEl.contains?.(event.target)) return;
    closeMenu();
  };

  const onKeyDown = (event: WebEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
    }
  };

  const matchesItem = (target: unknown): boolean => {
    const el = target as Partial<WebElement> | null;
    return Boolean(el && typeof el.closest === "function" && el.closest(SIDEBAR_ITEM_SELECTOR));
  };

  const showMenu = (x: number, y: number) => {
    closeMenu();
    if (!doc.body) return;
    const colors = options.getThemeColors();
    const baseUrl = options.getBaseUrl().replace(/\/+$/, "");

    const container = doc.createElement("div");
    Object.assign(container.style, {
      position: "fixed",
      left: `${Math.round(x)}px`,
      top: `${Math.round(y)}px`,
      zIndex: "2147483647",
      minWidth: "176px",
      padding: "4px",
      borderRadius: "10px",
      backgroundColor: colors.surface1,
      border: `1px solid ${colors.border}`,
      boxShadow: "0 12px 32px rgba(0, 0, 0, 0.28)",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif",
    });

    const addItem = (label: string, onClick: () => void) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.textContent = label;
      Object.assign(btn.style, {
        display: "flex",
        alignItems: "center",
        width: "100%",
        padding: "7px 10px",
        border: "none",
        borderRadius: "6px",
        backgroundColor: "transparent",
        color: colors.foreground,
        fontSize: "12.5px",
        fontWeight: "500",
        lineHeight: "16px",
        textAlign: "left",
        cursor: "pointer",
        whiteSpace: "nowrap",
      });
      btn.addEventListener("mouseenter", () => {
        btn.style.backgroundColor = colors.surface2;
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.backgroundColor = "transparent";
      });
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        onClick();
      });
      container.appendChild(btn);
    };

    addItem("在新窗口打开", () => options.onOpenNewWindow());
    addItem("在当前窗口打开", () => options.onOpenHere());

    if (baseUrl) {
      const sep = doc.createElement("div");
      Object.assign(sep.style, {
        height: "1px",
        margin: "3px 6px",
        backgroundColor: colors.border,
      });
      container.appendChild(sep);
      addItem("在浏览器打开网页版", () => options.onOpenInBrowser(baseUrl));
    }

    doc.body.appendChild(container);
    const rect = container.getBoundingClientRect();
    const maxX = Math.max(8, (win.innerWidth ?? 1200) - rect.width - 8);
    const maxY = Math.max(8, (win.innerHeight ?? 800) - rect.height - 8);
    container.style.left = `${Math.round(Math.max(8, Math.min(x, maxX)))}px`;
    container.style.top = `${Math.round(Math.max(8, Math.min(y, maxY)))}px`;

    menuEl = container;
    win.addEventListener("pointerdown", onOutsidePointer, true);
    win.addEventListener("keydown", onKeyDown, true);
    win.addEventListener("blur", closeMenu);
    win.addEventListener("scroll", closeMenu, true);
  };

  const onContextMenu = (event: WebEvent) => {
    if (!matchesItem(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    showMenu(event.clientX ?? 0, event.clientY ?? 0);
  };

  const onAuxClick = (event: WebEvent) => {
    if (event.button !== 1) return;
    if (!matchesItem(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    options.onOpenNewWindow();
  };

  doc.addEventListener("contextmenu", onContextMenu, true);
  doc.addEventListener("auxclick", onAuxClick, true);

  return () => {
    closeMenu();
    doc.removeEventListener("contextmenu", onContextMenu, true);
    doc.removeEventListener("auxclick", onAuxClick, true);
  };
}

/** Runs a one-shot listener to cancel boot route re-assertion once the user interacts. */
export function onFirstUserInteraction(callback: () => void): () => void {
  const win = g.window;
  if (Platform.OS !== "web" || !win) return () => {};
  const trigger = () => {
    cleanup();
    callback();
  };
  const cleanup = () => {
    win.removeEventListener("pointerdown", trigger, true);
    win.removeEventListener("keydown", trigger, true);
  };
  win.addEventListener("pointerdown", trigger, true);
  win.addEventListener("keydown", trigger, true);
  return cleanup;
}

/** Typography for rendered Markdown (blog preview), scoped to .hao-md. */
const MD_CSS = `
.hao-md{font-family:'Microsoft YaHei','PingFang SC',system-ui,sans-serif;font-size:15px;line-height:1.8;color:#1F1C15;word-wrap:break-word}
.hao-md h1,.hao-md h2,.hao-md h3,.hao-md h4{font-weight:700;line-height:1.35;margin:1.4em 0 .6em}
.hao-md h1{font-size:1.7em}.hao-md h2{font-size:1.4em;border-bottom:1px solid rgba(60,48,20,.13);padding-bottom:.25em}.hao-md h3{font-size:1.18em}
.hao-md p,.hao-md ul,.hao-md ol,.hao-md blockquote,.hao-md pre,.hao-md table{margin:0 0 1em}
.hao-md ul,.hao-md ol{padding-left:1.6em}
.hao-md a{color:#3E54C4;text-decoration:underline}
.hao-md blockquote{border-left:4px solid #E6F04A;background:#F4EFE4;padding:.6em 1em;color:#6B6553}
.hao-md code{font-family:'Cascadia Mono',Consolas,monospace;font-size:.88em;background:#ECE5D5;border-radius:5px;padding:.1em .35em}
.hao-md pre{background:#151517;color:#F3F1EA;border-radius:12px;padding:14px 16px;overflow:auto}
.hao-md pre code{background:none;padding:0;color:inherit}
.hao-md img{max-width:100%;border-radius:10px}
.hao-md table{border-collapse:collapse}.hao-md th,.hao-md td{border:1px solid rgba(60,48,20,.18);padding:6px 10px}
.hao-md hr{border:none;border-top:1px solid rgba(60,48,20,.15);margin:1.6em 0}
`;

export function ensureMarkdownStyles() {
  const doc = g.document;
  if (Platform.OS !== "web" || !doc || doc.getElementById("hao-md-css")) return;
  const style = doc.createElement("style");
  style.id = "hao-md-css";
  style.textContent = MD_CSS;
  doc.head.appendChild(style);
}
