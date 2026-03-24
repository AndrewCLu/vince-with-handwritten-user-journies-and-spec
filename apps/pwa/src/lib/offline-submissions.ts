import { apiPost, apiPut } from '@/lib/api';

const OFFLINE_SUBMISSIONS_STORAGE_KEY = 'spectra-pwa-offline-submissions-v1';

type OfflineSubmissionType = 'create-daily-log' | 'create-material-entry' | 'save-tm-draft';

interface BaseOfflineSubmission {
  id: string;
  type: OfflineSubmissionType;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

interface CreateDailyLogSubmission extends BaseOfflineSubmission {
  type: 'create-daily-log';
  payload: Record<string, unknown>;
}

interface CreateExpenseSubmission extends BaseOfflineSubmission {
  type: 'create-material-entry';
  payload: Record<string, unknown>;
}

interface SaveTmDraftSubmission extends BaseOfflineSubmission {
  type: 'save-tm-draft';
  payload: {
    draftId: string | null;
    body: Record<string, unknown>;
  };
}

type OfflineSubmission = CreateDailyLogSubmission | CreateExpenseSubmission | SaveTmDraftSubmission;

type QueueableSubmission =
  | {
      type: 'create-daily-log';
      payload: Record<string, unknown>;
    }
  | {
      type: 'create-material-entry';
      payload: Record<string, unknown>;
    }
  | {
      type: 'save-tm-draft';
      payload: {
        draftId: string | null;
        body: Record<string, unknown>;
      };
    };

export interface OfflineSubmissionSyncResult {
  syncedCount: number;
  pendingCount: number;
  failedCount: number;
}

function hasStorageSupport(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function generateSubmissionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function safeParseQueue(rawValue: string | null): OfflineSubmission[] {
  if (!rawValue) return [];
  try {
    const parsed = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is OfflineSubmission => {
      if (typeof item !== 'object' || item === null) return false;
      const record = item as Partial<OfflineSubmission>;
      return typeof record.id === 'string' && typeof record.type === 'string' && !!record.payload;
    });
  } catch {
    return [];
  }
}

function loadQueue(): OfflineSubmission[] {
  if (!hasStorageSupport()) return [];
  return safeParseQueue(window.localStorage.getItem(OFFLINE_SUBMISSIONS_STORAGE_KEY));
}

function saveQueue(queue: OfflineSubmission[]): void {
  if (!hasStorageSupport()) return;
  if (queue.length === 0) {
    window.localStorage.removeItem(OFFLINE_SUBMISSIONS_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(OFFLINE_SUBMISSIONS_STORAGE_KEY, JSON.stringify(queue));
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Unknown sync error';
}

function queueContainsDuplicate(
  queue: OfflineSubmission[],
  candidate: QueueableSubmission,
): boolean {
  const candidatePayload = JSON.stringify(candidate.payload);
  return queue.some(
    (item) => item.type === candidate.type && JSON.stringify(item.payload) === candidatePayload,
  );
}

export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }

  if (error instanceof TypeError) {
    return true;
  }

  if (error instanceof Error) {
    return /failed to fetch|networkerror|network request failed|load failed/i.test(error.message);
  }

  return false;
}

export function queueOfflineSubmission(submission: QueueableSubmission): boolean {
  if (!hasStorageSupport()) return false;

  const queue = loadQueue();
  if (queueContainsDuplicate(queue, submission)) {
    return false;
  }

  const baseFields = {
    id: generateSubmissionId(),
    createdAt: new Date().toISOString(),
    retryCount: 0,
  };
  let nextSubmission: OfflineSubmission;

  switch (submission.type) {
    case 'create-daily-log':
      nextSubmission = { ...baseFields, type: submission.type, payload: submission.payload };
      break;
    case 'create-material-entry':
      nextSubmission = { ...baseFields, type: submission.type, payload: submission.payload };
      break;
    case 'save-tm-draft':
      nextSubmission = { ...baseFields, type: submission.type, payload: submission.payload };
      break;
  }

  queue.push(nextSubmission);
  saveQueue(queue);
  return true;
}

async function syncSubmission(submission: OfflineSubmission): Promise<void> {
  switch (submission.type) {
    case 'create-daily-log':
      await apiPost('/api/daily-logs', submission.payload);
      return;
    case 'create-material-entry':
      await apiPost('/api/material-entries', submission.payload);
      return;
    case 'save-tm-draft': {
      const { draftId, body } = submission.payload;
      if (draftId) {
        await apiPut(`/api/tm-sheets/${draftId}`, body);
      } else {
        await apiPost('/api/tm-sheets', body);
      }
      return;
    }
    default:
      return;
  }
}

export async function syncQueuedOfflineSubmissions(): Promise<OfflineSubmissionSyncResult> {
  const queue = loadQueue();
  if (queue.length === 0) {
    return { syncedCount: 0, pendingCount: 0, failedCount: 0 };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { syncedCount: 0, pendingCount: queue.length, failedCount: 0 };
  }

  let syncedCount = 0;
  let failedCount = 0;
  const remaining: OfflineSubmission[] = [];

  for (let index = 0; index < queue.length; index += 1) {
    const submission = queue[index];

    try {
      await syncSubmission(submission);
      syncedCount += 1;
    } catch (error) {
      if (isOfflineError(error)) {
        remaining.push(
          {
            ...submission,
            retryCount: submission.retryCount + 1,
            lastError: getErrorMessage(error),
          },
          ...queue.slice(index + 1),
        );
        break;
      }

      failedCount += 1;
      remaining.push({
        ...submission,
        retryCount: submission.retryCount + 1,
        lastError: getErrorMessage(error),
      });
    }
  }

  saveQueue(remaining);

  return {
    syncedCount,
    pendingCount: remaining.length,
    failedCount,
  };
}
