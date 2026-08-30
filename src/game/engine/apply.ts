import { findCard, isMatchingPair, isPlayableAlone, requiresTarget } from "../cards/predicates";
import { isValidInsertPosition, randomInsertPosition } from "../deck/deck";
import { dealInitialSetup } from "../deck/setup";
import { validateRules } from "../rules/composition";
import {
  type DrawCardAction,
  type GameAction,
  type GameEvent,
  type GameState,
  type GiveCardAction,
  type PassReactionAction,
  type PlaceBlastAction,
  type Player,
  type PlayCardAction,
  type PlayerId,
  type PlayNullifyAction,
  type PlayPairAction,
  type StartGameAction,
  type TimeoutAction,
} from "../types";
import {
  addNullify,
  drawCard,
  everyoneHasPassed,
  giveTradeCard,
  placeBlast,
  resolveReaction,
  stagePlay,
} from "./effects";
import { EngineRejection, failure, reject } from "./errors";
import { getPlayer, playersBySeat, requirePlayer } from "./helpers";
import { startTurn } from "./turn";
import { type ApplyResult, type EngineContext } from "./types";

/**
 * The engine entry point. Validates `action` against `state`, and either
 * returns the next state plus the events that explain it, or a `GameError`.
 *
 * - Pure and deterministic: same `(state, action, ctx)` -> same result.
 * - Never mutates `state`.
 * - `state.version` is incremented on every success.
 */
export function apply(state: GameState, action: GameAction, ctx: EngineContext): ApplyResult {
  const events: GameEvent[] = [];
  try {
    const next = dispatch(state, action, ctx, events);
    return { ok: true, state: { ...next, version: state.version + 1 }, events };
  } catch (error) {
    if (error instanceof EngineRejection) return failure(error.code, error.message);
    throw error;
  }
}

function dispatch(
  state: GameState,
  action: GameAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  switch (action.type) {
    case "START_GAME":
      return handleStartGame(state, action, ctx, events);
    case "PLAY_CARD":
      return handlePlayCard(state, action, ctx, events);
    case "PLAY_PAIR":
      return handlePlayPair(state, action, ctx, events);
    case "PLAY_NULLIFY":
      return handlePlayNullify(state, action, ctx, events);
    case "PASS_REACTION":
      return handlePassReaction(state, action, ctx, events);
    case "GIVE_CARD":
      return handleGiveCard(state, action, events);
    case "PLACE_BLAST":
      return handlePlaceBlast(state, action, ctx, events);
    case "DRAW_CARD":
      return handleDrawCard(state, action, ctx, events);
    case "TIMEOUT":
      return handleTimeout(state, action, ctx, events);
  }
}

/* ------------------------------------------------------------------------ */
/* Shared guards                                                            */
/* ------------------------------------------------------------------------ */

function requirePlaying(state: GameState): void {
  if (state.phase === "WAITING") reject("GAME_NOT_STARTED", "The game has not started");
  if (state.phase === "FINISHED") reject("GAME_FINISHED", "The game is over");
}

/** The acting player must exist and be alive in a running game. */
function requireLivingPlayer(state: GameState, playerId: PlayerId): Player {
  requirePlaying(state);
  const player = requirePlayer(state, playerId);
  if (player.status !== "ALIVE") reject("PLAYER_ELIMINATED", "You have been eliminated");
  return player;
}

/** The acting player must be the current player with nothing pending. */
function requireFreeTurn(state: GameState, playerId: PlayerId): Player {
  const player = requireLivingPlayer(state, playerId);
  if (state.pending !== null) {
    reject("ACTION_NOT_ALLOWED_NOW", `Waiting on ${describePending(state)}`);
  }
  if (state.currentPlayerId !== playerId) reject("NOT_YOUR_TURN", "It is not your turn");
  return player;
}

function requireTarget(state: GameState, playerId: PlayerId, targetPlayerId: PlayerId): void {
  if (targetPlayerId === playerId) reject("INVALID_TARGET", "You cannot target yourself");
  const target = getPlayer(state, targetPlayerId);
  if (!target) reject("INVALID_TARGET", `Player ${targetPlayerId} is not in this game`);
  if (target.status !== "ALIVE") reject("INVALID_TARGET", "That player has been eliminated");
}

function describePending(state: GameState): string {
  switch (state.pending?.kind) {
    case "REACTION":
      return "the reaction window";
    case "TRADE_RESPONSE":
      return "a trade response";
    case "BLAST_PLACEMENT":
      return "a Blast placement";
    default:
      return "nothing";
  }
}

/* ------------------------------------------------------------------------ */
/* Handlers                                                                 */
/* ------------------------------------------------------------------------ */

function handleStartGame(
  state: GameState,
  action: StartGameAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  if (state.phase !== "WAITING") reject("GAME_ALREADY_STARTED", "The game has already started");
  requirePlayer(state, action.playerId);

  const seats = playersBySeat(state);
  const count = seats.length;
  if (count < state.rules.minPlayers) {
    reject("NOT_ENOUGH_PLAYERS", `Need at least ${state.rules.minPlayers} players, have ${count}`);
  }
  if (count > state.rules.maxPlayers) {
    reject("TOO_MANY_PLAYERS", `At most ${state.rules.maxPlayers} players, have ${count}`);
  }
  const problems = validateRules(state.rules, count);
  if (problems.length > 0) reject("NOT_ENOUGH_PLAYERS", problems.join("; "));

  const { hands, deck } = dealInitialSetup(state.rules, count, ctx.rng);
  const players = seats.map((p, i) => ({ ...p, status: "ALIVE" as const, hand: hands[i] ?? [] }));
  const first = players[0] as Player;

  events.push({ type: "GAME_STARTED", firstPlayerId: first.id });
  return startTurn(
    {
      ...state,
      phase: "PLAYING",
      players,
      deck,
      discard: [],
      turnDirection: 1,
      winnerId: null,
    },
    first.id,
    1,
    ctx.now,
    events,
  );
}

function handlePlayCard(
  state: GameState,
  action: PlayCardAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const player = requireFreeTurn(state, action.playerId);
  const card = findCard(player.hand, action.cardId);
  if (!card) reject("CARD_NOT_IN_HAND", `Card ${action.cardId} is not in your hand`);
  if (!isPlayableAlone(card)) {
    reject("CARD_NOT_PLAYABLE", `${card.kind} cannot be played on its own`);
  }

  let targetPlayerId: PlayerId | null = null;
  if (requiresTarget(card)) {
    if (!action.targetPlayerId) reject("TARGET_REQUIRED", `${card.kind} needs a target player`);
    requireTarget(state, action.playerId, action.targetPlayerId);
    targetPlayerId = action.targetPlayerId;
  }

  return stagePlay(
    state,
    { playerId: action.playerId, cardIds: [card.id], targetPlayerId },
    ctx,
    events,
  );
}

function handlePlayPair(
  state: GameState,
  action: PlayPairAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const player = requireFreeTurn(state, action.playerId);
  const [aId, bId] = action.cardIds;
  const a = findCard(player.hand, aId);
  const b = findCard(player.hand, bId);
  if (!a) reject("CARD_NOT_IN_HAND", `Card ${aId} is not in your hand`);
  if (!b) reject("CARD_NOT_IN_HAND", `Card ${bId} is not in your hand`);
  if (!isMatchingPair(a, b)) reject("NOT_A_PAIR", "Those two cards are not a matching pair");
  requireTarget(state, action.playerId, action.targetPlayerId);

  return stagePlay(
    state,
    { playerId: action.playerId, cardIds: [a.id, b.id], targetPlayerId: action.targetPlayerId },
    ctx,
    events,
  );
}

function handlePlayNullify(
  state: GameState,
  action: PlayNullifyAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  const player = requireLivingPlayer(state, action.playerId);
  if (state.pending?.kind !== "REACTION") {
    reject("NO_REACTION_PENDING", "There is nothing to Nullify right now");
  }
  const card = findCard(player.hand, action.cardId);
  if (!card) reject("CARD_NOT_IN_HAND", `Card ${action.cardId} is not in your hand`);
  if (card.kind !== "NULLIFY") reject("CARD_NOT_PLAYABLE", "Only a Nullify can be played now");
  return addNullify(state, action.playerId, card.id, ctx, events);
}

function handlePassReaction(
  state: GameState,
  action: PassReactionAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  requireLivingPlayer(state, action.playerId);
  const pending = state.pending;
  if (pending?.kind !== "REACTION") {
    reject("NO_REACTION_PENDING", "There is no reaction window to pass on");
  }
  if (pending.passedBy.includes(action.playerId)) {
    reject("ALREADY_PASSED", "You have already passed");
  }
  const next: GameState = {
    ...state,
    pending: { ...pending, passedBy: [...pending.passedBy, action.playerId] },
  };
  return everyoneHasPassed(next) ? resolveReaction(next, ctx, events) : next;
}

function handleGiveCard(state: GameState, action: GiveCardAction, events: GameEvent[]): GameState {
  const player = requireLivingPlayer(state, action.playerId);
  const pending = state.pending;
  if (pending?.kind !== "TRADE_RESPONSE" || pending.toPlayerId !== action.playerId) {
    reject("ACTION_NOT_ALLOWED_NOW", "Nobody is asking you for a card");
  }
  if (!findCard(player.hand, action.cardId)) {
    reject("CARD_NOT_IN_HAND", `Card ${action.cardId} is not in your hand`);
  }
  return giveTradeCard(state, action.cardId, events);
}

function handlePlaceBlast(
  state: GameState,
  action: PlaceBlastAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  requireLivingPlayer(state, action.playerId);
  const pending = state.pending;
  if (pending?.kind !== "BLAST_PLACEMENT" || pending.playerId !== action.playerId) {
    reject("ACTION_NOT_ALLOWED_NOW", "You have no Blast to place");
  }
  if (!isValidInsertPosition(state.deck, action.position)) {
    reject("INVALID_POSITION", `Position must be between 0 and ${state.deck.length}`);
  }
  return placeBlast(state, action.position, ctx, events);
}

function handleDrawCard(
  state: GameState,
  action: DrawCardAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  requireFreeTurn(state, action.playerId);
  return drawCard(state, action.playerId, ctx, events);
}

/**
 * Fired by the server scheduler when a deadline passes. The engine re-checks
 * the deadline so a mis-scheduled or replayed timeout can never act early.
 */
function handleTimeout(
  state: GameState,
  action: TimeoutAction,
  ctx: EngineContext,
  events: GameEvent[],
): GameState {
  requirePlaying(state);
  if (!state.rules.timers) reject("ACTION_NOT_ALLOWED_NOW", "Timers are disabled for this game");

  const pending = state.pending;
  if (pending !== null) {
    requireDeadlinePassed(pending.deadlineAt, action.now);
    switch (pending.kind) {
      case "REACTION":
        events.push({ type: "TIMED_OUT", playerId: pending.play.playerId, what: "REACTION" });
        return resolveReaction(state, ctx, events);
      case "TRADE_RESPONSE": {
        events.push({ type: "TIMED_OUT", playerId: pending.toPlayerId, what: "TRADE" });
        const giver = requirePlayer(state, pending.toPlayerId);
        return giveTradeCard(state, ctx.rng.pick(giver.hand).id, events);
      }
      case "BLAST_PLACEMENT":
        events.push({ type: "TIMED_OUT", playerId: pending.playerId, what: "PLACEMENT" });
        return placeBlast(state, randomInsertPosition(state.deck, ctx.rng), ctx, events);
    }
  }

  const current = state.currentPlayerId;
  if (current === null) reject("ACTION_NOT_ALLOWED_NOW", "No turn is in progress");
  requireDeadlinePassed(state.turnDeadlineAt, action.now);
  events.push({ type: "TIMED_OUT", playerId: current, what: "TURN" });
  return drawCard(state, current, ctx, events);
}

function requireDeadlinePassed(deadlineAt: number | null, now: number): void {
  if (deadlineAt === null) reject("ACTION_NOT_ALLOWED_NOW", "No deadline is armed");
  if (now < deadlineAt) reject("ACTION_NOT_ALLOWED_NOW", "The deadline has not passed yet");
}
