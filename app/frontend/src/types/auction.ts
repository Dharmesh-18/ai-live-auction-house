export type Tab = 'bidder' | 'seller' | 'admin';

export interface UserSummary {
  id: string;
  name: string;
  email?: string;
  isSuspended?: boolean;
}

export interface Auction {
  id: string;
  title: string;
  description: string;
  category: string;
  currentPrice: number;
  currentWinnerId: string | null;
  minIncrement: number;
  reserveMet: boolean;
  endsAt: string;
  extensionCount: number;
  status: string;
}

export interface BidUpdatePayload {
  auctionId: string;
  currentPrice: number;
  currentWinnerId: string | null;
  reserveMet: boolean;
  endsAt: string;
  serverNow: string;
  extended: boolean;
  extensionCount: number;
  instanceId: string;
}

export interface AiListingSuggestion {
  title: string;
  category: string;
  description: string;
  provider: 'cohere' | 'fallback';
  pricing: {
    suggestedStartingPrice: number;
    suggestedReservePrice: number;
    marketRange: { min: number; max: number; average: number };
    comparableCount: number;
  };
}

export interface FraudAlert {
  id: string;
  score: number;
  reason: string;
  status: 'OPEN' | 'DISMISSED' | 'CONFIRMED';
  suspect: { id: string; name: string; email: string; isSuspended: boolean };
  auction: { id: string; title: string; currentPrice: number };
}