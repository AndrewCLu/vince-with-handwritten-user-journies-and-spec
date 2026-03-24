import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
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
import { Switch } from 'react-native';
import type { DailyLogResponse, ProjectListItem, ApiSuccessResponse } from '@spectra/shared';
import { Weekday, WeekdayLabels, type WeekdayType } from '@spectra/shared';
import { api } from '../../lib/api';
import { colors } from '../../lib/design-tokens';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Card, CardHeader } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { FileUpload } from '../../components/ui/FileUpload';

const TABLET_BREAKPOINT = 768;

interface SubcontractorRow {
  name: string;
  hours: string;
}

function getWeekday(dateStr: string): string {
  const date = new Date(dateStr + 'T12:00:00');
  const days = [
    Weekday.SUNDAY,
    Weekday.MONDAY,
    Weekday.TUESDAY,
    Weekday.WEDNESDAY,
    Weekday.THURSDAY,
    Weekday.FRIDAY,
    Weekday.SATURDAY,
  ];
  return days[date.getDay()];
}

export default function DailyLogEntryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isEditing = !!id;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [allProjects, setAllProjects] = useState<ProjectListItem[]>([]);

  const [customerId, setCustomerId] = useState<number | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [weather, setWeather] = useState('');
  const [temperature, setTemperature] = useState('');
  const [projectDelays, setProjectDelays] = useState('');
  const [notes, setNotes] = useState('');
  const [subcontractors, setSubcontractors] = useState<SubcontractorRow[]>([]);
  const [pictureUrls, setPictureUrls] = useState<string[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Reminder state
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');

  const weekday = getWeekday(date);

  const fetchData = useCallback(async () => {
    try {
      const projectsRes = await api.get<ApiSuccessResponse<ProjectListItem[]>>('/api/projects');
      setAllProjects(projectsRes.data);

      if (id) {
        const logRes = await api.get<ApiSuccessResponse<DailyLogResponse>>(`/api/daily-logs/${id}`);
        const log = logRes.data;
        const project = projectsRes.data.find((p: ProjectListItem) => p.id === log.projectId);
        if (project) setCustomerId(project.customerId);
        setProjectId(log.projectId);
        setDate(log.date.split('T')[0]);
        setWeather(log.weather ?? '');
        setTemperature(log.temperature ?? '');
        setProjectDelays(log.projectDelays ?? '');
        setNotes(log.notes ?? '');
        setPictureUrls(log.pictureUrls);
        if (log.subcontractors.length > 0) {
          setSubcontractors(
            log.subcontractors.map((s) => ({
              name: s.name,
              hours: s.hours != null ? String(s.hours) : '',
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

  function addSubcontractorRow() {
    setSubcontractors((prev) => [...prev, { name: '', hours: '' }]);
  }

  function removeSubcontractorRow(index: number) {
    setSubcontractors((prev) => prev.filter((_, i) => i !== index));
  }

  function updateSubcontractorRow(index: number, field: keyof SubcontractorRow, value: string) {
    setSubcontractors((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!projectId) newErrors.projectId = 'Project is required';
    if (!date) newErrors.date = 'Date is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;

    setSubmitting(true);
    try {
      const body = {
        projectId: projectId!,
        date,
        weekday,
        weather: weather.trim() || null,
        temperature: temperature.trim() || null,
        projectDelays: projectDelays.trim() || null,
        notes: notes.trim() || null,
        subcontractors: subcontractors
          .filter((s) => s.name.trim())
          .map((s) => ({
            name: s.name.trim(),
            hours: s.hours ? parseFloat(s.hours) : null,
          })),
        pictureUrls,
      };

      if (isEditing) {
        await api.put(`/api/daily-logs/${id}`, body);
      } else {
        await api.post('/api/daily-logs', body);
      }

      // Create reminder if enabled
      if (reminderEnabled && projectId && reminderTitle.trim() && reminderDate) {
        try {
          await api.post('/api/reminders', {
            projectId,
            title: reminderTitle.trim(),
            reminderDate,
            message: reminderMessage.trim() || null,
          });
        } catch {
          // Log was saved successfully, don't block on reminder failure
          Alert.alert('Note', 'Daily log saved, but the reminder could not be created.');
        }
      }

      router.replace('/(app)/daily-logs');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save daily log';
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

  const weatherOptions = [
    { label: 'Sunny', value: 'Sunny' },
    { label: 'Partly Cloudy', value: 'Partly Cloudy' },
    { label: 'Cloudy', value: 'Cloudy' },
    { label: 'Rainy', value: 'Rainy' },
    { label: 'Stormy', value: 'Stormy' },
    { label: 'Snowy', value: 'Snowy' },
    { label: 'Windy', value: 'Windy' },
    { label: 'Foggy', value: 'Foggy' },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: isEditing ? 'Edit Daily Log' : 'New Daily Log',
          headerBackTitle: 'Back',
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.navigate('/(app)/daily-logs')} className="mr-2">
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
                  label="Date"
                  placeholder="YYYY-MM-DD"
                  value={date}
                  onChangeText={setDate}
                  error={errors.date}
                />

                {weekday && (
                  <View className="bg-primary-50 px-3 py-2 rounded-lg">
                    <Text className="text-sm text-primary font-medium">
                      {WeekdayLabels[weekday as WeekdayType]}
                    </Text>
                  </View>
                )}

                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <Select
                      label="Weather"
                      placeholder="Select"
                      options={weatherOptions}
                      value={weather}
                      onChange={(v) => setWeather(v as string)}
                    />
                  </View>
                  <View className="flex-1">
                    <Input
                      label="Temperature"
                      placeholder="e.g. 72 F"
                      value={temperature}
                      onChangeText={setTemperature}
                    />
                  </View>
                </View>

                <Input
                  label="Project Delays"
                  placeholder="Describe any project delays"
                  value={projectDelays}
                  onChangeText={setProjectDelays}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />

                {/* Subcontractors */}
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
                  {subcontractors.length === 0 ? (
                    <Text className="text-sm text-text-secondary text-center py-2">
                      No subcontractors added
                    </Text>
                  ) : (
                    subcontractors.map((row, index) => (
                      <View
                        key={index}
                        className="mb-4 pb-4 border-b border-border last:border-b-0 last:mb-0 last:pb-0"
                      >
                        <View className="flex-row items-center justify-between mb-2">
                          <Text className="text-sm font-medium text-text-secondary">
                            Sub {index + 1}
                          </Text>
                          <TouchableOpacity onPress={() => removeSubcontractorRow(index)}>
                            <Ionicons name="close-circle" size={20} color={colors.destructive} />
                          </TouchableOpacity>
                        </View>
                        <View className="flex-row gap-3">
                          <View className="flex-[2]">
                            <Input
                              placeholder="Name"
                              value={row.name}
                              onChangeText={(v) => updateSubcontractorRow(index, 'name', v)}
                            />
                          </View>
                          <View className="flex-1">
                            <Input
                              placeholder="Hours"
                              value={row.hours}
                              onChangeText={(v) => updateSubcontractorRow(index, 'hours', v)}
                              keyboardType="decimal-pad"
                            />
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </Card>

                <Input
                  label="Notes"
                  placeholder="Daily log notes"
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />

                {/* Photos */}
                <Card>
                  <FileUpload
                    label="Photos"
                    folder="daily-logs"
                    accept="image"
                    multiple
                    value={pictureUrls}
                    onChange={(v) => setPictureUrls((v as string[]) ?? [])}
                  />
                </Card>

                {/* Set Reminder */}
                {!isEditing && (
                  <Card>
                    <CardHeader>
                      <View className="flex-row items-center justify-between">
                        <Text className="text-base font-semibold text-text-primary">
                          Set Reminder
                        </Text>
                        <Switch
                          value={reminderEnabled}
                          onValueChange={(v) => {
                            setReminderEnabled(v);
                            if (v && !reminderTitle) {
                              const project = allProjects.find((p) => p.id === projectId);
                              setReminderTitle(
                                project ? `Follow up: ${project.name}` : 'Follow up',
                              );
                            }
                          }}
                          trackColor={{ false: colors.border, true: colors.primary.DEFAULT }}
                        />
                      </View>
                    </CardHeader>
                    {reminderEnabled && (
                      <View className="gap-3">
                        <Input
                          label="Title"
                          placeholder="Reminder title"
                          value={reminderTitle}
                          onChangeText={setReminderTitle}
                        />
                        <Input
                          label="Reminder Date"
                          placeholder="YYYY-MM-DD"
                          value={reminderDate}
                          onChangeText={setReminderDate}
                        />
                        <Input
                          label="Message (optional)"
                          placeholder="Additional details"
                          value={reminderMessage}
                          onChangeText={setReminderMessage}
                          multiline
                          numberOfLines={2}
                          textAlignVertical="top"
                        />
                      </View>
                    )}
                  </Card>
                )}

                <Button onPress={handleSubmit} loading={submitting} className="mt-2">
                  {isEditing ? 'Update Daily Log' : 'Submit Daily Log'}
                </Button>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </>
  );
}
