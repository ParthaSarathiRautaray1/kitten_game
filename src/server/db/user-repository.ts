import "server-only";

import { type PrismaClient } from "@/generated/prisma/client";
import { DISPLAY_NAME_MAX } from "@/types/user";
import { getPrisma } from "./client";

export interface UserRecord {
  readonly id: string;
  readonly displayName: string;
  readonly isGuest: boolean;
}

/** Data access for users. Guests only until the auth module adds credentials. */
export const userRepository = {
  async createGuest(displayName: string, db: PrismaClient = getPrisma()): Promise<UserRecord> {
    const row = await db.user.create({
      data: { displayName: displayName.slice(0, DISPLAY_NAME_MAX), isGuest: true },
      select: { id: true, displayName: true, isGuest: true },
    });
    return row;
  },

  async findById(id: string, db: PrismaClient = getPrisma()): Promise<UserRecord | null> {
    return db.user.findUnique({
      where: { id },
      select: { id: true, displayName: true, isGuest: true },
    });
  },

  async rename(id: string, displayName: string, db: PrismaClient = getPrisma()): Promise<void> {
    await db.user.update({
      where: { id },
      data: { displayName: displayName.slice(0, DISPLAY_NAME_MAX) },
    });
  },

  /** Bump `lastSeenAt`; best-effort, never awaited on the hot path. */
  async touch(id: string, db: PrismaClient = getPrisma()): Promise<void> {
    await db.user.updateMany({ where: { id }, data: { lastSeenAt: new Date() } });
  },
};
