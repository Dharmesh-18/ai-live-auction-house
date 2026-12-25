import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL } from '../lib/api';
import type { BidUpdatePayload } from '../types/auction';

export function useAuctionSocket(
  auctionId: string | undefined,
  onBidUpdate: (payload: BidUpdatePayload) => void,
) {
  useEffect(() => {
    if (!auctionId) return;

    const socket: Socket = io(API_URL, {
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('auction:join', { auctionId });
    });

    socket.on('bid:updated', onBidUpdate);

    return () => {
      socket.emit('auction:leave', { auctionId });
      socket.disconnect();
    };
  }, [auctionId, onBidUpdate]);
}