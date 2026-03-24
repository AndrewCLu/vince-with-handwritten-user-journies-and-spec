import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { MaterialEntryResponse, ApiSuccessResponse } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getExpenseStatus(entry: MaterialEntryResponse): {
  label: string;
  variant: 'default' | 'success' | 'warning';
} {
  if (entry.isApprovedByAccountsPayable) {
    return { label: 'Approved', variant: 'success' };
  }
  if (entry.isSentToAccountsPayable) {
    return { label: 'Pending Approval', variant: 'warning' };
  }
  if (entry.isDraft) {
    return { label: 'Draft', variant: 'default' };
  }
  return { label: 'Created', variant: 'default' };
}

export default function ExpensesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const [expenses, setExpenses] = useState<MaterialEntryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchExpenses = useCallback(async () => {
    try {
      setError(null);
      const result = await api.get<ApiSuccessResponse<MaterialEntryResponse[]>>(
        '/api/material-entries',
        {
          includeDrafts: true,
        },
      );
      setExpenses(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load expenses';
      setError(message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchExpenses().finally(() => setLoading(false));
    }, [fetchExpenses]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchExpenses();
    setRefreshing(false);
  }, [fetchExpenses]);

  if (loading) {
    return <LoadingSpinner message="Loading credit card expenses..." />;
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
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
          data={expenses}
          keyExtractor={(item) => item.id}
          contentContainerClassName={`px-4 py-3 ${expenses.length === 0 ? 'flex-1' : ''}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons name="receipt-outline" size={48} color={colors.border} />
              <Text className="text-text-secondary text-base mt-3">
                No credit card expenses yet
              </Text>
              <Button
                variant="outline"
                onPress={() => router.push('/(app)/expense-entry')}
                className="mt-4"
              >
                Add Your First Expense
              </Button>
            </View>
          }
          renderItem={({ item }) => {
            const status = getExpenseStatus(item);
            return (
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/(app)/expense-entry',
                    params: { id: item.id },
                  })
                }
                className="mb-3 flex-1"
              >
                <Card>
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 mr-3">
                      <Text className="text-base font-semibold text-text-primary">
                        {item.vendor}
                      </Text>
                      <Text className="text-sm text-text-secondary mt-0.5">
                        {item.projectJobNumber} - {item.projectName}
                      </Text>
                      <View className="flex-row items-center mt-2 gap-2">
                        <Text className="text-xs text-text-secondary">
                          {new Date(item.date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </Text>
                        {item.poNumber && (
                          <Text className="text-xs text-text-secondary">PO: {item.poNumber}</Text>
                        )}
                      </View>
                    </View>
                    <View className="items-end">
                      <Text className="text-lg font-bold text-text-primary">
                        {formatCurrency(item.amount)}
                      </Text>
                      <Badge variant={status.variant} className="mt-1">
                        {status.label}
                      </Badge>
                    </View>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          }}
          numColumns={isTablet ? 2 : 1}
          columnWrapperClassName={isTablet ? 'gap-3' : undefined}
        />
      )}

      {/* Add button */}
      <View className="absolute bottom-6 right-6">
        <TouchableOpacity
          className="w-14 h-14 rounded-full bg-primary items-center justify-center shadow-lg"
          onPress={() => router.push('/(app)/expense-entry')}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
