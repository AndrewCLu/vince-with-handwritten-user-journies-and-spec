'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getFullName } from '@spectra/shared';
import { apiGet, apiPut, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FileUpload } from '@/components/ui/file-upload';
import { FileViewer } from '@/components/ui/file-viewer';
import { CurrencyInput } from '@/components/ui/currency-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import SignaturePad from 'signature_pad';
import type {
  TmSheetResponse,
  ProjectListItem,
  EmployeeLookupItem,
  CustomerRepresentativeResponse,
  ProjectTmRecipientResponse,
  TmEmailPreviewResponse,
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

function fmtCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function EditTmSheetPage() {
  const router = useRouter();
  const params = useParams();
  const sheetId = params.id as string;
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [finalizingSheet, setFinalizingSheet] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);

  const [sheet, setSheet] = useState<TmSheetResponse | null>(null);
  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [equipmentOptionsList, setEquipmentOptionsList] = useState<EquipmentResponse[]>([]);

  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');

  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [selectedRepId, setSelectedRepId] = useState('');
  const [customerRepName, setCustomerRepName] = useState('');
  const [customerRepEmail, setCustomerRepEmail] = useState('');
  const [customerRepPhone, setCustomerRepPhone] = useState('');

  const [employeeRows, setEmployeeRows] = useState<TmEmployeeRow[]>([emptyEmployeeRow()]);
  const [equipmentRows, setEquipmentRows] = useState<TmEquipmentRow[]>([]);
  const [materialRows, setMaterialRows] = useState<TmMaterialRow[]>([]);
  const [subcontractorRows, setSubcontractorRows] = useState<TmSubcontractorRow[]>([]);
  const [otherRows, setOtherRows] = useState<TmOtherRow[]>([]);
  const [pictureUrls, setPictureUrls] = useState<string[]>([]);

  const [spectraSignerEmployeeId, setSpectraSignerEmployeeId] = useState('');
  const [spectraSignatureData, setSpectraSignatureData] = useState<string | null>(null);
  const [spectraSignaturePadOpen, setSpectraSignaturePadOpen] = useState(false);
  const spectraCanvasRef = useRef<HTMLCanvasElement>(null);
  const spectraSigPadRef = useRef<SignaturePad | null>(null);

  const [emailRecipients, setEmailRecipients] = useState<EmailRecipient[]>([]);
  const [newToEmail, setNewToEmail] = useState('');
  const [newCcEmail, setNewCcEmail] = useState('');
  const [_projectRecipients, setProjectRecipients] = useState<ProjectTmRecipientResponse[]>([]);

  const [completeSelection, setCompleteSelection] = useState<'yes' | 'no' | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [signaturePadOpen, setSignaturePadOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sigPadRef = useRef<SignaturePad | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    try {
      const [sheetRes, projectsRes, employeesRes, equipRes] = await Promise.all([
        apiGet<ApiSuccessResponse<TmSheetResponse>>(`/api/tm-sheets/${sheetId}`),
        apiGet<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
        apiGet<ApiSuccessResponse<EquipmentResponse[]>>('/api/equipment?isActive=true'),
      ]);
      const s = sheetRes.data;
      setSheet(s);
      setAllProjects(projectsRes.data);
      setEmployees(employeesRes.data);
      setEquipmentOptionsList(equipRes.data);

      // Populate form from existing sheet
      const project = projectsRes.data.find((p: ProjectListItem) => p.id === s.projectId);
      if (project) setCustomerId(String(project.customerId));
      setProjectId(String(s.projectId));
      setDescription(s.description ?? '');
      setCustomerRepName(s.customerRepresentativeName ?? '');
      setCustomerRepEmail(s.customerRepresentativeEmail ?? '');
      setCustomerRepPhone(s.customerRepresentativePhoneNumber ?? '');
      // Deduplicate: filter legacy pictureUrls to exclude photos already in section-specific arrays
      const sectionPhotoSet = new Set([
        ...(s.laborPhotos ?? []),
        ...(s.materialPhotos ?? []),
        ...(s.equipmentPhotos ?? []),
        ...(s.subcontractorPhotos ?? []),
        ...(s.otherPhotos ?? []),
      ]);
      const dedupedPictureUrls = (s.pictureUrls ?? []).filter(
        (url: string) => !sectionPhotoSet.has(url),
      );
      setPictureUrls(dedupedPictureUrls);
      setCompleteSelection(s.isComplete ? 'yes' : 'no');
      // Fetch email preview to annotate recipients with their source
      const previewMap: Record<string, { name: string | null; source: string }> = {};
      try {
        const previewRes = await apiGet<ApiSuccessResponse<TmEmailPreviewResponse>>(
          `/api/tm-sheets/email-preview/${s.projectId}`,
        );
        for (const r of previewRes.data.recipients) {
          previewMap[r.email.toLowerCase()] = { name: r.name, source: r.source };
        }
      } catch {
        // If preview fails, recipients will show as manual
      }

      const enrichedRecipients: EmailRecipient[] = [
        ...(s.emailRecipients ?? []).map((email) => {
          const preview = previewMap[email.toLowerCase()];
          return {
            email,
            name: preview?.name ?? null,
            source: (preview?.source as EmailRecipient['source']) ?? 'manual',
            type: 'to' as const,
          };
        }),
        ...(s.emailCcRecipients ?? []).map((email) => {
          const preview = previewMap[email.toLowerCase()];
          return {
            email,
            name: preview?.name ?? null,
            source: (preview?.source as EmailRecipient['source']) ?? 'manual',
            type: 'cc' as const,
          };
        }),
      ];
      setEmailRecipients(enrichedRecipients);
      if (s.spectraSignerEmployeeId) setSpectraSignerEmployeeId(String(s.spectraSignerEmployeeId));
      if (s.spectraSignatureUrl) setSpectraSignatureData(s.spectraSignatureUrl);

      if (s.signatureUrl) setSignatureData(s.signatureUrl);

      if (s.employees.length > 0) {
        setEmployeeRows(
          s.employees.map((e) => ({
            employeeId: String(e.employeeId),
            date: e.date.split('T')[0],
            straightTimeHours: String(e.straightTimeHours),
            overtimeHours: String(e.overtimeHours),
            doubleTimeHours: String(e.doubleTimeHours),
            rate: e.rate ? String(e.rate) : '',
          })),
        );
      }
      if (s.equipment.length > 0) {
        setEquipmentRows(
          s.equipment.map((e) => ({
            equipment: e.equipment,
            date: e.date.split('T')[0],
            unitOfMeasure: e.unitOfMeasure ?? '',
            quantity: String(e.quantity),
          })),
        );
      }
      if (s.materials.length > 0) {
        setMaterialRows(
          s.materials.map((m) => ({
            material: m.material,
            date: m.date.split('T')[0],
            unitOfMeasure: m.unitOfMeasure ?? '',
            quantity: String(m.quantity),
          })),
        );
      }
      if (s.subcontractors.length > 0) {
        setSubcontractorRows(
          s.subcontractors.map((sc) => ({
            subcontractor: sc.subcontractor,
            hours: sc.hours != null ? String(sc.hours) : '',
            date: sc.date.split('T')[0],
          })),
        );
      }
      if (s.others.length > 0) {
        setOtherRows(
          s.others.map((o) => ({
            name: o.name,
            description: o.description ?? '',
            quantity: String(o.quantity),
            unitOfMeasure: o.unitOfMeasure ?? '',
            total: o.total != null ? String(o.total) : '',
            date: o.date.split('T')[0],
          })),
        );
      }
    } catch {
      addToast('error', 'Failed to load T&M sheet');
      router.push('/tm-sheets');
    } finally {
      setLoading(false);
    }
  }, [sheetId, addToast, router]);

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
  }, [customerId]);

  // Fetch project-level T&M recipients when project changes
  useEffect(() => {
    if (projectId) {
      apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(
        `/api/projects/${projectId}/tm-recipients`,
      )
        .then((res) => setProjectRecipients(res.data))
        .catch(() => setProjectRecipients([]));
    } else {
      setProjectRecipients([]);
    }
  }, [projectId]);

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

  function handleRepSelection(repId: string) {
    setSelectedRepId(repId);
    const rep = customerReps.find((r) => String(r.id) === repId);
    if (rep) {
      setCustomerRepName(rep.name);
      setCustomerRepEmail(rep.email);
      setCustomerRepPhone(rep.phoneNumber ?? '');
    } else {
      setCustomerRepName('');
      setCustomerRepEmail('');
      setCustomerRepPhone('');
    }
  }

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

  function buildBody() {
    const isNewSignature = signatureData && signatureData.startsWith('data:');
    return {
      projectId: parseInt(projectId),
      description: description.trim() || null,
      pictureUrls,
      customerRepresentativeName: customerRepName.trim() || null,
      customerRepresentativeEmail: customerRepEmail.trim() || null,
      customerRepresentativePhoneNumber: customerRepPhone.trim() || null,
      signatureData: isNewSignature ? signatureData : undefined,
      spectraSignerEmployeeId: spectraSignerEmployeeId ? parseInt(spectraSignerEmployeeId) : null,
      spectraSignatureData:
        spectraSignatureData && spectraSignatureData.startsWith('data:')
          ? spectraSignatureData
          : undefined,
      emailRecipients: emailRecipients.filter((r) => r.type === 'to').map((r) => r.email),
      emailCcRecipients: emailRecipients.filter((r) => r.type === 'cc').map((r) => r.email),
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

  async function handleSave() {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const body = buildBody();
      await apiPut(`/api/tm-sheets/${sheetId}`, body);
      addToast('success', 'T&M sheet updated');
      router.push('/tm-sheets');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update T&M sheet';
      addToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinalize() {
    if (!validate()) return;
    setFinalizingSheet(true);
    try {
      // Save first, then finalize
      const body = buildBody();
      await apiPut(`/api/tm-sheets/${sheetId}`, body);
      await apiPost(`/api/tm-sheets/${sheetId}/finalize`);
      addToast('success', 'T&M sheet finalized and sent');
      router.push('/tm-sheets');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to finalize T&M sheet';
      addToast('error', message);
    } finally {
      setFinalizingSheet(false);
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

  async function handleDownloadPdf() {
    if (!sheet) return;
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheetId}/pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to download PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TM-Tag-${sheet.tmNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to download PDF');
    }
  }

  async function handlePreviewPdf() {
    if (!sheet) return;
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/tm-sheets/${sheetId}/pdf?preview=true`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to load PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setPreviewPdfUrl(url);
    } catch {
      addToast('error', 'Failed to preview PDF');
    }
  }

  async function handleRedistributeSignature() {
    if (!sheet) return;
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/redistribute-signature`);
      addToast('success', 'Signature request redistributed');
      fetchData();
    } catch {
      addToast('error', 'Failed to redistribute signature request');
    }
  }

  async function handleRedistributeFinalCopy() {
    if (!sheet) return;
    try {
      await apiPost(`/api/tm-sheets/${sheet.id}/redistribute-final-copy`);
      addToast('success', 'Final signed copy redistributed');
      fetchData();
    } catch {
      addToast('error', 'Failed to redistribute final signed copy');
    }
  }

  if (loading) return <PageLoading />;

  // Extract unique customers from active projects
  const activeProjects = allProjects.filter((p) => p.jobStatus === 'ACTIVE');
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  // Also include the current customer if not in active projects
  if (sheet) {
    const currentProject = allProjects.find((p) => p.id === sheet.projectId);
    if (currentProject && !customerMap.has(currentProject.customerId)) {
      customerMap.set(currentProject.customerId, currentProject.customerName);
    }
  }
  const customerOptions = Array.from(customerMap.entries()).map(([cId, name]) => ({
    value: String(cId),
    label: name,
  }));

  const filteredProjects = customerId
    ? allProjects.filter((p) => p.customerId === parseInt(customerId))
    : activeProjects;
  const projectOptions = filteredProjects.map((p) => ({
    value: String(p.id),
    label: `${p.jobNumber} - ${p.name}`,
  }));

  const employeeOptions = employees.map((e) => ({
    value: String(e.id),
    label: `${getFullName(e)} (${e.employeeNumber})`,
  }));

  const repOptions = customerReps
    .filter((r) => r.canSignTm)
    .map((r) => ({
      value: String(r.id),
      label: r.name,
    }));

  const equipmentSearchOptions = equipmentOptionsList.map((eq) => ({
    value: eq.name,
    label: eq.name,
  }));

  const isDraft = sheet?.isDraft ?? true;
  const isAwaitingSignatures = sheet?.status === 'AWAITING_SIGNATURES';
  const isCompleted = sheet?.status === 'COMPLETE';

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-text-primary">T&M Sheet #{sheet?.tmNumber}</h1>
          {isDraft && <Badge variant="warning">Draft</Badge>}
          {isAwaitingSignatures && <Badge variant="warning">Awaiting Signatures</Badge>}
          {isCompleted && <Badge variant="success">Complete</Badge>}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handlePreviewPdf}>
            Preview PDF
          </Button>
          {!isDraft && (
            <Button variant="outline" onClick={handleDownloadPdf}>
              Download PDF
            </Button>
          )}
          {!isDraft && isAwaitingSignatures && (
            <Button variant="outline" onClick={handleRedistributeSignature}>
              Redistribute for Signature
            </Button>
          )}
          {!isDraft && isCompleted && (
            <Button variant="outline" onClick={handleRedistributeFinalCopy}>
              Redistribute Final Copy
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.push('/tm-sheets')}>
            Back
          </Button>
        </div>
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
              disabled={!isDraft}
            />
            <Select
              label="Project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              options={projectOptions}
              placeholder={customerId ? 'Select a project' : 'Select a customer first'}
              error={errors.projectId}
              disabled={!isDraft}
            />
            <Textarea
              label="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the T&M work"
              disabled={!isDraft}
            />
          </div>
        </Card>

        {/* Employees */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Employees</CardTitle>
              {isDraft && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEmployeeRows((prev) => [...prev, emptyEmployeeRow()])}
                >
                  + Add Row
                </Button>
              )}
            </div>
          </CardHeader>
          {errors.employees && <p className="mb-3 text-sm text-red-600">{errors.employees}</p>}
          {employeeRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Employee {index + 1}
                </span>
                {isDraft && employeeRows.length > 1 && (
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
                  disabled={!isDraft}
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateEmployeeRow(index, 'date', e.target.value)}
                  disabled={!isDraft}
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
                    disabled={!isDraft}
                  />
                  <Input
                    label="OT Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.overtimeHours}
                    onChange={(e) => updateEmployeeRow(index, 'overtimeHours', e.target.value)}
                    placeholder="0"
                    disabled={!isDraft}
                  />
                  <Input
                    label="DT Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.doubleTimeHours}
                    onChange={(e) => updateEmployeeRow(index, 'doubleTimeHours', e.target.value)}
                    placeholder="0"
                    disabled={!isDraft}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <CurrencyInput
                    label="Rate ($/hr)"
                    value={row.rate}
                    onValueChange={(v) => updateEmployeeRow(index, 'rate', v)}
                    placeholder="$0.00"
                    disabled={!isDraft}
                  />
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-text-primary">Amount</label>
                    <div className="flex h-[38px] items-center rounded-lg border border-border bg-sidebar px-3 text-sm text-text-primary">
                      {employeeAmount(row) > 0 ? fmtCurrency(employeeAmount(row)) : '-'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Equipment */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Equipment</CardTitle>
              {isDraft && (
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
              )}
            </div>
          </CardHeader>
          {errors.equipment && <p className="mb-3 text-sm text-red-600">{errors.equipment}</p>}
          {equipmentRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Equipment {index + 1}
                </span>
                {isDraft && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setEquipmentRows((prev) => prev.filter((_, i) => i !== index))}
                    className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                  >
                    Remove
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <SearchableSelect
                  options={equipmentSearchOptions}
                  value={row.equipment}
                  onChange={(v) => updateEquipmentRow(index, 'equipment', v)}
                  placeholder="Equipment name"
                  allowCustomValue
                  disabled={!isDraft}
                />
                <div className="grid grid-cols-3 gap-3">
                  <DateInput
                    label="Date"
                    value={row.date}
                    onChange={(e) => updateEquipmentRow(index, 'date', e.target.value)}
                    disabled={!isDraft}
                  />
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateEquipmentRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="hrs, days"
                    disabled={!isDraft}
                  />
                  <Input
                    label="Quantity"
                    type="number"
                    min="1"
                    value={row.quantity}
                    onChange={(e) => updateEquipmentRow(index, 'quantity', e.target.value)}
                    placeholder="1"
                    disabled={!isDraft}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Materials */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Materials</CardTitle>
              {isDraft && (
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
              )}
            </div>
          </CardHeader>
          {errors.materials && <p className="mb-3 text-sm text-red-600">{errors.materials}</p>}
          {materialRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">
                  Material {index + 1}
                </span>
                {isDraft && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setMaterialRows((prev) => prev.filter((_, i) => i !== index))}
                    className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                  >
                    Remove
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Material Name"
                  value={row.material}
                  onChange={(e) => updateMaterialRow(index, 'material', e.target.value)}
                  placeholder="Material name"
                  disabled={!isDraft}
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateMaterialRow(index, 'date', e.target.value)}
                  disabled={!isDraft}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateMaterialRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="e.g., ft, pcs, lbs"
                    disabled={!isDraft}
                  />
                  <Input
                    label="Quantity"
                    type="number"
                    min="1"
                    value={row.quantity}
                    onChange={(e) => updateMaterialRow(index, 'quantity', e.target.value)}
                    placeholder="1"
                    disabled={!isDraft}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Subcontractors */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Subcontractors</CardTitle>
              {isDraft && (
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
              )}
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
                {isDraft && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() =>
                      setSubcontractorRows((prev) => prev.filter((_, i) => i !== index))
                    }
                    className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                  >
                    Remove
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Subcontractor Name"
                  value={row.subcontractor}
                  onChange={(e) => updateSubcontractorRow(index, 'subcontractor', e.target.value)}
                  placeholder="Subcontractor name"
                  disabled={!isDraft}
                />
                <div className="grid grid-cols-2 gap-3">
                  <DateInput
                    label="Date"
                    value={row.date}
                    onChange={(e) => updateSubcontractorRow(index, 'date', e.target.value)}
                    disabled={!isDraft}
                  />
                  <Input
                    label="Hours"
                    type="number"
                    step="0.5"
                    min="0"
                    value={row.hours}
                    onChange={(e) => updateSubcontractorRow(index, 'hours', e.target.value)}
                    placeholder="0"
                    disabled={!isDraft}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Other */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Other</CardTitle>
              {isDraft && (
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
              )}
            </div>
          </CardHeader>
          {errors.others && <p className="mb-3 text-sm text-red-600">{errors.others}</p>}
          {otherRows.map((row, index) => (
            <div key={index} className="mb-4 rounded border border-border p-3 last:mb-0">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium text-text-secondary">Other {index + 1}</span>
                {isDraft && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setOtherRows((prev) => prev.filter((_, i) => i !== index))}
                    className="px-0 py-0 text-sm text-red-500 hover:text-red-700"
                  >
                    Remove
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <Input
                  label="Name"
                  value={row.name}
                  onChange={(e) => updateOtherRow(index, 'name', e.target.value)}
                  placeholder="Entry name"
                  disabled={!isDraft}
                />
                <Input
                  label="Description"
                  value={row.description}
                  onChange={(e) => updateOtherRow(index, 'description', e.target.value)}
                  placeholder="Description (optional)"
                  disabled={!isDraft}
                />
                <DateInput
                  label="Date"
                  value={row.date}
                  onChange={(e) => updateOtherRow(index, 'date', e.target.value)}
                  disabled={!isDraft}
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
                    disabled={!isDraft}
                  />
                  <Input
                    label="Unit of Measure"
                    value={row.unitOfMeasure}
                    onChange={(e) => updateOtherRow(index, 'unitOfMeasure', e.target.value)}
                    placeholder="e.g., ea, hrs"
                    disabled={!isDraft}
                  />
                  <Input
                    label="Total ($)"
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.total}
                    onChange={(e) => updateOtherRow(index, 'total', e.target.value)}
                    placeholder="0.00"
                    disabled={!isDraft}
                  />
                </div>
              </div>
            </div>
          ))}
        </Card>

        {/* Photos / Documents */}
        <Card>
          <CardHeader>
            <CardTitle>Photos / Documents</CardTitle>
          </CardHeader>
          <FileUpload
            folder="tm-sheets"
            accept="image/*,.pdf"
            multiple
            value={pictureUrls}
            onChange={(v) => setPictureUrls((v as string[]) || [])}
            disabled={!isDraft}
          />
        </Card>

        {/* Email Recipients */}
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
                      {isDraft && (
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => removeRecipient(r.email)}
                          className="ml-0.5 h-auto rounded-full px-0 py-0 opacity-60 hover:opacity-100"
                        >
                          &times;
                        </Button>
                      )}
                    </span>
                  ))}
              </div>
            </div>
            {isDraft && (
              <div className="mt-2 flex gap-2">
                <Input
                  type="email"
                  placeholder="Add email address"
                  value={newToEmail}
                  onChange={(e) => setNewToEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const email = newToEmail.trim().toLowerCase();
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
                    const email = newToEmail.trim().toLowerCase();
                    if (email && email.includes('@')) {
                      addRecipient(email, null, 'manual', 'to');
                      setNewToEmail('');
                    }
                  }}
                >
                  Add
                </Button>
              </div>
            )}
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
                      {isDraft && (
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          onClick={() => removeRecipient(r.email)}
                          className="ml-0.5 h-auto rounded-full px-0 py-0 opacity-60 hover:opacity-100"
                        >
                          &times;
                        </Button>
                      )}
                    </span>
                  ))}
              </div>
            </div>
            {isDraft && (
              <div className="mt-2 flex gap-2">
                <Input
                  type="email"
                  placeholder="Add email address"
                  value={newCcEmail}
                  onChange={(e) => setNewCcEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const email = newCcEmail.trim().toLowerCase();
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
                    const email = newCcEmail.trim().toLowerCase();
                    if (email && email.includes('@')) {
                      addRecipient(email, null, 'manual', 'cc');
                      setNewCcEmail('');
                    }
                  }}
                >
                  Add
                </Button>
              </div>
            )}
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
              onChange={(e) => setSpectraSignerEmployeeId(e.target.value)}
              options={employeeOptions}
              placeholder="None (skip internal signature)"
              disabled={!isDraft}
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
                    {isDraft && (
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
                    )}
                  </div>
                ) : isDraft ? (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setSpectraSignaturePadOpen(true)}
                    className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border py-6 text-text-secondary hover:border-primary hover:text-primary"
                  >
                    <span className="text-sm">Capture Spectra employee signature</span>
                  </Button>
                ) : (
                  <p className="text-sm text-text-secondary">No spectra signature captured</p>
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

        {/* Customer Representative */}
        <Card>
          <CardHeader>
            <CardTitle>Customer Representative</CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-4">
            {customerReps.length > 0 && isDraft ? (
              <Select
                label="Select Representative"
                value={selectedRepId}
                onChange={(e) => handleRepSelection(e.target.value)}
                options={repOptions}
                placeholder="Select a representative"
              />
            ) : null}
            {selectedRepId && (
              <div className="rounded-lg bg-muted/50 px-4 py-3">
                <p className="text-sm font-medium text-text-primary">{customerRepName}</p>
                <p className="text-xs text-text-secondary">{customerRepEmail}</p>
                <p className="text-xs text-text-secondary">{customerRepPhone}</p>
              </div>
            )}
            {!selectedRepId && (
              <div className="flex flex-col gap-3">
                <Input
                  label="Representative Name"
                  value={customerRepName}
                  onChange={(e) => setCustomerRepName(e.target.value)}
                  placeholder="Enter name"
                  disabled={!isDraft}
                />
                <Input
                  label="Email"
                  type="email"
                  value={customerRepEmail}
                  onChange={(e) => setCustomerRepEmail(e.target.value)}
                  placeholder="email@example.com"
                  disabled={!isDraft}
                />
                <Input
                  label="Phone"
                  value={customerRepPhone}
                  onChange={(e) => setCustomerRepPhone(e.target.value)}
                  placeholder="Phone number"
                  disabled={!isDraft}
                />
              </div>
            )}
          </div>
        </Card>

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
              {isDraft && (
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
              )}
            </div>
          ) : isDraft ? (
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
          ) : (
            <p className="text-sm text-text-secondary">No signature captured</p>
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

        {/* Is the work complete? */}
        {isDraft && (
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
                Yes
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
                No
              </button>
            </div>
          </Card>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pb-8">
          <Button variant="ghost" onClick={() => router.push('/tm-sheets')}>
            Back
          </Button>
          {isDraft && (
            <>
              <Button variant="outline" loading={submitting} onClick={handleSave}>
                Save Changes
              </Button>
              <Button
                loading={finalizingSheet}
                onClick={handleFinalize}
                disabled={completeSelection !== 'yes'}
                title={
                  completeSelection !== 'yes' ? 'Mark as complete before finalizing' : undefined
                }
              >
                Finalize & Send
              </Button>
            </>
          )}
        </div>
      </div>

      {/* PDF Preview */}
      {previewPdfUrl && (
        <FileViewer
          src={previewPdfUrl}
          alt="T&M Sheet PDF Preview"
          type="pdf"
          onClose={() => {
            URL.revokeObjectURL(previewPdfUrl);
            setPreviewPdfUrl(null);
          }}
        />
      )}
    </div>
  );
}
