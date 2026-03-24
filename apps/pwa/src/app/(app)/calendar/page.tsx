'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { PERMISSIONS, type CalendarEventResponse, type ApiSuccessResponse } from '@spectra/shared';
import {
  CALENDAR_EVENT_CATEGORIES,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  type CalendarEventCategory,
} from '@spectra/shared';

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

const DAY_HEADERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

/** Convert an ISO date string to YYYY-MM-DD in Eastern time */
function formatDateForCalendar(isoString: string): string {
  const d = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

export default function CalendarPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [events, setEvents] = useState<CalendarEventResponse[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<Set<CalendarEventCategory>>(new Set());
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<number | null>(today.getDate());
  const [showFilters, setShowFilters] = useState(false);

  const canEdit = isWorkspaceOwner || hasPermission(PERMISSIONS.CALENDAR_CREATE_EDIT);

  const fetchEvents = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<CalendarEventResponse[]>>('/api/calendar', {
        month: currentMonth,
        year: currentYear,
      });
      setEvents(res.data);
    } catch {
      addToast('error', 'Failed to load calendar events');
    } finally {
      setLoading(false);
    }
  }, [currentMonth, currentYear, addToast]);

  useEffect(() => {
    if (!permLoading) fetchEvents();
  }, [fetchEvents, permLoading]);

  const visibleEvents = events.filter((e) => !hiddenCategories.has(e.category));

  function toggleCategory(cat: CalendarEventCategory) {
    setHiddenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }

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

  function goToToday() {
    const now = new Date();
    setCurrentMonth(now.getMonth() + 1);
    setCurrentYear(now.getFullYear());
    setSelectedDate(now.getDate());
  }

  if (loading || permLoading) return <PageLoading />;

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfWeek(currentYear, currentMonth);
  const isCurrentMonth =
    currentMonth === today.getMonth() + 1 && currentYear === today.getFullYear();

  // Build event lookup by day. All-day events use UTC date directly (no timezone
  // conversion) to avoid date-shifting bugs. Timed events convert UTC→ET.
  const eventsByDay = new Map<number, CalendarEventResponse[]>();
  for (const event of visibleEvents) {
    const startStr = event.allDay
      ? event.startDate.slice(0, 10)
      : formatDateForCalendar(event.startDate);
    const endStr = event.allDay ? event.endDate.slice(0, 10) : formatDateForCalendar(event.endDate);
    for (let d = 1; d <= daysInMonth; d++) {
      const dayStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (dayStr >= startStr && dayStr <= endStr) {
        const existing = eventsByDay.get(d) || [];
        existing.push(event);
        eventsByDay.set(d, existing);
      }
    }
  }

  const selectedEvents = selectedDate ? eventsByDay.get(selectedDate) || [] : [];

  return (
    <div>
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Calendar</h1>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowFilters(!showFilters)}>
            Filter
          </Button>
          {canEdit && (
            <Button size="sm" onClick={() => router.push('/calendar/new')}>
              + New
            </Button>
          )}
        </div>
      </div>

      {/* Category filters */}
      {showFilters && (
        <Card padding="sm" className="mb-3">
          <div className="flex flex-wrap gap-2">
            {CALENDAR_EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => toggleCategory(cat)}
                className="flex items-center gap-1.5 text-xs text-text-primary px-2 py-1 rounded-full border border-border"
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm flex-shrink-0"
                  style={{
                    backgroundColor: hiddenCategories.has(cat)
                      ? 'transparent'
                      : CATEGORY_COLORS[cat],
                    border: `2px solid ${CATEGORY_COLORS[cat]}`,
                  }}
                />
                <span
                  className={hiddenCategories.has(cat) ? 'line-through text-text-secondary' : ''}
                >
                  {CATEGORY_LABELS[cat]}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Month navigation */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={goToPrevMonth}
          className="rounded-lg p-2 text-text-secondary active:bg-sidebar min-h-[44px]"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold text-text-primary">
            {MONTH_NAMES[currentMonth - 1]} {currentYear}
          </h2>
          {!isCurrentMonth && (
            <button
              onClick={goToToday}
              className="rounded-md border border-border px-2 py-1 text-xs text-text-secondary active:bg-sidebar min-h-[28px]"
            >
              Today
            </button>
          )}
        </div>
        <button
          onClick={goToNextMonth}
          className="rounded-lg p-2 text-text-secondary active:bg-sidebar min-h-[44px]"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Calendar grid */}
      <Card padding="sm" className="mb-3">
        {/* Day headers */}
        <div className="grid grid-cols-7 mb-1">
          {DAY_HEADERS.map((day, i) => (
            <div key={i} className="py-1 text-center text-xs font-medium text-text-secondary">
              {day}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7 gap-px">
          {/* Empty cells */}
          {Array.from({ length: firstDay }).map((_, i) => (
            <div key={`empty-${i}`} className="aspect-square" />
          ))}

          {/* Days */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const isToday = isCurrentMonth && day === today.getDate();
            const isSelected = selectedDate === day;
            const dayEvents = eventsByDay.get(day) || [];

            return (
              <button
                key={day}
                onClick={() => setSelectedDate(day)}
                className={cn(
                  'aspect-square flex flex-col items-center justify-start p-0.5 rounded-lg transition-colors',
                  isSelected && 'bg-primary/10',
                )}
              >
                <span
                  className={cn(
                    'inline-flex h-7 w-7 items-center justify-center rounded-full text-xs',
                    isToday ? 'bg-primary text-white font-bold' : 'text-text-primary',
                  )}
                >
                  {day}
                </span>
                {dayEvents.length > 0 && (
                  <div className="flex gap-0.5 mt-0.5">
                    {dayEvents.slice(0, 3).map((event, ei) => (
                      <span
                        key={ei}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: event.categoryColor }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Selected date events */}
      {selectedDate && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-text-primary">
            {MONTH_NAMES[currentMonth - 1]} {selectedDate}, {currentYear}
          </h3>
          {selectedEvents.length === 0 ? (
            <Card padding="sm">
              <p className="text-center text-text-secondary text-sm">
                No events on this day.
                {canEdit && (
                  <>
                    {' '}
                    <button
                      onClick={() => {
                        const dateStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(selectedDate).padStart(2, '0')}`;
                        router.push(`/calendar/new?date=${dateStr}`);
                      }}
                      className="text-primary"
                    >
                      Add one
                    </button>
                  </>
                )}
              </p>
            </Card>
          ) : (
            <div className="flex flex-col gap-2">
              {selectedEvents.map((event) => (
                <Card
                  key={event.id}
                  padding="sm"
                  className="active:bg-sidebar/50 cursor-pointer"
                  onClick={() => router.push(`/calendar/${event.id}`)}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="mt-1 inline-block h-3 w-3 rounded-sm flex-shrink-0"
                      style={{ backgroundColor: event.categoryColor }}
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-semibold text-text-primary">{event.title}</h4>
                      <p className="text-xs text-text-secondary">{event.categoryLabel}</p>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {event.allDay
                          ? 'All Day'
                          : `${formatTime(event.startDate)} - ${formatTime(event.endDate)}`}
                      </p>
                      {event.employeeName && (
                        <p className="text-xs text-text-secondary mt-0.5">{event.employeeName}</p>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
