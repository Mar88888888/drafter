import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  type MessageEvent,
  NotFoundException,
  Param,
  Post,
  Put,
  Sse,
} from '@nestjs/common';
import {
  createRoom,
  isClaim,
  isDraftMode,
  viewRoom,
  type PickRefusal,
  type RoomView,
  type StartRefusal,
  type TaskVisibilityRefusal,
} from '@drafter/domain';
import { Observable } from 'rxjs';
import { RoomFeed } from './room.feed.ts';
import { RoomStore } from './room.store.ts';
import { tokenIn } from './token.ts';

@Controller('rooms')
export class RoomsController {
  private readonly store: RoomStore;

  private readonly feed: RoomFeed;

  constructor(@Inject(RoomStore) store: RoomStore, @Inject(RoomFeed) feed: RoomFeed) {
    this.store = store;
    this.feed = feed;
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
    this.feed.publish(roomId);
    return result;
  }

  @Put(':roomId/mode')
  async setMode(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const mode = (body as { mode?: unknown } | undefined)?.mode;
    if (!isDraftMode(mode)) throw new BadRequestException('Invalid mode');
    this.answer(roomId, await this.store.setMode(roomId, tokenIn(authorization), mode));
  }

  @Put(':roomId/tasks')
  async setTasks(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const { on, revealed } = (body ?? {}) as { on?: unknown; revealed?: unknown };
    const setting =
      typeof on === 'boolean' ? { on } : typeof revealed === 'boolean' ? { revealed } : undefined;
    if (!setting) throw new BadRequestException('Invalid task setting');
    const token = tokenIn(authorization);
    this.answer(roomId, await this.store.setTaskSetting(roomId, token, setting));
  }

  @Post(':roomId/start')
  async start(
    @Param('roomId') roomId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    this.answer(roomId, await this.store.start(roomId, tokenIn(authorization)));
  }

  @Put(':roomId/formation')
  async chooseFormation(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const formation = (body as { formation?: unknown } | undefined)?.formation;
    const refusal = await this.store.chooseFormation(
      roomId,
      tokenIn(authorization),
      typeof formation === 'string' ? formation : '',
    );
    if (refusal === 'not-found') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'not-offered') throw new BadRequestException('Formation was not offered');
    if (refusal === 'not-started') throw new ConflictException('The draft has not started');
    if (refusal === 'already-chosen') throw new ConflictException('Formation already chosen');
    this.feed.publish(roomId);
  }

  @Post(':roomId/slots/:slot/cards')
  async offer(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    this.picked(roomId, await this.store.offer(roomId, tokenIn(authorization), Number(slot)));
  }

  @Put(':roomId/slots/:slot/card')
  async pick(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const card = (body as { card?: unknown } | undefined)?.card;
    const index = typeof card === 'number' ? card : Number.NaN;
    const token = tokenIn(authorization);
    this.picked(roomId, await this.store.pick(roomId, token, Number(slot), index));
  }

  @Put(':roomId/task')
  async keepTask(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const task = (body as { task?: unknown } | undefined)?.task;
    const refusal = await this.store.keepTask(
      roomId,
      tokenIn(authorization),
      typeof task === 'string' ? task : '',
    );
    if (refusal === 'not-found') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'not-offered') throw new BadRequestException('Task was not dealt');
    if (refusal === 'not-dealt') throw new ConflictException('No tasks have been dealt');
    if (refusal === 'already-kept') throw new ConflictException('Task already kept');
    this.feed.publish(roomId);
  }

  @Put(':roomId/task/claim')
  async markTask(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const claim = (body as { claim?: unknown } | undefined)?.claim;
    if (!isClaim(claim)) throw new BadRequestException('Invalid claim');
    const refusal = await this.store.markTask(roomId, tokenIn(authorization), claim);
    if (refusal === 'not-found') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'no-task') throw new ConflictException('There is no task to mark');
    if (refusal === 'score-not-final') throw new ConflictException('The score is not final');
    if (refusal === 'already-marked') throw new ConflictException('Task already marked');
    this.feed.publish(roomId);
  }

  @Get(':roomId')
  async find(
    @Param('roomId') roomId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<{ roomId: string } & RoomView> {
    const { room, viewer } = await this.findRoom(roomId, authorization);
    // A player opening or reloading the room is activity. Anyone else opening the link isn't.
    if (viewer !== undefined) await this.store.touch(roomId);
    const squads = await this.store.squads(roomId);
    return { roomId, ...viewRoom(room, viewer, this.feed.connected(roomId), squads) };
  }

  /** Stays open for as long as a player's page does, and sends the room whenever it changes. */
  @Sse(':roomId/events')
  async events(
    @Param('roomId') roomId: string,
    @Headers('authorization') authorization?: string,
  ): Promise<Observable<MessageEvent>> {
    const { viewer } = await this.findRoom(roomId, authorization);
    if (viewer === undefined) throw new ForbiddenException();
    return new Observable((subscriber) =>
      this.feed.open(roomId, {
        seat: viewer,
        send: (view) => subscriber.next({ data: { roomId, ...view } }),
      }),
    );
  }

  /** Tells the open pages about a change to the lobby, or says why there was none. */
  private answer(
    roomId: string,
    refusal: StartRefusal | TaskVisibilityRefusal | 'not-found' | undefined,
  ): void {
    if (refusal === 'not-found') throw new NotFoundException();
    if (refusal === 'not-creator') throw new ForbiddenException('Only the creator can do that');
    if (refusal === 'started') throw new ConflictException('The draft has started');
    if (refusal === 'no-opponent') throw new ConflictException('There is no opponent yet');
    if (refusal === 'tasks-off') throw new ConflictException('Tasks are off');
    this.feed.publish(roomId);
  }

  /** Tells the open pages about new cards or a pick, or says why there was none. */
  private picked(roomId: string, refusal: PickRefusal | 'not-found' | undefined): void {
    if (refusal === 'not-found' || refusal === 'no-position') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'not-offered') throw new BadRequestException('Card was not offered');
    if (refusal === 'not-started') throw new ConflictException('The draft has not started');
    if (refusal === 'no-formation') throw new ConflictException('No formation chosen yet');
    if (refusal === 'filled') throw new ConflictException('The position has a card');
    this.feed.publish(roomId);
  }

  private async findRoom(roomId: string, authorization: string | undefined) {
    const found = await this.store.find(roomId, tokenIn(authorization));
    if (!found) throw new NotFoundException();
    return found;
  }
}
