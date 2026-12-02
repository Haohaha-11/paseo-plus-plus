"use client";

import { useState } from "react";
import clsx from "clsx";

export const POSES = {
  wave: { label: "打招呼", src: "/me/hao-wave.png" },
  work: { label: "写代码", src: "/me/hao-work.png" },
  think: { label: "想问题", src: "/me/hao-think.png" },
  coin: { label: "存钱", src: "/me/hao-coin.png" },
} as const;

export type HaoPose = keyof typeof POSES;

/** The cartoon Hao. Falls back to a monogram if the artwork is missing. */
export function HaoAvatar({ pose = "wave", className }: { pose?: HaoPose; className?: string }) {
  const [failed, setFailed] = useState<HaoPose | null>(null);
  if (failed === pose) {
    return (
      <div className={clsx("flex items-center justify-center", className)}>
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-lemon to-tangerine font-display text-4xl text-lemon-ink">
          H
        </span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={pose}
      src={POSES[pose].src}
      alt={`卡通 Hao · ${POSES[pose].label}`}
      className={className}
      draggable={false}
      onError={() => setFailed(pose)}
    />
  );
}
