import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { FraudService } from './fraud.service.js';

@Controller('admin/fraud')
export class FraudController {
  constructor(private readonly fraudService: FraudService) {}

  @Post('analyze/:auctionId')
  analyzeAuction(@Param('auctionId') auctionId: string) {
    return this.fraudService.analyzeAuction(auctionId);
  }

  @Get('alerts')
  listAlerts() {
    return this.fraudService.listAlerts();
  }

  @Patch('alerts/:id')
  updateAlert(
    @Param('id') id: string,
    @Body() body: { status: 'DISMISSED' | 'CONFIRMED' },
  ) {
    return this.fraudService.updateAlertStatus(id, body.status);
  }

  @Patch('bids/:id/cancel')
  cancelBid(@Param('id') id: string) {
    return this.fraudService.cancelBid(id);
  }

  @Patch('users/:id/suspend')
  suspendUser(
    @Param('id') id: string,
    @Body() body: { isSuspended?: boolean },
  ) {
    return this.fraudService.suspendUser(id, body.isSuspended ?? true);
  }
}