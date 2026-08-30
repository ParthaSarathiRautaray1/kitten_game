import { nextDeadlineAt } from "../games/deadlines";
import { type Broadcaster } from "../games/store";
import { type GameBus } from "./bus";
import { type DeadlineScheduler } from "./scheduler";

/**
 * The production `Broadcaster`: every committed transition is fanned out to
 * live connections and (re)arms the game's deadline timer.
 */
export function createRealtimeBroadcaster(bus: GameBus, scheduler: DeadlineScheduler): Broadcaster {
  return {
    async publish(gameId, state, events) {
      scheduler.arm(gameId, nextDeadlineAt(state));
      bus.publish(gameId, { state, events });
    },
  };
}
