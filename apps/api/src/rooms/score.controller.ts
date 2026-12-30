import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type { Score, ScoreRefusal } from '@drafter/domain';
import { RoomFeed } from './room.feed.ts';
import { RoomStore } from './room.store.ts';
import { tokenIn } from './token.ts';

/** The score in a request. The domain decides whether the numbers are possible. */
function scoreIn(body: unknown): Score {
  const { own, opponent, shootout } = (body ?? {}) as Record<string, unknown>;
  if (typeof own !== 'number' || typeof opponent !== 'number') {
    throw new BadRequestException('Invalid score');
  }
  if (shootout === undefined) return { own, opponent };
  if (shootout !== 'own' && shootout !== 'opponent') {
    throw new BadRequestException('Invalid shoot-out winner');
  }
  return { own, opponent, shootout };
}

@Controller('rooms/:roomId/score')
export class ScoreController {
  private readonly store: RoomStore;
  private readonly feed: RoomFeed;

  constructor(@Inject(RoomStore) store: RoomStore, @Inject(RoomFeed) feed: RoomFeed) {
    this.store = store;
    this.feed = feed;
  }

  @Put()
  async enter(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const score = scoreIn(body);
    this.answer(roomId, await this.store.enterScore(roomId, tokenIn(authorization), score));
  }

  @Post('confirmation')
  async confirm(
    @Param('roomId') roomId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const score = scoreIn(body);
    this.answer(roomId, await this.store.confirmScore(roomId, tokenIn(authorization), score));
  }

  /** Tells the open pages about the change, or says why there was none. */
  private answer(roomId: string, refusal: ScoreRefusal | 'not-found' | undefined): void {
    if (refusal === 'not-found') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'invalid-score') throw new BadRequestException('Invalid score');
    if (refusal === 'not-completed') throw new ConflictException('The draft is not completed');
    if (refusal === 'task-missing') throw new ConflictException('A player has not kept a task');
    if (refusal === 'outdated') throw new ConflictException('The entered score is another one');
    if (refusal === 'own-score') throw new ConflictException('The other player has to confirm it');
    this.feed.publish(roomId);
  }
}
