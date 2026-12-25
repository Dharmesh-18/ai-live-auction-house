import { Injectable, Logger } from '@nestjs/common';
import { CohereClientV2 } from 'cohere-ai';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ListingSuggestionInput {
  titleHint: string;
  category: string;
  condition?: string;
  imageUrl?: string;
}

export interface AuctioneerEventInput {
  auctionTitle: string;
  currentPrice: number;
  reserveMet: boolean;
  extended: boolean;
  extensionCount: number;
  bidderLabel: string;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly cohere: CohereClientV2 | null;

  constructor(private readonly prisma: PrismaService) {
    const apiKey = process.env.COHERE_API_KEY;
    this.cohere = apiKey ? new CohereClientV2({ token: apiKey }) : null;
  }

  /**
   * Generates listing details and grounded price suggestions
   * using the seeded SoldItem dataset.
   */
  async suggestListing(input: ListingSuggestionInput) {
    const comparables = await this.prisma.soldItem.findMany({
      where: {
        category: { equals: input.category, mode: 'insensitive' },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const prices = comparables.map((c) => c.soldPrice);
    const avgPrice = prices.length
      ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
      : 15000;
    const minPrice = prices.length ? Math.min(...prices) : Math.round(avgPrice * 0.7);
    const maxPrice = prices.length ? Math.max(...prices) : Math.round(avgPrice * 1.3);

    const suggestedStartingPrice = Math.max(1000, Math.round(avgPrice * 0.65));
    const suggestedReservePrice = Math.max(
      suggestedStartingPrice,
      Math.round(avgPrice * 0.85),
    );

    let description = `${input.titleHint} in ${input.condition || 'good'} condition. Category: ${input.category}. Verified seller listing with transparent bidding.`;
    let source: 'cohere' | 'fallback' = 'fallback';

    if (this.cohere) {
      try {
        const prompt = `Write a concise, honest 2-sentence auction listing description for:
Title: ${input.titleHint}
Category: ${input.category}
Condition: ${input.condition || 'Used - Good'}
Do not invent specs that are not mentioned.`;

        const response = await this.cohere.chat({
          model: 'command-a-03-2025',
          messages: [{ role: 'user', content: prompt }],
        });

        const textBlock = response.message?.content?.find(
          (block) => block.type === 'text',
        );
        if (textBlock && 'text' in textBlock && textBlock.text.trim()) {
          description = textBlock.text.trim();
          source = 'cohere';
        }
      } catch (err) {
        this.logger.warn(`Cohere fallback triggered: ${String(err)}`);
      }
    }

    return {
      title: input.titleHint,
      category: input.category,
      description,
      pricing: {
        suggestedStartingPrice,
        suggestedReservePrice,
        marketRange: { min: minPrice, max: maxPrice, average: avgPrice },
        comparableCount: comparables.length,
        comparables: comparables.slice(0, 5),
      },
      provider: source,
    };
  }

  /**
   * Grounded AI Auctioneer: only announces verified numbers injected by code.
   */
  async announceBid(event: AuctioneerEventInput) {
    const formattedPrice = `₹${(event.currentPrice / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

    const facts = [
      `Item: ${event.auctionTitle}`,
      `Verified Current Price: ${formattedPrice}`,
      `Leading Bidder: ${event.bidderLabel}`,
      `Reserve Met: ${event.reserveMet ? 'Yes' : 'Not yet'}`,
      event.extended
        ? `Anti-sniping triggered! Auction extended (extension #${event.extensionCount}).`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');

    let commentary = `${event.bidderLabel} takes the lead at ${formattedPrice}! ${
      event.reserveMet ? 'Reserve has been met.' : 'Reserve not yet met.'
    }${event.extended ? ' Anti-sniping extended the clock by 30 seconds!' : ''}`;

    let provider: 'cohere' | 'fallback' = 'fallback';

    if (this.cohere) {
      try {
        const response = await this.cohere.chat({
          model: 'command-a-03-2025',
          messages: [
            {
              role: 'system',
              content:
                'You are a live auctioneer. Write ONE short, exciting sentence announcing the bid. Use ONLY the exact price and facts provided. Never invent numbers.',
            },
            {
              role: 'user',
              content: facts,
            },
          ],
        });

        const textBlock = response.message?.content?.find(
          (block) => block.type === 'text',
        );
        if (textBlock && 'text' in textBlock && textBlock.text.trim()) {
          commentary = textBlock.text.trim();
          provider = 'cohere';
        }
      } catch (err) {
        this.logger.warn(`Auctioneer Cohere fallback: ${String(err)}`);
      }
    }

    return {
      commentary,
      verifiedPrice: event.currentPrice,
      formattedPrice,
      reserveMet: event.reserveMet,
      extended: event.extended,
      provider,
      timestamp: new Date().toISOString(),
    };
  }
}