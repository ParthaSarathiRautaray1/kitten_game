import { type ReactNode } from "react";

export type NoticeTone = "WARN" | "INFO";

const TONES: Record<NoticeTone, string> = {
  WARN: "border-danger/50 bg-danger/10 text-danger",
  INFO: "border-muted/40 bg-surface text-muted",
};

export interface NoticeProps {
  readonly tone: NoticeTone;
  readonly children: ReactNode;
}

/** Thin status banner announced politely by assistive technology. */
export function Notice({ tone, children }: NoticeProps) {
  return (
    <p
      role="status"
      className={`w-full rounded-xl border px-4 py-2 text-center text-sm ${TONES[tone]}`}
    >
      {children}
    </p>
  );
}
