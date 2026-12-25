import { useState } from 'react';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import type { AiListingSuggestion, Auction, UserSummary } from '../types/auction';

interface SellerStudioProps {
  sellers: UserSummary[];
  onAuctionCreated: (auction: Auction) => void;
}

export function SellerStudio({ sellers, onAuctionCreated }: SellerStudioProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [condition, setCondition] = useState('Used - Like New');
  const [suggestion, setSuggestion] = useState<AiListingSuggestion | null>(null);
  const [status, setStatus] = useState('');

  const handleGenerate = async () => {
    if (!title.trim()) return;
    setStatus('Generating AI suggestion...');
    try {
      const data = await api.suggestListing({
        titleHint: title,
        category,
        condition,
      });
      setSuggestion(data);
      setStatus(`Suggestion ready (provider: ${data.provider})`);
    } catch (err) {
      setStatus(`❌ ${err instanceof Error ? err.message : 'Failed to generate'}`);
    }
  };

  const handleLaunch = async () => {
    if (!suggestion || !sellers[0]) return;
    try {
      const created = await api.createAuction({
        title: suggestion.title,
        description: suggestion.description,
        category: suggestion.category,
        sellerId: sellers[0].id,
        startingPrice: suggestion.pricing.suggestedStartingPrice,
        reservePrice: suggestion.pricing.suggestedReservePrice,
        minIncrement: 500,
        durationSeconds: 300,
      });
      setStatus(`✅ Auction created: ${created.title}`);
      onAuctionCreated(created);
    } catch (err) {
      setStatus(`❌ ${err instanceof Error ? err.message : 'Failed to create auction'}`);
    }
  };

  return (
    <section
      style={{
        padding: 20,
        border: '1px solid #e5e7eb',
        borderRadius: 10,
        display: 'grid',
        gap: 12,
      }}
    >
      <h2 style={{ marginTop: 0 }}>AI Listing Assistant</h2>
      <input
        placeholder="Item title (e.g. iPhone 15 Pro 256GB)"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        style={{ padding: 8 }}
      />
      <div style={{ display: 'flex', gap: 10 }}>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{ padding: 8 }}
        >
          <option>Electronics</option>
          <option>Watches</option>
          <option>Cameras</option>
        </select>
        <input
          placeholder="Condition"
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
          style={{ padding: 8, flex: 1 }}
        />
        <button onClick={handleGenerate} style={{ padding: '8px 14px', cursor: 'pointer' }}>
          ✨ Generate Details & Price
        </button>
      </div>
      {status && <div style={{ fontSize: 13, color: '#4b5563' }}>{status}</div>}
      {suggestion && (
        <div
          style={{
            padding: 14,
            background: '#f9fafb',
            borderRadius: 8,
            border: '1px solid #e5e7eb',
          }}
        >
          <p>
            <strong>Description:</strong> {suggestion.description}
          </p>
          <p>
            <strong>Suggested Starting Price:</strong>{' '}
            {formatMoney(suggestion.pricing.suggestedStartingPrice)} |{' '}
            <strong>Suggested Reserve:</strong>{' '}
            {formatMoney(suggestion.pricing.suggestedReservePrice)}
          </p>
          <button
            onClick={handleLaunch}
            style={{
              padding: '8px 16px',
              background: '#059669',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            Launch Live Auction
          </button>
        </div>
      )}
    </section>
  );
}