'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionMenu } from '@/components/ui/action-menu';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import type {
  CustomerListItem,
  CustomerDetailResponse,
  BillingEntryResponse,
  BillingEventItem,
  BillingEventsResponse,
  ApiSuccessResponse,
  BillingStageValue,
} from '@spectra/shared';
import { BillingStage } from '@spectra/shared';

type EventsPanelView = 'list' | 'calendar';

type View =
  | { level: 'customers' }
  | { level: 'projects'; customerId: number; customerName: string }
  | {
      level: 'detail';
      customerId: number;
      customerName: string;
      projectId: number;
      projectName: string;
      jobNumber: string;
    };

const emptyForm = {
  stage: BillingStage.PENCIL_COPY as BillingStageValue,
  amountBilled: '',
  dateBilled: '',
  amountReceived: '',
  dateReceived: '',
  quickbooksInvoiceNumber: '',
  notes: '',
};

const stageOptions = [
  { value: BillingStage.PENCIL_COPY, label: 'Pencil Copy' },
  { value: BillingStage.FINAL_INVOICE, label: 'Final Copy' },
];

const CALENDAR_DAY_HEADERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function getStageLabel(stage: BillingStageValue): string {
  return stage === BillingStage.PENCIL_COPY ? 'Pencil Copy' : 'Final Copy';
}

function getEventDateParts(iso: string): { year: number; month: number; day: number } {
  const d = new Date(iso);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
  };
}

function formatEventDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatEventDateWithYear(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getNextDueDateForDay(dayOfMonth: number): Date {
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const currentMonthLastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const currentMonthDay = Math.min(dayOfMonth, currentMonthLastDay);
  const currentMonthCandidate = new Date(today.getFullYear(), today.getMonth(), currentMonthDay);

  if (currentMonthCandidate >= todayMidnight) {
    return currentMonthCandidate;
  }

  const nextMonthFirst = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const nextMonthLastDay = new Date(
    nextMonthFirst.getFullYear(),
    nextMonthFirst.getMonth() + 1,
    0,
  ).getDate();
  const nextMonthDay = Math.min(dayOfMonth, nextMonthLastDay);

  return new Date(nextMonthFirst.getFullYear(), nextMonthFirst.getMonth(), nextMonthDay);
}

function getDateInputForDay(dayOfMonth: number | null | undefined): string {
  if (dayOfMonth == null) return '';
  return toDateInputValue(getNextDueDateForDay(dayOfMonth));
}

function formatDueDateFromDay(dayOfMonth: number): string {
  return getNextDueDateForDay(dayOfMonth).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getDayOfMonthFromDateInput(dateInput: string): number | null {
  if (!dateInput) return null;
  const parsed = new Date(`${dateInput}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.getDate();
}

function clampDayForMonth(year: number, month: number, dayOfMonth: number): number {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return Math.min(dayOfMonth, lastDay);
}

export default function AccountsReceivablePage() {
  const { addToast } = useToast();

  // Navigation
  const [view, setView] = useState<View>({ level: 'customers' });

  // Customer list
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [customersLoading, setCustomersLoading] = useState(true);

  // Customer detail (projects)
  const [customerDetail, setCustomerDetail] = useState<CustomerDetailResponse | null>(null);
  const [customerLoading, setCustomerLoading] = useState(false);

  // Project billing
  const [billingEntries, setBillingEntries] = useState<BillingEntryResponse[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBillingId, setEditingBillingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [deleteBillingId, setDeleteBillingId] = useState<string | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [form, setForm] = useState(emptyForm);

  // Billing schedule editor
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    isRecurringBilling: false,
    pencilCopyDueDate: '',
    finalInvoiceDueDate: '',
  });
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);

  // Billing events (right panel)
  const [billingEvents, setBillingEvents] = useState<BillingEventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsPanelView, setEventsPanelView] = useState<EventsPanelView>('list');
  const [eventsCalendarMonth, setEventsCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedEventsCalendarDay, setSelectedEventsCalendarDay] = useState<number | null>(null);

  const loadBillingEvents = useCallback(() => {
    setEventsLoading(true);
    apiGet<BillingEventsResponse>('/api/billing/events')
      .then((res) => setBillingEvents(res.events))
      .catch(() => setBillingEvents([]))
      .finally(() => setEventsLoading(false));
  }, []);

  // Load customers and events on mount
  useEffect(() => {
    apiGet<ApiSuccessResponse<CustomerListItem[]>>('/api/customers')
      .then((res) => setCustomers(res.data))
      .catch(() => addToast('error', 'Failed to load customers'))
      .finally(() => setCustomersLoading(false));
    loadBillingEvents();
  }, [addToast, loadBillingEvents]);

  function navigateToCustomer(customerId: number, customerName: string) {
    setView({ level: 'projects', customerId, customerName });
    setCustomerLoading(true);
    apiGet<ApiSuccessResponse<CustomerDetailResponse>>(`/api/customers/${customerId}`)
      .then((res) => setCustomerDetail(res.data))
      .catch(() => addToast('error', 'Failed to load customer'))
      .finally(() => setCustomerLoading(false));
  }

  function navigateToProject(
    customerId: number,
    customerName: string,
    projectId: number,
    projectName: string,
    jobNumber: string,
  ) {
    setView({ level: 'detail', customerId, customerName, projectId, projectName, jobNumber });
    loadBillingEntries(projectId);
  }

  // Navigate to a project from an event click — fetches customer detail if needed
  async function navigateToProjectFromEvent(event: BillingEventItem) {
    setView({
      level: 'detail',
      customerId: event.customerId,
      customerName: event.customerName,
      projectId: event.projectId,
      projectName: event.projectName,
      jobNumber: event.jobNumber,
    });
    loadBillingEntries(event.projectId);
    // Fetch customer detail so project-level data (recurring billing info) is available
    try {
      const res = await apiGet<ApiSuccessResponse<CustomerDetailResponse>>(
        `/api/customers/${event.customerId}`,
      );
      setCustomerDetail(res.data);
    } catch {
      // Non-critical — detail view still works without customerDetail for project metadata
    }
  }

  function loadBillingEntries(projectId: number) {
    setEntriesLoading(true);
    apiGet<ApiSuccessResponse<BillingEntryResponse[]>>('/api/billing', {
      projectId: String(projectId),
    })
      .then((res) => setBillingEntries(res.data))
      .catch(() => setBillingEntries([]))
      .finally(() => setEntriesLoading(false));
  }

  async function refreshEntries() {
    if (view.level !== 'detail') return;
    const res = await apiGet<ApiSuccessResponse<BillingEntryResponse[]>>('/api/billing', {
      projectId: String(view.projectId),
    });
    setBillingEntries(res.data);
  }

  async function handleSave() {
    if (view.level !== 'detail') return;
    setSubmitting(true);
    try {
      const payload = {
        projectId: view.projectId,
        stage: form.stage,
        amountBilled: parseFloat(form.amountBilled),
        dateBilled: form.dateBilled,
        amountReceived: form.amountReceived ? parseFloat(form.amountReceived) : null,
        dateReceived: form.dateReceived || null,
        quickbooksInvoiceNumber: form.quickbooksInvoiceNumber || null,
        notes: form.notes || null,
      };

      if (editingBillingId) {
        await apiPut(`/api/billing/${editingBillingId}`, payload);
        addToast('success', 'Billing entry updated');
      } else {
        await apiPost('/api/billing', payload);
        addToast('success', 'Billing entry created');
      }
      setDialogOpen(false);
      setEditingBillingId(null);
      setForm(emptyForm);
      await refreshEntries();
      loadBillingEvents();
    } catch {
      addToast(
        'error',
        editingBillingId ? 'Failed to update billing entry' : 'Failed to create billing entry',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openEditBilling(entry: BillingEntryResponse) {
    setEditingBillingId(entry.id);
    setForm({
      stage: entry.stage,
      amountBilled: String(entry.amountBilled),
      dateBilled: entry.dateBilled.split('T')[0],
      amountReceived: entry.amountReceived != null ? String(entry.amountReceived) : '',
      dateReceived: entry.dateReceived ? entry.dateReceived.split('T')[0] : '',
      quickbooksInvoiceNumber: entry.quickbooksInvoiceNumber || '',
      notes: entry.notes || '',
    });
    setDialogOpen(true);
  }

  async function handleDelete(billingId: string) {
    try {
      await apiDelete(`/api/billing/${billingId}`);
      addToast('success', 'Billing entry deleted');
      setBillingEntries((prev) => prev.filter((b) => b.id !== billingId));
      loadBillingEvents();
    } catch {
      addToast('error', 'Failed to delete billing entry');
    }
  }

  async function handlePromoteToFI(entry: BillingEntryResponse) {
    try {
      await apiPut(`/api/billing/${entry.id}`, { stage: BillingStage.FINAL_INVOICE });
      addToast('success', 'Marked as Final Copy');
      await refreshEntries();
      loadBillingEvents();
    } catch {
      addToast('error', 'Failed to mark as final copy');
    }
  }

  async function handleMarkComplete() {
    if (view.level !== 'detail') return;
    setStatusSubmitting(true);
    try {
      await apiPatch(`/api/projects/${view.projectId}/status`, { jobStatus: 'COMPLETED' });
      addToast('success', 'Project marked as complete');
      setConfirmCompleteOpen(false);
      const res = await apiGet<ApiSuccessResponse<CustomerDetailResponse>>(
        `/api/customers/${view.customerId}`,
      );
      setCustomerDetail(res.data);
      loadBillingEvents();
    } catch {
      addToast('error', 'Failed to mark project complete');
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function handleReopenProject() {
    if (view.level !== 'detail') return;
    setStatusSubmitting(true);
    try {
      await apiPatch(`/api/projects/${view.projectId}/status`, { jobStatus: 'ACTIVE' });
      addToast('success', 'Project reopened');
      const res = await apiGet<ApiSuccessResponse<CustomerDetailResponse>>(
        `/api/customers/${view.customerId}`,
      );
      setCustomerDetail(res.data);
      loadBillingEvents();
    } catch {
      addToast('error', 'Failed to reopen project');
    } finally {
      setStatusSubmitting(false);
    }
  }

  function openScheduleDialog() {
    if (view.level !== 'detail') return;
    const project = customerDetail?.projects.find((p) => p.id === view.projectId);
    setScheduleForm({
      isRecurringBilling: project?.isRecurringBilling ?? false,
      pencilCopyDueDate: getDateInputForDay(project?.pencilCopyMonthlyDate),
      finalInvoiceDueDate: getDateInputForDay(project?.invoiceMonthlyDate),
    });
    setScheduleDialogOpen(true);
  }

  async function handleSaveSchedule() {
    if (view.level !== 'detail') return;
    setScheduleSubmitting(true);
    try {
      const pcDate = getDayOfMonthFromDateInput(scheduleForm.pencilCopyDueDate);
      const fiDate = getDayOfMonthFromDateInput(scheduleForm.finalInvoiceDueDate);

      if (scheduleForm.isRecurringBilling && pcDate == null && fiDate == null) {
        addToast('error', 'Add at least one due date for recurring billing');
        return;
      }

      await apiPatch(`/api/projects/${view.projectId}/billing-schedule`, {
        isRecurringBilling: scheduleForm.isRecurringBilling,
        pencilCopyMonthlyDate: scheduleForm.isRecurringBilling ? pcDate : null,
        invoiceMonthlyDate: scheduleForm.isRecurringBilling ? fiDate : null,
      });

      // Refresh customer detail to pick up the changes
      const res = await apiGet<ApiSuccessResponse<CustomerDetailResponse>>(
        `/api/customers/${view.customerId}`,
      );
      setCustomerDetail(res.data);
      loadBillingEvents();
      setScheduleDialogOpen(false);
      addToast('success', 'Billing schedule updated');
    } catch {
      addToast('error', 'Failed to update billing schedule');
    } finally {
      setScheduleSubmitting(false);
    }
  }

  // --- Billing Events Panel (right side) ---
  function renderEventsPanel() {
    const selectedProject =
      view.level === 'detail'
        ? customerDetail?.projects.find((project) => project.id === view.projectId)
        : null;

    const scopedEvents =
      view.level === 'detail'
        ? billingEvents.filter((event) => event.projectId === view.projectId)
        : billingEvents;

    const calendarYear = eventsCalendarMonth.getFullYear();
    const calendarMonth = eventsCalendarMonth.getMonth();
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(calendarYear, calendarMonth, 1).getDay();

    const scheduleEventsForSelectedProject: BillingEventItem[] = [];
    if (view.level === 'detail' && selectedProject?.isRecurringBilling) {
      if (selectedProject.pencilCopyMonthlyDate != null) {
        const clampedDay = clampDayForMonth(
          calendarYear,
          calendarMonth,
          selectedProject.pencilCopyMonthlyDate,
        );
        const dueDate = new Date(Date.UTC(calendarYear, calendarMonth, clampedDay));
        const today = new Date();
        const localDueDate = new Date(calendarYear, calendarMonth, clampedDay);
        const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        scheduleEventsForSelectedProject.push({
          projectId: view.projectId,
          projectName: view.projectName,
          jobNumber: view.jobNumber,
          customerName: view.customerName,
          customerId: view.customerId,
          stage: BillingStage.PENCIL_COPY,
          dueDate: dueDate.toISOString(),
          isOverdue: localDueDate < localToday,
        });
      }

      if (selectedProject.invoiceMonthlyDate != null) {
        const clampedDay = clampDayForMonth(
          calendarYear,
          calendarMonth,
          selectedProject.invoiceMonthlyDate,
        );
        const dueDate = new Date(Date.UTC(calendarYear, calendarMonth, clampedDay));
        const today = new Date();
        const localDueDate = new Date(calendarYear, calendarMonth, clampedDay);
        const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        scheduleEventsForSelectedProject.push({
          projectId: view.projectId,
          projectName: view.projectName,
          jobNumber: view.jobNumber,
          customerName: view.customerName,
          customerId: view.customerId,
          stage: BillingStage.FINAL_INVOICE,
          dueDate: dueDate.toISOString(),
          isOverdue: localDueDate < localToday,
        });
      }
    }

    const eventsForPanel =
      eventsPanelView === 'calendar' && scheduleEventsForSelectedProject.length > 0
        ? scheduleEventsForSelectedProject
        : scopedEvents;

    const eventsByDay = new Map<number, BillingEventItem[]>();
    for (const event of eventsForPanel) {
      const { year, month, day } = getEventDateParts(event.dueDate);
      if (year !== calendarYear || month !== calendarMonth) continue;
      const existing = eventsByDay.get(day) || [];
      existing.push(event);
      eventsByDay.set(day, existing);
    }

    const selectedDayEvents = selectedEventsCalendarDay
      ? eventsByDay.get(selectedEventsCalendarDay) || []
      : [];

    return (
      <div className="w-full shrink-0 lg:w-80 xl:w-96">
        <div className="sticky top-6 rounded-lg border border-border bg-card">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-text-primary">Billing Due Dates</h2>
            <p className="text-xs text-text-secondary">Due dates &amp; to-dos</p>
            <div className="mt-3 inline-flex rounded-md border border-border p-1">
              <Button
                variant={eventsPanelView === 'list' ? 'primary' : 'ghost'}
                size="sm"
                className="rounded px-2 py-1 text-xs"
                onClick={() => setEventsPanelView('list')}
              >
                List
              </Button>
              <Button
                variant={eventsPanelView === 'calendar' ? 'primary' : 'ghost'}
                size="sm"
                className="rounded px-2 py-1 text-xs"
                onClick={() => {
                  setEventsPanelView('calendar');
                  setSelectedEventsCalendarDay(null);
                }}
              >
                Calendar
              </Button>
            </div>
          </div>
          <div className="max-h-[calc(100vh-12rem)] overflow-y-auto">
            {eventsLoading ? (
              <div className="px-4 py-8 text-center text-sm text-text-secondary">Loading...</div>
            ) : eventsForPanel.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-text-secondary">
                No upcoming billing events
              </div>
            ) : (
              <>
                {eventsPanelView === 'list' ? (
                  <ul className="divide-y divide-border">
                    {eventsForPanel.map((event, i) => (
                      <li key={`${event.projectId}-${event.stage}-${event.dueDate}-${i}`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={`w-full px-4 py-3 text-left transition-colors hover:bg-sidebar h-auto rounded-none ${
                            event.isOverdue ? 'bg-red-50' : ''
                          }`}
                          onClick={() => navigateToProjectFromEvent(event)}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={`text-xs font-medium ${event.isOverdue ? 'text-danger' : 'text-text-secondary'}`}
                            >
                              {formatEventDate(event.dueDate)}
                            </span>
                            <Badge
                              variant={
                                event.stage === BillingStage.PENCIL_COPY ? 'warning' : 'primary'
                              }
                            >
                              {getStageLabel(event.stage)}
                            </Badge>
                          </div>
                          <p className="mt-1 w-full text-sm font-medium text-text-primary">
                            {event.jobNumber}
                          </p>
                          <p className="w-full text-xs text-text-secondary">{event.customerName}</p>
                          {event.isOverdue && (
                            <span className="mt-1 inline-block text-xs font-medium text-danger">
                              Overdue
                            </span>
                          )}
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1 text-text-secondary hover:bg-sidebar hover:text-text-primary"
                        onClick={() => {
                          setEventsCalendarMonth(new Date(calendarYear, calendarMonth - 1, 1));
                          setSelectedEventsCalendarDay(null);
                        }}
                        aria-label="Previous month"
                      >
                        &larr;
                      </Button>
                      <div className="text-center">
                        <p className="text-sm font-medium text-text-primary">
                          {eventsCalendarMonth.toLocaleDateString('en-US', {
                            month: 'long',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1 text-text-secondary hover:bg-sidebar hover:text-text-primary"
                        onClick={() => {
                          setEventsCalendarMonth(new Date(calendarYear, calendarMonth + 1, 1));
                          setSelectedEventsCalendarDay(null);
                        }}
                        aria-label="Next month"
                      >
                        &rarr;
                      </Button>
                    </div>

                    <div className="grid grid-cols-7 text-center text-[11px] font-medium text-text-secondary">
                      {CALENDAR_DAY_HEADERS.map((day) => (
                        <div key={day} className="py-1">
                          {day}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 border-t border-border/60">
                      {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                        <div
                          key={`empty-${i}`}
                          className="min-h-16 border-b border-r border-border/60"
                        />
                      ))}
                      {Array.from({ length: daysInMonth }).map((_, i) => {
                        const day = i + 1;
                        const dayEvents = eventsByDay.get(day) || [];
                        const isSelected = selectedEventsCalendarDay === day;
                        return (
                          <Button
                            key={day}
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedEventsCalendarDay(day)}
                            className={`min-h-16 h-auto w-full rounded-none border-b border-r border-border/60 px-1 py-1 text-left hover:bg-sidebar ${
                              isSelected ? 'bg-primary/10' : ''
                            }`}
                          >
                            <div className="w-full">
                              <span className="block text-xs font-medium text-text-primary">
                                {day}
                              </span>
                              {dayEvents.length > 0 && (
                                <div className="mt-1 space-y-1">
                                  {dayEvents.slice(0, 2).map((event, eventIndex) => (
                                    <span
                                      key={`${event.jobNumber}-${event.stage}-${eventIndex}`}
                                      className={`block truncate rounded px-1 py-0.5 text-[10px] font-medium ${
                                        event.stage === BillingStage.PENCIL_COPY
                                          ? 'bg-yellow-100 text-yellow-700'
                                          : 'bg-blue-100 text-blue-700'
                                      }`}
                                    >
                                      {event.stage === BillingStage.PENCIL_COPY
                                        ? 'Pencil'
                                        : 'Final'}
                                    </span>
                                  ))}
                                  {dayEvents.length > 2 && (
                                    <span className="block text-[10px] text-text-secondary">
                                      +{dayEvents.length - 2} more
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </Button>
                        );
                      })}
                    </div>

                    {selectedEventsCalendarDay != null && (
                      <div className="mt-3 rounded-lg border border-border/80 bg-sidebar p-2">
                        <p className="mb-2 text-xs font-medium text-text-secondary">
                          {eventsCalendarMonth.toLocaleDateString('en-US', { month: 'long' })}{' '}
                          {selectedEventsCalendarDay}
                        </p>
                        {selectedDayEvents.length === 0 ? (
                          <p className="text-xs text-text-secondary">No due dates on this day</p>
                        ) : (
                          <ul className="space-y-2">
                            {selectedDayEvents.map((event, index) => (
                              <li key={`${event.projectId}-${event.stage}-${index}`}>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => navigateToProjectFromEvent(event)}
                                  className="w-full h-auto rounded border border-border/70 bg-white px-2 py-1 text-left hover:bg-sidebar"
                                >
                                  <div className="flex w-full items-center justify-between gap-2">
                                    <span className="text-[11px] font-medium text-text-primary">
                                      {event.jobNumber}
                                    </span>
                                    <Badge
                                      variant={
                                        event.stage === BillingStage.PENCIL_COPY
                                          ? 'warning'
                                          : 'primary'
                                      }
                                    >
                                      {getStageLabel(event.stage)}
                                    </Badge>
                                  </div>
                                  <p className="w-full text-[11px] text-text-secondary">
                                    {event.customerName}
                                  </p>
                                  <p className="w-full text-[11px] text-text-secondary">
                                    {formatEventDateWithYear(event.dueDate)}
                                  </p>
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Left panel content ---
  function renderLeftPanel() {
    // Customers list
    if (view.level === 'customers') {
      if (customersLoading) return <PageLoading />;

      return (
        <div>
          <h1 className="mb-1 text-2xl font-bold text-text-primary">Accounts Receivable</h1>
          <p className="mb-6 text-sm text-text-secondary">
            {customers.length} customer{customers.length !== 1 ? 's' : ''}
          </p>
          <Table
            columns={[
              { key: 'customerNumber', header: 'Customer #', sortable: true },
              { key: 'name', header: 'Customer Name', sortable: true },
              { key: 'address', header: 'Address', sortable: true },
              {
                key: 'createdAt',
                header: 'Created',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.createdAt as string),
              },
            ]}
            data={customers as unknown as Record<string, unknown>[]}
            onRowClick={(item) => navigateToCustomer(item.id as number, item.name as string)}
            emptyMessage="No customers found"
            defaultSortKey="customerNumber"
            defaultSortDirection="asc"
            persistSortKey="ar:customers"
          />
        </div>
      );
    }

    // Customer projects
    if (view.level === 'projects') {
      if (customerLoading || !customerDetail) return <PageLoading />;

      const activeProjects = customerDetail.projects.filter((p) => !p.isCompleted);
      const archivedProjects = customerDetail.projects.filter((p) => p.isCompleted);

      return (
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="mb-4"
            onClick={() => setView({ level: 'customers' })}
          >
            &larr; Back to Customers
          </Button>

          <h1 className="mb-1 text-2xl font-bold text-text-primary">{view.customerName}</h1>
          <p className="mb-6 text-sm text-text-secondary">
            Accounts Receivable &mdash; Select a project
          </p>

          <div className="flex flex-col gap-8">
            <div>
              <h2 className="mb-4 text-lg font-semibold text-text-primary">Active Projects</h2>
              <Table
                columns={[
                  { key: 'jobNumber', header: 'Job #', sortable: true },
                  { key: 'name', header: 'Project Name', sortable: true },
                  {
                    key: 'startDate',
                    header: 'Start Date',
                    sortable: true,
                    render: (item: Record<string, unknown>) =>
                      formatDate(item.startDate as string | null),
                  },
                  {
                    key: 'completionDeadline',
                    header: 'Deadline',
                    sortable: true,
                    render: (item: Record<string, unknown>) =>
                      formatDate(item.completionDeadline as string | null),
                  },
                  {
                    key: 'isRecurringBilling',
                    header: 'Billing Schedule',
                    render: (item: Record<string, unknown>) => {
                      if (!item.isRecurringBilling)
                        return <span className="text-text-secondary">-</span>;
                      const pc = item.pencilCopyMonthlyDate as number | null;
                      const fi = item.invoiceMonthlyDate as number | null;
                      return (
                        <span className="text-xs text-text-secondary">
                          {pc != null && (
                            <>
                              Pencil Copy: {pc}
                              <sup>
                                {pc === 1 ? 'st' : pc === 2 ? 'nd' : pc === 3 ? 'rd' : 'th'}
                              </sup>
                            </>
                          )}
                          {pc != null && fi != null && ' / '}
                          {fi != null && (
                            <>
                              Invoice: {fi}
                              <sup>
                                {fi === 1 ? 'st' : fi === 2 ? 'nd' : fi === 3 ? 'rd' : 'th'}
                              </sup>
                            </>
                          )}
                        </span>
                      );
                    },
                  },
                ]}
                data={activeProjects as unknown as Record<string, unknown>[]}
                onRowClick={(item) =>
                  navigateToProject(
                    view.customerId,
                    view.customerName,
                    item.id as number,
                    item.name as string,
                    item.jobNumber as string,
                  )
                }
                emptyMessage="No active projects"
                persistSortKey="ar:active-projects"
              />
            </div>

            {archivedProjects.length > 0 && (
              <div>
                <h2 className="mb-4 text-lg font-semibold text-text-primary">Completed Projects</h2>
                <Table
                  columns={[
                    { key: 'jobNumber', header: 'Job #', sortable: true },
                    { key: 'name', header: 'Project Name', sortable: true },
                    {
                      key: 'startDate',
                      header: 'Start Date',
                      sortable: true,
                      render: (item: Record<string, unknown>) =>
                        formatDate(item.startDate as string | null),
                    },
                    {
                      key: 'completionDeadline',
                      header: 'Deadline',
                      sortable: true,
                      render: (item: Record<string, unknown>) =>
                        formatDate(item.completionDeadline as string | null),
                    },
                  ]}
                  data={archivedProjects as unknown as Record<string, unknown>[]}
                  onRowClick={(item) =>
                    navigateToProject(
                      view.customerId,
                      view.customerName,
                      item.id as number,
                      item.name as string,
                      item.jobNumber as string,
                    )
                  }
                  emptyMessage="No completed projects"
                  persistSortKey="ar:completed-projects"
                />
              </div>
            )}
          </div>
        </div>
      );
    }

    // Project billing detail
    const currentProject = customerDetail?.projects.find((p) => p.id === view.projectId);
    const isCompleted = currentProject?.isCompleted ?? false;

    // Compute stats from final invoices only
    const finalInvoices = billingEntries.filter((b) => b.stage === BillingStage.FINAL_INVOICE);
    const totalBilled = finalInvoices.reduce((sum, b) => sum + b.amountBilled, 0);
    const totalReceived = finalInvoices.reduce((sum, b) => sum + (b.amountReceived ?? 0), 0);
    const outstanding = totalBilled - totalReceived;
    const billingComplete = finalInvoices.length > 0 && outstanding === 0;

    const pcDay = currentProject?.pencilCopyMonthlyDate;
    const fiDay = currentProject?.invoiceMonthlyDate;

    return (
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-4"
          onClick={() => navigateToCustomer(view.customerId, view.customerName)}
        >
          &larr; Back to {view.customerName}
        </Button>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-text-primary">
              {view.jobNumber} &mdash; {view.projectName}
            </h1>
            <p className="mt-1 text-sm text-text-secondary">Accounts Receivable</p>
          </div>
          <div className="flex items-center gap-3">
            {isCompleted ? (
              <>
                <span className="inline-flex items-center rounded-full bg-success/10 px-3 py-1 text-sm font-medium text-success">
                  Completed
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReopenProject}
                  loading={statusSubmitting}
                >
                  Reopen Project
                </Button>
              </>
            ) : billingComplete ? (
              <Button
                size="sm"
                onClick={() => setConfirmCompleteOpen(true)}
                loading={statusSubmitting}
              >
                Send to Billing
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <p className="text-xs text-text-secondary">Total Billed (Invoice)</p>
            <p className="text-xl font-bold text-text-primary">{formatCurrency(totalBilled)}</p>
          </Card>
          <Card>
            <p className="text-xs text-text-secondary">Total Received (Invoice)</p>
            <p className="text-xl font-bold text-success">{formatCurrency(totalReceived)}</p>
          </Card>
          <Card>
            <p className="text-xs text-text-secondary">Outstanding (Invoice)</p>
            <p className="text-xl font-bold text-accent">{formatCurrency(outstanding)}</p>
          </Card>
        </div>

        <div className="mb-4 rounded-lg border border-border bg-sidebar px-4 py-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-text-secondary">
              {currentProject?.isRecurringBilling && (pcDay != null || fiDay != null) ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {pcDay != null && (
                    <span>
                      <span className="font-medium text-text-primary">Pencil Copy Due Date:</span>{' '}
                      {formatDueDateFromDay(pcDay)}
                    </span>
                  )}
                  {fiDay != null && (
                    <span>
                      <span className="font-medium text-text-primary">Final Invoice Due Date:</span>{' '}
                      {formatDueDateFromDay(fiDay)}
                    </span>
                  )}
                  <span className="text-xs text-text-secondary">(repeats monthly)</span>
                </span>
              ) : (
                <span className="text-text-secondary">No recurring billing schedule set</span>
              )}
            </p>
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                className="px-0 py-0 text-sm font-medium text-primary hover:text-primary/80"
                onClick={() => {
                  setEventsPanelView('calendar');
                  setSelectedEventsCalendarDay(null);
                  const dueDates = [pcDay, fiDay]
                    .filter((day): day is number => day != null)
                    .map((day) => getNextDueDateForDay(day));
                  if (dueDates.length > 0) {
                    dueDates.sort((a, b) => a.getTime() - b.getTime());
                    setEventsCalendarMonth(
                      new Date(dueDates[0].getFullYear(), dueDates[0].getMonth(), 1),
                    );
                  }
                }}
              >
                Calendar View
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="px-0 py-0 text-sm font-medium text-primary hover:text-primary/80"
                onClick={openScheduleDialog}
              >
                Edit Schedule
              </Button>
            </div>
          </div>
        </div>

        <div className="mb-4 flex justify-end">
          <Button
            onClick={() => {
              setEditingBillingId(null);
              setForm({ ...emptyForm, stage: BillingStage.PENCIL_COPY });
              setDialogOpen(true);
            }}
          >
            Submit Pencil Copy
          </Button>
        </div>

        {entriesLoading ? (
          <PageLoading />
        ) : (
          <Table
            columns={[
              {
                key: 'stage',
                header: 'Stage',
                sortable: true,
                render: (item: Record<string, unknown>) => (
                  <Badge
                    variant={
                      (item.stage as string) === BillingStage.PENCIL_COPY ? 'warning' : 'primary'
                    }
                  >
                    {getStageLabel(item.stage as BillingStageValue)}
                  </Badge>
                ),
              },
              {
                key: 'dateBilled',
                header: 'Date Billed',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.dateBilled as string),
              },
              {
                key: 'amountBilled',
                header: 'Amount Billed',
                render: (item: Record<string, unknown>) =>
                  formatCurrency(item.amountBilled as number),
              },
              {
                key: 'amountReceived',
                header: 'Received',
                render: (item: Record<string, unknown>) =>
                  item.amountReceived != null ? formatCurrency(item.amountReceived as number) : '-',
              },
              {
                key: 'dateReceived',
                header: 'Date Received',
                render: (item: Record<string, unknown>) =>
                  formatDate(item.dateReceived as string | null),
              },
              { key: 'quickbooksInvoiceNumber', header: 'QB Invoice #' },
              {
                key: 'notes',
                header: 'Notes',
                render: (item: Record<string, unknown>) => (
                  <span className="inline-block max-w-[150px] truncate">
                    {(item.notes as string) || '-'}
                  </span>
                ),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      ...((item.stage as string) === BillingStage.PENCIL_COPY
                        ? [
                            {
                              label: 'Mark as Final Copy',
                              onClick: () =>
                                handlePromoteToFI(item as unknown as BillingEntryResponse),
                            },
                          ]
                        : []),
                      {
                        label: 'Edit',
                        onClick: () => openEditBilling(item as unknown as BillingEntryResponse),
                      },
                      {
                        label: 'Delete',
                        onClick: () => setDeleteBillingId(item.id as string),
                        variant: 'danger' as const,
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={billingEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No billing entries for this project"
            persistSortKey="ar:billing-entries"
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      {/* Left panel — navigation + detail */}
      <div className="min-w-0 flex-1">{renderLeftPanel()}</div>

      {/* Right panel — billing event log */}
      {renderEventsPanel()}

      {/* Billing entry create/edit dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingBillingId(null);
        }}
        title={editingBillingId ? 'Edit Billing Entry' : 'Submit Pencil Copy'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Stage"
            options={stageOptions}
            value={form.stage}
            onChange={(e) => setForm({ ...form, stage: e.target.value as BillingStageValue })}
          />
          <Input
            label="Amount Billed"
            type="currency"
            step="0.01"
            value={form.amountBilled}
            onChange={(e) => setForm({ ...form, amountBilled: e.target.value })}
            required
          />
          <DateInput
            label="Date Billed"
            value={form.dateBilled}
            onChange={(e) => setForm({ ...form, dateBilled: e.target.value })}
            required
          />
          <Input
            label="Amount Received"
            type="currency"
            step="0.01"
            value={form.amountReceived}
            onChange={(e) => setForm({ ...form, amountReceived: e.target.value })}
          />
          <DateInput
            label="Date Received"
            value={form.dateReceived}
            onChange={(e) => setForm({ ...form, dateReceived: e.target.value })}
          />
          <Input
            label="QuickBooks Invoice #"
            value={form.quickbooksInvoiceNumber}
            onChange={(e) => setForm({ ...form, quickbooksInvoiceNumber: e.target.value })}
          />
          <Textarea
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                setEditingBillingId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSave}>
              {editingBillingId ? 'Update' : 'Submit Pencil Copy'}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={confirmCompleteOpen}
        onClose={() => setConfirmCompleteOpen(false)}
        title="Send to Billing"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">
            Are you sure you want to send this project to billing? This will mark it as complete.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmCompleteOpen(false)}>
              Cancel
            </Button>
            <Button loading={statusSubmitting} onClick={handleMarkComplete}>
              Send to Billing
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Billing schedule dialog */}
      <Dialog
        open={scheduleDialogOpen}
        onClose={() => setScheduleDialogOpen(false)}
        title="Edit Billing Schedule"
      >
        <div className="flex flex-col gap-4">
          <Checkbox
            checked={scheduleForm.isRecurringBilling}
            onChange={(checked) =>
              setScheduleForm({ ...scheduleForm, isRecurringBilling: checked })
            }
            label="Recurring billing"
            size="sm"
          />

          {scheduleForm.isRecurringBilling && (
            <>
              <DateInput
                label="Pencil Copy Due Date"
                value={scheduleForm.pencilCopyDueDate}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, pencilCopyDueDate: e.target.value })
                }
              />
              <DateInput
                label="Final Invoice Due Date"
                value={scheduleForm.finalInvoiceDueDate}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, finalInvoiceDueDate: e.target.value })
                }
              />
              <p className="text-xs text-text-secondary">
                Due dates repeat monthly on the selected day of the month.
              </p>
            </>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setScheduleDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={scheduleSubmitting} onClick={handleSaveSchedule}>
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteBillingId}
        onClose={() => setDeleteBillingId(null)}
        onConfirm={async () => {
          if (deleteBillingId) {
            await handleDelete(deleteBillingId);
            setDeleteBillingId(null);
          }
        }}
        title="Delete Billing Entry"
        message="Are you sure you want to delete this billing entry? This action cannot be undone."
      />
    </div>
  );
}
