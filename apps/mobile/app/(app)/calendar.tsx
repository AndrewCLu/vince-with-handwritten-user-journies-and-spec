import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
  ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { CalendarEventResponse, ApiSuccessResponse } from '@spectra/shared';
import {
  CALENDAR_EVENT_CATEGORIES,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type CalendarEventCategory,
} from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Card } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { usePermissions } from '../../lib/permissions';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

export default function CalendarScreen() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission('calendar:edit');

  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [events, setEvents] = useState<CalendarEventResponse[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<Set<CalendarEventCategory>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<number | null>(today.getDate());

  const fetchEvents = useCallback(async () => {
    try {
      const result = await api.get<ApiSuccessResponse<CalendarEventResponse[]>>('/api/calendar', {
        month: currentMonth,
        year: currentYear,
      });
      setEvents(result.data);
    } catch {
      // Silently fail
    }
  }, [currentMonth, currentYear]);

  useFocusEffect(
    useCallback(() => {
      fetchEvents().finally(() => setLoading(false));
    }, [fetchEvents]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchEvents();
    setRefreshing(false);
  }, [fetchEvents]);

  function goToPrevMonth() {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
    setSelectedDate(null);
  }

  function goToNextMonth() {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
    setSelectedDate(null);
  }

  function toggleCategory(cat: CalendarEventCategory) {
    setHiddenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  }

  if (loading) {
    return <LoadingSpinner message="Loading calendar..." />;
  }

  // Filter events by visible categories
  const visibleEvents = events.filter((e) => !hiddenCategories.has(e.category));

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfWeek(currentYear, currentMonth);
  const isCurrentMonth =
    currentMonth === today.getMonth() + 1 && currentYear === today.getFullYear();

  // Build event lookup by day
  const eventsByDay = new Map<number, CalendarEventResponse[]>();
  for (const event of visibleEvents) {
    const start = new Date(event.startDate);
    const end = new Date(event.endDate);
    for (let d = 1; d <= daysInMonth; d++) {
      const dayStart = new Date(currentYear, currentMonth - 1, d);
      const dayEnd = new Date(currentYear, currentMonth - 1, d, 23, 59, 59);
      if (start <= dayEnd && end >= dayStart) {
        const existing = eventsByDay.get(d) || [];
        existing.push(event);
        eventsByDay.set(d, existing);
      }
    }
  }

  const selectedEvents = selectedDate ? eventsByDay.get(selectedDate) || [] : [];
  const cellSize = Math.floor((width - 32) / 7);

  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) calendarDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d);

  // Pad to fill complete rows
  while (calendarDays.length % 7 !== 0) calendarDays.push(null);

  const rows: (number | null)[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) {
    rows.push(calendarDays.slice(i, i + 7));
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
      {/* Month header */}
      <View className="px-4 py-3 bg-card border-b border-border flex-row items-center justify-between">
        <TouchableOpacity onPress={goToPrevMonth} className="p-2">
          <Ionicons name="chevron-back" size={24} color={colors.text.primary} />
        </TouchableOpacity>
        <Text className="text-lg font-semibold text-text-primary">
          {MONTH_NAMES[currentMonth - 1]} {currentYear}
        </Text>
        <View className="flex-row items-center gap-2">
          <TouchableOpacity onPress={goToNextMonth} className="p-2">
            <Ionicons name="chevron-forward" size={24} color={colors.text.primary} />
          </TouchableOpacity>
          {canEdit && (
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/(app)/calendar-event',
                  params: selectedDate
                    ? {
                        date: `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(selectedDate).padStart(2, '0')}`,
                      }
                    : {},
                })
              }
              className="p-2"
            >
              <Ionicons name="add-circle-outline" size={24} color={colors.primary.DEFAULT} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={selectedEvents}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={
          <View className="px-4 pt-3">
            {/* Category filters */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-3"
              contentContainerClassName="gap-2"
            >
              {CALENDAR_EVENT_CATEGORIES.map((cat) => {
                const isHidden = hiddenCategories.has(cat);
                const color = CATEGORY_COLORS[cat];
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => toggleCategory(cat)}
                    className="flex-row items-center px-3 py-1.5 rounded-full border"
                    style={{
                      borderColor: color,
                      backgroundColor: isHidden ? 'transparent' : color + '20',
                    }}
                  >
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: isHidden ? 'transparent' : color,
                        borderWidth: isHidden ? 2 : 0,
                        borderColor: color,
                        marginRight: 6,
                      }}
                    />
                    <Text
                      className="text-xs font-medium"
                      style={{
                        color: isHidden ? colors.text.secondary : colors.text.primary,
                        textDecorationLine: isHidden ? 'line-through' : 'none',
                      }}
                    >
                      {CATEGORY_LABELS[cat]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Day headers */}
            <View className="flex-row mb-1">
              {DAY_HEADERS.map((day) => (
                <View key={day} style={{ width: cellSize }} className="items-center py-1">
                  <Text className="text-xs font-medium text-text-secondary">{day}</Text>
                </View>
              ))}
            </View>

            {/* Calendar grid */}
            {rows.map((row, rowIdx) => (
              <View key={rowIdx} className="flex-row">
                {row.map((day, colIdx) => {
                  const dayEvents = day ? eventsByDay.get(day) || [] : [];
                  const hasEvents = dayEvents.length > 0;
                  const isToday = isCurrentMonth && day === today.getDate();
                  const isSelected = day === selectedDate;

                  // Get up to 3 unique event colors for the dot indicators
                  const dotColors = hasEvents
                    ? [...new Set(dayEvents.map((e) => e.categoryColor))].slice(0, 3)
                    : [];

                  return (
                    <TouchableOpacity
                      key={`${rowIdx}-${colIdx}`}
                      style={{ width: cellSize, height: cellSize }}
                      className="items-center justify-center"
                      onPress={() => day && setSelectedDate(day)}
                      disabled={!day}
                    >
                      {day && (
                        <>
                          <View
                            style={[
                              {
                                width: 32,
                                height: 32,
                                borderRadius: 16,
                                alignItems: 'center',
                                justifyContent: 'center',
                              },
                              isToday && { backgroundColor: colors.primary.DEFAULT },
                              isSelected &&
                                !isToday && { borderWidth: 2, borderColor: colors.primary.DEFAULT },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: isToday || isSelected ? '700' : '400',
                                color: isToday ? '#FFFFFF' : colors.text.primary,
                              }}
                            >
                              {day}
                            </Text>
                          </View>
                          {hasEvents && (
                            <View style={{ flexDirection: 'row', marginTop: 2, gap: 2 }}>
                              {dotColors.map((dotColor, i) => (
                                <View
                                  key={i}
                                  style={{
                                    width: 5,
                                    height: 5,
                                    borderRadius: 3,
                                    backgroundColor: dotColor,
                                  }}
                                />
                              ))}
                            </View>
                          )}
                        </>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}

            {/* Selected date header */}
            {selectedDate && (
              <Text className="text-base font-semibold text-text-primary mt-4 mb-2">
                {MONTH_NAMES[currentMonth - 1]} {selectedDate}, {currentYear}
              </Text>
            )}
          </View>
        }
        contentContainerClassName="pb-6"
        ListEmptyComponent={
          selectedDate ? (
            <View className="px-4">
              <Card>
                <Text className="text-text-secondary text-center">No events on this day</Text>
              </Card>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View className="px-4 mb-2">
            <TouchableOpacity
              activeOpacity={canEdit ? 0.7 : 1}
              onPress={() =>
                canEdit &&
                router.push({
                  pathname: '/(app)/calendar-event',
                  params: { eventId: item.id },
                })
              }
            >
              <Card>
                <View className="flex-row items-start justify-between">
                  <View className="flex-row items-start flex-1 gap-3">
                    <View
                      style={{
                        width: 4,
                        height: '100%',
                        minHeight: 40,
                        borderRadius: 2,
                        backgroundColor: item.categoryColor,
                        marginTop: 2,
                      }}
                    />
                    <View className="flex-1">
                      <Text className="text-base font-semibold text-text-primary">
                        {item.title}
                      </Text>
                      <Text className="text-xs text-text-muted mt-0.5">{item.categoryLabel}</Text>
                      <Text className="text-sm text-text-secondary mt-1">
                        {item.allDay
                          ? 'All Day'
                          : `${formatTime(item.startDate)} - ${formatTime(item.endDate)}`}
                      </Text>
                      {item.employeeName && (
                        <Text className="text-sm text-text-secondary mt-1">
                          {item.employeeName}
                        </Text>
                      )}
                      {item.notes && (
                        <Text className="text-sm text-text-muted mt-2">{item.notes}</Text>
                      )}
                    </View>
                  </View>
                  {canEdit && (
                    <Ionicons name="chevron-forward" size={20} color={colors.text.secondary} />
                  )}
                </View>
              </Card>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
