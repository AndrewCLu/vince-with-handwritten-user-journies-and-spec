'use client';

import { useState, useEffect, useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { apiGet } from '@/lib/api';
import type { Permission } from '@spectra/shared';

interface PermissionsData {
  permissions: string[];
  employeeName: string;
  employeeId: number;
  isSupervisor: boolean;
  isWorkspaceOwner: boolean;
}

interface PermissionsContextValue {
  permissions: string[];
  employeeName: string;
  employeeId: number;
  isSupervisor: boolean;
  isWorkspaceOwner: boolean;
  loading: boolean;
  hasPermission: (permission: Permission) => boolean;
  hasAnyPermission: (permissions: Permission[]) => boolean;
  hasAllPermissions: (permissions: Permission[]) => boolean;
  refetch: () => Promise<void>;
}

// Module-level store to avoid Context.Provider JSX typing issues with React 19
let permissionsValue: PermissionsContextValue | null = null;
const listeners = new Set<() => void>();

function setPermissionsValue(val: PermissionsContextValue) {
  permissionsValue = val;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return permissionsValue;
}

export function PermissionsProvider({
  children,
  sessionActive,
}: {
  children: ReactNode;
  sessionActive: boolean;
}) {
  const [data, setData] = useState<PermissionsData>({
    permissions: [],
    employeeName: '',
    employeeId: 0,
    isSupervisor: false,
    isWorkspaceOwner: false,
  });
  const [loading, setLoading] = useState(true);

  const fetchPermissions = useCallback(async () => {
    try {
      const res = await apiGet<{ data: PermissionsData }>('/api/employees/me/permissions');
      setData(res.data);
    } catch {
      setData({
        permissions: [],
        employeeName: '',
        employeeId: 0,
        isSupervisor: false,
        isWorkspaceOwner: false,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionActive) {
      fetchPermissions();
    }
  }, [sessionActive, fetchPermissions]);

  const hasPermission = useCallback(
    (permission: Permission) => data.permissions.includes(permission),
    [data.permissions],
  );

  const hasAnyPermission = useCallback(
    (perms: Permission[]) => perms.some((p) => data.permissions.includes(p)),
    [data.permissions],
  );

  const hasAllPermissions = useCallback(
    (perms: Permission[]) => perms.every((p) => data.permissions.includes(p)),
    [data.permissions],
  );

  useEffect(() => {
    setPermissionsValue({
      ...data,
      loading,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      refetch: fetchPermissions,
    });
  }, [data, loading, hasPermission, hasAnyPermission, hasAllPermissions, fetchPermissions]);

  return <>{children}</>;
}

export function usePermissions(): PermissionsContextValue {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!value) {
    // Return safe defaults during initial render before provider mounts
    return {
      permissions: [],
      employeeName: '',
      employeeId: 0,
      isSupervisor: false,
      isWorkspaceOwner: false,
      loading: true,
      hasPermission: () => false,
      hasAnyPermission: () => false,
      hasAllPermissions: () => false,
      refetch: async () => {},
    };
  }
  return value;
}
