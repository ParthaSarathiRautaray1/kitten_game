"use client";

import { CardTile } from "@/components/card-tile";
import { type Card, type CardId } from "@/game/types";
import { type HandMode, isCardSelectable } from "./board-model";

export interface HandProps {
  readonly cards: readonly Card[];
  readonly mode: HandMode;
  readonly selectedIds: readonly CardId[];
  /** An action is in flight — nothing may be tapped. */
  readonly busy: boolean;
  readonly onTap: (card: Card) => void;
}

const HINTS: Record<HandMode, string> = {
  PLAY: "Tap a card to play it",
  NULLIFY: "Tap a Nullify to cancel the play",
  GIVE: "Tap the card to hand over",
  LOCKED: "",
};

/**
 * The viewer's cards. Scrolls sideways on phones, wraps on wider screens.
 * Which cards are tappable depends on the current prompt (`mode`).
 */
export function Hand({ cards, mode, selectedIds, busy, onTap }: HandProps) {
  const interactive = mode !== "LOCKED";
  return (
    <section aria-label="Your hand" className="flex w-full flex-col gap-2">
      <header className="flex items-baseline justify-between px-1">
        <h2 className="text-muted text-xs font-semibold tracking-[0.3em] uppercase">Your hand</h2>
        <span className="text-muted text-xs">
          {interactive && HINTS[mode] ? `${HINTS[mode]} · ` : ""}
          {cards.length} {cards.length === 1 ? "card" : "cards"}
        </span>
      </header>
      {cards.length === 0 ? (
        <p className="text-muted px-1 text-sm">No cards left.</p>
      ) : (
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-3 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          {cards.map((card) => (
            <li key={card.id} className="card-enter shrink-0">
              <CardTile
                card={card}
                selected={selectedIds.includes(card.id)}
                {...(interactive
                  ? { onClick: () => onTap(card), disabled: busy || !isCardSelectable(card, mode) }
                  : {})}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
