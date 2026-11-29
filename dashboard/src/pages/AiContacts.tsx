import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  CheckCircle,
  XCircle,
  Shield,
  ShieldOff,
  Edit,
  Save,
  X,
  PlayCircle,
  PauseCircle,
  Loader2,
} from 'lucide-react';
import { aiApi, type ContactAiSettings } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';
import './AiContacts.css';

export function AiContacts() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { selectedSessionId } = useWhatsAppAccount();
  const activeSessionId = selectedSessionId !== 'all' ? selectedSessionId : undefined;

  const [search, setSearch] = useState('');
  const [editingContact, setEditingContact] = useState<ContactAiSettings | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [notes, setNotes] = useState('');

  const { data: contactsData, isLoading } = useQuery({
    queryKey: ['ai-contacts', search, activeSessionId],
    queryFn: () => aiApi.listContacts({ sessionId: activeSessionId, search: search || undefined, take: 50 }),
  });

  const contacts = contactsData?.items || [];

  const updateContactMutation = useMutation({
    mutationFn: ({ chatId, sessionId, data }: { chatId: string; sessionId: string; data: Partial<ContactAiSettings> }) =>
      aiApi.updateContact(chatId, sessionId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-contacts'] });
      setEditingContact(null);
      toast.success('Contact AI settings updated');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update contact');
    },
  });

  const openEditModal = (contact: ContactAiSettings) => {
    setEditingContact(contact);
    setCustomPrompt(contact.customPrompt || '');
    setNotes(contact.notes || '');
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;
    updateContactMutation.mutate({
      chatId: editingContact.chatId,
      sessionId: editingContact.sessionId,
      data: {
        customPrompt: customPrompt.trim() || undefined,
        notes: notes.trim() || undefined,
      },
    });
  };

  return (
    <div className="ai-contacts-page">
      <PageHeader
        title="Contacts & AI Auto-Reply Controls"
        subtitle="Manage individual contact AI toggles, allowlists, blocklists, and contact-specific prompts"
      />

      {/* Filter and Search Bar */}
      <div className="contacts-toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="form-control"
            placeholder="Search contacts by name or phone number..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Contacts Table */}
      <div className="contacts-table-card">
        <table className="contacts-table">
          <thead>
            <tr>
              <th>Contact</th>
              <th>Phone / Chat ID</th>
              <th>AI Status</th>
              <th>Allowlist</th>
              <th>Blocklist</th>
              <th>Last Interaction</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="text-center py-4">
                  <Loader2 size={24} className="animate-spin inline" />
                </td>
              </tr>
            ) : contacts.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-4 text-muted">
                  No contacts found. Incoming messages will populate this list automatically.
                </td>
              </tr>
            ) : (
              contacts.map(c => {
                const phone = c.resolvedPhone || c.chatId.replace(/@.*$/, '');
                const lastInteraction = c.lastRepliedAt || c.lastInteractionAt;
                return (
                  <tr key={c.id}>
                    <td>
                      <div className="contact-name-cell">
                        <strong>{c.contactName || (c.resolvedPhone ? `+${c.resolvedPhone}` : 'WhatsApp User')}</strong>
                        {c.customPrompt && <span className="custom-prompt-indicator">Custom Prompt</span>}
                      </div>
                    </td>
                    <td>
                      <code className="phone-code">{phone}</code>
                    </td>
                    <td>
                      {c.aiPaused ? (
                        <span className="badge badge-warning" title={c.pausedReason || 'Paused'}>
                          Paused (Takeover)
                        </span>
                      ) : c.enabled ? (
                        <span className="badge badge-success">Active</span>
                      ) : (
                        <span className="badge badge-secondary">Disabled</span>
                      )}
                    </td>
                    <td>
                      <button
                        className={`toggle-icon-btn ${c.isAllowlisted ? 'text-success' : 'text-muted'}`}
                        onClick={() =>
                          updateContactMutation.mutate({
                            chatId: c.chatId,
                            sessionId: c.sessionId,
                            data: { isAllowlisted: !c.isAllowlisted },
                          })
                        }
                        title="Toggle Allowlist"
                      >
                        {c.isAllowlisted ? <Shield size={18} /> : <ShieldOff size={18} />}
                      </button>
                    </td>
                    <td>
                      <button
                        className={`toggle-icon-btn ${c.isBlocklisted ? 'text-danger' : 'text-muted'}`}
                        onClick={() =>
                          updateContactMutation.mutate({
                            chatId: c.chatId,
                            sessionId: c.sessionId,
                            data: { isBlocklisted: !c.isBlocklisted },
                          })
                        }
                        title="Toggle Blocklist"
                      >
                        {c.isBlocklisted ? <XCircle size={18} /> : <CheckCircle size={18} />}
                      </button>
                    </td>
                    <td className="text-muted text-sm">
                      {lastInteraction ? new Date(lastInteraction).toLocaleString() : 'Never'}
                    </td>
                    <td className="text-right">
                      <div className="action-btn-group">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            updateContactMutation.mutate({
                              chatId: c.chatId,
                              sessionId: c.sessionId,
                              data: { aiPaused: !c.aiPaused },
                            })
                          }
                          title={c.aiPaused ? 'Resume AI' : 'Pause AI'}
                        >
                          {c.aiPaused ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEditModal(c)}
                          title="Edit Custom Prompt"
                        >
                          <Edit size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal for editing contact instructions */}
      {editingContact && (
        <div className="modal-overlay" onClick={() => setEditingContact(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Custom AI Instructions: {editingContact.contactName || editingContact.chatId}</h3>
              <button className="btn-icon" onClick={() => setEditingContact(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveModal}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">
                    Contact-Specific Custom Prompt
                    <span className="label-hint">Special instructions specifically for this contact.</span>
                  </label>
                  <textarea
                    className="form-control"
                    rows={4}
                    placeholder="e.g. Always address this VIP client respectfully as Shri Patel. Inform him about our new catalog."
                    value={customPrompt}
                    onChange={e => setCustomPrompt(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Internal Contact Notes</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. VIP Client, Wholesale Lead"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingContact(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={updateContactMutation.isPending}>
                  <Save size={16} /> Save Instructions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
export default AiContacts;
