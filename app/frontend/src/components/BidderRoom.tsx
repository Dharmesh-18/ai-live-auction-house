import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { Auction, UserSummary } from "../types/auction";

interface BidderRoomProps {
  auctions: Auction[];
  selectedAuction: Auction | undefined;
  onSelectAuction: (id: string) => void;
  bidders: UserSummary[];
  serverOffsetMs: number;
  commentary: string;
}

export function BidderRoom({
  auctions,
  selectedAuction,
  onSelectAuction,
  bidders,
  serverOffsetMs,
  commentary,
}: BidderRoomProps) {
  const [activeBidderId, setActiveBidderId] = useState(bidders[0]?.id || "");
  const [maxBidInput, setMaxBidInput] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [simulatedClockOffsetSec, setSimulatedClockOffsetSec] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!activeBidderId && bidders.length) setActiveBidderId(bidders[0].id);
  }, [bidders, activeBidderId]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!selectedAuction) return 0;
    const syncedServerNow = nowMs + serverOffsetMs;
    return Math.max(
      0,
      Math.floor((Date.parse(selectedAuction.endsAt) - syncedServerNow) / 1000),
    );
  }, [selectedAuction, nowMs, serverOffsetMs]);

  const isEnded = remainingSeconds === 0;
  const winnerLabel = useMemo(() => {
    if (!selectedAuction?.currentWinnerId) return "No bids placed";
    const match = bidders.find((b) => b.id === selectedAuction.currentWinnerId);
    return match
      ? match.name
      : `Bidder ${selectedAuction.currentWinnerId.slice(0, 6)}`;
  }, [selectedAuction?.currentWinnerId, bidders]);

  const unsyncedLocalSeconds = useMemo(() => {
    if (!selectedAuction) return 0;
    const skewedLocalNow = nowMs + simulatedClockOffsetSec * 1000;
    return Math.max(
      0,
      Math.floor((Date.parse(selectedAuction.endsAt) - skewedLocalNow) / 1000),
    );
  }, [selectedAuction, nowMs, simulatedClockOffsetSec]);

  if (!selectedAuction) {
    return <p>No live auctions available.</p>;
  }

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setBidMessage("");
    try {
      const data = await api.placeBid({
        auctionId: selectedAuction.id,
        bidderId: activeBidderId,
        maxBidCents: Math.round(Number(maxBidInput) * 100),
      });
      setBidMessage(
        `✅ Accepted on ${data.instanceId}${data.extended ? " (Anti-sniping +30s!)" : ""}`,
      );
      setMaxBidInput("");
    } catch (err) {
      setBidMessage(
        `❌ ${err instanceof Error ? err.message : "Bid rejected"}`,
      );
    }
  };

  return (
    <section style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <label htmlFor="auction-select">Auction:</label>
        <select
          id="auction-select"
          value={selectedAuction.id}
          onChange={(e) => onSelectAuction(e.target.value)}
          style={{ padding: 6, flex: 1 }}
        >
          {auctions.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title} ({formatMoney(a.currentPrice)})
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          padding: 20,
          border: "1px solid #e5e7eb",
          borderRadius: 10,
          background: "#fafafa",
        }}
      >
        <h2 style={{ marginTop: 0 }}>{selectedAuction.title}</h2>
        <p style={{ color: "#4b5563" }}>{selectedAuction.description}</p>

        <div
          style={{
            display: "flex",
            gap: 24,
            flexWrap: "wrap",
            margin: "16px 0",
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>Current Price</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {formatMoney(selectedAuction.currentPrice)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>Reserve</div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>
              {selectedAuction.reserveMet ? "✅ Met" : "⏳ Not Met"}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>
              Synced Countdown
            </div>
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: remainingSeconds <= 30 ? "#dc2626" : "#111",
              }}
            >
              {remainingSeconds}s
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: "#6b7280" }}>
              Unsynced Local Clock
            </div>
            <div style={{ fontSize: 18, color: "#6b7280" }}>
              {unsyncedLocalSeconds}s
            </div>
          </div>
        </div>

        {isEnded && (
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              marginBottom: 12,
              background: selectedAuction.reserveMet ? "#ecfdf5" : "#fef2f2",
              border: `1px solid ${selectedAuction.reserveMet ? "#10b981" : "#ef4444"}`,
              fontWeight: 600,
            }}
          >
            {selectedAuction.reserveMet
              ? `🏆 Auction Ended — Winner: ${winnerLabel} (${formatMoney(selectedAuction.currentPrice)})`
              : `⛔ Auction Ended — Reserve Not Met (Highest bidder: ${winnerLabel} at ${formatMoney(selectedAuction.currentPrice)})`}
          </div>
        )}

        <div
          style={{
            padding: 12,
            background: "#eef2ff",
            borderRadius: 8,
            marginBottom: 16,
          }}
        >
          <strong>🎙 AI Auctioneer:</strong> {commentary}
        </div>

        <form
          onSubmit={handlePlaceBid}
          style={{ display: "flex", gap: 10, flexWrap: "wrap" }}
        >
          <select
            value={activeBidderId}
            onChange={(e) => setActiveBidderId(e.target.value)}
            style={{ padding: 8 }}
          >
            {bidders.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            placeholder="Max proxy bid (₹)"
            value={maxBidInput}
            onChange={(e) => setMaxBidInput(e.target.value)}
            required
            style={{ padding: 8, width: 180 }}
          />
          <button
            type="submit"
            disabled={isEnded}
            style={{
              padding: "8px 16px",
              background: "#111",
              color: "#fff",
              borderRadius: 6,
              cursor: isEnded ? "not-allowed" : "pointer",
            }}
          >
            Place Proxy Bid
          </button>
        </form>
        {bidMessage && (
          <p style={{ marginTop: 10, fontWeight: 600 }}>{bidMessage}</p>
        )}
      </div>

      <div
        style={{ padding: 12, border: "1px dashed #d1d5db", borderRadius: 8 }}
      >
        <label style={{ fontSize: 13 }}>
          <strong>Client Clock-Offset Test (seconds):</strong>{" "}
          {simulatedClockOffsetSec}s{" "}
          <input
            type="range"
            min={-120}
            max={120}
            value={simulatedClockOffsetSec}
            onChange={(e) => setSimulatedClockOffsetSec(Number(e.target.value))}
            style={{ marginLeft: 8 }}
          />
        </label>
      </div>
    </section>
  );
}
