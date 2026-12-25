const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

async function createAuction(sellerId, title) {
  const res = await fetch(`${BASE_URL}/auctions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      description: 'Automated fraud-detection test auction.',
      category: 'Electronics',
      sellerId,
      startingPrice: 10000,
      reservePrice: 15000,
      minIncrement: 500,
      durationSeconds: 300,
      maxExtensionSeconds: 300,
    }),
  });
  return res.json();
}

async function placeBid(auctionId, bidderId, maxBidCents, ipAddress) {
  return fetch(`${BASE_URL}/bids`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ auctionId, bidderId, maxBidCents, ipAddress }),
  });
}

async function main() {
  console.log('🕵️ Starting Fraud Detection Evaluation...');

  const sellers = await (await fetch(`${BASE_URL}/users/sellers`)).json();
  const bidders = await (await fetch(`${BASE_URL}/users/bidders?limit=10`)).json();
  const sellerId = sellers[0].id;

  // --- Test 1: Planted Shill Bidding (same IP + rapid ping-pong) ---
  const shillAuction = await createAuction(sellerId, 'Fraud Test - Planted Shill');
  const shillA = bidders[0].id;
  const shillB = bidders[1].id;
  const sharedIp = '203.0.113.42';

  let amount = 10500;
  for (let i = 0; i < 6; i++) {
    const bidder = i % 2 === 0 ? shillA : shillB;
    await placeBid(shillAuction.id, bidder, amount, sharedIp);
    amount += 1000;
  }

  const shillReport = await (
    await fetch(`${BASE_URL}/admin/fraud/analyze/${shillAuction.id}`, { method: 'POST' })
  ).json();

  const plantedShills = new Set([shillA, shillB]);
  const detectedShills = shillReport.flaggedBidderIds.filter((id) => plantedShills.has(id));

  // --- Test 2: Clean Auction (unique IPs, no rapid collusion) ---
  const cleanAuction = await createAuction(sellerId, 'Fraud Test - Clean Bidding');
  await placeBid(cleanAuction.id, bidders[2].id, 10500, '198.51.100.1');
  await placeBid(cleanAuction.id, bidders[3].id, 11500, '198.51.100.2');
  await placeBid(cleanAuction.id, bidders[4].id, 12500, '198.51.100.3');

  const cleanReport = await (
    await fetch(`${BASE_URL}/admin/fraud/analyze/${cleanAuction.id}`, { method: 'POST' })
  ).json();

  console.log('\n📊 === FRAUD DETECTION RESULTS ===');
  console.log(`Planted Shills:     ${plantedShills.size}`);
  console.log(`True Positives:     ${detectedShills.length} / ${plantedShills.size}`);
  console.log(`False Alarms:       ${cleanReport.flaggedBidderIds.length}`);
  console.log(`Shill Details:      ${JSON.stringify(shillReport.details, null, 2)}`);
  console.log(
    `Result:             ${
      detectedShills.length === 2 && cleanReport.flaggedBidderIds.length === 0
        ? '✅ PASS'
        : '⚠️ CHECK'
    }`,
  );
}

main().catch((err) => {
  console.error('❌ Fraud test failed:', err);
  process.exit(1);
});