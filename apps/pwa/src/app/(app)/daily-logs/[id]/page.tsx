'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPut } from '@/lib/api';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { NumericInput } from '@/components/ui/numeric-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { FileUpload } from '@/components/ui/file-upload';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import type { DailyLogResponse, ProjectListItem, ApiSuccessResponse } from '@spectra/shared';

interface SubcontractorRow {
  name: string;
  crewSize: string;
}

function getWeekday(dateStr: string): string {
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return days[new Date(dateStr + 'T12:00:00').getDay()];
}

export default function DailyLogDetailPage() {
  const router = useRouter();
  const params = useParams();
  const logId = params.id as string;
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

  const fetchData = useCallback(async () => {
    try {
      const [logRes, projectsRes] = await Promise.all([
        apiGet<ApiSuccessResponse<DailyLogResponse>>(`/api/daily-logs/${logId}`),
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
      ]);

      const log = logRes.data;
      const fetchedProjects = projectsRes.data;
      setProjects(fetchedProjects);
      setForm({
        projectId: String(log.projectId),
        date: log.date.split('T')[0] ?? '',
        weather: log.weather ?? '',
        temperature: log.temperature ?? '',
        projectDelays: log.projectDelays ?? '',
        notes: log.notes ?? '',
        pictureUrls: log.pictureUrls,
        crewDescription: log.crewDescription ?? '',
        crewSize: log.crewSize !== null ? String(log.crewSize) : '',
      });
      setSubcontractors(
        log.subcontractors.map((s) => ({
          name: s.name,
          crewSize: s.crewSize !== null ? String(s.crewSize) : '',
        })),
      );

      const currentProject = fetchedProjects.find((p) => p.id === log.projectId);
      setCustomerId(currentProject ? String(currentProject.customerId) : '');
    } catch {
      addToast('error', 'Failed to load daily log');
      router.push('/daily-logs');
    } finally {
      setLoading(false);
    }
  }, [logId, addToast, router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function addSubcontractor() {
    setSubcontractors((prev) => [...prev, { name: '', crewSize: '' }]);
  }

  function updateSubcontractor(index: number, field: 'name' | 'crewSize', value: string) {
    setSubcontractors((prev) => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  }

  function removeSubcontractor(index: number) {
    setSubcontractors((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleUpdate() {
    if (!form.projectId || !form.date) {
      addToast('error', 'Please select project and date');
      return;
    }

    setSubmitting(true);
    try {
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

      await apiPut(`/api/daily-logs/${logId}`, {
        projectId: parseInt(form.projectId, 10),
        date: form.date,
        weekday: getWeekday(form.date),
        weather: form.weather || null,
        temperature: form.temperature || null,
        projectDelays: form.projectDelays || null,
        notes: form.notes || null,
        pictureUrls: form.pictureUrls,
        subcontractors: subs,
        crewDescription: form.crewDescription || null,
        crewSize: form.crewSize ? parseInt(form.crewSize, 10) : null,
      });

      addToast('success', 'Daily log updated');
      router.push('/daily-logs');
    } catch {
      addToast('error', 'Failed to update daily log');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const editableProjects = projects.filter(
    (project) => !project.isCompleted || project.id === parseInt(form.projectId || '-1', 10),
  );
  const customerMap = new Map<number, string>();
  for (const project of editableProjects) {
    if (!customerMap.has(project.customerId))
      customerMap.set(project.customerId, project.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([id, name]) => ({
    value: String(id),
    label: name,
  }));
  const filteredProjects = customerId
    ? editableProjects.filter((project) => project.customerId === parseInt(customerId, 10))
    : editableProjects;
  const projectOptions = filteredProjects.map((project) => ({
    value: String(project.id),
    label: `${project.jobNumber} - ${project.name}`,
  }));

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Edit Daily Log</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/daily-logs')}>
          Back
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
              onChange={(val) => setForm({ ...form, projectId: val })}
              options={projectOptions}
              placeholder={customerId ? 'Select project' : 'Select customer first'}
            />
            <DateInput
              label="Date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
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
                    label="Subcontractor Name"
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
          <Button className="flex-1" loading={submitting} onClick={handleUpdate}>
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}
