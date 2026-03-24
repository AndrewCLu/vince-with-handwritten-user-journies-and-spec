'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageLoading } from '@/components/ui/loading';
import { useToast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';
import type { DailyLogResponse, ApiSuccessResponse } from '@spectra/shared';

export default function DailyLogsListPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [logs, setLogs] = useState<DailyLogResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await apiGet<ApiSuccessResponse<DailyLogResponse[]>>('/api/daily-logs');
      setLogs(res.data);
    } catch {
      addToast('error', 'Failed to load daily logs');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <PageLoading />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">Daily Logs</h1>
        <Button size="sm" onClick={() => router.push('/daily-logs/new')}>
          + New
        </Button>
      </div>

      {logs.length === 0 ? (
        <Card className="text-center">
          <p className="text-text-secondary text-sm">No daily logs found.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {logs.map((log) => (
            <Card
              key={log.id}
              padding="sm"
              className="active:bg-sidebar/50 cursor-pointer"
              onClick={() => router.push(`/daily-logs/${log.id}`)}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-semibold text-text-primary">
                      {formatDate(log.date)}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary truncate">
                    {log.projectJobNumber} - {log.projectName}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {log.employeeName}
                    {log.weather ? ` -- ${log.weather}` : ''}
                    {log.temperature ? ` ${log.temperature}` : ''}
                  </p>
                  {log.subcontractors.length > 0 && (
                    <p className="text-xs text-text-secondary mt-0.5">
                      {log.subcontractors.length} subcontractor
                      {log.subcontractors.length !== 1 ? 's' : ''}
                    </p>
                  )}
                </div>
                {log.pictureUrls.length > 0 && (
                  <span className="text-xs text-text-secondary ml-2">
                    {log.pictureUrls.length} photo{log.pictureUrls.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
