import { findCard, findCardOfKind, isBlast, removeCards } from "../cards/predicates";
import { draw, insertAt, isEmpty, peek } from "../deck/deck";
import { shuffle } from "../deck/shuffle";
import {
  type Card,
  type CardId,
  type GameEvent,
  type GameState,
  type PlayerId,
  type ReactionPending,
  type StagedPlay,
} from "../types";
import { reject } from "./errors";
import {
  alivePlayers,
  deadlineFor,
  getPlayer,
  nextAlivePlayerId,
  pushDiscard,
  requirePlayer,
  setHand,
} from "./helpers";
import { endTurn, startTurn } from "./turn";
import { type EngineContext } from "./types";

/**
 * State transitions that change the table. Validation of *who may do what
 * when* lives in `apply.ts`; these functions assume the action is legal and
 * only enforce invariants that would otherwise corrupt the state.
 */

/* ------------------------------------------------------------------------ */
/* Staging and resolving plays                                              */
/* ------------------------------------------------------------------------ */

/** Move cards from hand to discard and open the reaction window. */
export function stagePlay(
  state: GameState,
  play: StagedPlay,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const player = requirePlayer(state, play.playerId);
  const cards = play.cardIds.map((id) => {
    const card = findCard(player.hand, id);
    if (!card) reject("CARD_NOT_IN_HAND", `Card ${id} is not in hand`);
    return card;
  });

  let next = setHand(state, play.playerId, removeCards(player.hand, play.cardIds));
  next = pushDiscard(next, cards);

  const deadlineAt = deadlineFor(next, "reactionMs", ctx.now);
  const pending: ReactionPending = {
    kind: "REACTION",
    play,
    nullifyCount: 0,
    passedBy: [],
    deadlineAt,
  };
  events.push({
    type: "CARD_PLAYED",
    playerId: play.playerId,
    cards,
    targetPlayerId: play.targetPlayerId,
  });
  events.push({ type: "REACTION_OPENED", deadlineAt });
  return { ...next, pending };
}

/** A Nullify was played on the current stack: discard it and reopen the window. */
export function addNullify(
  state: GameState,
  playerId: PlayerId,
  cardId: CardId,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  if (state.pending?.kind !== "REACTION") throw new Error("addNullify: no reaction pending");
  const player = requirePlayer(state, playerId);
  const card = findCard(player.hand, cardId);
  if (!card) reject("CARD_NOT_IN_HAND", `Card ${cardId} is not in hand`);

  let next = setHand(state, playerId, removeCards(player.hand, [cardId]));
  next = pushDiscard(next, [card]);

  const nullifyCount = state.pending.nullifyCount + 1;
  const deadlineAt = deadlineFor(next, "reactionMs", ctx.now);
  events.push({ type: "NULLIFY_PLAYED", playerId, nullifyCount });
  events.push({ type: "REACTION_OPENED", deadlineAt });
  return {
    ...next,
    pending: { ...state.pending, nullifyCount, passedBy: [], deadlineAt },
  };
}

/** True once every living player has passed on the current stack. */
export function everyoneHasPassed(state: GameState): boolean {
  if (state.pending?.kind !== "REACTION") return false;
  const passed = new Set(state.pending.passedBy);
  return alivePlayers(state).every((p) => passed.has(p.id));
}

/** Close the reaction window: cancel the play or apply its effect. */
export function resolveReaction(
  state: GameState,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const pending = state.pending;
  if (pending?.kind !== "REACTION") throw new Error("resolveReaction: no reaction pending");

  const { play } = pending;
  // The played cards already sit in the discard pile (moved when staged).
  const cards = play.cardIds.map((id) => {
    const card = findCard(state.discard, id);
    if (!card) throw new Error(`resolveReaction: staged card ${id} missing from discard`);
    return card;
  });

  const next: GameState = { ...state, pending: null };
  if (pending.nullifyCount % 2 === 1) {
    events.push({ type: "PLAY_CANCELLED", playerId: play.playerId, cards });
    return next;
  }
  events.push({ type: "PLAY_RESOLVED", playerId: play.playerId, cards });
  return applyEffect(next, play, cards, ctx, events);
}

function applyEffect(
  state: GameState,
  play: StagedPlay,
  cards: readonly Card[],
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const first = cards[0];
  if (!first) throw new Error("applyEffect: empty play");

  if (cards.length === 2) return stealRandomCard(state, play, ctx, events);

  switch (first.kind) {
    case "SKIP":
      events.push({ type: "TURN_SKIPPED", playerId: play.playerId });
      return endTurn(state, ctx.now, events);

    case "STRIKE": {
      // A Strike hands over the strike count, plus every turn the striker still
      // owed if they were themselves under a Strike (2 -> 4 -> 6 ...).
      const carried = state.turnsRemaining > 1 ? state.turnsRemaining : 0;
      const turnsOwed = carried + state.rules.strikeTurns;
      const targetPlayerId = nextAlivePlayerId(state, play.playerId);
      events.push({ type: "STRIKE_LANDED", targetPlayerId, turnsOwed });
      return startTurn(state, targetPlayerId, turnsOwed, ctx.now, events);
    }

    case "REBOUND": {
      const direction = state.turnDirection === 1 ? -1 : 1;
      events.push({ type: "DIRECTION_REVERSED", direction });
      return endTurn({ ...state, turnDirection: direction }, ctx.now, events);
    }

    case "MIX":
      events.push({ type: "DECK_SHUFFLED", playerId: play.playerId });
      return { ...state, deck: shuffle(state.deck, ctx.rng) };

    case "SCOUT":
      events.push({
        type: "CARDS_SCOUTED",
        playerId: play.playerId,
        cards: peek(state.deck, state.rules.scoutDepth),
      });
      return state;

    case "TRADE":
      return requestTrade(state, play, ctx, events);

    default:
      throw new Error(`applyEffect: ${first.kind} has no effect handler`);
  }
}

/** A resolved target is usable only if still alive with cards to give. */
function usableTarget(state: GameState, play: StagedPlay): PlayerId | null {
  if (play.targetPlayerId === null) return null;
  const target = getPlayer(state, play.targetPlayerId);
  if (!target || target.status !== "ALIVE" || target.hand.length === 0) return null;
  return target.id;
}

function requestTrade(
  state: GameState,
  play: StagedPlay,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const toPlayerId = usableTarget(state, play);
  if (toPlayerId === null) return state; // rulebook 5: empty hand -> no effect
  events.push({ type: "TRADE_REQUESTED", fromPlayerId: play.playerId, toPlayerId });
  return {
    ...state,
    pending: {
      kind: "TRADE_RESPONSE",
      fromPlayerId: play.playerId,
      toPlayerId,
      deadlineAt: deadlineFor(state, "tradeResponseMs", ctx.now),
    },
  };
}

function stealRandomCard(
  state: GameState,
  play: StagedPlay,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const targetId = usableTarget(state, play);
  if (targetId === null) return state;
  const target = requirePlayer(state, targetId);
  const card = ctx.rng.pick(target.hand);
  return transferCard(state, targetId, play.playerId, card.id, "PAIR_STEAL", events);
}

/* ------------------------------------------------------------------------ */
/* Card transfers                                                           */
/* ------------------------------------------------------------------------ */

export function transferCard(
  state: GameState,
  fromPlayerId: PlayerId,
  toPlayerId: PlayerId,
  cardId: CardId,
  reason: "TRADE" | "PAIR_STEAL",
  events: GameEvent[],
): GameState {
  const from = requirePlayer(state, fromPlayerId);
  const to = requirePlayer(state, toPlayerId);
  const card = findCard(from.hand, cardId);
  if (!card) reject("CARD_NOT_IN_HAND", `Card ${cardId} is not in hand`);

  let next = setHand(state, fromPlayerId, removeCards(from.hand, [cardId]));
  next = setHand(next, toPlayerId, [...to.hand, card]);
  events.push({ type: "CARD_TRANSFERRED", fromPlayerId, toPlayerId, reason, card });
  return next;
}

/** The Trade target hands over `cardId`; the initiator keeps their turn. */
export function giveTradeCard(state: GameState, cardId: CardId, events: GameEvent[]): GameState {
  const pending = state.pending;
  if (pending?.kind !== "TRADE_RESPONSE") throw new Error("giveTradeCard: no trade pending");
  const next = transferCard(
    state,
    pending.toPlayerId,
    pending.fromPlayerId,
    cardId,
    "TRADE",
    events,
  );
  return { ...next, pending: null };
}

/* ------------------------------------------------------------------------ */
/* Drawing, Blasts and elimination                                          */
/* ------------------------------------------------------------------------ */

/** The mandatory draw that ends a turn. */
export function drawCard(
  state: GameState,
  playerId: PlayerId,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  if (isEmpty(state.deck)) reject("ACTION_NOT_ALLOWED_NOW", "The deck is empty");
  const player = requirePlayer(state, playerId);
  const { card, deck } = draw(state.deck);
  const next: GameState = { ...state, deck };

  if (!isBlast(card)) {
    events.push({ type: "CARD_DRAWN", playerId, card });
    return endTurn(setHand(next, playerId, [...player.hand, card]), ctx.now, events);
  }

  events.push({ type: "BLAST_DRAWN", playerId });
  const shield = findCardOfKind(player.hand, "SHIELD");
  if (!shield) return eliminate(next, playerId, card, ctx, events);

  events.push({ type: "SHIELD_USED", playerId, shieldCardId: shield.id });
  let shielded = setHand(next, playerId, removeCards(player.hand, [shield.id]));
  shielded = pushDiscard(shielded, [shield]);
  return {
    ...shielded,
    pending: {
      kind: "BLAST_PLACEMENT",
      playerId,
      blastCardId: card.id,
      deadlineAt: deadlineFor(shielded, "blastPlacementMs", ctx.now),
    },
  };
}

/** Put the neutralised Blast back into the deck; the turn then ends. */
export function placeBlast(
  state: GameState,
  position: number,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const pending = state.pending;
  if (pending?.kind !== "BLAST_PLACEMENT") throw new Error("placeBlast: no placement pending");
  const blast: Card = { id: pending.blastCardId, kind: "BLAST" };
  events.push({ type: "BLAST_PLACED", playerId: pending.playerId, position });
  const next: GameState = { ...state, deck: insertAt(state.deck, blast, position), pending: null };
  return endTurn(next, ctx.now, events);
}

function eliminate(
  state: GameState,
  playerId: PlayerId,
  blast: Card,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const player = requirePlayer(state, playerId);
  let next = setHand(state, playerId, []);
  next = pushDiscard(next, [...player.hand, blast]);
  next = {
    ...next,
    players: next.players.map((p) =>
      p.id === playerId ? { ...p, status: "ELIMINATED" as const } : p,
    ),
  };
  events.push({ type: "PLAYER_ELIMINATED", playerId });

  const alive = alivePlayers(next);
  const winner = alive[0];
  if (alive.length === 1 && winner) return finishGame(next, winner.id, events);

  // Owed turns die with the player; the next player starts fresh.
  return startTurn(next, nextAlivePlayerId(next, playerId), 1, ctx.now, events);
}

export function finishGame(state: GameState, winnerId: PlayerId, events: GameEvent[]): GameState {
  events.push({ type: "GAME_FINISHED", winnerId });
  return {
    ...state,
    phase: "FINISHED",
    winnerId,
    currentPlayerId: null,
    turnsRemaining: 0,
    pending: null,
    turnDeadlineAt: null,
  };
}
