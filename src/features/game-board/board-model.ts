import {
  type CardCategory,
  cardFace,
  createCreatureCard,
  createStandardCard,
  describeCards,
  findCard,
  getCardDefinition,
  getCreatureDefinition,
  isMatchingPair,
  isPlayableAlone,
  listCardDefinitions,
  listCreatureDefinitions,
  requiresTarget,
} from "@/game/cards";
import {
  type Card,
  type CardId,
  type GameEvent,
  type PlayerId,
  type PlayerView,
  type PublicPlayer,
  type ViewerPrompt,
} from "@/game/types";

/*
 * Pure view-model helpers for the game board. No React, no network: every
 * function takes a `PlayerView` (or part of one) and returns plain data, so
 * the board's decisions are unit-testable in Node.
 */

/* ------------------------------------------------------------------------ */
/* Players                                                                  */
/* ------------------------------------------------------------------------ */

export function findPlayer(view: PlayerView, id: PlayerId | null): PublicPlayer | undefined {
  return id === null ? undefined : view.players.find((p) => p.id === id);
}

/** "You" for the viewer, otherwise the player's name. */
export function playerName(view: PlayerView, id: PlayerId | null): string {
  if (id === view.viewerId) return "You";
  return findPlayer(view, id)?.name ?? "Someone";
}

/** "Your" for the viewer, otherwise "Ada’s". */
export function possessive(view: PlayerView, id: PlayerId | null): string {
  return id === view.viewerId ? "Your" : `${playerName(view, id)}’s`;
}

/** Living players the viewer may target with Trade or a creature pair. */
export function targetablePlayers(view: PlayerView): readonly PublicPlayer[] {
  return view.players.filter((p) => p.status === "ALIVE" && p.id !== view.viewerId);
}

export function viewerIsAlive(view: PlayerView): boolean {
  return findPlayer(view, view.viewerId)?.status === "ALIVE";
}

/* ------------------------------------------------------------------------ */
/* Hand interaction                                                         */
/* ------------------------------------------------------------------------ */

/** What tapping a card in hand means right now. */
export type HandMode = "PLAY" | "NULLIFY" | "GIVE" | "LOCKED";

export function handMode(prompt: ViewerPrompt): HandMode {
  switch (prompt.kind) {
    case "YOUR_TURN":
      return "PLAY";
    case "MAY_NULLIFY":
      return "NULLIFY";
    case "CHOOSE_CARD_TO_GIVE":
      return "GIVE";
    default:
      return "LOCKED";
  }
}

export function isCardSelectable(card: Card, mode: HandMode): boolean {
  switch (mode) {
    case "PLAY":
      return isPlayableAlone(card) || card.kind === "CREATURE";
    case "NULLIFY":
      return card.kind === "NULLIFY";
    case "GIVE":
      return true;
    case "LOCKED":
      return false;
  }
}

/** Interpretation of the cards currently selected in PLAY mode. */
export type PlaySelection =
  | { readonly kind: "NONE" }
  | { readonly kind: "CARD"; readonly card: Card; readonly needsTarget: boolean }
  | { readonly kind: "CREATURE_ALONE"; readonly card: Card; readonly partners: readonly Card[] }
  | { readonly kind: "PAIR"; readonly cards: readonly [Card, Card] };

export function resolveSelection(
  hand: readonly Card[],
  selectedIds: readonly CardId[],
): PlaySelection {
  const cards = selectedIds.flatMap((id) => {
    const card = findCard(hand, id);
    return card ? [card] : [];
  });
  const [first, second] = cards;
  if (!first) return { kind: "NONE" };
  if (cards.length === 1) {
    if (first.kind === "CREATURE") {
      return { kind: "CREATURE_ALONE", card: first, partners: pairPartners(hand, first) };
    }
    return { kind: "CARD", card: first, needsTarget: requiresTarget(first) };
  }
  if (second && cards.length === 2 && isMatchingPair(first, second)) {
    return { kind: "PAIR", cards: [first, second] };
  }
  return { kind: "NONE" };
}

/** Other cards in hand that would pair with `card`. */
export function pairPartners(hand: readonly Card[], card: Card): readonly Card[] {
  return hand.filter((other) => isMatchingPair(card, other));
}

/**
 * The selection after tapping `cardId` in PLAY mode: tapping a selected card
 * deselects it; a non-creature replaces the selection; a creature keeps at
 * most one already-selected creature of the same species (building a pair).
 */
export function toggleSelection(
  hand: readonly Card[],
  selectedIds: readonly CardId[],
  cardId: CardId,
): readonly CardId[] {
  if (selectedIds.includes(cardId)) return selectedIds.filter((id) => id !== cardId);
  const card = findCard(hand, cardId);
  if (!card) return selectedIds;
  if (card.kind !== "CREATURE") return [cardId];
  const sameSpecies = selectedIds.filter((id) => {
    const other = findCard(hand, id);
    return other?.kind === "CREATURE" && other.species === card.species;
  });
  return [...sameSpecies.slice(-1), cardId];
}

export function speciesName(card: Card): string {
  return card.kind === "CREATURE" ? getCreatureDefinition(card.species).name : cardFace(card).title;
}

/* ------------------------------------------------------------------------ */
/* Blast placement                                                          */
/* ------------------------------------------------------------------------ */

/** Human label for a deck insert position (0 = top … deckSize = bottom). */
export function placementLabel(position: number, deckSize: number): string {
  if (deckSize === 0 || position <= 0) return "Top of the deck";
  if (position >= deckSize) return "Bottom of the deck";
  return position === 1 ? "1 card from the top" : `${position} cards from the top`;
}

/* ------------------------------------------------------------------------ */
/* Headline & waiting copy                                                  */
/* ------------------------------------------------------------------------ */

export function headline(view: PlayerView): string {
  if (view.phase === "FINISHED") {
    return view.winnerId === view.viewerId
      ? "You win!"
      : `${playerName(view, view.winnerId)} wins!`;
  }
  if (view.phase === "WAITING") return "Waiting to start";
  return view.currentPlayerId === view.viewerId
    ? "Your turn"
    : `${possessive(view, view.currentPlayerId)} turn`;
}

/** What the viewer is waiting on when they have nothing to do. */
export function waitingText(view: PlayerView): string {
  if (view.phase !== "PLAYING") return "";
  if (!viewerIsAlive(view)) return "You’re out — watch how it ends.";
  if (view.currentPlayerId === view.viewerId) return "Waiting for the other players…";
  return `Waiting for ${playerName(view, view.currentPlayerId)}…`;
}

/* ------------------------------------------------------------------------ */
/* Event narration                                                          */
/* ------------------------------------------------------------------------ */

function verb(name: string, singular: string, plural: string): string {
  return name === "You" ? plural : singular;
}

/** One line of table talk for an event, or `null` for events not worth showing. */
export function describeEvent(event: GameEvent, view: PlayerView): string | null {
  const name = (id: PlayerId | null) => playerName(view, id);
  switch (event.type) {
    case "GAME_STARTED":
      return `${name(event.firstPlayerId)} ${verb(name(event.firstPlayerId), "goes", "go")} first`;
    case "TURN_STARTED":
      return event.turnsRemaining > 1
        ? `${possessive(view, event.playerId)} turn — ${event.turnsRemaining} turns to take`
        : `${possessive(view, event.playerId)} turn`;
    case "CARD_DRAWN":
      return event.card
        ? `You drew ${cardFace(event.card).title}`
        : `${name(event.playerId)} drew a card`;
    case "CARD_PLAYED": {
      const target = event.targetPlayerId ? ` on ${name(event.targetPlayerId)}` : "";
      return `${name(event.playerId)} played ${describeCards(event.cards)}${target}`;
    }
    case "REACTION_OPENED":
      return null;
    case "NULLIFY_PLAYED":
      return event.nullifyCount % 2 === 0
        ? `${name(event.playerId)} played Nullify — the play is back on`
        : `${name(event.playerId)} played Nullify`;
    case "PLAY_CANCELLED":
      return `${possessive(view, event.playerId)} ${describeCards(event.cards)} was cancelled`;
    case "PLAY_RESOLVED":
      return null;
    case "TURN_SKIPPED":
      return `${name(event.playerId)} ${verb(name(event.playerId), "skips", "skip")} the draw`;
    case "STRIKE_LANDED":
      return `${name(event.targetPlayerId)} must take ${event.turnsOwed} turns`;
    case "DIRECTION_REVERSED":
      return `Play now runs ${event.direction === 1 ? "clockwise" : "counter-clockwise"}`;
    case "DECK_SHUFFLED":
      return `${name(event.playerId)} shuffled the deck`;
    case "CARDS_SCOUTED":
      return event.cards.length > 0
        ? `Top of the deck: ${describeCards(event.cards)}`
        : `${name(event.playerId)} peeked at the deck`;
    case "TRADE_REQUESTED":
      return `${name(event.fromPlayerId)} asked ${name(event.toPlayerId)} for a card`;
    case "CARD_TRANSFERRED": {
      const what = event.card ? cardFace(event.card).title : "a card";
      return event.reason === "TRADE"
        ? `${name(event.fromPlayerId)} gave ${name(event.toPlayerId)} ${what}`
        : `${name(event.toPlayerId)} stole ${what} from ${name(event.fromPlayerId)}`;
    }
    case "BLAST_DRAWN":
      return `${name(event.playerId)} drew a Blast!`;
    case "SHIELD_USED":
      return `${name(event.playerId)} used a Shield`;
    case "BLAST_PLACED":
      return event.position === null
        ? `${name(event.playerId)} slipped the Blast back into the deck`
        : `You put the Blast ${placementLabel(event.position, view.deckSize).toLowerCase()}`;
    case "PLAYER_ELIMINATED":
      return `${name(event.playerId)} ${verb(name(event.playerId), "is", "are")} out`;
    case "TIMED_OUT":
      return `${name(event.playerId)} ran out of time`;
    case "GAME_FINISHED":
      return `${name(event.winnerId)} ${verb(name(event.winnerId), "wins", "win")}!`;
  }
}

/* ------------------------------------------------------------------------ */
/* Final standings                                                          */
/* ------------------------------------------------------------------------ */

/** One row of the results table, best placing first. */
export interface Standing {
  readonly player: PublicPlayer;
  /** 1 = winner. */
  readonly place: number;
  readonly won: boolean;
}

/**
 * Final placings. The winner is first; after that the last player knocked
 * out placed higher than the one before them. Players whose elimination the
 * viewer never saw (they joined late, or the log has rolled over) fall back
 * to their status, then their seat, so the table is always complete.
 */
export function standings(
  view: PlayerView,
  eliminationOrder: readonly PlayerId[] = [],
): readonly Standing[] {
  const rank = (player: PublicPlayer): number => {
    if (view.winnerId !== null && player.id === view.winnerId) return -1;
    const index = eliminationOrder.indexOf(player.id);
    if (index >= 0) return eliminationOrder.length - index;
    return player.status === "ALIVE" ? 0 : eliminationOrder.length + 1;
  };
  return [...view.players]
    .sort((a, b) => rank(a) - rank(b) || a.seat - b.seat)
    .map((player, index) => ({
      player,
      place: index + 1,
      won: view.winnerId !== null && player.id === view.winnerId,
    }));
}

/** "1st", "2nd", "3rd", "4th"... */
export function placeLabel(place: number): string {
  const teens = place % 100;
  if (teens >= 11 && teens <= 13) return `${place}th`;
  switch (place % 10) {
    case 1:
      return `${place}st`;
    case 2:
      return `${place}nd`;
    case 3:
      return `${place}rd`;
    default:
      return `${place}th`;
  }
}

/* ------------------------------------------------------------------------ */
/* Card reference                                                           */
/* ------------------------------------------------------------------------ */

export interface RulesEntry {
  /** A sample instance, only ever used to draw the face. */
  readonly card: Card;
  readonly title: string;
  readonly text: string;
}

export interface RulesSection {
  readonly category: CardCategory;
  readonly title: string;
  /** Rule that applies to the whole section, e.g. how creature pairs work. */
  readonly note: string | null;
  readonly entries: readonly RulesEntry[];
}

const SECTION_ORDER: readonly CardCategory[] = [
  "HAZARD",
  "DEFENSE",
  "ACTION",
  "REACTION",
  "CREATURE",
];

const SECTION_TITLES: Readonly<Record<CardCategory, string>> = {
  HAZARD: "Hazard",
  DEFENSE: "Defence",
  ACTION: "Actions",
  REACTION: "Reactions",
  CREATURE: "Creatures",
};

/**
 * The whole deck as a reference sheet, grouped by category. Built from the
 * card definitions so the sheet can never drift from the rules.
 */
export function rulesSections(): readonly RulesSection[] {
  const rows = listCardDefinitions().flatMap((definition) =>
    definition.kind === "CREATURE"
      ? []
      : [
          {
            category: definition.category,
            entry: {
              card: createStandardCard(definition.kind, 1) as Card,
              title: definition.name,
              text: definition.text,
            },
          },
        ],
  );
  const creatures = listCreatureDefinitions().map((creature) => ({
    category: "CREATURE" as const,
    entry: {
      card: createCreatureCard(creature.species, 1) as Card,
      title: creature.name,
      text: creature.flavour,
    },
  }));

  return SECTION_ORDER.flatMap((category) => {
    const entries = [...rows, ...creatures]
      .filter((row) => row.category === category)
      .map((row) => row.entry);
    if (entries.length === 0) return [];
    return [
      {
        category,
        title: SECTION_TITLES[category],
        note: category === "CREATURE" ? getCardDefinition("CREATURE").text : null,
        entries,
      },
    ];
  });
}
