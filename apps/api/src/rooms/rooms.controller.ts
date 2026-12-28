import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { createRoom, viewRoom, type RoomView } from '@drafter/domain';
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

  @Post(':roomId/players')
  async join(@Param('roomId') roomId: string, @Body() body: unknown): Promise<{ token: string }> {
    const nickname = (body as { nickname?: unknown } | undefined)?.nickname;
    // A missing nickname is refused like an empty one.
    const result = await this.store.join(roomId, typeof nickname === 'string' ? nickname : '');
    if (result === 'not-found') throw new NotFoundException();
    if (result === 'room-full') throw new ConflictException('Room is full');
    if (result === 'invalid-nickname') throw new BadRequestException('Invalid nickname');
    return result;
  }

  @Get(':roomId')
  async find(
    @Param('roomId') roomId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ roomId: string } & RoomView> {
    const token = authorization?.replace(/^Bearer /, '');
    const found = await this.store.find(roomId, token);
    if (!found) throw new NotFoundException();
    return { roomId, ...viewRoom(found.room, found.viewer) };
  }
}
