import { type CardCategory, cardFace } from "@/game/cards";
import { type Card } from "@/game/types";

type Size = "sm" | "md";

const SIZES: Record<Size, string> = {
  sm: "h-24 w-16 p-1.5",
  md: "h-32 w-22 p-2",
};

const CATEGORY_STYLES: Record<CardCategory, string> = {
  HAZARD: "border-danger/70 text-danger",
  DEFENSE: "border-shield/70 text-shield",
  ACTION: "border-accent/70 text-accent",
  REACTION: "border-reaction/70 text-reaction",
  CREATURE: "border-creature/70 text-creature",
};

export interface CardTileProps {
  /** Omit to render a face-down card (e.g. the draw pile). */
  readonly card?: Card;
  readonly size?: Size;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  /** Present ⇒ the tile is a button. */
  readonly onClick?: () => void;
  /** Small text under the face-down back, e.g. a card count. */
  readonly badge?: string;
}

/** One card face (or back). Presentational only — the board decides what a tap means. */
export function CardTile({ card, size = "md", selected, disabled, onClick, badge }: CardTileProps) {
  const face = card ? cardFace(card) : null;
  const base = `relative flex shrink-0 flex-col items-center justify-between rounded-xl border-2 text-center select-none transition ${SIZES[size]}`;
  const look = face
    ? `bg-surface ${CATEGORY_STYLES[face.category]}`
    : "border-muted/40 bg-background bg-[radial-gradient(circle_at_center,var(--surface)_0,var(--background)_70%)] text-muted";
  const state = selected
    ? "ring-foreground -translate-y-2 ring-2 ring-offset-2 ring-offset-background"
    : "";
  const interactive = onClick
    ? disabled
      ? "cursor-not-allowed opacity-40"
      : "cursor-pointer hover:-translate-y-1 active:translate-y-0"
    : "";
  const className = `${base} ${look} ${state} ${interactive}`;

  const body = face ? (
    <>
      <span className="text-2xl leading-none" aria-hidden="true">
        {face.glyph}
      </span>
      <span className="text-foreground text-[11px] leading-tight font-semibold">{face.title}</span>
    </>
  ) : (
    <>
      <span className="text-2xl leading-none" aria-hidden="true">
        🂠
      </span>
      <span className="text-[11px] font-semibold">{badge ?? ""}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={className}
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected ?? false}
        aria-label={face ? `${face.title}: ${face.text}` : "Face-down card"}
        title={face?.text}
      >
        {body}
      </button>
    );
  }
  return (
    <div className={className} aria-label={face ? face.title : "Face-down card"} title={face?.text}>
      {body}
    </div>
  );
}
