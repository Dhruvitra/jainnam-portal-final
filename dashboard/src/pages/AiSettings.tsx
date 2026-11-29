import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Save,
  Key,
  Sliders,
  Shield,
  MessageSquare,
  Eye,
  EyeOff,
  CheckCircle,
  Bot,
} from 'lucide-react';
import { aiApi, type MaskedAiSettings } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';
import './AiSettings.css';

const GEMINI_MODELS = [
  { value: 'gemini-flash-lite-latest', label: 'Gemini Flash Lite Latest (Recommended - Fast & High Free Quota)' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast & Reliable)' },
  { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Latest)' },
  { value: 'gemini-3.8-pro', label: 'Gemini 3.8 Pro (Deep Reasoning & Complex queries)' },
];

const LANGUAGES = [
  { value: 'auto', label: 'Automatic Language Detection (Recommended)' },
  { value: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
  { value: 'en', label: 'English' },
];

export function AiSettings() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { selectedSessionId } = useWhatsAppAccount();
  const activeSessionId = selectedSessionId !== 'all' ? selectedSessionId : undefined;

  const [formData, setFormData] = useState<Partial<MaskedAiSettings>>({});
  const [newApiKey, setNewApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [editingKey, setEditingKey] = useState(false);

  const { data: settings } = useQuery({
    queryKey: ['ai-settings', activeSessionId],
    queryFn: () => aiApi.getSettings(activeSessionId),
  });

  const { data: personalities = [] } = useQuery({
    queryKey: ['ai-personalities'],
    queryFn: () => aiApi.getPersonalities(),
  });

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<MaskedAiSettings> & { geminiApiKey?: string }) =>
      aiApi.updateSettings(payload, activeSessionId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['ai-settings', activeSessionId], updated);
      queryClient.invalidateQueries({ queryKey: ['ai-stats'] });
      setNewApiKey('');
      setEditingKey(false);
      toast.success('AI settings saved successfully!');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save settings');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const {
      id: _id,
      sessionId: _sessionId,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      geminiApiKeyConfigured: _configured,
      geminiApiKeyMasked: _masked,
      ...rest
    } = formData as any;
    const payload: Record<string, unknown> = { ...rest };
    if (newApiKey.trim()) {
      payload.geminiApiKey = newApiKey.trim();
    }
    saveMutation.mutate(payload);
  };

  return (
    <div className="ai-settings-page">
      <PageHeader
        title="AI Assistant & Gemini Configuration"
        subtitle="Configure Google Gemini API, response creativity, safety controls, and automated behavior"
      />

      <form onSubmit={handleSubmit} className="settings-form-layout">
        {/* Section 1: Gemini API Authentication */}
        <div className="settings-card">
          <div className="settings-card-header">
            <Key className="header-icon" size={20} />
            <div>
              <h3>Google Gemini API Authentication</h3>
              <p>Configure your Google AI Studio API key securely</p>
            </div>
          </div>

          <div className="settings-card-body">
            <div className="form-group">
              <label className="form-label">
                Gemini API Key
                <span className="label-hint">Key is securely stored and never exposed in browser logs.</span>
              </label>

              {settings?.geminiApiKeyConfigured && !editingKey ? (
                <div className="api-key-configured-box">
                  <div className="key-display">
                    <CheckCircle size={16} className="text-success" />
                    <span>Configured ({settings.geminiApiKeyMasked})</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEditingKey(true)}
                  >
                    Change Key
                  </button>
                </div>
              ) : (
                <div className="api-key-input-wrap">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Enter your Google Gemini API key (e.g. AIzaSy...)"
                    value={newApiKey}
                    onChange={e => setNewApiKey(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setShowApiKey(!showApiKey)}
                    title={showApiKey ? 'Hide' : 'Show'}
                  >
                    {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              )}
              {editingKey && (
                <button
                  type="button"
                  className="btn-link text-sm mt-1"
                  onClick={() => {
                    setEditingKey(false);
                    setNewApiKey('');
                  }}
                >
                  Cancel editing key
                </button>
              )}
              <small style={{ display: 'block', marginTop: 6, color: '#667085' }}>
                Shared across all WhatsApp numbers (sessions). Saving here updates every session automatically.
              </small>
            </div>

            <div className="form-group">
              <label className="form-label">Gemini Model</label>
              <select
                className="form-control"
                value={formData.model || 'gemini-flash-lite-latest'}
                onChange={e => setFormData({ ...formData, model: e.target.value })}
              >
                {GEMINI_MODELS.map(m => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: AI Identity & Personality */}
        <div className="settings-card">
          <div className="settings-card-header">
            <Bot className="header-icon" size={20} />
            <div>
              <h3>AI Identity & Personality</h3>
              <p>Configure bot name, default personality preset, and language preferences</p>
            </div>
          </div>

          <div className="settings-card-body">
            <div className="form-row">
              <div className="form-group col-half">
                <label className="form-label">Bot / Assistant Name</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Support Bot, AI Assistant"
                  value={formData.botName || ''}
                  onChange={e => setFormData({ ...formData, botName: e.target.value })}
                />
              </div>

              <div className="form-group col-half">
                <label className="form-label">Default Personality Preset</label>
                <select
                  className="form-control"
                  value={formData.personality || 'friendly'}
                  onChange={e => setFormData({ ...formData, personality: e.target.value })}
                >
                  {personalities.map(p => (
                    <option key={p.key} value={p.key}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Language Strategy</label>
              <select
                className="form-control"
                value={formData.defaultLanguage || 'auto'}
                onChange={e => setFormData({ ...formData, defaultLanguage: e.target.value })}
              >
                {LANGUAGES.map(l => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
              <span className="text-muted text-sm mt-1">
                Automatic mode detects Gujarati, Hindi, English, or any language from the contact and replies in that exact language.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">
                Custom System Instructions
                <span className="label-hint">Additional guidelines applied on top of the personality preset.</span>
              </label>
              <textarea
                className="form-control"
                rows={4}
                placeholder="Enter custom instructions for your AI assistant..."
                value={formData.systemInstructions || ''}
                onChange={e => setFormData({ ...formData, systemInstructions: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Response Creativity & Context Window */}
        <div className="settings-card">
          <div className="settings-card-header">
            <Sliders className="header-icon" size={20} />
            <div>
              <h3>Response Parameters & Context</h3>
              <p>Fine-tune Gemini generation creativity, token limits, and conversation memory</p>
            </div>
          </div>

          <div className="settings-card-body">
            <div className="form-group">
              <div className="slider-label-row">
                <label className="form-label">Creativity / Temperature</label>
                <span className="slider-val">{formData.temperature ?? 0.7}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.05"
                className="form-range"
                value={formData.temperature ?? 0.7}
                onChange={e => setFormData({ ...formData, temperature: parseFloat(e.target.value) })}
              />
              <div className="slider-legend">
                <span>0.0 (Precise & Factual)</span>
                <span>0.7 (Balanced & Natural)</span>
                <span>1.5 (Creative)</span>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group col-half">
                <label className="form-label">Max Response Length (Tokens)</label>
                <input
                  type="number"
                  min="50"
                  max="2048"
                  className="form-control"
                  value={formData.maxTokens || 500}
                  onChange={e => setFormData({ ...formData, maxTokens: parseInt(e.target.value, 10) })}
                />
                <span className="text-muted text-xs">500 tokens ≈ 350-400 words (ideal for WhatsApp)</span>
              </div>

              <div className="form-group col-half">
                <label className="form-label">Conversation Memory (Recent Messages)</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  className="form-control"
                  value={formData.contextLength || 10}
                  onChange={e => setFormData({ ...formData, contextLength: parseInt(e.target.value, 10) })}
                />
                <span className="text-muted text-xs">Number of past messages included for context</span>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group col-half">
                <label className="form-label">Simulated Typing Delay (Seconds)</label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  className="form-control"
                  value={formData.replyDelaySeconds ?? 1}
                  onChange={e => setFormData({ ...formData, replyDelaySeconds: parseInt(e.target.value, 10) })}
                />
                <span className="text-muted text-xs">Simulates natural typing time before dispatch</span>
              </div>

              <div className="form-group col-half">
                <label className="form-label">Rate Limit per Contact (Msg / Min)</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  className="form-control"
                  value={formData.rateLimitPerMinute || 10}
                  onChange={e => setFormData({ ...formData, rateLimitPerMinute: parseInt(e.target.value, 10) })}
                />
                <span className="text-muted text-xs">Prevents spam / loop flooding</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Safety & Automation Rules */}
        <div className="settings-card">
          <div className="settings-card-header">
            <Shield className="header-icon" size={20} />
            <div>
              <h3>Safety & Filter Controls</h3>
              <p>Configure group chat policy, allowlists, and daily rate caps</p>
            </div>
          </div>

          <div className="settings-card-body">
            <div className="checkbox-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.ignoreGroups ?? true}
                  onChange={e => setFormData({ ...formData, ignoreGroups: e.target.checked })}
                />
                <div>
                  <strong>Ignore Group Chats (Recommended)</strong>
                  <p className="text-muted text-xs">
                    Only auto-reply to direct 1:1 individual chats. When checked, messages from WhatsApp groups are ignored.
                  </p>
                </div>
              </label>
            </div>

            <div className="checkbox-group mt-2">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.allowlistOnly ?? false}
                  onChange={e => setFormData({ ...formData, allowlistOnly: e.target.checked })}
                />
                <div>
                  <strong>Allowlist Only Mode</strong>
                  <p className="text-muted text-xs">
                    Only reply to contacts explicitly marked as allowlisted. All other incoming contacts are ignored.
                  </p>
                </div>
              </label>
            </div>

            <div className="form-group mt-3">
              <label className="form-label">Daily AI Reply Limit (Session-wide)</label>
              <input
                type="number"
                min="10"
                max="50000"
                className="form-control"
                value={formData.dailyLimit || 1000}
                onChange={e => setFormData({ ...formData, dailyLimit: parseInt(e.target.value, 10) })}
              />
              <span className="text-muted text-xs">Prevents unexpected quota exhaustion</span>
            </div>
          </div>
        </div>

        {/* Section 5: Automated Fallback Messages */}
        <div className="settings-card">
          <div className="settings-card-header">
            <MessageSquare className="header-icon" size={20} />
            <div>
              <h3>Fallback & Media Notices</h3>
              <p>Friendly automated notices when Gemini is unavailable or media is received</p>
            </div>
          </div>

          <div className="settings-card-body">
            <div className="form-group">
              <label className="form-label">Service Fallback Notice</label>
              <textarea
                className="form-control"
                rows={2}
                value={formData.fallbackMessage || ''}
                onChange={e => setFormData({ ...formData, fallbackMessage: e.target.value })}
              />
              <span className="text-muted text-xs">Sent when Gemini API is unreachable or fails</span>
            </div>

            <div className="form-group">
              <label className="form-label">Unsupported Media Fallback Notice</label>
              <textarea
                className="form-control"
                rows={2}
                value={formData.unsupportedTypeMessage || ''}
                onChange={e => setFormData({ ...formData, unsupportedTypeMessage: e.target.value })}
              />
              <span className="text-muted text-xs">Sent when a media message is received without text/caption</span>
            </div>
          </div>
        </div>

        {/* Sticky Save Bar */}
        <div className="settings-save-bar">
          <button type="submit" className="btn btn-primary btn-lg" disabled={saveMutation.isPending}>
            <Save size={18} />
            {saveMutation.isPending ? 'Saving Settings...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
export default AiSettings;
