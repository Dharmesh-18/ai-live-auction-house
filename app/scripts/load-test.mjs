const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';
const BIDDER_COUNT = Number(process.env.BIDDER_COUNT || 200);
const MIN_INCREMENT = 500;

async function main() {
  console.log(`🚀 Starting load test: ${BIDDER_COUNT} concurrent bidders -> ${BASE_URL}`);

  // 1. Fetch seeded seller & create a fresh test auction so test is always repeatable
  const sellersRes = await fetch(`${BASE_URL}/users/sellers`);
  const sellers = await sellersRes.json();
  if (!sellers.length) throw new Error('No seller found. Run seed first.');

  const biddersRes = await fetch(`${BASE_URL}/users/bidders?limit=${BIDDER_COUNT}`);
  const bidders = await biddersRes.json();
  if (bidders.length < BIDDER_COUNT) {
    throw new Error(`Expected ${BIDDER_COUNT} bidders, found ${bidders.length}`);
  }

  const startPrice = 10000;
  const createRes = await fetch(`${BASE_URL}/auctions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `Load Test Auction (${BIDDER_COUNT} bots)`,
      description: 'Automated concurrency verification auction.',
      category: 'Electronics',
      sellerId: sellers[0].id,
      startingPrice: startPrice,
      reservePrice: startPrice + 5000,
      minIncrement: MIN_INCREMENT,
      durationSeconds: 300,
      maxExtensionSeconds: 300,
    }),
  });
  const auction = await createRes.json();
  console.log(`🎯 Created Auction: ${auction.id}`);

  // 2. Assign deterministic unique max bids
  const plannedBids = bidders.map((bidder, index) => ({
    bidder,
    maxBidCents: startPrice + (index + 1) * MIN_INCREMENT,
  }));

  const expectedWinner = plannedBids[plannedBids.length - 1];
  const secondHighest = plannedBids[plannedBids.length - 2];
  const expectedFinalPrice = Math.min(
    expectedWinner.maxBidCents,
    secondHighest.maxBidCents + MIN_INCREMENT,
  );

  // 3. Fire all bids concurrently
  const startTime = Date.now();
  const results = await Promise.allSettled(
    plannedBids.map(async ({ bidder, maxBidCents }) => {
      const res = await fetch(`${BASE_URL}/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auctionId: auction.id,
          bidderId: bidder.id,
          maxBidCents,
        }),
      });
      const data = await res.json();
      return { ok: res.ok, status: res.status, data };
    }),
  );
  const elapsedMs = Date.now() - startTime;

  // 4. Tally load-balancer distribution & outcomes
  const instanceHits = {};
  let accepted = 0;
  let rejected = 0;

  for (const r of results) {
    if (r.status === 'fulfilled' && r.value.ok) {
      accepted++;
      const inst = r.value.data.instanceId || 'unknown';
      instanceHits[inst] = (instanceHits[inst] || 0) + 1;
    } else {
      rejected++;
    }
  }

  // 5. Fetch authoritative final state from server
  const finalRes = await fetch(`${BASE_URL}/auctions/${auction.id}`);
  const finalAuction = await finalRes.json();

  const winnerMatch = finalAuction.currentWinnerId === expectedWinner.bidder.id;
  const priceMatch = finalAuction.currentPrice === expectedFinalPrice;

  console.log('\n📊 === LOAD TEST RESULTS ===');
  console.log(`Total Bots:          ${BIDDER_COUNT}`);
  console.log(`Elapsed Time:        ${elapsedMs} ms`);
  console.log(`Accepted Responses:  ${accepted}`);
  console.log(`Rejected (Expected): ${rejected} (outbid before lock)`);
  console.log(`Recorded DB Bids:    ${finalAuction.bids.length} (showing latest up to 50)`);
  console.log(`Instance Hits:       ${JSON.stringify(instanceHits)}`);
  console.log(`Expected Winner ID:  ${expectedWinner.bidder.id} (${expectedWinner.bidder.name})`);
  console.log(`Actual Winner ID:    ${finalAuction.currentWinnerId}`);
  console.log(`Expected Price:      ${expectedFinalPrice}`);
  console.log(`Actual Price:        ${finalAuction.currentPrice}`);
  console.log(`Winner Verified:     ${winnerMatch ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`Price Verified:      ${priceMatch ? '✅ PASS' : '❌ FAIL'}`);

  if (!winnerMatch || !priceMatch) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ Load test failed:', err);
  process.exit(1);
});