'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { FileUpload } from '@/components/ui/file-upload';
import { FileViewer } from '@/components/ui/file-viewer';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import SignaturePad from 'signature_pad';
import type {
  ProjectListItem,
  EmployeeLookupItem,
  CustomerRepresentativeResponse,
  TmProjectDataResponse,
  TmEmailPreviewResponse,
  TmSheetResponse,
  ApiSuccessResponse,
  EquipmentResponse,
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

interface TmSubcontractorRow {
  subcontractor: string;
  hours: string;
  date: string;
}

interface TmMaterialRow {
  material: string;
  date: string;
  unitOfMeasure: string;
  quantity: string;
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
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewingPdf, setPreviewingPdf] = useState(false);

  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [equipmentOptionsList, setEquipmentOptionsList] = useState<EquipmentResponse[]>([]);

  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');

  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [_selectedRepId, setSelectedRepId] = useState('');
  const [customerRepName, setCustomerRepName] = useState('');
  const [customerRepEmail, setCustomerRepEmail] = useState('');
  const [customerRepPhone, setCustomerRepPhone] = useState('');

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

  const [spectraSignerEmployeeId, setSpectraSignerEmployeeId] = useState('');
  const [spectraSignatureData, setSpectraSignatureData] = useState<string | null>(null);
  const [spectraSignaturePadOpen, setSpectraSignaturePadOpen] = useState(false);
  const spectraCanvasRef = useRef<HTMLCanvasElement>(null);
  const spectraSigPadRef = useRef<SignaturePad | null>(null);

  const [completeSelection, setCompleteSelection] = useState<'yes' | 'no' | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [signaturePadOpen, setSignaturePadOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sigPadRef = useRef<SignaturePad | null>(null);

  const [emailRecipients, setEmailRecipients] = useState<EmailRecipient[]>([]);
  const [newToEmail, setNewToEmail] = useState('');
  const [newCcEmail, setNewCcEmail] = useState('');

  const [loadingProjectData, setLoadingProjectData] = useState(false);
  const [projectDataLoaded, setProjectDataLoaded] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    try {
      const [projectsRes, employeesRes, equipRes] = await Promise.all([
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<EquipmentResponse[]>>('/api/equipment?isActive=true'),
      ]);
      setAllProjects(projectsRes.data);
      setEmployees(employeesRes.data);
      setEquipmentOptionsList(equipRes.data);
    } catch {
      addToast('error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Fetch customer reps when customer changes
  useEffect(() => {
    if (customerId) {
      apiGet<ApiSuccessResponse<CustomerRepresentativeResponse[]>>(
        `/api/customers/${customerId}/representatives`,
      )
        .then((res) => setCustomerReps(res.data))
        .catch(() => setCustomerReps([]));
    } else {
      setCustomerReps([]);
    }
    setSelectedRepId('');
    setCustomerRepName('');
    setCustomerRepEmail('');
    setCustomerRepPhone('');
  }, [customerId]);

  function addRecipient(
    email: string,
    name: string | null,
    source: EmailRecipient['source'],
    type: 'to' | 'cc',
  ) {
    setEmailRecipients((prev) => {
      if (prev.some((r) => r.email.toLowerCase() === email.toLowerCase())) return prev;
      return [...prev, { email, name, source, type }];
    });
  }

  function removeRecipient(email: string) {
    setEmailRecipients((prev) => prev.filter((r) => r.email.toLowerCase() !== email.toLowerCase()));
  }

  // Fetch email recipients preview when project changes
  useEffect(() => {
    if (projectId) {
      apiGet<ApiSuccessResponse<TmEmailPreviewResponse>>(
        `/api/tm-sheets/email-preview/${projectId}`,
      )
        .then((res) =>
          setEmailRecipients(
            res.data.recipients.map((r) => ({
              ...r,
              type: r.source === 'customer_rep' ? ('to' as const) : ('cc' as const),
            })),
          ),
        )
        .catch(() => setEmailRecipients([]));
    } else {
      setEmailRecipients([]);
    }
  }, [projectId]);

  // Auto-pull project data when project is selected
  async function handlePullProjectData() {
    if (!projectId) return;
    setLoadingProjectData(true);
    try {
      const res = await apiGet<ApiSuccessResponse<TmProjectDataResponse>>(
        `/api/tm-sheets/project-data/${projectId}`,
      );
      const data = res.data;

      // Map time entries to employee rows (group by employee + date)
      if (data.timeEntries.length > 0) {
        const rows: TmEmployeeRow[] = data.timeEntries.map((e) => ({
          employeeId: String(e.employeeId),
          date: e.date.split('T')[0],
          straightTimeHours: e.standardTimeHours > 0 ? String(e.standardTimeHours) : '',
          overtimeHours: e.overtimeHours > 0 ? String(e.overtimeHours) : '',
          doubleTimeHours: e.doubleTimeHours > 0 ? String(e.doubleTimeHours) : '',
          rate: '',
        }));
        setEmployeeRows(rows);
      }

      // Map material entries
      if (data.materialEntries.length > 0) {
        setMaterialRows(
          data.materialEntries.map((e) => ({
            material: e.material,
            date: e.date.split('T')[0],
            unitOfMeasure: e.unitOfMeasure ?? '',
            quantity: String(e.quantity),
          })),
        );
      }

      // Map equipment/rental entries
      if (data.equipmentEntries.length > 0) {
        setEquipmentRows(
          data.equipmentEntries.map((e) => ({
            equipment: e.equipment,
            date: e.date.split('T')[0],
            unitOfMeasure: '',
            quantity: String(e.quantity),
          })),
        );
      }

      // Map subcontractor entries
      if (data.subcontractorEntries.length > 0) {
        setSubcontractorRows(
          data.subcontractorEntries.map((e) => ({
            subcontractor: e.subcontractor,
            hours: '',
            date: e.date.split('T')[0],
          })),
        );
      }

      // Auto-attach receipt URLs to pictures
      if (data.receiptUrls.length > 0) {
        setPictureUrls((prev) => {
          const existing = new Set(prev);
          const newUrls = data.receiptUrls.filter((url) => !existing.has(url));
          return [...prev, ...newUrls];
        });
      }

      setProjectDataLoaded(projectId);
      addToast(
        'success',
        `Pulled ${data.timeEntries.length} time, ${data.materialEntries.length} material, ${data.equipmentEntries.length} equipment, ${data.subcontractorEntries.length} subcontractor entries`,
      );
    } catch {
      addToast('error', 'Failed to pull project data');
    } finally {
      setLoadingProjectData(false);
    }
  }

  // Initialize customer signature pad when modal opens
  useEffect(() => {
    if (signaturePadOpen && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(2, 2);
      const pad = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      sigPadRef.current = pad;
      return () => {
        pad.off();
        sigPadRef.current = null;
      };
    }
  }, [signaturePadOpen]);

  // Initialize spectra signer signature pad when modal opens
  useEffect(() => {
    if (spectraSignaturePadOpen && spectraCanvasRef.current) {
      const canvas = spectraCanvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(2, 2);
      const pad = new SignaturePad(canvas, { backgroundColor: 'rgb(255,255,255)' });
      spectraSigPadRef.current = pad;
      return () => {
        pad.off();
        spectraSigPadRef.current = null;
      };
    }
  }, [spectraSignaturePadOpen]);

  function _handleRepSelection(repId: string) {
    setSelectedRepId(repId);
    const rep = customerReps.find((r) => String(r.id) === repId);
    if (rep) {
      setCustomerRepName(rep.name);
      setCustomerRepEmail(rep.email);
      setCustomerRepPhone(rep.phoneNumber ?? '');
      addRecipient(rep.email, rep.name, 'customer_rep', 'to');
    } else {
      setCustomerRepName('');
      setCustomerRepEmail('');
      setCustomerRepPhone('');
    }
  }

  // Row helpers
  function updateEmployeeRow(index: number, field: keyof TmEmployeeRow, value: string) {
    setEmployeeRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateEquipmentRow(index: number, field: keyof TmEquipmentRow, value: string) {
    setEquipmentRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateMaterialRow(index: number, field: keyof TmMaterialRow, value: string) {
    setMaterialRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateSubcontractorRow(index: number, field: keyof TmSubcontractorRow, value: string) {
    setSubcontractorRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function updateOtherRow(index: number, field: keyof TmOtherRow, value: string) {
    setOtherRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!projectId) newErrors.projectId = 'Project is required';

    const validEmployees = employeeRows.filter((r) => {
      if (!r.employeeId) return false;
      const st = parseFloat(r.straightTimeHours) || 0;
      const ot = parseFloat(r.overtimeHours) || 0;
      const dt = parseFloat(r.doubleTimeHours) || 0;
      return st + ot + dt > 0;
    });
    if (validEmployees.length === 0) {
      newErrors.employees = 'At least one employee with hours is required';
    }
    const missingDate = validEmployees.some((r) => !r.date);
    if (missingDate) {
      newErrors.employees = 'All employee entries must have a date';
    }

    const validEquipment = equipmentRows.filter((r) => r.equipment.trim());
    if (validEquipment.some((r) => !r.date)) {
      newErrors.equipment = 'All equipment entries must have a date';
    }

    const validMaterials = materialRows.filter((r) => r.material.trim());
    if (validMaterials.some((r) => !r.date)) {
      newErrors.materials = 'All material entries must have a date';
    }

    const validSubs = subcontractorRows.filter((r) => r.subcontractor.trim());
    if (validSubs.some((r) => !r.date)) {
      newErrors.subcontractors = 'All subcontractor entries must have a date';
    }

    const validOthers = otherRows.filter((r) => r.name.trim());
    if (validOthers.some((r) => !r.date)) {
      newErrors.others = 'All other entries must have a date';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function buildBody(isDraft: boolean) {
    return {
      projectId: parseInt(projectId),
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
      customerRepresentativeName: customerRepName.trim() || null,
      customerRepresentativeEmail: customerRepEmail.trim() || null,
      customerRepresentativePhoneNumber: customerRepPhone.trim() || null,
      signatureData: signatureData ?? undefined,
      spectraSignerEmployeeId: spectraSignerEmployeeId ? parseInt(spectraSignerEmployeeId) : null,
      spectraSignatureData: spectraSignatureData ?? undefined,
      emailRecipients: emailRecipients.filter((r) => r.type === 'to').map((r) => r.email),
      emailCcRecipients: emailRecipients.filter((r) => r.type === 'cc').map((r) => r.email),
      isDraft,
      isComplete: completeSelection === 'yes',
      employees: employeeRows
        .filter((r) => {
          if (!r.employeeId) return false;
          const st = parseFloat(r.straightTimeHours) || 0;
          const ot = parseFloat(r.overtimeHours) || 0;
          const dt = parseFloat(r.doubleTimeHours) || 0;
          return st + ot + dt > 0;
        })
        .map((r) => ({
          employeeId: parseInt(r.employeeId),
          date: r.date,
          straightTimeHours: parseFloat(r.straightTimeHours) || 0,
          overtimeHours: parseFloat(r.overtimeHours) || 0,
          doubleTimeHours: parseFloat(r.doubleTimeHours) || 0,
          rate: parseNumber(r.rate) > 0 ? parseNumber(r.rate) : null,
          amount: employeeAmount(r) > 0 ? employeeAmount(r) : null,
        })),
      equipment: equipmentRows
        .filter((r) => r.equipment.trim())
        .map((r) => ({
          equipment: r.equipment.trim(),
          date: r.date,
          unitOfMeasure: r.unitOfMeasure.trim() || null,
          quantity: parseInt(r.quantity) || 1,
        })),
      subcontractors: subcontractorRows
        .filter((r) => r.subcontractor.trim())
        .map((r) => ({
          subcontractor: r.subcontractor.trim(),
          hours: r.hours ? parseFloat(r.hours) : null,
          date: r.date,
        })),
      materials: materialRows
        .filter((r) => r.material.trim())
        .map((r) => ({
          material: r.material.trim(),
          date: r.date,
          unitOfMeasure: r.unitOfMeasure.trim() || null,
          quantity: parseInt(r.quantity) || 1,
        })),
      others: otherRows
        .filter((r) => r.name.trim())
        .map((r) => ({
          name: r.name.trim(),
          description: r.description.trim() || null,
          quantity: parseFloat(r.quantity) || 1,
          unitOfMeasure: r.unitOfMeasure.trim() || null,
          total: r.total ? parseFloat(r.total) : null,
          date: r.date,
        })),
    };
  }

  async function handleSubmit(isDraft = false) {
    if (!isDraft && !validate()) return;

    setSubmitting(true);
    try {
      const body = buildBody(isDraft);
      await apiPost('/api/tm-sheets', body);
      addToast('success', isDraft ? 'T&M sheet saved as draft' : 'T&M sheet created');
      router.push('/tm-sheets');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create T&M sheet';
      addToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePreviewPdf() {
    setPreviewingPdf(true);
    try {
      // Save as draft first to get an ID
      const body = buildBody(true);
      const res = await apiPost<ApiSuccessResponse<TmSheetResponse>>('/api/tm-sheets', body);
      const sheetId = res.data.id;

      // Fetch the PDF preview
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheetId}/pdf?preview=true`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to generate PDF preview');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setPreviewPdfUrl(url);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to preview PDF';
      addToast('error', message);
    } finally {
      setPreviewingPdf(false);
    }
  }

  function handleSignatureDone() {
    if (sigPadRef.current && !sigPadRef.current.isEmpty()) {
      setSignatureData(sigPadRef.current.toDataURL('image/png'));
    }
    setSignaturePadOpen(false);
  }

  function handleSpectraSignatureDone() {
    if (spectraSigPadRef.current && !spectraSigPadRef.current.isEmpty()) {
      setSpectraSignatureData(spectraSigPadRef.current.toDataURL('image/png'));
    }
    setSpectraSignaturePadOpen(false);
  }

  if (loading) return <PageLoading />;

  // Extract unique customers from active projects
  const activeProjects = allProjects.filter((p) => p.jobStatus === 'ACTIVE');
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([cId, name]) => ({
    value: String(cId),
    label: name,
  }));

  const filteredProjects = customerId
    ? activeProjects.filter((p) => p.customerId === parseInt(customerId))
    : activeProjects;
  const projectOptions = filteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  const employeeOptions = employees.map((e) => ({
    value: String(e.id),
    label: `${getFullName(e)} (${e.employeeNumber})`,
  }));

  const _repOptions = customerReps
    .filter((r) => r.canSignTm)
    .map((r) => ({
      value: String(r.id),
      label: r.name,
    }));

  const equipmentSearchOptions = equipmentOptionsList.map((eq) => ({
    value: eq.name,
    label: eq.name,
  }));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-text-primary">New T&M Sheet</h1>
        <Button variant="ghost" onClick={() => router.push('/tm-sheets')}>
          Cancel
        </Button>
      </div>

      <div className="flex flex-col gap-6">
        {/* Project Selection */}
        <Card>
          <CardHeader>
            <CardTitle>Project</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-4">
            <Select
              label="Customer"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setProjectId('');
              }}
              options={customerOptions}
              placeholder="Select a customer"
            />
            <Select
              label="Project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={projectOptions}
              placeholder={customerId ? 'Select a project' : 'Select a customer first'}
              error={errors.projectId}
            />
            <Textarea
              label="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the T&M work"
            />
            {projectId && projectDataLoaded !== projectId && (
              <Button
                variant="outline"
                loading={loadingProjectData}
                onClick={handlePullProjectData}
              >
                Pull Project Data (Time, Materials, Equipment, Subcontractors)
              </Button>
            )}
            {projectId && projectDataLoaded === projectId && (
              <p className="text-xs text-text-secondary">
                Project data has been loaded. You can modify or remove any entries below.
              </p>
            )}
          </div>
        </Card>

        {/* Employees */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Employees</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEmployeeRows((prev) => [...prev, emptyEmployeeRow()])}
              >
                + Add Row
              </Button>
            </div>
          </CardHeader>
          {errors.employees && <p className="mb-3 text-sm text-red-600">{errors.employees}</p>}
          {employeeRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Employee {index + 1}
                </span>
                {employeeRows.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setEmployeeRows((prev) => prev.filter((_, i) => i !== index))}
                    className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                  >
                    Remove
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Select
                  label="Employee"
                  value={row.employeeId}
                  onChange={(e) => updateEmployeeRow(index, 'employeeId', e.target.value)}
                  options={employeeOptions}
                  placeholder="Select employee"
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateEmployeeRow(index, 'date', e.target.value)}
                />
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    label="ST Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.straightTimeHours}
                    onChange={(e) => updateEmployeeRow(index, 'straightTimeHours', e.target.value)}
                    placeholder="0"
                  />
                  <Input
                    label="OT Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.overtimeHours}
                    onChange={(e) => updateEmployeeRow(index, 'overtimeHours', e.target.value)}
                    placeholder="0"
                  />
                  <Input
                    label="DT Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.doubleTimeHours}
                    onChange={(e) => updateEmployeeRow(index, 'doubleTimeHours', e.target.value)}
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

        {/* Equipment */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Equipment</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setEquipmentRows((prev) => [
                    ...prev,
                    { equipment: '', date: '', unitOfMeasure: '', quantity: '1' },
                  ])
                }
              >
                + Add Row
              </Button>
            </div>
          </CardHeader>
          {errors.equipment && <p className="mb-3 text-sm text-red-600">{errors.equipment}</p>}
          {equipmentRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Equipment {index + 1}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setEquipmentRows((prev) => prev.filter((_, i) => i !== index))}
                  className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                >
                  Remove
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                <SearchableSelect
                  options={equipmentSearchOptions}
                  value={row.equipment}
                  onChange={(v) => updateEquipmentRow(index, 'equipment', v)}
                  placeholder="Equipment name"
                  allowCustomValue
                />
                <div className="grid grid-cols-3 gap-3">
                  <DateInput
                    label="Date"
                    value={row.date}
                    onChange={(e) => updateEquipmentRow(index, 'date', e.target.value)}
                  />
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateEquipmentRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="hrs, days"
                  />
                  <Input
                    label="Quantity"
                    type="number"
                    min="1"
                    value={row.quantity}
                    onChange={(e) => updateEquipmentRow(index, 'quantity', e.target.value)}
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

        {/* Materials */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Materials</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setMaterialRows((prev) => [
                    ...prev,
                    { material: '', date: '', unitOfMeasure: '', quantity: '1' },
                  ])
                }
              >
                + Add Row
              </Button>
            </div>
          </CardHeader>
          {errors.materials && <p className="mb-3 text-sm text-red-600">{errors.materials}</p>}
          {materialRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Material {index + 1}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setMaterialRows((prev) => prev.filter((_, i) => i !== index))}
                  className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                >
                  Remove
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Material Name"
                  value={row.material}
                  onChange={(e) => updateMaterialRow(index, 'material', e.target.value)}
                  placeholder="Material name"
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateMaterialRow(index, 'date', e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateMaterialRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="e.g., ft, pcs, lbs"
                  />
                  <Input
                    label="Quantity"
                    type="number"
                    min="1"
                    value={row.quantity}
                    onChange={(e) => updateMaterialRow(index, 'quantity', e.target.value)}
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

        {/* Subcontractors */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Subcontractors</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSubcontractorRows((prev) => [
                    ...prev,
                    { subcontractor: '', hours: '', date: '' },
                  ])
                }
              >
                + Add Row
              </Button>
            </div>
          </CardHeader>
          {errors.subcontractors && (
            <p className="mb-3 text-sm text-red-600">{errors.subcontractors}</p>
          )}
          {subcontractorRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Subcontractor {index + 1}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setSubcontractorRows((prev) => prev.filter((_, i) => i !== index))}
                  className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                >
                  Remove
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Subcontractor Name"
                  value={row.subcontractor}
                  onChange={(e) => updateSubcontractorRow(index, 'subcontractor', e.target.value)}
                  placeholder="Subcontractor name"
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateSubcontractorRow(index, 'date', e.target.value)}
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

        {/* Other */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Other</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setOtherRows((prev) => [
                    ...prev,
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
                + Add Row
              </Button>
            </div>
          </CardHeader>
          {errors.others && <p className="mb-3 text-sm text-red-600">{errors.others}</p>}
          {otherRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">Other {index + 1}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setOtherRows((prev) => prev.filter((_, i) => i !== index))}
                  className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                >
                  Remove
                </Button>
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Name"
                  value={row.name}
                  onChange={(e) => updateOtherRow(index, 'name', e.target.value)}
                  placeholder="Entry name"
                />
                <Input
                  label="Description"
                  value={row.description}
                  onChange={(e) => updateOtherRow(index, 'description', e.target.value)}
                  placeholder="Description (optional)"
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateOtherRow(index, 'date', e.target.value)}
                />
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    label="Quantity"
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.quantity}
                    onChange={(e) => updateOtherRow(index, 'quantity', e.target.value)}
                    placeholder="1"
                  />
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateOtherRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="e.g., ea, hrs"
                  />
                  <Input
                    label="Total"
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.total}
                    onChange={(e) => updateOtherRow(index, 'total', e.target.value)}
                    placeholder="0.00"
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
              value={otherPhotos}
              onChange={(v) => setOtherPhotos((v as string[]) || [])}
            />
          </div>
        </Card>

        {/* Spectra Employee Signer (Optional) */}
        <Card>
          <CardHeader>
            <CardTitle>Spectra Employee Signer (Optional)</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-4">
            <Select
              label="Select Spectra Employee"
              value={spectraSignerEmployeeId}
              onChange={(e) => {
                setSpectraSignerEmployeeId(e.target.value);
              }}
              options={employeeOptions}
              placeholder="None (skip internal signature)"
            />
            {spectraSignerEmployeeId && (
              <>
                {spectraSignatureData ? (
                  <div className="flex flex-col items-center gap-3">
                    <img
                      src={spectraSignatureData}
                      alt="Spectra Signature"
                      className="h-24 w-full rounded-lg border border-border object-contain"
                    />
                    <div className="flex gap-4">
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => setSpectraSignaturePadOpen(true)}
                        className="px-0 py-0 text-sm font-medium text-primary hover:text-primary/80"
                      >
                        Re-sign
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => setSpectraSignatureData(null)}
                        className="px-0 py-0 text-sm font-medium text-red-500 hover:text-red-700"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setSpectraSignaturePadOpen(true)}
                    className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border py-6 text-text-secondary hover:border-primary hover:text-primary"
                  >
                    <span className="text-sm">Capture Spectra employee signature</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Spectra Signature Pad Modal */}
        {spectraSignaturePadOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-2xl rounded-lg bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text-primary">
                  Spectra Employee Signature
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => spectraSigPadRef.current?.clear()}
                  className="px-0 py-0 text-sm font-medium text-primary"
                >
                  Clear
                </Button>
              </div>
              <div className="mb-4 rounded-lg border border-border bg-white">
                <canvas
                  ref={spectraCanvasRef}
                  className="h-48 w-full cursor-crosshair"
                  style={{ touchAction: 'none' }}
                />
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={() => setSpectraSignaturePadOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSpectraSignatureDone}>Done</Button>
              </div>
            </div>
          </div>
        )}

        {/* Customer Signature */}
        <Card>
          <CardHeader>
            <CardTitle>Customer Signature</CardTitle>
          </CardHeader>
          {signatureData ? (
            <div className="flex flex-col items-center gap-3">
              <img
                src={signatureData}
                alt="Signature"
                className="h-24 w-full rounded-lg border border-border object-contain"
              />
              <div className="flex gap-4">
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setSignaturePadOpen(true)}
                  className="px-0 py-0 text-sm font-medium text-primary hover:text-primary/80"
                >
                  Re-sign
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setSignatureData(null)}
                  className="px-0 py-0 text-sm font-medium text-red-500 hover:text-red-700"
                >
                  Remove
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              type="button"
              onClick={() => setSignaturePadOpen(true)}
              className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-text-secondary hover:border-primary hover:text-primary"
            >
              <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                />
              </svg>
              <span className="text-sm">Click to capture signature</span>
            </Button>
          )}
        </Card>

        {/* Signature Pad Modal */}
        {signaturePadOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-2xl rounded-lg bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text-primary">Capture Signature</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => sigPadRef.current?.clear()}
                  className="px-0 py-0 text-sm font-medium text-primary"
                >
                  Clear
                </Button>
              </div>
              <div className="mb-4 rounded-lg border border-border bg-white">
                <canvas
                  ref={canvasRef}
                  className="h-48 w-full cursor-crosshair"
                  style={{ touchAction: 'none' }}
                />
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={() => setSignaturePadOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSignatureDone}>Done</Button>
              </div>
            </div>
          </div>
        )}

        {/* Email Recipients */}
        {projectId && (
          <Card>
            <CardHeader>
              <CardTitle>Email Recipients</CardTitle>
            </CardHeader>

            {/* To Recipients */}
            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium text-text-primary">
                To Recipients
              </label>
              <div className="min-h-[40px] rounded-md border border-border p-2">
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
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => removeRecipient(r.email)}
                          className="ml-0.5 h-auto rounded-full px-0 py-0 opacity-60 hover:opacity-100"
                        >
                          &times;
                        </Button>
                      </span>
                    ))}
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Input
                  type="email"
                  placeholder="Add email address"
                  value={newToEmail}
                  onChange={(e) => setNewToEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const email = newToEmail.trim();
                      if (email && email.includes('@')) {
                        addRecipient(email, null, 'manual', 'to');
                        setNewToEmail('');
                      }
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const email = newToEmail.trim();
                    if (email && email.includes('@')) {
                      addRecipient(email, null, 'manual', 'to');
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
              <div className="min-h-[40px] rounded-md border border-border p-2">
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
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => removeRecipient(r.email)}
                          className="ml-0.5 h-auto rounded-full px-0 py-0 opacity-60 hover:opacity-100"
                        >
                          &times;
                        </Button>
                      </span>
                    ))}
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Input
                  type="email"
                  placeholder="Add email address"
                  value={newCcEmail}
                  onChange={(e) => setNewCcEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const email = newCcEmail.trim();
                      if (email && email.includes('@')) {
                        addRecipient(email, null, 'manual', 'cc');
                        setNewCcEmail('');
                      }
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const email = newCcEmail.trim();
                    if (email && email.includes('@')) {
                      addRecipient(email, null, 'manual', 'cc');
                      setNewCcEmail('');
                    }
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Work Complete */}
        <Card>
          <CardHeader>
            <CardTitle>Is the work complete?</CardTitle>
          </CardHeader>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setCompleteSelection('yes')}
              className={`flex-1 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-colors ${
                completeSelection === 'yes'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-text-secondary hover:border-text-secondary'
              }`}
            >
              Work is complete
            </button>
            <button
              type="button"
              onClick={() => setCompleteSelection('no')}
              className={`flex-1 rounded-lg border-2 px-4 py-3 text-sm font-medium transition-colors ${
                completeSelection === 'no'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border text-text-secondary hover:border-text-secondary'
              }`}
            >
              Work is ongoing
            </button>
          </div>
        </Card>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pb-8">
          <Button variant="ghost" onClick={() => router.push('/tm-sheets')}>
            Cancel
          </Button>
          <Button
            variant="outline"
            loading={previewingPdf}
            onClick={handlePreviewPdf}
            disabled={!projectId}
          >
            Preview PDF
          </Button>
          <Button variant="outline" loading={submitting} onClick={() => handleSubmit(true)}>
            Save as Draft
          </Button>
          <Button loading={submitting} onClick={() => handleSubmit(false)}>
            Create T&M Sheet
          </Button>
        </div>
      </div>

      {/* PDF Preview */}
      {previewPdfUrl && (
        <FileViewer
          src={previewPdfUrl}
          alt="T&M Sheet PDF Preview"
          onClose={() => {
            URL.revokeObjectURL(previewPdfUrl);
            setPreviewPdfUrl(null);
          }}
        />
      )}
    </div>
  );
}
