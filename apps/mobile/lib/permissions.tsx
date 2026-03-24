import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { api } from './api';
import type { ApiSuccessResponse, Permission } from '@spectra/shared';

interface PermissionsContextValue {
  permissions: Permission[];
  hasPermission: (perm: string) => boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

const PermissionsContext = createContext<PermissionsContextValue>({
  permissions: [],
  hasPermission: () => false,
  loading: true,
  refresh: async () => {},
});

export function usePermissions() {
  return useContext(PermissionsContext);
}

export function PermissionsProvider({ children }: { children: React.ReactNode }) {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const result = await api.get<
        ApiSuccessResponse<{ permissions: Permission[]; employeeName: string; employeeId: number }>
      >('/api/employees/me/permissions');
      setPermissions(result.data.permissions);
    } catch {
      // Silently fail — user may not have employee record
    } finally {
      setLoading(false);
    }
  }, []);

  const hasPermission = useCallback(
    (perm: string) => permissions.includes(perm as Permission),
    [permissions],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <PermissionsContext.Provider value={{ permissions, hasPermission, loading, refresh }}>
      {children}
    </PermissionsContext.Provider>
  );
}
