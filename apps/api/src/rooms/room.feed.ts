import { Inject, Injectable, Logger } from '@nestjs/common';
import { viewRoom, type RoomView } from '@drafter/domain';
import { RoomStore } from './room.store.ts';

interface Page {
  seat: number;
  send: (view: RoomView) => void;
}

/**
 * The open pages of each room. A player is offline while none of the pages is theirs. This is kept
 * in memory, so it holds for one API process.
 */
@Injectable()
export class RoomFeed {
  private readonly store: RoomStore;
  private readonly pages = new Map<string, Set<Page>>();
  private readonly sending = new Map<string, Promise<void>>();

  constructor(@Inject(RoomStore) store: RoomStore) {
    this.store = store;
  }

  connected(roomId: string): Set<number> {
    return new Set([...(this.pages.get(roomId) ?? [])].map((page) => page.seat));
  }

  /** Adds a page and returns the function that removes it. */
  open(roomId: string, page: Page): () => void {
    const pages = this.pages.get(roomId) ?? new Set<Page>();
    this.pages.set(roomId, pages.add(page));
    this.publish(roomId);
    return () => {
      pages.delete(page);
      if (pages.size === 0) this.pages.delete(roomId);
      this.publish(roomId);
    };
  }

  /** Sends every open page of the room what its player may see now. */
  publish(roomId: string): void {
    // One after another for each room, so that an older state never arrives after a newer one.
    const next = (this.sending.get(roomId) ?? Promise.resolve())
      .then(() => this.send(roomId))
      .catch((error: unknown) => Logger.error(error))
      .finally(() => {
        if (this.sending.get(roomId) === next) this.sending.delete(roomId);
      });
    this.sending.set(roomId, next);
  }

  private async send(roomId: string): Promise<void> {
    if (!this.pages.has(roomId)) return;
    const found = await this.store.find(roomId);
    if (!found) return;
    const squads = await this.store.squads(roomId);
    const connected = this.connected(roomId);
    for (const page of this.pages.get(roomId) ?? []) {
      page.send(viewRoom(found.room, page.seat, connected, squads));
    }
  }
}
