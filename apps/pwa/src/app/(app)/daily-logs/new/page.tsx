'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost } from '@/lib/api';
import { isOfflineError, queueOfflineSubmission } from '@/lib/offline-submissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { NumericInput } from '@/components/ui/numeric-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { FileUpload } from '@/components/ui/file-upload';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import type { ProjectListItem, ApiSuccessResponse } from '@spectra/shared';

interface SubcontractorRow {
  name: string;
  crewSize: string;
}

export default function NewDailyLogPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [customerId, setCustomerId] = useState('');

  const [form, setForm] = useState({
    projectId: '',
    date: '',
    weather: '',
    temperature: '',
    projectDelays: '',
    notes: '',
    pictureUrls: [] as string[],
    crewDescription: '',
    crewSize: '',
  });

  const [subcontractors, setSubcontractors] = useState<SubcontractorRow[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects');
      setProjects(res.data);
    } catch {
      addToast('error', 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function getWeekday(dateStr: string): string {
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return days[new Date(dateStr + 'T12:00:00').getDay()];
  }

  function addSubcontractor() {
    setSubcontractors((prev) => [...prev, { name: '', crewSize: '' }]);
  }

  function updateSubcontractor(index: number, field: 'name' | 'crewSize', value: string) {
    setSubcontractors((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  }

  function removeSubcontractor(index: number) {
    setSubcontractors((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCreate() {
    const newErrors: Record<string, string> = {};
    if (!form.projectId) newErrors.projectId = 'Project is required';
    if (!form.date) newErrors.date = 'Date is required';
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    const subs = subcontractors
      .filter((s) => s.name.trim())
      .map((s) => ({
        name: s.name.trim(),
        crewSize:
          s.crewSize.trim() === ''
            ? null
            : Number.isNaN(Number.parseInt(s.crewSize, 10))
              ? null
              : Number.parseInt(s.crewSize, 10),
      }));

    const payload: Record<string, unknown> = {
      projectId: parseInt(form.projectId, 10),
      date: form.date,
      weekday: getWeekday(form.date),
      weather: form.weather || null,
      temperature: form.temperature || null,
      projectDelays: form.projectDelays || null,
      notes: form.notes || null,
      pictureUrls: form.pictureUrls.length > 0 ? form.pictureUrls : undefined,
      subcontractors: subs.length > 0 ? subs : undefined,
      crewDescription: form.crewDescription || null,
      crewSize: form.crewSize ? parseInt(form.crewSize, 10) : null,
    };

    setSubmitting(true);
    try {
      await apiPost('/api/daily-logs', payload);
      addToast('success', 'Daily log created');
      router.push('/daily-logs');
    } catch (error) {
      if (isOfflineError(error)) {
        const queued = queueOfflineSubmission({ type: 'create-daily-log', payload });
        addToast(
          'info',
          queued
            ? 'You are offline. Daily log saved locally and will sync when you reconnect.'
            : 'You are offline. This daily log is already queued and will sync when you reconnect.',
        );
        return;
      }

      addToast('error', 'Failed to create daily log');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const activeProjects = projects.filter((p) => !p.isCompleted);
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([id, name]) => ({
    value: String(id),
    label: name,
  }));
  const filteredProjects = customerId
    ? activeProjects.filter((p) => p.customerId === parseInt(customerId))
    : activeProjects;
  const projectOptions = filteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">New Daily Log</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/daily-logs')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex flex-col gap-3">
            <SearchableSelect
              label="Customer"
              value={customerId}
              onChange={(val) => {
                setCustomerId(val);
                setForm({ ...form, projectId: '' });
              }}
              options={customerOptions}
              placeholder="Select customer"
            />
            <SearchableSelect
              label="Project"
              value={form.projectId}
              onChange={(val) => {
                setForm({ ...form, projectId: val });
                setErrors((prev) => ({ ...prev, projectId: '' }));
              }}
              options={projectOptions}
              placeholder={customerId ? 'Select project' : 'Select customer first'}
              error={errors.projectId}
            />
            <DateInput
              label="Date"
              value={form.date}
              onChange={(e) => {
                setForm({ ...form, date: e.target.value });
                setErrors((prev) => ({ ...prev, date: '' }));
              }}
              error={errors.date}
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Weather"
                value={form.weather}
                onChange={(e) => setForm({ ...form, weather: e.target.value })}
                placeholder="e.g. Sunny"
              />
              <Input
                label="Temperature"
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                placeholder="e.g. 75F"
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subcontractors</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
            {subcontractors.map((sub, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Name"
                    value={sub.name}
                    onChange={(e) => updateSubcontractor(i, 'name', e.target.value)}
                    placeholder="Company name"
                  />
                </div>
                <div className="w-24">
                  <NumericInput
                    label="Crew Size"
                    mode="integer"
                    value={sub.crewSize}
                    onChange={(val) => updateSubcontractor(i, 'crewSize', val)}
                    placeholder="0"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeSubcontractor(i)}
                  className="mb-0.5"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addSubcontractor}>
              + Add Subcontractor
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Manpower On-Site</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-3">
            <Textarea
              label="Crew Description"
              value={form.crewDescription}
              onChange={(e) => setForm({ ...form, crewDescription: e.target.value })}
              placeholder="Describe crew on site..."
            />
            <NumericInput
              label="Crew Size"
              mode="integer"
              value={form.crewSize}
              onChange={(val) => setForm({ ...form, crewSize: val })}
              placeholder="0"
            />
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-3">
            <Textarea
              label="Project Delays"
              value={form.projectDelays}
              onChange={(e) => setForm({ ...form, projectDelays: e.target.value })}
              placeholder="Note any project delays..."
            />
            <Textarea
              label="Work Performed Description"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Describe work performed..."
            />
            <FileUpload
              label="Photos"
              folder="daily-logs"
              accept="image/*"
              multiple
              value={form.pictureUrls}
              onChange={(v) => setForm({ ...form, pictureUrls: (v as string[]) || [] })}
            />
          </div>
        </Card>

        <div className="flex gap-3 pb-4">
          <Button variant="outline" className="flex-1" onClick={() => router.push('/daily-logs')}>
            Cancel
          </Button>
          <Button className="flex-1" loading={submitting} onClick={handleCreate}>
            Create
          </Button>
        </div>
      </div>
    </div>
  );
}
