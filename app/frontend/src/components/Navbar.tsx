import type { Tab } from '../types/auction';

interface NavbarProps {
  activeTab: Tab;
  onChangeTab: (tab: Tab) => void;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'bidder', label: 'Bidder Room' },
  { id: 'seller', label: 'Seller Studio' },
  { id: 'admin', label: 'Admin Fraud' },
];

export function Navbar({ activeTab, onChangeTab }: NavbarProps) {
  return (
    <header
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
        paddingBottom: 12,
        borderBottom: '1px solid #e5e7eb',
      }}
    >
      <h1 style={{ margin: 0, fontSize: 22 }}>⚡ AI-Powered Live Auction House</h1>
      <nav style={{ display: 'flex', gap: 8 }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onChangeTab(tab.id)}
              style={{
                padding: '8px 14px',
                cursor: 'pointer',
                fontWeight: isActive ? 700 : 400,
                background: isActive ? '#111' : '#f3f4f6',
                color: isActive ? '#fff' : '#111',
                border: '1px solid #d1d5db',
                borderRadius: 6,
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}