import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Switch,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { CalendarEventResponse, ApiSuccessResponse } from '@spectra/shared';
import {
  CALENDAR_EVENT_CATEGORIES,
  CATEGORY_LABELS,
  type CalendarEventCategory,
} from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const TABLET_BREAKPOINT = 768;

function formatDateForInput(isoString: string): string {
  const d = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function formatTimeForInput(isoString: string): string {
  const d = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const rawHours = parts.find((part) => part.type === 'hour')?.value ?? '00';
  const hours = rawHours === '24' ? '00' : rawHours;
  const minutes = parts.find((part) => part.type === 'minute')?.value ?? '00';
  return `${hours}:${minutes}`;
}

export default function CalendarEventScreen() {
  const router = useRouter();
  const { eventId, date } = useLocalSearchParams<{ eventId?: string; date?: string }>();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isEditing = !!eventId;

  const [loading, setLoading] = useState(!!eventId);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [startDate, setStartDate] = useState(date || '');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState(date || '');
  const [endTime, setEndTime] = useState('17:00');
  const [category, setCategory] = useState<CalendarEventCategory>('OTHER');
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});

  const categoryOptions = CALENDAR_EVENT_CATEGORIES.map((cat) => ({
    label: CATEGORY_LABELS[cat],
    value: cat,
  }));

  const fetchData = useCallback(async () => {
    if (!eventId) return;
    try {
      const eventRes = await api.get<ApiSuccessResponse<CalendarEventResponse>>(
        `/api/calendar/${eventId}`,
      );
      const event = eventRes.data;
      setTitle(event.title);
      setAllDay(event.allDay);
      setStartDate(formatDateForInput(event.startDate));
      setStartTime(formatTimeForInput(event.startDate));
      setEndDate(formatDateForInput(event.endDate));
      setEndTime(formatTimeForInput(event.endDate));
      setCategory(event.category);
      setNotes(event.notes || '');
    } catch {
      Alert.alert('Error', 'Failed to load event');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!title.trim()) newErrors.title = 'Title is required';
    if (!startDate) newErrors.startDate = 'Start date is required';
    if (!endDate) newErrors.endDate = 'End date is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;

    setSubmitting(true);
    try {
      const startDateTime = allDay ? `${startDate}T00:00:00` : `${startDate}T${startTime}:00`;
      const endDateTime = allDay ? `${endDate}T23:59:59` : `${endDate}T${endTime}:00`;

      const body = {
        title: title.trim(),
        startDate: startDateTime,
        endDate: endDateTime,
        allDay,
        category,
        notes: notes.trim() || null,
      };

      if (isEditing) {
        await api.patch(`/api/calendar/${eventId}`, body);
      } else {
        await api.post('/api/calendar', body);
      }

      router.navigate('/(app)/calendar');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save event';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    Alert.alert('Delete Event', 'Are you sure you want to delete this event?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/calendar/${eventId}`);
            router.navigate('/(app)/calendar');
          } catch {
            Alert.alert('Error', 'Failed to delete event');
          }
        },
      },
    ]);
  }

  if (loading) {
    return <LoadingSpinner message="Loading..." />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: isEditing ? 'Edit Event' : 'New Event',
          headerBackTitle: 'Back',
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.back()} className="mr-2">
              <Ionicons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          ),
        }}
      />
      <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1"
        >
          <ScrollView contentContainerClassName="px-4 py-6" keyboardShouldPersistTaps="handled">
            <View className={`${isTablet ? 'max-w-lg self-center w-full' : ''}`}>
              <View className="gap-5">
                <Input
                  label="Title"
                  placeholder="Event title"
                  value={title}
                  onChangeText={setTitle}
                  error={errors.title}
                />

                <Select
                  label="Category"
                  placeholder="Select category"
                  options={categoryOptions}
                  value={category}
                  onChange={(v) => setCategory(v as CalendarEventCategory)}
                />

                <Card>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-base font-medium text-text-primary">All Day</Text>
                    <Switch
                      value={allDay}
                      onValueChange={setAllDay}
                      trackColor={{ false: colors.border, true: colors.primary[200] }}
                      thumbColor={allDay ? colors.primary.DEFAULT : '#F4F3F4'}
                    />
                  </View>
                </Card>

                <Input
                  label="Start Date"
                  placeholder="YYYY-MM-DD"
                  value={startDate}
                  onChangeText={setStartDate}
                  error={errors.startDate}
                />

                {!allDay && (
                  <Input
                    label="Start Time"
                    placeholder="HH:MM (e.g. 09:00)"
                    value={startTime}
                    onChangeText={setStartTime}
                  />
                )}

                <Input
                  label="End Date"
                  placeholder="YYYY-MM-DD"
                  value={endDate}
                  onChangeText={setEndDate}
                  error={errors.endDate}
                />

                {!allDay && (
                  <Input
                    label="End Time"
                    placeholder="HH:MM (e.g. 17:00)"
                    value={endTime}
                    onChangeText={setEndTime}
                  />
                )}

                <Input
                  label="Notes (optional)"
                  placeholder="Additional details"
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                />

                <Button onPress={handleSubmit} loading={submitting} className="mt-2">
                  {isEditing ? 'Update Event' : 'Create Event'}
                </Button>

                {isEditing && (
                  <Button variant="outline" onPress={handleDelete} className="mt-1">
                    <Text className="text-destructive font-semibold">Delete Event</Text>
                  </Button>
                )}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}
