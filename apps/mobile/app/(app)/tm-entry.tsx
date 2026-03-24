import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Modal,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas';
import type {
  TmSheetResponse,
  ProjectListItem,
  EmployeeLookupItem,
  CustomerRepresentativeResponse,
  ApiSuccessResponse,
} from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card, CardHeader } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { FileUpload } from '../../components/ui/FileUpload';

const TABLET_BREAKPOINT = 768;

interface TmEmployeeRow {
  employeeId: number | null;
  date: string;
  straightTimeHours: string;
  overtimeHours: string;
  doubleTimeHours: string;
}

interface TmEquipmentRow {
  equipment: string;
  date: string;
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

export default function TmEntryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isEditing = !!id;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeLookupItem[]>([]);

  const [customerId, setCustomerId] = useState<number | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [customerReps, setCustomerReps] = useState<CustomerRepresentativeResponse[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<number | null>(null);
  const [customerRepName, setCustomerRepName] = useState('');
  const [customerRepEmail, setCustomerRepEmail] = useState('');
  const [customerRepPhone, setCustomerRepPhone] = useState('');

  const [employeeRows, setEmployeeRows] = useState<TmEmployeeRow[]>([
    { employeeId: null, date: '', straightTimeHours: '', overtimeHours: '', doubleTimeHours: '' },
  ]);
  const [equipmentRows, setEquipmentRows] = useState<TmEquipmentRow[]>([]);
  const [subcontractorRows, setSubcontractorRows] = useState<TmSubcontractorRow[]>([]);
  const [materialRows, setMaterialRows] = useState<TmMaterialRow[]>([]);
  const [pictureUrls, setPictureUrls] = useState<string[]>([]);

  const [isComplete, setIsComplete] = useState(false);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [signatureModalVisible, setSignatureModalVisible] = useState(false);
  const signatureRef = useRef<SignatureViewRef>(null);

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
        const sheetRes = await api.get<ApiSuccessResponse<TmSheetResponse>>(`/api/tm-sheets/${id}`);
        const sheet = sheetRes.data;
        const project = projectsRes.data.find((p: ProjectListItem) => p.id === sheet.projectId);
        if (project) setCustomerId(project.customerId);
        setProjectId(sheet.projectId);
        setDescription(sheet.description ?? '');
        setCustomerRepName(sheet.customerRepresentativeName ?? '');
        setCustomerRepEmail(sheet.customerRepresentativeEmail ?? '');
        setCustomerRepPhone(sheet.customerRepresentativePhoneNumber ?? '');
        if (sheet.employees.length > 0) {
          setEmployeeRows(
            sheet.employees.map((e) => ({
              employeeId: e.employeeId,
              date: e.date.split('T')[0],
              straightTimeHours: String(e.straightTimeHours),
              overtimeHours: String(e.overtimeHours),
              doubleTimeHours: String(e.doubleTimeHours),
            })),
          );
        }
        if (sheet.equipment.length > 0) {
          setEquipmentRows(
            sheet.equipment.map((e) => ({
              equipment: e.equipment,
              date: e.date.split('T')[0],
              quantity: String(e.quantity),
            })),
          );
        }
        if (sheet.materials.length > 0) {
          setMaterialRows(
            sheet.materials.map((m) => ({
              material: m.material,
              date: m.date.split('T')[0],
              unitOfMeasure: m.unitOfMeasure ?? '',
              quantity: String(m.quantity),
            })),
          );
        }
        setIsComplete(sheet.isComplete ?? false);
        if (sheet.pictureUrls && sheet.pictureUrls.length > 0) {
          setPictureUrls(sheet.pictureUrls);
        }
        if (sheet.signatureUrl) {
          setSignatureData(sheet.signatureUrl);
        }
        if (sheet.subcontractors.length > 0) {
          setSubcontractorRows(
            sheet.subcontractors.map((s) => ({
              subcontractor: s.subcontractor,
              hours: s.hours != null ? String(s.hours) : '',
              date: s.date.split('T')[0],
            })),
          );
        }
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

  useEffect(() => {
    if (customerId) {
      api
        .get<ApiSuccessResponse<CustomerRepresentativeResponse[]>>(
          `/api/customers/${customerId}/representatives`,
        )
        .then((res) => setCustomerReps(res.data))
        .catch(() => setCustomerReps([]));
    } else {
      setCustomerReps([]);
    }
  }, [customerId]);

  function handleRepSelection(repId: number | null) {
    setSelectedRepId(repId);
    const rep = customerReps.find((r) => r.id === repId);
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

  // Employee row helpers
  function addEmployeeRow() {
    setEmployeeRows((prev) => [
      ...prev,
      { employeeId: null, date: '', straightTimeHours: '', overtimeHours: '', doubleTimeHours: '' },
    ]);
  }

  function removeEmployeeRow(index: number) {
    setEmployeeRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updateEmployeeRow(index: number, field: keyof TmEmployeeRow, value: unknown) {
    setEmployeeRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  // Equipment row helpers
  function addEquipmentRow() {
    setEquipmentRows((prev) => [...prev, { equipment: '', date: '', quantity: '1' }]);
  }

  function removeEquipmentRow(index: number) {
    setEquipmentRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updateEquipmentRow(index: number, field: keyof TmEquipmentRow, value: string) {
    setEquipmentRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  // Subcontractor row helpers
  function addSubcontractorRow() {
    setSubcontractorRows((prev) => [...prev, { subcontractor: '', hours: '', date: '' }]);
  }

  function removeSubcontractorRow(index: number) {
    setSubcontractorRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updateSubcontractorRow(index: number, field: keyof TmSubcontractorRow, value: string) {
    setSubcontractorRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  // Material row helpers
  function addMaterialRow() {
    setMaterialRows((prev) => [
      ...prev,
      { material: '', date: '', unitOfMeasure: '', quantity: '1' },
    ]);
  }

  function removeMaterialRow(index: number) {
    setMaterialRows((prev) => prev.filter((_, i) => i !== index));
  }

  function updateMaterialRow(index: number, field: keyof TmMaterialRow, value: string) {
    setMaterialRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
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

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function buildBody(isDraft = false) {
    const isNewSignature = signatureData && signatureData.startsWith('data:');
    return {
      projectId: projectId!,
      description: description.trim() || null,
      pictureUrls,
      customerRepresentativeName: customerRepName.trim() || null,
      customerRepresentativeEmail: customerRepEmail.trim() || null,
      customerRepresentativePhoneNumber: customerRepPhone.trim() || null,
      signatureData: isNewSignature ? signatureData : undefined,
      isDraft,
      isComplete,
      employees: employeeRows
        .filter((r) => {
          if (!r.employeeId) return false;
          const st = parseFloat(r.straightTimeHours) || 0;
          const ot = parseFloat(r.overtimeHours) || 0;
          const dt = parseFloat(r.doubleTimeHours) || 0;
          return st + ot + dt > 0;
        })
        .map((r) => ({
          employeeId: r.employeeId!,
          date: r.date,
          straightTimeHours: parseFloat(r.straightTimeHours) || 0,
          overtimeHours: parseFloat(r.overtimeHours) || 0,
          doubleTimeHours: parseFloat(r.doubleTimeHours) || 0,
        })),
      equipment: equipmentRows
        .filter((r) => r.equipment.trim())
        .map((r) => ({
          equipment: r.equipment.trim(),
          date: r.date,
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
    };
  }

  async function handleSubmit(isDraft = false) {
    if (!validate()) return;

    setSubmitting(true);
    try {
      const body = buildBody(isDraft);

      if (isEditing) {
        await api.put(`/api/tm-sheets/${id}`, body);
      } else {
        await api.post('/api/tm-sheets', body);
      }

      router.replace('/(app)/tm');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save T&M sheet';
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
          title: isEditing ? 'Edit T&M Sheet' : 'New T&M Sheet',
          headerBackTitle: 'Back',
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.navigate('/(app)/tm')} className="mr-2">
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

                <Input
                  label="Description (optional)"
                  placeholder="Describe the T&M work"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />

                {/* Employees section */}
                <Card>
                  <CardHeader>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-semibold text-text-primary">Employees</Text>
                      <TouchableOpacity onPress={addEmployeeRow}>
                        <Ionicons
                          name="add-circle-outline"
                          size={24}
                          color={colors.primary.DEFAULT}
                        />
                      </TouchableOpacity>
                    </View>
                  </CardHeader>
                  {errors.employees && (
                    <Text className="text-sm text-destructive mb-2">{errors.employees}</Text>
                  )}
                  {employeeRows.map((row, index) => (
                    <View
                      key={index}
                      className="mb-4 pb-4 border-b border-border last:border-b-0 last:mb-0 last:pb-0"
                    >
                      <View className="flex-row items-start justify-between mb-2">
                        <Text className="text-sm font-medium text-text-secondary">
                          Employee {index + 1}
                        </Text>
                        {employeeRows.length > 1 && (
                          <TouchableOpacity onPress={() => removeEmployeeRow(index)}>
                            <Ionicons name="close-circle" size={20} color={colors.destructive} />
                          </TouchableOpacity>
                        )}
                      </View>
                      <View className="gap-3">
                        <Select
                          placeholder="Select employee"
                          options={employeeOptions}
                          value={row.employeeId}
                          onChange={(v) => updateEmployeeRow(index, 'employeeId', v as number)}
                        />
                        <Input
                          label="Date"
                          placeholder="YYYY-MM-DD"
                          value={row.date}
                          onChangeText={(v) => updateEmployeeRow(index, 'date', v)}
                        />
                        <View className="flex-row gap-2">
                          <View className="flex-1">
                            <Input
                              label="ST"
                              placeholder="0"
                              value={row.straightTimeHours}
                              onChangeText={(v) => updateEmployeeRow(index, 'straightTimeHours', v)}
                              keyboardType="decimal-pad"
                            />
                          </View>
                          <View className="flex-1">
                            <Input
                              label="OT"
                              placeholder="0"
                              value={row.overtimeHours}
                              onChangeText={(v) => updateEmployeeRow(index, 'overtimeHours', v)}
                              keyboardType="decimal-pad"
                            />
                          </View>
                          <View className="flex-1">
                            <Input
                              label="DT"
                              placeholder="0"
                              value={row.doubleTimeHours}
                              onChangeText={(v) => updateEmployeeRow(index, 'doubleTimeHours', v)}
                              keyboardType="decimal-pad"
                            />
                          </View>
                        </View>
                      </View>
                    </View>
                  ))}
                </Card>

                {/* Equipment section */}
                <Card>
                  <CardHeader>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-semibold text-text-primary">Equipment</Text>
                      <TouchableOpacity onPress={addEquipmentRow}>
                        <Ionicons
                          name="add-circle-outline"
                          size={24}
                          color={colors.primary.DEFAULT}
                        />
                      </TouchableOpacity>
                    </View>
                  </CardHeader>
                  {equipmentRows.length === 0 ? (
                    <Text className="text-sm text-text-secondary text-center py-2">
                      No equipment added
                    </Text>
                  ) : (
                    equipmentRows.map((row, index) => (
                      <View
                        key={index}
                        className="mb-4 pb-4 border-b border-border last:border-b-0 last:mb-0 last:pb-0"
                      >
                        <View className="flex-row items-start justify-between mb-2">
                          <Text className="text-sm font-medium text-text-secondary">
                            Equipment {index + 1}
                          </Text>
                          <TouchableOpacity onPress={() => removeEquipmentRow(index)}>
                            <Ionicons name="close-circle" size={20} color={colors.destructive} />
                          </TouchableOpacity>
                        </View>
                        <View className="gap-3">
                          <Input
                            label="Equipment"
                            placeholder="Equipment name"
                            value={row.equipment}
                            onChangeText={(v) => updateEquipmentRow(index, 'equipment', v)}
                          />
                          <View className="flex-row gap-3">
                            <View className="flex-1">
                              <Input
                                label="Date"
                                placeholder="YYYY-MM-DD"
                                value={row.date}
                                onChangeText={(v) => updateEquipmentRow(index, 'date', v)}
                              />
                            </View>
                            <View className="w-20">
                              <Input
                                label="Qty"
                                placeholder="1"
                                value={row.quantity}
                                onChangeText={(v) => updateEquipmentRow(index, 'quantity', v)}
                                keyboardType="number-pad"
                              />
                            </View>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </Card>

                {/* Materials section */}
                <Card>
                  <CardHeader>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-semibold text-text-primary">Materials</Text>
                      <TouchableOpacity onPress={addMaterialRow}>
                        <Ionicons
                          name="add-circle-outline"
                          size={24}
                          color={colors.primary.DEFAULT}
                        />
                      </TouchableOpacity>
                    </View>
                  </CardHeader>
                  {materialRows.length === 0 ? (
                    <Text className="text-sm text-text-secondary text-center py-2">
                      No materials added
                    </Text>
                  ) : (
                    materialRows.map((row, index) => (
                      <View
                        key={index}
                        className="mb-4 pb-4 border-b border-border last:border-b-0 last:mb-0 last:pb-0"
                      >
                        <View className="flex-row items-start justify-between mb-2">
                          <Text className="text-sm font-medium text-text-secondary">
                            Material {index + 1}
                          </Text>
                          <TouchableOpacity onPress={() => removeMaterialRow(index)}>
                            <Ionicons name="close-circle" size={20} color={colors.destructive} />
                          </TouchableOpacity>
                        </View>
                        <View className="gap-3">
                          <Input
                            label="Material"
                            placeholder="Material name"
                            value={row.material}
                            onChangeText={(v) => updateMaterialRow(index, 'material', v)}
                          />
                          <View className="flex-row gap-3">
                            <View className="flex-1">
                              <Input
                                label="Date"
                                placeholder="YYYY-MM-DD"
                                value={row.date}
                                onChangeText={(v) => updateMaterialRow(index, 'date', v)}
                              />
                            </View>
                          </View>
                          <View className="flex-row gap-3">
                            <View className="flex-1">
                              <Input
                                label="Unit of Measure"
                                placeholder="e.g., ft, pcs, lbs"
                                value={row.unitOfMeasure}
                                onChangeText={(v) => updateMaterialRow(index, 'unitOfMeasure', v)}
                              />
                            </View>
                            <View className="w-20">
                              <Input
                                label="Qty"
                                placeholder="1"
                                value={row.quantity}
                                onChangeText={(v) => updateMaterialRow(index, 'quantity', v)}
                                keyboardType="number-pad"
                              />
                            </View>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </Card>

                {/* Subcontractors section */}
                <Card>
                  <CardHeader>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-semibold text-text-primary">
                        Subcontractors
                      </Text>
                      <TouchableOpacity onPress={addSubcontractorRow}>
                        <Ionicons
                          name="add-circle-outline"
                          size={24}
                          color={colors.primary.DEFAULT}
                        />
                      </TouchableOpacity>
                    </View>
                  </CardHeader>
                  {subcontractorRows.length === 0 ? (
                    <Text className="text-sm text-text-secondary text-center py-2">
                      No subcontractors added
                    </Text>
                  ) : (
                    subcontractorRows.map((row, index) => (
                      <View
                        key={index}
                        className="mb-4 pb-4 border-b border-border last:border-b-0 last:mb-0 last:pb-0"
                      >
                        <View className="flex-row items-start justify-between mb-2">
                          <Text className="text-sm font-medium text-text-secondary">
                            Subcontractor {index + 1}
                          </Text>
                          <TouchableOpacity onPress={() => removeSubcontractorRow(index)}>
                            <Ionicons name="close-circle" size={20} color={colors.destructive} />
                          </TouchableOpacity>
                        </View>
                        <View className="gap-3">
                          <Input
                            label="Subcontractor"
                            placeholder="Subcontractor name"
                            value={row.subcontractor}
                            onChangeText={(v) => updateSubcontractorRow(index, 'subcontractor', v)}
                          />
                          <View className="flex-row gap-3">
                            <View className="flex-1">
                              <Input
                                label="Date"
                                placeholder="YYYY-MM-DD"
                                value={row.date}
                                onChangeText={(v) => updateSubcontractorRow(index, 'date', v)}
                              />
                            </View>
                            <View className="flex-1">
                              <Input
                                label="Hours"
                                placeholder="0"
                                value={row.hours}
                                onChangeText={(v) => updateSubcontractorRow(index, 'hours', v)}
                                keyboardType="decimal-pad"
                              />
                            </View>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </Card>

                {/* Photos / Documents */}
                <Card>
                  <FileUpload
                    label="Photos / Documents"
                    folder="tm-sheets"
                    accept="both"
                    multiple
                    value={pictureUrls}
                    onChange={(v) => setPictureUrls((v as string[]) ?? [])}
                  />
                </Card>

                {/* Customer representative */}
                <Card>
                  <CardHeader>
                    <Text className="text-base font-semibold text-text-primary">
                      Customer Representative
                    </Text>
                  </CardHeader>
                  <View className="gap-3">
                    {customerReps.length > 0 ? (
                      <Select
                        label="Representative"
                        placeholder="Select a representative"
                        options={customerReps
                          .filter((r) => r.canSignTm)
                          .map((r) => ({
                            label: r.name,
                            value: r.id,
                          }))}
                        value={selectedRepId}
                        onChange={(v) => handleRepSelection(v as number)}
                      />
                    ) : (
                      <Text className="text-sm text-text-secondary">
                        {customerId
                          ? 'No representatives available for this customer'
                          : 'Select a customer to see representatives'}
                      </Text>
                    )}
                    {selectedRepId && (
                      <View className="bg-muted/50 rounded-lg px-3 py-2 gap-1">
                        <Text className="text-sm text-text-primary">{customerRepName}</Text>
                        <Text className="text-xs text-text-secondary">{customerRepEmail}</Text>
                        <Text className="text-xs text-text-secondary">{customerRepPhone}</Text>
                      </View>
                    )}
                  </View>
                </Card>

                {/* Signature capture */}
                <Card>
                  <CardHeader>
                    <Text className="text-base font-semibold text-text-primary">
                      Customer Signature
                    </Text>
                  </CardHeader>
                  {signatureData ? (
                    <View className="items-center gap-3">
                      <Image
                        source={{ uri: signatureData }}
                        className="w-full h-24 border border-border rounded-lg"
                        resizeMode="contain"
                      />
                      <View className="flex-row gap-3">
                        <TouchableOpacity
                          onPress={() => setSignatureModalVisible(true)}
                          className="flex-row items-center gap-1"
                        >
                          <Ionicons
                            name="create-outline"
                            size={16}
                            color={colors.primary.DEFAULT}
                          />
                          <Text className="text-sm text-primary font-medium">Re-sign</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setSignatureData(null)}
                          className="flex-row items-center gap-1"
                        >
                          <Ionicons name="trash-outline" size={16} color={colors.destructive} />
                          <Text className="text-sm text-destructive font-medium">Remove</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => setSignatureModalVisible(true)}
                      className="items-center py-6 border border-dashed border-border rounded-lg"
                    >
                      <Ionicons name="pencil-outline" size={32} color={colors.text.secondary} />
                      <Text className="text-sm text-text-secondary mt-2">
                        Tap to capture signature
                      </Text>
                    </TouchableOpacity>
                  )}
                </Card>

                {/* Signature modal */}
                <Modal
                  visible={signatureModalVisible}
                  animationType="slide"
                  presentationStyle="fullScreen"
                >
                  <SafeAreaView className="flex-1 bg-background">
                    <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
                      <TouchableOpacity onPress={() => setSignatureModalVisible(false)}>
                        <Text className="text-base text-destructive font-medium">Cancel</Text>
                      </TouchableOpacity>
                      <Text className="text-base font-semibold text-text-primary">
                        Capture Signature
                      </Text>
                      <TouchableOpacity onPress={() => signatureRef.current?.clearSignature()}>
                        <Text className="text-base text-primary font-medium">Clear</Text>
                      </TouchableOpacity>
                    </View>
                    <View className="flex-1 m-4 border border-border rounded-lg overflow-hidden bg-white">
                      <SignatureScreen
                        ref={signatureRef}
                        onOK={(sig) => {
                          setSignatureData(sig);
                          setSignatureModalVisible(false);
                        }}
                        webStyle={`.m-signature-pad { box-shadow: none; border: none; } .m-signature-pad--body { border: none; } .m-signature-pad--footer { display: none; margin: 0; }`}
                        backgroundColor="white"
                        penColor="black"
                      />
                    </View>
                    <View className="px-4 pb-4">
                      <Button onPress={() => signatureRef.current?.readSignature()}>Done</Button>
                    </View>
                  </SafeAreaView>
                </Modal>

                {/* Complete Checkbox */}
                <Card>
                  <TouchableOpacity
                    onPress={() => setIsComplete(!isComplete)}
                    className="flex-row items-center gap-3 px-1"
                  >
                    <View
                      className={`h-5 w-5 rounded border ${isComplete ? 'bg-primary border-primary' : 'border-border bg-white'} items-center justify-center`}
                    >
                      {isComplete && <Ionicons name="checkmark" size={14} color="white" />}
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-text-primary">
                        Mark as Complete
                      </Text>
                      <Text className="text-xs text-text-secondary">
                        Must be complete before finalizing.
                      </Text>
                    </View>
                  </TouchableOpacity>
                </Card>

                <View className="gap-3 mt-2">
                  <Button onPress={() => handleSubmit(false)} loading={submitting}>
                    {isEditing ? 'Update T&M Sheet' : 'Create T&M Sheet'}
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
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}
