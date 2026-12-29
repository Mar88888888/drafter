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
import type { SwapRefusal } from '@drafter/domain';
import { RoomFeed } from './room.feed.ts';
import { RoomStore } from './room.store.ts';
import { tokenIn } from './token.ts';

@Controller('rooms/:roomId/swaps/:slot')
export class SwapsController {
  private readonly store: RoomStore;
  private readonly feed: RoomFeed;

  constructor(@Inject(RoomStore) store: RoomStore, @Inject(RoomFeed) feed: RoomFeed) {
    this.store = store;
    this.feed = feed;
  }

  @Post()
  async request(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    this.answer(roomId, await this.store.requestSwap(roomId, tokenIn(authorization), Number(slot)));
  }

  @Post('approval')
  async approve(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const offer = (body as { offer?: unknown } | undefined)?.offer;
    if (offer !== 'five' && offer !== 'one') throw new BadRequestException('Invalid offer');
    const token = tokenIn(authorization);
    this.answer(roomId, await this.store.approveSwap(roomId, token, Number(slot), offer));
  }

  @Post('refusal')
  async refuse(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    this.answer(roomId, await this.store.refuseSwap(roomId, tokenIn(authorization), Number(slot)));
  }

  @Put('card')
  async take(
    @Param('roomId') roomId: string,
    @Param('slot') slot: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ): Promise<void> {
    const card = (body as { card?: unknown } | undefined)?.card;
    const index = typeof card === 'number' ? card : Number.NaN;
    const token = tokenIn(authorization);
    this.answer(roomId, await this.store.takeSwapCard(roomId, token, Number(slot), index));
  }

  /** Tells the open pages about the change, or says why there was none. */
  private answer(roomId: string, refusal: SwapRefusal | 'not-found' | undefined): void {
    if (refusal === 'not-found' || refusal === 'no-position') throw new NotFoundException();
    if (refusal === 'not-player') throw new ForbiddenException();
    if (refusal === 'not-offered') throw new BadRequestException('Card was not offered');
    if (refusal === 'not-completed') throw new ConflictException('The draft is not completed');
    if (refusal === 'score-entered') throw new ConflictException('The score has been entered');
    if (refusal === 'no-request') throw new ConflictException('There is no such swap request');
    this.feed.publish(roomId);
  }
}
