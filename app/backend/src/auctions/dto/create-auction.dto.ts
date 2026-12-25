import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateAuctionDto {
  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsString()
  category: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsUUID()
  sellerId: string;

  @IsInt()
  @Min(1)
  startingPrice: number;

  @IsInt()
  @Min(0)
  reservePrice: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  minIncrement?: number;

  @IsInt()
  @Min(10)
  durationSeconds: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxExtensionSeconds?: number;
}