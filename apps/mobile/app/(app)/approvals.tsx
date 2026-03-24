import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { TimeSheetSummary, MaterialEntryResponse, ApiSuccessResponse } from '@spectra/shared';
import { TimeSheetStatusLabels } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

type ApprovalTab = 'time' | 'expenses';

const TABLET_BREAKPOINT = 768;

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getStatusBadgeVariant(status: string): 'default' | 'success' | 'warning' | 'destructive' {
  if (status.includes('APPROVED')) return 'success';
  if (status === 'SUBMITTED') return 'warning';
  return 'default';
}

export default function ApprovalsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const _isTablet = width >= TABLET_BREAKPOINT;

  const [approvalTab, setApprovalTab] = useState<ApprovalTab>('time');

  const [timeSheets, setTimeSheets] = useState<TimeSheetSummary[]>([]);
  const [expenses, setExpenses] = useState<MaterialEntryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [sheetsRes, expenseRes] = await Promise.all([
        api.get<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets/pending-approval'),
        api.get<ApiSuccessResponse<MaterialEntryResponse[]>>('/api/material-entries'),
      ]);

      setTimeSheets(sheetsRes.data);

      const pendingExpenses = expenseRes.data.filter(
        (e) => e.isSentToAccountsPayable && !e.isApprovedByAccountsPayable,
      );
      setExpenses(pendingExpenses);
    } catch {
      // Silently fail - user can pull to refresh
    }
  }, []);

  useEffect(() => {
    fetchData().finally(() => setLoading(false));
  }, [fetchData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  async function handleApproveSheet(sheetId: string) {
    setActionLoading(sheetId);
    try {
      await api.post(`/api/time-sheets/${sheetId}/approve`);
      setTimeSheets((prev) => prev.filter((s) => s.id !== sheetId));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to approve time sheet';
      Alert.alert('Error', message);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRejectSheet(sheetId: string) {
    setActionLoading(sheetId);
    try {
      await api.post(`/api/time-sheets/${sheetId}/reopen`);
      setTimeSheets((prev) => prev.filter((s) => s.id !== sheetId));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reject time sheet';
      Alert.alert('Error', message);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleApproveExpense(entryId: string) {
    setActionLoading(entryId);
    try {
      await api.post(`/api/material-entries/${entryId}/approve`);
      setExpenses((prev) => prev.filter((e) => e.id !== entryId));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to approve expense';
      Alert.alert('Error', message);
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return <LoadingSpinner message="Loading approvals..." />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Approvals',
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.back()} className="mr-2">
              <Ionicons name="arrow-back" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          ),
        }}
      />
      <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
        {/* Sub-tabs */}
        <View className="flex-row bg-card border-b border-border">
          <TouchableOpacity
            className={`flex-1 py-3 items-center border-b-2 ${
              approvalTab === 'time' ? 'border-primary' : 'border-transparent'
            }`}
            onPress={() => setApprovalTab('time')}
          >
            <Text
              className={`text-sm font-medium ${
                approvalTab === 'time' ? 'text-primary' : 'text-text-secondary'
              }`}
            >
              Time Sheets ({timeSheets.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`flex-1 py-3 items-center border-b-2 ${
              approvalTab === 'expenses' ? 'border-primary' : 'border-transparent'
            }`}
            onPress={() => setApprovalTab('expenses')}
          >
            <Text
              className={`text-sm font-medium ${
                approvalTab === 'expenses' ? 'text-primary' : 'text-text-secondary'
              }`}
            >
              Expenses ({expenses.length})
            </Text>
          </TouchableOpacity>
        </View>

        {approvalTab === 'time' ? (
          <FlatList
            data={timeSheets}
            keyExtractor={(item) => item.id}
            contentContainerClassName={`px-4 py-3 ${timeSheets.length === 0 ? 'flex-1' : ''}`}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center py-12">
                <Ionicons name="checkmark-circle-outline" size={48} color={colors.success} />
                <Text className="text-text-secondary text-base mt-3">
                  No pending time sheet approvals
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Card className="mb-3">
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/time-sheet',
                      params: { id: item.id, from: 'approvals' },
                    })
                  }
                >
                  <View className="flex-row items-start justify-between mb-2">
                    <View className="flex-1 mr-3">
                      <Text className="text-base font-semibold text-text-primary">
                        Week of{' '}
                        {new Date(item.weekStartDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </Text>
                      {item.employees.length > 0 && (
                        <Text className="text-sm text-text-secondary mt-0.5" numberOfLines={1}>
                          {item.employees.join(', ')}
                        </Text>
                      )}
                      {item.projects.length > 0 && (
                        <Text className="text-sm text-text-secondary mt-0.5" numberOfLines={2}>
                          {item.projects.join(', ')}
                        </Text>
                      )}
                    </View>
                    <View className="items-end">
                      <Text className="text-lg font-bold text-text-primary">
                        {item.totalHours}h
                      </Text>
                      <Badge variant={getStatusBadgeVariant(item.status)} className="mt-1">
                        {TimeSheetStatusLabels[item.status]}
                      </Badge>
                    </View>
                  </View>
                  <Text className="text-xs text-text-secondary mb-3">
                    {item.entryCount} {item.entryCount === 1 ? 'entry' : 'entries'}
                  </Text>
                </TouchableOpacity>
                <View className="flex-row gap-3 pt-3 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => handleRejectSheet(item.id)}
                    loading={actionLoading === item.id}
                    className="flex-1"
                  >
                    <Text className="text-destructive font-semibold text-sm">Reject</Text>
                  </Button>
                  <Button
                    size="sm"
                    onPress={() => handleApproveSheet(item.id)}
                    loading={actionLoading === item.id}
                    className="flex-1"
                  >
                    Approve
                  </Button>
                </View>
              </Card>
            )}
          />
        ) : (
          <FlatList
            data={expenses}
            keyExtractor={(item) => item.id}
            contentContainerClassName={`px-4 py-3 ${expenses.length === 0 ? 'flex-1' : ''}`}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center py-12">
                <Ionicons name="checkmark-circle-outline" size={48} color={colors.success} />
                <Text className="text-text-secondary text-base mt-3">
                  No pending expense approvals
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Card className="mb-3">
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/expense-entry',
                      params: { id: item.id, from: 'approvals' },
                    })
                  }
                >
                  <View className="flex-row items-start justify-between mb-2">
                    <View className="flex-1 mr-3">
                      <Text className="text-base font-semibold text-text-primary">
                        {item.vendor}
                      </Text>
                      <Text className="text-sm text-text-secondary mt-0.5">
                        {item.projectJobNumber} - {item.projectName}
                      </Text>
                      <Text className="text-xs text-text-secondary mt-1">
                        {item.employeeName} -{' '}
                        {new Date(item.date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text className="text-lg font-bold text-text-primary">
                      {formatCurrency(item.amount)}
                    </Text>
                  </View>
                </TouchableOpacity>
                <View className="flex-row gap-3 pt-3 border-t border-border">
                  <Button
                    size="sm"
                    onPress={() => handleApproveExpense(item.id)}
                    loading={actionLoading === item.id}
                    className="flex-1"
                  >
                    Approve
                  </Button>
                </View>
              </Card>
            )}
          />
        )}
      </SafeAreaView>
    </>
  );
}
