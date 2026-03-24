'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete, resolveStorageFileUrl } from '@/lib/api';
import { ReceiptPdfButton } from '@/components/ui/receipt-pdf-button';
import { FileUpload } from '@/components/ui/file-upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Card, CardTitle } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { FileViewer } from '@/components/ui/file-viewer';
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
  ExtractReceiptResponse,
} from '@spectra/shared';
import { PERMISSIONS, getFullName } from '@spectra/shared';
import { usePermissions } from '@/lib/permissions-context';

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const { addToast } = useToast();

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
  const [newTmRecipient, setNewTmRecipient] = useState({ email: '', name: '' });
  const autoPopulatedRef = useRef(false);
  const [billingEntries, setBillingEntries] = useState<BillingEntryResponse[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLogResponse[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);
  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const { hasPermission: ctxHasPermission, isWorkspaceOwner } = usePermissions();

  // Receipt URL resolution state
  const [materialReceiptUrls, setMaterialReceiptUrls] = useState<Record<string, string>>({});
  const [rentalReceiptUrls, setRentalReceiptUrls] = useState<Record<string, string>>({});
  const [subcontractorReceiptUrls, setSubcontractorReceiptUrls] = useState<Record<string, string>>(
    {},
  );
  const [toolsGeneralReceiptUrls, setToolsGeneralReceiptUrls] = useState<Record<string, string>>(
    {},
  );

  // Dialog states
  const [billingDialogOpen, setBillingDialogOpen] = useState(false);
  const [changeOrderDialogOpen, setChangeOrderDialogOpen] = useState(false);
  const [committedCostDialogOpen, setCommittedCostDialogOpen] = useState(false);
  const [timeEntryDialogOpen, setTimeEntryDialogOpen] = useState(false);
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [rentalDialogOpen, setRentalDialogOpen] = useState(false);
  const [subcontractorDialogOpen, setSubcontractorDialogOpen] = useState(false);
  const [toolsGeneralDialogOpen, setToolsGeneralDialogOpen] = useState(false);
  const [tmDialogOpen, setTmDialogOpen] = useState(false);
  const [dailyLogDialogOpen, setDailyLogDialogOpen] = useState(false);
  const [confirmCloseDialogOpen, setConfirmCloseDialogOpen] = useState(false);
  const [dailyLogDetailDialogOpen, setDailyLogDetailDialogOpen] = useState(false);
  const [selectedDailyLog, setSelectedDailyLog] = useState<DailyLogResponse | null>(null);
  const [dailyLogPhotoUrls, setDailyLogPhotoUrls] = useState<string[]>([]);
  const [dailyLogPhotosLoading, setDailyLogPhotosLoading] = useState(false);
  const [expandedDailyLogPhotoUrl, setExpandedDailyLogPhotoUrl] = useState<string | null>(null);
  const [editingBillingId, setEditingBillingId] = useState<string | null>(null);
  const [editingCommittedCostId, setEditingCommittedCostId] = useState<string | null>(null);

  // Delete confirmation states
  const [deleteBillingId, setDeleteBillingId] = useState<string | null>(null);
  const [deleteChangeOrderId, setDeleteChangeOrderId] = useState<string | null>(null);
  const [deleteCommittedCostId, setDeleteCommittedCostId] = useState<string | null>(null);
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [deleteMaterialId, setDeleteMaterialId] = useState<string | null>(null);
  const [deleteRentalId, setDeleteRentalId] = useState<string | null>(null);
  const [deleteSubcontractorId, setDeleteSubcontractorId] = useState<string | null>(null);
  const [deleteToolsGeneralId, setDeleteToolsGeneralId] = useState<string | null>(null);
  const [expandedCostId, setExpandedCostId] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState(false);
  const [projectForm, setProjectForm] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Billing form
  const [billingForm, setBillingForm] = useState({
    amountBilled: '',
    dateBilled: '',
    amountReceived: '',
    dateReceived: '',
    quickbooksInvoiceNumber: '',
    notes: '',
  });

  // Change order form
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

  // Committed cost form
  const [ccForm, setCcForm] = useState({
    vendorName: '',
    useCustomVendor: false,
    description: '',
    costType: '',
    poNumber: '',
    poAmount: '',
    amountInvoiced: '',
    poDate: '',
    retainagePercentage: '0',
    retainedAmount: '0',
  });

  // Time entry form
  const [timeForm, setTimeForm] = useState({
    employeeId: '',
    date: '',
    shift: 'FIRST',
    standardTimeHours: '',
    overtimeHours: '',
    doubleTimeHours: '',
  });

  // Material entry form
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

  // Rental entry form
  const [rentalForm, setRentalForm] = useState({
    employeeId: '',
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    receiptUrl: null as string | null,
  });

  // Subcontractor entry form
  const [subcontractorForm, setSubcontractorForm] = useState({
    employeeId: '',
    subcontractorName: '',
    amount: '',
    poNumber: '',
    description: '',
    committedCostEntryId: '',
    receiptUrl: null as string | null,
  });

  // Tools & General entry form
  const [toolsGeneralForm, setToolsGeneralForm] = useState({
    employeeId: '',
    date: '',
    vendor: '',
    amount: '',
    poNumber: '',
    description: '',
    receiptUrl: null as string | null,
  });

  // T&M form
  const [tmForm, setTmForm] = useState({
    description: '',
    customerRepresentativeId: '',
  });

  // Daily log form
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
        apiGet<ApiSuccessResponse<EmployeeLookupItem[]>>(
          '/api/employees/lookup?isProjectManager=true',
        ),
      ]);
      setProject(projRes.data);
      setEmployees(empRes.data);

      // Fetch customer representatives who can sign T&M sheets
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
          apiGet<ApiSuccessResponse<TmSheetResponse[]>>('/api/tm-sheets', { projectId: id }).catch(
            () => ({ data: [] as TmSheetResponse[] }),
          ),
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

      // Load T&M recipients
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
    loadData();
  }, [loadData]);

  // Resolve receipt storage keys to pre-signed URLs for material entries
  useEffect(() => {
    const entriesWithReceipts = materialEntries.filter((e) => e.receiptUrl);
    if (entriesWithReceipts.length === 0) return;
    let cancelled = false;
    async function resolveUrls() {
      const results: Record<string, string> = {};
      await Promise.all(
        entriesWithReceipts.map(async (e) => {
          try {
            const url = await resolveStorageFileUrl(e.receiptUrl!);
            results[e.id] = url;
          } catch {
            /* skip failed resolutions */
          }
        }),
      );
      if (!cancelled) setMaterialReceiptUrls(results);
    }
    void resolveUrls();
    return () => {
      cancelled = true;
    };
  }, [materialEntries]);

  // Resolve receipt storage keys to pre-signed URLs for rental entries
  useEffect(() => {
    const entriesWithReceipts = rentalEntries.filter((e) => e.receiptUrl);
    if (entriesWithReceipts.length === 0) return;
    let cancelled = false;
    async function resolveUrls() {
      const results: Record<string, string> = {};
      await Promise.all(
        entriesWithReceipts.map(async (e) => {
          try {
            const url = await resolveStorageFileUrl(e.receiptUrl!);
            results[e.id] = url;
          } catch {
            /* skip failed resolutions */
          }
        }),
      );
      if (!cancelled) setRentalReceiptUrls(results);
    }
    void resolveUrls();
    return () => {
      cancelled = true;
    };
  }, [rentalEntries]);

  // Resolve receipt storage keys to pre-signed URLs for subcontractor entries
  useEffect(() => {
    const entriesWithReceipts = subcontractorEntries.filter((e) => e.receiptUrl);
    if (entriesWithReceipts.length === 0) return;
    let cancelled = false;
    async function resolveUrls() {
      const results: Record<string, string> = {};
      await Promise.all(
        entriesWithReceipts.map(async (e) => {
          try {
            const url = await resolveStorageFileUrl(e.receiptUrl!);
            results[e.id] = url;
          } catch {
            /* skip failed resolutions */
          }
        }),
      );
      if (!cancelled) setSubcontractorReceiptUrls(results);
    }
    void resolveUrls();
    return () => {
      cancelled = true;
    };
  }, [subcontractorEntries]);

  // Resolve receipt storage keys to pre-signed URLs for tools & general entries
  useEffect(() => {
    const entriesWithReceipts = toolsGeneralEntries.filter((e) => e.receiptUrl);
    if (entriesWithReceipts.length === 0) return;
    let cancelled = false;
    async function resolveUrls() {
      const results: Record<string, string> = {};
      await Promise.all(
        entriesWithReceipts.map(async (e) => {
          try {
            const url = await resolveStorageFileUrl(e.receiptUrl!);
            results[e.id] = url;
          } catch {
            /* skip failed resolutions */
          }
        }),
      );
      if (!cancelled) setToolsGeneralReceiptUrls(results);
    }
    void resolveUrls();
    return () => {
      cancelled = true;
    };
  }, [toolsGeneralEntries]);

  // Auto-populate T&M recipients from customer reps with canReceiveTmEmail on first load
  useEffect(() => {
    if (autoPopulatedRef.current) return;
    if (customerReps.length === 0) return;
    // Only auto-populate if no recipients exist yet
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

  const committedCostVendorOptions = Array.from(
    new Set(
      [
        ...committedCosts.map((cost) => cost.vendorName),
        ...materialEntries.map((entry) => entry.vendor),
        ...rentalEntries.map((entry) => entry.vendor),
        ...subcontractorEntries.map((entry) => entry.subcontractorName),
        ...toolsGeneralEntries.map((entry) => entry.vendor),
      ].filter((vendor): vendor is string => Boolean(vendor)),
    ),
  )
    .sort((a, b) => a.localeCompare(b))
    .map((vendor) => ({ value: vendor, label: vendor }));

  function getCommittedCostInvoicedAmount(cost: CommittedCostResponse): number {
    if (cost.amountInvoiced != null) return cost.amountInvoiced;
    return cost.invoices.reduce((sum, invoice) => sum + invoice.invoiceAmount, 0);
  }

  function resetCommittedCostForm() {
    setCcForm({
      vendorName: '',
      useCustomVendor: false,
      description: '',
      costType: '',
      poNumber: '',
      poAmount: '',
      amountInvoiced: '',
      poDate: '',
      retainagePercentage: '0',
      retainedAmount: '0',
    });
  }

  function openCreateCommittedCostDialog() {
    setEditingCommittedCostId(null);
    resetCommittedCostForm();
    setCommittedCostDialogOpen(true);
  }

  function openEditCommittedCostDialog(cost: CommittedCostResponse) {
    const hasSuggestedVendor = committedCostVendorOptions.some(
      (option) => option.value === cost.vendorName,
    );

    setEditingCommittedCostId(cost.id);
    setCcForm({
      vendorName: cost.vendorName,
      useCustomVendor: !hasSuggestedVendor,
      description: cost.description ?? '',
      costType: cost.costType ?? '',
      poNumber: cost.poNumber ?? '',
      poAmount: cost.poAmount != null ? String(cost.poAmount) : '',
      amountInvoiced: String(getCommittedCostInvoicedAmount(cost)),
      poDate: cost.poDate ? cost.poDate.slice(0, 10) : '',
      retainagePercentage: String(cost.retainagePercentage),
      retainedAmount: String(cost.retainedAmount),
    });
    setCommittedCostDialogOpen(true);
  }

  async function handleSaveProject() {
    if (project?.isCompleted) {
      addToast('error', 'Completed projects are read-only. Reopen the project to edit.');
      setEditingProject(false);
      return;
    }

    setSubmitting(true);
    try {
      await apiPut(`/api/projects/${id}`, {
        name: projectForm.name,
        siteAddress: projectForm.siteAddress || null,
        billingAddress: projectForm.billingAddress || null,
        jobStatus: projectForm.jobStatus || null,
        overhead: projectForm.overhead || null,
        markup: projectForm.markup || null,
        projectManagerId: projectForm.projectManagerId
          ? parseInt(projectForm.projectManagerId)
          : null,
        estimator: projectForm.estimator || null,
        estimateNumber: projectForm.estimateNumber || null,
        startDate: projectForm.startDate || null,
        completionDeadline: projectForm.completionDeadline || null,
        dateAwarded: projectForm.dateAwarded || null,
        customerPoNumber: projectForm.customerPoNumber || null,
        projectBidAmount: projectForm.projectBidAmount
          ? parseFloat(projectForm.projectBidAmount)
          : null,
        bidAverageHourlyRate: projectForm.bidAverageHourlyRate
          ? parseFloat(projectForm.bidAverageHourlyRate)
          : null,
        bidTotalHours: projectForm.bidTotalHours ? parseFloat(projectForm.bidTotalHours) : null,
        generalContractor: projectForm.generalContractor || null,
        generalContractorJobNumber: projectForm.generalContractorJobNumber || null,
        generalContractorOfficePhoneNumber: projectForm.generalContractorOfficePhoneNumber || null,
        generalContractorProjectManager: projectForm.generalContractorProjectManager || null,
        generalContractorProjectManagerCellNumber:
          projectForm.generalContractorProjectManagerCellNumber || null,
        generalContractorSuperIntendent: projectForm.generalContractorSuperIntendent || null,
        generalContractorSuperIntendentCellNumber:
          projectForm.generalContractorSuperIntendentCellNumber || null,
        isRecurringBilling: projectForm.isRecurringBilling === 'true',
        pencilCopyMonthlyDate: projectForm.pencilCopyMonthlyDate
          ? parseInt(projectForm.pencilCopyMonthlyDate)
          : null,
        invoiceMonthlyDate: projectForm.invoiceMonthlyDate
          ? parseInt(projectForm.invoiceMonthlyDate)
          : null,
        estimateMaterialAmount: projectForm.estimateMaterialAmount
          ? parseFloat(projectForm.estimateMaterialAmount)
          : null,
        estimateSubcontractorAmount: projectForm.estimateSubcontractorAmount
          ? parseFloat(projectForm.estimateSubcontractorAmount)
          : null,
        estimateRentalAmount: projectForm.estimateRentalAmount
          ? parseFloat(projectForm.estimateRentalAmount)
          : null,
        estimateToolsGeneralAmount: projectForm.estimateToolsGeneralAmount
          ? parseFloat(projectForm.estimateToolsGeneralAmount)
          : null,
      });
      addToast('success', 'Project updated');
      setEditingProject(false);
      loadData();
    } catch {
      addToast('error', 'Failed to update project');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveBilling() {
    setSubmitting(true);
    try {
      const payload = {
        projectId: parseInt(id),
        amountBilled: parseFloat(billingForm.amountBilled),
        dateBilled: billingForm.dateBilled,
        amountReceived: billingForm.amountReceived ? parseFloat(billingForm.amountReceived) : null,
        dateReceived: billingForm.dateReceived || null,
        quickbooksInvoiceNumber: billingForm.quickbooksInvoiceNumber || null,
        notes: billingForm.notes || null,
      };

      if (editingBillingId) {
        await apiPut(`/api/billing/${editingBillingId}`, payload);
        addToast('success', 'Billing entry updated');
      } else {
        await apiPost('/api/billing', payload);
        addToast('success', 'Billing entry created');
      }
      setBillingDialogOpen(false);
      setEditingBillingId(null);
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
    setBillingForm({
      amountBilled: String(entry.amountBilled),
      dateBilled: entry.dateBilled.split('T')[0],
      amountReceived: entry.amountReceived != null ? String(entry.amountReceived) : '',
      dateReceived: entry.dateReceived ? entry.dateReceived.split('T')[0] : '',
      quickbooksInvoiceNumber: entry.quickbooksInvoiceNumber || '',
      notes: entry.notes || '',
    });
    setBillingDialogOpen(true);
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

  async function handleSaveCommittedCost() {
    const vendorName = ccForm.vendorName.trim();
    if (!vendorName) {
      addToast('error', 'Vendor is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        projectId: parseInt(id),
        vendorName,
        description: ccForm.description.trim() || null,
        costType: ccForm.costType || null,
        poNumber: ccForm.poNumber || null,
        poAmount: ccForm.poAmount ? parseFloat(ccForm.poAmount) : null,
        amountInvoiced: ccForm.amountInvoiced ? parseFloat(ccForm.amountInvoiced) : null,
        poDate: ccForm.poDate || null,
        retainagePercentage: parseFloat(ccForm.retainagePercentage) || 0,
        retainedAmount: ccForm.retainedAmount ? parseFloat(ccForm.retainedAmount) : 0,
      };

      if (editingCommittedCostId) {
        await apiPut(`/api/committed-costs/${editingCommittedCostId}`, payload);
        addToast('success', 'Committed cost updated');
      } else {
        await apiPost('/api/committed-costs', payload);
        addToast('success', 'Committed cost created');
      }

      setCommittedCostDialogOpen(false);
      setEditingCommittedCostId(null);
      resetCommittedCostForm();
      loadData();
    } catch {
      addToast(
        'error',
        editingCommittedCostId
          ? 'Failed to update committed cost'
          : 'Failed to create committed cost',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteBilling(billingId: string) {
    try {
      await apiDelete(`/api/billing/${billingId}`);
      addToast('success', 'Billing entry deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete billing entry');
    }
  }

  async function handleDeleteChangeOrder(coId: string) {
    try {
      await apiDelete(`/api/change-orders/${coId}`);
      addToast('success', 'Change order deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete change order');
    }
  }

  async function handleDeleteCommittedCost(ccId: string) {
    try {
      await apiDelete(`/api/committed-costs/${ccId}`);
      addToast('success', 'Committed cost deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete committed cost');
    }
  }

  async function handleCloseProject() {
    setStatusSubmitting(true);
    try {
      await apiPatch(`/api/projects/${id}/status`, { jobStatus: 'COMPLETED' });
      addToast('success', 'Project closed');
      setConfirmCloseDialogOpen(false);
      setEditingProject(false);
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
      setEditingProject(false);
      loadData();
    } catch {
      addToast('error', 'Failed to reopen project');
    } finally {
      setStatusSubmitting(false);
    }
  }

  function getWeekday(dateStr: string): string {
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return days[new Date(dateStr + 'T12:00:00').getDay()];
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

  // OCR auto-fill helpers: call OCR after receipt upload and pre-fill form fields
  async function handleMaterialOcr(fileKey: string) {
    try {
      const { data } = await apiPost<{ data: ExtractReceiptResponse }>('/api/ocr/extract-receipt', {
        fileUrl: fileKey,
      });
      setMaterialForm((prev) => ({
        ...prev,
        ...(data.vendor && data.confidence.vendor > 0.7 && !prev.vendor
          ? { vendor: data.vendor }
          : {}),
        ...(data.amount && data.confidence.amount > 0.7 && !prev.amount
          ? { amount: String(data.amount) }
          : {}),
        ...(data.date && data.confidence.date > 0.7 && !prev.date ? { date: data.date } : {}),
        ...(data.poNumber && data.confidence.poNumber > 0.7 && !prev.poNumber
          ? { poNumber: data.poNumber }
          : {}),
      }));
    } catch {
      /* OCR is best-effort */
    }
  }

  async function handleRentalOcr(fileKey: string) {
    try {
      const { data } = await apiPost<{ data: ExtractReceiptResponse }>('/api/ocr/extract-receipt', {
        fileUrl: fileKey,
      });
      setRentalForm((prev) => ({
        ...prev,
        ...(data.vendor && data.confidence.vendor > 0.7 && !prev.vendor
          ? { vendor: data.vendor }
          : {}),
        ...(data.amount && data.confidence.amount > 0.7 && !prev.amount
          ? { amount: String(data.amount) }
          : {}),
        ...(data.date && data.confidence.date > 0.7 && !prev.date ? { date: data.date } : {}),
        ...(data.poNumber && data.confidence.poNumber > 0.7 && !prev.poNumber
          ? { poNumber: data.poNumber }
          : {}),
      }));
    } catch {
      /* OCR is best-effort */
    }
  }

  async function handleSubcontractorOcr(fileKey: string) {
    try {
      const { data } = await apiPost<{ data: ExtractReceiptResponse }>('/api/ocr/extract-receipt', {
        fileUrl: fileKey,
      });
      setSubcontractorForm((prev) => ({
        ...prev,
        ...(data.amount && data.confidence.amount > 0.7 && !prev.amount
          ? { amount: String(data.amount) }
          : {}),
        ...(data.poNumber && data.confidence.poNumber > 0.7 && !prev.poNumber
          ? { poNumber: data.poNumber }
          : {}),
      }));
    } catch {
      /* OCR is best-effort */
    }
  }

  async function handleToolsGeneralOcr(fileKey: string) {
    try {
      const { data } = await apiPost<{ data: ExtractReceiptResponse }>('/api/ocr/extract-receipt', {
        fileUrl: fileKey,
      });
      setToolsGeneralForm((prev) => ({
        ...prev,
        ...(data.vendor && data.confidence.vendor > 0.7 && !prev.vendor
          ? { vendor: data.vendor }
          : {}),
        ...(data.amount && data.confidence.amount > 0.7 && !prev.amount
          ? { amount: String(data.amount) }
          : {}),
        ...(data.date && data.confidence.date > 0.7 && !prev.date ? { date: data.date } : {}),
        ...(data.poNumber && data.confidence.poNumber > 0.7 && !prev.poNumber
          ? { poNumber: data.poNumber }
          : {}),
      }));
    } catch {
      /* OCR is best-effort */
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
      closeMaterialDialog();
      loadData();
    } catch {
      addToast('error', 'Failed to create material entry');
    } finally {
      setSubmitting(false);
    }
  }

  function openEditMaterial(entry: MaterialEntryResponse) {
    setEditingMaterialId(entry.id);
    setMaterialForm({
      employeeId: String(entry.employeeId),
      date: entry.date.split('T')[0],
      vendor: entry.vendor,
      amount: String(entry.amount),
      poNumber: entry.poNumber ?? '',
      description: entry.description ?? '',
      committedCostEntryId: entry.committedCostEntryId ?? '',
      receiptUrl: entry.receiptUrl,
    });
    setMaterialDialogOpen(true);
  }

  function closeMaterialDialog() {
    setMaterialDialogOpen(false);
    setEditingMaterialId(null);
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
  }

  async function handleUpdateMaterial() {
    if (!editingMaterialId) return;
    setSubmitting(true);
    try {
      await apiPut(`/api/material-entries/${editingMaterialId}`, {
        employeeId: parseInt(materialForm.employeeId),
        date: materialForm.date,
        vendor: materialForm.vendor,
        amount: parseFloat(materialForm.amount),
        poNumber: materialForm.poNumber || null,
        description: materialForm.description || null,
        committedCostEntryId: materialForm.committedCostEntryId || null,
        receiptUrl: materialForm.receiptUrl,
      });
      addToast('success', 'Material entry updated');
      closeMaterialDialog();
      loadData();
    } catch {
      addToast('error', 'Failed to update material entry');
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

  async function handleDeleteMaterial(entryId: string) {
    try {
      await apiDelete(`/api/material-entries/${entryId}`);
      addToast('success', 'Material entry deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete material entry');
    }
  }

  async function handleDeleteRental(entryId: string) {
    try {
      await apiDelete(`/api/rental-entries/${entryId}`);
      addToast('success', 'Rental entry deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete rental entry');
    }
  }

  async function handleDeleteSubcontractor(entryId: string) {
    try {
      await apiDelete(`/api/subcontractor-entries/${entryId}`);
      addToast('success', 'Subcontractor entry deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete subcontractor entry');
    }
  }

  async function handleDeleteToolsGeneral(entryId: string) {
    try {
      await apiDelete(`/api/tools-general-entries/${entryId}`);
      addToast('success', 'Tools & general entry deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete tools & general entry');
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
      setTmForm({
        description: '',
        customerRepresentativeId: '',
      });
      loadData();
    } catch {
      addToast('error', 'Failed to create T&M sheet');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadTmPdf(sheetId: string, tmNumber: number) {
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
      a.download = `TM-Tag-${tmNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      addToast('error', 'Failed to download PDF');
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

  async function handleFinalizeTmSheet(tmId: string) {
    try {
      await apiPost(`/api/tm-sheets/${tmId}/finalize`);
      addToast('success', 'T&M sheet finalized and sent for signatures');
      loadData();
    } catch {
      addToast('error', 'Failed to finalize T&M sheet');
    }
  }

  async function handleRedistributeTmSignature(tmId: string) {
    try {
      await apiPost(`/api/tm-sheets/${tmId}/redistribute-signature`);
      addToast('success', 'Signature request redistributed');
      loadData();
    } catch {
      addToast('error', 'Failed to redistribute signature request');
    }
  }

  async function handleRedistributeTmFinalCopy(tmId: string) {
    try {
      await apiPost(`/api/tm-sheets/${tmId}/redistribute-final-copy`);
      addToast('success', 'Final signed copy redistributed');
      loadData();
    } catch {
      addToast('error', 'Failed to redistribute final signed copy');
    }
  }

  async function handleAddTmRecipient() {
    if (!newTmRecipient.email) return;
    try {
      await apiPost(`/api/projects/${id}/tm-recipients`, {
        email: newTmRecipient.email,
        name: newTmRecipient.name || null,
      });
      setNewTmRecipient({ email: '', name: '' });
      const res = await apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(
        `/api/projects/${id}/tm-recipients`,
      );
      setTmRecipients(res.data);
      addToast('success', 'T&M recipient added');
    } catch {
      addToast('error', 'Failed to add T&M recipient');
    }
  }

  async function handleRemoveTmRecipient(recipientId: string) {
    try {
      await apiDelete(`/api/projects/${id}/tm-recipients/${recipientId}`);
      setTmRecipients((prev) => prev.filter((r) => r.id !== recipientId));
      addToast('success', 'T&M recipient removed');
    } catch {
      addToast('error', 'Failed to remove T&M recipient');
    }
  }

  async function handleToggleRepRecipient(
    rep: CustomerRepresentativeResponse,
    isCurrentlyOn: boolean,
  ) {
    if (isCurrentlyOn) {
      const match = tmRecipients.find((r) => r.email === rep.email);
      if (match) {
        await handleRemoveTmRecipient(match.id);
      }
    } else {
      try {
        await apiPost(`/api/projects/${id}/tm-recipients`, { email: rep.email, name: rep.name });
        const res = await apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(
          `/api/projects/${id}/tm-recipients`,
        );
        setTmRecipients(res.data);
      } catch {
        addToast('error', 'Failed to add T&M recipient');
      }
    }
  }

  async function handleToggleRepSigner(
    rep: CustomerRepresentativeResponse,
    isCurrentlySigner: boolean,
  ) {
    const existingRecipient = tmRecipients.find((r) => r.email === rep.email);
    try {
      if (isCurrentlySigner && existingRecipient) {
        // Uncheck signer: keep as recipient, set isSigner=false
        await apiPatch(`/api/projects/${id}/tm-recipients/${existingRecipient.id}`, {
          isSigner: false,
        });
      } else if (!existingRecipient) {
        // Not yet a recipient: add with isSigner=true
        await apiPost(`/api/projects/${id}/tm-recipients`, {
          email: rep.email,
          name: rep.name,
          isSigner: true,
        });
      } else {
        // Already a recipient: update isSigner=true
        await apiPatch(`/api/projects/${id}/tm-recipients/${existingRecipient.id}`, {
          isSigner: true,
        });
      }
      const res = await apiGet<ApiSuccessResponse<ProjectTmRecipientResponse[]>>(
        `/api/projects/${id}/tm-recipients`,
      );
      setTmRecipients(res.data);
    } catch {
      addToast('error', 'Failed to update signer');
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

  async function handleOpenDailyLogDetail(log: DailyLogResponse) {
    setSelectedDailyLog(log);
    setDailyLogPhotoUrls([]);
    setDailyLogDetailDialogOpen(true);

    if (log.pictureUrls.length === 0) {
      setDailyLogPhotosLoading(false);
      return;
    }

    setDailyLogPhotosLoading(true);
    let hasResolutionFailure = false;
    const resolvedUrls = await Promise.all(
      log.pictureUrls.map(async (pictureUrl) => {
        try {
          return await resolveStorageFileUrl(pictureUrl);
        } catch {
          hasResolutionFailure = true;
          return pictureUrl;
        }
      }),
    );

    if (hasResolutionFailure) {
      addToast('error', 'Failed to load one or more daily log photos');
    }
    setDailyLogPhotoUrls(resolvedUrls);
    setDailyLogPhotosLoading(false);
  }

  function closeDailyLogDetailDialog() {
    setDailyLogDetailDialogOpen(false);
    setSelectedDailyLog(null);
    setDailyLogPhotoUrls([]);
    setDailyLogPhotosLoading(false);
    setExpandedDailyLogPhotoUrl(null);
  }

  if (loading) return <PageLoading />;
  if (!project) return <div className="text-text-secondary">Project not found</div>;

  const fs = project.financialSummary;
  const projectCreditCardExpenses = [...materialEntries].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
  const approvedCreditCardSpent = projectCreditCardExpenses.reduce(
    (total, entry) => (entry.isApprovedByAccountsPayable ? total + entry.amount : total),
    0,
  );
  const creditCardBudget = fs.materialBudget;
  const creditCardRemaining = creditCardBudget - approvedCreditCardSpent;
  const canViewFinancials =
    isWorkspaceOwner || ctxHasPermission(PERMISSIONS.PROJECTS_VIEW_FINANCIALS);

  const tabs = [
    {
      id: 'details',
      label: canViewFinancials ? 'Details & Financial' : 'Details',
      content: (
        <div className="flex flex-col gap-6">
          <Card>
            <div className="flex items-center justify-between">
              <CardTitle>Project Details</CardTitle>
              <div className="flex gap-2">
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
                {!project.isCompleted && !editingProject ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setProjectForm({
                        name: project.name,
                        siteAddress: project.siteAddress || '',
                        billingAddress: project.billingAddress || '',
                        jobStatus: project.jobStatus || '',
                        overhead: project.overhead || '',
                        markup: project.markup || '',
                        projectManagerId:
                          project.projectManagerId != null ? String(project.projectManagerId) : '',
                        estimator: project.estimator || '',
                        estimateNumber: project.estimateNumber || '',
                        startDate: project.startDate ? project.startDate.split('T')[0] : '',
                        completionDeadline: project.completionDeadline
                          ? project.completionDeadline.split('T')[0]
                          : '',
                        dateAwarded: project.dateAwarded ? project.dateAwarded.split('T')[0] : '',
                        customerPoNumber: project.customerPoNumber || '',
                        projectBidAmount:
                          project.projectBidAmount != null ? String(project.projectBidAmount) : '',
                        bidAverageHourlyRate:
                          project.bidAverageHourlyRate != null
                            ? String(project.bidAverageHourlyRate)
                            : '',
                        bidTotalHours:
                          project.bidTotalHours != null ? String(project.bidTotalHours) : '',
                        generalContractor: project.generalContractor || '',
                        generalContractorJobNumber: project.generalContractorJobNumber || '',
                        generalContractorOfficePhoneNumber:
                          project.generalContractorOfficePhoneNumber || '',
                        generalContractorProjectManager:
                          project.generalContractorProjectManager || '',
                        generalContractorProjectManagerCellNumber:
                          project.generalContractorProjectManagerCellNumber || '',
                        generalContractorSuperIntendent:
                          project.generalContractorSuperIntendent || '',
                        generalContractorSuperIntendentCellNumber:
                          project.generalContractorSuperIntendentCellNumber || '',
                        isRecurringBilling: String(project.isRecurringBilling),
                        pencilCopyMonthlyDate:
                          project.pencilCopyMonthlyDate != null
                            ? String(project.pencilCopyMonthlyDate)
                            : '',
                        invoiceMonthlyDate:
                          project.invoiceMonthlyDate != null
                            ? String(project.invoiceMonthlyDate)
                            : '',
                        estimateMaterialAmount:
                          project.estimateMaterialAmount != null
                            ? String(project.estimateMaterialAmount)
                            : '',
                        estimateSubcontractorAmount:
                          project.estimateSubcontractorAmount != null
                            ? String(project.estimateSubcontractorAmount)
                            : '',
                        estimateRentalAmount:
                          project.estimateRentalAmount != null
                            ? String(project.estimateRentalAmount)
                            : '',
                        estimateToolsGeneralAmount:
                          project.estimateToolsGeneralAmount != null
                            ? String(project.estimateToolsGeneralAmount)
                            : '',
                      });
                      setEditingProject(true);
                    }}
                  >
                    Edit
                  </Button>
                ) : !project.isCompleted ? (
                  <>
                    <Button size="sm" loading={submitting} onClick={handleSaveProject}>
                      Save
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditingProject(false)}>
                      Cancel
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
            {project.isCompleted && (
              <div className="mt-4 rounded-lg border border-border bg-surface-secondary p-3 text-sm text-text-secondary">
                This project is completed. Details are view-only until the project is reopened.
              </div>
            )}
            {editingProject ? (
              <div className="mt-4 flex flex-col gap-6">
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-text-secondary">Basic Info</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Name"
                      value={projectForm.name}
                      onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                    />
                    <Select
                      label="Status"
                      value={projectForm.jobStatus}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, jobStatus: e.target.value })
                      }
                      options={[
                        { value: 'ACTIVE', label: 'Active' },
                        { value: 'COMPLETED', label: 'Completed' },
                        { value: 'CANCELLED', label: 'Cancelled' },
                      ]}
                    />
                    <Select
                      label="Project Manager"
                      value={projectForm.projectManagerId}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, projectManagerId: e.target.value })
                      }
                      options={employees.map((emp) => ({
                        value: String(emp.id),
                        label: getFullName(emp),
                      }))}
                      placeholder="None"
                    />
                    <Input
                      label="Estimator"
                      value={projectForm.estimator}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, estimator: e.target.value })
                      }
                    />
                    <Input
                      label="Customer PO #"
                      value={projectForm.customerPoNumber}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, customerPoNumber: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-semibold text-text-secondary">Addresses</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Site Address"
                      value={projectForm.siteAddress}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, siteAddress: e.target.value })
                      }
                    />
                    <Input
                      label="Billing Address"
                      value={projectForm.billingAddress}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, billingAddress: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-semibold text-text-secondary">Dates</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DateInput
                      label="Start Date"
                      value={projectForm.startDate}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, startDate: e.target.value })
                      }
                    />
                    <DateInput
                      label="Completion Deadline"
                      value={projectForm.completionDeadline}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, completionDeadline: e.target.value })
                      }
                    />
                    <DateInput
                      label="Date Awarded"
                      value={projectForm.dateAwarded}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, dateAwarded: e.target.value })
                      }
                    />
                  </div>
                </div>

                {canViewFinancials && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-text-secondary">Financial</h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Input
                        label="Estimate Number"
                        value={projectForm.estimateNumber}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, estimateNumber: e.target.value })
                        }
                      />
                      <Input
                        label="Estimate Amount"
                        type="currency"
                        step="0.01"
                        value={projectForm.projectBidAmount}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, projectBidAmount: e.target.value })
                        }
                      />
                      <Input
                        label="Estimate Material Amount"
                        type="currency"
                        step="0.01"
                        value={projectForm.estimateMaterialAmount}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, estimateMaterialAmount: e.target.value })
                        }
                      />
                      <Input
                        label="Estimate Subcontractor Amount"
                        type="currency"
                        step="0.01"
                        value={projectForm.estimateSubcontractorAmount}
                        onChange={(e) =>
                          setProjectForm({
                            ...projectForm,
                            estimateSubcontractorAmount: e.target.value,
                          })
                        }
                      />
                      <Input
                        label="Estimate Rental Amount"
                        type="currency"
                        step="0.01"
                        value={projectForm.estimateRentalAmount}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, estimateRentalAmount: e.target.value })
                        }
                      />
                      <Input
                        label="Estimate Tools & General Amount"
                        type="currency"
                        step="0.01"
                        value={projectForm.estimateToolsGeneralAmount}
                        onChange={(e) =>
                          setProjectForm({
                            ...projectForm,
                            estimateToolsGeneralAmount: e.target.value,
                          })
                        }
                      />
                      <Input
                        label="Bid Avg Hourly Rate"
                        type="currency"
                        step="0.01"
                        value={projectForm.bidAverageHourlyRate}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, bidAverageHourlyRate: e.target.value })
                        }
                      />
                      <Input
                        label="Bid Total Hours"
                        type="number"
                        value={projectForm.bidTotalHours}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, bidTotalHours: e.target.value })
                        }
                      />
                      <Input
                        label="Overhead"
                        value={projectForm.overhead}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, overhead: e.target.value })
                        }
                      />
                      <Input
                        label="Markup"
                        value={projectForm.markup}
                        onChange={(e) => setProjectForm({ ...projectForm, markup: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="mb-3 text-sm font-semibold text-text-secondary">
                    General Contractor
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="GC Name"
                      value={projectForm.generalContractor}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, generalContractor: e.target.value })
                      }
                    />
                    <Input
                      label="GC Job #"
                      value={projectForm.generalContractorJobNumber}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorJobNumber: e.target.value,
                        })
                      }
                    />
                    <Input
                      label="GC Office Phone"
                      value={projectForm.generalContractorOfficePhoneNumber}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorOfficePhoneNumber: e.target.value,
                        })
                      }
                    />
                    <Input
                      label="GC Project Manager"
                      value={projectForm.generalContractorProjectManager}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorProjectManager: e.target.value,
                        })
                      }
                    />
                    <Input
                      label="GC PM Cell"
                      value={projectForm.generalContractorProjectManagerCellNumber}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorProjectManagerCellNumber: e.target.value,
                        })
                      }
                    />
                    <Input
                      label="GC Superintendent"
                      value={projectForm.generalContractorSuperIntendent}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorSuperIntendent: e.target.value,
                        })
                      }
                    />
                    <Input
                      label="GC Super. Cell"
                      value={projectForm.generalContractorSuperIntendentCellNumber}
                      onChange={(e) =>
                        setProjectForm({
                          ...projectForm,
                          generalContractorSuperIntendentCellNumber: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                {canViewFinancials && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-text-secondary">Billing</h3>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Select
                        label="Recurring Billing"
                        value={projectForm.isRecurringBilling}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, isRecurringBilling: e.target.value })
                        }
                        options={[
                          { value: 'false', label: 'No' },
                          { value: 'true', label: 'Yes' },
                        ]}
                      />
                      {projectForm.isRecurringBilling === 'true' && (
                        <>
                          <Input
                            label="Pencil Copy Monthly Date (1-31)"
                            type="number"
                            min="1"
                            max="31"
                            value={projectForm.pencilCopyMonthlyDate}
                            onChange={(e) =>
                              setProjectForm({
                                ...projectForm,
                                pencilCopyMonthlyDate: e.target.value,
                              })
                            }
                          />
                          <Input
                            label="Invoice Monthly Date (1-31)"
                            type="number"
                            min="1"
                            max="31"
                            value={projectForm.invoiceMonthlyDate}
                            onChange={(e) =>
                              setProjectForm({ ...projectForm, invoiceMonthlyDate: e.target.value })
                            }
                          />
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-text-secondary">Job Number</dt>
                  <dd className="text-sm font-medium">{project.jobNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Customer</dt>
                  <dd className="text-sm">{project.customerName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Project Manager</dt>
                  <dd className="text-sm">{project.projectManagerName || '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Status</dt>
                  <dd>
                    <Badge variant={project.isCompleted ? 'success' : 'primary'}>
                      {project.jobStatus || (project.isCompleted ? 'Completed' : 'Active')}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Start Date</dt>
                  <dd className="text-sm">{formatDate(project.startDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Deadline</dt>
                  <dd className="text-sm">{formatDate(project.completionDeadline)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Site Address</dt>
                  <dd className="text-sm">{project.siteAddress || '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">GC</dt>
                  <dd className="text-sm">{project.generalContractor || '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-text-secondary">Estimator</dt>
                  <dd className="text-sm">{project.estimator || '-'}</dd>
                </div>
              </dl>
            )}
          </Card>

          {canViewFinancials && (
            <>
              <Card>
                <CardTitle>Project Amount</CardTitle>
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Estimate Amount</p>
                    <p className="text-lg font-semibold">
                      {fs.projectBidAmount != null ? formatCurrency(fs.projectBidAmount) : '-'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Change Orders Approved</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.changeOrdersApproved)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">T&amp;M Amount</p>
                    <p className="text-lg font-semibold">{formatCurrency(fs.tmAmount)}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Total Project Amount</p>
                    <p className="text-lg font-semibold">{formatCurrency(fs.totalProjectAmount)}</p>
                  </div>
                </div>
              </Card>

              <Card>
                <CardTitle>Financial Summary</CardTitle>
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Total Spent</p>
                    <p className="text-lg font-semibold">{formatCurrency(fs.totalSpent)}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Amount Billed</p>
                    <p className="text-lg font-semibold">{formatCurrency(fs.bidAmountBilled)}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Amount Received</p>
                    <p className="text-lg font-semibold">{formatCurrency(fs.bidAmountReceived)}</p>
                  </div>
                </div>
              </Card>

              <Card>
                <CardTitle>Budget vs Spent</CardTitle>
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Labor (Fully Burdened)</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.laborFullyBurdenedCost)}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {formatCurrency(fs.laborTotal)}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Remaining: {formatCurrency(fs.laborTotal - fs.laborFullyBurdenedCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Hours Worked</p>
                    <p className="text-lg font-semibold">
                      {fs.totalHoursWorked}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {fs.bidTotalHours ?? '-'}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">Remaining: {fs.hoursRemaining}</p>
                  </div>
                  {canViewFinancials && (
                    <>
                      <div className="rounded-lg border border-border p-3">
                        <p className="text-xs text-text-secondary">Bid Avg Hourly Rate</p>
                        <p className="text-lg font-semibold">
                          {fs.bidAverageHourlyRate != null
                            ? formatCurrency(fs.bidAverageHourlyRate)
                            : '-'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border p-3">
                        <p className="text-xs text-text-secondary">Actual Avg Hourly Rate</p>
                        <p className="text-lg font-semibold">
                          {fs.totalHoursWorked > 0
                            ? formatCurrency(fs.actualBurdenedHourlyRate)
                            : '-'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                        <p className="text-xs font-medium text-text-secondary">
                          Adjusted Hours Remaining
                        </p>
                        <p className="text-lg font-bold">
                          {fs.actualBurdenedHourlyRate > 0
                            ? fs.adjustedHoursRemaining.toFixed(1)
                            : '-'}
                        </p>
                      </div>
                    </>
                  )}
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Material</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.materialSpent)}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {formatCurrency(fs.materialBudget)}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Remaining: {formatCurrency(fs.materialRemaining)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Subcontractors</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.subcontractorSpent)}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {formatCurrency(fs.subcontractorBudget)}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Remaining: {formatCurrency(fs.subcontractorRemaining)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Rentals</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.rentalSpent)}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {formatCurrency(fs.rentalBudget)}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Remaining: {formatCurrency(fs.rentalRemaining)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-text-secondary">Tools &amp; General</p>
                    <p className="text-lg font-semibold">
                      {formatCurrency(fs.toolsGeneralSpent)}
                      <span className="text-xs font-normal text-text-secondary">
                        {' '}
                        / {formatCurrency(fs.toolsGeneralBudget)}
                      </span>
                    </p>
                    <p className="text-xs text-text-secondary">
                      Remaining: {formatCurrency(fs.toolsGeneralRemaining)}
                    </p>
                  </div>
                </div>
              </Card>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'labor',
      label: 'Labor',
      content: (
        <div>
          <div className="mb-4 flex items-start justify-between">
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Bid Avg Rate</p>
                <p className="font-semibold">
                  {fs.bidAverageHourlyRate != null ? formatCurrency(fs.bidAverageHourlyRate) : '-'}
                  /hr
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Current Avg Rate</p>
                <p className="font-semibold">{formatCurrency(fs.currentAverageHourlyRate)}/hr</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Hours Worked</p>
                <p className="font-semibold">{fs.totalHoursWorked}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Hours Remaining</p>
                <p className="font-semibold">{fs.hoursRemaining}</p>
              </div>
            </div>
            <Button size="sm" className="ml-4" onClick={() => setTimeEntryDialogOpen(true)}>
              Add Time Entry
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.date as string),
              },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              { key: 'standardTimeHours', header: 'ST Hrs' },
              { key: 'overtimeHours', header: 'OT Hrs' },
              { key: 'doubleTimeHours', header: 'DT Hrs' },
              {
                key: 'status',
                header: 'Status',
                render: (item: Record<string, unknown>) => (
                  <Badge variant="secondary">{item.status as string}</Badge>
                ),
              },
            ]}
            data={timeEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No time entries for this project"
            persistSortKey="project-detail:time-entries"
          />
        </div>
      ),
    },
    {
      id: 'material',
      label: 'Material',
      content: (
        <div>
          <div className="mb-4 flex items-start justify-between">
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Budget</p>
                <p className="font-semibold">{formatCurrency(creditCardBudget)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Spent</p>
                <p className="font-semibold">{formatCurrency(approvedCreditCardSpent)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Remaining</p>
                <p className="font-semibold">{formatCurrency(creditCardRemaining)}</p>
              </div>
            </div>
            <Button
              size="sm"
              className="ml-4"
              onClick={() => {
                setEditingMaterialId(null);
                setMaterialDialogOpen(true);
              }}
            >
              Add Material
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.date as string),
              },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              { key: 'vendor', header: 'Vendor', sortable: true },
              {
                key: 'amount',
                header: 'Amount',
                render: (item: Record<string, unknown>) => formatCurrency(item.amount as number),
              },
              { key: 'poNumber', header: 'PO #' },
              {
                key: 'receiptUrl',
                header: 'Receipt',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as MaterialEntryResponse;
                  if (!entry.receiptUrl)
                    return <span className="text-text-secondary text-xs">--</span>;
                  const resolvedUrl = materialReceiptUrls[entry.id];
                  return resolvedUrl ? (
                    <div className="flex items-center gap-1">
                      <a
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:text-primary/80 text-sm underline"
                      >
                        View
                      </a>
                      <ReceiptPdfButton src={resolvedUrl} />
                    </div>
                  ) : (
                    <span className="text-text-secondary text-xs">Loading...</span>
                  );
                },
              },
              {
                key: 'isApprovedByAccountsPayable',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as MaterialEntryResponse;
                  return (
                    <Badge
                      variant={
                        entry.isApprovedByAccountsPayable
                          ? 'success'
                          : entry.isSentToAccountsPayable
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {entry.isApprovedByAccountsPayable
                        ? 'Approved'
                        : entry.isSentToAccountsPayable
                          ? 'Pending'
                          : 'Draft'}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Edit',
                        onClick: () => openEditMaterial(item as unknown as MaterialEntryResponse),
                      },
                      {
                        label: 'Delete',
                        onClick: () => setDeleteMaterialId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={projectCreditCardExpenses as unknown as Record<string, unknown>[]}
            emptyMessage="No material entries for this project"
            persistSortKey="project-detail:material"
          />
        </div>
      ),
    },
    {
      id: 'rentals',
      label: 'Rentals',
      content: (
        <div>
          <div className="mb-4 flex items-start justify-between">
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Budget</p>
                <p className="font-semibold">{formatCurrency(fs.rentalBudget)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Spent</p>
                <p className="font-semibold">{formatCurrency(fs.rentalSpent)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Remaining</p>
                <p className="font-semibold">{formatCurrency(fs.rentalRemaining)}</p>
              </div>
            </div>
            <Button size="sm" className="ml-4" onClick={() => setRentalDialogOpen(true)}>
              Add Rental
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.date as string),
              },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              { key: 'vendor', header: 'Vendor', sortable: true },
              {
                key: 'amount',
                header: 'Amount',
                render: (item: Record<string, unknown>) => formatCurrency(item.amount as number),
              },
              { key: 'poNumber', header: 'PO #' },
              {
                key: 'receiptUrl',
                header: 'Receipt',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as RentalEntryResponse;
                  if (!entry.receiptUrl)
                    return <span className="text-text-secondary text-xs">--</span>;
                  const resolvedUrl = rentalReceiptUrls[entry.id];
                  return resolvedUrl ? (
                    <div className="flex items-center gap-1">
                      <a
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:text-primary/80 text-sm underline"
                      >
                        View
                      </a>
                      <ReceiptPdfButton src={resolvedUrl} />
                    </div>
                  ) : (
                    <span className="text-text-secondary text-xs">Loading...</span>
                  );
                },
              },
              {
                key: 'description',
                header: 'Description',
                render: (item: Record<string, unknown>) => {
                  const desc = item.description as string | null;
                  if (!desc) return '-';
                  return desc.length > 40 ? desc.slice(0, 40) + '...' : desc;
                },
              },
              {
                key: 'isApprovedByAccountsPayable',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as RentalEntryResponse;
                  return (
                    <Badge
                      variant={
                        entry.isApprovedByAccountsPayable
                          ? 'success'
                          : entry.isSentToAccountsPayable
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {entry.isApprovedByAccountsPayable
                        ? 'Approved'
                        : entry.isSentToAccountsPayable
                          ? 'Pending'
                          : 'Draft'}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Delete',
                        onClick: () => setDeleteRentalId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={rentalEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No rental entries for this project"
            persistSortKey="project-detail:rental"
          />
        </div>
      ),
    },
    {
      id: 'subcontractors',
      label: 'Subcontractors',
      content: (
        <div>
          <div className="mb-4 flex items-start justify-between">
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Budget</p>
                <p className="font-semibold">{formatCurrency(fs.subcontractorBudget)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Spent</p>
                <p className="font-semibold">{formatCurrency(fs.subcontractorSpent)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Remaining</p>
                <p className="font-semibold">{formatCurrency(fs.subcontractorRemaining)}</p>
              </div>
            </div>
            <Button size="sm" className="ml-4" onClick={() => setSubcontractorDialogOpen(true)}>
              Add Subcontractor
            </Button>
          </div>
          <Table
            columns={[
              { key: 'subcontractorName', header: 'Subcontractor', sortable: true },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              {
                key: 'amount',
                header: 'Amount',
                render: (item: Record<string, unknown>) => formatCurrency(item.amount as number),
              },
              { key: 'poNumber', header: 'PO #' },
              {
                key: 'receiptUrl',
                header: 'Receipt',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as SubcontractorEntryResponse;
                  if (!entry.receiptUrl)
                    return <span className="text-text-secondary text-xs">--</span>;
                  const resolvedUrl = subcontractorReceiptUrls[entry.id];
                  return resolvedUrl ? (
                    <div className="flex items-center gap-1">
                      <a
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:text-primary/80 text-sm underline"
                      >
                        View
                      </a>
                      <ReceiptPdfButton src={resolvedUrl} />
                    </div>
                  ) : (
                    <span className="text-text-secondary text-xs">Loading...</span>
                  );
                },
              },
              {
                key: 'description',
                header: 'Description',
                render: (item: Record<string, unknown>) => {
                  const desc = item.description as string | null;
                  if (!desc) return '-';
                  return desc.length > 40 ? desc.slice(0, 40) + '...' : desc;
                },
              },
              {
                key: 'isApprovedByAccountsPayable',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as SubcontractorEntryResponse;
                  return (
                    <Badge
                      variant={
                        entry.isApprovedByAccountsPayable
                          ? 'success'
                          : entry.isSentToAccountsPayable
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {entry.isApprovedByAccountsPayable
                        ? 'Approved'
                        : entry.isSentToAccountsPayable
                          ? 'Pending'
                          : 'Draft'}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Delete',
                        onClick: () => setDeleteSubcontractorId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={subcontractorEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No subcontractor entries for this project"
            persistSortKey="project-detail:subcontractors"
          />
        </div>
      ),
    },
    {
      id: 'tools-general',
      label: 'Tools & General',
      content: (
        <div>
          <div className="mb-4 flex items-start justify-between">
            <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Budget</p>
                <p className="font-semibold">{formatCurrency(fs.toolsGeneralBudget)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Spent</p>
                <p className="font-semibold">{formatCurrency(fs.toolsGeneralSpent)}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-text-secondary">Remaining</p>
                <p className="font-semibold">{formatCurrency(fs.toolsGeneralRemaining)}</p>
              </div>
            </div>
            <Button size="sm" className="ml-4" onClick={() => setToolsGeneralDialogOpen(true)}>
              Add Entry
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortable: true,
                render: (item: Record<string, unknown>) => formatDate(item.date as string),
              },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              { key: 'vendor', header: 'Vendor', sortable: true },
              {
                key: 'amount',
                header: 'Amount',
                render: (item: Record<string, unknown>) => formatCurrency(item.amount as number),
              },
              { key: 'poNumber', header: 'PO #' },
              {
                key: 'receiptUrl',
                header: 'Receipt',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as ToolsGeneralEntryResponse;
                  if (!entry.receiptUrl)
                    return <span className="text-text-secondary text-xs">--</span>;
                  const resolvedUrl = toolsGeneralReceiptUrls[entry.id];
                  return resolvedUrl ? (
                    <div className="flex items-center gap-1">
                      <a
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:text-primary/80 text-sm underline"
                      >
                        View
                      </a>
                      <ReceiptPdfButton src={resolvedUrl} />
                    </div>
                  ) : (
                    <span className="text-text-secondary text-xs">Loading...</span>
                  );
                },
              },
              {
                key: 'description',
                header: 'Description',
                render: (item: Record<string, unknown>) => {
                  const desc = item.description as string | null;
                  if (!desc) return '-';
                  return desc.length > 40 ? desc.slice(0, 40) + '...' : desc;
                },
              },
              {
                key: 'isApprovedByAccountsPayable',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const entry = item as unknown as ToolsGeneralEntryResponse;
                  return (
                    <Badge
                      variant={
                        entry.isApprovedByAccountsPayable
                          ? 'success'
                          : entry.isSentToAccountsPayable
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {entry.isApprovedByAccountsPayable
                        ? 'Approved'
                        : entry.isSentToAccountsPayable
                          ? 'Pending'
                          : 'Draft'}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Delete',
                        onClick: () => setDeleteToolsGeneralId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={toolsGeneralEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No tools & general entries for this project"
            persistSortKey="project-detail:tools-general"
          />
        </div>
      ),
    },
    {
      id: 'committed-costs',
      label: 'Committed Costs',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button size="sm" onClick={openCreateCommittedCostDialog}>
              Create Committed Cost
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'vendorName',
                header: 'Vendor',
                sortable: true,
                render: (item: Record<string, unknown>) => {
                  const cc = item as unknown as CommittedCostResponse;
                  return (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedCostId(expandedCostId === cc.id ? null : cc.id);
                      }}
                      className="px-0 py-0 text-primary hover:text-primary/80 underline text-left"
                    >
                      {cc.vendorName}
                    </Button>
                  );
                },
              },
              {
                key: 'costType',
                header: 'Type',
                render: (item: Record<string, unknown>) => {
                  const t = item.costType as string | null;
                  if (!t) return '-';
                  return t === 'MATERIAL' ? 'Material' : 'Subcontractor';
                },
              },
              { key: 'poNumber', header: 'PO #' },
              {
                key: 'description',
                header: 'Description',
                render: (item: Record<string, unknown>) => {
                  const description = (item.description as string | null) ?? '';
                  if (!description) return '-';
                  return description.length > 60 ? `${description.slice(0, 60)}...` : description;
                },
              },
              {
                key: 'poAmount',
                header: 'PO Amount',
                render: (item: Record<string, unknown>) =>
                  item.poAmount != null ? formatCurrency(item.poAmount as number) : '-',
              },
              {
                key: 'retainagePercentage',
                header: 'Retainage %',
                render: (item: Record<string, unknown>) => `${item.retainagePercentage}%`,
              },
              {
                key: 'retainedAmount',
                header: 'Retainage Amount',
                render: (item: Record<string, unknown>) =>
                  formatCurrency((item.retainedAmount as number) ?? 0),
              },
              {
                key: 'amountInvoiced',
                header: 'Amount Invoiced',
                render: (item: Record<string, unknown>) =>
                  formatCurrency(
                    getCommittedCostInvoicedAmount(item as unknown as CommittedCostResponse),
                  ),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Edit',
                        onClick: () =>
                          openEditCommittedCostDialog(item as unknown as CommittedCostResponse),
                      },
                      {
                        label: 'Delete',
                        onClick: () => setDeleteCommittedCostId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={committedCosts as unknown as Record<string, unknown>[]}
            emptyMessage="No committed costs for this project"
            persistSortKey="project-detail:committed-costs"
          />
          {expandedCostId &&
            (() => {
              const cc = committedCosts.find((c) => c.id === expandedCostId);
              if (!cc) return null;
              const totalInvoiced = getCommittedCostInvoicedAmount(cc);
              const totalPaid = cc.invoices.reduce((s, i) => s + (i.paidAmount ?? 0), 0);
              return (
                <Card className="mt-4">
                  <div className="flex items-center justify-between mb-3">
                    <CardTitle>{cc.vendorName} — Invoices & Payments</CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setExpandedCostId(null)}
                      className="px-0 py-0 text-text-secondary hover:text-text-primary text-sm"
                    >
                      Close
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mb-4">
                    <div className="rounded-lg border border-border p-3">
                      <p className="text-xs text-text-secondary">PO Amount</p>
                      <p className="font-semibold">
                        {cc.poAmount != null ? formatCurrency(cc.poAmount) : '-'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <p className="text-xs text-text-secondary">Total Invoiced</p>
                      <p className="font-semibold">{formatCurrency(totalInvoiced)}</p>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <p className="text-xs text-text-secondary">Total Paid</p>
                      <p className="font-semibold">{formatCurrency(totalPaid)}</p>
                    </div>
                  </div>
                  {cc.invoices.length === 0 ? (
                    <p className="text-sm text-text-secondary">No invoices recorded.</p>
                  ) : (
                    <table className="w-full border-collapse text-sm">
                      <thead>
                        <tr className="bg-sidebar">
                          <th className="border-b border-border px-3 py-2 text-left font-semibold">
                            Invoice #
                          </th>
                          <th className="border-b border-border px-3 py-2 text-left font-semibold">
                            Date
                          </th>
                          <th className="border-b border-border px-3 py-2 text-right font-semibold">
                            Amount
                          </th>
                          <th className="border-b border-border px-3 py-2 text-center font-semibold">
                            Paid
                          </th>
                          <th className="border-b border-border px-3 py-2 text-right font-semibold">
                            Paid Amount
                          </th>
                          <th className="border-b border-border px-3 py-2 text-left font-semibold">
                            Paid Date
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {cc.invoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-sidebar/30">
                            <td className="border-b border-border px-3 py-2">
                              {inv.invoiceNumber}
                            </td>
                            <td className="border-b border-border px-3 py-2">
                              {formatDate(inv.invoiceDate)}
                            </td>
                            <td className="border-b border-border px-3 py-2 text-right">
                              {formatCurrency(inv.invoiceAmount)}
                            </td>
                            <td className="border-b border-border px-3 py-2 text-center">
                              <Badge variant={inv.isPaid ? 'success' : 'warning'}>
                                {inv.isPaid ? 'Paid' : 'Unpaid'}
                              </Badge>
                            </td>
                            <td className="border-b border-border px-3 py-2 text-right">
                              {inv.paidAmount != null ? formatCurrency(inv.paidAmount) : '-'}
                            </td>
                            <td className="border-b border-border px-3 py-2">
                              {formatDate(inv.paidDate)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Card>
              );
            })()}
        </div>
      ),
    },
    {
      id: 'change-orders',
      label: 'Change Orders',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button size="sm" onClick={() => setChangeOrderDialogOpen(true)}>
              Add Change Order
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'amount',
                header: 'Amount',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text = co.amount != null ? formatCurrency(co.amount) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'isApproved',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  return (
                    <Badge variant={co.isApproved ? 'success' : 'danger'}>
                      {co.isApproved ? 'Approved' : 'Denied'}
                    </Badge>
                  );
                },
              },
              {
                key: 'laborHours',
                header: 'Labor Hours',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text = co.laborHours != null ? String(co.laborHours) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'materialAmount',
                header: 'Material',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text = co.materialAmount != null ? formatCurrency(co.materialAmount) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'subcontractorAmount',
                header: 'Subcontractor',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text =
                    co.subcontractorAmount != null ? formatCurrency(co.subcontractorAmount) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'rentalAmount',
                header: 'Rental',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text = co.rentalAmount != null ? formatCurrency(co.rentalAmount) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'toolsGeneralAmount',
                header: 'Tools & General',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const text =
                    co.toolsGeneralAmount != null ? formatCurrency(co.toolsGeneralAmount) : '-';
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'description',
                header: 'Description',
                render: (item: Record<string, unknown>) => {
                  const co = item as unknown as ChangeOrderResponse;
                  const desc = co.description || '-';
                  const text = desc.length > 40 ? desc.slice(0, 40) + '...' : desc;
                  return co.isApproved ? (
                    text
                  ) : (
                    <span className="text-danger line-through">{text}</span>
                  );
                },
              },
              {
                key: 'dateCompleted',
                header: 'Date',
                render: (item: Record<string, unknown>) =>
                  formatDate(item.dateCompleted as string | null),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Delete',
                        onClick: () => setDeleteChangeOrderId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={changeOrders as unknown as Record<string, unknown>[]}
            emptyMessage="No change orders for this project"
            persistSortKey="project-detail:change-orders"
          />
        </div>
      ),
    },
    {
      id: 'tm',
      label: 'T&M',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button size="sm" onClick={() => setTmDialogOpen(true)}>
              Add T&M Sheet
            </Button>
          </div>
          <Table
            columns={[
              { key: 'tmNumber', header: 'T&M #', sortable: true },
              { key: 'description', header: 'Description' },
              {
                key: 'employees',
                header: 'Employees',
                render: (item: Record<string, unknown>) =>
                  String((item.employees as unknown[])?.length ?? 0),
              },
              {
                key: 'signerName',
                header: 'Signed By',
                render: (item: Record<string, unknown>) => {
                  const tm = item as unknown as TmSheetResponse;
                  return tm.signerName || tm.customerRepresentativeName || '-';
                },
              },
              {
                key: 'isDraft',
                header: 'Status',
                render: (item: Record<string, unknown>) => {
                  const tm = item as unknown as TmSheetResponse;
                  const statusLabel =
                    tm.status === 'DRAFT'
                      ? 'Draft'
                      : tm.status === 'AWAITING_SIGNATURES'
                        ? 'Awaiting Signatures'
                        : 'Complete';
                  const statusVariant: 'warning' | 'success' =
                    tm.status === 'COMPLETE' ? 'success' : 'warning';
                  return <Badge variant={statusVariant}>{statusLabel}</Badge>;
                },
              },
              {
                key: 'createdAt',
                header: 'Created',
                render: (item: Record<string, unknown>) => formatDate(item.createdAt as string),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => {
                  const tm = item as unknown as TmSheetResponse;
                  return (
                    <div className="flex flex-wrap gap-2">
                      {tm.isDraft && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFinalizeTmSheet(tm.id);
                          }}
                        >
                          Finalize
                        </Button>
                      )}
                      {!tm.isDraft && tm.status === 'AWAITING_SIGNATURES' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRedistributeTmSignature(tm.id);
                          }}
                        >
                          Redistribute for Signature
                        </Button>
                      )}
                      {!tm.isDraft && tm.status === 'COMPLETE' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRedistributeTmFinalCopy(tm.id);
                          }}
                        >
                          Redistribute Final Copy
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadTmPdf(tm.id, tm.tmNumber);
                        }}
                      >
                        PDF
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/tm-sheets/${tm.id}`);
                        }}
                      >
                        Open
                      </Button>
                    </div>
                  );
                },
              },
            ]}
            data={tmSheets as unknown as Record<string, unknown>[]}
            emptyMessage="No T&M sheets for this project"
            persistSortKey="project-detail:tm-sheets"
          />

          {/* T&M Email Recipients */}
          <Card className="mt-6">
            <CardTitle>T&M Email Recipients</CardTitle>
            <p className="text-sm text-text-secondary mb-4">
              When a T&M sheet is finalized, emails are sent to these recipients.
            </p>

            {/* Section A: Customer Representatives */}
            {customerReps.length > 0 && (
              <div className="mb-6">
                <h4 className="text-sm font-medium text-text-primary mb-1">
                  Customer Representatives
                </h4>
                <p className="text-xs text-text-secondary mb-3">
                  From customer settings. Edit on the customer page.
                </p>
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-sidebar/50">
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Name
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Email
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Phone
                        </th>
                        <th className="px-3 py-2 text-center font-medium text-text-secondary">
                          Signer
                        </th>
                        <th className="px-3 py-2 text-center font-medium text-text-secondary">
                          Receive Ticket
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerReps.map((rep) => {
                        const recipient = tmRecipients.find((r) => r.email === rep.email);
                        const isReceiving = !!recipient;
                        const isSigner = recipient?.isSigner ?? false;
                        return (
                          <tr key={rep.id} className="border-b border-border last:border-b-0">
                            <td className="px-3 py-2 text-text-primary">{rep.name}</td>
                            <td className="px-3 py-2 text-text-secondary">{rep.email}</td>
                            <td className="px-3 py-2 text-text-secondary">{rep.phoneNumber}</td>
                            <td className="px-3 py-2 text-center">
                              {rep.canSignTm ? (
                                <Checkbox
                                  size="sm"
                                  checked={isSigner}
                                  onChange={() => handleToggleRepSigner(rep, isSigner)}
                                />
                              ) : (
                                <span className="text-text-secondary">-</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <Checkbox
                                size="sm"
                                checked={isReceiving}
                                onChange={() => handleToggleRepRecipient(rep, isReceiving)}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Section B: Additional Recipients */}
            <div>
              <h4 className="text-sm font-medium text-text-primary mb-1">Additional Recipients</h4>
              <p className="text-xs text-text-secondary mb-3">
                Add extra email addresses not in the customer rep list.
              </p>
              {(() => {
                const repEmails = new Set(customerReps.map((r) => r.email));
                const additionalRecipients = tmRecipients.filter((r) => !repEmails.has(r.email));
                return additionalRecipients.length > 0 ? (
                  <div className="space-y-2 mb-4">
                    {additionalRecipients.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                      >
                        <div>
                          <span className="text-sm font-medium text-text-primary">{r.email}</span>
                          {r.name && (
                            <span className="text-sm text-text-secondary ml-2">({r.name})</span>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveTmRecipient(r.id)}
                          className="px-0 py-0 text-sm text-danger hover:underline"
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null;
              })()}
              <div className="flex gap-2">
                <Input
                  placeholder="Email"
                  value={newTmRecipient.email}
                  onChange={(e) => setNewTmRecipient({ ...newTmRecipient, email: e.target.value })}
                />
                <Input
                  placeholder="Name (optional)"
                  value={newTmRecipient.name}
                  onChange={(e) => setNewTmRecipient({ ...newTmRecipient, name: e.target.value })}
                />
                <Button size="sm" onClick={handleAddTmRecipient} disabled={!newTmRecipient.email}>
                  Add
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ),
    },
    {
      id: 'daily-logs',
      label: 'Daily Logs',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button size="sm" onClick={() => setDailyLogDialogOpen(true)}>
              Add Daily Log
            </Button>
          </div>
          <Table<DailyLogResponse>
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortable: true,
                render: (item: DailyLogResponse) => formatDate(item.date),
              },
              { key: 'employeeFirstName', header: 'First Name', sortable: true },
              { key: 'employeeLastName', header: 'Last Name', sortable: true },
              {
                key: 'weather',
                header: 'Weather',
                render: (item: DailyLogResponse) => item.weather || '-',
              },
              {
                key: 'temperature',
                header: 'Temp',
                render: (item: DailyLogResponse) => item.temperature || '-',
              },
              {
                key: 'notes',
                header: 'Notes',
                render: (item: DailyLogResponse) => {
                  const notes = item.notes;
                  if (!notes) return '-';
                  return notes.length > 60 ? notes.slice(0, 60) + '...' : notes;
                },
              },
            ]}
            data={dailyLogs}
            onRowClick={handleOpenDailyLogDetail}
            emptyMessage="No daily logs for this project"
            persistSortKey="project-detail:daily-logs"
          />
          {dailyLogs.length > 0 && (
            <p className="mt-2 text-xs text-text-secondary">
              Click a daily log row to view full details and photos.
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'billing',
      label: 'Billing',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setEditingBillingId(null);
                setBillingForm({
                  amountBilled: '',
                  dateBilled: '',
                  amountReceived: '',
                  dateReceived: '',
                  quickbooksInvoiceNumber: '',
                  notes: '',
                });
                setBillingDialogOpen(true);
              }}
            >
              Add Billing Entry
            </Button>
          </div>
          <Table
            columns={[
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
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => (
                  <ActionMenu
                    items={[
                      {
                        label: 'Edit',
                        onClick: () => openEditBilling(item as unknown as BillingEntryResponse),
                      },
                      {
                        label: 'Delete',
                        onClick: () => setDeleteBillingId(item.id as string),
                        variant: 'danger',
                      },
                    ]}
                  />
                ),
              },
            ]}
            data={billingEntries as unknown as Record<string, unknown>[]}
            emptyMessage="No billing entries for this project"
            persistSortKey="project-detail:billing"
          />
        </div>
      ),
    },
  ];

  const financialTabIds = ['committed-costs', 'change-orders', 'billing'];
  const visibleTabs = canViewFinancials
    ? tabs
    : tabs.filter((t) => !financialTabIds.includes(t.id));

  return (
    <div>
      <Button
        variant="ghost"
        onClick={() =>
          router.push(
            project.customerId ? `/projects/customers/${project.customerId}` : '/projects',
          )
        }
        className="mb-4"
      >
        &larr; Back to {project.customerName || 'Customers'}
      </Button>

      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-text-primary">{project.name}</h1>
            <Badge variant="secondary">{project.jobNumber}</Badge>
            <Badge variant={project.isCompleted ? 'success' : 'primary'}>
              {project.isCompleted ? 'Completed' : 'Active'}
            </Badge>
          </div>
          <Button variant="outline" size="sm" onClick={handleExportProjectPdf}>
            Export PDF
          </Button>
        </div>
        <p className="mt-1 text-sm text-text-secondary">{project.customerName}</p>
      </div>

      <Tabs tabs={visibleTabs} defaultTab="details" />

      <Dialog
        open={confirmCloseDialogOpen}
        onClose={() => setConfirmCloseDialogOpen(false)}
        title="Send Project to Billing"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">
            Are you sure you want to send this project to billing and mark it as completed?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmCloseDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={statusSubmitting} onClick={handleCloseProject}>
              Send to Billing
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Billing Dialog */}
      <Dialog
        open={billingDialogOpen}
        onClose={() => {
          setBillingDialogOpen(false);
          setEditingBillingId(null);
        }}
        title={editingBillingId ? 'Edit Billing Entry' : 'Add Billing Entry'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Amount Billed"
            type="currency"
            step="0.01"
            value={billingForm.amountBilled}
            onChange={(e) => setBillingForm({ ...billingForm, amountBilled: e.target.value })}
            required
          />
          <DateInput
            label="Date Billed"
            value={billingForm.dateBilled}
            onChange={(e) => setBillingForm({ ...billingForm, dateBilled: e.target.value })}
            required
          />
          <Input
            label="Amount Received"
            type="currency"
            step="0.01"
            value={billingForm.amountReceived}
            onChange={(e) => setBillingForm({ ...billingForm, amountReceived: e.target.value })}
          />
          <DateInput
            label="Date Received"
            value={billingForm.dateReceived}
            onChange={(e) => setBillingForm({ ...billingForm, dateReceived: e.target.value })}
          />
          <Input
            label="QuickBooks Invoice #"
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
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setBillingDialogOpen(false);
                setEditingBillingId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveBilling}>
              {editingBillingId ? 'Update' : 'Create'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Change Order Dialog */}
      <Dialog
        open={changeOrderDialogOpen}
        onClose={() => setChangeOrderDialogOpen(false)}
        title="Add Change Order"
        className="max-w-2xl"
      >
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            value={coForm.amount}
            onChange={(e) => setCoForm({ ...coForm, amount: e.target.value })}
          />
          <Select
            label="Status"
            value={coForm.isApproved}
            onChange={(e) => setCoForm({ ...coForm, isApproved: e.target.value })}
            options={[
              { value: 'true', label: 'Approved' },
              { value: 'false', label: 'Denied' },
            ]}
          />
          <Input
            label="Labor Hours"
            type="number"
            value={coForm.laborHours}
            onChange={(e) => setCoForm({ ...coForm, laborHours: e.target.value })}
          />
          <Input
            label="Labor Dollar Value"
            type="currency"
            step="0.01"
            value={coForm.laborDollarValue}
            onChange={(e) => setCoForm({ ...coForm, laborDollarValue: e.target.value })}
          />
          <Input
            label="Avg Hourly Rate"
            type="currency"
            step="0.01"
            value={coForm.averageHourlyRate}
            onChange={(e) => setCoForm({ ...coForm, averageHourlyRate: e.target.value })}
          />
          <Input
            label="Material Amount"
            type="currency"
            step="0.01"
            value={coForm.materialAmount}
            onChange={(e) => setCoForm({ ...coForm, materialAmount: e.target.value })}
          />
          <Input
            label="Subcontractor Amount"
            type="currency"
            step="0.01"
            value={coForm.subcontractorAmount}
            onChange={(e) => setCoForm({ ...coForm, subcontractorAmount: e.target.value })}
          />
          <Input
            label="Rental Amount"
            type="currency"
            step="0.01"
            value={coForm.rentalAmount}
            onChange={(e) => setCoForm({ ...coForm, rentalAmount: e.target.value })}
          />
          <Input
            label="Tools & General Amount"
            type="currency"
            step="0.01"
            value={coForm.toolsGeneralAmount}
            onChange={(e) => setCoForm({ ...coForm, toolsGeneralAmount: e.target.value })}
          />
          <DateInput
            label="Date Completed"
            value={coForm.dateCompleted}
            onChange={(e) => setCoForm({ ...coForm, dateCompleted: e.target.value })}
          />
          <div className="col-span-2">
            <Textarea
              label="Description"
              value={coForm.description}
              onChange={(e) => setCoForm({ ...coForm, description: e.target.value })}
            />
          </div>
          <div className="col-span-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setChangeOrderDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateChangeOrder}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Committed Cost Dialog */}
      <Dialog
        open={committedCostDialogOpen}
        onClose={() => {
          setCommittedCostDialogOpen(false);
          setEditingCommittedCostId(null);
        }}
        title={editingCommittedCostId ? 'Edit Committed Cost' : 'Create Committed Cost'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Vendor"
            value={ccForm.useCustomVendor ? '__custom__' : ccForm.vendorName}
            onChange={(e) =>
              setCcForm((prev) => ({
                ...prev,
                useCustomVendor: e.target.value === '__custom__',
                vendorName: e.target.value === '__custom__' ? '' : e.target.value,
              }))
            }
            options={[
              ...committedCostVendorOptions,
              { value: '__custom__', label: 'Other (enter manually)' },
            ]}
            placeholder="Select vendor"
          />
          {ccForm.useCustomVendor && (
            <Input
              label="Custom Vendor Name"
              value={ccForm.vendorName}
              onChange={(e) => setCcForm({ ...ccForm, vendorName: e.target.value })}
              required
            />
          )}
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
          <Input
            label="PO Amount"
            type="currency"
            step="0.01"
            value={ccForm.poAmount}
            onChange={(e) => setCcForm({ ...ccForm, poAmount: e.target.value })}
          />
          <Input
            label="Amount Invoiced"
            type="currency"
            step="0.01"
            min="0"
            value={ccForm.amountInvoiced}
            onChange={(e) => setCcForm({ ...ccForm, amountInvoiced: e.target.value })}
          />
          <DateInput
            label="PO Date"
            value={ccForm.poDate}
            onChange={(e) => setCcForm({ ...ccForm, poDate: e.target.value })}
          />
          <Input
            label="Retainage %"
            type="number"
            min="0"
            max="100"
            value={ccForm.retainagePercentage}
            onChange={(e) => setCcForm({ ...ccForm, retainagePercentage: e.target.value })}
          />
          <Input
            label="Retainage Amount"
            type="currency"
            step="0.01"
            min="0"
            value={ccForm.retainedAmount}
            onChange={(e) => setCcForm({ ...ccForm, retainedAmount: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCommittedCostDialogOpen(false);
                setEditingCommittedCostId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveCommittedCost}>
              {editingCommittedCostId ? 'Save Changes' : 'Create'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Time Entry Dialog */}
      <Dialog
        open={timeEntryDialogOpen}
        onClose={() => setTimeEntryDialogOpen(false)}
        title="Add Time Entry"
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Employee"
            value={timeForm.employeeId}
            onChange={(e) => setTimeForm({ ...timeForm, employeeId: e.target.value })}
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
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
              { value: 'FIRST', label: '1st Shift' },
              { value: 'SECOND', label: '2nd Shift' },
              { value: 'THIRD', label: '3rd Shift' },
            ]}
          />
          <Input
            label="Standard Time Hours"
            type="number"
            step="0.25"
            min="0"
            value={timeForm.standardTimeHours}
            onChange={(e) => setTimeForm({ ...timeForm, standardTimeHours: e.target.value })}
          />
          <Input
            label="Overtime Hours"
            type="number"
            step="0.25"
            min="0"
            value={timeForm.overtimeHours}
            onChange={(e) => setTimeForm({ ...timeForm, overtimeHours: e.target.value })}
          />
          <Input
            label="Double Time Hours"
            type="number"
            step="0.25"
            min="0"
            value={timeForm.doubleTimeHours}
            onChange={(e) => setTimeForm({ ...timeForm, doubleTimeHours: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTimeEntryDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateTimeEntry}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* T&M Sheet Dialog */}
      <Dialog open={tmDialogOpen} onClose={() => setTmDialogOpen(false)} title="Add T&M Sheet">
        <div className="flex flex-col gap-4">
          <Textarea
            label="Description"
            value={tmForm.description}
            onChange={(e) => setTmForm({ ...tmForm, description: e.target.value })}
          />
          <Select
            label="Customer Representative (Signer)"
            value={tmForm.customerRepresentativeId}
            onChange={(e) => setTmForm({ ...tmForm, customerRepresentativeId: e.target.value })}
            options={customerReps
              .filter((r) => r.canSignTm)
              .map((rep) => ({
                value: String(rep.id),
                label: rep.name,
              }))}
            placeholder="Select a customer representative"
          />
          {(() => {
            const selectedRep = tmForm.customerRepresentativeId
              ? customerReps.find((r) => String(r.id) === tmForm.customerRepresentativeId)
              : null;
            if (!selectedRep) return null;
            return (
              <div className="rounded-lg border border-border bg-sidebar/50 p-3">
                <p className="mb-1 text-xs font-medium text-text-secondary">
                  Signer: {selectedRep.name}
                </p>
                <p className="text-xs text-text-secondary">
                  {selectedRep.email} &middot; {selectedRep.phoneNumber}
                </p>
              </div>
            );
          })()}
          {customerReps.filter((r) => r.canSignTm).length === 0 && (
            <p className="text-xs text-text-secondary">
              No customer representatives available to sign T&amp;M sheets. Add a representative
              with signing permission on the customer page.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTmDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateTmSheet}>
              Create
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
        <div className="flex flex-col gap-4">
          <DateInput
            label="Date"
            value={dailyLogForm.date}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, date: e.target.value })}
            required
          />
          <Input
            label="Weather"
            value={dailyLogForm.weather}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, weather: e.target.value })}
            placeholder="e.g. Sunny, Rainy, Cloudy"
          />
          <Input
            label="Temperature"
            value={dailyLogForm.temperature}
            onChange={(e) => setDailyLogForm({ ...dailyLogForm, temperature: e.target.value })}
            placeholder="e.g. 75°F"
          />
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDailyLogDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateDailyLog}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Daily Log Detail Dialog */}
      <Dialog
        open={dailyLogDetailDialogOpen}
        onClose={closeDailyLogDetailDialog}
        title="Daily Log Details"
        className="max-h-[85vh] max-w-4xl overflow-y-auto"
      >
        {selectedDailyLog && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-sidebar/40 px-3 py-2">
                <p className="text-xs text-text-secondary">Date</p>
                <p className="text-sm font-medium text-text-primary">
                  {formatDate(selectedDailyLog.date)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-sidebar/40 px-3 py-2">
                <p className="text-xs text-text-secondary">Employee</p>
                <p className="text-sm font-medium text-text-primary">
                  {selectedDailyLog.employeeName}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-sidebar/40 px-3 py-2">
                <p className="text-xs text-text-secondary">Weather</p>
                <p className="text-sm font-medium text-text-primary">
                  {selectedDailyLog.weather || '-'}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-sidebar/40 px-3 py-2">
                <p className="text-xs text-text-secondary">Temperature</p>
                <p className="text-sm font-medium text-text-primary">
                  {selectedDailyLog.temperature || '-'}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-text-primary">Work Performed</h4>
              <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-sidebar/20 px-3 py-2 text-sm text-text-primary">
                {selectedDailyLog.notes || '-'}
              </p>
            </div>

            {selectedDailyLog.projectDelays && (
              <div>
                <h4 className="text-sm font-semibold text-text-primary">Project Delays</h4>
                <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-sidebar/20 px-3 py-2 text-sm text-text-primary">
                  {selectedDailyLog.projectDelays}
                </p>
              </div>
            )}

            <div>
              <h4 className="text-sm font-semibold text-text-primary">
                Subcontractors ({selectedDailyLog.subcontractors.length})
              </h4>
              {selectedDailyLog.subcontractors.length > 0 ? (
                <div className="mt-2 overflow-hidden rounded-lg border border-border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-sidebar/50">
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Name
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Crew Size
                        </th>
                        <th className="px-3 py-2 text-left font-medium text-text-secondary">
                          Hours
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedDailyLog.subcontractors.map((sub) => (
                        <tr key={sub.id} className="border-b border-border last:border-b-0">
                          <td className="px-3 py-2 text-text-primary">{sub.name}</td>
                          <td className="px-3 py-2 text-text-primary">
                            {sub.crewSize != null ? sub.crewSize : '-'}
                          </td>
                          <td className="px-3 py-2 text-text-primary">
                            {sub.hours != null ? sub.hours : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-1 text-sm text-text-secondary">No subcontractors logged.</p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold text-text-primary">
                Photos ({selectedDailyLog.pictureUrls.length})
              </h4>
              {selectedDailyLog.pictureUrls.length === 0 ? (
                <p className="mt-1 text-sm text-text-secondary">No photos attached.</p>
              ) : dailyLogPhotosLoading ? (
                <p className="mt-1 text-sm text-text-secondary">Loading photos...</p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {dailyLogPhotoUrls.map((url, index) => (
                    <Button
                      key={`${selectedDailyLog.id}-photo-${index}`}
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setExpandedDailyLogPhotoUrl(url)}
                      className="h-auto px-0 py-0 overflow-hidden rounded-lg border border-border bg-sidebar/30 text-left transition hover:border-primary"
                    >
                      <img
                        src={url}
                        alt={`Daily log photo ${index + 1}`}
                        className="h-40 w-full object-cover"
                      />
                      <p className="px-2 py-1 text-xs text-text-secondary">
                        Click to expand photo {index + 1}
                      </p>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Daily Log Photo Preview */}
      {expandedDailyLogPhotoUrl && (
        <FileViewer
          src={expandedDailyLogPhotoUrl}
          alt="Daily log photo"
          onClose={() => setExpandedDailyLogPhotoUrl(null)}
        />
      )}

      {/* Material Entry Dialog */}
      <Dialog
        open={materialDialogOpen}
        onClose={closeMaterialDialog}
        title={editingMaterialId ? 'Edit Material Entry' : 'Add Material Entry'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Employee"
            value={materialForm.employeeId}
            onChange={(e) => setMaterialForm({ ...materialForm, employeeId: e.target.value })}
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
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
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            min="0"
            value={materialForm.amount}
            onChange={(e) => setMaterialForm({ ...materialForm, amount: e.target.value })}
            required
          />
          <Input
            label="PO #"
            value={materialForm.poNumber}
            onChange={(e) => setMaterialForm({ ...materialForm, poNumber: e.target.value })}
          />
          <Input
            label="Description"
            value={materialForm.description}
            onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
          />
          {committedCosts.filter((cc) => !cc.costType || cc.costType === 'MATERIAL').length > 0 && (
            <Select
              label="Apply to Committed Cost"
              value={materialForm.committedCostEntryId}
              onChange={(e) =>
                setMaterialForm({ ...materialForm, committedCostEntryId: e.target.value })
              }
              options={committedCosts
                .filter((cc) => !cc.costType || cc.costType === 'MATERIAL')
                .map((cc) => ({
                  value: cc.id,
                  label: `${cc.vendorName}${cc.poNumber ? ` (PO: ${cc.poNumber})` : ''}`,
                }))}
              placeholder="None"
            />
          )}
          <FileUpload
            label="Receipt"
            folder="materials"
            accept="image/*,.pdf"
            value={materialForm.receiptUrl}
            onChange={(v) => setMaterialForm({ ...materialForm, receiptUrl: v as string | null })}
            onUploaded={handleMaterialOcr}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeMaterialDialog}>
              Cancel
            </Button>
            <Button
              loading={submitting}
              onClick={editingMaterialId ? handleUpdateMaterial : handleCreateMaterial}
            >
              {editingMaterialId ? 'Save Changes' : 'Create'}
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
        <div className="flex flex-col gap-4">
          <Select
            label="Employee"
            value={rentalForm.employeeId}
            onChange={(e) => setRentalForm({ ...rentalForm, employeeId: e.target.value })}
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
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
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            min="0"
            value={rentalForm.amount}
            onChange={(e) => setRentalForm({ ...rentalForm, amount: e.target.value })}
            required
          />
          <Input
            label="PO #"
            value={rentalForm.poNumber}
            onChange={(e) => setRentalForm({ ...rentalForm, poNumber: e.target.value })}
          />
          <Input
            label="Description"
            value={rentalForm.description}
            onChange={(e) => setRentalForm({ ...rentalForm, description: e.target.value })}
          />
          <FileUpload
            label="Receipt"
            folder="rentals"
            accept="image/*,.pdf"
            value={rentalForm.receiptUrl}
            onChange={(v) => setRentalForm({ ...rentalForm, receiptUrl: v as string | null })}
            onUploaded={handleRentalOcr}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRentalDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateRental}>
              Create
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
        <div className="flex flex-col gap-4">
          <Select
            label="Employee"
            value={subcontractorForm.employeeId}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, employeeId: e.target.value })
            }
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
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
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            min="0"
            value={subcontractorForm.amount}
            onChange={(e) => setSubcontractorForm({ ...subcontractorForm, amount: e.target.value })}
            required
          />
          <Input
            label="PO #"
            value={subcontractorForm.poNumber}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, poNumber: e.target.value })
            }
          />
          <Input
            label="Description"
            value={subcontractorForm.description}
            onChange={(e) =>
              setSubcontractorForm({ ...subcontractorForm, description: e.target.value })
            }
          />
          {committedCosts.filter((cc) => !cc.costType || cc.costType === 'SUBCONTRACTOR').length >
            0 && (
            <Select
              label="Apply to Committed Cost"
              value={subcontractorForm.committedCostEntryId}
              onChange={(e) =>
                setSubcontractorForm({
                  ...subcontractorForm,
                  committedCostEntryId: e.target.value,
                })
              }
              options={committedCosts
                .filter((cc) => !cc.costType || cc.costType === 'SUBCONTRACTOR')
                .map((cc) => ({
                  value: cc.id,
                  label: `${cc.vendorName}${cc.poNumber ? ` (PO: ${cc.poNumber})` : ''}`,
                }))}
              placeholder="None"
            />
          )}
          <FileUpload
            label="Receipt"
            folder="subcontractors"
            accept="image/*,.pdf"
            value={subcontractorForm.receiptUrl}
            onChange={(v) =>
              setSubcontractorForm({ ...subcontractorForm, receiptUrl: v as string | null })
            }
            onUploaded={handleSubcontractorOcr}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSubcontractorDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateSubcontractor}>
              Create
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
        <div className="flex flex-col gap-4">
          <Select
            label="Employee"
            value={toolsGeneralForm.employeeId}
            onChange={(e) =>
              setToolsGeneralForm({ ...toolsGeneralForm, employeeId: e.target.value })
            }
            options={employees.map((emp) => ({ value: String(emp.id), label: getFullName(emp) }))}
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
          <Input
            label="Amount"
            type="currency"
            step="0.01"
            min="0"
            value={toolsGeneralForm.amount}
            onChange={(e) => setToolsGeneralForm({ ...toolsGeneralForm, amount: e.target.value })}
            required
          />
          <Input
            label="PO #"
            value={toolsGeneralForm.poNumber}
            onChange={(e) => setToolsGeneralForm({ ...toolsGeneralForm, poNumber: e.target.value })}
          />
          <Input
            label="Description"
            value={toolsGeneralForm.description}
            onChange={(e) =>
              setToolsGeneralForm({ ...toolsGeneralForm, description: e.target.value })
            }
          />
          <FileUpload
            label="Receipt"
            folder="tools-general"
            accept="image/*,.pdf"
            value={toolsGeneralForm.receiptUrl}
            onChange={(v) =>
              setToolsGeneralForm({ ...toolsGeneralForm, receiptUrl: v as string | null })
            }
            onUploaded={handleToolsGeneralOcr}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setToolsGeneralDialogOpen(false)}>
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreateToolsGeneral}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Dialogs */}
      <ConfirmDialog
        open={deleteBillingId !== null}
        onClose={() => setDeleteBillingId(null)}
        onConfirm={async () => {
          if (deleteBillingId) {
            await handleDeleteBilling(deleteBillingId);
            setDeleteBillingId(null);
          }
        }}
        title="Delete Billing Entry"
        message="Are you sure you want to delete this billing entry? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteChangeOrderId !== null}
        onClose={() => setDeleteChangeOrderId(null)}
        onConfirm={async () => {
          if (deleteChangeOrderId) {
            await handleDeleteChangeOrder(deleteChangeOrderId);
            setDeleteChangeOrderId(null);
          }
        }}
        title="Delete Change Order"
        message="Are you sure you want to delete this change order? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteCommittedCostId !== null}
        onClose={() => setDeleteCommittedCostId(null)}
        onConfirm={async () => {
          if (deleteCommittedCostId) {
            await handleDeleteCommittedCost(deleteCommittedCostId);
            setDeleteCommittedCostId(null);
          }
        }}
        title="Delete Committed Cost"
        message="Are you sure you want to delete this committed cost? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteMaterialId !== null}
        onClose={() => setDeleteMaterialId(null)}
        onConfirm={async () => {
          if (deleteMaterialId) {
            await handleDeleteMaterial(deleteMaterialId);
            setDeleteMaterialId(null);
          }
        }}
        title="Delete Material Entry"
        message="Are you sure you want to delete this material entry? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteRentalId !== null}
        onClose={() => setDeleteRentalId(null)}
        onConfirm={async () => {
          if (deleteRentalId) {
            await handleDeleteRental(deleteRentalId);
            setDeleteRentalId(null);
          }
        }}
        title="Delete Rental Entry"
        message="Are you sure you want to delete this rental entry? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteSubcontractorId !== null}
        onClose={() => setDeleteSubcontractorId(null)}
        onConfirm={async () => {
          if (deleteSubcontractorId) {
            await handleDeleteSubcontractor(deleteSubcontractorId);
            setDeleteSubcontractorId(null);
          }
        }}
        title="Delete Subcontractor Entry"
        message="Are you sure you want to delete this subcontractor entry? This action cannot be undone."
      />
      <ConfirmDialog
        open={deleteToolsGeneralId !== null}
        onClose={() => setDeleteToolsGeneralId(null)}
        onConfirm={async () => {
          if (deleteToolsGeneralId) {
            await handleDeleteToolsGeneral(deleteToolsGeneralId);
            setDeleteToolsGeneralId(null);
          }
        }}
        title="Delete Tools & General Entry"
        message="Are you sure you want to delete this tools & general entry? This action cannot be undone."
      />
    </div>
  );
}
