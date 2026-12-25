import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { BidsService } from './bids.service.js';
import { PlaceBidDto } from './dto/place-bid.dto.js';
import { AuctionGateway } from '../realtime/auction.gateway.js';

@Controller('bids')
export class BidsController {
  constructor(
    private readonly bidsService: BidsService,
    private readonly auctionGateway: AuctionGateway,
  ) {}

  @Post()
  async placeBid(@Body() dto: PlaceBidDto, @Req() req: Request) {
    const ipAddress =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress;

    const result = await this.bidsService.placeBid({
      ...dto,
      ipAddress: dto.ipAddress ?? ipAddress,
    });

    this.auctionGateway.broadcastBidUpdate(result);
    return result;
  }
}