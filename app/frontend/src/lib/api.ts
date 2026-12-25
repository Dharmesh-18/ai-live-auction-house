import type {
  AiListingSuggestion,
  Auction,
  FraudAlert,
  UserSummary,
} from '../types/auction';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getAuctions: () =>
    request<{ serverNow: string; items: Auction[] }>('/auctions'),

  getBidders: (limit = 10) =>
    request<UserSummary[]>(`/users/bidders?limit=${limit}`),

  getSellers: () => request<UserSummary[]>('/users/sellers'),

  createAuction: (payload: {
    title: string;
    description: string;
    category: string;
    sellerId: string;
    startingPrice: number;
    reservePrice: number;
    minIncrement?: number;
    durationSeconds?: number;
  }) =>
    request<Auction>('/auctions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  placeBid: (payload: {
    auctionId: string;
    bidderId: string;
    maxBidCents: number;
  }) =>
    request<{ instanceId: string; extended: boolean }>('/bids', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  suggestListing: (payload: {
    titleHint: string;
    category: string;
    condition: string;
  }) =>
    request<AiListingSuggestion>('/ai/listing-assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  announceBid: (payload: {
    auctionTitle: string;
    currentPrice: number;
    reserveMet: boolean;
    extended: boolean;
    extensionCount: number;
    bidderLabel: string;
  }) =>
    request<{ commentary: string }>('/ai/auctioneer/announce', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFraudAlerts: () => request<FraudAlert[]>('/admin/fraud/alerts'),

  updateFraudAlert: (id: string, status: 'CONFIRMED' | 'DISMISSED') =>
    request<FraudAlert>(`/admin/fraud/alerts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  suspendUser: (userId: string) =>
    request<UserSummary>(`/admin/fraud/users/${userId}/suspend`, {
      method: 'PATCH',
      body: JSON.stringify({ isSuspended: true }),
    }),
};