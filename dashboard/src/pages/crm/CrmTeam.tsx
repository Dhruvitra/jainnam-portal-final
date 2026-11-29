import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X, Key, Copy, CheckCircle } from 'lucide-react';
import { crmApi, type CrmTeamMember } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../hooks/useToast';
import './CrmShared.css';

const ROLES: Array<{ value: CrmTeamMember['role']; label: string }> = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'sales_agent', label: 'Sales Agent' },
  { value: 'operations', label: 'Operations Team' },
];

export function CrmTeam() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [showModal, setShowModal] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<{ name: string; email: string; role: string; loginKey: string } | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'sales_agent' as CrmTeamMember['role'],
    department: 'Sales',
  });

  const { data: team = [], isLoading } = useQuery({
    queryKey: ['crm-team'],
    queryFn: () => crmApi.listTeam(),
  });

  const createMutation = useMutation({
    mutationFn: () => crmApi.createTeamMember(form),
    onSuccess: created => {
      queryClient.invalidateQueries({ queryKey: ['crm-team'] });
      setShowModal(false);
      if (created.loginKey) {
        setInviteInfo({
          name: created.name,
          email: created.email,
          role: created.role,
          loginKey: created.loginKey,
        });
      }
      toast.success('Team member added & dashboard login key generated');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to add member'),
  });

  const keyMutation = useMutation({
    mutationFn: (m: CrmTeamMember) => crmApi.generateTeamLoginKey(m.id),
    onSuccess: res => {
      setInviteInfo({
        name: res.member.name,
        email: res.member.email,
        role: res.member.role,
        loginKey: res.loginKey,
      });
      toast.success('New dashboard login key generated');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to generate key'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => crmApi.deleteTeamMember(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-team'] });
      toast.success('Team member removed');
    },
  });

  return (
    <div className="crm-page">
      <PageHeader
        title="Team Management"
        subtitle="Manage employees, roles, permissions, and sales performance"
        actions={
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={15} /> Add Employee
          </button>
        }
      />

      <div className="crm-card">
        <div className="crm-table-wrap">
          <table className="crm-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Assigned Leads</th>
                <th>Bookings</th>
                <th>Confirmed Revenue</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted">
                    Loading team...
                  </td>
                </tr>
              ) : team.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted">
                    No employees added yet.
                  </td>
                </tr>
              ) : (
                team.map(m => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.name}</strong>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {m.email}
                      </div>
                    </td>
                    <td>
                      <span className="crm-badge purple">{m.role.replace('_', ' ')}</span>
                    </td>
                    <td>{m.stats?.assignedLeads ?? 0}</td>
                    <td>{m.stats?.bookingsCount ?? 0}</td>
                    <td>₹{(m.stats?.confirmedRevenue ?? 0).toLocaleString()}</td>
                    <td>
                      <span className={`crm-badge ${m.isActive ? 'green' : 'red'}`}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          title="Generate Dashboard Login Key"
                          onClick={() => keyMutation.mutate(m)}
                        >
                          <Key size={14} /> Login Key
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => deleteMutation.mutate(m.id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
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
          <div className="crm-modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <div className="crm-card-header">
              <h3 className="crm-card-title">Add Team Member</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="crm-form-grid">
              <div>
                <label className="form-label">Full Name *</label>
                <input
                  className="form-control"
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Email *</label>
                <input
                  type="email"
                  className="form-control"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Phone</label>
                <input
                  className="form-control"
                  value={form.phone}
                  onChange={e => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Role *</label>
                <select
                  className="form-control"
                  value={form.role}
                  onChange={e => setForm({ ...form, role: e.target.value as CrmTeamMember['role'] })}
                >
                  {ROLES.map(r => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                Add Employee
              </button>
            </div>
          </div>
        </div>
      )}

      {inviteInfo && (
        <div className="crm-modal-backdrop" onClick={() => setInviteInfo(null)}>
          <div className="crm-modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="crm-card-header">
              <h3 className="crm-card-title">
                <CheckCircle size={18} className="text-success" /> Dashboard Invite Ready — {inviteInfo.name}
              </h3>
              <button className="btn-icon" onClick={() => setInviteInfo(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>
              Share these login details with <strong>{inviteInfo.name}</strong> ({inviteInfo.email}):
              <ol style={{ paddingLeft: '1.2rem', margin: '0.6rem 0' }}>
                <li>
                  Open the dashboard at: <code>{window.location.origin}</code>
                </li>
                <li>Paste the personal Login Key below into the <strong>API Key</strong> field and click <strong>Connect</strong>.</li>
                <li>On first login, complete profile setup by uploading your <strong>Avatar, Email &amp; Password</strong> (compulsory).</li>
              </ol>
            </div>
            <div
              style={{
                background: 'var(--bg-light, #FAF8F4)',
                border: '1px solid var(--border, #EAE4D7)',
                borderRadius: 10,
                padding: '0.75rem 0.9rem',
                fontFamily: 'monospace',
                fontSize: '0.82rem',
                wordBreak: 'break-all',
              }}
            >
              {inviteInfo.loginKey}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  navigator.clipboard.writeText(inviteInfo.loginKey);
                  toast.success('Login Key copied!');
                }}
              >
                <Copy size={14} /> Copy Key
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const msg = `Welcome to Jainam Tours & Travels (One Travela CRM)!\n\nLogin URL: ${window.location.origin}\nRole: ${inviteInfo.role}\nYour Dashboard Login Key: ${inviteInfo.loginKey}`;
                  navigator.clipboard.writeText(msg);
                  toast.success('Full invite message copied!');
                }}
              >
                <Copy size={14} /> Copy Full Invite
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
