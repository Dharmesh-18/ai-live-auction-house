import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PlaceBidDto } from './dto/place-bid.dto.js';

const ANTI_SNIPE_WINDOW_MS = 30_000; // 30 seconds
const ANTI_SNIPE_EXTENSION_MS = 30_000; // extend by 30 seconds

interface LockedAuctionRow {
  id: string;
  sellerId: string;
  startingPrice: number;
  reservePrice: number;
  minIncrement: number;
  currentPrice: number;
  currentWinnerId: string | null;
  status: string;
  endsAt: Date;
  maxEndsAt: Date;
  extensionCount: number;
}

export interface BidPlacementResult {
  auctionId: string;
  currentPrice: number;
  currentWinnerId: string | null;
  reserveMet: boolean;
  endsAt: string;
  serverNow: string;
  extended: boolean;
  extensionCount: number;
  acceptedBidId: string;
  outbidUserId: string | null;
  instanceId: string;
}

@Injectable()
export class BidsService {
  constructor(private readonly prisma: PrismaService) {}

  async placeBid(dto: PlaceBidDto): Promise<BidPlacementResult> {
    const serverNow = new Date();
    const instanceId = process.env.INSTANCE_ID || 'api-local';

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Validate bidder exists & is not suspended
        const bidder = await tx.user.findUnique({
          where: { id: dto.bidderId },
        });
        if (!bidder) {
          throw new NotFoundException('Bidder not found');
        }
        if (bidder.isSuspended) {
          throw new ForbiddenException('Account is suspended');
        }

        // 2. Pessimistic Row-Level Lock on the Auction row
        const rows = await tx.$queryRaw<LockedAuctionRow[]>`
          SELECT
            id,
            "sellerId",
            "startingPrice",
            "reservePrice",
            "minIncrement",
            "currentPrice",
            "currentWinnerId",
            status,
            "endsAt",
            "maxEndsAt",
            "extensionCount"
          FROM "Auction"
          WHERE id = ${dto.auctionId}
          FOR UPDATE
        `;

        const auction = rows[0];
        if (!auction) {
          throw new NotFoundException('Auction not found');
        }
        if (auction.status !== 'LIVE') {
          throw new BadRequestException('Auction is not live');
        }
        if (serverNow >= new Date(auction.endsAt)) {
          throw new BadRequestException('Auction has already ended');
        }
        if (auction.sellerId === dto.bidderId) {
          throw new ForbiddenException('Sellers cannot bid on their own auction');
        }

        // 3. Find current highest active proxy bid (if any)
        const currentWinningBid = auction.currentWinnerId
          ? await tx.bid.findFirst({
              where: {
                auctionId: auction.id,
                bidderId: auction.currentWinnerId,
                isCancelled: false,
              },
              orderBy: [{ maxBidCents: 'desc' }, { createdAt: 'asc' }],
            })
          : null;

        let newPrice = auction.currentPrice;
        let newWinnerId = auction.currentWinnerId;
        let outbidUserId: string | null = null;
        let acceptedBidId = '';

        // 4. Proxy Bidding Resolution
        if (!currentWinningBid) {
          // Case A: First valid bid
          if (dto.maxBidCents < auction.startingPrice) {
            throw new BadRequestException(
              `Bid must be at least starting price (${auction.startingPrice})`,
            );
          }
          newPrice = auction.startingPrice;
          newWinnerId = dto.bidderId;

          const bid = await tx.bid.create({
            data: {
              auctionId: auction.id,
              bidderId: dto.bidderId,
              amountCents: newPrice,
              maxBidCents: dto.maxBidCents,
              isAutoBid: false,
              ipAddress: dto.ipAddress,
            },
          });
          acceptedBidId = bid.id;
        } else if (currentWinningBid.bidderId === dto.bidderId) {
          // Case B: Current winner raising their own max bid
          if (dto.maxBidCents <= currentWinningBid.maxBidCents) {
            throw new BadRequestException(
              `New max bid must exceed your current max bid`,
            );
          }
          const bid = await tx.bid.create({
            data: {
              auctionId: auction.id,
              bidderId: dto.bidderId,
              amountCents: auction.currentPrice,
              maxBidCents: dto.maxBidCents,
              isAutoBid: false,
              ipAddress: dto.ipAddress,
            },
          });
          acceptedBidId = bid.id;
        } else {
          // Minimum valid bid from a challenger
          const minRequired = auction.currentPrice + auction.minIncrement;
          if (dto.maxBidCents < minRequired) {
            throw new BadRequestException(
              `Bid must be at least ${minRequired}`,
            );
          }

          if (dto.maxBidCents > currentWinningBid.maxBidCents) {
            // Case D: Challenger wins!
            outbidUserId = currentWinningBid.bidderId;
            newWinnerId = dto.bidderId;
            newPrice = Math.min(
              dto.maxBidCents,
              currentWinningBid.maxBidCents + auction.minIncrement,
            );

            const bid = await tx.bid.create({
              data: {
                auctionId: auction.id,
                bidderId: dto.bidderId,
                amountCents: newPrice,
                maxBidCents: dto.maxBidCents,
                isAutoBid: false,
                ipAddress: dto.ipAddress,
              },
            });
            acceptedBidId = bid.id;
          } else {
            // Case C: Existing winner retains lead via auto-bid
            await tx.bid.create({
              data: {
                auctionId: auction.id,
                bidderId: dto.bidderId,
                amountCents: dto.maxBidCents,
                maxBidCents: dto.maxBidCents,
                isAutoBid: false,
                ipAddress: dto.ipAddress,
              },
            });

            newPrice = Math.min(
              currentWinningBid.maxBidCents,
              dto.maxBidCents + auction.minIncrement,
            );
            newWinnerId = currentWinningBid.bidderId;
            outbidUserId = dto.bidderId;

            const autoBid = await tx.bid.create({
              data: {
                auctionId: auction.id,
                bidderId: currentWinningBid.bidderId,
                amountCents: newPrice,
                maxBidCents: currentWinningBid.maxBidCents,
                isAutoBid: true,
              },
            });
            acceptedBidId = autoBid.id;
          }
        }

        // 5. Anti-Sniping Logic with hard cap (maxEndsAt)
        let newEndsAt = new Date(auction.endsAt);
        let newExtensionCount = auction.extensionCount;
        let extended = false;

        const remainingMs = newEndsAt.getTime() - serverNow.getTime();
        const maxEndsAt = new Date(auction.maxEndsAt);

        if (remainingMs <= ANTI_SNIPE_WINDOW_MS && newEndsAt < maxEndsAt) {
          const candidate = new Date(
            newEndsAt.getTime() + ANTI_SNIPE_EXTENSION_MS,
          );
          newEndsAt = candidate > maxEndsAt ? maxEndsAt : candidate;
          newExtensionCount += 1;
          extended = true;
        }

        // 6. Commit updated auction state
        await tx.auction.update({
          where: { id: auction.id },
          data: {
            currentPrice: newPrice,
            currentWinnerId: newWinnerId,
            endsAt: newEndsAt,
            extensionCount: newExtensionCount,
          },
        });

        return {
          auctionId: auction.id,
          currentPrice: newPrice,
          currentWinnerId: newWinnerId,
          reserveMet: newPrice >= auction.reservePrice,
          endsAt: newEndsAt.toISOString(),
          serverNow: serverNow.toISOString(),
          extended,
          extensionCount: newExtensionCount,
          acceptedBidId,
          outbidUserId,
          instanceId,
        };
      },
      {
        maxWait: 10_000,
        timeout: 15_000,
      },
    );
  }
}