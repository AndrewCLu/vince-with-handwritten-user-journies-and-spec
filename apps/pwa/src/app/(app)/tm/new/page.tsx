'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { isOfflineError, queueOfflineSubmission } from '@/lib/offline-submissions';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { NumericInput } from '@/components/ui/numeric-input';
import { FileUpload } from '@/components/ui/file-upload';
import { DateInput } from '@/components/ui/date-input';
import { Input } from '@/components/ui/input';
import { PageLoading } from '@/components/ui/loading';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import type {
  ApiSuccessResponse,
  EmployeeLookupItem,
  EquipmentResponse,
  ProjectListItem,
  TmEmailPreviewResponse,
  TmSheetResponse,
} from '@spectra/shared';

interface EmailRecipient {
  email: string;
  name: string | null;
  source: 'customer_rep' | 'project_recipient' | 'spectra_rep' | 'submitter' | 'manual';
  type: 'to' | 'cc';
}

interface TmEmployeeRow {
  employeeId: string;
  date: string;
  straightTimeHours: string;
  overtimeHours: string;
  doubleTimeHours: string;
  rate: string;
}

interface TmEquipmentRow {
  equipment: string;
  date: string;
  unitOfMeasure: string;
  quantity: string;
}

interface TmMaterialRow {
  material: string;
  date: string;
  unitOfMeasure: string;
  quantity: string;
}

interface TmSubcontractorRow {
  subcontractor: string;
  hours: string;
  date: string;
}

interface TmOtherRow {
  name: string;
  description: string;
  quantity: string;
  unitOfMeasure: string;
  total: string;
  date: string;
}

function emptyEmployeeRow(): TmEmployeeRow {
  return {
    employeeId: '',
    date: '',
    straightTimeHours: '',
    overtimeHours: '',
    doubleTimeHours: '',
    rate: '',
  };
}

function parseNumber(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function employeeHours(row: TmEmployeeRow): number {
  return (
    parseNumber(row.straightTimeHours) +
    parseNumber(row.overtimeHours) +
    parseNumber(row.doubleTimeHours)
  );
}

function employeeAmount(row: TmEmployeeRow): number {
  const rate = parseNumber(row.rate);
  if (rate <= 0) return 0;
  return Number((employeeHours(row) * rate).toFixed(2));
}

export default function NewTmSheetPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const draftId = searchParams.get('draftId');
  const isEditingDraft = Boolean(draftId);
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewingPdf, setPreviewingPdf] = useState(false);
  const skipInitialEmailPreviewRef = useRef(false);

  const [sheet, setSheet] = useState<TmSheetResponse | null>(null);
  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [equipmentOptions, setEquipmentOptions] = useState<EquipmentResponse[]>([]);

  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [completeSelection, setCompleteSelection] = useState<'yes' | 'no' | null>(null);

  const [employeeRows, setEmployeeRows] = useState<TmEmployeeRow[]>([emptyEmployeeRow()]);
  const [equipmentRows, setEquipmentRows] = useState<TmEquipmentRow[]>([]);
  const [materialRows, setMaterialRows] = useState<TmMaterialRow[]>([]);
  const [subcontractorRows, setSubcontractorRows] = useState<TmSubcontractorRow[]>([]);
  const [otherRows, setOtherRows] = useState<TmOtherRow[]>([]);
  const [pictureUrls, setPictureUrls] = useState<string[]>([]);
  const [laborPhotos, setLaborPhotos] = useState<string[]>([]);
  const [materialPhotos, setMaterialPhotos] = useState<string[]>([]);
  const [equipmentPhotos, setEquipmentPhotos] = useState<string[]>([]);
  const [subcontractorPhotos, setSubcontractorPhotos] = useState<string[]>([]);
  const [otherPhotos, setOtherPhotos] = useState<string[]>([]);

  const [emailRecipients, setEmailRecipients] = useState<EmailRecipient[]>([]);
  const [newToEmail, setNewToEmail] = useState('');
  const [newCcEmail, setNewCcEmail] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const headerSectionRef = useRef<HTMLDivElement | null>(null);
  const laborSectionRef = useRef<HTMLDivElement | null>(null);
  const completeSectionRef = useRef<HTMLDivElement | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [projectRes, employeeRes, equipmentRes] = await Promise.all([
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<EquipmentResponse[]>>('/api/equipment?isActive=true'),
      ]);

      setAllProjects(projectRes.data);
      setEmployees(employeeRes.data);
      setEquipmentOptions(equipmentRes.data);

      if (draftId) {
        const sheetRes = await apiGet<ApiSuccessResponse<TmSheetResponse>>(
          `/api/tm-sheets/${draftId}`,
        );
        const draftSheet = sheetRes.data;
        if (!draftSheet.isDraft) {
          addToast('error', 'This T&M sheet is already finalized and cannot be edited.');
          router.push(`/tm/${draftSheet.id}`);
          return;
        }

        setSheet(draftSheet);
        const project = projectRes.data.find((item) => item.id === draftSheet.projectId);
        if (project) {
          setCustomerId(String(project.customerId));
        }
        setProjectId(String(draftSheet.projectId));
        setDescription(draftSheet.description ?? '');
        setCompleteSelection(draftSheet.isComplete ? 'yes' : 'no');
        setPictureUrls(draftSheet.pictureUrls ?? []);
        setLaborPhotos(draftSheet.laborPhotos ?? []);
        setMaterialPhotos(draftSheet.materialPhotos ?? []);
        setEquipmentPhotos(draftSheet.equipmentPhotos ?? []);
        setSubcontractorPhotos(draftSheet.subcontractorPhotos ?? []);
        setOtherPhotos(draftSheet.otherPhotos ?? []);
        setEmailRecipients(
          (draftSheet.emailRecipients ?? []).map((email) => ({
            email,
            name: null,
            source: 'manual' as const,
            type: 'to' as const,
          })),
        );
        if (draftSheet.emailCcRecipients?.length) {
          setEmailRecipients((prev) => [
            ...prev,
            ...draftSheet.emailCcRecipients!.map((email) => ({
              email,
              name: null,
              source: 'manual' as const,
              type: 'cc' as const,
            })),
          ]);
        }
        skipInitialEmailPreviewRef.current = true;

        if (draftSheet.employees.length > 0) {
          setEmployeeRows(
            draftSheet.employees.map((entry) => ({
              employeeId: String(entry.employeeId),
              date: entry.date.split('T')[0],
              straightTimeHours: entry.straightTimeHours ? String(entry.straightTimeHours) : '',
              overtimeHours: entry.overtimeHours ? String(entry.overtimeHours) : '',
              doubleTimeHours: entry.doubleTimeHours ? String(entry.doubleTimeHours) : '',
              rate: entry.rate != null ? String(entry.rate) : '',
            })),
          );
        }
        setEquipmentRows(
          draftSheet.equipment.map((entry) => ({
            equipment: entry.equipment,
            date: entry.date.split('T')[0],
            unitOfMeasure: entry.unitOfMeasure ?? '',
            quantity: String(entry.quantity),
          })),
        );
        setMaterialRows(
          draftSheet.materials.map((entry) => ({
            material: entry.material,
            date: entry.date.split('T')[0],
            unitOfMeasure: entry.unitOfMeasure ?? '',
            quantity: String(entry.quantity),
          })),
        );
        setSubcontractorRows(
          draftSheet.subcontractors.map((entry) => ({
            subcontractor: entry.subcontractor,
            hours: entry.hours != null ? String(entry.hours) : '',
            date: entry.date.split('T')[0],
          })),
        );
        setOtherRows(
          (draftSheet.others ?? []).map((entry) => ({
            name: entry.name,
            description: entry.description ?? '',
            quantity: String(entry.quantity),
            unitOfMeasure: entry.unitOfMeasure ?? '',
            total: entry.total != null ? String(entry.total) : '',
            date: entry.date.split('T')[0],
          })),
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load T&M data';
      addToast('error', message);
      router.push('/tm');
    } finally {
      setLoading(false);
    }
  }, [addToast, draftId, router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!projectId) {
      if (!isEditingDraft) {
        setEmailRecipients([]);
      }
      return;
    }

    if (skipInitialEmailPreviewRef.current) {
      skipInitialEmailPreviewRef.current = false;
      return;
    }

    apiGet<ApiSuccessResponse<TmEmailPreviewResponse>>(`/api/tm-sheets/email-preview/${projectId}`)
      .then((response) =>
        setEmailRecipients(
          response.data.recipients.map((r) => ({
            ...r,
            type: r.source === 'customer_rep' ? ('to' as const) : ('cc' as const),
          })),
        ),
      )
      .catch(() => setEmailRecipients([]));
  }, [isEditingDraft, projectId]);

  const activeProjects = useMemo(
    () => allProjects.filter((project) => project.jobStatus === 'ACTIVE'),
    [allProjects],
  );

  const customerOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const project of activeProjects) {
      if (!map.has(project.customerId)) {
        map.set(project.customerId, project.customerName);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value: String(value), label }));
  }, [activeProjects]);

  const filteredProjects = useMemo(() => {
    if (!customerId) return activeProjects;
    return activeProjects.filter(
      (project) => project.customerId === Number.parseInt(customerId, 10),
    );
  }, [activeProjects, customerId]);

  const projectOptions = useMemo(
    () =>
      filteredProjects.map((project) => ({
        value: String(project.id),
        label: `${project.jobNumber} - ${project.name}`,
      })),
    [filteredProjects],
  );

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        value: String(employee.id),
        label: `${getFullName(employee)} (${employee.employeeNumber})`,
      })),
    [employees],
  );

  const equipmentSearchOptions = useMemo(
    () => equipmentOptions.map((eq) => ({ value: eq.name, label: eq.name })),
    [equipmentOptions],
  );

  function handleCustomerChange(nextCustomerId: string) {
    setCustomerId(nextCustomerId);
    setProjectId('');
  }

  function addRecipient(
    email: string,
    name: string | null,
    source: EmailRecipient['source'],
    type: 'to' | 'cc',
  ) {
    setEmailRecipients((previous) => {
      if (previous.some((recipient) => recipient.email.toLowerCase() === email.toLowerCase())) {
        return previous;
      }
      return [...previous, { email, name, source, type }];
    });
  }

  function removeRecipient(email: string) {
    setEmailRecipients((previous) =>
      previous.filter((recipient) => recipient.email.toLowerCase() !== email.toLowerCase()),
    );
  }

  function updateEmployeeRow(index: number, field: keyof TmEmployeeRow, value: string) {
    setEmployeeRows((previous) =>
      previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateEquipmentRow(index: number, field: keyof TmEquipmentRow, value: string) {
    setEquipmentRows((previous) =>
      previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateMaterialRow(index: number, field: keyof TmMaterialRow, value: string) {
    setMaterialRows((previous) =>
      previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateSubcontractorRow(index: number, field: keyof TmSubcontractorRow, value: string) {
    setSubcontractorRows((previous) =>
      previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateOtherRow(index: number, field: keyof TmOtherRow, value: string) {
    setOtherRows((previous) =>
      previous.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)),
    );
  }

  function validate({ forFinalize }: { forFinalize: boolean }): boolean {
    const nextErrors: Record<string, string> = {};
    if (!projectId) {
      nextErrors.projectId = 'Project is required';
    }

    const validEmployeeRows = employeeRows.filter(
      (row) => row.employeeId && employeeHours(row) > 0,
    );
    if (validEmployeeRows.some((row) => !row.date)) {
      nextErrors.employees = 'Each labor row with hours must include a date.';
    }

    if (equipmentRows.filter((row) => row.equipment.trim()).some((row) => !row.date)) {
      nextErrors.equipment = 'Each equipment row must include a date.';
    }
    if (materialRows.filter((row) => row.material.trim()).some((row) => !row.date)) {
      nextErrors.materials = 'Each material row must include a date.';
    }
    if (subcontractorRows.filter((row) => row.subcontractor.trim()).some((row) => !row.date)) {
      nextErrors.subcontractors = 'Each subcontractor row must include a date.';
    }
    if (otherRows.filter((row) => row.name.trim()).some((row) => !row.date)) {
      nextErrors.others = 'Each other row must include a date.';
    }
    if (forFinalize && completeSelection === null) {
      nextErrors.isComplete = 'Select YES or NO before finalizing.';
    }

    setErrors(nextErrors);
    const hasErrors = Object.keys(nextErrors).length > 0;
    if (hasErrors) {
      if (nextErrors.projectId) {
        headerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (nextErrors.employees) {
        laborSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (nextErrors.isComplete) {
        completeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      const firstError = Object.values(nextErrors)[0];
      if (firstError) {
        addToast('error', firstError);
      }
    }

    return !hasErrors;
  }

  function buildRequestBody(isDraft: boolean) {
    return {
      projectId: Number.parseInt(projectId, 10),
      description: description.trim() || null,
      pictureUrls: [
        ...pictureUrls,
        ...laborPhotos,
        ...materialPhotos,
        ...equipmentPhotos,
        ...subcontractorPhotos,
        ...otherPhotos,
      ],
      laborPhotos,
      materialPhotos,
      equipmentPhotos,
      subcontractorPhotos,
      otherPhotos,
      emailRecipients: emailRecipients.filter((r) => r.type === 'to').map((r) => r.email),
      emailCcRecipients: emailRecipients.filter((r) => r.type === 'cc').map((r) => r.email),
      isDraft,
      isComplete: completeSelection === 'yes',
      employees: employeeRows
        .filter((row) => row.employeeId && employeeHours(row) > 0)
        .map((row) => ({
          employeeId: Number.parseInt(row.employeeId, 10),
          date: row.date,
          straightTimeHours: parseNumber(row.straightTimeHours),
          overtimeHours: parseNumber(row.overtimeHours),
          doubleTimeHours: parseNumber(row.doubleTimeHours),
          rate: parseNumber(row.rate) > 0 ? parseNumber(row.rate) : null,
          amount: employeeAmount(row),
        })),
      equipment: equipmentRows
        .filter((row) => row.equipment.trim())
        .map((row) => ({
          equipment: row.equipment.trim(),
          date: row.date,
          unitOfMeasure: row.unitOfMeasure.trim() || null,
          quantity: Number.parseInt(row.quantity, 10) || 1,
        })),
      materials: materialRows
        .filter((row) => row.material.trim())
        .map((row) => ({
          material: row.material.trim(),
          date: row.date,
          unitOfMeasure: row.unitOfMeasure.trim() || null,
          quantity: Number.parseInt(row.quantity, 10) || 1,
        })),
      subcontractors: subcontractorRows
        .filter((row) => row.subcontractor.trim())
        .map((row) => ({
          subcontractor: row.subcontractor.trim(),
          date: row.date,
          hours: row.hours ? parseNumber(row.hours) : null,
        })),
      others: otherRows
        .filter((row) => row.name.trim())
        .map((row) => ({
          name: row.name.trim(),
          description: row.description.trim() || null,
          quantity: parseNumber(row.quantity) || 1,
          unitOfMeasure: row.unitOfMeasure.trim() || null,
          total: row.total ? parseNumber(row.total) : null,
          date: row.date,
        })),
    };
  }

  async function upsertDraftSheet(
    body: Record<string, unknown> = buildRequestBody(true),
    existingDraftId: string | null = draftId,
  ): Promise<string> {
    if (existingDraftId) {
      await apiPut(`/api/tm-sheets/${existingDraftId}`, body);
      return existingDraftId;
    }

    const response = await apiPost<ApiSuccessResponse<TmSheetResponse>>('/api/tm-sheets', body);
    return response.data.id;
  }

  async function handleSaveDraft() {
    if (!validate({ forFinalize: false })) return;

    const draftBody = buildRequestBody(true);
    setSubmitting(true);
    try {
      await upsertDraftSheet(draftBody);
      addToast('success', 'T&M sheet saved as draft');
      router.push('/tm');
    } catch (error) {
      if (isOfflineError(error)) {
        const queued = queueOfflineSubmission({
          type: 'save-tm-draft',
          payload: {
            draftId,
            body: draftBody,
          },
        });
        addToast(
          'info',
          queued
            ? 'You are offline. T&M draft saved locally and will sync when you reconnect.'
            : 'You are offline. This T&M draft is already queued and will sync when you reconnect.',
        );
        return;
      }

      const message = error instanceof Error ? error.message : 'Failed to save draft';
      addToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinalize() {
    if (!validate({ forFinalize: true })) return;

    const draftBody = buildRequestBody(true);
    let resolvedDraftId: string | null = draftId;
    setSubmitting(true);
    try {
      resolvedDraftId = await upsertDraftSheet(draftBody, resolvedDraftId);
      await apiPost(`/api/tm-sheets/${resolvedDraftId}/finalize`);
      addToast('success', 'Finalized. Collect employee and customer signatures next.');
      router.push(`/tm/${resolvedDraftId}`);
    } catch (error) {
      if (isOfflineError(error)) {
        const queued = queueOfflineSubmission({
          type: 'save-tm-draft',
          payload: {
            draftId: resolvedDraftId,
            body: draftBody,
          },
        });
        addToast(
          'info',
          queued
            ? 'You are offline. T&M ticket was saved locally as a draft and will sync when you reconnect. Finalize it once online.'
            : 'You are offline. This T&M draft is already queued and will sync when you reconnect.',
        );
        return;
      }

      const message = error instanceof Error ? error.message : 'Failed to finalize T&M sheet';
      addToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePreviewPdf() {
    setPreviewingPdf(true);
    try {
      // Save as draft first to get an ID
      const body = buildRequestBody(true);
      const sheetId = await upsertDraftSheet(body);

      // Open the PDF in a new tab
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      window.open(`${API_URL}/api/tm-sheets/${sheetId}/pdf?preview=true`, '_blank');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to preview PDF';
      addToast('error', message);
    } finally {
      setPreviewingPdf(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">
          {isEditingDraft ? `Edit Draft T&M #${sheet?.tmNumber ?? ''}` : 'Create T&M Ticket'}
        </h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/tm')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <div ref={headerSectionRef}>
          <Card>
            <CardHeader>
              <CardTitle>Header</CardTitle>
            </CardHeader>
            <div className="flex flex-col gap-3">
              {isEditingDraft && sheet?.tmNumber && (
                <div className="rounded-lg border border-border bg-surface-secondary px-3 py-2.5">
                  <p className="text-[11px] font-medium text-text-secondary">T&M Ticket #</p>
                  <p className="text-sm font-semibold text-text-primary">{sheet.tmNumber}</p>
                </div>
              )}
              <Select
                label="Customer"
                value={customerId}
                onChange={(event) => handleCustomerChange(event.target.value)}
                options={customerOptions}
                placeholder="Select customer"
              />
              <SearchableSelect
                label="Project / Job Number"
                value={projectId}
                onChange={setProjectId}
                options={projectOptions}
                placeholder={customerId ? 'Search project' : 'Select customer first'}
                error={errors.projectId}
              />
              {projectId && (
                <div className="rounded-lg border border-border bg-surface-secondary px-3 py-2.5">
                  <p className="text-[11px] font-medium text-text-secondary">Job Name</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {filteredProjects.find((p) => String(p.id) === projectId)?.name ?? ''}
                  </p>
                </div>
              )}
              <Textarea
                label="Description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe the T&M work"
              />
            </div>
          </Card>
        </div>

        <div ref={laborSectionRef}>
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Labor</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEmployeeRows((previous) => [...previous, emptyEmployeeRow()])}
                >
                  Add Empty Row
                </Button>
              </div>
            </CardHeader>
            {errors.employees && <p className="mb-2 text-sm text-danger">{errors.employees}</p>}
            {employeeRows.map((row, index) => (
              <div key={index} className="mb-3 rounded border border-border p-3 last:mb-0">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-text-secondary">Labor {index + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEmployeeRows((previous) =>
                        previous.filter((_, rowIndex) => rowIndex !== index),
                      )
                    }
                    className="text-xs text-danger min-h-[44px] flex items-center"
                  >
                    Remove
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  <Select
                    value={row.employeeId}
                    onChange={(event) => updateEmployeeRow(index, 'employeeId', event.target.value)}
                    options={employeeOptions}
                    placeholder="Select employee"
                  />
                  <DateInput
                    label="Date"
                    value={row.date}
                    onChange={(event) => updateEmployeeRow(index, 'date', event.target.value)}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <NumericInput
                      label="ST Hours"
                      mode="hours"
                      step={0.5}
                      min={0}
                      value={row.straightTimeHours}
                      onChange={(val) => updateEmployeeRow(index, 'straightTimeHours', val)}
                      placeholder="0"
                    />
                    <NumericInput
                      label="OT Hours"
                      mode="hours"
                      step={0.5}
                      min={0}
                      value={row.overtimeHours}
                      onChange={(val) => updateEmployeeRow(index, 'overtimeHours', val)}
                      placeholder="0"
                    />
                    <NumericInput
                      label="DT Hours"
                      mode="hours"
                      step={0.5}
                      min={0}
                      value={row.doubleTimeHours}
                      onChange={(val) => updateEmployeeRow(index, 'doubleTimeHours', val)}
                      placeholder="0"
                    />
                  </div>
                </div>
              </div>
            ))}
            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-text-secondary">
                Attach Photos
              </label>
              <FileUpload
                folder="tm-sheets"
                accept="image/*,.pdf"
                multiple
                value={laborPhotos}
                onChange={(v) => setLaborPhotos((v as string[]) || [])}
              />
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Equipment</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setEquipmentRows((previous) => [
                    ...previous,
                    { equipment: '', date: '', unitOfMeasure: '', quantity: '1' },
                  ])
                }
              >
                Add Empty Row
              </Button>
            </div>
          </CardHeader>
          {errors.equipment && <p className="mb-2 text-sm text-danger">{errors.equipment}</p>}
          {equipmentRows.map((row, index) => (
            <div key={index} className="mb-3 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">
                  Equipment {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEquipmentRows((previous) =>
                      previous.filter((_, rowIndex) => rowIndex !== index),
                    )
                  }
                  className="text-xs text-danger min-h-[44px] flex items-center"
                >
                  Remove
                </button>
              </div>
              <SearchableSelect
                label="Piece of Equipment"
                value={row.equipment}
                options={equipmentSearchOptions}
                onChange={(next) => updateEquipmentRow(index, 'equipment', next)}
                placeholder="Select or type equipment"
                allowCustomValue
              />
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(event) => updateEquipmentRow(index, 'date', event.target.value)}
                />
                <div className="grid grid-cols-2 gap-2 sm:contents">
                  <Input
                    label="Unit"
                    value={row.unitOfMeasure}
                    onChange={(event) =>
                      updateEquipmentRow(index, 'unitOfMeasure', event.target.value)
                    }
                    placeholder="hrs, days"
                  />
                  <NumericInput
                    label="Qty"
                    mode="integer"
                    min={1}
                    value={row.quantity}
                    onChange={(val) => updateEquipmentRow(index, 'quantity', val)}
                    placeholder="1"
                  />
                </div>
              </div>
            </div>
          ))}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-text-secondary">
              Attach Invoice
            </label>
            <FileUpload
              folder="tm-sheets"
              accept="image/*,.pdf"
              multiple
              value={equipmentPhotos}
              onChange={(v) => setEquipmentPhotos((v as string[]) || [])}
            />
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Materials</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setMaterialRows((previous) => [
                    ...previous,
                    { material: '', date: '', unitOfMeasure: '', quantity: '1' },
                  ])
                }
              >
                Add Empty Row
              </Button>
            </div>
          </CardHeader>
          {errors.materials && <p className="mb-2 text-sm text-danger">{errors.materials}</p>}
          {materialRows.map((row, index) => (
            <div key={index} className="mb-3 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">
                  Material {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMaterialRows((previous) =>
                      previous.filter((_, rowIndex) => rowIndex !== index),
                    )
                  }
                  className="text-xs text-danger min-h-[44px] flex items-center"
                >
                  Remove
                </button>
              </div>
              <Input
                label="Name"
                value={row.material}
                onChange={(event) => updateMaterialRow(index, 'material', event.target.value)}
                placeholder="Material name"
              />
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(event) => updateMaterialRow(index, 'date', event.target.value)}
                />
                <div className="grid grid-cols-2 gap-2 sm:contents">
                  <Input
                    label="Unit"
                    value={row.unitOfMeasure}
                    onChange={(event) =>
                      updateMaterialRow(index, 'unitOfMeasure', event.target.value)
                    }
                    placeholder="ft, pcs"
                  />
                  <NumericInput
                    label="Qty"
                    mode="integer"
                    min={1}
                    value={row.quantity}
                    onChange={(val) => updateMaterialRow(index, 'quantity', val)}
                    placeholder="1"
                  />
                </div>
              </div>
            </div>
          ))}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-text-secondary">
              Attach Invoice
            </label>
            <FileUpload
              folder="tm-sheets"
              accept="image/*,.pdf"
              multiple
              value={materialPhotos}
              onChange={(v) => setMaterialPhotos((v as string[]) || [])}
            />
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Subcontractors</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSubcontractorRows((previous) => [
                    ...previous,
                    { subcontractor: '', hours: '', date: '' },
                  ])
                }
              >
                Add Empty Row
              </Button>
            </div>
          </CardHeader>
          {errors.subcontractors && (
            <p className="mb-2 text-sm text-danger">{errors.subcontractors}</p>
          )}
          {subcontractorRows.map((row, index) => (
            <div key={index} className="mb-3 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">
                  Subcontractor {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSubcontractorRows((previous) =>
                      previous.filter((_, rowIndex) => rowIndex !== index),
                    )
                  }
                  className="text-xs text-danger min-h-[44px] flex items-center"
                >
                  Remove
                </button>
              </div>
              <Input
                label="Name"
                value={row.subcontractor}
                onChange={(event) =>
                  updateSubcontractorRow(index, 'subcontractor', event.target.value)
                }
                placeholder="Subcontractor name"
              />
              <div className="mt-2">
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(event) => updateSubcontractorRow(index, 'date', event.target.value)}
                />
              </div>
            </div>
          ))}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-text-secondary">
              Attach Invoice
            </label>
            <FileUpload
              folder="tm-sheets"
              accept="image/*,.pdf"
              multiple
              value={subcontractorPhotos}
              onChange={(v) => setSubcontractorPhotos((v as string[]) || [])}
            />
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Other</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setOtherRows((previous) => [
                    ...previous,
                    {
                      name: '',
                      description: '',
                      quantity: '1',
                      unitOfMeasure: '',
                      total: '',
                      date: '',
                    },
                  ])
                }
              >
                Add Empty Row
              </Button>
            </div>
          </CardHeader>
          {errors.others && <p className="mb-2 text-sm text-danger">{errors.others}</p>}
          {otherRows.map((row, index) => (
            <div key={index} className="mb-3 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-text-secondary">Other {index + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    setOtherRows((previous) => previous.filter((_, rowIndex) => rowIndex !== index))
                  }
                  className="text-xs text-danger min-h-[44px] flex items-center"
                >
                  Remove
                </button>
              </div>
              <Input
                label="Name"
                value={row.name}
                onChange={(event) => updateOtherRow(index, 'name', event.target.value)}
                placeholder="Item name"
              />
              <div className="mt-2">
                <Input
                  label="Description"
                  value={row.description}
                  onChange={(event) => updateOtherRow(index, 'description', event.target.value)}
                  placeholder="Description (optional)"
                />
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(event) => updateOtherRow(index, 'date', event.target.value)}
                />
                <Input
                  label="Unit"
                  value={row.unitOfMeasure}
                  onChange={(event) => updateOtherRow(index, 'unitOfMeasure', event.target.value)}
                  placeholder="hrs, pcs"
                />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <NumericInput
                  label="Qty"
                  mode="decimal"
                  min={0}
                  step={0.5}
                  value={row.quantity}
                  onChange={(val) => updateOtherRow(index, 'quantity', val)}
                  placeholder="1"
                />
                <NumericInput
                  label="Total"
                  mode="decimal"
                  value={row.total}
                  onChange={(val) => updateOtherRow(index, 'total', val)}
                  placeholder="0.00"
                />
              </div>
            </div>
          ))}
          <div className="mt-4">
            <label className="mb-1 block text-sm font-medium text-text-secondary">
              Attach Invoice
            </label>
            <FileUpload
              folder="tm-sheets"
              accept="image/*,.pdf"
              multiple
              value={otherPhotos}
              onChange={(v) => setOtherPhotos((v as string[]) || [])}
            />
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Email Recipients</CardTitle>
          </CardHeader>

          {/* To Recipients */}
          <div className="mb-4">
            <label className="mb-2 block text-sm font-medium text-text-primary">
              To Recipients
            </label>
            <div className="min-h-[44px] rounded-md border border-border p-2">
              <div className="flex flex-wrap gap-1.5">
                {emailRecipients
                  .filter((r) => r.type === 'to')
                  .map((r) => (
                    <span
                      key={r.email}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                        r.source === 'customer_rep'
                          ? 'bg-blue-100 text-blue-700'
                          : r.source === 'spectra_rep'
                            ? 'bg-indigo-100 text-indigo-700'
                            : r.source === 'project_recipient'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {r.source !== 'manual' && (
                        <span className="mr-0.5 font-medium">
                          {r.source === 'customer_rep'
                            ? 'Customer'
                            : r.source === 'spectra_rep'
                              ? 'Spectra'
                              : 'Project'}
                          :
                        </span>
                      )}
                      {r.name ? `${r.name} <${r.email}>` : r.email}
                      <button
                        type="button"
                        onClick={() => removeRecipient(r.email)}
                        className="ml-0.5 flex min-h-[24px] items-center rounded-full p-0.5 opacity-60"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <Input
                type="email"
                placeholder="Add email address"
                value={newToEmail}
                onChange={(event) => setNewToEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  const value = newToEmail.trim();
                  if (value && value.includes('@')) {
                    addRecipient(value, null, 'manual', 'to');
                    setNewToEmail('');
                  }
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const value = newToEmail.trim();
                  if (value && value.includes('@')) {
                    addRecipient(value, null, 'manual', 'to');
                    setNewToEmail('');
                  }
                }}
              >
                Add
              </Button>
            </div>
          </div>

          {/* CC Recipients */}
          <div>
            <label className="mb-2 block text-sm font-medium text-text-primary">
              CC Recipients
            </label>
            <div className="min-h-[44px] rounded-md border border-border p-2">
              <div className="flex flex-wrap gap-1.5">
                {emailRecipients
                  .filter((r) => r.type === 'cc')
                  .map((r) => (
                    <span
                      key={r.email}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                        r.source === 'customer_rep'
                          ? 'bg-blue-100 text-blue-700'
                          : r.source === 'spectra_rep'
                            ? 'bg-indigo-100 text-indigo-700'
                            : r.source === 'project_recipient'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {r.source !== 'manual' && (
                        <span className="mr-0.5 font-medium">
                          {r.source === 'customer_rep'
                            ? 'Customer'
                            : r.source === 'spectra_rep'
                              ? 'Spectra'
                              : 'Project'}
                          :
                        </span>
                      )}
                      {r.name ? `${r.name} <${r.email}>` : r.email}
                      <button
                        type="button"
                        onClick={() => removeRecipient(r.email)}
                        className="ml-0.5 flex min-h-[24px] items-center rounded-full p-0.5 opacity-60"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <Input
                type="email"
                placeholder="Add email address"
                value={newCcEmail}
                onChange={(event) => setNewCcEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  const value = newCcEmail.trim();
                  if (value && value.includes('@')) {
                    addRecipient(value, null, 'manual', 'cc');
                    setNewCcEmail('');
                  }
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const value = newCcEmail.trim();
                  if (value && value.includes('@')) {
                    addRecipient(value, null, 'manual', 'cc');
                    setNewCcEmail('');
                  }
                }}
              >
                Add
              </Button>
            </div>
          </div>
        </Card>

        <div ref={completeSectionRef}>
          <Card>
            <p className="mb-2 text-sm font-semibold text-text-primary">Mark sheet as COMPLETE</p>
            <p className="mb-3 text-xs text-text-secondary">
              Select one option before finalizing. This confirms the sheet is ready for signatures.
            </p>
            <div className="flex gap-6">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="completeSelection"
                  checked={completeSelection === 'yes'}
                  onChange={() => setCompleteSelection('yes')}
                  className="h-4 w-4 border-border text-primary"
                />
                <span className="text-sm text-text-primary">Work is complete</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="completeSelection"
                  checked={completeSelection === 'no'}
                  onChange={() => setCompleteSelection('no')}
                  className="h-4 w-4 border-border text-primary"
                />
                <span className="text-sm text-text-primary">Work is ongoing</span>
              </label>
            </div>
            {errors.isComplete && <p className="mt-2 text-xs text-danger">{errors.isComplete}</p>}
          </Card>
        </div>

        <Button
          variant="outline"
          className="w-full mb-3"
          loading={previewingPdf}
          onClick={handlePreviewPdf}
          disabled={!projectId}
        >
          Preview PDF
        </Button>

        <div className="flex gap-3 pb-4">
          <Button
            variant="outline"
            className="flex-1"
            loading={submitting}
            onClick={handleSaveDraft}
          >
            Save as Draft
          </Button>
          <Button
            className="flex-1"
            loading={submitting}
            onClick={handleFinalize}
            disabled={completeSelection === null}
          >
            Finalize
          </Button>
        </div>
      </div>
    </div>
  );
}
