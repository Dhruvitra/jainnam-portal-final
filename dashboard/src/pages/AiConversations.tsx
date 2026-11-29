import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Bot,
  User,
  PauseCircle,
  PlayCircle,
  Trash2,
  Sparkles,
  Search,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { aiApi, sessionApi, type ContactAiSettings } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useWhatsAppAccount } from '../contexts/WhatsAppAccountContext';
import './AiConversations.css';

export function AiConversations() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { selectedSessionId: globalSessionId, setSelectedSessionId: setGlobalSessionId } = useWhatsAppAccount();

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    globalSessionId !== 'all' ? globalSessionId : '',
  );
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  // Load WhatsApp sessions
  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => sessionApi.list(),
  });

  // Sync with global navbar switcher
  useEffect(() => {
    if (globalSessionId && globalSessionId !== 'all') {
      setSelectedSessionId(globalSessionId);
      setSelectedChatId(null);
    } else if (!selectedSessionId && sessions.length > 0) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [globalSessionId, sessions, selectedSessionId]);

  const handleSessionChange = (id: string) => {
    setSelectedSessionId(id);
    setSelectedChatId(null);
    if (id) setGlobalSessionId(id);
  };

  // Load conversations
  const {
    data: convData,
    isLoading: loadingConversations,
    refetch: refetchConversations,
  } = useQuery({
    queryKey: ['ai-conversations', selectedSessionId, search],
    queryFn: () =>
      aiApi.listConversations({
        sessionId: selectedSessionId || undefined,
        search: search || undefined,
        take: 50,
      }),
    refetchInterval: 5000,
  });

  const conversations = convData?.items || [];

  // Auto-select first conversation if none selected
  useEffect(() => {
    if (!selectedChatId && conversations.length > 0) {
      setSelectedChatId(conversations[0].chatId);
    }
  }, [conversations, selectedChatId]);

  // Load selected conversation messages
  const {
    data: messagesData,
    isLoading: loadingMessages,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ['ai-messages', selectedSessionId, selectedChatId],
    queryFn: () =>
      selectedChatId && selectedSessionId
        ? aiApi.getConversationMessages(selectedChatId, selectedSessionId, { take: 100 })
        : null,
    enabled: Boolean(selectedChatId && selectedSessionId),
    refetchInterval: 3000,
  });

  const messages = messagesData?.messages || [];
  const contact = messagesData?.contact as ContactAiSettings | undefined;

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Manual reply mutation
  const handleSendManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedChatId || !selectedSessionId || sending) return;

    setSending(true);
    try {
      await aiApi.manualReply(selectedChatId, {
        sessionId: selectedSessionId,
        text: replyText.trim(),
      });
      setReplyText('');
      toast.success('Message sent. AI paused for this conversation (Human Takeover).');
      refetchMessages();
      refetchConversations();
    } catch (err: any) {
      toast.error(err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  // Toggle pause/resume mutation
  const togglePauseMutation = useMutation({
    mutationFn: async () => {
      if (!selectedChatId || !selectedSessionId) return;
      if (contact?.aiPaused) {
        return aiApi.resumeContact(selectedChatId, selectedSessionId);
      } else {
        return aiApi.pauseContact(selectedChatId, selectedSessionId, 'manual_pause');
      }
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['ai-messages', selectedSessionId, selectedChatId] });
      queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
      toast.success(
        updated?.aiPaused ? 'AI auto-replies paused for contact' : 'AI auto-replies resumed for contact',
      );
    },
    onError: (err: any) => {
      toast.error(err.message || 'Action failed');
    },
  });

  // Clear conversation
  const clearConversationMutation = useMutation({
    mutationFn: async () => {
      if (!selectedChatId || !selectedSessionId) return;
      await aiApi.clearConversation(selectedChatId, selectedSessionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-messages', selectedSessionId, selectedChatId] });
      queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
      toast.success('Conversation history cleared');
    },
  });

  const selectedConv = conversations.find(c => c.chatId === selectedChatId);

  return (
    <div className="ai-chat-layout">
      {/* Sidebar: Conversation List */}
      <div className="ai-chat-sidebar">
        <div className="sidebar-header">
          <h3>Live Conversations</h3>
          {sessions.length > 1 && (
            <select
              value={selectedSessionId}
              onChange={e => handleSessionChange(e.target.value)}
              className="session-selector"
            >
              {sessions.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name || s.id.slice(0, 8)} ({s.status})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="sidebar-search">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search chats or numbers..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="conversation-list">
          {loadingConversations && conversations.length === 0 ? (
            <div className="chat-loading">
              <Loader2 size={24} className="animate-spin" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="chat-empty">
              <p>No conversations yet.</p>
              <span className="text-muted text-sm">Incoming WhatsApp messages will appear here.</span>
            </div>
          ) : (
            conversations.map(conv => {
              const isSelected = conv.chatId === selectedChatId;
              const phone = conv.chatId.replace(/@c\.us|@s\.whatsapp\.net|@g\.us/, '');
              return (
                <div
                  key={conv.id}
                  className={`conversation-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedChatId(conv.chatId)}
                >
                  <div className="conv-avatar">
                    <User size={18} />
                  </div>
                  <div className="conv-info">
                    <div className="conv-title-row">
                      <span className="conv-name">{conv.contactName || phone}</span>
                      <span className="conv-time">
                        {conv.lastMessageAt
                          ? new Date(conv.lastMessageAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </span>
                    </div>
                    <div className="conv-snippet-row">
                      <span className="conv-phone">{phone}</span>
                      <span className="badge badge-subtle">{conv.totalMessages} msgs</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Chat View */}
      <div className="ai-chat-main">
        {selectedChatId ? (
          <>
            {/* Chat Header */}
            <div className="chat-header">
              <div className="chat-contact-info">
                <div className="contact-avatar-lg">
                  <User size={22} />
                </div>
                <div>
                  <h4>{selectedConv?.contactName || selectedChatId.replace(/@.*$/, '')}</h4>
                  <span className="chat-contact-phone">{selectedChatId}</span>
                </div>
              </div>

              <div className="chat-header-actions">
                {contact?.aiPaused ? (
                  <span className="ai-status-badge paused" title={contact.pausedReason || 'Paused'}>
                    <ShieldAlert size={14} /> Human Takeover (AI Paused)
                  </span>
                ) : (
                  <span className="ai-status-badge active">
                    <Sparkles size={14} /> AI Auto-Reply Active
                  </span>
                )}

                <button
                  className={`btn btn-sm ${contact?.aiPaused ? 'btn-success' : 'btn-warning'}`}
                  onClick={() => togglePauseMutation.mutate()}
                  disabled={togglePauseMutation.isPending}
                >
                  {contact?.aiPaused ? (
                    <>
                      <PlayCircle size={15} /> Resume AI
                    </>
                  ) : (
                    <>
                      <PauseCircle size={15} /> Pause AI
                    </>
                  )}
                </button>

                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    if (confirm('Clear message history for this conversation?')) {
                      clearConversationMutation.mutate();
                    }
                  }}
                  title="Clear history"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Human Takeover Alert Banner */}
            {contact?.aiPaused && (
              <div className="takeover-notice">
                <ShieldAlert size={16} />
                <span>
                  <strong>Human Takeover Active:</strong> Automated AI replies are paused for this chat. You can reply
                  manually below, or click "Resume AI" when ready to return to autonomous replies.
                </span>
              </div>
            )}

            {/* Messages Thread */}
            <div className="chat-messages-container">
              {loadingMessages && messages.length === 0 ? (
                <div className="chat-loading">
                  <Loader2 size={28} className="animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="chat-empty-thread">
                  <Bot size={36} className="text-muted" />
                  <p>No messages recorded in this conversation yet.</p>
                </div>
              ) : (
                messages.map(msg => {
                  const isIncoming = msg.role === 'user' || msg.sender === 'contact';
                  return (
                    <div
                      key={msg.id}
                      className={`chat-bubble-row ${isIncoming ? 'incoming' : 'outgoing'}`}
                    >
                      <div className={`chat-bubble ${isIncoming ? 'bubble-in' : 'bubble-out'}`}>
                        {/* Outgoing metadata badges */}
                        {!isIncoming && (
                          <div className="bubble-badge-row">
                            {msg.isAiGenerated ? (
                              <span className="badge-ai">
                                <Sparkles size={12} /> Gemini AI &bull; {msg.latencyMs}ms ({msg.tokensUsed} tokens)
                              </span>
                            ) : (
                              <span className="badge-human">
                                <User size={12} /> Human Agent
                              </span>
                            )}
                          </div>
                        )}

                        <div className="bubble-text">{msg.text}</div>

                        <div className="bubble-time">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Manual Reply Form */}
            <form onSubmit={handleSendManual} className="chat-input-bar">
              <input
                type="text"
                placeholder="Type a manual reply (sending will automatically pause AI replies)..."
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                disabled={sending}
                className="chat-input"
              />
              <button
                type="submit"
                className="btn btn-primary chat-send-btn"
                disabled={sending || !replyText.trim()}
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                Send
              </button>
            </form>
          </>
        ) : (
          <div className="no-chat-selected">
            <Bot size={48} className="text-muted" />
            <h3>Select a conversation</h3>
            <p>Choose a contact from the left sidebar to view message history and controls.</p>
          </div>
        )}
      </div>
    </div>
  );
}
export default AiConversations;
