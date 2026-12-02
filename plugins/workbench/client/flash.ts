import { useSyncExternalStore } from "react";

/** The last quick action's result, shown briefly in the sidebar row and on the screen. */
export interface Flash {
  text: string;
  ok: boolean;
  at: number;
}

let current: Flash | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  for (const listener of listeners) listener();
}

export function setFlash(text: string, ok: boolean, ms = 6000) {
  current = { text, ok, at: Date.now() };
  emit();
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    emit();
  }, ms);
}

export function useFlash(): Flash | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current
  );
}
