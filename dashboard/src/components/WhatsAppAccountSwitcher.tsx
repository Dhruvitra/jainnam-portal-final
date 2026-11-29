import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Globe, MessageCircle, Plus, Smartphone } from 'lucide-react';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';

const sessionStatusMeta: Record<string, { label: string; dot: string; badge: string }> = {
  ready: { label: 'Connected', dot: '#16A34A', badge: 'green' },
  initializing: { label: 'Connecting', dot: '#F59E0B', badge: 'gold' },
  authenticating: { label: 'Authenticating', dot: '#F59E0B', badge: 'gold' },
  qr_ready: { label: 'Scan QR', dot: '#F59E0B', badge: 'gold' },
  disconnected: { label: 'Disconnected', dot: '#667085', badge: 'gray' },
  action_required: { label: 'Action Required', dot: '#EF4444', badge: 'red' },
  failed: { label: 'Failed', dot: '#EF4444', badge: 'red' },
  created: { label: 'Created', dot: '#667085', badge: 'gray' },
};

function formatPhone(phone?: string | null) {
  if (!phone) return null;
  return phone.startsWith('+') ? phone : `+${phone}`;
}

export function WhatsAppAccountSwitcher() {
  const navigate = useNavigate();
  const { sessions, selectedSessionId, activeSession, setSelectedSessionId, refreshAccounts } = useWhatsAppAccount();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    void refreshAccounts();
    const onOutside = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open, refreshAccounts]);

  const currentStatus = activeSession
    ? sessionStatusMeta[activeSession.status] || sessionStatusMeta.created
    : { label: 'All Numbers', dot: '#C89B3C', badge: 'gold' };

  return (
    <div className="wa-switcher-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`wa-switcher-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen(v => !v)}
        title="Switch WhatsApp Number (Session)"
        aria-expanded={open}
      >
        <span className="wa-switcher-icon">
          <MessageCircle size={15} />
          <span className="wa-status-dot" style={{ background: currentStatus.dot }} />
        </span>
        <span className="wa-switcher-labels">
          <span className="wa-switcher-title">
            {activeSession ? activeSession.pushName || activeSession.name : 'All WhatsApp Numbers'}
          </span>
          <span className="wa-switcher-sub">
            {activeSession
              ? formatPhone(activeSession.phone) || activeSession.name
              : `${sessions.length} ${sessions.length === 1 ? 'Number' : 'Numbers'}`}
          </span>
        </span>
        <ChevronDown size={14} className={`wa-switcher-caret ${open ? 'rotated' : ''}`} />
      </button>

      {open && (
        <div className="wa-switcher-dropdown" role="menu">
          <div className="wa-switcher-header">
            <span>WhatsApp Numbers (Sessions)</span>
            <span className="crm-badge gold">{sessions.length}</span>
          </div>

          <button
            type="button"
            className={`wa-account-item ${selectedSessionId === 'all' ? 'active' : ''}`}
            onClick={() => {
              setSelectedSessionId('all');
              setOpen(false);
            }}
          >
            <div className="wa-account-avatar all">
              <Globe size={15} />
            </div>
            <div className="wa-account-info">
              <div className="wa-account-name-row">
                <strong>All Numbers</strong>
                {selectedSessionId === 'all' && <Check size={14} className="wa-check" />}
              </div>
              <div className="wa-account-meta">Show data from all WhatsApp sessions</div>
            </div>
          </button>

          <div className="wa-switcher-divider" />

          <div className="wa-switcher-list">
            {sessions.length === 0 ? (
              <div style={{ padding: '14px', textAlign: 'center', fontSize: '0.8rem', color: '#667085' }}>
                No sessions added yet. Add a WhatsApp number on the Sessions page.
              </div>
            ) : (
              sessions.map(s => {
                const st = sessionStatusMeta[s.status] || sessionStatusMeta.created;
                const isSelected = selectedSessionId === s.id;
                const phoneDisplay = formatPhone(s.phone);
                return (
                  <div key={s.id} className={`wa-account-item-wrap ${isSelected ? 'active' : ''}`}>
                    <button
                      type="button"
                      className={`wa-account-item ${isSelected ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSessionId(s.id);
                        setOpen(false);
                      }}
                    >
                      <div className="wa-account-avatar">
                        <MessageCircle size={15} />
                        <span className="wa-status-dot" style={{ background: st.dot }} />
                      </div>
                      <div className="wa-account-info">
                        <div className="wa-account-name-row">
                          <strong>{s.pushName || s.name}</strong>
                          {isSelected && <Check size={14} className="wa-check" />}
                        </div>
                        <div className="wa-account-meta">
                          {phoneDisplay || 'Not paired yet'} · {s.name}
                        </div>
                        <div className="wa-account-status-row">
                          <span className={`crm-badge ${st.badge}`} style={{ fontSize: '0.68rem', padding: '1px 7px' }}>
                            {st.label}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="wa-switcher-footer">
            <button
              type="button"
              className="wa-footer-btn"
              onClick={() => {
                setOpen(false);
                navigate('/sessions');
              }}
            >
              <Smartphone size={14} /> Manage Sessions
            </button>
            <button
              type="button"
              className="wa-footer-btn primary"
              onClick={() => {
                setOpen(false);
                navigate('/sessions');
              }}
            >
              <Plus size={14} /> Add Number
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
