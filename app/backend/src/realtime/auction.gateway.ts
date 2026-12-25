import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { BidPlacementResult } from '../bids/bids.service.js';

@WebSocketGateway({
  cors: { origin: '*' },
})
export class AuctionGateway {
  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('auction:join')
  handleJoinAuction(
    @MessageBody() data: { auctionId: string },
    @ConnectedSocket() client: Socket,
  ) {
    client.join(`auction:${data.auctionId}`);
    return {
      joined: data.auctionId,
      serverNow: new Date().toISOString(),
      instanceId: process.env.INSTANCE_ID || 'api-local',
    };
  }

  @SubscribeMessage('auction:leave')
  handleLeaveAuction(
    @MessageBody() data: { auctionId: string },
    @ConnectedSocket() client: Socket,
  ) {
    client.leave(`auction:${data.auctionId}`);
    return { left: data.auctionId };
  }

  @SubscribeMessage('clock:sync')
  handleClockSync() {
    return {
      serverNow: new Date().toISOString(),
      instanceId: process.env.INSTANCE_ID || 'api-local',
    };
  }

  broadcastBidUpdate(result: BidPlacementResult) {
    // Public event: never leak secret maxBidCents
    this.server.to(`auction:${result.auctionId}`).emit('bid:updated', {
      auctionId: result.auctionId,
      currentPrice: result.currentPrice,
      currentWinnerId: result.currentWinnerId,
      reserveMet: result.reserveMet,
      endsAt: result.endsAt,
      serverNow: result.serverNow,
      extended: result.extended,
      extensionCount: result.extensionCount,
      instanceId: result.instanceId,
    });
  }
}