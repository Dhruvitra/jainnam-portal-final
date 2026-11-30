import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, CheckCircle, PlugZap, Bot, RefreshCw, Globe, FileSpreadsheet, Copy, Check, HelpCircle, Sparkles } from 'lucide-react';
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
  const [copiedScript, setCopiedScript] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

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
        googleSheetWebhookUrl: form.googleSheetWebhookUrl !== undefined ? form.googleSheetWebhookUrl : undefined,
        googleSheetAutoSync: Boolean(form.googleSheetAutoSync),
        ...(newToken.trim() ? { accessToken: newToken.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-cloud-config'] });
      setNewToken('');
      toast.success('Integration & automation settings saved');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to save'),
  });

  const testSheetMutation = useMutation({
    mutationFn: () => crmApi.testGoogleSheets(form.googleSheetWebhookUrl),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-cloud-config'] });
      if (res?.ok) toast.success(res.message || 'Google Sheet connected successfully!');
      else toast.error(res?.message || 'Connection test failed');
    },
    onError: (e: any) => toast.error(e.message || 'Google Sheet test failed'),
  });

  const syncAllSheetMutation = useMutation({
    mutationFn: () => crmApi.syncAllGoogleSheets(),
    onSuccess: res => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-cloud-config'] });
      toast.success(res?.message || `Successfully synced ${res?.leadsCount} leads and ${res?.bookingsCount} bookings!`);
    },
    onError: (e: any) => toast.error(e.message || 'Bulk sync failed'),
  });

  const copyScriptToClipboard = async () => {
    try {
      const res = await crmApi.getGoogleSheetsScriptTemplate();
      if (res?.script) {
        await navigator.clipboard.writeText(res.script);
        setCopiedScript(true);
        toast.success('Google Apps Script code copied to clipboard!');
        setTimeout(() => setCopiedScript(false), 3000);
      }
    } catch {
      toast.error('Failed to copy script code');
    }
  };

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

      {/* ==================== GOOGLE SHEETS LIVE SYNC ==================== */}
      <div className="crm-card" style={{ borderLeft: '4px solid #10b981' }}>
        <div className="crm-card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: '#ecfdf5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#059669',
              }}
            >
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 className="crm-card-title" style={{ margin: 0 }}>
                Google Sheets Live Integration (ગૂગલ શીટ સિંક)
              </h3>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.78rem' }}>
                Auto-sync all incoming Leads and Bookings directly into your Google Spreadsheet
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              className={`crm-badge ${
                form.googleSheetWebhookUrl
                  ? cfg?.googleSheetLastStatus === 'connected' || cfg?.googleSheetLastStatus === 'success'
                    ? 'green'
                    : 'blue'
                  : 'amber'
              }`}
            >
              {form.googleSheetWebhookUrl
                ? cfg?.googleSheetLastStatus === 'connected' || cfg?.googleSheetLastStatus === 'success'
                  ? 'Connected'
                  : 'Configured'
                : 'Not Configured'}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowInstructions(!showInstructions)}
              style={{ display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <HelpCircle size={14} /> {showInstructions ? 'Hide Guide' : 'Setup Guide'}
            </button>
          </div>
        </div>

        {/* Step-by-Step Instructions Box */}
        {showInstructions && (
          <div
            style={{
              background: 'var(--bg-light, #FAF8F4)',
              border: '1px solid var(--border-color, #E8E2D8)',
              borderRadius: 10,
              padding: '1rem',
              margin: '0.75rem 0',
              fontSize: '0.85rem',
              lineHeight: 1.6,
            }}
          >
            <h4
              style={{
                margin: '0 0 0.5rem 0',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: 'var(--brand-primary, #C89B3C)',
              }}
            >
              <Sparkles size={16} /> 2 મિનિટમાં Google Sheet કનેક્ટ કરવાની રીત:
            </h4>
            <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <li>
                એક નવી <strong>Google Sheet</strong> બનાવો (અથવા તમારી અસ્તિત્વમાં રહેલી શીટ ખોલો).
              </li>
              <li>
                ઉપરના મેનૂમાંથી <strong>Extensions ➔ Apps Script</strong> પર ક્લિક કરો.
              </li>
              <li>
                એડિટરમાં પહેલાથી રહેલો જૂનો કોડ ડિલીટ કરો અને નીચે આપેલા બટન પર ક્લિક કરીને{' '}
                <strong>Copy Apps Script Code</strong> કરી પેસ્ટ કરો.
              </li>
              <li>
                ઉપર જમણી બાજુ <strong>Deploy ➔ New deployment</strong> પર ક્લિક કરો.
              </li>
              <li>
                Gear આઇકન પર ક્લિક કરી <strong>Web app</strong> સિલેક્ટ કરો.
              </li>
              <li>
                <strong>Who has access:</strong> માં ખાસ <strong>"Anyone"</strong> સિલેક્ટ કરો.
              </li>
              <li>
                <strong>Deploy</strong> પર ક્લિક કરીને મળેલી <strong>Web app URL</strong> કોપી કરી લો.
              </li>
              <li>
                એ Webhook URL નીચેના બોક્સમાં પેસ્ટ કરી <strong>Save</strong> કરો અને <strong>Test Connection</strong> કરી લો!
              </li>
            </ol>
            <div style={{ marginTop: '0.85rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={copyScriptToClipboard}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#ffffff' }}
              >
                {copiedScript ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                {copiedScript ? 'Copied to Clipboard!' : 'Copy Google Apps Script Code'}
              </button>
            </div>
          </div>
        )}

        <div className="crm-form-grid" style={{ marginTop: '0.75rem' }}>
          <div style={{ gridColumn: 'span 2' }}>
            <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Google Sheet Webhook URL (Apps Script Web App Exec URL)</span>
              {cfg?.googleSheetLastSyncAt && (
                <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                  Last Synced: {new Date(cfg.googleSheetLastSyncAt).toLocaleString()}
                </span>
              )}
            </label>
            <input
              className="form-control"
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              value={form.googleSheetWebhookUrl || ''}
              onChange={e => setForm({ ...form, googleSheetWebhookUrl: e.target.value })}
            />
          </div>
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 500 }}>
            <input
              type="checkbox"
              checked={Boolean(form.googleSheetAutoSync)}
              onChange={e => setForm({ ...form, googleSheetAutoSync: e.target.checked })}
            />
            <span>Enable Real-time Auto-Sync (નવા લીડ્સ કે બુકિંગ્સ બનતા જ સીધા Google Sheet માં ઓટોમેટિક ઉમેરાશે)</span>
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1rem', alignItems: 'center' }}>
          <button className="btn btn-primary" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save size={15} /> Save Google Sheet Settings
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => testSheetMutation.mutate()}
            disabled={testSheetMutation.isPending || !form.googleSheetWebhookUrl}
          >
            <PlugZap size={15} /> {testSheetMutation.isPending ? 'Testing...' : 'Test Connection'}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => syncAllSheetMutation.mutate()}
            disabled={syncAllSheetMutation.isPending || !form.googleSheetWebhookUrl}
            style={{
              background: 'linear-gradient(135deg, rgba(200, 155, 60, 0.1) 0%, rgba(166, 123, 32, 0.15) 100%)',
              borderColor: 'var(--brand-primary, #C89B3C)',
              color: 'var(--brand-primary, #C89B3C)',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={15} className={syncAllSheetMutation.isPending ? 'animate-spin' : ''} />
            {syncAllSheetMutation.isPending ? 'Syncing All Data...' : '🔄 Sync All Data Now (બધો જૂનો ડેટા મોકલો)'}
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
