'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';
import type { TimeEntryResponse, ApiSuccessResponse } from '@spectra/shared';

export default function TimeSheetDetailPage() {
  const router = useRouter();
  const params = useParams();
  const entryId = params.id as string;
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState<TimeEntryResponse | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<TimeEntryResponse>>(`/api/time/${entryId}`);
      setEntry(res.data);
    } catch {
      addToast('error', 'Failed to load time entry');
      router.push('/timesheets');
    } finally {
      setLoading(false);
    }
  }, [entryId, addToast, router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) return <PageLoading />;
  if (!entry) return null;

  const totalHours =
    entry.standardTimeHours +
    entry.overtimeHours +
    entry.doubleTimeHours +
    entry.ptoVacationHours +
    entry.ptoHolidayHours +
    entry.ptoSickHours +
    entry.ptoPersonalHours;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Time Entry</h1>
        <Button variant="ghost" size="sm" onClick={() => router.push('/timesheets')}>
          Back
        </Button>
      </div>

      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-text-secondary">Date</span>
            <span className="text-sm font-medium text-text-primary">{formatDate(entry.date)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-text-secondary">Employee</span>
            <span className="text-sm font-medium text-text-primary">{entry.employeeName}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-text-secondary">Project</span>
            <span className="text-sm font-medium text-text-primary">
              {entry.projectName ?? 'PTO'}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-sm text-text-secondary">Status</span>
            <Badge>{entry.status}</Badge>
          </div>
          <div className="border-t border-border pt-3 mt-1">
            <p className="text-sm font-medium text-text-primary mb-2">Hours Breakdown</p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {entry.standardTimeHours > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-secondary">Standard</span>
                  <span className="font-medium">{entry.standardTimeHours}</span>
                </div>
              )}
              {entry.overtimeHours > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-secondary">Overtime</span>
                  <span className="font-medium">{entry.overtimeHours}</span>
                </div>
              )}
              {entry.doubleTimeHours > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-secondary">Double Time</span>
                  <span className="font-medium">{entry.doubleTimeHours}</span>
                </div>
              )}
              {entry.ptoVacationHours > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-secondary">Vacation</span>
                  <span className="font-medium">{entry.ptoVacationHours}</span>
                </div>
              )}
            </div>
            <div className="mt-2 flex justify-between text-sm font-bold border-t border-border pt-2">
              <span>Total</span>
              <span>{totalHours}h</span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
