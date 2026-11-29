import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Send,
  Play,
  Pause,
  Square,
  CheckCircle,
  AlertCircle,
  Search,
  RefreshCw,
  ShieldCheck,
  MessageSquare,
} from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import {
  crmApi,
  sessionApi,
  messageApi,
  type CrmContact,
  type TravelPackage,
  type Session,
} from '../../services/api';
import './CrmBroadcast.css';

interface BroadcastLogItem {
  contactId: string;
  name: string;
  phone: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  error?: string;
  sentAt?: string;
}

export function CrmBroadcast() {
  // 1. Data queries
  const { data: packagesData, isLoading: loadingPackages } = useQuery({
    queryKey: ['broadcast-packages'],
    queryFn: () => crmApi.listPackages({ isActive: true }),
  });

  const { data: contactsData } = useQuery({
    queryKey: ['broadcast-contacts'],
    queryFn: () => crmApi.listContacts({ limit: 1000 }),
  });

  const { data: adForms = [] } = useQuery({
    queryKey: ['crm-ad-form-links'],
    queryFn: () => crmApi.getAdFormLinks(),
  });

  const { data: sessions = [], isLoading: loadingSessions } = useQuery({
    queryKey: ['broadcast-sessions'],
    queryFn: () => sessionApi.list(),
  });

  const packages: TravelPackage[] = packagesData?.items || [];
  const contacts: CrmContact[] = contactsData?.items || [];
  const activeSessions = (sessions as Session[]).filter(
    s => s.status === 'ready' || (s.status as string) === 'WORKING' || (s.status as string) === 'CONNECTED',
  );

  // 2. Selection states
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [audienceTab, setAudienceTab] = useState<'all' | 'new' | 'engaged' | 'booked'>('all');
  const [searchContact, setSearchContact] = useState<string>('');
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set());

  // 3. Message template state
  const [messageTemplate, setMessageTemplate] = useState<string>(
    '🌟 *Special Holiday Offer from Jainam Tours & Travels!* 🌟\n\n' +
      'Hello {name}! ✈️\n' +
      'We are excited to share our exclusive new package *{packageName}*!\n\n' +
      '📍 *Destination:* {destination}\n' +
      '⏱️ *Duration:* {duration}\n' +
      '💰 *Special Price:* ₹{price} per person\n\n' +
      '✨ *Inclusions:*\n{inclusions}\n\n' +
      '👉 *View Itinerary & Book Instantly:*\n{bookingLink}\n\n' +
      'Need a custom plan? Reply to this message to chat with our travel consultant! 📞',
  );

  const [delaySeconds, setDelaySeconds] = useState<number>(3);

  // 4. Dispatcher state
  const [isSending, setIsSending] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [sendLogs, setSendLogs] = useState<BroadcastLogItem[]>([]);
  const cancelRequestedRef = useRef(false);
  const isPausedRef = useRef(false);

  // Auto-select first active session
  useEffect(() => {
    if (!selectedSessionId && activeSessions.length > 0) {
      setSelectedSessionId(activeSessions[0].id);
    }
  }, [activeSessions, selectedSessionId]);

  // When package selection changes, customize template
  useEffect(() => {
    if (!selectedPackageId) return;
    const pkg = packages.find(p => p.id === selectedPackageId);
    if (!pkg) return;

    // Find reusable link or fallback
    const formLink = (adForms as any[]).find(f => f.packageId === pkg.id);
    const bookingUrl = formLink
      ? (formLink.url || formLink.publicUrl)
      : `${window.location.origin}/crm/packages/${pkg.id}`;

    const incs = (pkg.inclusions || []).map(i => `• ${i}`).join('\n') || '• Flights, 4-Star Stay, Sightseeing, Transfers';
    const durationStr = pkg.duration || `${pkg.nights || 0} Nights / ${pkg.days || 0} Days`;
    const price = pkg.startingPrice || pkg.pricePerPerson || 0;
    const priceStr = price > 0 ? price.toLocaleString('en-IN') : 'Best Price Guaranteed';

    setMessageTemplate(
      `🌟 *Special Holiday Offer from Jainam Tours & Travels!* 🌟\n\n` +
        `Hello {name}! ✈️\n` +
        `We are thrilled to bring you our exclusive holiday package for *${pkg.name}*!\n\n` +
        `📍 *Destination:* ${pkg.destination || 'International'}\n` +
        `⏱️ *Duration:* ${durationStr}\n` +
        `💰 *Special Price:* ₹${priceStr} per person\n\n` +
        `✨ *Inclusions:*\n${incs}\n\n` +
        `👉 *View Itinerary & Book Online:*\n${bookingUrl}\n\n` +
        `Need custom dates or family packages? Reply to this message directly! 📞`,
    );
  }, [selectedPackageId, packages, adForms]);

  // Filter contacts by audience tab and search query
  const filteredContacts = contacts.filter(c => {
    // Lead status filtering
    if (audienceTab === 'new' && c.leadStatus !== 'new') return false;
    if (audienceTab === 'engaged' && c.leadStatus !== 'engaged' && c.leadStatus !== 'hot' && c.leadStatus !== 'qualified') return false;
    if (audienceTab === 'booked' && c.leadStatus !== 'booked' && c.leadStatus !== 'past_customer') return false;

    // Search query
    if (searchContact.trim()) {
      const q = searchContact.toLowerCase();
      const matchName = c.name?.toLowerCase().includes(q);
      const matchPhone = c.whatsappNumber?.includes(q);
      const matchDest = c.destination?.toLowerCase().includes(q);
      if (!matchName && !matchPhone && !matchDest) return false;
    }
    return true;
  });

  // Select all / Deselect all
  const toggleSelectAll = () => {
    if (selectedContactIds.size === filteredContacts.length) {
      setSelectedContactIds(new Set());
    } else {
      setSelectedContactIds(new Set(filteredContacts.map(c => c.id)));
    }
  };

  const toggleSelectContact = (id: string) => {
    const next = new Set(selectedContactIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedContactIds(next);
  };

  // Preview computation with sample contact
  const sampleContact = contacts.find(c => selectedContactIds.has(c.id)) ||
    contacts[0] || { name: 'Priya Sharma', whatsappNumber: '919876543210' };

  const previewText = messageTemplate.replace(/{name}/g, sampleContact.name || 'Valued Customer');

  // Handle start dispatch
  const handleStartBroadcast = async () => {
    if (!selectedSessionId) {
      alert('Please select an active WhatsApp account first!');
      return;
    }
    if (selectedContactIds.size === 0) {
      alert('Please select at least 1 contact to send the broadcast to!');
      return;
    }

    const recipients = contacts.filter(c => selectedContactIds.has(c.id));
    if (
      !window.confirm(
        `Are you sure you want to send this broadcast to ${recipients.length} customer(s)?\nA safe delay of ${delaySeconds} seconds will be maintained between each message.`,
      )
    ) {
      return;
    }

    setIsSending(true);
    setIsPaused(false);
    cancelRequestedRef.current = false;
    isPausedRef.current = false;

    // Initialize logs
    const initialLogs: BroadcastLogItem[] = recipients.map(c => ({
      contactId: c.id,
      name: c.name,
      phone: c.whatsappNumber || '',
      status: 'pending',
    }));
    setSendLogs(initialLogs);

    // Run queue item by item
    for (let i = 0; i < initialLogs.length; i++) {
      if (cancelRequestedRef.current) break;

      // Check pause
      while (isPausedRef.current && !cancelRequestedRef.current) {
        await new Promise(r => setTimeout(r, 500));
      }

      const item = initialLogs[i];

      // Update status to 'sending'
      setSendLogs(prev =>
        prev.map((log, idx) => (idx === i ? { ...log, status: 'sending' } : log)),
      );

      const cleanPhone = item.phone.replace(/\D/g, '');
      const chatId = cleanPhone.includes('@') ? cleanPhone : `${cleanPhone}@c.us`;
      const personalizedMsg = messageTemplate.replace(/{name}/g, item.name || 'Valued Customer');

      try {
        await messageApi.sendText(selectedSessionId, chatId, personalizedMsg);

        // Record CRM activity
        crmApi.addContactActivity(item.contactId, {
          type: 'whatsapp_sent',
          description: `Broadcast sent: "${packages.find(p => p.id === selectedPackageId)?.name || 'Tour Offer'}"`,
        }).catch(() => undefined);

        setSendLogs(prev =>
          prev.map((log, idx) =>
            idx === i
              ? { ...log, status: 'sent', sentAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
              : log,
          ),
        );
      } catch (err: any) {
        setSendLogs(prev =>
          prev.map((log, idx) =>
            idx === i ? { ...log, status: 'failed', error: err?.message || 'Failed to send' } : log,
          ),
        );
      }

      // Safe anti-ban delay
      if (i < initialLogs.length - 1 && !cancelRequestedRef.current) {
        await new Promise(r => setTimeout(r, delaySeconds * 1000));
      }
    }

    setIsSending(false);
    setIsPaused(false);
  };

  const handlePause = () => {
    isPausedRef.current = true;
    setIsPaused(true);
  };

  const handleResume = () => {
    isPausedRef.current = false;
    setIsPaused(false);
  };

  const handleCancel = () => {
    if (window.confirm('Do you want to stop sending the remaining broadcast messages?')) {
      cancelRequestedRef.current = true;
      setIsSending(false);
      setIsPaused(false);
    }
  };

  const sentCount = sendLogs.filter(l => l.status === 'sent').length;
  const failedCount = sendLogs.filter(l => l.status === 'failed').length;
  const totalInQueue = sendLogs.length;
  const progressPercent = totalInQueue > 0 ? Math.round(((sentCount + failedCount) / totalInQueue) * 100) : 0;

  return (
    <div className="crm-broadcast-container">
      <PageHeader
        title="WhatsApp Bulk Broadcast & Packages Promotion"
        subtitle="Send personalized WhatsApp promotions for new tour packages and holiday offers with safe anti-ban intervals."
        actions={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 20,
                fontSize: '0.8rem',
                fontWeight: 600,
                background: activeSessions.length > 0 ? '#dcfce7' : '#fee2e2',
                color: activeSessions.length > 0 ? '#15803d' : '#b91c1c',
              }}
            >
              <ShieldCheck size={14} />
              {activeSessions.length > 0 ? `${activeSessions.length} Channel Connected` : 'No Active Session'}
            </span>
          </div>
        }
      />

      {/* Main Grid: 2 Columns */}
      <div className="crm-broadcast-grid">
        {/* Left Column: Form & Settings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* STEP 1: Select Package & Channel */}
          <div className="broadcast-card">
            <div className="broadcast-card-header">
              <span className="broadcast-step-badge">1</span>
              <h3 className="broadcast-card-title">Select Tour Package & Sending Channel</h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 15 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                  Select Tour Package *
                </label>
                <select
                  className="crm-select"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  value={selectedPackageId}
                  onChange={e => setSelectedPackageId(e.target.value)}
                  disabled={loadingPackages || isSending}
                >
                  <option value="">-- Choose a Tour Package --</option>
                  {packages.map(p => {
                    const price = p.startingPrice || p.pricePerPerson || 0;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.destination} · ₹{price.toLocaleString('en-IN')})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                  WhatsApp Sending Channel *
                </label>
                <select
                  className="crm-select"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  value={selectedSessionId}
                  onChange={e => setSelectedSessionId(e.target.value)}
                  disabled={loadingSessions || isSending}
                >
                  {activeSessions.length === 0 ? (
                    <option value="">No Active WhatsApp Session</option>
                  ) : (
                    activeSessions.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.id} ({s.status})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* STEP 2: Audience Filter & Target Contacts */}
          <div className="broadcast-card">
            <div className="broadcast-card-header">
              <span className="broadcast-step-badge">2</span>
              <h3 className="broadcast-card-title">
                Target Audience ({selectedContactIds.size} of {filteredContacts.length} selected)
              </h3>
            </div>

            {/* Audience Tabs */}
            <div className="audience-tabs">
              <button
                type="button"
                className={`audience-tab ${audienceTab === 'all' ? 'active' : ''}`}
                onClick={() => setAudienceTab('all')}
              >
                All Contacts ({contacts.length})
              </button>
              <button
                type="button"
                className={`audience-tab ${audienceTab === 'new' ? 'active' : ''}`}
                onClick={() => setAudienceTab('new')}
              >
                New Leads ({contacts.filter(c => c.leadStatus === 'new').length})
              </button>
              <button
                type="button"
                className={`audience-tab ${audienceTab === 'engaged' ? 'active' : ''}`}
                onClick={() => setAudienceTab('engaged')}
              >
                Engaged & Hot ({contacts.filter(c => c.leadStatus === 'engaged' || c.leadStatus === 'hot' || c.leadStatus === 'qualified').length})
              </button>
              <button
                type="button"
                className={`audience-tab ${audienceTab === 'booked' ? 'active' : ''}`}
                onClick={() => setAudienceTab('booked')}
              >
                Booked / Past ({contacts.filter(c => c.leadStatus === 'booked' || c.leadStatus === 'past_customer').length})
              </button>
            </div>

            {/* Search & Select All Actions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', width: 260 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Search name, phone, destination..."
                  value={searchContact}
                  onChange={e => setSearchContact(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '6px 10px 6px 30px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    fontSize: '0.82rem',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="crm-btn crm-btn-secondary"
                  style={{ fontSize: '0.78rem', padding: '4px 10px' }}
                >
                  {selectedContactIds.size === filteredContacts.length ? 'Deselect All' : 'Select All Filtered'}
                </button>
              </div>
            </div>

            {/* Contacts Table List */}
            <div className="contacts-table-wrapper">
              <table className="broadcast-table">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>
                      <input
                        type="checkbox"
                        checked={filteredContacts.length > 0 && selectedContactIds.size === filteredContacts.length}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th>Name</th>
                    <th>WhatsApp Phone</th>
                    <th>Status</th>
                    <th>Preferred Destination</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContacts.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: '#94a3b8' }}>
                        No contacts found in this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredContacts.slice(0, 150).map(c => {
                      const isChecked = selectedContactIds.has(c.id);
                      return (
                        <tr key={c.id} onClick={() => toggleSelectContact(c.id)} style={{ cursor: 'pointer' }}>
                          <td onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectContact(c.id)}
                            />
                          </td>
                          <td style={{ fontWeight: 600 }}>{c.name || 'Unnamed'}</td>
                          <td>+{c.whatsappNumber || 'N/A'}</td>
                          <td>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 10,
                                fontSize: '0.74rem',
                                background: c.leadStatus === 'booked' ? '#dcfce7' : '#f1f5f9',
                                color: c.leadStatus === 'booked' ? '#15803d' : '#475569',
                              }}
                            >
                              {c.leadStatus}
                            </span>
                          </td>
                          <td>{c.destination || 'General'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredContacts.length > 150 && (
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, textAlign: 'right' }}>
                Showing first 150 of {filteredContacts.length} contacts
              </div>
            )}
          </div>

          {/* STEP 3: Message Textarea & Delay */}
          <div className="broadcast-card">
            <div className="broadcast-card-header">
              <span className="broadcast-step-badge">3</span>
              <h3 className="broadcast-card-title">Customize Broadcast Message</h3>
            </div>

            <div style={{ marginBottom: 10 }}>
              <textarea
                rows={9}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                }}
                value={messageTemplate}
                onChange={e => setMessageTemplate(e.target.value)}
                disabled={isSending}
              />
            </div>

            {/* Dynamic Tag Pills */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 15 }}>
              <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Insert Tag:</span>
              {['{name}', '{destination}', '{duration}', '{price}', '{bookingLink}'].map(tag => (
                <button
                  key={tag}
                  type="button"
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: '0.75rem',
                    background: '#f1f5f9',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                  }}
                  onClick={() => setMessageTemplate(prev => prev + ' ' + tag)}
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Anti-Ban Safe Delay Setting */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 15, background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
              <ShieldCheck size={18} color="#059669" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#1e293b' }}>
                  Anti-Ban Safe Delay Between Messages
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Recommended: 3 to 5 seconds to prevent WhatsApp temporary spam blocking.
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={delaySeconds}
                  onChange={e => setDelaySeconds(Math.max(1, parseInt(e.target.value) || 3))}
                  disabled={isSending}
                  style={{ width: 60, padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', textAlign: 'center' }}
                />
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>sec</span>
              </div>
            </div>

            {/* Launch / Dispatch Controls */}
            <div style={{ marginTop: 20, display: 'flex', gap: 12, alignItems: 'center' }}>
              {!isSending ? (
                <button
                  type="button"
                  onClick={handleStartBroadcast}
                  className="crm-btn crm-btn-primary"
                  style={{
                    padding: '10px 22px',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    background: '#16a34a',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                  disabled={selectedContactIds.size === 0 || !selectedSessionId}
                >
                  <Send size={16} /> Send WhatsApp Broadcast ({selectedContactIds.size} Contacts)
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 10 }}>
                  {!isPaused ? (
                    <button
                      type="button"
                      onClick={handlePause}
                      className="crm-btn"
                      style={{ background: '#f59e0b', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Pause size={14} /> Pause Dispatch
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResume}
                      className="crm-btn"
                      style={{ background: '#16a34a', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Play size={14} /> Resume Dispatch
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="crm-btn"
                    style={{ background: '#ef4444', color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Square size={14} /> Stop
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live WhatsApp Preview & Dispatch Queue */}
        <div>
          {/* WhatsApp Chat Preview */}
          <div className="broadcast-card">
            <h3 className="broadcast-card-title" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={16} color="#16a34a" /> Live Customer WhatsApp Preview
            </h3>

            <div className="whatsapp-preview-card">
              <div style={{ fontSize: '0.74rem', color: '#64748b', marginBottom: 6, textAlign: 'center' }}>
                Preview as seen by: <strong>{sampleContact.name}</strong>
              </div>

              <div className="whatsapp-chat-bubble">
                <div style={{ whiteSpace: 'pre-wrap' }}>{previewText}</div>
                <div className="whatsapp-bubble-time">
                  {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  <span style={{ color: '#53bdeb' }}>✓✓</span>
                </div>
              </div>
            </div>
          </div>

          {/* Live Sending Engine Progress */}
          {sendLogs.length > 0 && (
            <div className="broadcast-card" style={{ marginTop: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="broadcast-card-title">Live Dispatch Status</h3>
                <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{progressPercent}% Completed</span>
              </div>

              {/* Progress Bar */}
              <div className="broadcast-progress-bar">
                <div className="broadcast-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>

              {/* Counts */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#64748b', marginTop: 8 }}>
                <span style={{ color: '#16a34a', fontWeight: 600 }}>✓ Sent: {sentCount}</span>
                <span style={{ color: '#ef4444', fontWeight: 600 }}>✗ Failed: {failedCount}</span>
                <span>Total: {totalInQueue}</span>
              </div>

              {/* Status List */}
              <div className="broadcast-queue-list">
                {sendLogs.map((log, idx) => (
                  <div key={idx} className="broadcast-queue-item">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{log.name || 'Customer'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>+{log.phone}</div>
                    </div>
                    <div>
                      {log.status === 'sent' && (
                        <span style={{ color: '#16a34a', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle size={13} /> Sent ({log.sentAt})
                        </span>
                      )}
                      {log.status === 'sending' && (
                        <span style={{ color: '#2563eb', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <RefreshCw size={13} className="spin" /> Sending...
                        </span>
                      )}
                      {log.status === 'pending' && (
                        <span style={{ color: '#94a3b8', fontSize: '0.76rem' }}>Waiting</span>
                      )}
                      {log.status === 'failed' && (
                        <span style={{ color: '#ef4444', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 4 }} title={log.error}>
                          <AlertCircle size={13} /> Failed
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
