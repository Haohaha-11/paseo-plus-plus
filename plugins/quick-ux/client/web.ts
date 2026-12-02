import { Platform } from "react-native";

interface WebStyle {
  [key: string]: string;
}

interface WebNode {
  nodeType: number;
  nodeValue: string | null;
  textContent: string | null;
  parentElement: WebElement | null;
  childNodes: ArrayLike<WebNode>;
  isConnected?: boolean;
  cloneNode(deep?: boolean): WebNode;
}

interface WebElement extends WebNode {
  tagName: string;
  style: WebStyle;
  tabIndex: number;
  isContentEditable?: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  closest(selector: string): WebElement | null;
  matches(selector: string): boolean;
  querySelector(selector: string): WebElement | null;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  insertAdjacentElement(position: "beforebegin" | "afterend", element: WebElement): WebElement | null;
  appendChild<T extends WebNode>(node: T): T;
  remove(): void;
  focus(): void;
  select?(): void;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  dispatchEvent(event: unknown): boolean;
  [key: string]: unknown;
}

interface WebEvent {
  target: unknown;
  button?: number;
  key?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

interface WebMutationRecord {
  addedNodes: ArrayLike<WebNode>;
}

interface WebMutationObserver {
  observe(target: WebNode, options: { childList?: boolean; subtree?: boolean }): void;
  disconnect(): void;
}

interface WebDocument {
  body: WebElement | null;
  documentElement: WebElement | null;
  createElement(tagName: string): WebElement;
  querySelector(selector: string): WebElement | null;
  querySelectorAll(selector: string): ArrayLike<WebElement>;
  execCommand?(commandId: string): boolean;
  addEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: WebEvent) => void, capture?: boolean): void;
  dispatchEvent(event: unknown): boolean;
}

interface WebWindow {
  getSelection?(): { removeAllRanges?(): void } | null;
  dispatchEvent(event: unknown): boolean;
}

interface WebNavigator {
  clipboard?: {
    writeText(text: string): Promise<void>;
  };
}

interface ReactFiber {
  return: ReactFiber | null;
  memoizedProps?: Record<string, unknown> | null;
}

interface WebGlobal {
  document?: WebDocument;
  window?: WebWindow;
  navigator?: WebNavigator;
  MutationObserver?: new (callback: (records: WebMutationRecord[]) => void) => WebMutationObserver;
  KeyboardEvent?: new (
    type: string,
    init?: { key?: string; code?: string; bubbles?: boolean; cancelable?: boolean },
  ) => unknown;
  requestAnimationFrame?: (cb: () => void) => number;
  cancelAnimationFrame?: (id: number) => void;
  setTimeout: (cb: () => void, ms?: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  __paseoQuickUxDomController?: SingletonController;
}

interface SingletonController {
  tokens: Set<symbol>;
  disposeActive: (() => void) | null;
}

const INJECTED_ATTR = "data-paseo-quick-ux-copy-wsid";
const TOAST_ID = "paseo-quick-ux-toast";
const COPY_PATH_PREFIX = "sidebar-workspace-menu-copy-path-";
const COPY_BRANCH_PREFIX = "sidebar-workspace-menu-copy-branch-name-";
const RENAME_PREFIX = "sidebar-workspace-menu-rename-";
const MENU_ITEM_SELECTOR = `[data-testid^="${COPY_PATH_PREFIX}"], [data-testid^="${RENAME_PREFIX}"]`;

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
    const contentEditable = cur.getAttribute("contenteditable");
    if (contentEditable === "" || contentEditable === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

function getReactFiber(el: WebElement | null): ReactFiber | null {
  if (!el) return null;
  const keys = Object.keys(el);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$")) {
      const value = el[key];
      if (value && typeof value === "object") {
        return value as ReactFiber;
      }
    }
  }
  return null;
}

function walkFiber(
  start: WebElement | null,
  maxDepth: number,
  visitor: (props: Record<string, unknown>, fiber: ReactFiber) => boolean,
): boolean {
  let fiber = getReactFiber(start);
  let depth = 0;
  while (fiber && depth < maxDepth) {
    const props = fiber.memoizedProps;
    if (props && typeof props === "object" && visitor(props, fiber)) {
      return true;
    }
    fiber = fiber.return;
    depth += 1;
  }
  return false;
}

function extractWorkspaceId(workspaceKey: string): string {
  const colon = workspaceKey.indexOf(":");
  return colon >= 0 ? workspaceKey.slice(colon + 1) : workspaceKey;
}

function isChineseLocale(sampleText?: string | null, preferredLocale?: string): boolean {
  if (sampleText && /[\u4e00-\u9fff]/.test(sampleText)) return true;
  if (preferredLocale && preferredLocale.toLowerCase().startsWith("zh")) return true;
  const g = getWebGlobal();
  const lang = g?.document?.documentElement?.getAttribute("lang") ?? "";
  return lang.toLowerCase().startsWith("zh");
}

function replaceTextContent(root: WebElement, nextText: string): boolean {
  const textNodes: WebNode[] = [];
  const collect = (node: WebNode) => {
    const children = node.childNodes;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (child.nodeType === 3) {
        if ((child.nodeValue ?? "").trim().length > 0) {
          textNodes.push(child);
        }
      } else if (child.nodeType === 1) {
        const tag = (child as WebElement).tagName?.toLowerCase();
        if (tag !== "svg") {
          collect(child);
        }
      }
    }
  };
  collect(root);
  if (textNodes.length === 0) return false;
  textNodes[0].nodeValue = nextText;
  for (let i = 1; i < textNodes.length; i += 1) {
    textNodes[i].nodeValue = "";
  }
  return true;
}

export function showWebToast(message: string): void {
  const g = getWebGlobal();
  const doc = g?.document;
  const body = doc?.body;
  if (!g || !doc || !body) return;

  const existing = doc.querySelector(`#${TOAST_ID}`);
  if (existing) existing.remove();

  const toast = doc.createElement("div");
  toast.setAttribute("id", TOAST_ID);
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.textContent = message;
  Object.assign(toast.style, {
    position: "fixed",
    left: "50%",
    bottom: "24px",
    transform: "translateX(-50%)",
    zIndex: "2147483647",
    padding: "8px 14px",
    borderRadius: "8px",
    backgroundColor: "rgba(24, 24, 27, 0.92)",
    color: "#fafafa",
    border: "1px solid rgba(255, 255, 255, 0.14)",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
    fontSize: "12.5px",
    fontWeight: "500",
    lineHeight: "18px",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    pointerEvents: "none",
    opacity: "0",
    transition: "opacity 140ms ease",
    maxWidth: "80vw",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  });

  body.appendChild(toast);
  g.requestAnimationFrame?.(() => {
    toast.style.opacity = "1";
  });

  g.setTimeout(() => {
    toast.style.opacity = "0";
    g.setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 180);
  }, 2100);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const g = getWebGlobal();
  if (!g || !g.document) return false;

  try {
    if (g.navigator?.clipboard?.writeText) {
      await g.navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback.
  }

  const doc = g.document;
  const body = doc.body;
  if (!body || !doc.execCommand) return false;

  const textarea = doc.createElement("textarea");
  textarea.setAttribute("readonly", "");
  textarea.textContent = text;
  (textarea as unknown as { value: string }).value = text;
  Object.assign(textarea.style, {
    position: "fixed",
    top: "-9999px",
    left: "-9999px",
    opacity: "0",
  });
  body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select?.();
    return Boolean(doc.execCommand("copy"));
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

function dismissOpenMenu(anchor: WebElement): void {
  const g = getWebGlobal();
  if (!g) return;

  // Prefer calling MenuContextProvider's setOpen(false) or MenuRoot's onOpenChange(false).
  const closedViaFiber = walkFiber(anchor, 35, (props) => {
    const ctxValue = props.value as { setOpen?: unknown; open?: unknown } | undefined;
    if (ctxValue && typeof ctxValue.setOpen === "function" && typeof ctxValue.open === "boolean") {
      (ctxValue.setOpen as (open: boolean) => void)(false);
      return true;
    }
    if (typeof props.onOpenChange === "function") {
      (props.onOpenChange as (open: boolean) => void)(false);
      return true;
    }
    if (typeof props.onClose === "function") {
      (props.onClose as () => void)();
      return true;
    }
    return false;
  });

  if (closedViaFiber) return;

  // Fallback: dispatch Escape keydown handled by Paseo's overlay registration.
  if (g.KeyboardEvent) {
    const evt = new g.KeyboardEvent("keydown", {
      key: "Escape",
      code: "Escape",
      bubbles: true,
      cancelable: true,
    });
    g.window?.dispatchEvent(evt);
    g.document?.dispatchEvent(evt);
  }
}

function injectCopyWorkspaceIdMenuItem(anchor: WebElement, preferredLocale?: string): void {
  const testId = anchor.getAttribute("data-testid") ?? "";
  let workspaceKey = "";
  if (testId.startsWith(COPY_PATH_PREFIX)) {
    workspaceKey = testId.slice(COPY_PATH_PREFIX.length);
  } else if (testId.startsWith(RENAME_PREFIX)) {
    workspaceKey = testId.slice(RENAME_PREFIX.length);
  }
  if (!workspaceKey) return;

  const container = anchor.parentElement;
  if (!container) return;
  if (container.querySelector(`[${INJECTED_ATTR}="${workspaceKey.replace(/"/g, '\\"')}"]`)) {
    return;
  }

  const escapedKey = workspaceKey.replace(/"/g, '\\"');
  const copyPathItem = container.querySelector(`[data-testid="${COPY_PATH_PREFIX}${escapedKey}"]`);
  const copyBranchItem = container.querySelector(`[data-testid="${COPY_BRANCH_PREFIX}${escapedKey}"]`);
  const renameItem = container.querySelector(`[data-testid="${RENAME_PREFIX}${escapedKey}"]`);

  // Clone from copy-path or copy-branch so we inherit the exact native Copy icon & theme classes.
  const template = copyPathItem ?? copyBranchItem ?? anchor;
  const clone = template.cloneNode(true) as WebElement;
  const workspaceId = extractWorkspaceId(workspaceKey);
  const zh = isChineseLocale(template.textContent, preferredLocale);
  const label = zh ? "复制 Workspace ID" : "Copy workspace ID";

  clone.setAttribute("data-testid", `sidebar-workspace-menu-copy-workspace-id-${workspaceKey}`);
  clone.setAttribute(INJECTED_ATTR, workspaceKey);
  clone.setAttribute("aria-label", label);
  clone.tabIndex = 0;

  if (!replaceTextContent(clone, label)) {
    clone.textContent = label;
  }

  // Subtle native-like hover state that adapts to both light and dark themes.
  const origBg = clone.style.backgroundColor ?? "";
  const origRadius = clone.style.borderRadius ?? "";
  clone.style.cursor = "pointer";
  clone.addEventListener("pointerenter", () => {
    clone.style.backgroundColor = "rgba(127, 127, 127, 0.14)";
    if (!origRadius) clone.style.borderRadius = "6px";
  });
  clone.addEventListener("pointerleave", () => {
    clone.style.backgroundColor = origBg;
    clone.style.borderRadius = origRadius;
  });

  const triggerCopy = (event: WebEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dismissOpenMenu(anchor);
    void copyTextToClipboard(workspaceId).then((ok) => {
      if (ok) {
        showWebToast(zh ? `已复制 Workspace ID: ${workspaceId}` : `Copied workspace ID: ${workspaceId}`);
      } else {
        showWebToast(zh ? `复制失败: ${workspaceId}` : `Failed to copy: ${workspaceId}`);
      }
    });
  };

  clone.addEventListener("click", triggerCopy);
  clone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      triggerCopy(event);
    }
  });

  if (copyBranchItem) {
    copyBranchItem.insertAdjacentElement("afterend", clone);
  } else if (copyPathItem) {
    copyPathItem.insertAdjacentElement("afterend", clone);
  } else if (renameItem) {
    renameItem.insertAdjacentElement("beforebegin", clone);
  } else {
    anchor.insertAdjacentElement("afterend", clone);
  }
}

function scanSubtreeForMenus(root: WebElement, preferredLocale?: string): void {
  if (root.matches(MENU_ITEM_SELECTOR)) {
    injectCopyWorkspaceIdMenuItem(root, preferredLocale);
  }
  const matches = root.querySelectorAll(MENU_ITEM_SELECTOR);
  for (let i = 0; i < matches.length; i += 1) {
    injectCopyWorkspaceIdMenuItem(matches[i], preferredLocale);
  }
}

function tryRenameWorkspaceRow(target: WebElement): boolean {
  const row = target.closest('[data-testid^="sidebar-workspace-row-"]');
  if (!row) return false;

  // Ignore clicks on trailing action buttons or active inline rename input.
  if (
    target.closest(
      '[data-testid^="sidebar-workspace-kebab-"], [data-testid^="sidebar-workspace-archive-button-"], [data-testid^="sidebar-workspace-rename-input-"]',
    )
  ) {
    return false;
  }

  return walkFiber(row, 30, (props) => {
    if (typeof props.onRename === "function" && typeof props.workspaceKey === "string") {
      (props.onRename as () => void)();
      return true;
    }
    return false;
  });
}

function isRenamableTab(tab: unknown): boolean {
  if (!tab || typeof tab !== "object") return false;
  const target = (tab as { target?: { kind?: unknown } }).target;
  return target?.kind === "agent" || target?.kind === "terminal";
}

function tryRenameTabElement(target: WebElement): boolean {
  // 1. Desktop tab strip: agent or terminal tab.
  const tabEl = target.closest(
    '[data-testid^="workspace-tab-agent_"], [data-testid^="workspace-tab-terminal_"]',
  );
  if (tabEl) {
    if (
      target.closest(
        '[data-testid^="workspace-agent-close-"], [data-testid^="workspace-terminal-close-"], [data-testid$="-trigger"]',
      )
    ) {
      return false;
    }
    return walkFiber(tabEl, 30, (props) => {
      if (typeof props.onRenameTab !== "function") return false;
      const itemTab = (props.item as { tab?: unknown } | undefined)?.tab;
      const tab = itemTab ?? props.tab;
      if (!isRenamableTab(tab)) return false;
      (props.onRenameTab as (value: unknown) => void)(tab);
      return true;
    });
  }

  // 2. Explorer / Tab Switcher row (WorkspaceTabOptionRow).
  let seenOptionRow = false;
  return walkFiber(target, 32, (props) => {
    if (!seenOptionRow) {
      if (
        props.presentation &&
        typeof props.presentation === "object" &&
        "trailingAccessory" in props &&
        typeof props.onPress === "function"
      ) {
        seenOptionRow = true;
      }
      return false;
    }
    if (typeof props.onRenameTab === "function" && isRenamableTab(props.tab)) {
      (props.onRenameTab as (value: unknown) => void)(props.tab);
      return true;
    }
    return false;
  });
}

function mountDomEnhancements(preferredLocale?: string): () => void {
  const g = getWebGlobal();
  const doc = g?.document;
  if (!g || !doc) return () => {};

  const onDoubleClick = (event: WebEvent) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!isElement(event.target)) return;
    if (isEditableElement(event.target)) return;

    const handled = tryRenameWorkspaceRow(event.target) || tryRenameTabElement(event.target);
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
      g.window?.getSelection?.()?.removeAllRanges?.();
    }
  };

  doc.addEventListener("dblclick", onDoubleClick, true);

  let observer: WebMutationObserver | null = null;
  if (g.MutationObserver && doc.body) {
    observer = new g.MutationObserver((records) => {
      for (let i = 0; i < records.length; i += 1) {
        const added = records[i].addedNodes;
        for (let j = 0; j < added.length; j += 1) {
          const node = added[j];
          if (isElement(node)) {
            scanSubtreeForMenus(node, preferredLocale);
          }
        }
      }
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    scanSubtreeForMenus(doc.body, preferredLocale);
  }

  return () => {
    doc.removeEventListener("dblclick", onDoubleClick, true);
    observer?.disconnect();
    const injected = doc.querySelectorAll(`[${INJECTED_ATTR}]`);
    for (let i = 0; i < injected.length; i += 1) {
      injected[i].remove();
    }
  };
}

/**
 * Installs desktop/web DOM enhancements once per Electron/browser window, even when the plugin is
 * loaded simultaneously by multiple connected Paseo daemons (e.g. Mac mini + Windows).
 */
export function installQuickUxDomEnhancements(preferredLocale?: string): () => void {
  const g = getWebGlobal();
  if (!g) return () => {};

  let controller = g.__paseoQuickUxDomController;
  if (!controller) {
    controller = { tokens: new Set<symbol>(), disposeActive: null };
    g.__paseoQuickUxDomController = controller;
  }

  const token = Symbol("paseo-quick-ux");
  controller.tokens.add(token);

  // Always replace active listener so hot-reloading the plugin picks up the latest implementation.
  controller.disposeActive?.();
  controller.disposeActive = mountDomEnhancements(preferredLocale);

  return () => {
    const current = g.__paseoQuickUxDomController;
    if (!current) return;
    current.tokens.delete(token);
    if (current.tokens.size === 0) {
      current.disposeActive?.();
      current.disposeActive = null;
    }
  };
}
