import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateAuctionDto } from './dto/create-auction.dto.js';

@Injectable()
export class AuctionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateAuctionDto) {
    const now = new Date();
    const endsAt = new Date(now.getTime() + dto.durationSeconds * 1000);
    const maxExt = (dto.maxExtensionSeconds ?? 300) * 1000; // default 5 min cap
    const maxEndsAt = new Date(endsAt.getTime() + maxExt);

    const auction = await this.prisma.auction.create({
      data: {
        title: dto.title,
        description: dto.description,
        category: dto.category,
        imageUrl: dto.imageUrl,
        sellerId: dto.sellerId,
        startingPrice: dto.startingPrice,
        reservePrice: dto.reservePrice,
        minIncrement: dto.minIncrement ?? 100,
        currentPrice: dto.startingPrice,
        status: 'LIVE',
        startsAt: now,
        endsAt,
        maxEndsAt,
      },
    });

    return {
      ...auction,
      reserveMet: auction.currentPrice >= auction.reservePrice,
      serverNow: now.toISOString(),
    };
  }

  async findAll() {
    const serverNow = new Date().toISOString();
    const auctions = await this.prisma.auction.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { bids: true } },
      },
    });

    return {
      serverNow,
      instanceId: process.env.INSTANCE_ID || 'api-local',
      items: auctions.map(({ reservePrice, ...rest }) => ({
        ...rest,
        reserveMet: rest.currentPrice >= reservePrice,
      })),
    };
  }

  async findOne(id: string) {
    const auction = await this.prisma.auction.findUnique({
      where: { id },
      include: {
        bids: {
          where: { isCancelled: false },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true,
            bidderId: true,
            amountCents: true,
            isAutoBid: true,
            createdAt: true,
            // Note: maxBidCents is intentionally excluded (private proxy ceiling)
          },
        },
      },
    });

    if (!auction) throw new NotFoundException('Auction not found');

    const { reservePrice, ...safeAuction } = auction;
    return {
      ...safeAuction,
      reserveMet: auction.currentPrice >= reservePrice,
      serverNow: new Date().toISOString(),
      instanceId: process.env.INSTANCE_ID || 'api-local',
    };
  }
}