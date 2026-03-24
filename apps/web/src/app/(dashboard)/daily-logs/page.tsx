'use client';

import { useEffect, useState, useCallback } from 'react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { FileUpload } from '@/components/ui/file-upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Table } from '@/components/ui/table';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { Card } from '@/components/ui/card';
import { formatDate } from '@/lib/utils';
import type { DailyLogResponse, ProjectListItem, ApiSuccessResponse } from '@spectra/shared';

interface SubcontractorRow {
  name: string;
  crewSize: string;
}

const emptyForm = {
  projectId: '',
  date: '',
  weather: '',
  temperature: '',
  projectDelays: '',
  notes: '',
  pictureUrls: [] as string[],
  crewDescription: '',
  crewSize: '',
};

function getWeekday(dateStr: string): string {
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  return days[new Date(dateStr + 'T12:00:00').getDay()];
}

function buildSubcontractorPayload(rows: SubcontractorRow[]) {
  return rows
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
}

export default function DailyLogsPage() {
  const { addToast } = useToast();
  const [logs, setLogs] = useState<DailyLogResponse[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ ...emptyForm });
  const [createSubs, setCreateSubs] = useState<SubcontractorRow[]>([]);
  const [createCustomerId, setCreateCustomerId] = useState('');

  // Edit dialog
  const [editOpen, setEditOpen] = useState(false);
  const [editLogId, setEditLogId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ ...emptyForm });
  const [editSubs, setEditSubs] = useState<SubcontractorRow[]>([]);
  const [editCustomerId, setEditCustomerId] = useState('');

  // Delete confirm
  const [deleteLogId, setDeleteLogId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [logsRes, projRes] = await Promise.all([
        apiGet<ApiSuccessResponse<DailyLogResponse[]>>('/api/daily-logs'),
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
      ]);
      setLogs(logsRes.data);
      setProjects(projRes.data);
    } catch {
      addToast('error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --- Create ---
  function openCreate() {
    setCreateForm({ ...emptyForm });
    setCreateSubs([]);
    setCreateCustomerId('');
    setCreateOpen(true);
  }

  async function handleCreate() {
    if (!createForm.projectId || !createForm.date) {
      addToast('error', 'Please select project and date');
      return;
    }
    setSubmitting(true);
    try {
      const subs = buildSubcontractorPayload(createSubs);
      await apiPost('/api/daily-logs', {
        projectId: parseInt(createForm.projectId),
        date: createForm.date,
        weekday: getWeekday(createForm.date),
        weather: createForm.weather || null,
        temperature: createForm.temperature || null,
        projectDelays: createForm.projectDelays || null,
        notes: createForm.notes || null,
        pictureUrls: createForm.pictureUrls.length > 0 ? createForm.pictureUrls : undefined,
        subcontractors: subs.length > 0 ? subs : undefined,
        crewDescription: createForm.crewDescription || null,
        crewSize: createForm.crewSize ? parseInt(createForm.crewSize) : null,
      });
      addToast('success', 'Daily log created');
      setCreateOpen(false);
      loadData();
    } catch {
      addToast('error', 'Failed to create daily log');
    } finally {
      setSubmitting(false);
    }
  }

  // --- Edit ---
  function openEdit(log: DailyLogResponse) {
    setEditLogId(log.id);
    setEditForm({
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
    setEditSubs(
      log.subcontractors.map((s) => ({
        name: s.name,
        crewSize: s.crewSize !== null ? String(s.crewSize) : '',
      })),
    );
    const proj = projects.find((p) => String(p.id) === String(log.projectId));
    setEditCustomerId(proj ? String(proj.customerId) : '');
    setEditOpen(true);
  }

  async function handleUpdate() {
    if (!editLogId || !editForm.projectId || !editForm.date) {
      addToast('error', 'Please select project and date');
      return;
    }
    setSubmitting(true);
    try {
      const subs = buildSubcontractorPayload(editSubs);
      await apiPut(`/api/daily-logs/${editLogId}`, {
        projectId: parseInt(editForm.projectId),
        date: editForm.date,
        weekday: getWeekday(editForm.date),
        weather: editForm.weather || null,
        temperature: editForm.temperature || null,
        projectDelays: editForm.projectDelays || null,
        notes: editForm.notes || null,
        pictureUrls: editForm.pictureUrls,
        subcontractors: subs,
        crewDescription: editForm.crewDescription || null,
        crewSize: editForm.crewSize ? parseInt(editForm.crewSize) : null,
      });
      addToast('success', 'Daily log updated');
      setEditOpen(false);
      loadData();
    } catch {
      addToast('error', 'Failed to update daily log');
    } finally {
      setSubmitting(false);
    }
  }

  // --- Delete ---
  async function handleDelete() {
    if (!deleteLogId) return;
    setSubmitting(true);
    try {
      await apiDelete(`/api/daily-logs/${deleteLogId}`);
      addToast('success', 'Daily log deleted');
      setDeleteLogId(null);
      setEditOpen(false);
      loadData();
    } catch {
      addToast('error', 'Failed to delete daily log');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const columns = [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (item: DailyLogResponse) => formatDate(item.date),
    },
    { key: 'employeeFirstName', header: 'First Name', sortable: true },
    { key: 'employeeLastName', header: 'Last Name', sortable: true },
    { key: 'projectName', header: 'Project', sortable: true },
    { key: 'weather', header: 'Weather', render: (item: DailyLogResponse) => item.weather || '-' },
    {
      key: 'temperature',
      header: 'Temp',
      render: (item: DailyLogResponse) => item.temperature || '-',
    },
    {
      key: 'subcontractors',
      header: 'Subcontractors',
      render: (item: DailyLogResponse) =>
        item.subcontractors.length > 0 ? `${item.subcontractors.length} logged` : '-',
    },
  ];

  const activeProjects = projects.filter((p) => !p.isCompleted);
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([id, name]) => ({
    value: String(id),
    label: name,
  }));

  const createFilteredProjects = createCustomerId
    ? activeProjects.filter((p) => p.customerId === parseInt(createCustomerId))
    : activeProjects;
  const createProjectOptions = createFilteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  // For edit, include the currently-selected project even if completed
  const editFilteredProjects = editCustomerId
    ? projects.filter(
        (p) =>
          (p.customerId === parseInt(editCustomerId) && !p.isCompleted) ||
          String(p.id) === editForm.projectId,
      )
    : projects.filter((p) => !p.isCompleted || String(p.id) === editForm.projectId);
  const editProjectOptions = editFilteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Daily Logs</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {logs.length} log{logs.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Button onClick={openCreate}>Add Daily Log</Button>
      </div>

      {logs.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary">No daily logs found.</p>
        </Card>
      ) : (
        <Table<DailyLogResponse>
          columns={columns}
          data={logs}
          onRowClick={openEdit}
          emptyMessage="No daily logs found"
          persistSortKey="daily-logs:list"
        />
      )}

      {/* Create Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add Daily Log">
        <div className="flex flex-col gap-4">
          <Select
            label="Customer"
            value={createCustomerId}
            onChange={(e) => {
              setCreateCustomerId(e.target.value);
              setCreateForm({ ...createForm, projectId: '' });
            }}
            options={customerOptions}
            placeholder="Select customer"
          />
          <Select
            label="Project"
            value={createForm.projectId}
            onChange={(e) => setCreateForm({ ...createForm, projectId: e.target.value })}
            options={createProjectOptions}
            placeholder={createCustomerId ? 'Select project' : 'Select customer first'}
          />
          <DateInput
            label="Date"
            value={createForm.date}
            onChange={(e) => setCreateForm({ ...createForm, date: e.target.value })}
            required
          />
          <Input
            label="Weather"
            value={createForm.weather}
            onChange={(e) => setCreateForm({ ...createForm, weather: e.target.value })}
            placeholder="e.g. Sunny, Rainy, Cloudy"
          />
          <Input
            label="Temperature"
            value={createForm.temperature}
            onChange={(e) => setCreateForm({ ...createForm, temperature: e.target.value })}
            placeholder="e.g. 75°F"
          />
          <Textarea
            label="Project Delays"
            value={createForm.projectDelays}
            onChange={(e) => setCreateForm({ ...createForm, projectDelays: e.target.value })}
          />
          <Textarea
            label="Work Performed Description"
            value={createForm.notes}
            onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
          />

          {/* Manpower On-Site */}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text-primary">Manpower On-Site</p>
            <Textarea
              label="Crew Description"
              value={createForm.crewDescription}
              onChange={(e) => setCreateForm({ ...createForm, crewDescription: e.target.value })}
              placeholder="Describe crew on site..."
            />
            <Input
              label="Crew Size"
              type="number"
              inputMode="numeric"
              min="0"
              value={createForm.crewSize}
              onChange={(e) => setCreateForm({ ...createForm, crewSize: e.target.value })}
              placeholder="0"
            />
          </div>

          {/* Subcontractors */}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text-primary">Subcontractors</p>
            {createSubs.map((sub, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Name"
                    value={sub.name}
                    onChange={(e) =>
                      setCreateSubs((prev) =>
                        prev.map((s, idx) => (idx === i ? { ...s, name: e.target.value } : s)),
                      )
                    }
                    placeholder="Company name"
                  />
                </div>
                <div className="w-28">
                  <Input
                    label="Crew Size"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={sub.crewSize}
                    onChange={(e) =>
                      setCreateSubs((prev) =>
                        prev.map((s, idx) => (idx === i ? { ...s, crewSize: e.target.value } : s)),
                      )
                    }
                    placeholder="0"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreateSubs((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateSubs((prev) => [...prev, { name: '', crewSize: '' }])}
            >
              + Add Subcontractor
            </Button>
          </div>

          <FileUpload
            label="Photos"
            folder="daily-logs"
            accept="image/*"
            multiple
            value={createForm.pictureUrls}
            onChange={(v) => setCreateForm({ ...createForm, pictureUrls: (v as string[]) || [] })}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreate}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Edit Daily Log">
        <div className="flex flex-col gap-4">
          <Select
            label="Customer"
            value={editCustomerId}
            onChange={(e) => {
              setEditCustomerId(e.target.value);
              setEditForm({ ...editForm, projectId: '' });
            }}
            options={customerOptions}
            placeholder="Select customer"
          />
          <Select
            label="Project"
            value={editForm.projectId}
            onChange={(e) => setEditForm({ ...editForm, projectId: e.target.value })}
            options={editProjectOptions}
            placeholder={editCustomerId ? 'Select project' : 'Select customer first'}
          />
          <DateInput
            label="Date"
            value={editForm.date}
            onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
            required
          />
          <Input
            label="Weather"
            value={editForm.weather}
            onChange={(e) => setEditForm({ ...editForm, weather: e.target.value })}
            placeholder="e.g. Sunny, Rainy, Cloudy"
          />
          <Input
            label="Temperature"
            value={editForm.temperature}
            onChange={(e) => setEditForm({ ...editForm, temperature: e.target.value })}
            placeholder="e.g. 75°F"
          />
          <Textarea
            label="Project Delays"
            value={editForm.projectDelays}
            onChange={(e) => setEditForm({ ...editForm, projectDelays: e.target.value })}
          />
          <Textarea
            label="Work Performed Description"
            value={editForm.notes}
            onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
          />

          {/* Manpower On-Site */}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text-primary">Manpower On-Site</p>
            <Textarea
              label="Crew Description"
              value={editForm.crewDescription}
              onChange={(e) => setEditForm({ ...editForm, crewDescription: e.target.value })}
              placeholder="Describe crew on site..."
            />
            <Input
              label="Crew Size"
              type="number"
              inputMode="numeric"
              min="0"
              value={editForm.crewSize}
              onChange={(e) => setEditForm({ ...editForm, crewSize: e.target.value })}
              placeholder="0"
            />
          </div>

          {/* Subcontractors */}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text-primary">Subcontractors</p>
            {editSubs.map((sub, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Name"
                    value={sub.name}
                    onChange={(e) =>
                      setEditSubs((prev) =>
                        prev.map((s, idx) => (idx === i ? { ...s, name: e.target.value } : s)),
                      )
                    }
                    placeholder="Company name"
                  />
                </div>
                <div className="w-28">
                  <Input
                    label="Crew Size"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={sub.crewSize}
                    onChange={(e) =>
                      setEditSubs((prev) =>
                        prev.map((s, idx) => (idx === i ? { ...s, crewSize: e.target.value } : s)),
                      )
                    }
                    placeholder="0"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditSubs((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditSubs((prev) => [...prev, { name: '', crewSize: '' }])}
            >
              + Add Subcontractor
            </Button>
          </div>

          <FileUpload
            label="Photos"
            folder="daily-logs"
            accept="image/*"
            multiple
            value={editForm.pictureUrls}
            onChange={(v) => setEditForm({ ...editForm, pictureUrls: (v as string[]) || [] })}
          />
          <div className="flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              onClick={() => setDeleteLogId(editLogId)}
            >
              Delete
            </Button>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button loading={submitting} onClick={handleUpdate}>
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteLogId !== null}
        onClose={() => setDeleteLogId(null)}
        onConfirm={handleDelete}
        title="Delete Daily Log"
        message="Are you sure you want to delete this daily log? This action cannot be undone."
        confirmLabel="Delete"
        loading={submitting}
      />
    </div>
  );
}
