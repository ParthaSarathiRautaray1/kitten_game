import "server-only";

import { createLocalBus, type GameBus } from "../realtime/bus";
import { createRealtimeBroadcaster } from "../realtime/broadcaster";
import { createDeadlineScheduler, type DeadlineScheduler } from "../realtime/scheduler";
import { prismaGameStore } from "./prisma-store";
import { createGameService, type GameService } from "./service";

/**
 * The production wiring: Prisma store → GameService → realtime bus and the
 * deadline scheduler. Created lazily on first use so importing server modules
 * never needs a database, and cached on `globalThis` across dev hot reloads.
 */
export interface Runtime {
  readonly service: GameService;
  readonly bus: GameBus;
  readonly scheduler: DeadlineScheduler;
}

const globalForRuntime = globalThis as unknown as { blastDeckRuntime?: Runtime };

export function getRuntime(): Runtime {
  if (globalForRuntime.blastDeckRuntime) return globalForRuntime.blastDeckRuntime;

  const bus = createLocalBus();
  // The scheduler needs the service and the service needs the broadcaster
  // (which needs the scheduler); a late-bound lookup breaks the cycle.
  const holder: { service?: GameService } = {};
  const scheduler = createDeadlineScheduler({
    expire: (gameId) => {
      if (!holder.service) throw new Error("runtime not initialised");
      return holder.service.expireDeadline(gameId);
    },
  });
  const service = createGameService({
    store: prismaGameStore,
    broadcaster: createRealtimeBroadcaster(bus, scheduler),
  });
  holder.service = service;

  const runtime: Runtime = { service, bus, scheduler };
  if (process.env.NODE_ENV !== "production") globalForRuntime.blastDeckRuntime = runtime;
  return runtime;
}

export function getGameService(): GameService {
  return getRuntime().service;
}
