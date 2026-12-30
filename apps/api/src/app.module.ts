import { type DynamicModule, Module } from '@nestjs/common';
import { DATABASE, type Database } from './db/database.ts';
import { CLOCK, type Clock } from './clock.ts';
import { HealthController } from './health.controller.ts';
import { RoomFeed } from './rooms/room.feed.ts';
import { RoomStore } from './rooms/room.store.ts';
import { RoomSweeper, SWEEP_MS } from './rooms/room.sweeper.ts';
import { RoomsController } from './rooms/rooms.controller.ts';
import { ScoreController } from './rooms/score.controller.ts';
import { SwapsController } from './rooms/swaps.controller.ts';

interface Options {
  now?: Clock;
  sweepMs?: number | undefined;
}

@Module({})
export class AppModule {
  static forRoot(
    database: Database,
    { now = () => new Date(), sweepMs = 60_000 }: Options = {},
  ): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, RoomsController, ScoreController, SwapsController],
      providers: [
        { provide: DATABASE, useValue: database },
        { provide: CLOCK, useValue: now },
        { provide: SWEEP_MS, useValue: sweepMs },
        RoomStore,
        RoomFeed,
        RoomSweeper,
      ],
    };
  }
}
