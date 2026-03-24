import React, { useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { AlertResponse, ApiSuccessResponse } from '@spectra/shared';
import { AlertType } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { useAlertBadge } from '../../lib/alert-badge';

type TabValue = 'unread' | 'read' | 'archived';

function getAlertIcon(type: string): { name: keyof typeof Ionicons.glyphMap; color: string } {
  switch (type) {
    case AlertType.TIME_ENTRY_APPROVAL_REQUIRED:
      return { name: 'time-outline', color: colors.warning };
    case AlertType.EXPENSE_ENTRY_APPROVAL_REQUIRED:
      return { name: 'receipt-outline', color: colors.warning };
    case AlertType.VENDOR_INVOICE_DUE:
      return { name: 'alert-circle-outline', color: colors.destructive };
    case AlertType.NEW_CUSTOMER_CREATED:
      return { name: 'person-add-outline', color: colors.primary.DEFAULT };
    case AlertType.NEW_PROJECT_CREATED:
      return { name: 'folder-open-outline', color: colors.primary.DEFAULT };
    case AlertType.PROJECT_COMPLETED:
      return { name: 'checkmark-done-outline', color: colors.primary.DEFAULT };
    case AlertType.REMINDER_DUE:
      return { name: 'alarm-outline', color: colors.warning };
    case AlertType.PENCIL_COPY_DUE:
      return { name: 'document-outline', color: colors.warning };
    case AlertType.FINAL_INVOICE_DUE:
      return { name: 'cash-outline', color: colors.destructive };
    case AlertType.RECURRING_BILLING_REMINDER:
      return { name: 'repeat-outline', color: colors.primary.DEFAULT };
    default:
      return { name: 'notifications-outline', color: colors.text.secondary };
  }
}

function getRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function AlertsScreen() {
  const router = useRouter();
  const { refresh: refreshBadge, setCount, decrement } = useAlertBadge();

  const [activeTab, setActiveTab] = useState<TabValue>('unread');
  const [alerts, setAlerts] = useState<AlertResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAlerts = useCallback(
    async (tab: TabValue) => {
      try {
        setError(null);
        const result = await api.get<ApiSuccessResponse<AlertResponse[]>>(
          `/api/alerts?folder=${tab}`,
        );
        setAlerts(result.data);
        if (tab === 'unread') {
          setCount(result.data.length);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load alerts';
        setError(message);
      }
    },
    [setCount],
  );

  useFocusEffect(
    useCallback(() => {
      fetchAlerts(activeTab).finally(() => setLoading(false));
    }, [fetchAlerts, activeTab]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAlerts(activeTab);
    setRefreshing(false);
  }, [fetchAlerts, activeTab]);

  function switchTab(tab: TabValue) {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setLoading(true);
    fetchAlerts(tab).finally(() => setLoading(false));
  }

  async function markReadAlert(alertId: string) {
    // Optimistically remove from unread list
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    decrement(1);

    try {
      await api.post(`/api/alerts/${alertId}/read`);
    } catch {
      // Revert on failure
      fetchAlerts(activeTab);
      refreshBadge();
    }
  }

  async function archiveAlert(alertId: string) {
    // Optimistically remove from read list
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));

    try {
      await api.post(`/api/alerts/${alertId}/archive`);
    } catch {
      // Revert on failure
      fetchAlerts(activeTab);
    }
  }

  async function unarchiveAlert(alertId: string) {
    // Optimistically remove from archived list
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));

    try {
      await api.post(`/api/alerts/${alertId}/unarchive`);
    } catch {
      // Revert on failure
      fetchAlerts(activeTab);
    }
  }

  function handleAlertPress(alert: AlertResponse) {
    if (alert.linkUrl) {
      router.push(alert.linkUrl as any);
    }
  }

  if (loading) {
    return <LoadingSpinner message="Loading alerts..." />;
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
      {/* Tab toggle */}
      <View className="px-4 pt-3 pb-2 bg-card border-b border-border">
        <View className="flex-row bg-background rounded-lg p-1">
          <TouchableOpacity
            onPress={() => switchTab('unread')}
            className={`flex-1 py-2 rounded-md items-center ${activeTab === 'unread' ? 'bg-primary' : ''}`}
            activeOpacity={0.7}
          >
            <Text
              className={`text-sm font-semibold ${activeTab === 'unread' ? 'text-white' : 'text-text-secondary'}`}
            >
              Unread
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => switchTab('read')}
            className={`flex-1 py-2 rounded-md items-center ${activeTab === 'read' ? 'bg-primary' : ''}`}
            activeOpacity={0.7}
          >
            <Text
              className={`text-sm font-semibold ${activeTab === 'read' ? 'text-white' : 'text-text-secondary'}`}
            >
              Read
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => switchTab('archived')}
            className={`flex-1 py-2 rounded-md items-center ${activeTab === 'archived' ? 'bg-primary' : ''}`}
            activeOpacity={0.7}
          >
            <Text
              className={`text-sm font-semibold ${activeTab === 'archived' ? 'text-white' : 'text-text-secondary'}`}
            >
              Archived
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {error ? (
        <View className="flex-1 items-center justify-center px-6">
          <Ionicons name="alert-circle-outline" size={48} color={colors.destructive} />
          <Text className="text-text-secondary text-base mt-3 text-center">{error}</Text>
          <Button variant="outline" onPress={onRefresh} className="mt-4">
            Try Again
          </Button>
        </View>
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item) => item.id}
          contentContainerClassName={`px-4 py-3 ${alerts.length === 0 ? 'flex-1' : ''}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons
                name={
                  activeTab === 'unread'
                    ? 'notifications-off-outline'
                    : activeTab === 'read'
                      ? 'mail-open-outline'
                      : 'archive-outline'
                }
                size={48}
                color={colors.border}
              />
              <Text className="text-text-secondary text-base mt-3">
                {activeTab === 'unread'
                  ? 'No unread alerts'
                  : activeTab === 'read'
                    ? 'No read alerts'
                    : 'No archived alerts'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const icon = getAlertIcon(item.type);
            return (
              <TouchableOpacity
                onPress={() => handleAlertPress(item)}
                className="mb-2"
                activeOpacity={0.7}
                disabled={!item.linkUrl}
              >
                <Card className={`${activeTab === 'unread' ? 'border-l-4 border-l-primary' : ''}`}>
                  <View className="flex-row items-start gap-3">
                    <View className="w-10 h-10 rounded-full bg-background items-center justify-center mt-0.5">
                      <Ionicons name={icon.name} size={20} color={icon.color} />
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-start justify-between">
                        <Text className="text-base font-semibold text-text-primary flex-1 mr-2">
                          {item.title}
                        </Text>
                        <Text className="text-xs text-text-secondary">
                          {getRelativeTime(item.createdAt)}
                        </Text>
                      </View>
                      <Text className="text-sm text-text-secondary mt-1 leading-5">
                        {item.message}
                      </Text>
                      {/* Action buttons */}
                      <View className="flex-row items-center gap-3 mt-3">
                        {activeTab === 'unread' && (
                          <TouchableOpacity
                            onPress={() => markReadAlert(item.id)}
                            className="flex-row items-center gap-1 py-1 px-2 rounded bg-background"
                            activeOpacity={0.6}
                          >
                            <Ionicons
                              name="mail-open-outline"
                              size={14}
                              color={colors.text.secondary}
                            />
                            <Text className="text-xs text-text-secondary font-medium">
                              Mark Read
                            </Text>
                          </TouchableOpacity>
                        )}
                        {activeTab === 'read' && (
                          <TouchableOpacity
                            onPress={() => archiveAlert(item.id)}
                            className="flex-row items-center gap-1 py-1 px-2 rounded bg-background"
                            activeOpacity={0.6}
                          >
                            <Ionicons
                              name="archive-outline"
                              size={14}
                              color={colors.text.secondary}
                            />
                            <Text className="text-xs text-text-secondary font-medium">Archive</Text>
                          </TouchableOpacity>
                        )}
                        {activeTab === 'archived' && (
                          <TouchableOpacity
                            onPress={() => unarchiveAlert(item.id)}
                            className="flex-row items-center gap-1 py-1 px-2 rounded bg-background"
                            activeOpacity={0.6}
                          >
                            <Ionicons
                              name="arrow-undo-outline"
                              size={14}
                              color={colors.primary.DEFAULT}
                            />
                            <Text
                              className="text-xs font-medium"
                              style={{ color: colors.primary.DEFAULT }}
                            >
                              Unarchive
                            </Text>
                          </TouchableOpacity>
                        )}
                        {item.linkUrl && (
                          <View className="flex-row items-center gap-1 ml-auto">
                            <Ionicons name="open-outline" size={12} color={colors.text.muted} />
                            <Text className="text-xs text-text-muted">Tap to open</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
