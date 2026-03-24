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
import type { TimeSheetSummary, ApiSuccessResponse } from '@spectra/shared';
import { TimeSheetStatusLabels } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

function getWeekMonday(baseDate: Date): Date {
  const d = new Date(baseDate);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusBadgeVariant(status: string): 'default' | 'success' | 'warning' | 'destructive' {
  if (status.includes('APPROVED')) return 'success';
  if (status === 'SUBMITTED') return 'warning';
  return 'default';
}

export default function TimeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const [sheets, setSheets] = useState<TimeSheetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [weekMonday, setWeekMonday] = useState<Date>(getWeekMonday(new Date()));

  const currentMonday = getWeekMonday(new Date());
  const isCurrentWeek = formatDateYMD(weekMonday) === formatDateYMD(currentMonday);

  const weekSunday = new Date(weekMonday);
  weekSunday.setDate(weekMonday.getDate() + 6);

  const weekLabel = `${weekMonday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${weekSunday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

  const fetchSheets = useCallback(async () => {
    try {
      setError(null);
      const weekStart = formatDateYMD(weekMonday);
      const result = await api.get<ApiSuccessResponse<TimeSheetSummary[]>>('/api/time-sheets', {
        weekStart,
      });
      setSheets(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load time sheets';
      setError(message);
    }
  }, [weekMonday]);

  useFocusEffect(
    useCallback(() => {
      fetchSheets().finally(() => setLoading(false));
    }, [fetchSheets]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchSheets();
    setRefreshing(false);
  }, [fetchSheets]);

  function navigateWeek(direction: -1 | 1) {
    if (direction === 1 && isCurrentWeek) return;
    setWeekMonday((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + direction * 7);
      return next;
    });
  }

  if (loading) {
    return <LoadingSpinner message="Loading time sheets..." />;
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
      {/* Week navigation */}
      <View className="bg-card border-b border-border">
        <View className="flex-row items-center justify-between px-4 py-3">
          <TouchableOpacity
            onPress={() => navigateWeek(-1)}
            className="p-2"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={20} color={colors.text.primary} />
          </TouchableOpacity>
          <Text className="text-sm font-semibold text-text-primary">{weekLabel}</Text>
          <TouchableOpacity
            onPress={() => navigateWeek(1)}
            className="p-2"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            disabled={isCurrentWeek}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={isCurrentWeek ? colors.text.muted : colors.text.primary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Sheet list */}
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
          data={sheets}
          keyExtractor={(item) => item.id}
          contentContainerClassName={`px-4 py-3 ${sheets.length === 0 ? 'flex-1' : ''}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons name="time-outline" size={48} color={colors.border} />
              <Text className="text-text-secondary text-base mt-3">
                No time sheets for this week
              </Text>
              <Text className="text-text-muted text-sm mt-1">Tap + to create a new time sheet</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/(app)/time-sheet',
                  params: { id: item.id },
                })
              }
              className="mb-3 flex-1"
            >
              <Card>
                <View className="flex-row items-start justify-between mb-2">
                  <Text className="text-base font-semibold text-text-primary">
                    Week of{' '}
                    {new Date(item.weekStartDate).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </Text>
                  <Badge variant={getStatusBadgeVariant(item.status)}>
                    {TimeSheetStatusLabels[item.status]}
                  </Badge>
                </View>

                {item.employees.length > 0 && (
                  <Text className="text-sm text-text-secondary" numberOfLines={1}>
                    {item.employees.join(', ')}
                  </Text>
                )}

                {item.projects.length > 0 && (
                  <Text className="text-sm text-text-secondary mt-0.5" numberOfLines={2}>
                    {item.projects.join(', ')}
                  </Text>
                )}

                <View className="flex-row items-center mt-3 pt-3 border-t border-border gap-4">
                  <Text className="text-xs text-text-secondary">
                    {item.entryCount} {item.entryCount === 1 ? 'entry' : 'entries'}
                  </Text>
                  <Text className="text-sm font-bold text-text-primary">
                    {item.totalHours}h total
                  </Text>
                </View>
              </Card>
            </TouchableOpacity>
          )}
          numColumns={isTablet ? 2 : 1}
          columnWrapperClassName={isTablet ? 'gap-3' : undefined}
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        className="absolute bottom-6 right-6 w-14 h-14 rounded-full bg-primary items-center justify-center shadow-lg"
        onPress={() =>
          router.push({
            pathname: '/(app)/time-sheet',
            params: { weekStart: formatDateYMD(weekMonday) },
          })
        }
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}
