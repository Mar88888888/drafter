import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { createRoom } from '@drafter/domain';
import { RoomStore } from './room.store.ts';

@Controller('rooms')
export class RoomsController {
  private readonly store: RoomStore;

  constructor(@Inject(RoomStore) store: RoomStore) {
    this.store = store;
  }

  @Post()
  async create(@Body() body: unknown): Promise<{ roomId: string; token: string }> {
    const nickname = (body as { nickname?: unknown } | undefined)?.nickname;
    const room = typeof nickname === 'string' ? createRoom(nickname) : null;
    if (!room) throw new BadRequestException('Invalid nickname');
    return this.store.create(room);
  }

  @Get(':roomId')
  async find(@Param('roomId') roomId: string): Promise<{ roomId: string }> {
    if (!(await this.store.exists(roomId))) throw new NotFoundException();
    return { roomId };
  }
}
