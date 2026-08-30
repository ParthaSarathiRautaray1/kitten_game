import type { InputHTMLAttributes } from "react";

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly id: string;
}

/** Labelled text input matching the dark lobby theme. */
export function TextInput({ label, id, className = "", ...props }: TextInputProps) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-left">
      <span className="text-muted text-xs font-semibold tracking-wider uppercase">{label}</span>
      <input
        id={id}
        {...props}
        className={`border-muted/40 bg-surface text-foreground placeholder:text-muted/60 focus:border-accent min-h-[44px] rounded-xl border px-4 py-2 text-base outline-none ${className}`}
      />
    </label>
  );
}
