import { api } from '../lib/api';
import type { FraudAlert } from '../types/auction';

interface AdminPanelProps {
  alerts: FraudAlert[];
  onRefresh: () => void;
}

export function AdminPanel({ alerts, onRefresh }: AdminPanelProps) {
  const handleStatus = async (id: string, status: 'CONFIRMED' | 'DISMISSED') => {
    await api.updateFraudAlert(id, status);
    onRefresh();
  };

  const handleSuspend = async (userId: string) => {
    await api.suspendUser(userId);
    onRefresh();
  };

  return (
    <section style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Fraud Alerts ({alerts.length})</h2>
        <button onClick={onRefresh} style={{ padding: '6px 12px', cursor: 'pointer' }}>
          Refresh
        </button>
      </div>
      {alerts.length === 0 ? (
        <p>
          No fraud alerts yet. Run <code>node app/scripts/fraud-test.mjs</code> to populate.
        </p>
      ) : (
        alerts.map((alert) => (
          <div
            key={alert.id}
            style={{ padding: 14, border: '1px solid #e5e7eb', borderRadius: 8 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong>
                {alert.suspect.name} ({alert.suspect.email})
              </strong>
              <span>
                Score: <strong>{alert.score}</strong> | Status: <strong>{alert.status}</strong>
              </span>
            </div>
            <p style={{ margin: '6px 0', color: '#4b5563' }}>{alert.reason}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => handleStatus(alert.id, 'CONFIRMED')}>
                Confirm Fraud
              </button>
              <button onClick={() => handleStatus(alert.id, 'DISMISSED')}>Dismiss</button>
              <button
                onClick={() => handleSuspend(alert.suspect.id)}
                disabled={alert.suspect.isSuspended}
                style={{ color: alert.suspect.isSuspended ? '#6b7280' : '#dc2626' }}
              >
                {alert.suspect.isSuspended ? 'Suspended' : 'Suspend Account'}
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );
}