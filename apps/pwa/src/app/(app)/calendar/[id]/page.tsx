'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPatch, apiDelete } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';
import { PERMISSIONS, type CalendarEventResponse, type ApiSuccessResponse } from '@spectra/shared';
import {
  CALENDAR_EVENT_CATEGORIES,
  CATEGORY_LABELS,
  type CalendarEventCategory,
} from '@spectra/shared';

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

function formatTime(isoString: string): string {
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

export default function CalendarEventDetailPage() {
  const router = useRouter();
  const params = useParams();
  const eventId = params.id as string;
  const { addToast } = useToast();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();
  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<CalendarEventResponse | null>(null);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canEdit = isWorkspaceOwner || hasPermission(PERMISSIONS.CALENDAR_CREATE_EDIT);

  const [form, setForm] = useState({
    title: '',
    allDay: true,
    startDate: '',
    startTime: '09:00',
    endDate: '',
    endTime: '17:00',
    category: 'OTHER' as CalendarEventCategory,
    notes: '',
  });

  const fetchData = useCallback(async () => {
    try {
      const eventRes = await apiGet<ApiSuccessResponse<CalendarEventResponse>>(
        `/api/calendar/${eventId}`,
      );
      const evt = eventRes.data;
      setEvent(evt);
      setForm({
        title: evt.title,
        allDay: evt.allDay,
        startDate: evt.allDay ? evt.startDate.slice(0, 10) : formatDateForInput(evt.startDate),
        startTime: formatTimeForInput(evt.startDate),
        endDate: evt.allDay ? evt.endDate.slice(0, 10) : formatDateForInput(evt.endDate),
        endTime: formatTimeForInput(evt.endDate),
        category: evt.category,
        notes: evt.notes || '',
      });
    } catch {
      addToast('error', 'Failed to load event');
      router.push('/calendar');
    } finally {
      setLoading(false);
    }
  }, [eventId, addToast, router]);

  useEffect(() => {
    if (!permLoading) fetchData();
  }, [fetchData, permLoading]);

  async function handleUpdate() {
    if (!form.title.trim() || !form.startDate || !form.endDate) {
      addToast('error', 'Title, start date, and end date are required');
      return;
    }

    setSubmitting(true);
    try {
      const startDate = form.allDay
        ? `${form.startDate}T00:00:00`
        : `${form.startDate}T${form.startTime}:00`;
      const endDate = form.allDay
        ? `${form.endDate}T23:59:59`
        : `${form.endDate}T${form.endTime}:00`;

      await apiPatch(`/api/calendar/${eventId}`, {
        title: form.title.trim(),
        startDate,
        endDate,
        allDay: form.allDay,
        category: form.category,
        notes: form.notes.trim() || null,
      });
      addToast('success', 'Event updated');
      router.push('/calendar');
    } catch {
      addToast('error', 'Failed to update event');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    try {
      await apiDelete(`/api/calendar/${eventId}`);
      addToast('success', 'Event deleted');
      router.push('/calendar');
    } catch {
      addToast('error', 'Failed to delete event');
    }
  }

  if (loading || permLoading) return <PageLoading />;
  if (!event) return null;

  const categoryOptions = CALENDAR_EVENT_CATEGORIES.map((cat) => ({
    value: cat,
    label: CATEGORY_LABELS[cat],
  }));

  // Editing mode
  if (editing && canEdit) {
    return (
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-text-primary">Edit Event</h1>
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex flex-col gap-3">
              <Input
                label="Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <Select
                label="Category"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as CalendarEventCategory })
                }
                options={categoryOptions}
              />
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="allDay"
                  checked={form.allDay}
                  onChange={(e) => setForm({ ...form, allDay: e.target.checked })}
                  className="h-5 w-5 rounded border-border text-primary focus:ring-primary/30"
                />
                <label htmlFor="allDay" className="text-sm font-medium text-text-primary">
                  All Day
                </label>
              </div>
              <DateInput
                label="Start Date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
              {!form.allDay && (
                <Input
                  label="Start Time"
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                />
              )}
              <DateInput
                label="End Date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
              {!form.allDay && (
                <Input
                  label="End Time"
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                />
              )}
              <Textarea
                label="Notes (optional)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </Card>

          <div className="flex gap-3 pb-4">
            <Button variant="outline" className="flex-1" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleUpdate}>
              Save
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // View mode
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Event Details</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/calendar')}>
          Back
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        <Card>
          <div className="flex items-start gap-3">
            <span
              className="mt-1 inline-block h-4 w-4 rounded-sm flex-shrink-0"
              style={{ backgroundColor: event.categoryColor }}
            />
            <div className="flex-1">
              <h2 className="text-lg font-bold text-text-primary">{event.title}</h2>
              <p className="text-xs text-text-secondary mt-0.5">{event.categoryLabel}</p>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-text-secondary">Date</span>
              <span className="text-sm font-medium text-text-primary">
                {event.allDay
                  ? formatDate(event.startDate)
                  : `${formatDate(event.startDate)} ${formatTime(event.startDate)} - ${formatTime(event.endDate)}`}
              </span>
            </div>
            {event.allDay && event.startDate.slice(0, 10) !== event.endDate.slice(0, 10) && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">End Date</span>
                <span className="text-sm font-medium text-text-primary">
                  {formatDate(event.endDate)}
                </span>
              </div>
            )}
            {event.employeeName && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-text-secondary">Employee</span>
                <span className="text-sm font-medium text-text-primary">{event.employeeName}</span>
              </div>
            )}
            {event.notes && (
              <div className="border-t border-border pt-3 mt-1">
                <p className="text-sm text-text-secondary">Notes</p>
                <p className="text-sm text-text-primary mt-1">{event.notes}</p>
              </div>
            )}
          </div>
        </Card>

        {canEdit && (
          <div className="flex gap-3 pb-4">
            <Button variant="outline" className="flex-1" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="danger" className="flex-1" onClick={handleDelete}>
              Delete
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
