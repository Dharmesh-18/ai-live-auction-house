# AI-Powered Live Auction House

A real-time online auction app with automatic bidding, AI-assisted item listing and fake (shill) bidder detection.

## Features

- **Proxy bidding:** Set your maximum amount and the system bids for you.
- **Anti-sniping:** A bid in the last 30 seconds adds 30 seconds, up to a fixed maximum end time.
- **Synced timer:** The countdown uses server time, so a wrong device clock does not affect it.
- **AI assistant:** Generates item descriptions, price suggestions and auctioneer commentary.
- **Fraud detection:** Flags suspicious bidders for the admin to review.

## Tech Stack

| Part | Technology |
|---|---|
| Frontend | React, Vite, TypeScript |
| Backend | NestJS (2 instances: `api-1`, `api-2`) |
| Database | PostgreSQL 16, Prisma |
| Real-time | Socket.io, Redis Pub/Sub |
| Load balancer | Nginx |
| AI | Cohere (`command-a-03-2025`) |

## How to Run

**1. Add the AI key (optional)**

```bash
cp .env.example .env
```

Add your free Cohere key to `.env`. Without a key, the app uses a built-in fallback.

**2. Start the backend**

```bash
docker compose up --build -d
```

This also creates the database tables and adds sample data (200 bidders, 1 seller, 1 admin, past sales and 1 live auction).

**3. Start the frontend**

```bash
cd app/frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## How to Use

- **Seller Studio:** Enter the item title, category and condition. Click **Generate Details & Price**, review the result, then click **Launch Live Auction**.
- **Bidder Room:** Open the app in two tabs, pick the same auction and bid as different users. Both tabs update live.
- **Timer test:** Move the **Client Clock-Offset Test** slider (-120s to +120s). The unsynced clock changes, but the synced countdown does not.
- **Admin Fraud:** Run the fraud test, then open this tab to confirm or dismiss alerts and suspend accounts.

## Tests

### Load test (200 bidders)

```bash
node app/scripts/load-test.mjs
```

| Result | Value |
|---|---|
| Total bots | 200 |
| Time taken | 783 ms |
| Accepted bids | 47 |
| Rejected bids (already outbid) | 153 |
| Winner | Bidder 9, as expected (PASS) |
| Final price | 110000, as expected (PASS) |
| Instance routing | `api-1`: 47 |

All accepted bids went to `api-1` because the test runs from a single IP and Nginx uses `ip_hash`. See `DECISIONS.md`.

### Fraud test

```bash
node app/scripts/fraud-test.mjs
```

| Result | Value |
|---|---|
| Planted shill bidders | 2 |
| Detected | 2 of 2 |
| False alarms | 0 |
| Confidence score | 0.85 (shared IP +0.55, rapid back-and-forth bidding +0.30) |
| Overall | PASS |

## Stop the App

```bash
docker compose down
```