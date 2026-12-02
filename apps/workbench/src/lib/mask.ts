"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "haoceanlab-hide-amounts";
const EVENT = "haoceanlab-mask-change";

/** Shared "hide money amounts" switch, remembered per browser. */
export function useAmountMask() {
  const [masked, setMasked] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        setMasked(localStorage.getItem(KEY) === "1");
      } catch {
        /* storage unavailable: stay visible */
      }
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);

  const toggle = useCallback(() => {
    try {
      localStorage.setItem(KEY, localStorage.getItem(KEY) === "1" ? "0" : "1");
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { masked, toggle };
}
