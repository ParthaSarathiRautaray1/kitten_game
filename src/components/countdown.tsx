"use client";

import { useNow } from "@/hooks/use-now";

export interface CountdownProps {
  /** Epoch ms. `null` renders nothing (timers disabled). */
  readonly deadlineAt: number | null;
  readonly className?: string;
}

/** Seconds remaining until `deadlineAt`, ticking down; never below 0. */
export function Countdown({ deadlineAt, className = "" }: CountdownProps) {
  const now = useNow();
  if (deadlineAt === null || now === null) return null;
  const seconds = Math.max(0, Math.ceil((deadlineAt - now) / 1000));
  const urgent = seconds <= 5;
  return (
    <span
      className={`font-mono text-sm tabular-nums ${urgent ? "text-danger" : "text-muted"} ${className}`}
      aria-live="off"
      aria-label={`${seconds} seconds left`}
    >
      {seconds}s
    </span>
  );
}
