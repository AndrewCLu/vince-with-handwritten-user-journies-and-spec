import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { api } from './api';
import type { ApiSuccessResponse, ApprovalCountResponse } from '@spectra/shared';

interface AlertBadgeContextValue {
  unreadCount: number;
  approvalCount: number;
  refresh: () => Promise<void>;
  decrement: (by?: number) => void;
  setCount: (count: number) => void;
  decrementApprovals: (by?: number) => void;
}

const AlertBadgeContext = createContext<AlertBadgeContextValue>({
  unreadCount: 0,
  approvalCount: 0,
  refresh: async () => {},
  decrement: () => {},
  setCount: () => {},
  decrementApprovals: () => {},
});

export function useAlertBadge() {
  return useContext(AlertBadgeContext);
}

export function AlertBadgeProvider({ children }: { children: React.ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [approvalCount, setApprovalCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [alertResult, approvalResult] = await Promise.all([
        api.get<ApiSuccessResponse<{ count: number }>>('/api/alerts/unread-count'),
        api.get<ApiSuccessResponse<ApprovalCountResponse>>('/api/approvals/pending-count'),
      ]);
      setUnreadCount(alertResult.data.count);
      setApprovalCount(approvalResult.data.pendingCount);
    } catch {
      // Silently fail
    }
  }, []);

  const decrement = useCallback((by = 1) => {
    setUnreadCount((prev) => Math.max(0, prev - by));
  }, []);

  const setCount = useCallback((count: number) => {
    setUnreadCount(count);
  }, []);

  const decrementApprovals = useCallback((by = 1) => {
    setApprovalCount((prev) => Math.max(0, prev - by));
  }, []);

  // Fetch on mount and poll every 60s
  useEffect(() => {
    refresh();
    intervalRef.current = setInterval(refresh, 60_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [refresh]);

  // Refresh when app comes to foreground
  useEffect(() => {
    const handleAppState = (state: AppStateStatus) => {
      if (state === 'active') refresh();
    };
    const subscription = AppState.addEventListener('change', handleAppState);
    return () => subscription.remove();
  }, [refresh]);

  return (
    <AlertBadgeContext.Provider
      value={{ unreadCount, approvalCount, refresh, decrement, setCount, decrementApprovals }}
    >
      {children}
    </AlertBadgeContext.Provider>
  );
}
