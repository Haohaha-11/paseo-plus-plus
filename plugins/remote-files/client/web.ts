import { Platform } from "react-native";
import { looksLikePath, parsePathTarget, type PathTarget } from "./paths";

// This plugin typechecks without the DOM library; declare only what this module touches.
interface DomElement {
  tagName: string;
  getAttribute(name: string): string | null;
  closest(selector: string): DomElement | null;
  textContent: string | null;
}
interface DomClickEvent {
  button: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  target: unknown;
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
}
interface DomWindow {
  location: { pathname: string; hash: string };
  addEventListener(type: "click", listener: (event: DomClickEvent) => void, capture: boolean): void;
  removeEventListener(type: "click", listener: (event: DomClickEvent) => void, capture: boolean): void;
}
interface DomDocument {
  querySelector(selector: string): DomElement | null;
  createElement(tag: "a"): { href: string; rel: string; style: { display: string }; click(): void; remove(): void };
  body: { appendChild(node: unknown): void };
}
const dom = globalThis as unknown as {
  window?: DomWindow;
  document?: DomDocument;
  navigator?: { userAgent?: string };
};

const CHAT = '[data-testid="agent-chat-scroll"]';

/** A path link clicked in an agent chat of some host's workspace. */
export interface ChatPathClick extends PathTarget {
  /** "paseo": Paseo's own Markdown link. "plugin": a link drawn by a chat renderer plugin. */
  source: "paseo" | "plugin";
  serverId: string;
  workspaceId: string;
  altKey: boolean;
}

function currentRoute(win: DomWindow): { serverId: string; workspaceId: string } | null {
  let route = `${win.location.pathname}${win.location.hash}`;
  try {
    route = decodeURIComponent(route);
  } catch {
    // keep the raw route
  }
  const m = /\/h\/([^/?#]+)\/workspace\/([^/?#]+)/.exec(route);
  return m?.[1] && m[2] ? { serverId: m[1], workspaceId: m[2] } : null;
}

/**
 * Listens for clicks on path links in agent chats before Paseo or a chat renderer plugin acts on
 * them. `handle` returns true to take the click over. Desktop and web only.
 */
export function installChatPathInterceptor(handle: (click: ChatPathClick) => boolean): () => void {
  const win = dom.window;
  const doc = dom.document;
  if (Platform.OS !== "web" || !win || !doc) return () => {};

  const onClick = (event: DomClickEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as Partial<DomElement> | null;
    if (!target || typeof target.closest !== "function") return;
    const link = target.closest('a[href], [role="link"]');
    if (!link) return;
    // Only chat content: sidebar rows and app chrome also render links.
    if (doc.querySelector(CHAT) && !link.closest(CHAT)) return;

    const href = link.tagName === "A" ? link.getAttribute("href") : null;
    const raw = href || link.getAttribute("aria-label") || link.textContent || "";
    const parsed = parsePathTarget(raw);
    if (!parsed || !looksLikePath(parsed.path)) return;
    // Renderer plugins label the link with the bare path; the shown text keeps `:12`.
    if (!parsed.line && !href) {
      const shown = parsePathTarget(link.textContent ?? "");
      if (shown?.line) parsed.line = shown.line;
    }
    const route = currentRoute(win);
    if (!route) return;
    const taken = handle({
      ...parsed,
      source: href ? "paseo" : "plugin",
      serverId: route.serverId,
      workspaceId: route.workspaceId,
      altKey: event.altKey,
    });
    if (!taken) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  win.addEventListener("click", onClick, true);
  return () => win.removeEventListener("click", onClick, true);
}

/** The operating system of this client, in Node's `process.platform` terms. */
export function clientPlatform(): string | null {
  if (Platform.OS !== "web") return Platform.OS;
  const ua = dom.navigator?.userAgent ?? "";
  if (/Windows/i.test(ua)) return "win32";
  if (/Macintosh|Mac OS X/i.test(ua)) return "darwin";
  if (/Linux|X11|CrOS/i.test(ua)) return "linux";
  return null;
}

/** Hands an app link such as `vscode://…` to the operating system. False where unsupported. */
export function openAppLink(url: string): boolean {
  const doc = dom.document;
  if (Platform.OS !== "web" || !doc) return false;
  const a = doc.createElement("a");
  a.href = url;
  a.rel = "noopener";
  a.style.display = "none";
  doc.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
