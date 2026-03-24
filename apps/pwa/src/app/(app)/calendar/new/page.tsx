'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import {
  CALENDAR_EVENT_CATEGORIES,
  CATEGORY_LABELS,
  type CalendarEventCategory,
} from '@spectra/shared';

export default function NewCalendarEventPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillDate = searchParams.get('date') || '';
  const { addToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    title: '',
    allDay: true,
    startDate: prefillDate,
    startTime: '09:00',
    endDate: prefillDate,
    endTime: '17:00',
    category: 'OTHER' as CalendarEventCategory,
    notes: '',
  });

  const categoryOptions = CALENDAR_EVENT_CATEGORIES.map((cat) => ({
    value: cat,
    label: CATEGORY_LABELS[cat],
  }));

  async function handleSubmit() {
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

      await apiPost('/api/calendar', {
        title: form.title.trim(),
        startDate,
        endDate,
        allDay: form.allDay,
        category: form.category,
        notes: form.notes.trim() || null,
      });
      addToast('success', 'Event created');
      router.push('/calendar');
    } catch {
      addToast('error', 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">New Event</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/calendar')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex flex-col gap-3">
            <Input
              label="Title"
              placeholder="Event title"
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
              placeholder="Additional details"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </Card>

        <div className="flex gap-3 pb-4">
          <Button variant="outline" className="flex-1" onClick={() => router.push('/calendar')}>
            Cancel
          </Button>
          <Button className="flex-1" loading={submitting} onClick={handleSubmit}>
            Create
          </Button>
        </div>
      </div>
    </div>
  );
}
