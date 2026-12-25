import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { BidderRoom } from './components/BidderRoom';
import { Navbar } from './components/Navbar';
import { SellerStudio } from './components/SellerStudio';
import { useAuctionSocket } from './hooks/useAuctionSocket';
import { api } from './lib/api';
import { formatMoney } from './lib/format';
import type {
  Auction,
  BidUpdatePayload,
  FraudAlert,
  Tab,
  UserSummary,
} from './types/auction';

export default function App() {
  const [tab, setTab] = useState<Tab>('bidder');
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [bidders, setBidders] = useState<UserSummary[]>([]);
  const [sellers, setSellers] = useState<UserSummary[]>([]);
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [commentary, setCommentary] = useState('Waiting for the next live bid...');

  const selectedAuction = useMemo(
    () => auctions.find((a) => a.id === selectedId) || auctions[0],
    [auctions, selectedId],
  );

  const loadInitialData = useCallback(async () => {
    const [aData, bData, sData] = await Promise.all([
      api.getAuctions(),
      api.getBidders(10),
      api.getSellers(),
    ]);
    if (aData.serverNow) {
      setServerOffsetMs(Date.parse(aData.serverNow) - Date.now());
    }
    setAuctions(aData.items);
    setSelectedId((prev) => prev || aData.items[0]?.id || '');
    setBidders(bData);
    setSellers(sData);
  }, []);

  const loadAlerts = useCallback(async () => {
    const data = await api.getFraudAlerts();
    setAlerts(data);
  }, []);

  useEffect(() => {
    loadInitialData();
    loadAlerts();
  }, [loadInitialData, loadAlerts]);

  const handleBidUpdate = useCallback(
    async (payload: BidUpdatePayload) => {
      if (payload.serverNow) {
        setServerOffsetMs(Date.parse(payload.serverNow) - Date.now());
      }
      setAuctions((prev) =>
        prev.map((a) =>
          a.id === payload.auctionId
            ? {
                ...a,
                currentPrice: payload.currentPrice,
                currentWinnerId: payload.currentWinnerId,
                reserveMet: payload.reserveMet,
                endsAt: payload.endsAt,
                extensionCount: payload.extensionCount,
              }
            : a,
        ),
      );

      try {
        const res = await api.announceBid({
          auctionTitle: selectedAuction?.title || 'Auction Item',
          currentPrice: payload.currentPrice,
          reserveMet: payload.reserveMet,
          extended: payload.extended,
          extensionCount: payload.extensionCount,
          bidderLabel: payload.currentWinnerId
            ? `Bidder ${payload.currentWinnerId.slice(0, 6)}`
            : 'Leading Bidder',
        });
        setCommentary(res.commentary);
      } catch {
        setCommentary(`Verified bid updated to ${formatMoney(payload.currentPrice)}.`);
      }
    },
    [selectedAuction?.title],
  );

  useAuctionSocket(selectedAuction?.id, handleBidUpdate);

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <Navbar
        activeTab={tab}
        onChangeTab={(next) => {
          setTab(next);
          if (next === 'admin') loadAlerts();
        }}
      />

      {tab === 'bidder' && (
        <BidderRoom
          auctions={auctions}
          selectedAuction={selectedAuction}
          onSelectAuction={setSelectedId}
          bidders={bidders}
          serverOffsetMs={serverOffsetMs}
          commentary={commentary}
        />
      )}

      {tab === 'seller' && (
        <SellerStudio
          sellers={sellers}
          onAuctionCreated={async (created) => {
            await loadInitialData();
            setSelectedId(created.id);
            setTab('bidder');
          }}
        />
      )}

      {tab === 'admin' && <AdminPanel alerts={alerts} onRefresh={loadAlerts} />}
    </div>
  );
}