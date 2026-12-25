# Architectural Decisions & Trade-offs

## 1. Concurrency Control: PostgreSQL Row-Level Locking (`SELECT ... FOR UPDATE`)

- **Decision:** Wrap every bid placement inside a Prisma interactive transaction and lock the target `Auction` row with `SELECT ... FOR UPDATE`.
- **Alternatives Considered:** Redis distributed locks (Redlock), optimistic locking with version columns.
- **Trade-off:** Pessimistic row locking slightly serializes writes per auction, but guarantees zero lost bids, deterministic proxy-bid resolution, exactly one winner, and an exact final price across both server instances without external lock-lease failure modes.

## 2. Containerized PostgreSQL vs Cloud DB (Neon)

- **Decision:** Run PostgreSQL 16 inside Docker Compose using a named volume (`pgdata`).
- **Alternatives Considered:** Neon Serverless Postgres, local host Postgres.
- **Trade-off:** Local containerized Postgres guarantees one-command reproducibility, zero external credential setup, and sub-2ms query latency during the 200-bidder load test. Swapping to Neon for cloud deployment only requires changing `DATABASE_URL`.

## 3. Nginx Load Balancing (`ip_hash`) & Redis Socket.io Adapter

- **Decision:** Place Nginx in front of `api-1` and `api-2` with `ip_hash` and use `@socket.io/redis-adapter` for cross-instance WebSocket broadcasting.
- **Trade-off:** `ip_hash` ensures Socket.io HTTP long-polling handshakes stick to the same server instance. On single-machine local tests (`localhost`), all requests share one IP and therefore hit `api-1`; in production with distinct client IPs, traffic distributes across both instances. Redis Pub/Sub ensures events emitted from either instance reach every connected bidder.

## 4. Monetary Representation (Integer Minor Units)

- **Decision:** Store all prices and bids as integer minor units (`Int` cents/paise).
- **Alternatives Considered:** Floating-point (`Float`).
- **Trade-off:** Avoids IEEE-754 floating-point precision bugs in bid increment and proxy-bid math.

## 5. Grounded AI & Fallback Strategy

- **Decision:** Never allow the LLM to invent prices or auction facts. Historical pricing comes from SQL queries against the seeded `SoldItem` table, and auctioneer commentary injects verified server-computed values. Cohere calls are wrapped with a deterministic fallback provider.
- **Trade-off:** Slightly less freeform AI output, but zero price hallucinations and guaranteed uptime even without an API key or under free-tier rate limits.

## 6. Explainable Rule-Based Fraud Detection

- **Decision:** Use deterministic, weighted signals with an alert threshold of `>= 0.50`:

  | Signal | Weight |
  |---|---|
  | Shared IP | `+0.55` |
  | Rapid ping-pong bidding | `+0.30` |
  | Excessive bid share | `+0.25` |

- **Trade-off:** Less complex than ML anomaly models, but fully explainable to admins with `2/2` true positives and `0` false alarms on the evaluation suite.

## 7. Migration Ownership

- **Decision:** Only `api-1` sets `RUN_MIGRATIONS="true"` to execute `prisma db push` and seeding on startup; `api-2` starts directly.
- **Trade-off:** Prevents concurrent migration/seed race conditions when scaling to multiple replicas.