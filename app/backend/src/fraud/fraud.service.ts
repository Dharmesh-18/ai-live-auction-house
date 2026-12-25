import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface FraudDetectionReport {
  auctionId: string;
  alertsCreated: number;
  flaggedBidderIds: string[];
  details: Array<{
    suspectId: string;
    score: number;
    reasons: string[];
  }>;
}

@Injectable()
export class FraudService {
  constructor(private readonly prisma: PrismaService) {}

  async analyzeAuction(auctionId: string): Promise<FraudDetectionReport> {
    const bids = await this.prisma.bid.findMany({
      where: { auctionId, isCancelled: false },
      orderBy: { createdAt: 'asc' },
    });

    if (bids.length < 2) {
      return { auctionId, alertsCreated: 0, flaggedBidderIds: [], details: [] };
    }

    const ipToBidders = new Map<string, Set<string>>();
    const bidderCounts = new Map<string, number>();
    const rapidPairs = new Map<string, number>();

    for (let i = 0; i < bids.length; i++) {
      const bid = bids[i];
      bidderCounts.set(bid.bidderId, (bidderCounts.get(bid.bidderId) || 0) + 1);

      if (bid.ipAddress) {
        const set = ipToBidders.get(bid.ipAddress) || new Set<string>();
        set.add(bid.bidderId);
        ipToBidders.set(bid.ipAddress, set);
      }

      if (i > 0) {
        const prev = bids[i - 1];
        const gapMs = bid.createdAt.getTime() - prev.createdAt.getTime();
        if (prev.bidderId !== bid.bidderId && gapMs <= 3000) {
          const pairKey = [prev.bidderId, bid.bidderId].sort().join(':');
          rapidPairs.set(pairKey, (rapidPairs.get(pairKey) || 0) + 1);
        }
      }
    }

    const scores = new Map<string, { score: number; reasons: string[] }>();
    const addSignal = (bidderId: string, weight: number, reason: string) => {
      const existing = scores.get(bidderId) || { score: 0, reasons: [] };
      existing.score = Math.min(1, Number((existing.score + weight).toFixed(2)));
      if (!existing.reasons.includes(reason)) {
        existing.reasons.push(reason);
      }
      scores.set(bidderId, existing);
    };

    // Signal 1: Shared IP across multiple bidder accounts
    for (const [ip, bidders] of ipToBidders.entries()) {
      if (bidders.size >= 2) {
        for (const bidderId of bidders) {
          addSignal(
            bidderId,
            0.55,
            `Shared IP address (${ip}) with ${bidders.size - 1} other bidder account(s)`,
          );
        }
      }
    }

    // Signal 2: Rapid ping-pong bidding (< 3s gaps)
    for (const [pairKey, count] of rapidPairs.entries()) {
      if (count >= 3) {
        const [a, b] = pairKey.split(':');
        addSignal(a, 0.3, `Rapid ping-pong bidding (${count} fast alternations)`);
        addSignal(b, 0.3, `Rapid ping-pong bidding (${count} fast alternations)`);
      }
    }

    // Signal 3: Excessive bid share in the auction (>= 40% with at least 4 bids)
    for (const [bidderId, count] of bidderCounts.entries()) {
      const share = count / bids.length;
      if (count >= 4 && share >= 0.4) {
        addSignal(
          bidderId,
          0.25,
          `Disproportionate bid share (${Math.round(share * 100)}% of all bids)`,
        );
      }
    }

    const details: FraudDetectionReport['details'] = [];
    const flaggedBidderIds: string[] = [];
    let alertsCreated = 0;

    for (const [suspectId, data] of scores.entries()) {
      if (data.score >= 0.5) {
        flaggedBidderIds.push(suspectId);
        details.push({ suspectId, score: data.score, reasons: data.reasons });

        await this.prisma.fraudAlert.create({
          data: {
            auctionId,
            suspectId,
            reason: data.reasons.join('; '),
            score: data.score,
            status: 'OPEN',
          },
        });
        alertsCreated++;
      }
    }

    return { auctionId, alertsCreated, flaggedBidderIds, details };
  }

  async listAlerts() {
    return this.prisma.fraudAlert.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        suspect: { select: { id: true, name: true, email: true, isSuspended: true } },
        auction: { select: { id: true, title: true, currentPrice: true } },
      },
    });
  }

  async updateAlertStatus(alertId: string, status: 'DISMISSED' | 'CONFIRMED') {
    return this.prisma.fraudAlert.update({
      where: { id: alertId },
      data: { status },
    });
  }

  async cancelBid(bidId: string) {
    return this.prisma.bid.update({
      where: { id: bidId },
      data: { isCancelled: true },
    });
  }

  async suspendUser(userId: string, isSuspended = true) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { isSuspended },
    });
  }
}