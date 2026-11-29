import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { crmApi, sessionApi, type Session, type WhatsAppAccount } from '../services/api';

const SESSION_STORAGE_KEY = 'onetravela_active_wa_session';
const ACCOUNT_STORAGE_KEY = 'onetravela_active_wa_account';

interface WhatsAppAccountContextValue {
  sessions: Session[];
  selectedSessionId: string; // 'all' or session.id
  activeSession: Session | null;
  setSelectedSessionId: (id: string) => void;
  accounts: WhatsAppAccount[];
  selectedAccountId: string; // 'all' or account UUID
  activeAccount: WhatsAppAccount | null;
  loading: boolean;
  setSelectedAccountId: (id: string) => void;
  refreshAccounts: () => Promise<void>;
  setDefaultAccount: (id: string) => Promise<void>;
}

const WhatsAppAccountContext = createContext<WhatsAppAccountContextValue | null>(null);

export function WhatsAppAccountProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSessionId, setSelectedSessionIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(SESSION_STORAGE_KEY) || 'all';
    } catch {
      return 'all';
    }
  });

  const [selectedAccountId, setSelectedAccountIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACCOUNT_STORAGE_KEY) || 'all';
    } catch {
      return 'all';
    }
  });

  const setSelectedSessionId = useCallback((id: string) => {
    setSelectedSessionIdState(id);
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const setSelectedAccountId = useCallback((id: string) => {
    setSelectedAccountIdState(id);
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshAccounts = useCallback(async () => {
    try {
      const [sessionList, accountList] = await Promise.all([
        sessionApi.list().catch(() => [] as Session[]),
        crmApi.listWhatsAppAccounts().catch(() => [] as WhatsAppAccount[]),
      ]);

      setSessions(sessionList);
      setAccounts(accountList);

      setSelectedSessionIdState(prev => {
        if (prev === 'all') return 'all';
        if (prev && sessionList.some(s => s.id === prev)) return prev;
        const ready = sessionList.find(s => s.status === 'ready') || sessionList[0];
        const fallback = ready?.id || 'all';
        try {
          localStorage.setItem(SESSION_STORAGE_KEY, fallback);
        } catch {
          /* ignore */
        }
        return fallback;
      });

      setSelectedAccountIdState(prev => {
        if (prev === 'all') return 'all';
        if (prev && accountList.some(a => a.id === prev)) return prev;
        return 'all';
      });
    } catch {
      /* keep existing state */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAccounts();
    const timer = window.setInterval(() => void refreshAccounts(), 15_000);
    return () => window.clearInterval(timer);
  }, [refreshAccounts]);

  const setDefaultAccount = useCallback(
    async (id: string) => {
      await crmApi.setDefaultWhatsAppAccount(id);
      await refreshAccounts();
    },
    [refreshAccounts],
  );

  const activeSession = useMemo(
    () => (selectedSessionId && selectedSessionId !== 'all' ? sessions.find(s => s.id === selectedSessionId) || null : null),
    [sessions, selectedSessionId],
  );

  const activeAccount = useMemo(
    () => (selectedAccountId && selectedAccountId !== 'all' ? accounts.find(a => a.id === selectedAccountId) || null : null),
    [accounts, selectedAccountId],
  );

  const value = useMemo(
    () => ({
      sessions,
      selectedSessionId: selectedSessionId || 'all',
      activeSession,
      setSelectedSessionId,
      accounts,
      selectedAccountId: selectedAccountId || 'all',
      activeAccount,
      loading,
      setSelectedAccountId,
      refreshAccounts,
      setDefaultAccount,
    }),
    [
      sessions,
      selectedSessionId,
      activeSession,
      setSelectedSessionId,
      accounts,
      selectedAccountId,
      activeAccount,
      loading,
      setSelectedAccountId,
      refreshAccounts,
      setDefaultAccount,
    ],
  );

  return <WhatsAppAccountContext.Provider value={value}>{children}</WhatsAppAccountContext.Provider>;
}

export function useWhatsAppAccount() {
  const ctx = useContext(WhatsAppAccountContext);
  if (!ctx) {
    return {
      sessions: [],
      selectedSessionId: 'all',
      activeSession: null,
      setSelectedSessionId: () => undefined,
      accounts: [],
      selectedAccountId: 'all',
      activeAccount: null,
      loading: false,
      setSelectedAccountId: () => undefined,
      refreshAccounts: async () => undefined,
      setDefaultAccount: async () => undefined,
    } as WhatsAppAccountContextValue;
  }
  return ctx;
}
