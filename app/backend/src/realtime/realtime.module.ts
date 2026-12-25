import { Module } from '@nestjs/common';
import { AuctionGateway } from './auction.gateway.js';

@Module({
  providers: [AuctionGateway],
  exports: [AuctionGateway],
})
export class RealtimeModule {}