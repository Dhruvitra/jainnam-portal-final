import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Languages, Camera } from 'lucide-react';
import { GithubIcon } from '../components/GithubIcon';
import { CustomSelect } from '../components/CustomSelect';
import { languageOptions, resolveSupportedLanguage, type SupportedLanguage } from '../i18n';
import { authApi, crmApi, type CrmTeamMember } from '../services/api';
import './Login.css';

function resizeLoginAvatar(file: File): Promise<string> {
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
        ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface LoginSessionResult {
  role?: string;
  engineType?: string;
  scoped?: boolean;
  apiKeyId?: string;
}

interface LoginProps {
  onLogin: (session: LoginSessionResult) => void;
}

export function Login({ onLogin }: LoginProps) {
  const { t, i18n } = useTranslation();
  const [loginMode, setLoginMode] = useState<'team' | 'apikey'>('team');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [firstTimeSetup, setFirstTimeSetup] = useState<{
    session: LoginSessionResult;
    member: CrmTeamMember;
  } | null>(null);
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupAvatarUrl, setSetupAvatarUrl] = useState<string | null>(null);
  const currentLang = resolveSupportedLanguage(i18n.resolvedLanguage || i18n.language);

  const changeLanguage = (language: SupportedLanguage) => {
    void i18n.changeLanguage(language);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (loginMode === 'team') {
      const cleanEmail = email.trim();
      const cleanPassword = password.trim();
      if (!cleanEmail || !cleanPassword) {
        setError('Please enter both Email and Password.');
        return;
      }
      setIsLoading(true);
      try {
        const response = await authApi.teamLogin(cleanEmail, cleanPassword);
        if (response.ok) {
          const data: {
            valid?: unknown;
            role?: string;
            engineType?: string;
            scoped?: unknown;
            apiKeyId?: unknown;
          } = await response.json().catch(() => ({}));
          if (data.valid !== true) {
            setError(t('login.connectionError'));
            return;
          }
          setPassword('');
          onLogin({
            role: data.role,
            engineType: typeof data.engineType === 'string' ? data.engineType : undefined,
            scoped: data.scoped === true,
            apiKeyId: typeof data.apiKeyId === 'string' && data.apiKeyId.length > 0 ? data.apiKeyId : undefined,
          });
        } else {
          const errorData: { message?: unknown } = await response.json().catch(() => ({}));
          const reason = response.status < 500 && typeof errorData.message === 'string' ? errorData.message : '';
          setError(reason || 'Invalid email or password');
        }
      } catch {
        setError(t('login.connectionError'));
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // API Key Login
    const key = apiKey.trim();
    if (!key) {
      setError(t('login.apiKeyRequired'));
      return;
    }
    setIsLoading(true);

    try {
      const response = await authApi.createSession(key);

      if (response.ok) {
        const data: {
          valid?: unknown;
          role?: string;
          engineType?: string;
          scoped?: unknown;
          apiKeyId?: unknown;
        } = await response.json().catch(() => ({}));
        if (data.valid !== true) {
          setError(t('login.connectionError'));
          return;
        }
        setApiKey('');
        const sessionResult: LoginSessionResult = {
          role: data.role,
          engineType: typeof data.engineType === 'string' ? data.engineType : undefined,
          scoped: data.scoped === true,
          apiKeyId: typeof data.apiKeyId === 'string' && data.apiKeyId.length > 0 ? data.apiKeyId : undefined,
        };
        try {
          const profile = await crmApi.getMyProfile();
          if (profile && !profile.isMasterKey && !profile.hasPassword) {
            setSetupAvatarUrl(profile.avatarUrl || null);
            setFirstTimeSetup({ session: sessionResult, member: profile });
            return;
          }
        } catch {
          // Proceed normally if profile check fails
        }
        onLogin(sessionResult);
      } else {
        const errorData: { message?: unknown } = await response.json().catch(() => ({}));
        const reason = response.status < 500 && typeof errorData.message === 'string' ? errorData.message : '';
        setError(reason || t(response.status === 401 ? 'login.invalidKey' : 'login.connectionError'));
      }
    } catch {
      setError(t('login.connectionError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo">
          <img src="/jainam-logo.png" alt="Jainam Tours" className="logo-icon" style={{ objectFit: 'contain' }} />
          <span className="version-info">
            {t('login.version', {
              version: __APP_VERSION__,
              // ISO date (YYYYMMDD) so the format is stable across locales/regions instead of the
              // locale-dependent toLocaleDateString() which renders differently per browser region.
              date: new Date(__BUILD_TIME__).toISOString().slice(0, 10).replace(/-/g, ''),
            })}
          </span>
        </div>

        <div className="login-language">
          <Languages size={18} />
          <CustomSelect
            value={currentLang}
            onChange={value => changeLanguage(value as SupportedLanguage)}
            options={languageOptions.map(opt => ({ value: opt.value, label: opt.label }))}
            ariaLabel={t('common.language')}
          />
        </div>

        {firstTimeSetup ? (
          <form
            className="login-form"
            onSubmit={async e => {
              e.preventDefault();
              setError('');
              if (setupPassword.trim().length < 4) {
                setError('Please choose a password (at least 4 characters).');
                return;
              }
              if (setupPassword.trim() !== setupConfirmPassword.trim()) {
                setError('Passwords do not match.');
                return;
              }
              setIsLoading(true);
              try {
                await crmApi.updateMyProfile({
                  newPassword: setupPassword.trim(),
                  avatarUrl: setupAvatarUrl,
                });
                onLogin(firstTimeSetup.session);
              } catch (err: any) {
                setError(err?.message || 'Failed to save setup');
              } finally {
                setIsLoading(false);
              }
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>
                Welcome, {firstTimeSetup.member.name}!
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                First-time setup: Set your password &amp; avatar for future logins.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              {setupAvatarUrl ? (
                <img
                  src={setupAvatarUrl}
                  alt="Avatar"
                  style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', border: '2px solid #b8892a' }}
                />
              ) : (
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #b8892a, #d4a843)',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '1.4rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {(firstTimeSetup.member.name || 'U')
                    .split(/\s+/)
                    .slice(0, 2)
                    .map(p => p[0]?.toUpperCase() || '')
                    .join('')}
                </div>
              )}
              <label
                style={{
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border, #d0d5dd)',
                }}
              >
                <Camera size={14} /> Upload Avatar (Optional)
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async ev => {
                    const file = ev.target.files?.[0];
                    if (!file) return;
                    try {
                      setSetupAvatarUrl(await resizeLoginAvatar(file));
                    } catch {
                      setError('Could not read selected image');
                    }
                  }}
                />
              </label>
            </div>

            <div className="input-group">
              <label htmlFor="setupPass">Set Password *</label>
              <div className="input-wrapper">
                <input
                  id="setupPass"
                  type="password"
                  value={setupPassword}
                  onChange={e => setSetupPassword(e.target.value)}
                  placeholder="Create your login password"
                />
              </div>
            </div>
            <div className="input-group">
              <label htmlFor="setupConfirmPass">Confirm Password *</label>
              <div className="input-wrapper">
                <input
                  id="setupConfirmPass"
                  type="password"
                  value={setupConfirmPassword}
                  onChange={e => setSetupConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                />
              </div>
              {error && (
                <span className="error-message" role="alert">
                  {error}
                </span>
              )}
            </div>

            <button type="submit" className="connect-btn" disabled={isLoading}>
              {isLoading ? 'Saving...' : 'Save & Continue to Dashboard'}
            </button>
          </form>
        ) : (
        <>
        <div
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 16,
            background: 'rgba(0,0,0,0.05)',
            padding: 4,
            borderRadius: 10,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setLoginMode('team');
              setError('');
            }}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.85rem',
              background: loginMode === 'team' ? 'var(--primary, #2563eb)' : 'transparent',
              color: loginMode === 'team' ? '#fff' : 'inherit',
            }}
          >
            Team Login
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('apikey');
              setError('');
            }}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.85rem',
              background: loginMode === 'apikey' ? 'var(--primary, #2563eb)' : 'transparent',
              color: loginMode === 'apikey' ? '#fff' : 'inherit',
            }}
          >
            API Key
          </button>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {loginMode === 'team' ? (
            <>
              <div className="input-group">
                <label htmlFor="teamEmail">Email</label>
                <div className="input-wrapper">
                  <input
                    id="teamEmail"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="team@example.com"
                    className={error ? 'error' : ''}
                    autoComplete="email"
                  />
                </div>
              </div>
              <div className="input-group">
                <label htmlFor="teamPassword">Password</label>
                <div className="input-wrapper">
                  <input
                    id="teamPassword"
                    type={showKey ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className={error ? 'error' : ''}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="toggle-visibility"
                    onClick={() => setShowKey(!showKey)}
                    aria-label={showKey ? 'Hide password' : 'Show password'}
                  >
                    {showKey ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                {error && (
                  <span id="apiKey-error" className="error-message" role="alert">
                    {error}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="input-group">
              <label htmlFor="apiKey">{t('login.apiKey')}</label>
              <div className="input-wrapper">
                <input
                  id="apiKey"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={e => setApiKey(e.target.value)}
                  placeholder={t('login.apiKeyPlaceholder')}
                  className={error ? 'error' : ''}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'apiKey-error' : undefined}
                />
                <button
                  type="button"
                  className="toggle-visibility"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? t('common.hideApiKey') : t('common.showApiKey')}
                >
                  {showKey ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {error && (
                <span id="apiKey-error" className="error-message" role="alert">
                  {error}
                </span>
              )}
            </div>
          )}

          <button type="submit" className="connect-btn" disabled={isLoading}>
            {isLoading ? t('login.connecting') : t('login.connect')}
          </button>
        </form>
        </>
        )}

        <p className="login-help">
          {t('login.help')}{' '}
          <a href="https://docs.open-wa.org" target="_blank" rel="noopener noreferrer">
            {t('login.viewDocs')}
          </a>
        </p>
      </div>

      <footer className="login-footer">
        <span>{t('login.footer')}</span>
        <a
          href="https://github.com/rmyndharis/OpenWA"
          target="_blank"
          rel="noopener noreferrer"
          className="github-link"
          aria-label="GitHub"
        >
          <GithubIcon size={18} />
        </a>
      </footer>
    </div>
  );
}
