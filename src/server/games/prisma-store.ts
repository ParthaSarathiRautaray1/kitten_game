import "server-only";

import { GameNotFoundError } from "../db/errors";
import { gameRepository } from "../db/game-repository";
import { type GameStore, type StoredGame } from "./store";

/** `GameStore` backed by Prisma via `gameRepository`. */
export const prismaGameStore: GameStore = {
  async create(input): Promise<StoredGame> {
    const game = await gameRepository.create(input);
    return {
      id: game.id,
      code: game.code,
      hostId: game.hostId,
      seed: game.seed,
      state: game.state,
    };
  },

  async findById(gameId) {
    try {
      const game = await gameRepository.findById(gameId);
      return {
        id: game.id,
        code: game.code,
        hostId: game.hostId,
        seed: game.seed,
        state: game.state,
      };
    } catch (error) {
      if (error instanceof GameNotFoundError) return null;
      throw error;
    }
  },

  async findByCode(code) {
    try {
      const game = await gameRepository.findByCode(code);
      return {
        id: game.id,
        code: game.code,
        hostId: game.hostId,
        seed: game.seed,
        state: game.state,
      };
    } catch (error) {
      if (error instanceof GameNotFoundError) return null;
      throw error;
    }
  },

  findAppliedAction: (gameId, actionId) => gameRepository.findAppliedAction(gameId, actionId),
  saveLobbyState: (input) => gameRepository.saveLobbyState(input),
  commitAction: (input) => gameRepository.commitAction(input),
};
