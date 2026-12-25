import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findBidders(limit = 200) {
    return this.prisma.user.findMany({
      where: { role: 'BIDDER', isSuspended: false },
      orderBy: { email: 'asc' },
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
      },
    });
  }

  async findSellers() {
    return this.prisma.user.findMany({
      where: { role: 'SELLER' },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });
  }
}