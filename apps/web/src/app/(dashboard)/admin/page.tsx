'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardTitle } from '@/components/ui/card';
import { Table } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionMenu } from '@/components/ui/action-menu';
import { Tabs, TabBar } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { PageLoading } from '@/components/ui/loading';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/lib/permissions-context';
import {
  PERMISSIONS,
  PERMISSION_LABELS,
  QB_ACCOUNT_TYPES,
  QB_ACCOUNT_TYPE_LABELS,
} from '@spectra/shared';
import type {
  AdminUserInfo,
  HomeBaseResponse,
  PayClassificationResponse,
  BenefitsResponse,
  BenefitLineItemResponse,
  QbAccountMappingResponse,
  CompanyInfoResponse,
  ApiSuccessResponse,
  Permission,
  DepartmentResponse,
  QbAccountType,
  EquipmentResponse,
  ExpenseCategoryResponse,
} from '@spectra/shared';

export default function AdminPage() {
  const { addToast } = useToast();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { employeeId: myEmployeeId, isWorkspaceOwner: iAmOwner } = usePermissions();
  const [users, setUsers] = useState<AdminUserInfo[]>([]);
  const [homeBases, setHomeBases] = useState<HomeBaseResponse[]>([]);
  const [payClassifications, setPayClassifications] = useState<PayClassificationResponse[]>([]);
  const [benefits, setBenefits] = useState<BenefitsResponse[]>([]);
  const [qbMappings, setQbMappings] = useState<QbAccountMappingResponse[]>([]);
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);
  const [equipmentList, setEquipmentList] = useState<EquipmentResponse[]>([]);
  const [companyInfo, setCompanyInfo] = useState<CompanyInfoResponse>({
    name: '',
    address: '',
    phone: '',
    website: '',
  });
  const [companyInfoEditing, setCompanyInfoEditing] = useState(false);
  const [companyInfoForm, setCompanyInfoForm] = useState<CompanyInfoResponse>({
    name: '',
    address: '',
    phone: '',
    website: '',
  });
  const [loading, setLoading] = useState(true);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserInfo | null>(null);
  // Home base dialog
  const [hbDialogOpen, setHbDialogOpen] = useState(false);
  const [hbTitle, setHbTitle] = useState('');
  const [hbIsActive, setHbIsActive] = useState('true');
  const [editingHomeBaseId, setEditingHomeBaseId] = useState<string | null>(null);
  const [expandedHomeBaseId, setExpandedHomeBaseId] = useState<string | null>(null);

  // Pay classification dialog
  const [pcDialogOpen, setPcDialogOpen] = useState(false);
  const [pcHomeBaseId, setPcHomeBaseId] = useState<string>('');
  const [editingPayClassificationId, setEditingPayClassificationId] = useState<string | null>(null);
  const [payClassificationToDelete, setPayClassificationToDelete] =
    useState<PayClassificationResponse | null>(null);
  const [deletingPayClassification, setDeletingPayClassification] = useState(false);
  const [pcForm, setPcForm] = useState({
    title: '',
    homeBaseId: '',
    isSalary: 'false',
    hourlyRate: '',
  });

  // Benefits dialog
  const [benDialogOpen, setBenDialogOpen] = useState(false);
  const [benTitle, setBenTitle] = useState('');
  const [benIsActive, setBenIsActive] = useState('true');
  const [editingBenefitsId, setEditingBenefitsId] = useState<string | null>(null);
  const [expandedBenefitId, setExpandedBenefitId] = useState<string | null>(null);

  // Department dialog
  const [deptDialogOpen, setDeptDialogOpen] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptIsActive, setDeptIsActive] = useState('true');
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | null>(null);

  // Equipment dialog
  const [eqDialogOpen, setEqDialogOpen] = useState(false);
  const [eqForm, setEqForm] = useState({ name: '', type: '', description: '' });
  const [editingEquipmentId, setEditingEquipmentId] = useState<string | null>(null);

  // Expense category dialog
  const [expenseCategoryList, setExpenseCategoryList] = useState<ExpenseCategoryResponse[]>([]);
  const [ecDialogOpen, setEcDialogOpen] = useState(false);
  const [ecName, setEcName] = useState('');
  const [editingExpenseCategoryId, setEditingExpenseCategoryId] = useState<string | null>(null);
  const [deleteExpenseCategoryId, setDeleteExpenseCategoryId] = useState<string | null>(null);

  // Benefit line item dialog
  const [benLineItemDialogOpen, setBenLineItemDialogOpen] = useState(false);
  const [benLineItemBenefitId, setBenLineItemBenefitId] = useState<string>('');
  const [editingBenLineItemId, setEditingBenLineItemId] = useState<string | null>(null);
  const [benLineItemForm, setBenLineItemForm] = useState({
    title: '',
    isDeduction: 'false',
    isHourly: 'true',
    hourlyRate: '',
    percentage: '',
  });

  // QB account mapping dialog
  const [qbDialogOpen, setQbDialogOpen] = useState(false);
  const [qbForm, setQbForm] = useState({ departmentId: '', accountType: '', accountNumber: '' });
  const [editingQbMappingId, setEditingQbMappingId] = useState<string | null>(null);

  // Delete confirmations
  const [deleteHomeBaseId, setDeleteHomeBaseId] = useState<string | null>(null);
  const [deleteDepartmentId, setDeleteDepartmentId] = useState<string | null>(null);
  const [deleteBenefitsId, setDeleteBenefitsId] = useState<string | null>(null);
  const [deleteBenLineItem, setDeleteBenLineItem] = useState<{
    benefitId: string;
    lineItemId: string;
  } | null>(null);
  const [deleteQbMappingId, setDeleteQbMappingId] = useState<string | null>(null);
  const [deleteEquipmentId, setDeleteEquipmentId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [usersActiveTab, setUsersActiveTab] = useState<string>('active');
  const preselectedPermissionsOpenedRef = useRef(false);

  const loadData = useCallback(async () => {
    try {
      const [usersRes, hbRes, pcRes, benRes, qbRes, deptRes, ciRes, eqRes, ecRes] =
        await Promise.all([
          apiGet<ApiSuccessResponse<AdminUserInfo[]>>(
            '/api/admin/users?includeInactive=true',
          ).catch(() => ({
            data: [] as AdminUserInfo[],
          })),
          apiGet<ApiSuccessResponse<HomeBaseResponse[]>>('/api/admin/home-bases').catch(() => ({
            data: [] as HomeBaseResponse[],
          })),
          apiGet<ApiSuccessResponse<PayClassificationResponse[]>>(
            '/api/admin/pay-classifications',
          ).catch(() => ({ data: [] as PayClassificationResponse[] })),
          apiGet<ApiSuccessResponse<BenefitsResponse[]>>('/api/admin/benefits').catch(() => ({
            data: [] as BenefitsResponse[],
          })),
          apiGet<ApiSuccessResponse<QbAccountMappingResponse[]>>(
            '/api/admin/qb-account-mappings',
          ).catch(() => ({ data: [] as QbAccountMappingResponse[] })),
          apiGet<ApiSuccessResponse<DepartmentResponse[]>>('/api/admin/departments')
            .then((res) => res)
            .catch(() => ({ data: [] as DepartmentResponse[] })),
          apiGet<ApiSuccessResponse<CompanyInfoResponse>>('/api/admin/company-info').catch(() => ({
            data: { name: '', address: '', phone: '', website: '' } as CompanyInfoResponse,
          })),
          apiGet<ApiSuccessResponse<EquipmentResponse[]>>('/api/equipment').catch(() => ({
            data: [] as EquipmentResponse[],
          })),
          apiGet<ApiSuccessResponse<ExpenseCategoryResponse[]>>('/api/expense-categories').catch(
            () => ({
              data: [] as ExpenseCategoryResponse[],
            }),
          ),
        ]);
      setUsers(usersRes.data);
      setHomeBases(hbRes.data);
      setPayClassifications(pcRes.data);
      setBenefits(benRes.data);
      setQbMappings(qbRes.data);
      setDepartments(deptRes.data);
      setCompanyInfo(ciRes.data);
      setEquipmentList(eqRes.data);
      setExpenseCategoryList(ecRes.data);
    } catch {
      addToast('error', 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Navigate to permissions page for preselected user
  useEffect(() => {
    if (preselectedPermissionsOpenedRef.current || users.length === 0) return;

    const employeeIdParam = searchParams.get('employeeId');
    if (!employeeIdParam) return;

    const employeeId = Number.parseInt(employeeIdParam, 10);
    if (Number.isNaN(employeeId)) {
      preselectedPermissionsOpenedRef.current = true;
      return;
    }

    preselectedPermissionsOpenedRef.current = true;
    const targetUser = users.find((user) => user.employeeId === employeeId);
    if (!targetUser) return;

    router.push(`/admin/users/${employeeId}/permissions`);
  }, [users, searchParams, router]);

  async function handleToggleUserActive() {
    if (!deactivateTarget) return;
    const action = deactivateTarget.isActive ? 'deactivate' : 'reactivate';
    setSubmitting(true);
    try {
      await apiPatch(`/api/employees/${deactivateTarget.employeeId}/${action}`);
      addToast('success', `User ${action}d successfully`);
      setDeactivateTarget(null);
      loadData();
    } catch {
      addToast('error', `Failed to ${action} user`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveHomeBase() {
    if (!hbTitle.trim()) return;
    setSubmitting(true);
    try {
      if (editingHomeBaseId) {
        await apiPut(`/api/admin/home-bases/${editingHomeBaseId}`, {
          title: hbTitle,
          isActive: hbIsActive === 'true',
        });
        addToast('success', 'Home base updated');
      } else {
        await apiPost('/api/admin/home-bases', { title: hbTitle, isActive: true });
        addToast('success', 'Home base created');
      }
      setHbDialogOpen(false);
      setHbTitle('');
      setHbIsActive('true');
      setEditingHomeBaseId(null);
      loadData();
    } catch {
      addToast(
        'error',
        editingHomeBaseId ? 'Failed to update home base' : 'Failed to create home base',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditHomeBase(hb: HomeBaseResponse) {
    setEditingHomeBaseId(hb.id);
    setHbTitle(hb.title);
    setHbIsActive(String(hb.isActive));
    setHbDialogOpen(true);
  }

  async function handleDeleteHomeBase(id: string) {
    try {
      await apiDelete(`/api/admin/home-bases/${id}`);
      addToast('success', 'Home base deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete home base');
    }
  }

  async function handleCreatePayClassification() {
    const resolvedHomeBaseId = pcHomeBaseId || pcForm.homeBaseId;
    if (!pcForm.title.trim() || !resolvedHomeBaseId || !pcForm.hourlyRate) return;
    setSubmitting(true);
    try {
      if (editingPayClassificationId) {
        await apiPut(`/api/admin/pay-classifications/${editingPayClassificationId}`, {
          title: pcForm.title,
          homeBaseId: resolvedHomeBaseId,
          isSalary: pcForm.isSalary === 'true',
          hourlyRate: parseFloat(pcForm.hourlyRate),
        });
        addToast('success', 'Pay classification updated');
      } else {
        await apiPost('/api/admin/pay-classifications', {
          title: pcForm.title,
          homeBaseId: resolvedHomeBaseId,
          isSalary: pcForm.isSalary === 'true',
          hourlyRate: parseFloat(pcForm.hourlyRate),
          isActive: true,
        });
        addToast('success', 'Pay classification created');
      }
      setPcDialogOpen(false);
      setPcHomeBaseId('');
      setEditingPayClassificationId(null);
      setPcForm({ title: '', homeBaseId: '', isSalary: 'false', hourlyRate: '' });
      loadData();
    } catch {
      addToast(
        'error',
        editingPayClassificationId
          ? 'Failed to update pay classification'
          : 'Failed to create pay classification',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditPayClassification(classification: PayClassificationResponse) {
    setEditingPayClassificationId(classification.id);
    setPcHomeBaseId(classification.homeBaseId);
    setPcForm({
      title: classification.title,
      homeBaseId: classification.homeBaseId,
      isSalary: classification.isSalary ? 'true' : 'false',
      hourlyRate: classification.hourlyRate.toString(),
    });
    setPcDialogOpen(true);
  }

  function handleRequestDeletePayClassification(classification: PayClassificationResponse) {
    setPayClassificationToDelete(classification);
  }

  async function handleDeletePayClassification() {
    if (!payClassificationToDelete) return;
    setDeletingPayClassification(true);
    try {
      await apiDelete(`/api/admin/pay-classifications/${payClassificationToDelete.id}`);
      addToast('success', 'Pay classification deleted');
      setPayClassificationToDelete(null);
      loadData();
    } catch {
      addToast('error', 'Failed to delete pay classification');
    } finally {
      setDeletingPayClassification(false);
    }
  }

  async function handleSaveDepartment() {
    if (!deptName.trim()) return;
    setSubmitting(true);
    try {
      if (editingDepartmentId) {
        await apiPut(`/api/admin/departments/${editingDepartmentId}`, {
          name: deptName.trim(),
          isActive: deptIsActive === 'true',
        });
        addToast('success', 'Department updated');
      } else {
        await apiPost('/api/admin/departments', { name: deptName.trim() });
        addToast('success', 'Department created');
      }
      setDeptDialogOpen(false);
      setDeptName('');
      setDeptIsActive('true');
      setEditingDepartmentId(null);
      loadData();
    } catch {
      addToast(
        'error',
        editingDepartmentId ? 'Failed to update department' : 'Failed to create department',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditDepartment(dept: DepartmentResponse) {
    setEditingDepartmentId(dept.id);
    setDeptName(dept.name);
    setDeptIsActive(String(dept.isActive));
    setDeptDialogOpen(true);
  }

  async function handleDeleteDepartment(id: string) {
    try {
      await apiDelete(`/api/admin/departments/${id}`);
      addToast('success', 'Department deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete department');
    }
  }

  async function handleSaveEquipment() {
    if (!eqForm.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingEquipmentId) {
        await apiPut(`/api/equipment/${editingEquipmentId}`, {
          name: eqForm.name.trim(),
          type: eqForm.type.trim() || null,
          description: eqForm.description.trim() || null,
        });
        addToast('success', 'Equipment updated');
      } else {
        await apiPost('/api/equipment', {
          name: eqForm.name.trim(),
          type: eqForm.type.trim() || null,
          description: eqForm.description.trim() || null,
        });
        addToast('success', 'Equipment created');
      }
      setEqDialogOpen(false);
      setEditingEquipmentId(null);
      setEqForm({ name: '', type: '', description: '' });
      loadData();
    } catch {
      addToast(
        'error',
        editingEquipmentId ? 'Failed to update equipment' : 'Failed to create equipment',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditEquipment(eq: EquipmentResponse) {
    setEditingEquipmentId(eq.id);
    setEqForm({
      name: eq.name,
      type: eq.type ?? '',
      description: eq.description ?? '',
    });
    setEqDialogOpen(true);
  }

  async function handleDeleteEquipment(id: string) {
    try {
      await apiDelete(`/api/equipment/${id}`);
      addToast('success', 'Equipment deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete equipment');
    }
  }

  async function handleSaveExpenseCategory() {
    if (!ecName.trim()) return;
    setSubmitting(true);
    try {
      if (editingExpenseCategoryId) {
        await apiPut(`/api/expense-categories/${editingExpenseCategoryId}`, {
          name: ecName.trim(),
        });
        addToast('success', 'Expense category updated');
      } else {
        await apiPost('/api/expense-categories', { name: ecName.trim() });
        addToast('success', 'Expense category created');
      }
      setEcDialogOpen(false);
      setEditingExpenseCategoryId(null);
      setEcName('');
      loadData();
    } catch {
      addToast(
        'error',
        editingExpenseCategoryId
          ? 'Failed to update expense category'
          : 'Failed to create expense category',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditExpenseCategory(cat: ExpenseCategoryResponse) {
    setEditingExpenseCategoryId(cat.id);
    setEcName(cat.name);
    setEcDialogOpen(true);
  }

  async function handleDeleteExpenseCategory(id: string) {
    try {
      await apiDelete(`/api/expense-categories/${id}`);
      addToast('success', 'Expense category deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete expense category');
    }
  }

  async function handleSaveBenefits() {
    if (!benTitle.trim()) return;
    setSubmitting(true);
    try {
      if (editingBenefitsId) {
        await apiPut(`/api/admin/benefits/${editingBenefitsId}`, {
          title: benTitle,
          isActive: benIsActive === 'true',
        });
        addToast('success', 'Benefits package updated');
      } else {
        await apiPost('/api/admin/benefits', { title: benTitle, isActive: true });
        addToast('success', 'Benefits package created');
      }
      setBenDialogOpen(false);
      setBenTitle('');
      setBenIsActive('true');
      setEditingBenefitsId(null);
      loadData();
    } catch {
      addToast(
        'error',
        editingBenefitsId
          ? 'Failed to update benefits package'
          : 'Failed to create benefits package',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditBenefits(ben: BenefitsResponse) {
    setEditingBenefitsId(ben.id);
    setBenTitle(ben.title);
    setBenIsActive(String(ben.isActive));
    setBenDialogOpen(true);
  }

  async function handleDeleteBenefits(id: string) {
    try {
      await apiDelete(`/api/admin/benefits/${id}`);
      addToast('success', 'Benefits package deleted');
      if (expandedBenefitId === id) setExpandedBenefitId(null);
      loadData();
    } catch {
      addToast('error', 'Failed to delete benefits package');
    }
  }

  async function handleSaveBenefitLineItem() {
    if (!benLineItemForm.title.trim() || !benLineItemBenefitId) return;
    const isHourly = benLineItemForm.isHourly === 'true';
    if (isHourly && !benLineItemForm.hourlyRate) return;
    if (!isHourly && !benLineItemForm.percentage) return;
    setSubmitting(true);
    try {
      const body = {
        title: benLineItemForm.title,
        isDeduction: benLineItemForm.isDeduction === 'true',
        isHourly,
        hourlyRate: isHourly ? parseFloat(benLineItemForm.hourlyRate) : null,
        percentage: !isHourly ? parseFloat(benLineItemForm.percentage) : null,
      };
      if (editingBenLineItemId) {
        await apiPut<ApiSuccessResponse<BenefitLineItemResponse>>(
          `/api/admin/benefits/${benLineItemBenefitId}/line-items/${editingBenLineItemId}`,
          body,
        );
        addToast('success', 'Line item updated');
      } else {
        await apiPost<ApiSuccessResponse<BenefitLineItemResponse>>(
          `/api/admin/benefits/${benLineItemBenefitId}/line-items`,
          body,
        );
        addToast('success', 'Line item created');
      }
      setBenLineItemDialogOpen(false);
      setBenLineItemBenefitId('');
      setEditingBenLineItemId(null);
      setBenLineItemForm({
        title: '',
        isDeduction: 'false',
        isHourly: 'true',
        hourlyRate: '',
        percentage: '',
      });
      loadData();
    } catch {
      addToast(
        'error',
        editingBenLineItemId ? 'Failed to update line item' : 'Failed to create line item',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteBenefitLineItem(benefitId: string, lineItemId: string) {
    try {
      await apiDelete(`/api/admin/benefits/${benefitId}/line-items/${lineItemId}`);
      addToast('success', 'Line item deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete line item');
    }
  }

  async function handleSaveQbMapping() {
    if (!qbForm.departmentId || !qbForm.accountType || !qbForm.accountNumber.trim()) return;
    setSubmitting(true);
    try {
      await apiPost('/api/admin/qb-account-mappings', {
        departmentId: qbForm.departmentId,
        accountType: qbForm.accountType,
        accountNumber: qbForm.accountNumber,
      });
      addToast('success', 'QB account mapping saved');
      setQbDialogOpen(false);
      setEditingQbMappingId(null);
      setQbForm({ departmentId: '', accountType: '', accountNumber: '' });
      loadData();
    } catch {
      addToast('error', 'Failed to save QB account mapping');
    } finally {
      setSubmitting(false);
    }
  }

  function handleEditQbMapping(mapping: QbAccountMappingResponse) {
    setEditingQbMappingId(mapping.id);
    setQbForm({
      departmentId: mapping.departmentId,
      accountType: mapping.accountType,
      accountNumber: mapping.accountNumber,
    });
    setQbDialogOpen(true);
  }

  async function handleDeleteQbMapping(id: string) {
    try {
      await apiDelete(`/api/admin/qb-account-mappings/${id}`);
      addToast('success', 'QB account mapping deleted');
      loadData();
    } catch {
      addToast('error', 'Failed to delete QB account mapping');
    }
  }

  async function handleSaveCompanyInfo() {
    setSubmitting(true);
    try {
      const res = await apiPut<ApiSuccessResponse<CompanyInfoResponse>>(
        '/api/admin/company-info',
        companyInfoForm,
      );
      setCompanyInfo(res.data);
      setCompanyInfoEditing(false);
      addToast('success', 'Company info updated');
    } catch {
      addToast('error', 'Failed to save company info');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoading />;

  const tabs = [
    {
      id: 'company-info',
      label: 'Company Info',
      content: (
        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Company Information</CardTitle>
            {!companyInfoEditing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCompanyInfoForm({ ...companyInfo });
                  setCompanyInfoEditing(true);
                }}
              >
                Edit
              </Button>
            )}
          </div>
          {companyInfoEditing ? (
            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-text-secondary">Name</label>
                <Input
                  value={companyInfoForm.name}
                  onChange={(e) => setCompanyInfoForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-text-secondary">
                  Address
                </label>
                <Textarea
                  value={companyInfoForm.address}
                  onChange={(e) => setCompanyInfoForm((f) => ({ ...f, address: e.target.value }))}
                  rows={3}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-text-secondary">Phone</label>
                <Input
                  value={companyInfoForm.phone}
                  onChange={(e) => setCompanyInfoForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-text-secondary">
                  Website
                </label>
                <Input
                  value={companyInfoForm.website}
                  onChange={(e) => setCompanyInfoForm((f) => ({ ...f, website: e.target.value }))}
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleSaveCompanyInfo} disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save'}
                </Button>
                <Button variant="outline" onClick={() => setCompanyInfoEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <dl className="mt-4 space-y-3">
              <div>
                <dt className="text-sm font-medium text-text-secondary">Name</dt>
                <dd className="text-sm text-text-primary">{companyInfo.name || '—'}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-text-secondary">Address</dt>
                <dd className="whitespace-pre-line text-sm text-text-primary">
                  {companyInfo.address || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-text-secondary">Phone</dt>
                <dd className="text-sm text-text-primary">{companyInfo.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-text-secondary">Website</dt>
                <dd className="text-sm text-text-primary">{companyInfo.website || '—'}</dd>
              </div>
            </dl>
          )}
        </Card>
      ),
    },
    {
      id: 'users',
      label: 'Users & Permissions',
      content: (() => {
        const linkedUsers = users.filter((u) => u.userId);
        const activeUsers = linkedUsers.filter((u) => u.isActive);
        const inactiveUsers = linkedUsers.filter((u) => !u.isActive);
        const displayedUsers = usersActiveTab === 'active' ? activeUsers : inactiveUsers;
        return (
          <div>
            <TabBar
              tabs={[
                { id: 'active', label: `Active (${activeUsers.length})` },
                { id: 'inactive', label: `Inactive (${inactiveUsers.length})` },
              ]}
              activeTab={usersActiveTab}
              onTabChange={setUsersActiveTab}
              className="mb-4"
            />
            <Table
              columns={[
                { key: 'employeeNumber', header: 'Employee #', sortable: true },
                { key: 'employeeFirstName', header: 'First Name', sortable: true },
                { key: 'employeeLastName', header: 'Last Name', sortable: true },
                { key: 'email', header: 'Email', sortable: true },
                {
                  key: 'status',
                  header: 'Status',
                  render: (item: Record<string, unknown>) => {
                    const u = item as unknown as AdminUserInfo;
                    if (u.isWorkspaceOwner) {
                      return <Badge variant="primary">Owner</Badge>;
                    }
                    return u.isActive ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <Badge variant="default">Inactive</Badge>
                    );
                  },
                },
                {
                  key: 'permissions',
                  header: 'Permissions',
                  sortable: false,
                  render: (item: Record<string, unknown>) => {
                    const perms = (item.permissions as string[]) || [];
                    return perms.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {perms.slice(0, 3).map((p) => (
                          <Badge key={p} variant="primary">
                            {PERMISSION_LABELS[p as Permission] || p}
                          </Badge>
                        ))}
                        {perms.length > 3 && <Badge variant="secondary">+{perms.length - 3}</Badge>}
                      </div>
                    ) : (
                      <span className="text-text-secondary">None</span>
                    );
                  },
                },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (item: Record<string, unknown>) => {
                    const u = item as unknown as AdminUserInfo;
                    const menuItems = [
                      {
                        label: 'Edit Permissions',
                        onClick: () => router.push(`/admin/users/${u.employeeId}/permissions`),
                      },
                    ];
                    if (!u.isWorkspaceOwner) {
                      menuItems.push({
                        label: u.isActive ? 'Deactivate User' : 'Reactivate User',
                        onClick: () => {
                          setDeactivateTarget(u);
                        },
                        ...(u.isActive ? { variant: 'danger' as const } : {}),
                      });
                    }
                    return <ActionMenu items={menuItems} />;
                  },
                },
              ]}
              data={displayedUsers as unknown as Record<string, unknown>[]}
              emptyMessage={
                usersActiveTab === 'active' ? 'No active users found' : 'No inactive users found'
              }
              persistSortKey="admin:users"
            />
          </div>
        );
      })(),
    },
    {
      id: 'home-bases',
      label: 'Home Bases',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingHomeBaseId(null);
                setHbTitle('');
                setHbIsActive('true');
                setHbDialogOpen(true);
              }}
            >
              Create New Home Base
            </Button>
          </div>
          {homeBases.length === 0 ? (
            <Card>
              <p className="text-text-secondary">No home bases configured.</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              {homeBases.map((hb) => {
                const isExpanded = expandedHomeBaseId === hb.id;
                const hbPayClassifications = payClassifications.filter(
                  (pc) => pc.homeBaseId === hb.id,
                );
                return (
                  <Card key={hb.id} padding="none">
                    <div
                      className="flex cursor-pointer items-center justify-between p-6"
                      onClick={() => setExpandedHomeBaseId(isExpanded ? null : hb.id)}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-text-secondary">
                          {isExpanded ? '\u25BC' : '\u25B6'}
                        </span>
                        <CardTitle>{hb.title}</CardTitle>
                        <Badge variant={hb.isActive ? 'success' : 'default'}>
                          {hb.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        <span className="text-sm text-text-secondary">
                          {hbPayClassifications.length} pay classification
                          {hbPayClassifications.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <ActionMenu
                        items={[
                          {
                            label: 'Edit',
                            onClick: () => handleEditHomeBase(hb),
                          },
                          {
                            label: 'Delete',
                            onClick: () => setDeleteHomeBaseId(hb.id),
                            variant: 'danger',
                          },
                        ]}
                      />
                    </div>
                    {isExpanded && (
                      <div className="border-t border-border px-6 pb-6 pt-4">
                        <div className="mb-3 flex items-center justify-between">
                          <h4 className="text-sm font-medium text-text-secondary">
                            Pay Classifications
                          </h4>
                          <Button
                            size="sm"
                            onClick={() => {
                              setPcHomeBaseId(hb.id);
                              setPcForm({
                                title: '',
                                homeBaseId: hb.id,
                                isSalary: 'false',
                                hourlyRate: '',
                              });
                              setPcDialogOpen(true);
                            }}
                          >
                            Create New Pay Classification
                          </Button>
                        </div>
                        <Table
                          columns={[
                            { key: 'title', header: 'Title', sortable: true },
                            {
                              key: 'hourlyRate',
                              header: 'Hourly Rate',
                              render: (item: Record<string, unknown>) =>
                                `$${Number(item.hourlyRate).toFixed(3)}`,
                            },
                            {
                              key: 'isSalary',
                              header: 'Type',
                              render: (item: Record<string, unknown>) => (
                                <Badge variant={item.isSalary ? 'primary' : 'secondary'}>
                                  {item.isSalary ? 'Salary' : 'Hourly'}
                                </Badge>
                              ),
                            },
                            {
                              key: 'isActive',
                              header: 'Status',
                              render: (item: Record<string, unknown>) => (
                                <Badge variant={item.isActive ? 'success' : 'default'}>
                                  {item.isActive ? 'Active' : 'Inactive'}
                                </Badge>
                              ),
                            },
                            {
                              key: 'actions',
                              header: '',
                              sortable: false,
                              render: (item: Record<string, unknown>) => {
                                const classification = item as unknown as PayClassificationResponse;

                                return (
                                  <ActionMenu
                                    items={[
                                      {
                                        label: 'Edit',
                                        onClick: () => handleEditPayClassification(classification),
                                      },
                                      {
                                        label: 'Delete',
                                        onClick: () =>
                                          handleRequestDeletePayClassification(classification),
                                        variant: 'danger',
                                      },
                                    ]}
                                  />
                                );
                              },
                            },
                          ]}
                          data={hbPayClassifications as unknown as Record<string, unknown>[]}
                          emptyMessage="No pay classifications for this home base"
                          persistSortKey="admin:pay-classifications"
                        />
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'departments',
      label: 'Departments',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingDepartmentId(null);
                setDeptName('');
                setDeptIsActive('true');
                setDeptDialogOpen(true);
              }}
            >
              Create New Department
            </Button>
          </div>
          <Table
            columns={[
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'isActive',
                header: 'Status',
                render: (item: Record<string, unknown>) => (
                  <Badge variant={item.isActive ? 'success' : 'default'}>
                    {item.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => {
                  const dept = item as unknown as DepartmentResponse;
                  return (
                    <ActionMenu
                      items={[
                        {
                          label: 'Edit',
                          onClick: () => handleEditDepartment(dept),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteDepartmentId(dept.id),
                          variant: 'danger',
                        },
                      ]}
                    />
                  );
                },
              },
            ]}
            data={departments as unknown as Record<string, unknown>[]}
            emptyMessage="No departments configured"
            persistSortKey="admin:departments"
          />
        </div>
      ),
    },
    {
      id: 'benefits',
      label: 'Benefits Packages',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingBenefitsId(null);
                setBenTitle('');
                setBenIsActive('true');
                setBenDialogOpen(true);
              }}
            >
              Create New Benefits Package
            </Button>
          </div>
          {benefits.length === 0 ? (
            <Card>
              <p className="text-text-secondary">No benefits packages configured.</p>
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              {benefits.map((ben) => {
                const isBenExpanded = expandedBenefitId === ben.id;
                return (
                  <Card key={ben.id} padding="none">
                    <div
                      className="flex cursor-pointer items-center justify-between p-6"
                      onClick={() => setExpandedBenefitId(isBenExpanded ? null : ben.id)}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-text-secondary">
                          {isBenExpanded ? '\u25BC' : '\u25B6'}
                        </span>
                        <CardTitle>{ben.title}</CardTitle>
                        <Badge variant={ben.isActive ? 'success' : 'default'}>
                          {ben.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        <span className="text-sm text-text-secondary">
                          {ben.lineItems.length} line item{ben.lineItems.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <ActionMenu
                        items={[
                          {
                            label: 'Edit',
                            onClick: () => handleEditBenefits(ben),
                          },
                          {
                            label: 'Delete',
                            onClick: () => setDeleteBenefitsId(ben.id),
                            variant: 'danger',
                          },
                        ]}
                      />
                    </div>
                    {isBenExpanded && (
                      <div className="border-t border-border px-6 pb-6 pt-4">
                        <div className="mb-3 flex items-center justify-between">
                          <h4 className="text-sm font-medium text-text-secondary">Line Items</h4>
                          <Button
                            size="sm"
                            onClick={() => {
                              setBenLineItemBenefitId(ben.id);
                              setEditingBenLineItemId(null);
                              setBenLineItemForm({
                                title: '',
                                isDeduction: 'false',
                                isHourly: 'true',
                                hourlyRate: '',
                                percentage: '',
                              });
                              setBenLineItemDialogOpen(true);
                            }}
                          >
                            Add Line Item
                          </Button>
                        </div>
                        <Table
                          columns={[
                            { key: 'title', header: 'Item', sortable: true },
                            {
                              key: 'isDeduction',
                              header: 'Type',
                              render: (item: Record<string, unknown>) => (
                                <Badge variant={item.isDeduction ? 'warning' : 'primary'}>
                                  {item.isDeduction ? 'Deduction' : 'Benefit'}
                                </Badge>
                              ),
                            },
                            {
                              key: 'isHourly',
                              header: 'Calc',
                              render: (item: Record<string, unknown>) =>
                                item.isHourly ? 'Per Hour' : 'Percentage',
                            },
                            {
                              key: 'hourlyRate',
                              header: 'Rate',
                              render: (item: Record<string, unknown>) =>
                                item.hourlyRate != null
                                  ? `$${Number(item.hourlyRate).toFixed(3)}`
                                  : '-',
                            },
                            {
                              key: 'percentage',
                              header: '%',
                              render: (item: Record<string, unknown>) =>
                                item.percentage != null ? `${item.percentage}%` : '-',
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
                                      onClick: () => {
                                        setBenLineItemBenefitId(ben.id);
                                        setEditingBenLineItemId(item.id as string);
                                        setBenLineItemForm({
                                          title: item.title as string,
                                          isDeduction: String(item.isDeduction),
                                          isHourly: String(item.isHourly),
                                          hourlyRate:
                                            item.hourlyRate != null ? String(item.hourlyRate) : '',
                                          percentage:
                                            item.percentage != null ? String(item.percentage) : '',
                                        });
                                        setBenLineItemDialogOpen(true);
                                      },
                                    },
                                    {
                                      label: 'Delete',
                                      onClick: () =>
                                        setDeleteBenLineItem({
                                          benefitId: ben.id,
                                          lineItemId: item.id as string,
                                        }),
                                      variant: 'danger',
                                    },
                                  ]}
                                />
                              ),
                            },
                          ]}
                          data={ben.lineItems as unknown as Record<string, unknown>[]}
                          emptyMessage="No line items for this benefits package"
                          persistSortKey="admin:benefits-line-items"
                        />
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'qb-mappings',
      label: 'QB Account Mappings',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingQbMappingId(null);
                setQbForm({ departmentId: '', accountType: '', accountNumber: '' });
                setQbDialogOpen(true);
              }}
            >
              Add Mapping
            </Button>
          </div>
          <Table
            columns={[
              {
                key: 'department',
                header: 'Department',
                sortable: true,
                sortValue: (item: Record<string, unknown>) => (item.departmentName as string) || '',
                render: (item: Record<string, unknown>) =>
                  (item.departmentName as string) || (item.department as string),
              },
              {
                key: 'accountType',
                header: 'Account Type',
                sortable: true,
                render: (item: Record<string, unknown>) =>
                  QB_ACCOUNT_TYPE_LABELS[item.accountType as QbAccountType] ||
                  (item.accountType as string),
              },
              { key: 'accountNumber', header: 'Account Number', sortable: true },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => {
                  const mapping = item as unknown as QbAccountMappingResponse;
                  return (
                    <ActionMenu
                      items={[
                        {
                          label: 'Edit',
                          onClick: () => handleEditQbMapping(mapping),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteQbMappingId(mapping.id),
                          variant: 'danger',
                        },
                      ]}
                    />
                  );
                },
              },
            ]}
            data={qbMappings as unknown as Record<string, unknown>[]}
            emptyMessage="No QB account mappings configured"
            persistSortKey="admin:qb-mappings"
          />
        </div>
      ),
    },
    {
      id: 'equipment',
      label: 'Equipment',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingEquipmentId(null);
                setEqForm({ name: '', type: '', description: '' });
                setEqDialogOpen(true);
              }}
            >
              Add Equipment
            </Button>
          </div>
          <Table
            columns={[
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'type',
                header: 'Type',
                sortable: true,
                render: (item: Record<string, unknown>) => (item.type as string) || '—',
              },
              {
                key: 'description',
                header: 'Description',
                sortable: false,
                render: (item: Record<string, unknown>) => (item.description as string) || '—',
              },
              {
                key: 'isActive',
                header: 'Status',
                render: (item: Record<string, unknown>) => (
                  <Badge variant={item.isActive ? 'success' : 'default'}>
                    {item.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => {
                  const eq = item as unknown as EquipmentResponse;
                  return (
                    <ActionMenu
                      items={[
                        {
                          label: 'Edit',
                          onClick: () => handleEditEquipment(eq),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteEquipmentId(eq.id),
                          variant: 'danger',
                        },
                      ]}
                    />
                  );
                },
              },
            ]}
            data={equipmentList as unknown as Record<string, unknown>[]}
            emptyMessage="No equipment configured"
            persistSortKey="admin:equipment"
          />
        </div>
      ),
    },
    {
      id: 'expense-categories',
      label: 'Expense Categories',
      content: (
        <div>
          <div className="mb-4 flex justify-end">
            <Button
              onClick={() => {
                setEditingExpenseCategoryId(null);
                setEcName('');
                setEcDialogOpen(true);
              }}
            >
              Add Category
            </Button>
          </div>
          <Table
            columns={[
              { key: 'name', header: 'Name', sortable: true },
              {
                key: 'isSystem',
                header: 'Type',
                sortable: true,
                render: (item: Record<string, unknown>) => (
                  <Badge variant={item.isSystem ? 'default' : 'primary'}>
                    {item.isSystem ? 'System' : 'Custom'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: '',
                sortable: false,
                render: (item: Record<string, unknown>) => {
                  const cat = item as unknown as ExpenseCategoryResponse;
                  if (cat.isSystem) return null;
                  return (
                    <ActionMenu
                      items={[
                        {
                          label: 'Edit',
                          onClick: () => handleEditExpenseCategory(cat),
                        },
                        {
                          label: 'Delete',
                          onClick: () => setDeleteExpenseCategoryId(cat.id),
                          variant: 'danger',
                        },
                      ]}
                    />
                  );
                },
              },
            ]}
            data={expenseCategoryList as unknown as Record<string, unknown>[]}
            emptyMessage="No expense categories configured"
            persistSortKey="admin:expense-categories"
          />
        </div>
      ),
    },
    {
      id: 'tm-settings',
      label: 'T&M Settings',
      content: (
        <div>
          <Card>
            <CardTitle>T&M Email Recipients</CardTitle>
            <p className="text-sm text-text-secondary mt-2">
              T&M email recipients are now configured per-project. Go to a project&apos;s T&M tab to
              manage recipients.
            </p>
          </Card>
        </div>
      ),
    },
  ];

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-text-primary">Admin</h1>
      <Tabs tabs={tabs} urlParam="tab" />

      {/* Deactivate/Reactivate user confirmation */}
      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleToggleUserActive}
        title={deactivateTarget?.isActive ? 'Deactivate User' : 'Reactivate User'}
        message={
          deactivateTarget?.isActive
            ? `Deactivate ${deactivateTarget.employeeName}? They will be logged out and unable to sign in until reactivated.`
            : `Reactivate ${deactivateTarget?.employeeName}? They will be able to sign in again.`
        }
        confirmLabel={deactivateTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        variant={deactivateTarget?.isActive ? 'danger' : 'primary'}
        loading={submitting}
      />

      {/* Home base dialog */}
      <Dialog
        open={hbDialogOpen}
        onClose={() => {
          setHbDialogOpen(false);
          setEditingHomeBaseId(null);
          setHbTitle('');
          setHbIsActive('true');
        }}
        title={editingHomeBaseId ? 'Edit Home Base' : 'Create New Home Base'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Title"
            value={hbTitle}
            onChange={(e) => setHbTitle(e.target.value)}
            required
          />
          {editingHomeBaseId && (
            <Select
              label="Status"
              value={hbIsActive}
              onChange={(e) => setHbIsActive(e.target.value)}
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setHbDialogOpen(false);
                setEditingHomeBaseId(null);
                setHbTitle('');
                setHbIsActive('true');
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveHomeBase}>
              {editingHomeBaseId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Pay classification dialog */}
      <Dialog
        open={pcDialogOpen}
        onClose={() => {
          setPcDialogOpen(false);
          setPcHomeBaseId('');
          setEditingPayClassificationId(null);
        }}
        title={`${editingPayClassificationId ? 'Edit Pay Classification' : 'Create New Pay Classification'}${pcHomeBaseId ? ` - ${homeBases.find((hb) => hb.id === pcHomeBaseId)?.title ?? ''}` : ''}`}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Title"
            value={pcForm.title}
            onChange={(e) => setPcForm({ ...pcForm, title: e.target.value })}
            required
          />
          <Input
            label="Hourly Rate"
            type="currency"
            decimalPlaces={3}
            step="0.001"
            value={pcForm.hourlyRate}
            onChange={(e) => setPcForm({ ...pcForm, hourlyRate: e.target.value })}
            required
          />
          <Select
            label="Type"
            value={pcForm.isSalary}
            onChange={(e) => setPcForm({ ...pcForm, isSalary: e.target.value })}
            options={[
              { value: 'false', label: 'Hourly' },
              { value: 'true', label: 'Salary' },
            ]}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setPcDialogOpen(false);
                setPcHomeBaseId('');
                setEditingPayClassificationId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleCreatePayClassification}>
              {editingPayClassificationId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Pay classification delete confirmation */}
      <ConfirmDialog
        open={!!payClassificationToDelete}
        onClose={() => setPayClassificationToDelete(null)}
        onConfirm={handleDeletePayClassification}
        title="Delete Pay Classification"
        message={`Are you sure you want to delete${payClassificationToDelete ? ` "${payClassificationToDelete.title}"` : ' this classification'}? This action cannot be undone.`}
        loading={deletingPayClassification}
      />

      {/* Department dialog */}
      <Dialog
        open={deptDialogOpen}
        onClose={() => {
          setDeptDialogOpen(false);
          setEditingDepartmentId(null);
          setDeptName('');
          setDeptIsActive('true');
        }}
        title={editingDepartmentId ? 'Edit Department' : 'Create New Department'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Name"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            required
          />
          {editingDepartmentId && (
            <Select
              label="Status"
              value={deptIsActive}
              onChange={(e) => setDeptIsActive(e.target.value)}
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDeptDialogOpen(false);
                setEditingDepartmentId(null);
                setDeptName('');
                setDeptIsActive('true');
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveDepartment}>
              {editingDepartmentId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Benefits dialog */}
      <Dialog
        open={benDialogOpen}
        onClose={() => {
          setBenDialogOpen(false);
          setEditingBenefitsId(null);
          setBenTitle('');
          setBenIsActive('true');
        }}
        title={editingBenefitsId ? 'Edit Benefits Package' : 'Create New Benefits Package'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Title"
            value={benTitle}
            onChange={(e) => setBenTitle(e.target.value)}
            required
          />
          {editingBenefitsId && (
            <Select
              label="Status"
              value={benIsActive}
              onChange={(e) => setBenIsActive(e.target.value)}
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setBenDialogOpen(false);
                setEditingBenefitsId(null);
                setBenTitle('');
                setBenIsActive('true');
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveBenefits}>
              {editingBenefitsId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Benefit line item dialog */}
      <Dialog
        open={benLineItemDialogOpen}
        onClose={() => {
          setBenLineItemDialogOpen(false);
          setBenLineItemBenefitId('');
          setEditingBenLineItemId(null);
        }}
        title={`${editingBenLineItemId ? 'Edit' : 'Add'} Line Item${benLineItemBenefitId ? ` - ${benefits.find((b) => b.id === benLineItemBenefitId)?.title ?? ''}` : ''}`}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Title"
            value={benLineItemForm.title}
            onChange={(e) => setBenLineItemForm({ ...benLineItemForm, title: e.target.value })}
            placeholder="e.g. Health Insurance"
            required
          />
          <Select
            label="Deduction?"
            value={benLineItemForm.isDeduction}
            onChange={(e) =>
              setBenLineItemForm({ ...benLineItemForm, isDeduction: e.target.value })
            }
            options={[
              { value: 'false', label: 'Benefit (employer cost)' },
              { value: 'true', label: 'Deduction (from employee pay)' },
            ]}
          />
          <Select
            label="Calculation Type"
            value={benLineItemForm.isHourly}
            onChange={(e) => setBenLineItemForm({ ...benLineItemForm, isHourly: e.target.value })}
            options={[
              { value: 'true', label: 'Per Hour (flat rate)' },
              { value: 'false', label: 'Percentage' },
            ]}
          />
          {benLineItemForm.isHourly === 'true' ? (
            <Input
              label="Hourly Rate ($)"
              type="currency"
              decimalPlaces={3}
              step="0.001"
              value={benLineItemForm.hourlyRate}
              onChange={(e) =>
                setBenLineItemForm({ ...benLineItemForm, hourlyRate: e.target.value })
              }
              placeholder="e.g. 2.500"
              required
            />
          ) : (
            <Input
              label="Percentage (%)"
              type="number"
              step="0.01"
              value={benLineItemForm.percentage}
              onChange={(e) =>
                setBenLineItemForm({ ...benLineItemForm, percentage: e.target.value })
              }
              placeholder="e.g. 3"
              required
            />
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setBenLineItemDialogOpen(false);
                setBenLineItemBenefitId('');
                setEditingBenLineItemId(null);
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveBenefitLineItem}>
              {editingBenLineItemId ? 'Save' : 'Create'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* QB account mapping dialog */}
      <Dialog
        open={qbDialogOpen}
        onClose={() => {
          setQbDialogOpen(false);
          setEditingQbMappingId(null);
          setQbForm({ departmentId: '', accountType: '', accountNumber: '' });
        }}
        title={editingQbMappingId ? 'Edit QB Account Mapping' : 'Add QB Account Mapping'}
      >
        <div className="flex flex-col gap-4">
          <Select
            label="Department"
            value={qbForm.departmentId}
            onChange={(e) => setQbForm({ ...qbForm, departmentId: e.target.value })}
            options={departments
              .filter((d) => d.isActive || d.id === qbForm.departmentId)
              .map((d) => ({ value: d.id, label: d.name }))}
            placeholder="Select department"
            disabled={!!editingQbMappingId}
          />
          <Select
            label="Account Type"
            value={qbForm.accountType}
            onChange={(e) => setQbForm({ ...qbForm, accountType: e.target.value })}
            options={QB_ACCOUNT_TYPES.map((t) => ({
              value: t,
              label: QB_ACCOUNT_TYPE_LABELS[t],
            }))}
            placeholder="Select account type"
            disabled={!!editingQbMappingId}
          />
          <Input
            label="Account Number"
            value={qbForm.accountNumber}
            onChange={(e) => setQbForm({ ...qbForm, accountNumber: e.target.value })}
            placeholder="e.g. 56100"
            required
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setQbDialogOpen(false);
                setEditingQbMappingId(null);
                setQbForm({ departmentId: '', accountType: '', accountNumber: '' });
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveQbMapping}>
              {editingQbMappingId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteHomeBaseId}
        onClose={() => setDeleteHomeBaseId(null)}
        onConfirm={async () => {
          if (deleteHomeBaseId) {
            await handleDeleteHomeBase(deleteHomeBaseId);
            setDeleteHomeBaseId(null);
          }
        }}
        title="Delete Home Base"
        message="Are you sure you want to delete this home base? This action cannot be undone."
      />

      <ConfirmDialog
        open={!!deleteDepartmentId}
        onClose={() => setDeleteDepartmentId(null)}
        onConfirm={async () => {
          if (deleteDepartmentId) {
            await handleDeleteDepartment(deleteDepartmentId);
            setDeleteDepartmentId(null);
          }
        }}
        title="Delete Department"
        message="Are you sure you want to delete this department? This action cannot be undone."
      />

      <ConfirmDialog
        open={!!deleteBenefitsId}
        onClose={() => setDeleteBenefitsId(null)}
        onConfirm={async () => {
          if (deleteBenefitsId) {
            await handleDeleteBenefits(deleteBenefitsId);
            setDeleteBenefitsId(null);
          }
        }}
        title="Delete Benefits Package"
        message="Are you sure you want to delete this benefits package? This action cannot be undone."
      />

      <ConfirmDialog
        open={!!deleteBenLineItem}
        onClose={() => setDeleteBenLineItem(null)}
        onConfirm={async () => {
          if (deleteBenLineItem) {
            await handleDeleteBenefitLineItem(
              deleteBenLineItem.benefitId,
              deleteBenLineItem.lineItemId,
            );
            setDeleteBenLineItem(null);
          }
        }}
        title="Delete Line Item"
        message="Are you sure you want to delete this benefit line item? This action cannot be undone."
      />

      <ConfirmDialog
        open={!!deleteQbMappingId}
        onClose={() => setDeleteQbMappingId(null)}
        onConfirm={async () => {
          if (deleteQbMappingId) {
            await handleDeleteQbMapping(deleteQbMappingId);
            setDeleteQbMappingId(null);
          }
        }}
        title="Delete QB Account Mapping"
        message="Are you sure you want to delete this QB account mapping? This action cannot be undone."
      />

      {/* Equipment dialog */}
      <Dialog
        open={eqDialogOpen}
        onClose={() => {
          setEqDialogOpen(false);
          setEditingEquipmentId(null);
          setEqForm({ name: '', type: '', description: '' });
        }}
        title={editingEquipmentId ? 'Edit Equipment' : 'Add Equipment'}
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Name"
            value={eqForm.name}
            onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
            required
          />
          <Input
            label="Type"
            value={eqForm.type}
            onChange={(e) => setEqForm({ ...eqForm, type: e.target.value })}
            placeholder="e.g. Crane, Forklift, Generator"
          />
          <Textarea
            label="Description"
            value={eqForm.description}
            onChange={(e) => setEqForm({ ...eqForm, description: e.target.value })}
            placeholder="Optional description"
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEqDialogOpen(false);
                setEditingEquipmentId(null);
                setEqForm({ name: '', type: '', description: '' });
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveEquipment}>
              {editingEquipmentId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteEquipmentId}
        onClose={() => setDeleteEquipmentId(null)}
        onConfirm={async () => {
          if (deleteEquipmentId) {
            await handleDeleteEquipment(deleteEquipmentId);
            setDeleteEquipmentId(null);
          }
        }}
        title="Delete Equipment"
        message="Are you sure you want to delete this equipment? This action cannot be undone."
      />

      {/* Expense category dialog */}
      <Dialog
        open={ecDialogOpen}
        onClose={() => {
          setEcDialogOpen(false);
          setEditingExpenseCategoryId(null);
          setEcName('');
        }}
        title={editingExpenseCategoryId ? 'Edit Expense Category' : 'Add Expense Category'}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" value={ecName} onChange={(e) => setEcName(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEcDialogOpen(false);
                setEditingExpenseCategoryId(null);
                setEcName('');
              }}
            >
              Cancel
            </Button>
            <Button loading={submitting} onClick={handleSaveExpenseCategory}>
              {editingExpenseCategoryId ? 'Save Changes' : 'Save'}
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={!!deleteExpenseCategoryId}
        onClose={() => setDeleteExpenseCategoryId(null)}
        onConfirm={async () => {
          if (deleteExpenseCategoryId) {
            await handleDeleteExpenseCategory(deleteExpenseCategoryId);
            setDeleteExpenseCategoryId(null);
          }
        }}
        title="Delete Expense Category"
        message="Are you sure you want to delete this expense category? This action cannot be undone."
      />
    </div>
  );
}
