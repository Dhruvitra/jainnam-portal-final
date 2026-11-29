import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, CheckCircle, PlugZap, Bot, RefreshCw, Globe } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { crmApi } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../hooks/useToast';
import './CrmShared.css';

export function CrmSettings() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState<any>({});
  const [newToken, setNewToken] = useState('');
  const [fxForm, setFxForm] = useState<any>({});
  const [fxApiKey, setFxApiKey] = useState('');

  const { data: cfg } = useQuery({
    queryKey: ['whatsapp-cloud-config'],
    queryFn: () => crmApi.getWhatsAppCloudConfig(),
  });

  const { data: fxCfg } = useQuery({
    queryKey: ['currency-settings'],
    queryFn: () => crmApi.getCurrencySettings(),
  });

  const { data: fxRates = [] } = useQuery({
    queryKey: ['currency-rates'],
    queryFn: () => crmApi.getCurrencyRates(),
  });

  const { data: fxLogs = [] } = useQuery({
    queryKey: ['currency-logs'],
    queryFn: () => crmApi.getCurrencyLogs(20),
  });

  useEffect(() => {
    if (cfg) setForm(cfg);
  }, [cfg]);

  useEffect(() => {
    if (fxCfg) setFxForm(fxCfg);
  }, [fxCfg]);

  const saveFxMutation = useMutation({
    mutationFn: () =>
      crmApi.updateCurrencySettings({
        provider: fxForm.provider || 'open_er_api',
        supportedCurrencies: Array.isArray(fxForm.supportedCurrencies)
          ? fxForm.supportedCurrencies
          : String(fxForm.supportedCurrencies || 'INR,USD,AED,GBP,EUR,SGD')
              .split(',')
              .map((s: string) => s.trim().toUpperCase())
              .filter(Boolean),
        cacheTtlMinutes: Number(fxForm.cacheTtlMinutes) || 360,
        autoRefreshEnabled: fxForm.autoRefreshEnabled !== false,
        fallbackToLastKnownRate: fxForm.fallbackToLastKnownRate !== false,
        showBaseInrAlongsideForeign: fxForm.showBaseInrAlongsideForeign !== false,
        ...(fxApiKey.trim() ? { apiKey: fxApiKey.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currency-settings'] });
      setFxApiKey('');
      toast.success('Multi-currency & exchange-rate settings saved');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to save currency settings'),
  });

  const refreshFxMutation = useMutation({
    mutationFn: () => crmApi.refreshCurrencyRates(),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['currency-rates'] });
      if (res?.ok) toast.success(`Updated ${res.count} exchange rates (${res.provider})`);
      else toast.error(res?.error || 'Exchange rate refresh failed');
    },
    onError: (e: any) => toast.error(e.message || 'Refresh failed'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      crmApi.updateWhatsAppCloudConfig({
        phoneNumberId: form.phoneNumberId || undefined,
        wabaId: form.wabaId || undefined,
        webhookVerifyToken: form.webhookVerifyToken || undefined,
        isEnabled: Boolean(form.isEnabled),
        autoReply: Boolean(form.autoReply),
        autoLeadCreation: Boolean(form.autoLeadCreation),
        autoLeadClassification: Boolean(form.autoLeadClassification),
        packageMatching: Boolean(form.packageMatching),
        followUpReminders: Boolean(form.followUpReminders),
        ...(newToken.trim() ? { accessToken: newToken.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-cloud-config'] });
      setNewToken('');
      toast.success('Integration & automation settings saved');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to save'),
  });

  const testMutation = useMutation({
    mutationFn: () => crmApi.testWhatsAppCloudConnection(),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-cloud-config'] });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    },
  });

  return (
    <div className="crm-page">
      <PageHeader
        title="Settings & Integrations"
        subtitle="Configure WhatsApp Business Cloud API, Automation rules, and Gemini AI Travel Assistant"
        actions={
          <button className="btn btn-secondary" onClick={() => navigate('/ai-settings')}>
            <Bot size={15} /> Gemini AI Settings
          </button>
        }
      />

      <div className="crm-card">
        <div className="crm-card-header">
          <h3 className="crm-card-title">WhatsApp Business Cloud API</h3>
          <span className={`crm-badge ${cfg?.connectionStatus === 'connected' ? 'green' : 'amber'}`}>
            {cfg?.connectionStatus || 'not_configured'}
          </span>
        </div>

        <div className="crm-form-grid">
          <div>
            <label className="form-label">Phone Number ID</label>
            <input
              className="form-control"
              value={form.phoneNumberId || ''}
              onChange={e => setForm({ ...form, phoneNumberId: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">WhatsApp Business Account ID (WABA)</label>
            <input
              className="form-control"
              value={form.wabaId || ''}
              onChange={e => setForm({ ...form, wabaId: e.target.value })}
            />
          </div>
          <div>
            <label className="form-label">
              Access Token {cfg?.accessTokenConfigured && <CheckCircle size={13} className="text-success" />}
            </label>
            <input
              type="password"
              className="form-control"
              placeholder={cfg?.accessTokenConfigured ? 'Configured (enter new token to replace)' : 'EAA...'}
              value={newToken}
              onChange={e => setNewToken(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">Webhook Verify Token</label>
            <input
              className="form-control"
              value={form.webhookVerifyToken || ''}
              onChange={e => setForm({ ...form, webhookVerifyToken: e.target.value })}
            />
          </div>
        </div>
        <div className="text-muted" style={{ fontSize: '0.8rem' }}>
          Webhook URL: <code>{window.location.origin}/api/crm/whatsapp-cloud/webhook</code>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-secondary" onClick={() => testMutation.mutate()} disabled={testMutation.isPending}>
            <PlugZap size={15} /> Test Connection
          </button>
        </div>
      </div>

      <div className="crm-card">
        <h3 className="crm-card-title">Travel CRM Automation Controls</h3>
        <div className="crm-form-grid">
          {[
            ['autoReply', 'AI Auto Reply'],
            ['autoLeadCreation', 'Auto Lead Creation'],
            ['autoLeadClassification', 'Automatic Lead Classification'],
            ['packageMatching', 'Dynamic Package Matching'],
            ['followUpReminders', 'Follow-up Reminders'],
          ].map(([key, label]) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(form[key])}
                onChange={e => setForm({ ...form, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div>
          <button className="btn btn-primary" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save size={15} /> Save Settings
          </button>
        </div>
      </div>

      <div className="crm-card">
        <div className="crm-card-header">
          <h3 className="crm-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Globe size={16} /> International Multi-Currency & Exchange Rates (Base: INR)
          </h3>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => refreshFxMutation.mutate()}
            disabled={refreshFxMutation.isPending}
          >
            <RefreshCw size={14} /> {refreshFxMutation.isPending ? 'Refreshing...' : 'Refresh Live Rates'}
          </button>
        </div>

        <div className="crm-form-grid">
          <div>
            <label className="form-label">Exchange Rate Provider</label>
            <select
              className="form-control"
              value={fxForm.provider || 'open_er_api'}
              onChange={e => setFxForm({ ...fxForm, provider: e.target.value })}
            >
              <option value="open_er_api">Open ExchangeRate-API (Free, no key needed)</option>
              <option value="frankfurter">Frankfurter / ECB (Free, no key needed)</option>
              <option value="exchangerate_api_v6">ExchangeRate-API v6 (API Key required)</option>
            </select>
          </div>
          <div>
            <label className="form-label">Supported Currencies (comma-separated)</label>
            <input
              className="form-control"
              value={
                Array.isArray(fxForm.supportedCurrencies)
                  ? fxForm.supportedCurrencies.join(', ')
                  : fxForm.supportedCurrencies || 'INR, USD, AED, GBP, EUR, SGD, CAD, AUD, THB'
              }
              onChange={e =>
                setFxForm({
                  ...fxForm,
                  supportedCurrencies: e.target.value
                    .split(',')
                    .map(s => s.trim().toUpperCase())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div>
            <label className="form-label">
              Provider API Key {fxCfg?.apiKeyConfigured && <CheckCircle size={13} className="text-success" />}
            </label>
            <input
              type="password"
              className="form-control"
              placeholder={fxCfg?.apiKeyConfigured ? 'Configured (enter new key to replace)' : 'Optional for free providers'}
              value={fxApiKey}
              onChange={e => setFxApiKey(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">Cache TTL (minutes)</label>
            <input
              type="number"
              className="form-control"
              value={fxForm.cacheTtlMinutes ?? 360}
              onChange={e => setFxForm({ ...fxForm, cacheTtlMinutes: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="crm-form-grid" style={{ marginTop: '0.75rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={fxForm.fallbackToLastKnownRate !== false}
              onChange={e => setFxForm({ ...fxForm, fallbackToLastKnownRate: e.target.checked })}
            />
            <span>Fallback to last cached rate if API fails</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={fxForm.showBaseInrAlongsideForeign !== false}
              onChange={e => setFxForm({ ...fxForm, showBaseInrAlongsideForeign: e.target.checked })}
            />
            <span>Show Base INR alongside converted prices</span>
          </label>
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <button className="btn btn-primary" onClick={() => saveFxMutation.mutate()} disabled={saveFxMutation.isPending}>
            <Save size={15} /> Save Currency Settings
          </button>
        </div>

        {fxRates.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <div className="form-label" style={{ marginBottom: '0.4rem' }}>Cached Rates (1 INR =)</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {fxRates.map(r => (
                <span key={r.targetCurrency} className="crm-badge blue" title={`Updated ${new Date(r.fetchedAt).toLocaleString()}`}>
                  {r.targetCurrency}: {Number(r.rate).toFixed(4)}
                </span>
              ))}
            </div>
          </div>
        )}

        {fxLogs.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <div className="form-label" style={{ marginBottom: '0.4rem' }}>Recent Currency Conversions</div>
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Base (INR)</th>
                    <th>Converted</th>
                    <th>Rate</th>
                    <th>Source</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {fxLogs.slice(0, 8).map((l: any) => (
                    <tr key={l.id}>
                      <td>INR {Number(l.baseAmount).toLocaleString()}</td>
                      <td><strong>{l.targetCurrency} {Number(l.convertedAmount).toLocaleString()}</strong></td>
                      <td>{Number(l.exchangeRate).toFixed(4)}</td>
                      <td>{l.source}{l.usedStaleFallback ? ' (cached)' : ''}</td>
                      <td className="text-muted">{new Date(l.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
