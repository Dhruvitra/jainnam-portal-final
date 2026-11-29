import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { aiApi } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';
import './AiLogs.css';

export function AiLogsPage() {
  const { selectedSessionId } = useWhatsAppAccount();
  const activeSessionId = selectedSessionId !== 'all' ? selectedSessionId : undefined;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const {
    data: logsData,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['ai-logs', statusFilter, search, activeSessionId],
    queryFn: () =>
      aiApi.listLogs({
        sessionId: activeSessionId,
        status: statusFilter || undefined,
        search: search || undefined,
        take: 50,
      }),
    refetchInterval: 5000,
  });

  const logs = logsData?.items || [];

  return (
    <div className="ai-logs-page">
      <PageHeader
        title="AI Auto-Reply Message History & Logs"
        subtitle="Comprehensive audit trail of incoming messages, Gemini responses, latency, and token usage"
        actions={
          <button className="btn btn-secondary btn-sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      <div className="logs-toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="form-control"
            placeholder="Search by contact, prompt, or response text..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="filter-select-wrap">
          <select
            className="form-control select-status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="rate_limited">Rate Limited</option>
            <option value="skipped">Skipped</option>
          </select>
        </div>
      </div>

      <div className="logs-table-card">
        <table className="logs-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Time</th>
              <th>Contact</th>
              <th>Incoming Message</th>
              <th>AI Generated Response</th>
              <th>Model / Perf</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="text-center py-4">
                  <Loader2 size={24} className="animate-spin inline" />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-4 text-muted">
                  No reply logs recorded yet. Incoming messages will generate log entries.
                </td>
              </tr>
            ) : (
              logs.map(log => {
                const phone = log.chatId.replace(/@.*$/, '');
                return (
                  <tr key={log.id}>
                    <td>
                      {log.status === 'success' ? (
                        <span className="badge badge-success">
                          {(log as any).pipelineStatus || 'SENT'}
                        </span>
                      ) : log.status === 'failed' ? (
                        <span className="badge badge-danger">FAILED</span>
                      ) : (
                        <span className="badge badge-warning">{log.status}</span>
                      )}
                      {(log as any).readReceiptStatus === 'sent' && (
                        <div className="text-xs" style={{ color: '#2563eb', marginTop: 2 }}>
                          ✓✓ Read
                        </div>
                      )}
                      {(log as any).readReceiptStatus === 'failed' && (
                        <div className="text-muted text-xs" style={{ marginTop: 2 }} title={(log as any).readReceiptError || ''}>
                          Read failed
                        </div>
                      )}
                    </td>
                    <td className="text-muted text-xs whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleTimeString()}
                      <br />
                      {new Date(log.createdAt).toLocaleDateString()}
                    </td>
                    <td>
                      <div className="contact-cell">
                        <strong>{log.contactName || phone}</strong>
                        <span className="text-muted text-xs">{phone}</span>
                      </div>
                    </td>
                    <td>
                      <div className="msg-preview incoming-preview">{log.incomingText}</div>
                    </td>
                    <td>
                      {log.replyText ? (
                        <div className="msg-preview outgoing-preview">{log.replyText}</div>
                      ) : log.errorMessage ? (
                        <div className="msg-preview error-preview">{log.errorMessage}</div>
                      ) : (
                        <span className="text-muted text-xs">{log.skipReason || 'No reply'}</span>
                      )}
                    </td>
                    <td>
                      <div className="perf-cell">
                        <span className="model-name">{log.model}</span>
                        <span className="text-muted text-xs">
                          {log.latencyMs}ms &bull; {log.tokensUsed} tokens
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export default AiLogsPage;
