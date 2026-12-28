import { type DynamicModule, Module } from '@nestjs/common';
import { DATABASE, type Database } from './db/database.ts';
import { HealthController } from './health.controller.ts';
import { RoomFeed } from './rooms/room.feed.ts';
import { RoomStore } from './rooms/room.store.ts';
import { RoomsController } from './rooms/rooms.controller.ts';

@Module({})
export class AppModule {
  static forRoot(database: Database): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, RoomsController],
      providers: [{ provide: DATABASE, useValue: database }, RoomStore, RoomFeed],
    };
  }
}
