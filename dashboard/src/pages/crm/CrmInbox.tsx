import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Send,
  Bot,
  UserCheck,
  Save,
  MessageSquare,
  Calendar,
  MapPin,
  Wallet,
  Users,
  FileText,
} from 'lucide-react';
import { aiApi, crmApi, type CrmContact, type LeadStatus } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import { useProfilePictures } from '../../hooks/useProfilePictures';
import { CrmAvatar } from '../../components/CrmAvatar';
import './CrmShared.css';

const LEAD_STATUS_OPTIONS: LeadStatus[] = [
  'new',
  'qualified',
  'engaged',
  'hot',
  'quote_sent',
  'call_scheduled',
  'booked',
  'past_customer',
  'cold',
  'lost',
];

export function CrmInbox() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const { selectedSessionId, activeSession } = useWhatsAppAccount();

  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'ai' | 'paused'>('all');
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedChat, setSelectedChat] = useState<{ chatId: string; sessionId: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const qChatId = searchParams.get('chatId');
    const qSessionId = searchParams.get('sessionId');
    if (qChatId) {
      const resolvedSessionId = qSessionId || activeSession?.id || (selectedSessionId !== 'all' ? selectedSessionId : '');
      if (qSessionId && selectedSessionId !== 'all' && qSessionId !== selectedSessionId) {
        setShowAllAccounts(true);
      }
      if (resolvedSessionId) {
        setSelectedChat({ chatId: qChatId, sessionId: resolvedSessionId });
      }
    }
  }, [searchParams, activeSession?.id, selectedSessionId]);
  const [replyText, setReplyText] = useState('');
  const [crmForm, setCrmForm] = useState<Partial<CrmContact>>({});
  const [showBookingFormModal, setShowBookingFormModal] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [sendingBookingForm, setSendingBookingForm] = useState(false);
  const [directBookingFields, setDirectBookingFields] = useState({
    fullName: '',
    email: '',
    city: '',
    travelStartDate: '',
    returnDate: '',
    adults: 2,
    children: 0,
    rooms: 1,
    mealPlan: 'Veg',
    specialRequests: '',
    sendWhatsApp: true,
  });

  const { data: packagesData } = useQuery({
    queryKey: ['crm-inbox-packages'],
    queryFn: () => crmApi.listPackages({ activeOnly: true, take: 200 }),
  });
  const packages = packagesData?.items || [];

  const effectiveSessionId = showAllAccounts || selectedSessionId === 'all' ? undefined : selectedSessionId;

  const { data: convData } = useQuery({
    queryKey: ['crm-inbox-convs', filterTab, search, effectiveSessionId],
    queryFn: () =>
      aiApi.listConversations({
        search: search || undefined,
        sessionId: effectiveSessionId,
        take: 50,
      }),
    refetchInterval: 3000,
  });

  const { data: crmContactsData } = useQuery({
    queryKey: ['crm-inbox-contacts'],
    queryFn: () => crmApi.listContacts({ take: 200 }),
    refetchInterval: 10000,
  });

  const { data: team = [] } = useQuery({
    queryKey: ['crm-team'],
    queryFn: () => crmApi.listTeam(),
  });

  const { data: msgData } = useQuery({
    queryKey: ['crm-inbox-messages', selectedChat?.sessionId, selectedChat?.chatId],
    queryFn: () =>
      selectedChat ? aiApi.getConversationMessages(selectedChat.chatId, selectedChat.sessionId, { take: 150 }) : null,
    enabled: Boolean(selectedChat),
    refetchInterval: 2000,
  });

  const crmContact = (crmContactsData?.items || []).find(
    c =>
      selectedChat &&
      (c.chatId === selectedChat.chatId || c.whatsappNumber === selectedChat.chatId.replace(/@.*$/, '')),
  );

  useEffect(() => {
    if (crmContact) {
      setCrmForm({
        name: crmContact.name,
        email: crmContact.email || '',
        destination: crmContact.destination || '',
        travelStartDate: crmContact.travelStartDate || '',
        budget: crmContact.budget ?? undefined,
        adults: crmContact.adults ?? undefined,
        children: crmContact.children ?? undefined,
        leadStatus: crmContact.leadStatus,
        assignedAgentId: crmContact.assignedAgentId || '',
        nextFollowUpAt: crmContact.nextFollowUpAt ? crmContact.nextFollowUpAt.slice(0, 16) : '',
        internalNotes: crmContact.internalNotes || '',
      });
    } else {
      setCrmForm({});
    }
  }, [crmContact?.id]);

  const sendMutation = useMutation({
    mutationFn: () =>
      aiApi.manualReply(selectedChat!.chatId, { sessionId: selectedChat!.sessionId, text: replyText.trim() }),
    onSuccess: () => {
      setReplyText('');
      queryClient.invalidateQueries({ queryKey: ['crm-inbox-messages'] });
      toast.success('Message sent');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to send'),
  });

  const toggleAiMutation = useMutation({
    mutationFn: async (pause: boolean) => {
      if (!selectedChat) return;
      if (pause) return aiApi.pauseContact(selectedChat.chatId, selectedChat.sessionId, 'manual_takeover');
      return aiApi.resumeContact(selectedChat.chatId, selectedChat.sessionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-inbox-messages'] });
      queryClient.invalidateQueries({ queryKey: ['crm-inbox-convs'] });
      toast.success('AI status updated');
    },
  });

  const saveCrmMutation = useMutation({
    mutationFn: () => crmApi.updateContact(crmContact!.id, crmForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-inbox-contacts'] });
      toast.success('Customer CRM details saved');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to update CRM contact'),
  });

  const conversations = (convData?.items || []).filter((c: any) => {
    if (filterTab === 'active' || filterTab === 'ai') return c.status === 'active';
    if (filterTab === 'paused') return c.status === 'paused';
    return true;
  });

  useEffect(() => {
    if (!selectedChat && !searchParams.get('chatId') && conversations.length > 0) {
      setSelectedChat({ chatId: conversations[0].chatId, sessionId: conversations[0].sessionId });
    }
  }, [selectedChat, searchParams, conversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgData?.messages?.length, selectedChat?.chatId]);

  const picSessionId =
    selectedChat?.sessionId ||
    effectiveSessionId ||
    activeSession?.id ||
    conversations[0]?.sessionId ||
    undefined;
  const convPicIds = Array.from(
    new Set(
      [...conversations.map((c: any) => c.chatId), selectedChat?.chatId].filter(Boolean) as string[],
    ),
  );
  const { data: profilePics = {} } = useProfilePictures(picSessionId, convPicIds);

  return (
    <div className="crm-page crm-inbox-page">
      <div className="crm-inbox-layout">
        {/* LEFT COLUMN */}
        <div className="crm-card" style={{ padding: '0.85rem', overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#64748b' }} />
              <input
                type="text"
                className="form-control"
                style={{ paddingLeft: 32 }}
                placeholder="Search contacts..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={`btn btn-sm ${showAllAccounts ? 'btn-primary' : 'btn-secondary'}`}
              title={
                showAllAccounts || !activeSession
                  ? 'Connected Number: All Numbers'
                  : `Connected Number: ${activeSession.pushName || activeSession.name}${activeSession.phone ? ` (+${activeSession.phone})` : ''}`
              }
              onClick={() => setShowAllAccounts(v => !v)}
              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              {showAllAccounts ? 'All' : 'Active'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {(['all', 'active', 'ai', 'paused'] as const).map(tab => (
              <button
                key={tab}
                className={`crm-tab-btn ${filterTab === tab ? 'active' : ''}`}
                style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }}
                onClick={() => setFilterTab(tab)}
              >
                {tab === 'all' ? 'All Chats' : tab === 'active' ? 'Active' : tab === 'ai' ? 'AI Chats' : 'Waiting'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {conversations.map((conv: any) => {
              const isSelected = selectedChat?.chatId === conv.chatId && selectedChat?.sessionId === conv.sessionId;
              return (
                <button
                  key={conv.id}
                  onClick={() => setSelectedChat({ chatId: conv.chatId, sessionId: conv.sessionId })}
                  style={{
                    textAlign: 'left',
                    padding: '0.65rem 0.75rem',
                    borderRadius: 10,
                    border: isSelected ? '1px solid #C89B3C' : '1px solid var(--border, #EAE4D7)',
                    background: isSelected ? 'rgba(200, 155, 60, 0.1)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem',
                  }}
                >
                  <CrmAvatar name={conv.contactName || conv.chatId} pictureUrl={profilePics[conv.chatId]} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {conv.contactName || conv.chatId.replace(/@.*$/, '')}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#667085' }}>
                      {conv.totalMessages} msgs • {conv.status}
                    </div>
                  </div>
                </button>
              );
            })}
            {conversations.length === 0 && (
              <div className="text-muted text-center" style={{ padding: '2rem 0.5rem', fontSize: '0.85rem' }}>
                No conversations yet.
              </div>
            )}
          </div>
        </div>

        {/* MIDDLE COLUMN */}
        <div className="crm-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {!selectedChat ? (
            <div style={{ margin: 'auto', textAlign: 'center', color: '#64748b', padding: '2rem' }}>
              <MessageSquare size={40} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
              <div>Select a WhatsApp conversation to view messages & AI replies</div>
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderBottom: '1px solid var(--border-color, #e2e8f0)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <CrmAvatar
                    name={msgData?.contact?.contactName || selectedChat.chatId.replace(/@.*$/, '')}
                    pictureUrl={profilePics[selectedChat.chatId]}
                    size={38}
                  />
                  <div>
                    <strong>{msgData?.contact?.contactName || selectedChat.chatId.replace(/@.*$/, '')}</strong>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedChat.chatId}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setSelectedPackageId(packages[0]?.id || '');
                      setDirectBookingFields({
                        fullName: crmContact?.name || msgData?.contact?.contactName || '',
                        email: crmContact?.email || '',
                        city: '',
                        travelStartDate: crmContact?.travelStartDate || new Date().toISOString().slice(0, 10),
                        returnDate: crmContact?.returnDate || '',
                        adults: crmContact?.adults || 2,
                        children: crmContact?.children || 0,
                        rooms: crmContact?.rooms || 1,
                        mealPlan: 'Veg',
                        specialRequests: crmContact?.specialRequirements || '',
                        sendWhatsApp: true,
                      });
                      setShowBookingFormModal(true);
                    }}
                  >
                    <FileText size={14} /> Save Booking
                  </button>
                  <button
                    className={`crm-tab-btn ${!msgData?.contact?.aiPaused ? 'active' : ''}`}
                    onClick={() => toggleAiMutation.mutate(!msgData?.contact?.aiPaused)}
                  >
                    {msgData?.contact?.aiPaused ? (
                      <>
                        <UserCheck size={14} /> AI OFF (Manual)
                      </>
                    ) : (
                      <>
                        <Bot size={14} /> AI ON
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                {(msgData?.messages || []).map((m: any) => {
                  const isOut = m.role === 'model' || m.sender !== 'contact';
                  const imgSrc = m.mediaUrl || (m.media?.data ? (m.media.data.startsWith('data:') ? m.media.data : `data:${m.media.mimetype || 'image/jpeg'};base64,${m.media.data}`) : null);
                  return (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: isOut ? 'flex-end' : 'flex-start',
                        maxWidth: '78%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 12,
                        background: isOut ? 'linear-gradient(135deg, #C89B3C 0%, #A67B20 100%)' : 'var(--bg-light, #FAF8F4)',
                        color: isOut ? '#ffffff' : 'var(--text-primary, #2B2B33)',
                        fontSize: '0.88rem',
                      }}
                    >
                      {imgSrc && (
                        <div style={{ marginBottom: 6 }}>
                          <img
                            src={imgSrc}
                            alt="Media"
                            style={{
                              maxWidth: '100%',
                              maxHeight: '260px',
                              borderRadius: 8,
                              display: 'block',
                              objectFit: 'contain',
                              cursor: 'pointer',
                            }}
                            onClick={() => window.open(imgSrc, '_blank')}
                          />
                        </div>
                      )}
                      {m.text && <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>}
                      <div style={{ fontSize: '0.7rem', opacity: 0.75, marginTop: 4 }}>
                        {m.sender === 'ai' ? 'AI • ' : m.sender === 'human_agent' ? 'Agent • ' : ''}
                        {new Date(m.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (replyText.trim()) sendMutation.mutate();
                }}
                style={{
                  padding: '0.75rem 1rem',
                  borderTop: '1px solid var(--border-color, #e2e8f0)',
                  display: 'flex',
                  gap: '0.5rem',
                }}
              >
                <input
                  type="text"
                  className="form-control"
                  placeholder="Type a manual reply (pauses AI for this contact)..."
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={sendMutation.isPending}>
                  <Send size={15} />
                </button>
              </form>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: CUSTOMER CRM PANEL */}
        <div className="crm-card" style={{ overflowY: 'auto', padding: '0.9rem' }}>
          <h3 className="crm-card-title">Customer Travel Profile</h3>
          {!crmContact ? (
            <div className="text-muted" style={{ fontSize: '0.85rem' }}>
              Select a conversation to view or edit customer travel requirements.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem' }}>
              <div>
                <label className="form-label">Customer Name</label>
                <input
                  className="form-control"
                  value={crmForm.name || ''}
                  onChange={e => setCrmForm({ ...crmForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">WhatsApp</label>
                <input className="form-control" value={`+${crmContact.whatsappNumber}`} disabled />
              </div>
              <div>
                <label className="form-label">
                  <MapPin size={13} /> Destination
                </label>
                <input
                  className="form-control"
                  value={crmForm.destination || ''}
                  onChange={e => setCrmForm({ ...crmForm, destination: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <div>
                  <label className="form-label">
                    <Calendar size={13} /> Travel Date
                  </label>
                  <input
                    className="form-control"
                    value={crmForm.travelStartDate || ''}
                    onChange={e => setCrmForm({ ...crmForm, travelStartDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">
                    <Wallet size={13} /> Budget
                  </label>
                  <input
                    type="number"
                    className="form-control"
                    value={crmForm.budget ?? ''}
                    onChange={e => setCrmForm({ ...crmForm, budget: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <div>
                  <label className="form-label">
                    <Users size={13} /> Adults
                  </label>
                  <input
                    type="number"
                    className="form-control"
                    value={crmForm.adults ?? ''}
                    onChange={e => setCrmForm({ ...crmForm, adults: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
                <div>
                  <label className="form-label">Children</label>
                  <input
                    type="number"
                    className="form-control"
                    value={crmForm.children ?? ''}
                    onChange={e => setCrmForm({ ...crmForm, children: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
              </div>
              <div>
                <label className="form-label">Lead Status</label>
                <select
                  className="form-control"
                  value={crmForm.leadStatus || 'new'}
                  onChange={e => setCrmForm({ ...crmForm, leadStatus: e.target.value as LeadStatus })}
                >
                  {LEAD_STATUS_OPTIONS.map(s => (
                    <option key={s} value={s}>
                      {s.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Assigned Employee</label>
                <select
                  className="form-control"
                  value={crmForm.assignedAgentId || ''}
                  onChange={e => setCrmForm({ ...crmForm, assignedAgentId: e.target.value || null })}
                >
                  <option value="">Unassigned</option>
                  {team.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">
                  <FileText size={13} /> Internal Notes
                </label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={crmForm.internalNotes || ''}
                  onChange={e => setCrmForm({ ...crmForm, internalNotes: e.target.value })}
                />
              </div>
              <button
                className="btn btn-primary"
                onClick={() => saveCrmMutation.mutate()}
                disabled={saveCrmMutation.isPending}
              >
                <Save size={15} /> Save CRM Profile
              </button>
            </div>
          )}
        </div>
      </div>

      {showBookingFormModal && selectedChat && (
        <div className="crm-modal-backdrop" onClick={() => setShowBookingFormModal(false)}>
          <div className="crm-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="crm-modal-header">
              <h3 style={{ margin: 0 }}>Save Booking Directly (No Link Needed)</h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: '#667085', marginTop: 4 }}>
              Save the booking for <strong>{crmContact?.name || selectedChat.chatId}</strong> directly in your local CRM
              and optionally send a WhatsApp confirmation with the Booking Reference.
            </p>
            <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="crm-label">Travel Package *</label>
                <select
                  className="crm-input"
                  value={selectedPackageId}
                  onChange={e => setSelectedPackageId(e.target.value)}
                >
                  <option value="">Select package...</option>
                  {packages.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.destination}) — {p.currency} {(p.pricePerPerson || p.startingPrice).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="crm-label">Customer Name *</label>
                <input
                  className="crm-input"
                  value={directBookingFields.fullName}
                  onChange={e => setDirectBookingFields(f => ({ ...f, fullName: e.target.value }))}
                  placeholder="Full Name"
                />
              </div>
              <div>
                <label className="crm-label">Departure City</label>
                <input
                  className="crm-input"
                  value={directBookingFields.city}
                  onChange={e => setDirectBookingFields(f => ({ ...f, city: e.target.value }))}
                  placeholder="e.g. Ahmedabad"
                />
              </div>
              <div>
                <label className="crm-label">Travel Start Date *</label>
                <input
                  type="date"
                  className="crm-input"
                  value={directBookingFields.travelStartDate}
                  onChange={e => setDirectBookingFields(f => ({ ...f, travelStartDate: e.target.value }))}
                />
              </div>
              <div>
                <label className="crm-label">Return Date</label>
                <input
                  type="date"
                  className="crm-input"
                  value={directBookingFields.returnDate}
                  onChange={e => setDirectBookingFields(f => ({ ...f, returnDate: e.target.value }))}
                />
              </div>
              <div>
                <label className="crm-label">Adults</label>
                <input
                  type="number"
                  min={1}
                  className="crm-input"
                  value={directBookingFields.adults}
                  onChange={e => setDirectBookingFields(f => ({ ...f, adults: Math.max(1, Number(e.target.value) || 1) }))}
                />
              </div>
              <div>
                <label className="crm-label">Children / Rooms</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    min={0}
                    className="crm-input"
                    value={directBookingFields.children}
                    onChange={e => setDirectBookingFields(f => ({ ...f, children: Math.max(0, Number(e.target.value) || 0) }))}
                    title="Children"
                  />
                  <input
                    type="number"
                    min={1}
                    className="crm-input"
                    value={directBookingFields.rooms}
                    onChange={e => setDirectBookingFields(f => ({ ...f, rooms: Math.max(1, Number(e.target.value) || 1) }))}
                    title="Rooms"
                  />
                </div>
              </div>
              <div>
                <label className="crm-label">Meal Plan</label>
                <select
                  className="crm-input"
                  value={directBookingFields.mealPlan}
                  onChange={e => setDirectBookingFields(f => ({ ...f, mealPlan: e.target.value }))}
                >
                  <option value="Veg">Veg</option>
                  <option value="Jain">Jain</option>
                  <option value="Regular">Regular</option>
                </select>
              </div>
              <div>
                <label className="crm-label">Email</label>
                <input
                  type="email"
                  className="crm-input"
                  value={directBookingFields.email}
                  onChange={e => setDirectBookingFields(f => ({ ...f, email: e.target.value }))}
                  placeholder="Optional"
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="crm-label">Special Requests</label>
                <input
                  className="crm-input"
                  value={directBookingFields.specialRequests}
                  onChange={e => setDirectBookingFields(f => ({ ...f, specialRequests: e.target.value }))}
                  placeholder="Flight, Visa, Hotel preference, etc."
                />
              </div>
              <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={directBookingFields.sendWhatsApp}
                  onChange={e => setDirectBookingFields(f => ({ ...f, sendWhatsApp: e.target.checked }))}
                />
                Send Booking Reference confirmation message on WhatsApp
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button
                type="button"
                className="crm-btn crm-btn-secondary"
                onClick={() => setShowBookingFormModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="crm-btn crm-btn-primary"
                disabled={!selectedPackageId || !directBookingFields.fullName.trim() || sendingBookingForm}
                onClick={async () => {
                  setSendingBookingForm(true);
                  try {
                    const res = await crmApi.createDirectBookingFromChat({
                      contactId: crmContact?.id,
                      sessionId: selectedChat.sessionId,
                      chatId: selectedChat.chatId,
                      packageId: selectedPackageId,
                      fullName: directBookingFields.fullName.trim(),
                      email: directBookingFields.email.trim() || undefined,
                      city: directBookingFields.city.trim() || undefined,
                      travelStartDate: directBookingFields.travelStartDate || undefined,
                      returnDate: directBookingFields.returnDate || undefined,
                      adults: directBookingFields.adults,
                      children: directBookingFields.children,
                      rooms: directBookingFields.rooms,
                      mealPlan: directBookingFields.mealPlan,
                      specialRequests: directBookingFields.specialRequests.trim() || undefined,
                      sendWhatsApp: directBookingFields.sendWhatsApp,
                    });
                    toast.success(
                      res.whatsappSent
                        ? `Booking ${res.bookingNumber} saved & confirmed on WhatsApp!`
                        : `Booking ${res.bookingNumber} saved in CRM!`,
                    );
                    setShowBookingFormModal(false);
                    queryClient.invalidateQueries({ queryKey: ['crm-inbox-messages'] });
                    queryClient.invalidateQueries({ queryKey: ['crm-inbox-contacts'] });
                  } catch (err: any) {
                    toast.error(err.message || 'Failed to save booking');
                  } finally {
                    setSendingBookingForm(false);
                  }
                }}
              >
                {sendingBookingForm ? 'Saving...' : 'Save Booking'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
