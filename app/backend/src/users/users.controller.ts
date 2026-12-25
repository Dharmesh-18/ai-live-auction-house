import { Controller, Get, Query } from '@nestjs/common';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('bidders')
  findBidders(@Query('limit') limit?: string) {
    const parsedLimit = Math.min(Math.max(Number(limit) || 200, 1), 500);
    return this.usersService.findBidders(parsedLimit);
  }

  @Get('sellers')
  findSellers() {
    return this.usersService.findSellers();
  }
}