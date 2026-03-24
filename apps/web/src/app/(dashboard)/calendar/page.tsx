'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Dialog } from '@/components/ui/dialog';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  type CalendarEventResponse,
  type ApiSuccessResponse,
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

interface EventFormData {
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  category: CalendarEventCategory;
  notes: string;
}

const emptyForm: EventFormData = {
  title: '',
  allDay: true,
  startDate: '',
  startTime: '09:00',
  endDate: '',
  endTime: '17:00',
  category: 'OTHER',
  notes: '',
};

const categoryOptions = CALENDAR_EVENT_CATEGORIES.map((cat) => ({
  value: cat,
  label: CATEGORY_LABELS[cat],
}));

export default function CalendarPage() {
  const { addToast } = useToast();
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [events, setEvents] = useState<CalendarEventResponse[]>([]);
  const [hiddenCategories, setHiddenCategories] = useState<Set<CalendarEventCategory>>(new Set());
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<number | null>(today.getDate());
  const {
    hasPermission: ctxHasPermission,
    isWorkspaceOwner,
    loading: permLoading,
  } = usePermissions();
  const canEdit = isWorkspaceOwner || ctxHasPermission(PERMISSIONS.CALENDAR_CREATE_EDIT);

  // Event dialog state
  const [showDialog, setShowDialog] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventResponse | null>(null);
  const [formData, setFormData] = useState<EventFormData>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation state
  const [deleteEventId, setDeleteEventId] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<CalendarEventResponse[]>>('/api/calendar', {
        month: currentMonth,
        year: currentYear,
      });
      setEvents(res.data);
    } catch {
      addToast('error', 'Failed to load calendar events');
    }
  }, [currentMonth, currentYear, addToast]);

  useEffect(() => {
    if (!permLoading) {
      setLoading(false);
    }
  }, [permLoading]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Filter events by visible categories
  const visibleEvents = events.filter((e) => !hiddenCategories.has(e.category));

  function toggleCategoryVisibility(category: CalendarEventCategory) {
    setHiddenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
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

  function openCreateDialog(day?: number) {
    const dateStr = day
      ? `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : '';
    setEditingEvent(null);
    setFormData({
      ...emptyForm,
      startDate: dateStr,
      endDate: dateStr,
    });
    setShowDialog(true);
  }

  function openEditDialog(event: CalendarEventResponse) {
    setEditingEvent(event);
    setFormData({
      title: event.title,
      allDay: event.allDay,
      startDate: event.allDay ? event.startDate.slice(0, 10) : formatDateForInput(event.startDate),
      startTime: formatTimeForInput(event.startDate),
      endDate: event.allDay ? event.endDate.slice(0, 10) : formatDateForInput(event.endDate),
      endTime: formatTimeForInput(event.endDate),
      category: event.category,
      notes: event.notes || '',
    });
    setShowDialog(true);
  }

  async function handleSubmit() {
    if (!formData.title.trim() || !formData.startDate || !formData.endDate) {
      addToast('error', 'Title, start date, and end date are required');
      return;
    }

    setSubmitting(true);
    try {
      const startDate = formData.allDay
        ? `${formData.startDate}T00:00:00`
        : `${formData.startDate}T${formData.startTime}:00`;
      const endDate = formData.allDay
        ? `${formData.endDate}T23:59:59`
        : `${formData.endDate}T${formData.endTime}:00`;

      const body = {
        title: formData.title.trim(),
        startDate,
        endDate,
        allDay: formData.allDay,
        category: formData.category,
        notes: formData.notes.trim() || null,
      };

      if (editingEvent) {
        await apiPatch(`/api/calendar/${editingEvent.id}`, body);
        addToast('success', 'Event updated');
      } else {
        await apiPost('/api/calendar', body);
        addToast('success', 'Event created');
      }

      setShowDialog(false);
      await fetchEvents();
    } catch {
      addToast('error', 'Failed to save event');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(eventId: string) {
    try {
      await apiDelete(`/api/calendar/${eventId}`);
      addToast('success', 'Event deleted');
      await fetchEvents();
    } catch {
      addToast('error', 'Failed to delete event');
    }
  }

  if (loading) return <PageLoading />;

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfWeek(currentYear, currentMonth);
  const isCurrentMonth =
    currentMonth === today.getMonth() + 1 && currentYear === today.getFullYear();

  // Build event lookup by day (using visible events only).
  // Compare dates as YYYY-MM-DD strings in Eastern time to avoid timezone mismatches
  // between browser-local Date objects and UTC-stored event dates.
  const eventsByDay = new Map<number, CalendarEventResponse[]>();
  for (const event of visibleEvents) {
    const startStr = event.allDay
      ? event.startDate.slice(0, 10)
      : formatDateForInput(event.startDate);
    const endStr = event.allDay ? event.endDate.slice(0, 10) : formatDateForInput(event.endDate);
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
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Calendar</h1>
          <p className="mt-1 text-text-secondary">Company events and schedule</p>
        </div>
        {canEdit && (
          <Button onClick={() => openCreateDialog()}>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            New Event
          </Button>
        )}
      </div>

      {/* Category filter chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {CALENDAR_EVENT_CATEGORIES.map((category) => {
          const isHidden = hiddenCategories.has(category);
          return (
            <Button
              key={category}
              variant="ghost"
              size="sm"
              className="gap-2 rounded-full border px-3 py-1"
              style={{
                borderColor: CATEGORY_COLORS[category],
                backgroundColor: isHidden ? 'transparent' : `${CATEGORY_COLORS[category]}15`,
              }}
              onClick={() => toggleCategoryVisibility(category)}
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-full flex-shrink-0"
                style={{
                  backgroundColor: isHidden ? 'transparent' : CATEGORY_COLORS[category],
                  border: `2px solid ${CATEGORY_COLORS[category]}`,
                }}
              />
              <span
                className={`text-xs font-medium ${isHidden ? 'text-text-secondary line-through' : 'text-text-primary'}`}
              >
                {CATEGORY_LABELS[category]}
              </span>
            </Button>
          );
        })}
      </div>

      {/* Month navigation */}
      <Card className="mb-4">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" className="p-2" onClick={goToPrevMonth}>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </Button>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-text-primary">
              {MONTH_NAMES[currentMonth - 1]} {currentYear}
            </h2>
            {!isCurrentMonth && (
              <Button variant="outline" size="sm" className="px-2 py-1 text-xs" onClick={goToToday}>
                Today
              </Button>
            )}
          </div>
          <Button variant="ghost" size="sm" className="p-2" onClick={goToNextMonth}>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Button>
        </div>
      </Card>

      {/* Calendar grid */}
      <Card className="mb-4">
        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-border">
          {DAY_HEADERS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-xs font-medium text-text-secondary uppercase"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {/* Empty cells before first day */}
          {Array.from({ length: firstDay }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[80px] border-b border-r border-border/50" />
          ))}

          {/* Days of the month */}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const isToday = isCurrentMonth && day === today.getDate();
            const isSelected = selectedDate === day;
            const dayEvents = eventsByDay.get(day) || [];

            return (
              <button
                key={day}
                onClick={() => setSelectedDate(day)}
                onDoubleClick={() => canEdit && openCreateDialog(day)}
                className={`min-h-[80px] border-b border-r border-border/50 p-1.5 text-left transition-colors hover:bg-primary/5
                  ${isSelected ? 'bg-primary/10' : ''}
                `}
              >
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm
                    ${isToday ? 'bg-primary text-white font-bold' : 'text-text-primary'}
                  `}
                >
                  {day}
                </span>
                {dayEvents.length > 0 && (
                  <div className="mt-1 flex flex-col gap-0.5">
                    {dayEvents.slice(0, 3).map((event) => (
                      <div
                        key={event.id}
                        className="truncate rounded px-1 py-0.5 text-[10px] font-medium text-white cursor-pointer hover:opacity-80"
                        style={{ backgroundColor: event.categoryColor }}
                        title={event.title}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDate(day);
                          if (canEdit) openEditDialog(event);
                        }}
                      >
                        {event.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <span className="text-[10px] text-text-secondary px-1">
                        +{dayEvents.length - 3} more
                      </span>
                    )}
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
          <h3 className="mb-3 text-lg font-semibold text-text-primary">
            {MONTH_NAMES[currentMonth - 1]} {selectedDate}, {currentYear}
          </h3>
          {selectedEvents.length === 0 ? (
            <Card>
              <p className="text-center text-text-secondary">
                No events on this day.{' '}
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-0 py-0 text-primary hover:underline"
                    onClick={() => openCreateDialog(selectedDate)}
                  >
                    Add one
                  </Button>
                )}
              </p>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {selectedEvents.map((event) => (
                <Card
                  key={event.id}
                  className={canEdit ? 'cursor-pointer hover:bg-sidebar/30 transition-colors' : ''}
                  onClick={() => canEdit && openEditDialog(event)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <span
                        className="mt-1 inline-block h-3 w-3 rounded-sm flex-shrink-0"
                        style={{ backgroundColor: event.categoryColor }}
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-text-primary">{event.title}</h4>
                        <div className="mt-0.5 flex items-center gap-2">
                          <Badge variant="secondary">{event.categoryLabel}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-text-secondary">
                          {event.allDay
                            ? 'All Day'
                            : `${formatTime(event.startDate)} - ${formatTime(event.endDate)}`}
                        </p>
                        {event.notes && (
                          <p className="mt-2 text-sm text-text-secondary">{event.notes}</p>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <div onClick={(e) => e.stopPropagation()}>
                        <ActionMenu
                          items={[
                            {
                              label: 'Edit',
                              onClick: () => openEditDialog(event),
                            },
                            {
                              label: 'Delete',
                              onClick: () => setDeleteEventId(event.id),
                              variant: 'danger',
                            },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Event dialog */}
      <Dialog
        open={showDialog}
        onClose={() => setShowDialog(false)}
        title={editingEvent ? 'Edit Event' : 'New Event'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Title"
            placeholder="Event title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />

          <Select
            label="Category"
            value={formData.category}
            onChange={(e) =>
              setFormData({ ...formData, category: e.target.value as CalendarEventCategory })
            }
            options={categoryOptions}
            required
          />

          <Checkbox
            id="allDay"
            checked={formData.allDay}
            onChange={(checked) => setFormData({ ...formData, allDay: checked })}
            label="All Day"
            size="sm"
          />

          <div className="grid grid-cols-2 gap-3">
            <DateInput
              label="Start Date"
              value={formData.startDate}
              onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
            />
            {!formData.allDay && (
              <Input
                label="Start Time"
                type="time"
                value={formData.startTime}
                onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
              />
            )}
            <DateInput
              label="End Date"
              value={formData.endDate}
              onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
            />
            {!formData.allDay && (
              <Input
                label="End Time"
                type="time"
                value={formData.endTime}
                onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
              />
            )}
          </div>

          <Textarea
            label="Notes (optional)"
            placeholder="Additional details"
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          />

          <div className="flex justify-between pt-2">
            {editingEvent ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => {
                  setShowDialog(false);
                  setDeleteEventId(editingEvent.id);
                }}
              >
                Delete
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setShowDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleSubmit} loading={submitting}>
                {editingEvent ? 'Update' : 'Create'}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Confirm delete event */}
      <ConfirmDialog
        open={deleteEventId !== null}
        onClose={() => setDeleteEventId(null)}
        onConfirm={async () => {
          if (deleteEventId) {
            await handleDelete(deleteEventId);
            setDeleteEventId(null);
          }
        }}
        title="Delete Event"
        message="Are you sure you want to delete this event? This action cannot be undone."
      />
    </div>
  );
}
