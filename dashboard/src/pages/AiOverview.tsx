import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Sparkles,
  MessageSquare,
  Users,
  AlertTriangle,
  Zap,
  TrendingUp,
  Cpu,
  RefreshCw,
  Send,
  Loader2,
  Play,
  Square,
  Smartphone,
} from 'lucide-react';
import { aiApi, sessionApi, type AiStats } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';
import './AiOverview.css';

export function AiOverview() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { selectedSessionId } = useWhatsAppAccount();
  const activeSessionId = selectedSessionId !== 'all' ? selectedSessionId : undefined;

  const [testPrompt, setTestPrompt] = useState('Hello! Can you help me in Gujarati? "તમે શું કરી શકો છો?"');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const {
    data: stats,
    refetch,
    isFetching,
  } = useQuery<AiStats>({
    queryKey: ['ai-stats', activeSessionId],
    queryFn: () => aiApi.getStats(activeSessionId),
    refetchInterval: 10_000,
  });

  const { data: settings } = useQuery({
    queryKey: ['ai-settings', activeSessionId],
    queryFn: () => aiApi.getSettings(activeSessionId),
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => sessionApi.list(),
    refetchInterval: 15_000,
  });

  const { data: sessionAiMap = {}, refetch: refetchSessionAi } = useQuery({
    queryKey: ['ai-session-states', sessions.map(s => s.id).join(',')],
    queryFn: async () => {
      const entries = await Promise.all(
        sessions.map(async s => {
          const st = await aiApi.getSettings(s.id).catch(() => null);
          return [s.id, st?.enabled ?? true] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<string, boolean>;
    },
    enabled: sessions.length > 0,
  });

  const toggleSessionAiMutation = useMutation({
    mutationFn: ({ sessionId, enabled }: { sessionId: string; enabled: boolean }) =>
      aiApi.updateSettings({ enabled }, sessionId),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['ai-stats'] });
      queryClient.invalidateQueries({ queryKey: ['ai-settings'] });
      void refetchSessionAi();
      toast.success(`AI Auto-Reply ${vars.enabled ? 'started' : 'stopped'} for selected number`);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update number AI status');
    },
  });

  const toggleAiMutation = useMutation({
    mutationFn: (enabled: boolean) => aiApi.updateSettings({ enabled }, activeSessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-stats'] });
      queryClient.invalidateQueries({ queryKey: ['ai-settings'] });
      toast.success('AI Auto-Reply status updated');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update AI status');
    },
  });

  const handleTestGemini = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await aiApi.testGemini(testPrompt);
      setTestResult(res.text);
      toast.success(`Response received in ${res.latencyMs}ms (${res.tokensUsed} tokens)`);
    } catch (err: any) {
      setTestResult(`Error: ${err.message || 'Failed to get response from Gemini'}`);
      toast.error(err.message || 'Test failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="ai-overview">
      <PageHeader
        title="AI Auto-Reply Overview"
        subtitle="Universal WhatsApp intelligent assistant powered by Google Gemini AI"
        actions={
          <div className="ai-header-actions">
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => refetch()}
              disabled={isFetching}
              title="Refresh statistics"
            >
              <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              className={`ai-toggle-btn ${stats?.aiEnabled ? 'active' : 'inactive'}`}
              onClick={() => toggleAiMutation.mutate(!stats?.aiEnabled)}
              disabled={toggleAiMutation.isPending}
            >
              <Bot size={16} />
              {stats?.aiEnabled ? 'AI AUTO-REPLY ON' : 'AI AUTO-REPLY OFF'}
            </button>
          </div>
        }
      />

      {/* Top Status Alert if API key is not configured */}
      {stats && !stats.apiKeyConfigured && (
        <div className="ai-alert-banner warning">
          <AlertTriangle size={20} />
          <div>
            <strong>Gemini API Key Required:</strong> Please configure your Google Gemini API key in AI Settings
            or via the <code>GEMINI_API_KEY</code> environment variable to activate automatic replies.
          </div>
        </div>
      )}

      {/* Real-time Statistics Grid */}
      <div className="ai-stats-grid">
        <div className="ai-stat-card primary">
          <div className="ai-stat-header">
            <span className="ai-stat-label">Connected Sessions</span>
            <span className="ai-stat-icon-wrap"><Cpu size={18} /></span>
          </div>
          <div className="ai-stat-value">
            {stats?.connectedSessions ?? 0}
            <span className="ai-stat-sub">/ {stats?.totalSessions ?? 0} Total</span>
          </div>
          <div className="ai-stat-footer">
            <span className={stats?.connectedSessions ? 'status-indicator green' : 'status-indicator red'} />
            {stats?.connectedSessions ? 'WhatsApp Active' : 'No Sessions Connected'}
          </div>
        </div>

        <div className="ai-stat-card success">
          <div className="ai-stat-header">
            <span className="ai-stat-label">AI Auto-Replies</span>
            <span className="ai-stat-icon-wrap"><Sparkles size={18} /></span>
          </div>
          <div className="ai-stat-value">{stats?.totalAiReplies?.toLocaleString() ?? 0}</div>
          <div className="ai-stat-footer text-success">
            <TrendingUp size={14} /> Total automated messages sent
          </div>
        </div>

        <div className="ai-stat-card info">
          <div className="ai-stat-header">
            <span className="ai-stat-label">Requests Today</span>
            <span className="ai-stat-icon-wrap"><Zap size={18} /></span>
          </div>
          <div className="ai-stat-value">{stats?.requestsToday?.toLocaleString() ?? 0}</div>
          <div className="ai-stat-footer">
            Tokens used today: <strong>{stats?.tokensToday?.toLocaleString() ?? 0}</strong>
          </div>
        </div>

        <div className="ai-stat-card purple">
          <div className="ai-stat-header">
            <span className="ai-stat-label">Active Conversations</span>
            <span className="ai-stat-icon-wrap"><MessageSquare size={18} /></span>
          </div>
          <div className="ai-stat-value">{stats?.activeConversations ?? 0}</div>
          <div className="ai-stat-footer">
            <Users size={14} /> Contacts: <strong>{stats?.totalContacts ?? 0}</strong>
          </div>
        </div>
      </div>

      {/* Secondary Stats Row */}
      <div className="ai-mini-stats-row">
        <div className="ai-mini-stat">
          <span className="mini-label">Total Incoming</span>
          <span className="mini-value">{stats?.totalIncoming?.toLocaleString() ?? 0}</span>
        </div>
        <div className="ai-mini-stat">
          <span className="mini-label">Pending Messages</span>
          <span className="mini-value">{stats?.pendingMessages ?? 0}</span>
        </div>
        <div className="ai-mini-stat">
          <span className="mini-label">Failed Replies</span>
          <span className={`mini-value ${stats?.failedReplies ? 'text-danger' : ''}`}>
            {stats?.failedReplies ?? 0}
          </span>
        </div>
        <div className="ai-mini-stat">
          <span className="mini-label">Active Model</span>
          <span className="mini-value badge-pill">{stats?.currentModel || 'gemini-1.5-flash'}</span>
        </div>
        <div className="ai-mini-stat">
          <span className="mini-label">Personality</span>
          <span className="mini-value badge-pill capitalize">{stats?.currentPersonality || 'friendly'}</span>
        </div>
      </div>

      {/* Per-Number AI Auto-Reply Start / Stop Controls */}
      <div className="ai-playground-card" style={{ marginBottom: '1.25rem' }}>
        <div className="playground-header" style={{ marginBottom: '0.85rem' }}>
          <div className="playground-title">
            <Smartphone size={20} className="text-primary" />
            <div>
              <h3>WhatsApp Numbers — AI Auto-Reply Controls</h3>
              <p>Start or stop AI Auto-Reply individually for each WhatsApp number</p>
            </div>
          </div>
          <span className="badge-pill">{sessions.length} Numbers</span>
        </div>

        {sessions.length === 0 ? (
          <div style={{ color: '#667085', fontSize: '0.88rem', padding: '0.5rem 0' }}>
            No WhatsApp sessions found. Add a number on the Sessions page.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {sessions.map(s => {
              const isAiRunning = sessionAiMap[s.id] ?? true;
              const isReady = s.status === 'ready';
              return (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    padding: '0.75rem 1rem',
                    borderRadius: 10,
                    border: '1px solid var(--border, #e8eaf0)',
                    background: 'var(--bg-white, #fff)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: isReady ? '#16A34A' : '#F59E0B',
                        flexShrink: 0,
                      }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                        {s.pushName || s.name}{' '}
                        <span style={{ fontWeight: 500, color: '#667085', fontSize: '0.82rem' }}>
                          ({s.phone ? `+${s.phone}` : s.name})
                        </span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#667085' }}>
                        Session: {s.status.toUpperCase()} · Auto-Reply:{' '}
                        <strong style={{ color: isAiRunning ? '#16A34A' : '#EF4444' }}>
                          {isAiRunning ? 'Started (ON)' : 'Stopped (OFF)'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${isAiRunning ? 'btn-secondary' : 'btn-primary'}`}
                    style={isAiRunning ? { color: '#EF4444', borderColor: '#FCA5A5' } : undefined}
                    disabled={toggleSessionAiMutation.isPending}
                    onClick={() => toggleSessionAiMutation.mutate({ sessionId: s.id, enabled: !isAiRunning })}
                  >
                    {isAiRunning ? (
                      <>
                        <Square size={14} /> Stop Auto-Reply
                      </>
                    ) : (
                      <>
                        <Play size={14} /> Start Auto-Reply
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Gemini Test Playground */}
      <div className="ai-playground-card">
        <div className="playground-header">
          <div className="playground-title">
            <Sparkles size={20} className="text-primary" />
            <div>
              <h3>Gemini AI Auto-Reply Simulator</h3>
              <p>Test incoming messages and verify multi-lingual responses (Gujarati, Hindi, English, etc.)</p>
            </div>
          </div>
          <div className="playground-meta">
            Model: <strong>{settings?.model || 'gemini-1.5-flash'}</strong> &bull; Temp: <strong>{settings?.temperature || 0.7}</strong>
          </div>
        </div>

        <form onSubmit={handleTestGemini} className="playground-form">
          <div className="input-group">
            <input
              type="text"
              value={testPrompt}
              onChange={e => setTestPrompt(e.target.value)}
              placeholder="Type a test message (e.g. 'Can you explain React?', 'કેમ છો?')"
              className="form-control playground-input"
              disabled={testing}
            />
            <button type="submit" className="btn btn-primary" disabled={testing || !testPrompt.trim()}>
              {testing ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Test Reply
            </button>
          </div>
        </form>

        {testResult && (
          <div className="playground-result">
            <div className="result-header">
              <Bot size={16} />
              <span>Gemini AI Generated Response:</span>
            </div>
            <div className="result-body">{testResult}</div>
          </div>
        )}
      </div>
    </div>
  );
}
export default AiOverview;
