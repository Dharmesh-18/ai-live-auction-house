import { IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class PlaceBidDto {
  @IsUUID()
  auctionId: string;

  @IsUUID()
  bidderId: string;

  /**
   * Maximum amount the bidder is willing to pay (in cents/paise).
   * If omitted, defaults to amountCents (manual bid).
   */
  @IsInt()
  @Min(1)
  maxBidCents: number;

  @IsOptional()
  @IsString()
  ipAddress?: string;
}