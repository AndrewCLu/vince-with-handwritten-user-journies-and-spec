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
import type { DailyLogResponse, ApiSuccessResponse } from '@spectra/shared';
import { WeekdayLabels, type WeekdayType } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

export default function DailyLogsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const [logs, setLogs] = useState<DailyLogResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    try {
      setError(null);
      const result = await api.get<ApiSuccessResponse<DailyLogResponse[]>>('/api/daily-logs');
      setLogs(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load daily logs';
      setError(message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchLogs().finally(() => setLoading(false));
    }, [fetchLogs]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchLogs();
    setRefreshing(false);
  }, [fetchLogs]);

  if (loading) {
    return <LoadingSpinner message="Loading daily logs..." />;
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
          data={logs}
          keyExtractor={(item) => item.id}
          contentContainerClassName={`px-4 py-3 ${logs.length === 0 ? 'flex-1' : ''}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons name="clipboard-outline" size={48} color={colors.border} />
              <Text className="text-text-secondary text-base mt-3">No daily logs yet</Text>
              <Button
                variant="outline"
                onPress={() => router.push('/(app)/daily-log-entry')}
                className="mt-4"
              >
                Create First Daily Log
              </Button>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/(app)/daily-log-entry',
                  params: { id: item.id },
                })
              }
              className="mb-3 flex-1"
            >
              <Card>
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 mr-3">
                    <Text className="text-base font-semibold text-text-primary">
                      {item.projectJobNumber} - {item.projectName}
                    </Text>
                    <Text className="text-sm text-text-secondary mt-0.5">{item.employeeName}</Text>
                    <View className="flex-row items-center mt-2 gap-2 flex-wrap">
                      <Text className="text-xs text-text-secondary">
                        {new Date(item.date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </Text>
                      <Text className="text-xs text-text-secondary">
                        {WeekdayLabels[item.weekday as WeekdayType] ?? item.weekday}
                      </Text>
                    </View>
                  </View>
                  <View className="items-end gap-1">
                    {item.weather && <Badge variant="outline">{item.weather}</Badge>}
                    {item.pictureUrls.length > 0 && (
                      <View className="flex-row items-center gap-1">
                        <Ionicons name="camera-outline" size={12} color={colors.text.secondary} />
                        <Text className="text-xs text-text-secondary">
                          {item.pictureUrls.length}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                {item.notes && (
                  <Text
                    className="text-sm text-text-secondary mt-2 pt-2 border-t border-border"
                    numberOfLines={2}
                  >
                    {item.notes}
                  </Text>
                )}
                {item.subcontractors.length > 0 && (
                  <View className="flex-row items-center mt-2 gap-1">
                    <Ionicons name="business-outline" size={12} color={colors.text.secondary} />
                    <Text className="text-xs text-text-secondary">
                      {item.subcontractors.length} subcontractor
                      {item.subcontractors.length !== 1 ? 's' : ''}
                    </Text>
                  </View>
                )}
              </Card>
            </TouchableOpacity>
          )}
          numColumns={isTablet ? 2 : 1}
          columnWrapperClassName={isTablet ? 'gap-3' : undefined}
        />
      )}

      {/* Add button */}
      <View className="absolute bottom-6 right-6">
        <TouchableOpacity
          className="w-14 h-14 rounded-full bg-primary items-center justify-center shadow-lg"
          onPress={() => router.push('/(app)/daily-log-entry')}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
