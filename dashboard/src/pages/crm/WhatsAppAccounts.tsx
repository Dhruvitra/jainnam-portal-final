import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Edit3,
  MessageCircle,
  Plug,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { crmApi, type WhatsAppAccount } from '../../services/api';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import { useRole } from '../../hooks/useRole';
import './CrmShared.css';

const statusBadgeMap: Record<string, { label: string; cls: string }> = {
  connected: { label: 'Connected', cls: 'green' },
  connecting: { label: 'Connecting', cls: 'gold' },
  disconnected: { label: 'Disconnected', cls: 'gray' },
  auth_error: { label: 'Authentication Error', cls: 'red' },
  webhook_error: { label: 'Webhook Error', cls: 'red' },
  error: { label: 'Connection Error', cls: 'red' },
  not_configured: { label: 'Configuration Required', cls: 'gold' },
};

const emptyForm = {
  accountName: '',
  businessName: '',
  displayPhoneNumber: '',
  phoneNumberId: '',
  wabaId: '',
  accessToken: '',
  webhookVerifyToken: '',
  businessProfile: '',
  businessEmail: '',
  businessWebsite: '',
  businessAddress: '',
  termsAndConditions: '',
  isDefault: false,
  autoReply: true,
  aiEnabled: true,
  aiSystemInstructions: '',
  aiWelcomeMessage: '',
  aiCommunicationStyle: 'Warm, consultative luxury travel advisor',
  aiHandoverRules: 'Pause AI and notify human advisor when customer asks for an agent or custom group pricing.',
  availablePackagesNote: '',
};

export function WhatsAppAccounts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { role } = useRole();
  const isAdmin = role === 'admin';
  const { accounts, selectedAccountId, setSelectedAccountId, refreshAccounts, setDefaultAccount } =
    useWhatsAppAccount();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WhatsAppAccount | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WhatsAppAccount | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1' && isAdmin) {
      setEditing(null);
      setForm({ ...emptyForm });
      setModalOpen(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams, isAdmin]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setModalOpen(true);
  };

  const openEdit = (acc: WhatsAppAccount) => {
    setEditing(acc);
    setForm({
      accountName: acc.accountName || '',
      businessName: acc.businessName || '',
      displayPhoneNumber: acc.displayPhoneNumber || '',
      phoneNumberId: acc.phoneNumberId || '',
      wabaId: acc.wabaId || '',
      accessToken: '',
      webhookVerifyToken: acc.webhookVerifyToken || '',
      businessProfile: acc.businessProfile || '',
      businessEmail: acc.businessEmail || '',
      businessWebsite: acc.businessWebsite || '',
      businessAddress: acc.businessAddress || '',
      termsAndConditions: acc.termsAndConditions || '',
      isDefault: acc.isDefault,
      autoReply: acc.autoReply,
      aiEnabled: acc.aiEnabled,
      aiSystemInstructions: acc.aiSystemInstructions || '',
      aiWelcomeMessage: acc.aiWelcomeMessage || '',
      aiCommunicationStyle: acc.aiCommunicationStyle || '',
      aiHandoverRules: acc.aiHandoverRules || '',
      availablePackagesNote: acc.availablePackagesNote || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const payload: any = { ...form };
      if (!payload.accessToken?.trim()) delete payload.accessToken;
      if (editing) {
        await crmApi.updateWhatsAppAccount(editing.id, payload);
        setNotice({ type: 'ok', text: `Updated ${form.accountName} successfully.` });
      } else {
        const created = await crmApi.createWhatsAppAccount(payload);
        setNotice({ type: 'ok', text: `Added ${created.accountName} successfully.` });
      }
      setModalOpen(false);
      await refreshAccounts();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save WhatsApp account' });
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (id: string, action: 'test' | 'connect' | 'disconnect' | 'default') => {
    setBusyId(id);
    setNotice(null);
    try {
      if (action === 'test') {
        const res = await crmApi.testWhatsAppAccount(id);
        setNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
      } else if (action === 'connect') {
        const res = await crmApi.connectWhatsAppAccount(id);
        setNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
      } else if (action === 'disconnect') {
        await crmApi.disconnectWhatsAppAccount(id);
        setNotice({ type: 'ok', text: 'Account disconnected.' });
      } else if (action === 'default') {
        await setDefaultAccount(id);
        setNotice({ type: 'ok', text: 'Default account updated.' });
      }
      await refreshAccounts();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Action failed' });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await crmApi.deleteWhatsAppAccount(deleteTarget.id);
      if (selectedAccountId === deleteTarget.id) setSelectedAccountId('all');
      setNotice({
        type: 'ok',
        text: `Removed ${deleteTarget.accountName}. All customer conversations, contacts, quotations, and bookings were preserved.`,
      });
      setDeleteTarget(null);
      await refreshAccounts();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Delete failed' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="crm-page">
      <div className="crm-page-header">
        <div>
          <h1 className="crm-page-title">WhatsApp Business Accounts</h1>
          <p className="crm-page-subtitle">
            Manage multiple WhatsApp Business Cloud numbers, AI identities, business profiles, and connection health.
          </p>
        </div>
        <div className="crm-header-actions">
          <button type="button" className="crm-btn crm-btn-secondary" onClick={() => void refreshAccounts()}>
            <RefreshCw size={15} /> Refresh
          </button>
          {isAdmin && (
            <button type="button" className="crm-btn crm-btn-primary" onClick={openCreate}>
              <Plus size={15} /> Add WhatsApp Number
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className="crm-card"
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderColor: notice.type === 'ok' ? '#16A34A' : '#EF4444',
            background: notice.type === 'ok' ? 'rgba(22, 163, 74, 0.06)' : 'rgba(239, 68, 68, 0.06)',
          }}
        >
          <strong style={{ color: notice.type === 'ok' ? '#16A34A' : '#EF4444' }}>{notice.text}</strong>
        </div>
      )}

      <div className="crm-grid-2">
        {accounts.map(acc => {
          const st = statusBadgeMap[acc.connectionStatus] || statusBadgeMap.not_configured;
          const isSelected = selectedAccountId === acc.id;
          return (
            <div
              key={acc.id}
              className="crm-card"
              style={{
                borderColor: isSelected ? '#C89B3C' : undefined,
                boxShadow: isSelected ? '0 8px 24px rgba(200, 155, 60, 0.14)' : undefined,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: 'rgba(22, 163, 74, 0.12)',
                      color: '#16A34A',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MessageCircle size={22} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.02rem' }}>{acc.accountName}</strong>
                      {acc.isDefault && <span className="crm-badge gold">Default</span>}
                      {isSelected && <span className="crm-badge blue">Active</span>}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: '#667085', marginTop: 2 }}>
                      {acc.displayPhoneNumber || 'Number not configured'} · {acc.businessName}
                    </div>
                  </div>
                </div>
                <span className={`crm-badge ${st.cls}`}>{st.label}</span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 10,
                  marginTop: 14,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#FAF8F4',
                  fontSize: '0.78rem',
                }}
              >
                <div>
                  <div style={{ color: '#667085' }}>Phone Number ID</div>
                  <strong>{acc.phoneNumberId || 'Not set'}</strong>
                </div>
                <div>
                  <div style={{ color: '#667085' }}>WABA ID</div>
                  <strong>{acc.wabaId || 'Not set'}</strong>
                </div>
                <div>
                  <div style={{ color: '#667085' }}>Last Connected</div>
                  <strong>{acc.lastConnectedAt ? new Date(acc.lastConnectedAt).toLocaleString() : 'Never'}</strong>
                </div>
                <div>
                  <div style={{ color: '#667085' }}>Last Webhook / Msg</div>
                  <strong>{acc.lastWebhookAt ? new Date(acc.lastWebhookAt).toLocaleString() : 'None yet'}</strong>
                </div>
              </div>

              {acc.lastError && (
                <div style={{ marginTop: 10, fontSize: '0.78rem', color: '#EF4444' }}>
                  <strong>Error:</strong> {acc.lastError}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                <button
                  type="button"
                  className={`crm-btn ${isSelected ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                  onClick={() => setSelectedAccountId(acc.id)}
                >
                  <CheckCircle2 size={14} /> {isSelected ? 'Active Account' : 'Switch Active'}
                </button>

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      className="crm-btn crm-btn-secondary"
                      disabled={busyId === acc.id}
                      onClick={() => void handleAction(acc.id, 'test')}
                    >
                      <ShieldCheck size={14} /> Test
                    </button>
                    {acc.connectionStatus === 'connected' ? (
                      <button
                        type="button"
                        className="crm-btn crm-btn-secondary"
                        disabled={busyId === acc.id}
                        onClick={() => void handleAction(acc.id, 'disconnect')}
                      >
                        <Plug size={14} /> Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="crm-btn crm-btn-secondary"
                        disabled={busyId === acc.id}
                        onClick={() => void handleAction(acc.id, 'connect')}
                      >
                        <PlugZap size={14} /> Connect
                      </button>
                    )}
                    {!acc.isDefault && (
                      <button
                        type="button"
                        className="crm-btn crm-btn-secondary"
                        disabled={busyId === acc.id}
                        onClick={() => void handleAction(acc.id, 'default')}
                      >
                        <Star size={14} /> Set Default
                      </button>
                    )}
                    <button type="button" className="crm-btn crm-btn-secondary" onClick={() => openEdit(acc)}>
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      type="button"
                      className="crm-btn crm-btn-secondary"
                      style={{ color: '#EF4444' }}
                      onClick={() => setDeleteTarget(acc)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="crm-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="crm-modal" style={{ maxWidth: 740 }} onClick={e => e.stopPropagation()}>
            <div className="crm-modal-header">
              <h3 style={{ margin: 0 }}>{editing ? `Edit ${editing.accountName}` : 'Add WhatsApp Business Account'}</h3>
              <button type="button" className="crm-btn crm-btn-secondary" onClick={() => setModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
              <div className="crm-form-grid">
                <div>
                  <label className="crm-label">Account Name *</label>
                  <input
                    className="crm-input"
                    required
                    placeholder="e.g. TRUE MATE – BUSINESS"
                    value={form.accountName}
                    onChange={e => setForm({ ...form, accountName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Business Name *</label>
                  <input
                    className="crm-input"
                    required
                    placeholder="e.g. True Mate"
                    value={form.businessName}
                    onChange={e => setForm({ ...form, businessName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">WhatsApp Display Number</label>
                  <input
                    className="crm-input"
                    placeholder="+91 83207 63694"
                    value={form.displayPhoneNumber}
                    onChange={e => setForm({ ...form, displayPhoneNumber: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Phone Number ID (Meta Cloud)</label>
                  <input
                    className="crm-input"
                    placeholder="Meta Phone Number ID"
                    value={form.phoneNumberId}
                    onChange={e => setForm({ ...form, phoneNumberId: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">WhatsApp Business Account ID (WABA)</label>
                  <input
                    className="crm-input"
                    placeholder="Meta WABA ID"
                    value={form.wabaId}
                    onChange={e => setForm({ ...form, wabaId: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">
                    Access Token {editing?.accessTokenConfigured ? '(leave blank to keep existing)' : ''}
                  </label>
                  <input
                    type="password"
                    className="crm-input"
                    placeholder="EAA..."
                    value={form.accessToken}
                    onChange={e => setForm({ ...form, accessToken: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Webhook Verify Token</label>
                  <input
                    className="crm-input"
                    placeholder="Auto-generated if left blank"
                    value={form.webhookVerifyToken}
                    onChange={e => setForm({ ...form, webhookVerifyToken: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Business Email</label>
                  <input
                    className="crm-input"
                    placeholder="info@onetravela.com"
                    value={form.businessEmail}
                    onChange={e => setForm({ ...form, businessEmail: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Business Website</label>
                  <input
                    className="crm-input"
                    placeholder="https://www.jainamtours.com"
                    value={form.businessWebsite}
                    onChange={e => setForm({ ...form, businessWebsite: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Business Address</label>
                  <input
                    className="crm-input"
                    placeholder="Office address for quotations"
                    value={form.businessAddress}
                    onChange={e => setForm({ ...form, businessAddress: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="crm-label">AI System Instructions (Account-Specific Identity)</label>
                <textarea
                  className="crm-input"
                  rows={2}
                  placeholder="Describe how AI should represent this specific brand..."
                  value={form.aiSystemInstructions}
                  onChange={e => setForm({ ...form, aiSystemInstructions: e.target.value })}
                />
              </div>

              <div className="crm-form-grid">
                <div>
                  <label className="crm-label">AI Welcome Message</label>
                  <input
                    className="crm-input"
                    placeholder="Welcome to True Mate! Where would you like to travel?"
                    value={form.aiWelcomeMessage}
                    onChange={e => setForm({ ...form, aiWelcomeMessage: e.target.value })}
                  />
                </div>
                <div>
                  <label className="crm-label">Communication Style</label>
                  <input
                    className="crm-input"
                    value={form.aiCommunicationStyle}
                    onChange={e => setForm({ ...form, aiCommunicationStyle: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', paddingTop: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={form.aiEnabled}
                    onChange={e => setForm({ ...form, aiEnabled: e.target.checked })}
                  />
                  Enable Account AI
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={form.autoReply}
                    onChange={e => setForm({ ...form, autoReply: e.target.checked })}
                  />
                  Auto-Reply
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={e => setForm({ ...form, isDefault: e.target.checked })}
                  />
                  Set as Default Account
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="crm-btn crm-btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="crm-btn crm-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="crm-modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="crm-modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Delete {deleteTarget.accountName}?</h3>
            <p style={{ color: '#667085', fontSize: '0.88rem' }}>
              Removing this WhatsApp account will NOT delete any customer conversations, contacts, quotations, or
              bookings.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="crm-btn crm-btn-secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="crm-btn crm-btn-primary"
                style={{ background: '#EF4444' }}
                onClick={() => void confirmDelete()}
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
