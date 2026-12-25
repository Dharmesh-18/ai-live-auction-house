import { Body, Controller, Post } from '@nestjs/common';
import {
  AiService,
  type AuctioneerEventInput,
  type ListingSuggestionInput,
} from './ai.service.js';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('listing-assistant')
  suggestListing(@Body() body: ListingSuggestionInput) {
    return this.aiService.suggestListing(body);
  }

  @Post('auctioneer/announce')
  announceBid(@Body() body: AuctioneerEventInput) {
    return this.aiService.announceBid(body);
  }
}