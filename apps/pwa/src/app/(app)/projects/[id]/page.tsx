'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/api';
import { usePermissions } from '@/lib/permissions-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Select } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Textarea } from '@/components/ui/textarea';
import { FileUpload } from '@/components/ui/file-upload';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { formatCurrency, formatDate } from '@/lib/utils';
import type {
  ProjectDetailResponse,
  TimeEntryResponse,
  MaterialEntryResponse,
  RentalEntryResponse,
  SubcontractorEntryResponse,
  ToolsGeneralEntryResponse,
  CommittedCostResponse,
  ChangeOrderResponse,
  TmSheetResponse,
  BillingEntryResponse,
  DailyLogResponse,
  EmployeeLookupItem,
  CustomerRepresentativeResponse,
  ProjectTmRecipientResponse,
  ApiSuccessResponse,
} from '@spectra/shared';
import { PERMISSIONS, getFullName } from '@spectra/shared';

// Collapsible section wrapper for mobile
function Section({
  title,
  count,
  children,
  defaultOpen = false,
  action,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
  action?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card padding="none">
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-text-primary">{title}</span>
          {count != null && (
            <span className="rounded-full bg-sidebar px-2 py-0.5 text-xs text-text-secondary">
              {count}
            </span>
          )}
        </div>
        <svg
          className={`h-4 w-4 text-text-secondary transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="border-t border-border px-4 py-3">
          {action && <div className="mb-3 flex justify-end">{action}</div>}
          {children}
        </div>
      )}
    </Card>
  );
}

// Data row display helper
function DataRow({ label, value }: { label: string; value: string | React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="text-sm text-text-primary">{value || '-'}</dd>
    </div>
  );
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();
  const { isWorkspaceOwner, hasPermission, loading: permLoading } = usePermissions();

  const [project, setProject] = useState<ProjectDetailResponse | null>(null);
  const [timeEntries, setTimeEntries] = useState<TimeEntryResponse[]>([]);
  const [materialEntries, setMaterialEntries] = useState<MaterialEntryResponse[]>([]);
  const [rentalEntries, setRentalEntries] = useState<RentalEntryResponse[]>([]);
  const [subcontractorEntries, setSubcontractorEntries] = useState<SubcontractorEntryResponse[]>(
    [],
  );
  const [toolsGeneralEntries, setToolsGeneralEntries] = useState<ToolsGeneralEntryResponse[]>([]);
  const [committedCosts, setCommittedCosts] = useState<CommittedCostResponse[]>([]);
  const [changeOrders, setChangeOrders] = useState<ChangeOrderResponse[]>([]);
  const [tmSheets, setTmSheets] = useState<TmSheetResponse[]>([]);
  const [tmRecipients, setTmRecipients] = useState<ProjectTmRecipientResponse[]>([]);
  const autoPopulatedRef = useRef(false);
  const [billingEntries, setBillingEntries] = useState<BillingEntryResponse[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLogResponse[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [loading, setLoading] = useState(true);

  // Dialog states
  const [timeEntryDialogOpen, setTimeEntryDialogOpen] = useState(false);
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [rentalDialogOpen, setRentalDialogOpen] = useState(false);
  const [subcontractorDialogOpen, setSubcontractorDialogOpen] = useState(false);
  const [toolsGeneralDialogOpen, setToolsGeneralDialogOpen] = useState(false);
  const [committedCostDialogOpen, setCommittedCostDialogOpen] = useState(false);
  const [changeOrderDialogOpen, setChangeOrderDialogOpen] = useState(false);
  const [tmDialogOpen, setTmDialogOpen] = useState(false);
  const [billingDialogOpen, setBillingDialogOpen] = useState(false);
  const [dailyLogDialogOpen, setDailyLogDialogOpen] = useState(false);
  const [confirmCloseDialogOpen, setConfirmCloseDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Delete states
  const [deleteBillingId, setDeleteBillingId] = useState<string | null>(null);
  const [deleteChangeOrderId, setDeleteChangeOrderId] = useState<string | null>(null);
  const [deleteCommittedCostId, setDeleteCommittedCostId] = useState<string | null>(null);
  const [deleteMaterialId, setDeleteMaterialId] = useState<string | null>(null);
  const [deleteRentalId, setDeleteRentalId] = useState<string | null>(null);
  const [deleteSubcontractorId, setDeleteSubcontractorId] = useState<string | null>(null);
  const [deleteToolsGeneralId, setDeleteToolsGeneralId] = useState<string | null>(null);

  // Form states
  const [timeForm, setTimeForm] = useState({
    employeeId: '',
    date: '',
    shift: 'FIRST',
    standardTimeHours: '',
    overtimeHours: '',
    doubleTimeHours: '',
  });

  const [materialForm, setMaterialForm] = useState({
    employeeId: '',
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    committedCostEntryId: '',
    receiptUrl: null as string | null,
  });

  const [rentalForm, setRentalForm] = useState({
    employeeId: '',
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    receiptUrl: null as string | null,
  });

  const [subcontractorForm, setSubcontractorForm] = useState({
    employeeId: '',
    subcontractorName: '',
    amount: '',
    poNumber: '',
    description: '',
    committedCostEntryId: '',
    receiptUrl: null as string | null,
  });

  const [toolsGeneralForm, setToolsGeneralForm] = useState({
    employeeId: '',
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    receiptUrl: null as string | null,
  });

  const [ccForm, setCcForm] = useState({
    vendorName: '',
    description: '',
    costType: '',
    poNumber: '',
    poAmount: '',
    amountInvoiced: '',
    poDate: '',
    retainagePercentage: '0',
    retainedAmount: '0',
  });

  const [coForm, setCoForm] = useState({
    amount: '',
    isApproved: 'true',
    laborHours: '',
    laborDollarValue: '',
    averageHourlyRate: '',
    materialAmount: '',
    subcontractorAmount: '',
    rentalAmount: '',
    toolsGeneralAmount: '',
    description: '',
    dateCompleted: '',
  });

  const [tmForm, setTmForm] = useState({
    description: '',
    customerRepresentativeId: '',
  });

  const [billingForm, setBillingForm] = useState({
    amountBilled: '',
    dateBilled: '',
    amountReceived: '',
    dateReceived: '',
    quickbooksInvoiceNumber: '',
    notes: '',
  });

  const [dailyLogForm, setDailyLogForm] = useState({
    date: '',
    weather: '',
    temperature: '',
    projectDelays: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [projRes, empRes] = await Promise.all([
        apiGet<ApiSuccessResponse<ProjectDetailResponse>>(`/api/projects/${id}`),
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      ]);
      setProject(projRes.data);
      setEmployees(empRes.data);

      if (projRes.data.customerId) {
        apiGet<ApiSuccessResponse<CustomerRepresentativeResponse[]>>(
          `/api/customers/${projRes.data.customerId}/representatives`,
        )
          .then((repsRes) => setCustomerReps(repsRes.data))
          .catch(() => setCustomerReps([]));
      }

      const [timeRes, matRes, rentalRes, subRes, tgRes, ccRes, coRes, tmRes, billRes, dlRes] =
        await Promise.all([
          apiGet<ApiSuccessResponse<TimeEntryResponse[]>>('/api/time', { projectId: id }).catch(
            () => ({ data: [] as TimeEntryResponse[] }),
          ),
          apiGet<ApiSuccessResponse<MaterialEntryResponse[]>>('/api/material-entries', {
            projectId: id,
            includeDrafts: 'true',
          }).catch(() => ({ data: [] as MaterialEntryResponse[] })),
          apiGet<ApiSuccessResponse<RentalEntryResponse[]>>('/api/rental-entries', {
            projectId: id,
          }).catch(() => ({ data: [] as RentalEntryResponse[] })),
          apiGet<ApiSuccessResponse<SubcontractorEntryResponse[]>>('/api/subcontractor-entries', {
            projectId: id,
          }).catch(() => ({ data: [] as SubcontractorEntryResponse[] })),
          apiGet<ApiSuccessResponse<ToolsGeneralEntryResponse[]>>('/api/tools-general-entries', {
            projectId: id,
          }).catch(() => ({ data: [] as ToolsGeneralEntryResponse[] })),
          apiGet<ApiSuccessResponse<CommittedCostResponse[]>>('/api/committed-costs', {
            projectId: id,
          }).catch(() => ({ data: [] as CommittedCostResponse[] })),
          apiGet<ApiSuccessResponse<ChangeOrderResponse[]>>('/api/change-orders', {
            projectId: id,
          }).catch(() => ({ data: [] as ChangeOrderResponse[] })),
          apiGet<ApiSuccessResponse<TmSheetResponse[]>>('/api/tm-sheets', {
            projectId: id,
          }).catch(() => ({ data: [] as TmSheetResponse[] })),
          apiGet<ApiSuccessResponse<BillingEntryResponse[]>>('/api/billing', {
            projectId: id,
          }).catch(() => ({ data: [] as BillingEntryResponse[] })),
          apiGet<ApiSuccessResponse<DailyLogResponse[]>>('/api/daily-logs', {
            projectId: id,
          }).catch(() => ({ data: [] as DailyLogResponse[] })),
        ]);

      setTimeEntries(timeRes.data);
      setMaterialEntries(matRes.data);
      setRentalEntries(rentalRes.data);
      setSubcontractorEntries(subRes.data);
      setToolsGeneralEntries(tgRes.data);
      setCommittedCosts(ccRes.data);
      setChangeOrders(coRes.data);
      setTmSheets(tmRes.data);
      setBillingEntries(billRes.data);
      setDailyLogs(dlRes.data);

      apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(`/api/projects/${id}/tm-recipients`)
        .then((res) => setTmRecipients(res.data))
        .catch(() => setTmRecipients([]));
    } catch {
      addToast('error', 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    if (!permLoading) loadData();
  }, [loadData, permLoading]);

  // Auto-populate T&M recipients
  useEffect(() => {
    if (autoPopulatedRef.current) return;
    if (customerReps.length === 0) return;
    if (tmRecipients.length > 0) {
      autoPopulatedRef.current = true;
      return;
    }
    const repsToAdd = customerReps.filter((r) => r.canReceiveTmEmail);
    if (repsToAdd.length === 0) return;
    autoPopulatedRef.current = true;
    Promise.all(
      repsToAdd.map((r) =>
        apiPost(`/api/projects/${id}/tm-recipients`, { email: r.email, name: r.name }),
      ),
    )
      .then(() =>
        apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(
          `/api/projects/${id}/tm-recipients`,
        ),
      )
      .then((res) => setTmRecipients(res.data))
      .catch(() => {});
  }, [customerReps, tmRecipients, id]);

  function getWeekday(dateStr: string): string {
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return days[new Date(dateStr + 'T12:00:00').getDay()];
  }

  // --- Handler functions ---

  async function handleCloseProject() {
    setStatusSubmitting(true);
    try {
      await apiPatch(`/api/projects/${id}/status`, { jobStatus: 'COMPLETED' });
      addToast('success', 'Project closed');
      setConfirmCloseDialogOpen(false);
      loadData();
    } catch {
      addToast('error', 'Failed to close project');
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function handleReopenProject() {
    setStatusSubmitting(true);
    try {
      await apiPatch(`/api/projects/${id}/status`, { jobStatus: 'ACTIVE' });
      addToast('success', 'Project reopened');
      loadData();
    } catch {
      addToast('error', 'Failed to reopen project');
    } finally {
      setStatusSubmitting(false);
    }
  }

  async function handleCreateTimeEntry() {
    setSubmitting(true);
    try {
      await apiPost('/api/time', {
        projectId: parseInt(id),
        employeeId: parseInt(timeForm.employeeId),
        date: timeForm.date,
        weekday: getWeekday(timeForm.date),
        shift: timeForm.shift,
        standardTimeHours: timeForm.standardTimeHours ? parseFloat(timeForm.standardTimeHours) : 0,
        overtimeHours: timeForm.overtimeHours ? parseFloat(timeForm.overtimeHours) : 0,
        doubleTimeHours: timeForm.doubleTimeHours ? parseFloat(timeForm.doubleTimeHours) : 0,
      });
      addToast('success', 'Time entry created');
      setTimeEntryDialogOpen(false);
      setTimeForm({
        employeeId: '',
        date: '',
        shift: 'FIRST',
        standardTimeHours: '',
        overtimeHours: '',
        doubleTimeHours: '',
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create time entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateMaterial() {
    setSubmitting(true);
    try {
      await apiPost('/api/material-entries', {
        projectId: parseInt(id),
        employeeId: parseInt(materialForm.employeeId),
        date: materialForm.date,
        vendor: materialForm.vendor,
        amount: parseFloat(materialForm.amount),
        poNumber: materialForm.poNumber || null,
        description: materialForm.description || null,
        committedCostEntryId: materialForm.committedCostEntryId || null,
        receiptUrl: materialForm.receiptUrl,
      });
      addToast('success', 'Material entry created');
      setMaterialDialogOpen(false);
      setMaterialForm({
        employeeId: '',
        date: '',
        vendor: '',
        amount: '',
        poNumber: '',
        description: '',
        committedCostEntryId: '',
        receiptUrl: null,
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create material entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateRental() {
    setSubmitting(true);
    try {
      await apiPost('/api/rental-entries', {
        projectId: parseInt(id),
        employeeId: parseInt(rentalForm.employeeId),
        date: rentalForm.date,
        vendor: rentalForm.vendor,
        amount: parseFloat(rentalForm.amount),
        poNumber: rentalForm.poNumber || null,
        description: rentalForm.description || null,
        receiptUrl: rentalForm.receiptUrl,
      });
      addToast('success', 'Rental entry created');
      setRentalDialogOpen(false);
      setRentalForm({
        employeeId: '',
        date: '',
        vendor: '',
        amount: '',
        poNumber: '',
        description: '',
        receiptUrl: null,
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create rental entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSubcontractor() {
    setSubmitting(true);
    try {
      await apiPost('/api/subcontractor-entries', {
        projectId: parseInt(id),
        employeeId: parseInt(subcontractorForm.employeeId),
        subcontractorName: subcontractorForm.subcontractorName,
        amount: parseFloat(subcontractorForm.amount),
        poNumber: subcontractorForm.poNumber || null,
        description: subcontractorForm.description || null,
        committedCostEntryId: subcontractorForm.committedCostEntryId || null,
        receiptUrl: subcontractorForm.receiptUrl,
      });
      addToast('success', 'Subcontractor entry created');
      setSubcontractorDialogOpen(false);
      setSubcontractorForm({
        employeeId: '',
        subcontractorName: '',
        amount: '',
        poNumber: '',
        description: '',
        committedCostEntryId: '',
        receiptUrl: null,
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create subcontractor entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateToolsGeneral() {
    setSubmitting(true);
    try {
      await apiPost('/api/tools-general-entries', {
        projectId: parseInt(id),
        employeeId: parseInt(toolsGeneralForm.employeeId),
        date: toolsGeneralForm.date,
        vendor: toolsGeneralForm.vendor,
        amount: parseFloat(toolsGeneralForm.amount),
        poNumber: toolsGeneralForm.poNumber || null,
        description: toolsGeneralForm.description || null,
        receiptUrl: toolsGeneralForm.receiptUrl,
      });
      addToast('success', 'Tools & general entry created');
      setToolsGeneralDialogOpen(false);
      setToolsGeneralForm({
        employeeId: '',
        date: '',
        vendor: '',
        amount: '',
        poNumber: '',
        description: '',
        receiptUrl: null,
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create tools & general entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveCommittedCost() {
    if (!ccForm.vendorName.trim()) {
      addToast('error', 'Vendor is required');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/api/committed-costs', {
        projectId: parseInt(id),
        vendorName: ccForm.vendorName.trim(),
        description: ccForm.description.trim() || null,
        costType: ccForm.costType || null,
        poNumber: ccForm.poNumber || null,
        poAmount: ccForm.poAmount ? parseFloat(ccForm.poAmount) : null,
        amountInvoiced: ccForm.amountInvoiced ? parseFloat(ccForm.amountInvoiced) : null,
        poDate: ccForm.poDate || null,
        retainagePercentage: parseFloat(ccForm.retainagePercentage) || 0,
        retainedAmount: ccForm.retainedAmount ? parseFloat(ccForm.retainedAmount) : 0,
      });
      addToast('success', 'Committed cost created');
      setCommittedCostDialogOpen(false);
      setCcForm({
        vendorName: '',
        description: '',
        costType: '',
        poNumber: '',
        poAmount: '',
        amountInvoiced: '',
        poDate: '',
        retainagePercentage: '0',
        retainedAmount: '0',
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create committed cost');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateChangeOrder() {
    setSubmitting(true);
    try {
      await apiPost('/api/change-orders', {
        projectId: parseInt(id),
        amount: coForm.amount ? parseFloat(coForm.amount) : null,
        isApproved: coForm.isApproved === 'true',
        laborHours: coForm.laborHours ? parseFloat(coForm.laborHours) : null,
        laborDollarValue: coForm.laborDollarValue ? parseFloat(coForm.laborDollarValue) : null,
        averageHourlyRate: coForm.averageHourlyRate ? parseFloat(coForm.averageHourlyRate) : null,
        materialAmount: coForm.materialAmount ? parseFloat(coForm.materialAmount) : null,
        subcontractorAmount: coForm.subcontractorAmount
          ? parseFloat(coForm.subcontractorAmount)
          : null,
        rentalAmount: coForm.rentalAmount ? parseFloat(coForm.rentalAmount) : null,
        toolsGeneralAmount: coForm.toolsGeneralAmount
          ? parseFloat(coForm.toolsGeneralAmount)
          : null,
        description: coForm.description || null,
        dateCompleted: coForm.dateCompleted || null,
      });
      addToast('success', 'Change order created');
      setChangeOrderDialogOpen(false);
      setCoForm({
        amount: '',
        isApproved: 'true',
        laborHours: '',
        laborDollarValue: '',
        averageHourlyRate: '',
        materialAmount: '',
        subcontractorAmount: '',
        rentalAmount: '',
        toolsGeneralAmount: '',
        description: '',
        dateCompleted: '',
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create change order');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateTmSheet() {
    setSubmitting(true);
    try {
      const selectedRep = tmForm.customerRepresentativeId
        ? customerReps.find((r) => String(r.id) === tmForm.customerRepresentativeId)
        : null;

      await apiPost('/api/tm-sheets', {
        projectId: parseInt(id),
        description: tmForm.description || null,
        customerRepresentativeName: selectedRep?.name || null,
        customerRepresentativeEmail: selectedRep?.email || null,
        customerRepresentativePhoneNumber: selectedRep?.phoneNumber || null,
        signerName: selectedRep?.name || null,
        isDraft: true,
      });
      addToast('success', 'T&M draft created');
      setTmDialogOpen(false);
      setTmForm({ description: '', customerRepresentativeId: '' });
      loadData();
    } catch {
      addToast('error', 'Failed to create T&M sheet');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveBilling() {
    setSubmitting(true);
    try {
      await apiPost('/api/billing', {
        projectId: parseInt(id),
        amountBilled: parseFloat(billingForm.amountBilled),
        dateBilled: billingForm.dateBilled,
        amountReceived: billingForm.amountReceived ? parseFloat(billingForm.amountReceived) : null,
        dateReceived: billingForm.dateReceived || null,
        quickbooksInvoiceNumber: billingForm.quickbooksInvoiceNumber || null,
        notes: billingForm.notes || null,
      });
      addToast('success', 'Billing entry created');
      setBillingDialogOpen(false);
      setBillingForm({
        amountBilled: '',
        dateBilled: '',
        amountReceived: '',
        dateReceived: '',
        quickbooksInvoiceNumber: '',
        notes: '',
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create billing entry');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateDailyLog() {
    setSubmitting(true);
    try {
      await apiPost('/api/daily-logs', {
        projectId: parseInt(id),
        date: dailyLogForm.date,
        weekday: getWeekday(dailyLogForm.date),
        weather: dailyLogForm.weather || null,
        temperature: dailyLogForm.temperature || null,
        projectDelays: dailyLogForm.projectDelays || null,
        notes: dailyLogForm.notes || null,
      });
      addToast('success', 'Daily log created');
      setDailyLogDialogOpen(false);
      setDailyLogForm({ date: '', weather: '', temperature: '', projectDelays: '', notes: '' });
      loadData();
    } catch {
      addToast('error', 'Failed to create daily log');
    } finally {
      setSubmitting(false);
    }
  }

  // Delete handlers
  async function handleDeleteEntry(
    type: string,
    entryId: string,
    setter: (v: string | null) => void,
  ) {
    try {
      await apiDelete(`/api/${type}/${entryId}`);
      addToast('success', 'Entry deleted');
      setter(null);
      loadData();
    } catch {
      addToast('error', 'Failed to delete entry');
    }
  }

  async function handleExportProjectPdf() {
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001'; // pragma: allowlist secret
      const response = await fetch(`${API_URL}/api/projects/${id}/export-pdf`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to generate PDF');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `project-${project?.jobNumber || id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to export project PDF');
    }
  }

  if (loading || permLoading) return <PageLoading />;
  if (!project)
    return (
      <div className="text-text-secondary">
        <p>Project not found</p>
      </div>
    );

  const fs = project.financialSummary;
  const canViewFinancials = isWorkspaceOwner || hasPermission(PERMISSIONS.PROJECTS_VIEW_FINANCIALS);
  const employeeOptions = employees.map((emp) => ({
    value: String(emp.id),
    label: getFullName(emp),
  }));
  const repOptions = customerReps.map((r) => ({
    value: String(r.id),
    label: r.name,
  }));
  const committedCostOptions = committedCosts.map((cc) => ({
    value: cc.id,
    label: `${cc.vendorName}${cc.poNumber ? ` (PO: ${cc.poNumber})` : ''}`,
  }));

  return (
    <div>
      {/* Header */}
      <div className="mb-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push(`/customers/${project.customerId}`)}
          className="-ml-2 mb-1"
        >
          &larr; {project.customerName}
        </Button>
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-text-primary truncate">{project.name}</h1>
            <p className="text-sm text-text-secondary">
              Job #{project.jobNumber}
              {project.projectManagerName && ` -- PM: ${project.projectManagerName}`}
            </p>
          </div>
          <div className="ml-2 flex items-center gap-2">
            <Badge variant={project.isCompleted ? 'success' : 'primary'}>{project.jobStatus}</Badge>
          </div>
        </div>
        {/* Status actions */}
        <div className="mt-2 flex flex-wrap gap-2">
          {project.isCompleted ? (
            <Button
              variant="outline"
              size="sm"
              loading={statusSubmitting}
              onClick={handleReopenProject}
            >
              Reopen Project
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              loading={statusSubmitting}
              onClick={() => setConfirmCloseDialogOpen(true)}
            >
              Send to Billing
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleExportProjectPdf}>
            Export PDF
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {/* Project Details */}
        <Section title="Project Details" defaultOpen>
          <dl className="grid grid-cols-2 gap-3">
            <DataRow label="Job Number" value={project.jobNumber} />
            <DataRow label="Customer" value={project.customerName} />
            <DataRow label="Project Manager" value={project.projectManagerName || '-'} />
            <DataRow label="Estimator" value={project.estimator || '-'} />
            <DataRow label="Start Date" value={formatDate(project.startDate)} />
            <DataRow label="Deadline" value={formatDate(project.completionDeadline)} />
            <DataRow label="Site Address" value={project.siteAddress || '-'} />
            <DataRow label="Billing Address" value={project.billingAddress || '-'} />
            <DataRow label="GC" value={project.generalContractor || '-'} />
            <DataRow label="Customer PO #" value={project.customerPoNumber || '-'} />
            <DataRow label="Date Awarded" value={formatDate(project.dateAwarded)} />
            {canViewFinancials && (
              <>
                <DataRow label="Overhead" value={project.overhead || '-'} />
                <DataRow label="Markup" value={project.markup || '-'} />
              </>
            )}
          </dl>
        </Section>

        {/* Financial Summary */}
        {canViewFinancials && (
          <Section title="Financial Summary" defaultOpen>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Estimate Amount</p>
                <p className="text-sm font-semibold">
                  {fs.projectBidAmount != null ? formatCurrency(fs.projectBidAmount) : '-'}
                </p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Total Project</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.totalProjectAmount)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Total Spent</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.totalSpent)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Change Orders</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.changeOrdersApproved)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Amount Billed</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.bidAmountBilled)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Amount Received</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.bidAmountReceived)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">T&amp;M Amount</p>
                <p className="text-sm font-semibold">{formatCurrency(fs.tmAmount)}</p>
              </div>
            </div>

            <h4 className="mt-3 mb-2 text-xs font-semibold text-text-secondary">Budget vs Spent</h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Labor (Fully Burdened)</p>
                <p className="text-sm font-semibold">
                  {formatCurrency(fs.laborFullyBurdenedCost)}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {formatCurrency(fs.laborTotal)}
                  </span>
                </p>
                <p className="text-[10px] text-text-secondary">
                  Remaining: {formatCurrency(fs.laborTotal - fs.laborFullyBurdenedCost)}
                </p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Hours Worked</p>
                <p className="text-sm font-semibold">
                  {fs.totalHoursWorked}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {fs.bidTotalHours ?? '-'}
                  </span>
                </p>
                <p className="text-[10px] text-text-secondary">Remaining: {fs.hoursRemaining}</p>
              </div>
              {canViewFinancials && (
                <>
                  <div className="rounded-lg border border-border p-2">
                    <p className="text-[10px] text-text-secondary">Bid Avg Hourly Rate</p>
                    <p className="text-sm font-semibold">
                      {fs.bidAverageHourlyRate != null
                        ? formatCurrency(fs.bidAverageHourlyRate)
                        : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-2">
                    <p className="text-[10px] text-text-secondary">Actual Avg Hourly Rate</p>
                    <p className="text-sm font-semibold">
                      {fs.totalHoursWorked > 0 ? formatCurrency(fs.actualBurdenedHourlyRate) : '-'}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-2">
                    <p className="text-[10px] font-medium text-text-secondary">
                      Adjusted Hours Remaining
                    </p>
                    <p className="text-sm font-bold">
                      {fs.actualBurdenedHourlyRate > 0 ? fs.adjustedHoursRemaining.toFixed(1) : '-'}
                    </p>
                  </div>
                </>
              )}
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Material</p>
                <p className="text-sm font-semibold">
                  {formatCurrency(fs.materialSpent)}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {formatCurrency(fs.materialBudget)}
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Subcontractors</p>
                <p className="text-sm font-semibold">
                  {formatCurrency(fs.subcontractorSpent)}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {formatCurrency(fs.subcontractorBudget)}
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Rentals</p>
                <p className="text-sm font-semibold">
                  {formatCurrency(fs.rentalSpent)}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {formatCurrency(fs.rentalBudget)}
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-[10px] text-text-secondary">Tools &amp; General</p>
                <p className="text-sm font-semibold">
                  {formatCurrency(fs.toolsGeneralSpent)}
                  <span className="text-[10px] font-normal text-text-secondary">
                    {' / '}
                    {formatCurrency(fs.toolsGeneralBudget)}
                  </span>
                </p>
              </div>
            </div>
          </Section>
        )}

        {/* Labor / Time Entries */}
        <Section
          title="Labor"
          count={timeEntries.length}
          action={
            <Button size="sm" onClick={() => setTimeEntryDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {timeEntries.length === 0 ? (
            <p className="text-sm text-text-secondary">No time entries</p>
          ) : (
            <div className="flex flex-col gap-2">
              {timeEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{entry.employeeName}</span>
                    <span className="text-xs text-text-secondary">{formatDate(entry.date)}</span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    ST: {entry.standardTimeHours}h | OT: {entry.overtimeHours}h | DT:{' '}
                    {entry.doubleTimeHours}h
                  </p>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Material Entries */}
        <Section
          title="Material"
          count={materialEntries.length}
          action={
            <Button size="sm" onClick={() => setMaterialDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {materialEntries.length === 0 ? (
            <p className="text-sm text-text-secondary">No material entries</p>
          ) : (
            <div className="flex flex-col gap-2">
              {materialEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{entry.vendor}</span>
                    <span className="text-sm font-semibold">{formatCurrency(entry.amount)}</span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {formatDate(entry.date)} -- {entry.employeeName}
                  </p>
                  {entry.description && (
                    <p className="text-xs text-text-secondary truncate">{entry.description}</p>
                  )}
                  <div className="mt-1 flex items-center gap-2">
                    {entry.isDraft && <Badge variant="warning">Draft</Badge>}
                    {entry.isApprovedByAccountsPayable && <Badge variant="success">Approved</Badge>}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto text-xs text-danger"
                      onClick={() => setDeleteMaterialId(entry.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Rentals */}
        <Section
          title="Rentals"
          count={rentalEntries.length}
          action={
            <Button size="sm" onClick={() => setRentalDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {rentalEntries.length === 0 ? (
            <p className="text-sm text-text-secondary">No rental entries</p>
          ) : (
            <div className="flex flex-col gap-2">
              {rentalEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{entry.vendor}</span>
                    <span className="text-sm font-semibold">{formatCurrency(entry.amount)}</span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {formatDate(entry.date)} -- {entry.employeeName}
                  </p>
                  {entry.description && (
                    <p className="text-xs text-text-secondary truncate">{entry.description}</p>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 text-xs text-danger"
                    onClick={() => setDeleteRentalId(entry.id)}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Subcontractors */}
        <Section
          title="Subcontractors"
          count={subcontractorEntries.length}
          action={
            <Button size="sm" onClick={() => setSubcontractorDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {subcontractorEntries.length === 0 ? (
            <p className="text-sm text-text-secondary">No subcontractor entries</p>
          ) : (
            <div className="flex flex-col gap-2">
              {subcontractorEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{entry.subcontractorName}</span>
                    <span className="text-sm font-semibold">{formatCurrency(entry.amount)}</span>
                  </div>
                  <p className="text-xs text-text-secondary">{entry.employeeName}</p>
                  {entry.description && (
                    <p className="text-xs text-text-secondary truncate">{entry.description}</p>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 text-xs text-danger"
                    onClick={() => setDeleteSubcontractorId(entry.id)}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Tools & General */}
        <Section
          title="Tools & General"
          count={toolsGeneralEntries.length}
          action={
            <Button size="sm" onClick={() => setToolsGeneralDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {toolsGeneralEntries.length === 0 ? (
            <p className="text-sm text-text-secondary">No tools &amp; general entries</p>
          ) : (
            <div className="flex flex-col gap-2">
              {toolsGeneralEntries.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{entry.vendor}</span>
                    <span className="text-sm font-semibold">{formatCurrency(entry.amount)}</span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {formatDate(entry.date)} -- {entry.employeeName}
                  </p>
                  {entry.description && (
                    <p className="text-xs text-text-secondary truncate">{entry.description}</p>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 text-xs text-danger"
                    onClick={() => setDeleteToolsGeneralId(entry.id)}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Committed Costs */}
        {canViewFinancials && (
          <Section
            title="Committed Costs"
            count={committedCosts.length}
            action={
              <Button size="sm" onClick={() => setCommittedCostDialogOpen(true)}>
                + Add
              </Button>
            }
          >
            {committedCosts.length === 0 ? (
              <p className="text-sm text-text-secondary">No committed costs</p>
            ) : (
              <div className="flex flex-col gap-2">
                {committedCosts.map((cost) => (
                  <div key={cost.id} className="rounded-lg border border-border p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{cost.vendorName}</span>
                      <span className="text-sm font-semibold">
                        {cost.poAmount != null ? formatCurrency(cost.poAmount) : '-'}
                      </span>
                    </div>
                    {cost.poNumber && (
                      <p className="text-xs text-text-secondary">PO: {cost.poNumber}</p>
                    )}
                    {cost.description && (
                      <p className="text-xs text-text-secondary truncate">{cost.description}</p>
                    )}
                    {cost.costType && <Badge variant="secondary">{cost.costType}</Badge>}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 text-xs text-danger"
                      onClick={() => setDeleteCommittedCostId(cost.id)}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}

        {/* Change Orders */}
        {canViewFinancials && (
          <Section
            title="Change Orders"
            count={changeOrders.length}
            action={
              <Button size="sm" onClick={() => setChangeOrderDialogOpen(true)}>
                + Add
              </Button>
            }
          >
            {changeOrders.length === 0 ? (
              <p className="text-sm text-text-secondary">No change orders</p>
            ) : (
              <div className="flex flex-col gap-2">
                {changeOrders.map((co) => (
                  <div key={co.id} className="rounded-lg border border-border p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        {co.amount != null ? formatCurrency(co.amount) : '-'}
                      </span>
                      <Badge variant={co.isApproved ? 'success' : 'warning'}>
                        {co.isApproved ? 'Approved' : 'Pending'}
                      </Badge>
                    </div>
                    {co.description && (
                      <p className="text-xs text-text-secondary truncate">{co.description}</p>
                    )}
                    <p className="text-xs text-text-secondary">{formatDate(co.createdAt)}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 text-xs text-danger"
                      onClick={() => setDeleteChangeOrderId(co.id)}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}

        {/* T&M Sheets */}
        <Section
          title="T&M Sheets"
          count={tmSheets.length}
          action={
            <Button size="sm" onClick={() => setTmDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {tmSheets.length === 0 ? (
            <p className="text-sm text-text-secondary">No T&amp;M sheets</p>
          ) : (
            <div className="flex flex-col gap-2">
              {tmSheets.map((tm) => (
                <div key={tm.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">T&amp;M #{tm.tmNumber}</span>
                    <Badge
                      variant={
                        tm.status === 'COMPLETE'
                          ? 'success'
                          : tm.status === 'DRAFT'
                            ? 'warning'
                            : 'primary'
                      }
                    >
                      {tm.status}
                    </Badge>
                  </div>
                  {tm.description && (
                    <p className="text-xs text-text-secondary truncate">{tm.description}</p>
                  )}
                  <p className="text-xs text-text-secondary">{formatDate(tm.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Daily Logs */}
        <Section
          title="Daily Logs"
          count={dailyLogs.length}
          action={
            <Button size="sm" onClick={() => setDailyLogDialogOpen(true)}>
              + Add
            </Button>
          }
        >
          {dailyLogs.length === 0 ? (
            <p className="text-sm text-text-secondary">No daily logs</p>
          ) : (
            <div className="flex flex-col gap-2">
              {dailyLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-border p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{formatDate(log.date)}</span>
                    <span className="text-xs text-text-secondary">{log.employeeName}</span>
                  </div>
                  {log.weather && (
                    <p className="text-xs text-text-secondary">
                      {log.weather}
                      {log.temperature ? ` -- ${log.temperature}` : ''}
                    </p>
                  )}
                  {log.notes && <p className="text-xs text-text-secondary truncate">{log.notes}</p>}
                  {log.pictureUrls.length > 0 && (
                    <p className="text-xs text-text-secondary">
                      {log.pictureUrls.length} photo{log.pictureUrls.length !== 1 ? 's' : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* Billing */}
        {canViewFinancials && (
          <Section
            title="Billing"
            count={billingEntries.length}
            action={
              <Button size="sm" onClick={() => setBillingDialogOpen(true)}>
                + Add
              </Button>
            }
          >
            {billingEntries.length === 0 ? (
              <p className="text-sm text-text-secondary">No billing entries</p>
            ) : (
              <div className="flex flex-col gap-2">
                {billingEntries.map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-border p-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        Billed: {formatCurrency(entry.amountBilled)}
                      </span>
                      <span className="text-xs text-text-secondary">
                        {formatDate(entry.dateBilled)}
                      </span>
                    </div>
                    {entry.amountReceived != null && (
                      <p className="text-xs text-text-secondary">
                        Received: {formatCurrency(entry.amountReceived)}
                        {entry.dateReceived ? ` on ${formatDate(entry.dateReceived)}` : ''}
                      </p>
                    )}
                    {entry.quickbooksInvoiceNumber && (
                      <p className="text-xs text-text-secondary">
                        QB Invoice: {entry.quickbooksInvoiceNumber}
                      </p>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 text-xs text-danger"
                      onClick={() => setDeleteBillingId(entry.id)}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        )}
      </div>

      {/* ===== DIALOGS ===== */}

      {/* Close Project Confirmation */}
      <ConfirmDialog
        open={confirmCloseDialogOpen}
        onClose={() => setConfirmCloseDialogOpen(false)}
        onConfirm={handleCloseProject}
        title="Send to Billing"
        message="Are you sure you want to mark this project as completed and send it to billing?"
        confirmLabel="Send to Billing"
        loading={statusSubmitting}
        variant="primary"
      />

      {/* Time Entry Dialog */}
      <Dialog
        open={timeEntryDialogOpen}
        onClose={() => setTimeEntryDialogOpen(false)}
        title="Add Time Entry"
      >
        <div className="flex flex-col gap-3">
          <SearchableSelect
            label="Employee"
            value={timeForm.employeeId}
            onChange={(val) => setTimeForm({ ...timeForm, employeeId: val })}
            options={employeeOptions}
            placeholder="Select employee"
          />
          <DateInput
            label="Date"
            value={timeForm.date}
            onChange={(e) => setTimeForm({ ...timeForm, date: e.target.value })}
            required
          />
          <Select
            label="Shift"
            value={timeForm.shift}
            onChange={(e) => setTimeForm({ ...timeForm, shift: e.target.value })}
            options={[
              { value: 'FIRST', label: 'First' },
              { value: 'SECOND', label: 'Second' },
            ]}
          />
          <div className="grid grid-cols-3 gap-2">
            <Input
              label="ST Hrs"
              type="number"
              value={timeForm.standardTimeHours}
              onChange={(e) => setTimeForm({ ...timeForm, standardTimeHours: e.target.value })}
            />
            <Input
              label="OT Hrs"
              type="number"
              value={timeForm.overtimeHours}
              onChange={(e) => setTimeForm({ ...timeForm, overtimeHours: e.target.value })}
            />
            <Input
              label="DT Hrs"
              type="number"
              value={timeForm.doubleTimeHours}
              onChange={(e) => setTimeForm({ ...timeForm, doubleTimeHours: e.target.value })}
            />
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setTimeEntryDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateTimeEntry}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Material Entry Dialog */}
      <Dialog
        open={materialDialogOpen}
        onClose={() => setMaterialDialogOpen(false)}
        title="Add Material Entry"
      >
        <div className="flex flex-col gap-3">
          <SearchableSelect
            label="Employee"
            value={materialForm.employeeId}
            onChange={(val) => setMaterialForm({ ...materialForm, employeeId: val })}
            options={employeeOptions}
            placeholder="Select employee"
          />
          <DateInput
            label="Date"
            value={materialForm.date}
            onChange={(e) => setMaterialForm({ ...materialForm, date: e.target.value })}
            required
          />
          <Input
            label="Vendor"
            value={materialForm.vendor}
            onChange={(e) => setMaterialForm({ ...materialForm, vendor: e.target.value })}
            required
          />
          <CurrencyInput
            label="Amount"
            value={materialForm.amount}
            onValueChange={(val) => setMaterialForm({ ...materialForm, amount: val })}
          />
          <Input
            label="PO Number"
            value={materialForm.poNumber}
            onChange={(e) => setMaterialForm({ ...materialForm, poNumber: e.target.value })}
          />
          <Textarea
            label="Description"
            value={materialForm.description}
            onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
          />
          {committedCostOptions.length > 0 && (
            <SearchableSelect
              label="Committed Cost"
              value={materialForm.committedCostEntryId}
              onChange={(val) => setMaterialForm({ ...materialForm, committedCostEntryId: val })}
              options={committedCostOptions}
              placeholder="None"
            />
          )}
          <FileUpload
            label="Receipt"
            folder="material-entries"
            accept="image/*"
            value={materialForm.receiptUrl ? [materialForm.receiptUrl] : []}
            onChange={(v) => {
              const urls = v as string[];
              setMaterialForm({ ...materialForm, receiptUrl: urls.length > 0 ? urls[0] : null });
            }}
          />
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setMaterialDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateMaterial}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Rental Entry Dialog */}
      <Dialog
        open={rentalDialogOpen}
        onClose={() => setRentalDialogOpen(false)}
        title="Add Rental Entry"
      >
        <div className="flex flex-col gap-3">
          <SearchableSelect
            label="Employee"
            value={rentalForm.employeeId}
            onChange={(val) => setRentalForm({ ...rentalForm, employeeId: val })}
            options={employeeOptions}
            placeholder="Select employee"
          />
          <DateInput
            label="Date"
            value={rentalForm.date}
            onChange={(e) => setRentalForm({ ...rentalForm, date: e.target.value })}
            required
          />
          <Input
            label="Vendor"
            value={rentalForm.vendor}
            onChange={(e) => setRentalForm({ ...rentalForm, vendor: e.target.value })}
            required
          />
          <CurrencyInput
            label="Amount"
            value={rentalForm.amount}
            onValueChange={(val) => setRentalForm({ ...rentalForm, amount: val })}
          />
          <Input
            label="PO Number"
            value={rentalForm.poNumber}
            onChange={(e) => setRentalForm({ ...rentalForm, poNumber: e.target.value })}
          />
          <Textarea
            label="Description"
            value={rentalForm.description}
            onChange={(e) => setRentalForm({ ...rentalForm, description: e.target.value })}
          />
          <FileUpload
            label="Receipt"
            folder="rental-entries"
            accept="image/*"
            value={rentalForm.receiptUrl ? [rentalForm.receiptUrl] : []}
            onChange={(v) => {
              const urls = v as string[];
              setRentalForm({ ...rentalForm, receiptUrl: urls.length > 0 ? urls[0] : null });
            }}
          />
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setRentalDialogOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateRental}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Subcontractor Entry Dialog */}
      <Dialog
        open={subcontractorDialogOpen}
        onClose={() => setSubcontractorDialogOpen(false)}
        title="Add Subcontractor Entry"
      >
        <div className="flex flex-col gap-3">
          <SearchableSelect
            label="Employee"
            value={subcontractorForm.employeeId}
            onChange={(val) => setSubcontractorForm({ ...subcontractorForm, employeeId: val })}
            options={employeeOptions}
            placeholder="Select employee"
          />
          <Input
            label="Subcontractor Name"
            value={subcontractorForm.subcontractorName}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, subcontractorName: e.target.value })
            }
            required
          />
          <CurrencyInput
            label="Amount"
            value={subcontractorForm.amount}
            onValueChange={(val) => setSubcontractorForm({ ...subcontractorForm, amount: val })}
          />
          <Input
            label="PO Number"
            value={subcontractorForm.poNumber}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, poNumber: e.target.value })
            }
          />
          <Textarea
            label="Description"
            value={subcontractorForm.description}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, description: e.target.value })
            }
          />
          {committedCostOptions.length > 0 && (
            <SearchableSelect
              label="Committed Cost"
              value={subcontractorForm.committedCostEntryId}
              onChange={(val) =>
                setSubcontractorForm({ ...subcontractorForm, committedCostEntryId: val })
              }
              options={committedCostOptions}
              placeholder="None"
            />
          )}
          <FileUpload
            label="Receipt"
            folder="subcontractor-entries"
            accept="image/*"
            value={subcontractorForm.receiptUrl ? [subcontractorForm.receiptUrl] : []}
            onChange={(v) => {
              const urls = v as string[];
              setSubcontractorForm({
                ...subcontractorForm,
                receiptUrl: urls.length > 0 ? urls[0] : null,
              });
            }}
          />
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setSubcontractorDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateSubcontractor}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Tools & General Entry Dialog */}
      <Dialog
        open={toolsGeneralDialogOpen}
        onClose={() => setToolsGeneralDialogOpen(false)}
        title="Add Tools & General Entry"
      >
        <div className="flex flex-col gap-3">
          <SearchableSelect
            label="Employee"
            value={toolsGeneralForm.employeeId}
            onChange={(val) => setToolsGeneralForm({ ...toolsGeneralForm, employeeId: val })}
            options={employeeOptions}
            placeholder="Select employee"
          />
          <DateInput
            label="Date"
            value={toolsGeneralForm.date}
            onChange={(e) => setToolsGeneralForm({ ...toolsGeneralForm, date: e.target.value })}
            required
          />
          <Input
            label="Vendor"
            value={toolsGeneralForm.vendor}
            onChange={(e) => setToolsGeneralForm({ ...toolsGeneralForm, vendor: e.target.value })}
            required
          />
          <CurrencyInput
            label="Amount"
            value={toolsGeneralForm.amount}
            onValueChange={(val) => setToolsGeneralForm({ ...toolsGeneralForm, amount: val })}
          />
          <Input
            label="PO Number"
            value={toolsGeneralForm.poNumber}
            onChange={(e) => setToolsGeneralForm({ ...toolsGeneralForm, poNumber: e.target.value })}
          />
          <Textarea
            label="Description"
            value={toolsGeneralForm.description}
            onChange={(e) =>
              setToolsGeneralForm({ ...toolsGeneralForm, description: e.target.value })
            }
          />
          <FileUpload
            label="Receipt"
            folder="tools-general-entries"
            accept="image/*"
            value={toolsGeneralForm.receiptUrl ? [toolsGeneralForm.receiptUrl] : []}
            onChange={(v) => {
              const urls = v as string[];
              setToolsGeneralForm({
                ...toolsGeneralForm,
                receiptUrl: urls.length > 0 ? urls[0] : null,
              });
            }}
          />
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setToolsGeneralDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateToolsGeneral}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Committed Cost Dialog */}
      <Dialog
        open={committedCostDialogOpen}
        onClose={() => setCommittedCostDialogOpen(false)}
        title="Add Committed Cost"
      >
        <div className="flex flex-col gap-3">
          <Input
            label="Vendor Name"
            value={ccForm.vendorName}
            onChange={(e) => setCcForm({ ...ccForm, vendorName: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={ccForm.description}
            onChange={(e) => setCcForm({ ...ccForm, description: e.target.value })}
          />
          <Select
            label="Cost Type"
            value={ccForm.costType}
            onChange={(e) => setCcForm({ ...ccForm, costType: e.target.value })}
            options={[
              { value: '', label: 'None' },
              { value: 'MATERIAL', label: 'Material' },
              { value: 'SUBCONTRACTOR', label: 'Subcontractor' },
            ]}
            placeholder="Select type"
          />
          <Input
            label="PO Number"
            value={ccForm.poNumber}
            onChange={(e) => setCcForm({ ...ccForm, poNumber: e.target.value })}
          />
          <CurrencyInput
            label="PO Amount"
            value={ccForm.poAmount}
            onValueChange={(val) => setCcForm({ ...ccForm, poAmount: val })}
          />
          <CurrencyInput
            label="Amount Invoiced"
            value={ccForm.amountInvoiced}
            onValueChange={(val) => setCcForm({ ...ccForm, amountInvoiced: val })}
          />
          <DateInput
            label="PO Date"
            value={ccForm.poDate}
            onChange={(e) => setCcForm({ ...ccForm, poDate: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Retainage %"
              type="number"
              value={ccForm.retainagePercentage}
              onChange={(e) => setCcForm({ ...ccForm, retainagePercentage: e.target.value })}
            />
            <CurrencyInput
              label="Retained Amount"
              value={ccForm.retainedAmount}
              onValueChange={(val) => setCcForm({ ...ccForm, retainedAmount: val })}
            />
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setCommittedCostDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleSaveCommittedCost}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Change Order Dialog */}
      <Dialog
        open={changeOrderDialogOpen}
        onClose={() => setChangeOrderDialogOpen(false)}
        title="Add Change Order"
      >
        <div className="flex flex-col gap-3">
          <CurrencyInput
            label="Amount"
            value={coForm.amount}
            onValueChange={(val) => setCoForm({ ...coForm, amount: val })}
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-text-primary">Approved</label>
            <div className="flex gap-2">
              <Button
                variant={coForm.isApproved === 'true' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setCoForm({ ...coForm, isApproved: 'true' })}
              >
                Yes
              </Button>
              <Button
                variant={coForm.isApproved === 'false' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setCoForm({ ...coForm, isApproved: 'false' })}
              >
                No
              </Button>
            </div>
          </div>
          <Textarea
            label="Description"
            value={coForm.description}
            onChange={(e) => setCoForm({ ...coForm, description: e.target.value })}
          />
          <DateInput
            label="Date Completed"
            value={coForm.dateCompleted}
            onChange={(e) => setCoForm({ ...coForm, dateCompleted: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Labor Hours"
              type="number"
              value={coForm.laborHours}
              onChange={(e) => setCoForm({ ...coForm, laborHours: e.target.value })}
            />
            <CurrencyInput
              label="Labor $"
              value={coForm.laborDollarValue}
              onValueChange={(val) => setCoForm({ ...coForm, laborDollarValue: val })}
            />
            <CurrencyInput
              label="Material"
              value={coForm.materialAmount}
              onValueChange={(val) => setCoForm({ ...coForm, materialAmount: val })}
            />
            <CurrencyInput
              label="Subcontractor"
              value={coForm.subcontractorAmount}
              onValueChange={(val) => setCoForm({ ...coForm, subcontractorAmount: val })}
            />
            <CurrencyInput
              label="Rental"
              value={coForm.rentalAmount}
              onValueChange={(val) => setCoForm({ ...coForm, rentalAmount: val })}
            />
            <CurrencyInput
              label="Tools/General"
              value={coForm.toolsGeneralAmount}
              onValueChange={(val) => setCoForm({ ...coForm, toolsGeneralAmount: val })}
            />
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setChangeOrderDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateChangeOrder}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* T&M Sheet Dialog */}
      <Dialog open={tmDialogOpen} onClose={() => setTmDialogOpen(false)} title="Create T&M Draft">
        <div className="flex flex-col gap-3">
          <Textarea
            label="Description"
            value={tmForm.description}
            onChange={(e) => setTmForm({ ...tmForm, description: e.target.value })}
          />
          {repOptions.length > 0 && (
            <SearchableSelect
              label="Customer Representative"
              value={tmForm.customerRepresentativeId}
              onChange={(val) => setTmForm({ ...tmForm, customerRepresentativeId: val })}
              options={repOptions}
              placeholder="Select representative"
            />
          )}
          <div className="flex gap-3">
            <Button variant="outline" className="flex-1" onClick={() => setTmDialogOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateTmSheet}>
              Create Draft
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Billing Dialog */}
      <Dialog
        open={billingDialogOpen}
        onClose={() => setBillingDialogOpen(false)}
        title="Add Billing Entry"
      >
        <div className="flex flex-col gap-3">
          <CurrencyInput
            label="Amount Billed"
            value={billingForm.amountBilled}
            onValueChange={(val) => setBillingForm({ ...billingForm, amountBilled: val })}
          />
          <DateInput
            label="Date Billed"
            value={billingForm.dateBilled}
            onChange={(e) => setBillingForm({ ...billingForm, dateBilled: e.target.value })}
            required
          />
          <CurrencyInput
            label="Amount Received"
            value={billingForm.amountReceived}
            onValueChange={(val) => setBillingForm({ ...billingForm, amountReceived: val })}
          />
          <DateInput
            label="Date Received"
            value={billingForm.dateReceived}
            onChange={(e) => setBillingForm({ ...billingForm, dateReceived: e.target.value })}
          />
          <Input
            label="QB Invoice #"
            value={billingForm.quickbooksInvoiceNumber}
            onChange={(e) =>
              setBillingForm({ ...billingForm, quickbooksInvoiceNumber: e.target.value })
            }
          />
          <Textarea
            label="Notes"
            value={billingForm.notes}
            onChange={(e) => setBillingForm({ ...billingForm, notes: e.target.value })}
          />
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setBillingDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleSaveBilling}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Daily Log Dialog */}
      <Dialog
        open={dailyLogDialogOpen}
        onClose={() => setDailyLogDialogOpen(false)}
        title="Add Daily Log"
      >
        <div className="flex flex-col gap-3">
          <DateInput
            label="Date"
            value={dailyLogForm.date}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, date: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Weather"
              value={dailyLogForm.weather}
              onChange={(e) => setDailyLogForm({ ...dailyLogForm, weather: e.target.value })}
              placeholder="e.g. Sunny"
            />
            <Input
              label="Temperature"
              value={dailyLogForm.temperature}
              onChange={(e) => setDailyLogForm({ ...dailyLogForm, temperature: e.target.value })}
              placeholder="e.g. 75F"
            />
          </div>
          <Textarea
            label="Project Delays"
            value={dailyLogForm.projectDelays}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, projectDelays: e.target.value })}
          />
          <Textarea
            label="Notes"
            value={dailyLogForm.notes}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, notes: e.target.value })}
          />
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setDailyLogDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button className="flex-1" loading={submitting} onClick={handleCreateDailyLog}>
              Add
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirm Dialogs */}
      <ConfirmDialog
        open={deleteBillingId !== null}
        onClose={() => setDeleteBillingId(null)}
        onConfirm={() =>
          deleteBillingId && handleDeleteEntry('billing', deleteBillingId, setDeleteBillingId)
        }
        title="Delete Billing Entry"
        message="Are you sure you want to delete this billing entry?"
      />
      <ConfirmDialog
        open={deleteChangeOrderId !== null}
        onClose={() => setDeleteChangeOrderId(null)}
        onConfirm={() =>
          deleteChangeOrderId &&
          handleDeleteEntry('change-orders', deleteChangeOrderId, setDeleteChangeOrderId)
        }
        title="Delete Change Order"
        message="Are you sure you want to delete this change order?"
      />
      <ConfirmDialog
        open={deleteCommittedCostId !== null}
        onClose={() => setDeleteCommittedCostId(null)}
        onConfirm={() =>
          deleteCommittedCostId &&
          handleDeleteEntry('committed-costs', deleteCommittedCostId, setDeleteCommittedCostId)
        }
        title="Delete Committed Cost"
        message="Are you sure you want to delete this committed cost?"
      />
      <ConfirmDialog
        open={deleteMaterialId !== null}
        onClose={() => setDeleteMaterialId(null)}
        onConfirm={() =>
          deleteMaterialId &&
          handleDeleteEntry('material-entries', deleteMaterialId, setDeleteMaterialId)
        }
        title="Delete Material Entry"
        message="Are you sure you want to delete this material entry?"
      />
      <ConfirmDialog
        open={deleteRentalId !== null}
        onClose={() => setDeleteRentalId(null)}
        onConfirm={() =>
          deleteRentalId && handleDeleteEntry('rental-entries', deleteRentalId, setDeleteRentalId)
        }
        title="Delete Rental Entry"
        message="Are you sure you want to delete this rental entry?"
      />
      <ConfirmDialog
        open={deleteSubcontractorId !== null}
        onClose={() => setDeleteSubcontractorId(null)}
        onConfirm={() =>
          deleteSubcontractorId &&
          handleDeleteEntry(
            'subcontractor-entries',
            deleteSubcontractorId,
            setDeleteSubcontractorId,
          )
        }
        title="Delete Subcontractor Entry"
        message="Are you sure you want to delete this subcontractor entry?"
      />
      <ConfirmDialog
        open={deleteToolsGeneralId !== null}
        onClose={() => setDeleteToolsGeneralId(null)}
        onConfirm={() =>
          deleteToolsGeneralId &&
          handleDeleteEntry('tools-general-entries', deleteToolsGeneralId, setDeleteToolsGeneralId)
        }
        title="Delete Tools & General Entry"
        message="Are you sure you want to delete this tools & general entry?"
      />
    </div>
  );
}
