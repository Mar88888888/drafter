import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { RoomStore } from './room.store.ts';

/** Injection token for how often expired rooms are deleted. */
export const SWEEP_MS = Symbol('SWEEP_MS');

/** Deletes expired rooms that nobody opens. A room that is opened is checked right then. */
@Injectable()
export class RoomSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly store: RoomStore;
  private readonly sweepMs: number;
  private timer: NodeJS.Timeout | undefined;

  constructor(@Inject(RoomStore) store: RoomStore, @Inject(SWEEP_MS) sweepMs: number) {
    this.store = store;
    this.sweepMs = sweepMs;
  }

  onModuleInit(): void {
    const sweep = () =>
      void this.store.deleteExpired().catch((error: unknown) => Logger.error(error));
    // Once at the start, for the rooms that expired while the API was down.
    sweep();
    this.timer = setInterval(sweep, this.sweepMs);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }
}
