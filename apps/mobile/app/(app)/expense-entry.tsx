import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type {
  MaterialEntryResponse,
  ProjectListItem,
  EmployeeLookupItem,
  ApiSuccessResponse,
} from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { FileUpload } from '../../components/ui/FileUpload';

const TABLET_BREAKPOINT = 768;

export default function ExpenseEntryScreen() {
  const router = useRouter();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isEditing = !!id;
  const isApprovalMode = from === 'approvals';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);

  const [customerId, setCustomerId] = useState<number | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const fetchData = useCallback(async () => {
    try {
      const [projectsRes, employeesRes] = await Promise.all([
        api.get<ApiSuccessResponse<ProjectListItem[]>>('/api/projects'),
        api.get<ApiSuccessResponse<EmployeeLookupItem[]>>('/api/employees/lookup'),
      ]);
      setAllProjects(projectsRes.data);
      setEmployees(employeesRes.data);

      if (id) {
        const entryRes = await api.get<ApiSuccessResponse<MaterialEntryResponse>>(
          `/api/material-entries/${id}`,
        );
        const entry = entryRes.data;
        const project = projectsRes.data.find((p: ProjectListItem) => p.id === entry.projectId);
        if (project) setCustomerId(project.customerId);
        setProjectId(entry.projectId);
        setEmployeeId(entry.employeeId);
        setDate(entry.date.split('T')[0]);
        setVendor(entry.vendor);
        setAmount(String(entry.amount));
        setPoNumber(entry.poNumber ?? '');
        setReceiptUrl(entry.receiptUrl);
      }
    } catch {
      Alert.alert('Error', 'Failed to load data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!projectId) newErrors.projectId = 'Project is required';
    if (!employeeId) newErrors.employeeId = 'Employee is required';
    if (!date) newErrors.date = 'Date is required';
    if (!vendor.trim()) newErrors.vendor = 'Vendor is required';
    if (!amount || parseFloat(amount) <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(isDraft = false) {
    if (!isDraft && !validate()) return;
    // For drafts, only require minimal fields
    if (isDraft && !projectId && !employeeId && !vendor.trim()) {
      Alert.alert('Error', 'Please fill in at least one field before saving a draft.');
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        date,
        vendor: vendor.trim(),
        amount: amount ? parseFloat(amount) : 0,
        poNumber: poNumber.trim() || null,
        receiptUrl: receiptUrl,
        isDraft,
      };
      if (projectId) body.projectId = projectId;
      if (employeeId) body.employeeId = employeeId;

      if (isEditing) {
        await api.put(`/api/material-entries/${id}`, body);
      } else {
        await api.post('/api/material-entries', body);
      }

      router.replace('/(app)/expenses');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save expense';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove() {
    if (!id || !validate()) return;
    setSubmitting(true);
    try {
      await api.put(`/api/material-entries/${id}`, {
        projectId: projectId!,
        employeeId: employeeId!,
        date,
        vendor: vendor.trim(),
        amount: parseFloat(amount),
        poNumber: poNumber.trim() || null,
        receiptUrl: receiptUrl,
      });
      await api.post(`/api/material-entries/${id}/approve`);
      router.navigate('/(app)/approvals' as any);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to approve expense';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingSpinner message="Loading..." />;
  }

  // Extract unique customers from active projects
  const activeProjects = allProjects.filter((p) => p.jobStatus === 'ACTIVE');
  const customerMap = new Map<number, string>();
  for (const p of activeProjects) {
    if (!customerMap.has(p.customerId)) customerMap.set(p.customerId, p.customerName);
  }
  const customerOptions = Array.from(customerMap.entries()).map(([cId, name]) => ({
    label: name,
    value: cId,
  }));

  // Filter projects by selected customer
  const filteredProjects = customerId
    ? activeProjects.filter((p) => p.customerId === customerId)
    : activeProjects;

  const projectOptions = filteredProjects.map((p) => ({
    label: `${p.jobNumber} - ${p.name}`,
    value: p.id,
  }));

  const employeeOptions = employees.map((e) => ({
    label: `${e.name} (${e.employeeNumber})`,
    value: e.id,
  }));

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: isApprovalMode ? 'Review Expense' : isEditing ? 'Edit Expense' : 'New Expense',
          headerBackTitle: 'Back',
          headerLeft: () => (
            <TouchableOpacity
              onPress={() =>
                router.navigate(isApprovalMode ? ('/(app)/approvals' as any) : '/(app)/expenses')
              }
              className="mr-2"
            >
              <Ionicons name="close" size={24} color={colors.text.primary} />
            </TouchableOpacity>
          ),
        }}
      />
      <SafeAreaView className="flex-1 bg-background" edges={['bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1"
        >
          <ScrollView contentContainerClassName="px-4 py-6" keyboardShouldPersistTaps="handled">
            <View className={`${isTablet ? 'max-w-lg self-center w-full' : ''}`}>
              {/* Receipt upload */}
              <Card className="mb-5">
                <FileUpload
                  label="Receipt"
                  folder="expenses"
                  accept="document"
                  value={receiptUrl}
                  onChange={(v) => setReceiptUrl(v as string | null)}
                />
              </Card>

              {/* Form fields */}
              <View className="gap-5">
                <Select
                  label="Customer"
                  placeholder="Select a customer"
                  options={customerOptions}
                  value={customerId}
                  onChange={(v) => {
                    setCustomerId(v as number);
                    setProjectId(null);
                  }}
                />

                <Select
                  label="Project"
                  placeholder={customerId ? 'Select a project' : 'Select a customer first'}
                  options={projectOptions}
                  value={projectId}
                  onChange={(v) => setProjectId(v as number)}
                  error={errors.projectId}
                />

                <Select
                  label="Employee"
                  placeholder="Select an employee"
                  options={employeeOptions}
                  value={employeeId}
                  onChange={(v) => setEmployeeId(v as number)}
                  error={errors.employeeId}
                />

                <Input
                  label="Date"
                  placeholder="YYYY-MM-DD"
                  value={date}
                  onChangeText={setDate}
                  error={errors.date}
                />

                <Input
                  label="Vendor"
                  placeholder="Vendor name"
                  value={vendor}
                  onChangeText={setVendor}
                  error={errors.vendor}
                />

                <Input
                  label="Amount ($)"
                  placeholder="0.00"
                  value={amount}
                  onChangeText={setAmount}
                  error={errors.amount}
                  keyboardType="decimal-pad"
                />

                <Input
                  label="PO Number (optional)"
                  placeholder="Purchase order number"
                  value={poNumber}
                  onChangeText={setPoNumber}
                />

                {!isApprovalMode && (
                  <View className="gap-3 mt-2">
                    <Button onPress={() => handleSubmit(false)} loading={submitting}>
                      {isEditing ? 'Update Expense' : 'Submit Expense'}
                    </Button>
                    {!isEditing && (
                      <Button
                        variant="outline"
                        onPress={() => handleSubmit(true)}
                        loading={submitting}
                      >
                        Save as Draft
                      </Button>
                    )}
                  </View>
                )}

                {isApprovalMode && (
                  <Button onPress={handleApprove} loading={submitting} className="mt-2">
                    Save & Approve
                  </Button>
                )}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}
