import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, CheckCircle, PhoneCall, Clock, X } from 'lucide-react';
import { crmApi } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../hooks/useToast';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import './CrmShared.css';

export function CrmFollowUps() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { selectedSessionId, activeSession } = useWhatsAppAccount();
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    contactId: '',
    type: 'follow_up' as 'follow_up' | 'call',
    scheduledAt: '',
    notes: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['crm-follow-ups', statusFilter, selectedSessionId],
    queryFn: () =>
      crmApi.listFollowUps({
        status: statusFilter,
        sessionId: selectedSessionId !== 'all' ? selectedSessionId : undefined,
      }),
  });

  const { data: contactsData } = useQuery({
    queryKey: ['crm-contacts-select'],
    queryFn: () => crmApi.listContacts({ take: 200 }),
  });

  const createMutation = useMutation({
    mutationFn: () => crmApi.createFollowUp(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-follow-ups'] });
      setShowModal(false);
      toast.success('Follow-up scheduled');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to schedule'),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => crmApi.updateFollowUp(id, { status: 'completed' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-follow-ups'] });
      toast.success('Marked as completed');
    },
  });

  const items = data?.items || [];
  const contacts = contactsData?.items || [];

  return (
    <div className="crm-page">
      <PageHeader
        title="Follow-ups & Call Schedules"
        subtitle={`Number: ${activeSession ? activeSession.pushName || activeSession.name : 'All Numbers'} · Track scheduled calls & reminders`}
        actions={
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={15} /> Schedule Follow-up / Call
          </button>
        }
      />

      <div className="crm-topbar-controls">
        <div className="crm-switcher-group">
          {['all', 'pending', 'overdue', 'completed'].map(st => (
            <button
              key={st}
              className={`crm-tab-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="crm-card">
        <div className="crm-table-wrap">
          <table className="crm-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Customer</th>
                <th>Scheduled For</th>
                <th>Notes</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted">
                    Loading...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted">
                    No follow-ups found.
                  </td>
                </tr>
              ) : (
                items.map(f => (
                  <tr key={f.id}>
                    <td>
                      <span className="crm-badge blue">
                        {f.type === 'call' ? <PhoneCall size={12} /> : <Clock size={12} />}&nbsp;
                        {f.type === 'call' ? 'Call' : 'Follow-up'}
                      </span>
                    </td>
                    <td>
                      <strong>{f.contact?.name || f.contactId}</strong>
                      {f.contact?.whatsappNumber && (
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          +{f.contact.whatsappNumber}
                        </div>
                      )}
                    </td>
                    <td>{new Date(f.scheduledAt).toLocaleString()}</td>
                    <td>{f.notes || '—'}</td>
                    <td>
                      <span
                        className={`crm-badge ${f.status === 'completed' ? 'green' : f.status === 'overdue' ? 'red' : 'amber'}`}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td>
                      {f.status !== 'completed' && (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => completeMutation.mutate(f.id)}
                        >
                          <CheckCircle size={14} /> Complete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="crm-modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="crm-modal" onClick={e => e.stopPropagation()}>
            <div className="crm-card-header">
              <h3 className="crm-card-title">Schedule Follow-up or Call</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="crm-form-grid">
              <div>
                <label className="form-label">Customer *</label>
                <select
                  className="form-control"
                  value={form.contactId}
                  onChange={e => setForm({ ...form, contactId: e.target.value })}
                >
                  <option value="">-- Select Contact --</option>
                  {contacts.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} (+{c.whatsappNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Type</label>
                <select
                  className="form-control"
                  value={form.type}
                  onChange={e => setForm({ ...form, type: e.target.value as 'follow_up' | 'call' })}
                >
                  <option value="follow_up">Follow-up</option>
                  <option value="call">Customer Call</option>
                </select>
              </div>
              <div>
                <label className="form-label">Scheduled Date & Time *</label>
                <input
                  type="datetime-local"
                  className="form-control"
                  value={form.scheduledAt}
                  onChange={e => setForm({ ...form, scheduledAt: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="form-label">Notes</label>
              <textarea
                className="form-control"
                rows={2}
                value={form.notes}
                onChange={e => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
