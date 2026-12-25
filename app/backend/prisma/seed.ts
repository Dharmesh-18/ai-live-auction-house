import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // 1. Core users
  const seller = await prisma.user.upsert({
    where: { email: 'seller@auctionhouse.local' },
    update: {},
    create: {
      email: 'seller@auctionhouse.local',
      name: 'Verified Seller',
      role: Role.SELLER,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@auctionhouse.local' },
    update: {},
    create: {
      email: 'admin@auctionhouse.local',
      name: 'Auction Admin',
      role: Role.ADMIN,
    },
  });

  // 2. Seed 200 bidders for concurrent load testing
  const bidderData = Array.from({ length: 200 }, (_, i) => ({
    email: `bidder${i + 1}@auctionhouse.local`,
    name: `Bidder ${i + 1}`,
    role: Role.BIDDER,
  }));

  await prisma.user.createMany({
    data: bidderData,
    skipDuplicates: true,
  });

  // 3. Seed historical sold items for Phase 2 AI pricing
  const existingSold = await prisma.soldItem.count();
  if (existingSold === 0) {
    await prisma.soldItem.createMany({
      data: [
        { title: 'iPhone 15 Pro 256GB', category: 'Electronics', condition: 'Used - Good', soldPrice: 72000 },
        { title: 'iPhone 14 Pro 128GB', category: 'Electronics', condition: 'Used - Mint', soldPrice: 61000 },
        { title: 'MacBook Air M2 16GB', category: 'Electronics', condition: 'Used - Like New', soldPrice: 82000 },
        { title: 'Sony WH-1000XM5', category: 'Electronics', condition: 'Open Box', soldPrice: 21500 },
        { title: 'Vintage Rolex Submariner', category: 'Watches', condition: 'Pre-owned', soldPrice: 680000 },
        { title: 'Omega Speedmaster Reduced', category: 'Watches', condition: 'Good', soldPrice: 245000 },
        { title: 'Seiko Prospex Diver', category: 'Watches', condition: 'Mint', soldPrice: 38000 },
        { title: 'Canon EOS R6 Body', category: 'Cameras', condition: 'Used - Good', soldPrice: 135000 },
      ],
    });
  }

  // 4. Seed sample live auctions if none exist
  const existingAuctions = await prisma.auction.count();
  if (existingAuctions === 0) {
    const now = new Date();
    const durationMs = Number(process.env.SEED_AUCTION_DURATION_SEC || 3600) * 1000;
    const endsAt = new Date(now.getTime() + durationMs);
    const maxEndsAt = new Date(endsAt.getTime() + 300_000); // +5 min anti-sniping cap

    await prisma.auction.create({
      data: {
        title: 'MacBook Pro M3 14-inch (Like New)',
        description: 'Barely used MacBook Pro with 16GB RAM and 512GB SSD.',
        category: 'Electronics',
        sellerId: seller.id,
        startingPrice: 10000, // ₹100.00 / $100.00 in cents
        reservePrice: 15000,
        minIncrement: 500,
        currentPrice: 10000,
        status: 'LIVE',
        startsAt: now,
        endsAt,
        maxEndsAt,
      },
    });
  }

  console.log('✅ Seed complete (200 bidders, seller, admin, sold items, live auction).');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });