import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { TmSheetResponse, ApiSuccessResponse } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

export default function TmScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  const [sheets, setSheets] = useState<TmSheetResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finalizingId, setFinalizingId] = useState<string | null>(null);

  const fetchSheets = useCallback(async () => {
    try {
      setError(null);
      const result = await api.get<ApiSuccessResponse<TmSheetResponse[]>>('/api/tm-sheets');
      setSheets(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load T&M sheets';
      setError(message);
    }
  }, []);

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

  async function handleFinalize(sheetId: string) {
    setFinalizingId(sheetId);
    try {
      await api.post(`/api/tm-sheets/${sheetId}/finalize`);
      await fetchSheets();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to finalize T&M sheet';
      Alert.alert('Error', message);
    } finally {
      setFinalizingId(null);
    }
  }

  if (loading) {
    return <LoadingSpinner message="Loading T&M sheets..." />;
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
          data={sheets}
          keyExtractor={(item) => item.id}
          contentContainerClassName={`px-4 py-3 ${sheets.length === 0 ? 'flex-1' : ''}`}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Ionicons name="document-text-outline" size={48} color={colors.border} />
              <Text className="text-text-secondary text-base mt-3">No T&M sheets yet</Text>
              <Button
                variant="outline"
                onPress={() => router.push('/(app)/tm-entry')}
                className="mt-4"
              >
                Create First T&M Sheet
              </Button>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/(app)/tm-entry',
                  params: { id: item.id },
                })
              }
              className="mb-3 flex-1"
            >
              <Card>
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 mr-3">
                    <View className="flex-row items-center gap-2">
                      <Badge>{`T&M #${item.tmNumber}`}</Badge>
                      {item.isDraft && <Badge variant="warning">Draft</Badge>}
                    </View>
                    <Text className="text-base font-semibold text-text-primary mt-2">
                      {item.projectJobNumber} - {item.projectName}
                    </Text>
                    {item.description && (
                      <Text className="text-sm text-text-secondary mt-1" numberOfLines={2}>
                        {item.description}
                      </Text>
                    )}
                  </View>
                  <View className="items-end">
                    <Text className="text-xs text-text-secondary">
                      {new Date(item.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </Text>
                  </View>
                </View>
                <View className="flex-row flex-wrap mt-3 pt-3 border-t border-border gap-4">
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="people-outline" size={14} color={colors.text.secondary} />
                    <Text className="text-xs text-text-secondary">
                      {item.employees.length} employees
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="construct-outline" size={14} color={colors.text.secondary} />
                    <Text className="text-xs text-text-secondary">
                      {item.equipment.length} equipment
                    </Text>
                  </View>
                  {item.materials.length > 0 && (
                    <View className="flex-row items-center gap-1">
                      <Ionicons name="cube-outline" size={14} color={colors.text.secondary} />
                      <Text className="text-xs text-text-secondary">
                        {item.materials.length} materials
                      </Text>
                    </View>
                  )}
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="business-outline" size={14} color={colors.text.secondary} />
                    <Text className="text-xs text-text-secondary">
                      {item.subcontractors.length} subs
                    </Text>
                  </View>
                </View>
                {item.isDraft && (
                  <View className="mt-3 pt-3 border-t border-border">
                    <Button
                      size="sm"
                      onPress={() => handleFinalize(item.id)}
                      loading={finalizingId === item.id}
                    >
                      Finalize & Send
                    </Button>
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
          onPress={() => router.push('/(app)/tm-entry')}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
