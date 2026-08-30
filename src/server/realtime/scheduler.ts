import { type DeadlineOutcome } from "../games/service";

export interface SchedulerDeps {
  /** Fire the game's pending timeout if due; returns what to wait for next. */
  readonly expire: (gameId: string) => Promise<DeadlineOutcome>;
  readonly now?: () => number;
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
  /** Never sleep longer than this, so a missed re-arm self-heals. */
  readonly maxDelayMs?: number;
}

export interface DeadlineScheduler {
  /** Make sure a timer fires at (or soon after) `deadlineAt`; `null` cancels. */
  arm(gameId: string, deadlineAt: number | null): void;
  /** Fire now if due and re-arm from the outcome (used by lazy sweeps). */
  sweep(gameId: string): Promise<DeadlineOutcome>;
  cancel(gameId: string): void;
  armed(gameId: string): number | null;
  cancelAll(): void;
}

/**
 * One timer per game, re-armed from every commit. The engine re-validates
 * deadlines itself, so firing early or twice is harmless — this only has to
 * be *timely*, never precise.
 */
export function createDeadlineScheduler(deps: SchedulerDeps): DeadlineScheduler {
  const now = deps.now ?? (() => Date.now());
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const maxDelayMs = deps.maxDelayMs ?? 60_000;

  const timers = new Map<string, { handle: unknown; deadlineAt: number }>();
  const inFlight = new Map<string, Promise<DeadlineOutcome>>();

  function cancel(gameId: string): void {
    const timer = timers.get(gameId);
    if (!timer) return;
    clearTimer(timer.handle);
    timers.delete(gameId);
  }

  function arm(gameId: string, deadlineAt: number | null): void {
    const existing = timers.get(gameId);
    if (deadlineAt === null) {
      cancel(gameId);
      return;
    }
    if (existing && existing.deadlineAt === deadlineAt) return;
    cancel(gameId);
    const delay = Math.min(Math.max(0, deadlineAt - now()), maxDelayMs);
    const handle = setTimer(() => {
      timers.delete(gameId);
      void sweep(gameId);
    }, delay);
    timers.set(gameId, { handle, deadlineAt });
  }

  function sweep(gameId: string): Promise<DeadlineOutcome> {
    const running = inFlight.get(gameId);
    if (running) return running;
    const run = deps
      .expire(gameId)
      .then((outcome) => {
        arm(gameId, outcome.nextDeadlineAt);
        return outcome;
      })
      .catch((error: unknown) => {
        console.error(`deadline sweep failed for game ${gameId}`, error);
        const outcome: DeadlineOutcome = { fired: false, nextDeadlineAt: null };
        return outcome;
      })
      .finally(() => inFlight.delete(gameId));
    inFlight.set(gameId, run);
    return run;
  }

  return {
    arm,
    sweep,
    cancel,
    armed: (gameId) => timers.get(gameId)?.deadlineAt ?? null,
    cancelAll() {
      for (const gameId of [...timers.keys()]) cancel(gameId);
    },
  };
}
