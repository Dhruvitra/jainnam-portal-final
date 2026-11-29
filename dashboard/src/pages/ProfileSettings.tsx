import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  User,
  Camera,
  Shield,
  LogOut,
  Languages,
  Sun,
  Moon,
  Monitor,
  Save,
  Plus,
  Edit3,
  Trash2,
  CheckSquare,
  Square,
  KeyRound,
} from 'lucide-react';
import { crmApi, type CrmTeamMember } from '../services/api';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { languageOptions, resolveSupportedLanguage, type SupportedLanguage } from '../i18n';
import './crm/CrmShared.css';

const fieldLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.82rem',
  fontWeight: 600,
  marginBottom: 6,
  color: 'var(--text-secondary, #475467)',
};

const fieldInputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid var(--border, #d0d5dd)',
  background: 'var(--bg-light, #ffffff)',
  color: 'var(--text-primary, #101828)',
  fontSize: '0.9rem',
};

export const PAGE_ACCESS_OPTIONS: Array<{ key: string; label: string; group: string }> = [
  { key: 'crmDashboard', label: 'CRM Dashboard', group: 'MAIN MENU' },
  { key: 'crmInbox', label: 'WhatsApp Inbox', group: 'MAIN MENU' },
  { key: 'crmContacts', label: 'Contacts', group: 'MAIN MENU' },
  { key: 'crmPackages', label: 'Packages', group: 'MAIN MENU' },
  { key: 'crmAnalytics', label: 'Analytics', group: 'MAIN MENU' },
  { key: 'crmFollowUps', label: 'Follow-ups', group: 'OPERATIONS' },
  { key: 'crmBookings', label: 'Bookings', group: 'OPERATIONS' },
  { key: 'crmQuotations', label: 'Quotations', group: 'OPERATIONS' },
  { key: 'crmTeam', label: 'Team Members', group: 'MANAGEMENT' },
  { key: 'dashboard', label: 'Gateway Overview', group: 'MANAGEMENT' },
  { key: 'aiOverview', label: 'AI & Automation', group: 'SYSTEM' },
  { key: 'aiConversations', label: 'AI Conversations', group: 'SYSTEM' },
  { key: 'aiContacts', label: 'AI Contacts', group: 'SYSTEM' },
  { key: 'aiPersonality', label: 'AI Personality', group: 'SYSTEM' },
  { key: 'knowledgeBase', label: 'Knowledge Base', group: 'SYSTEM' },
  { key: 'aiSettings', label: 'AI Settings', group: 'SYSTEM' },
  { key: 'aiLogs', label: 'AI Reply Logs', group: 'SYSTEM' },
  { key: 'crmWhatsAppAccounts', label: 'WhatsApp Numbers', group: 'SYSTEM' },
  { key: 'crmSettings', label: 'Integrations & Settings', group: 'SYSTEM' },
  { key: 'sessions', label: 'Sessions', group: 'SYSTEM' },
  { key: 'chats', label: 'Chats', group: 'SYSTEM' },
  { key: 'numberChecker', label: 'Number Checker', group: 'SYSTEM' },
  { key: 'webhooks', label: 'Webhooks', group: 'SYSTEM' },
  { key: 'templates', label: 'Templates', group: 'SYSTEM' },
  { key: 'apiKeys', label: 'API Keys', group: 'SYSTEM' },
  { key: 'messageTester', label: 'Message Tester', group: 'SYSTEM' },
  { key: 'infrastructure', label: 'Infrastructure', group: 'SYSTEM' },
  { key: 'plugins', label: 'Plugins', group: 'SYSTEM' },
  { key: 'logs', label: 'Logs', group: 'SYSTEM' },
];

function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function AvatarBadge({ name, avatarUrl, size = 56 }: { name: string; avatarUrl?: string | null; size?: number }) {
  const initials = (name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() || '')
    .join('');

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '2px solid var(--border, #e2e8f0)',
          flexShrink: 0,
        }}
      />
    );
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, #b8892a, #d4a843)',
        color: '#fff',
        fontWeight: 700,
        fontSize: Math.round(size * 0.36),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {initials || 'U'}
    </div>
  );
}

interface ProfileSettingsProps {
  onLogout: () => void;
  userRole: string | null;
}

export function ProfileSettings({ onLogout, userRole }: ProfileSettingsProps) {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const currentLang = resolveSupportedLanguage(i18n.resolvedLanguage || i18n.language);

  const { data: myProfile } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => crmApi.getMyProfile(),
  });

  const isAdmin =
    userRole === 'admin' || myProfile?.role === 'super_admin' || myProfile?.role === 'admin';

  const { data: team = [] } = useQuery({
    queryKey: ['crm-team'],
    queryFn: () => crmApi.listTeam(),
    enabled: isAdmin,
  });

  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    phone: '',
    avatarUrl: '' as string | null,
    currentPassword: '',
    newPassword: '',
  });

  useEffect(() => {
    if (myProfile) {
      setProfileForm(f => ({
        ...f,
        name: myProfile.name || '',
        email: myProfile.email && !myProfile.email.endsWith('@onetravels.local') ? myProfile.email : '',
        phone: myProfile.phone || '',
        avatarUrl: myProfile.avatarUrl || null,
      }));
    }
  }, [myProfile]);

  const saveProfileMutation = useMutation({
    mutationFn: () =>
      crmApi.updateMyProfile({
        name: profileForm.name.trim(),
        email: profileForm.email.trim() ? profileForm.email.trim().toLowerCase() : undefined,
        phone: profileForm.phone.trim(),
        avatarUrl: profileForm.avatarUrl,
        ...(profileForm.newPassword.trim()
          ? {
              currentPassword: profileForm.currentPassword,
              newPassword: profileForm.newPassword.trim(),
            }
          : {}),
      }),
    onSuccess: () => {
      toast.success('Profile updated!');
      setProfileForm(f => ({ ...f, currentPassword: '', newPassword: '' }));
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      window.dispatchEvent(new Event('openwa-profile-updated'));
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update profile'),
  });

  // Add / Edit Team Member state
  const [showAddMember, setShowAddMember] = useState(false);
  const [editingMember, setEditingMember] = useState<CrmTeamMember | null>(null);
  const [createdInviteKey, setCreatedInviteKey] = useState<{ name: string; email: string; key: string } | null>(null);
  const [memberForm, setMemberForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'sales_agent' as CrmTeamMember['role'],
    department: '',
    isActive: true,
    allowedPages: ['crmDashboard', 'crmInbox', 'crmContacts', 'crmPackages', 'crmBookings'] as string[],
  });

  const openCreateModal = () => {
    setEditingMember(null);
    setMemberForm({
      name: '',
      email: '',
      phone: '',
      password: '',
      role: 'sales_agent',
      department: '',
      isActive: true,
      allowedPages: ['crmDashboard', 'crmInbox', 'crmContacts', 'crmPackages', 'crmBookings'],
    });
    setShowAddMember(true);
  };

  const openEditModal = (m: CrmTeamMember) => {
    setEditingMember(m);
    const pages = m.allowedPages?.includes('*')
      ? PAGE_ACCESS_OPTIONS.map(p => p.key)
      : m.allowedPages || [];
    setMemberForm({
      name: m.name,
      email: m.email,
      phone: m.phone || '',
      password: '',
      role: m.role,
      department: m.department || '',
      isActive: m.isActive,
      allowedPages: pages,
    });
    setShowAddMember(true);
  };

  const togglePageAccess = (key: string) => {
    setMemberForm(f => ({
      ...f,
      allowedPages: f.allowedPages.includes(key)
        ? f.allowedPages.filter(k => k !== key)
        : [...f.allowedPages, key],
    }));
  };

  const saveMemberMutation = useMutation({
    mutationFn: () => {
      const effectivePages =
        memberForm.allowedPages.length === PAGE_ACCESS_OPTIONS.length
          ? ['*']
          : memberForm.allowedPages;
      if (editingMember) {
        return crmApi.updateTeamMember(editingMember.id, {
          name: memberForm.name.trim(),
          phone: memberForm.phone.trim() || undefined,
          role: memberForm.role,
          department: memberForm.department.trim() || undefined,
          isActive: memberForm.isActive,
          allowedPages: effectivePages,
          ...(memberForm.password.trim() ? { password: memberForm.password.trim() } : {}),
        });
      }
      return crmApi.createTeamMember({
        name: memberForm.name.trim(),
        email: memberForm.email.trim(),
        phone: memberForm.phone.trim() || undefined,
        password: memberForm.password.trim(),
        role: memberForm.role,
        department: memberForm.department.trim() || undefined,
        isActive: memberForm.isActive,
        allowedPages: effectivePages,
      });
    },
    onSuccess: (res: any) => {
      toast.success(editingMember ? 'Team member & access updated!' : 'Team member created!');
      if (!editingMember && res?.loginKey) {
        setCreatedInviteKey({ name: memberForm.name.trim(), email: memberForm.email.trim(), key: res.loginKey });
      }
      setShowAddMember(false);
      queryClient.invalidateQueries({ queryKey: ['crm-team'] });
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      window.dispatchEvent(new Event('openwa-profile-updated'));
    },
    onError: (err: any) => toast.error(err.message || 'Failed to save team member'),
  });

  const deleteMemberMutation = useMutation({
    mutationFn: (id: string) => crmApi.deleteTeamMember(id),
    onSuccess: () => {
      toast.success('Team member removed');
      queryClient.invalidateQueries({ queryKey: ['crm-team'] });
    },
    onError: (err: any) => toast.error(err.message || 'Failed to delete'),
  });

  return (
    <div style={{ padding: '24px', maxWidth: 1120, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <AvatarBadge name={profileForm.name || myProfile?.name || 'Admin'} avatarUrl={profileForm.avatarUrl} size={58} />
          <div>
            <h1 style={{ margin: 0, fontSize: '1.45rem' }}>Settings &amp; Profile</h1>
            <p style={{ margin: '2px 0 0', fontSize: '0.86rem', color: '#64748b' }}>
              {myProfile?.email || 'Manage your profile, appearance, and team access'} ·{' '}
              <strong style={{ textTransform: 'uppercase' }}>{myProfile?.role || userRole || 'user'}</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn"
          onClick={onLogout}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: '#ef4444',
            color: '#fff',
            border: 'none',
            padding: '9px 16px',
            borderRadius: 9,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <LogOut size={16} /> Logout
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        {/* Profile Card */}
        <div className="crm-card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={18} /> My Profile &amp; Avatar
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <AvatarBadge name={profileForm.name || 'U'} avatarUrl={profileForm.avatarUrl} size={68} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label
                className="crm-btn crm-btn-secondary"
                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}
              >
                <Camera size={14} /> Upload Avatar
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await resizeAvatarToDataUrl(file);
                      setProfileForm(f => ({ ...f, avatarUrl: dataUrl }));
                    } catch (err: any) {
                      toast.error(err.message || 'Could not process image');
                    }
                  }}
                />
              </label>
              {profileForm.avatarUrl && (
                <button
                  type="button"
                  className="crm-btn crm-btn-secondary"
                  style={{ fontSize: '0.78rem', padding: '4px 10px' }}
                  onClick={() => setProfileForm(f => ({ ...f, avatarUrl: null }))}
                >
                  Remove Photo
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label style={fieldLabelStyle}>Full Name</label>
              <input
                style={fieldInputStyle}
                value={profileForm.name}
                onChange={e => setProfileForm(f => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label style={fieldLabelStyle}>Email Address (Login ID)</label>
              <input
                type="email"
                style={fieldInputStyle}
                value={profileForm.email}
                onChange={e => setProfileForm(f => ({ ...f, email: e.target.value }))}
                placeholder="name@company.com"
              />
            </div>
            <div>
              <label style={fieldLabelStyle}>Phone Number</label>
              <input
                style={fieldInputStyle}
                value={profileForm.phone}
                onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="+91 98765 43210"
              />
            </div>
            {myProfile?.hasPassword && (
              <>
                <div>
                  <label style={fieldLabelStyle}>Current Password (only if changing)</label>
                  <input
                    type="password"
                    style={fieldInputStyle}
                    value={profileForm.currentPassword}
                    onChange={e => setProfileForm(f => ({ ...f, currentPassword: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={fieldLabelStyle}>New Password</label>
                  <input
                    type="password"
                    style={fieldInputStyle}
                    value={profileForm.newPassword}
                    onChange={e => setProfileForm(f => ({ ...f, newPassword: e.target.value }))}
                    placeholder="Leave blank to keep current password"
                  />
                </div>
              </>
            )}
            <button
              type="button"
              className="crm-btn crm-btn-primary"
              style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              disabled={saveProfileMutation.isPending}
              onClick={() => saveProfileMutation.mutate()}
            >
              <Save size={15} /> {saveProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </div>

        {/* Appearance & Language Card */}
        <div className="crm-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sun size={18} /> Preferences &amp; Session
          </h3>

          <div>
            <label style={{ ...fieldLabelStyle, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Languages size={14} /> {t('common.language')}
            </label>
            <select
              style={fieldInputStyle}
              value={currentLang}
              onChange={e => void i18n.changeLanguage(e.target.value as SupportedLanguage)}
            >
              {languageOptions.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={fieldLabelStyle}>Theme Appearance</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(
                [
                  { id: 'light', label: t('theme.light', { defaultValue: 'Light' }), icon: Sun },
                  { id: 'dark', label: t('theme.dark', { defaultValue: 'Dark' }), icon: Moon },
                  { id: 'system', label: t('theme.system', { defaultValue: 'System' }), icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const isSelected = theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTheme(id)}
                    aria-pressed={isSelected}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      padding: '10px 12px',
                      borderRadius: 9,
                      cursor: 'pointer',
                      fontWeight: isSelected ? 700 : 500,
                      fontSize: '0.88rem',
                      background: isSelected
                        ? 'linear-gradient(135deg, #C89B3C 0%, #A67B20 100%)'
                        : 'var(--bg-light, #f8fafc)',
                      color: isSelected ? '#ffffff' : 'var(--text-primary, #101828)',
                      border: isSelected ? '1px solid #C89B3C' : '1px solid var(--border, #d0d5dd)',
                      boxShadow: isSelected ? '0 4px 12px rgba(200, 155, 60, 0.28)' : 'none',
                    }}
                  >
                    <Icon size={15} /> {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border, #e2e8f0)' }}>
            <button
              type="button"
              onClick={onLogout}
              className="crm-btn crm-btn-secondary"
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                color: '#dc2626',
                borderColor: '#fecaca',
              }}
            >
              <LogOut size={16} /> {t('common.logout')}
            </button>
          </div>
        </div>
      </div>

      {/* Team Members & Page Access Control (Admin Only) */}
      {isAdmin && (
        <div className="crm-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Shield size={18} /> Team Members &amp; Page Access Control
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                Create team member logins (Email &amp; Password) and choose exactly which pages each member can access.
              </p>
            </div>
            <button
              type="button"
              className="crm-btn crm-btn-primary"
              onClick={openCreateModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={15} /> Add Team Member
            </button>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {createdInviteKey && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid #b8892a',
                  background: 'rgba(184, 137, 42, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                  First-Time Login API Key for {createdInviteKey.name} ({createdInviteKey.email})
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Share this API Key with the team member. On first login with this key, they will set their password &amp; avatar.
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <code style={{ padding: '6px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.06)', fontSize: '0.82rem', wordBreak: 'break-all' }}>
                    {createdInviteKey.key}
                  </code>
                  <button
                    type="button"
                    className="crm-btn crm-btn-primary"
                    style={{ fontSize: '0.78rem', padding: '6px 12px' }}
                    onClick={() => {
                      navigator.clipboard?.writeText(createdInviteKey.key);
                      toast.success('API Key copied!');
                    }}
                  >
                    Copy Key
                  </button>
                  <button
                    type="button"
                    className="crm-btn crm-btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                    onClick={() => setCreatedInviteKey(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
            {team.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.88rem' }}>
                No team members yet. Click &ldquo;Add Team Member&rdquo; to share dashboard access.
              </p>
            ) : (
              team.map(m => {
                const pages = m.allowedPages || [];
                const isFull = pages.includes('*') || m.role === 'super_admin' || m.role === 'admin';
                return (
                  <div
                    key={m.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--border, #e2e8f0)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <AvatarBadge name={m.name} avatarUrl={m.avatarUrl} size={42} />
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {m.name}{' '}
                          <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748b' }}>
                            ({m.role})
                          </span>
                          {!m.isActive && (
                            <span style={{ marginLeft: 8, fontSize: '0.72rem', color: '#dc2626' }}>Inactive</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          {m.email} ·{' '}
                          {isFull
                            ? 'Full Access (All Pages)'
                            : `${pages.length} page(s): ${pages.slice(0, 4).join(', ')}${pages.length > 4 ? '...' : ''}`}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="crm-btn crm-btn-secondary"
                        onClick={async () => {
                          try {
                            const res = await crmApi.generateTeamLoginKey(m.id);
                            setCreatedInviteKey({ name: m.name, email: m.email, key: res.loginKey });
                            toast.success(`New API Key generated for ${m.name}`);
                          } catch (err: any) {
                            toast.error(err.message || 'Failed to generate API Key');
                          }
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem' }}
                        title="Generate First-Time Login API Key"
                      >
                        <KeyRound size={14} /> API Key
                      </button>
                      <button
                        type="button"
                        className="crm-btn crm-btn-secondary"
                        onClick={() => openEditModal(m)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem' }}
                      >
                        <Edit3 size={14} /> Edit Access
                      </button>
                      {m.role !== 'super_admin' && (
                        <button
                          type="button"
                          className="crm-btn crm-btn-secondary"
                          onClick={() => {
                            if (confirm(`Remove ${m.name}?`)) deleteMemberMutation.mutate(m.id);
                          }}
                          style={{ color: '#dc2626' }}
                          title="Delete team member"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Team Member Modal (Portal to document.body for true center + blur) */}
      {showAddMember &&
        createPortal(
          <div className="crm-modal-backdrop" onClick={() => setShowAddMember(false)}>
            <div className="crm-modal" style={{ maxWidth: 660 }} onClick={e => e.stopPropagation()}>
            <div className="crm-modal-header">
              <h3 style={{ margin: 0 }}>{editingMember ? `Edit ${editingMember.name}` : 'Add Team Member'}</h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
              <div>
                <label style={fieldLabelStyle}>Full Name *</label>
                <input
                  style={fieldInputStyle}
                  value={memberForm.name}
                  onChange={e => setMemberForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Rahul Patel"
                />
              </div>
              <div>
                <label style={fieldLabelStyle}>Email (Login ID) *</label>
                <input
                  type="email"
                  style={fieldInputStyle}
                  disabled={Boolean(editingMember)}
                  value={memberForm.email}
                  onChange={e => setMemberForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="rahul@company.com"
                />
              </div>
              <div>
                <label style={{ ...fieldLabelStyle, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <KeyRound size={13} /> {editingMember ? 'Reset Password (optional)' : 'Password (optional — set on 1st login)'}
                </label>
                <input
                  type="password"
                  style={fieldInputStyle}
                  value={memberForm.password}
                  onChange={e => setMemberForm(f => ({ ...f, password: e.target.value }))}
                  placeholder={editingMember ? 'Leave blank to keep existing' : 'Optional if using 1st-time API key'}
                />
              </div>
              <div>
                <label style={fieldLabelStyle}>Role</label>
                <select
                  style={fieldInputStyle}
                  value={memberForm.role}
                  onChange={e => setMemberForm(f => ({ ...f, role: e.target.value as CrmTeamMember['role'] }))}
                >
                  <option value="sales_agent">Sales Agent</option>
                  <option value="sales_manager">Sales Manager</option>
                  <option value="operations">Operations</option>
                  <option value="admin">Admin (All Pages)</option>
                  <option value="super_admin">Super Admin (All Pages)</option>
                </select>
              </div>
              <div>
                <label style={fieldLabelStyle}>Phone</label>
                <input
                  style={fieldInputStyle}
                  value={memberForm.phone}
                  onChange={e => setMemberForm(f => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 24 }}>
                <input
                  id="memberActive"
                  type="checkbox"
                  checked={memberForm.isActive}
                  onChange={e => setMemberForm(f => ({ ...f, isActive: e.target.checked }))}
                />
                <label htmlFor="memberActive" style={{ fontSize: '0.88rem', fontWeight: 500 }}>
                  Account Active
                </label>
              </div>
            </div>

            <div style={{ marginTop: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="crm-label" style={{ margin: 0 }}>
                  Allowed Pages ({memberForm.allowedPages.length} selected)
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="crm-btn crm-btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                    onClick={() => setMemberForm(f => ({ ...f, allowedPages: PAGE_ACCESS_OPTIONS.map(p => p.key) }))}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    className="crm-btn crm-btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                    onClick={() => setMemberForm(f => ({ ...f, allowedPages: [] }))}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                  gap: 8,
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border, #e2e8f0)',
                  maxHeight: 240,
                  overflowY: 'auto',
                }}
              >
                {PAGE_ACCESS_OPTIONS.map(page => {
                  const checked = memberForm.allowedPages.includes(page.key);
                  return (
                    <button
                      key={page.key}
                      type="button"
                      onClick={() => togglePageAccess(page.key)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: checked ? '1px solid #b8892a' : '1px solid var(--border, #e2e8f0)',
                        background: checked ? 'rgba(184, 137, 42, 0.1)' : 'transparent',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: '0.82rem',
                        color: 'inherit',
                      }}
                    >
                      {checked ? <CheckSquare size={15} color="#b8892a" /> : <Square size={15} color="#94a3b8" />}
                      <span>{page.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="crm-btn crm-btn-secondary" onClick={() => setShowAddMember(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="crm-btn crm-btn-primary"
                disabled={
                  !memberForm.name.trim() ||
                  (!editingMember && !memberForm.email.trim()) ||
                  saveMemberMutation.isPending
                }
                onClick={() => saveMemberMutation.mutate()}
              >
                {saveMemberMutation.isPending ? 'Saving...' : editingMember ? 'Save Changes' : 'Create Member'}
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
