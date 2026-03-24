import { setApiCallNotifier } from './api';

interface NavigationEntry {
  path: string;
  timestamp: string;
}

interface ApiCallEntry {
  method: string;
  url: string;
  status: number | null;
  durationMs: number | null;
  timestamp: string;
}

interface ConsoleErrorEntry {
  message: string;
  stack: string | null;
  timestamp: string;
}

export interface ActivitySnapshot {
  navigationHistory: NavigationEntry[];
  apiCallHistory: ApiCallEntry[];
  consoleErrors: ConsoleErrorEntry[];
}

const MAX_NAVIGATION = 10;
const MAX_API_CALLS = 20;
const MAX_CONSOLE_ERRORS = 10;

let navigationHistory: NavigationEntry[] = [];
let apiCallHistory: ApiCallEntry[] = [];
let consoleErrors: ConsoleErrorEntry[] = [];
let initialized = false;

export function addNavigation(path: string) {
  navigationHistory = [
    ...navigationHistory.slice(-(MAX_NAVIGATION - 1)),
    { path, timestamp: new Date().toISOString() },
  ];
}

function addApiCall(entry: {
  method: string;
  url: string;
  status: number | null;
  durationMs: number | null;
}) {
  apiCallHistory = [
    ...apiCallHistory.slice(-(MAX_API_CALLS - 1)),
    { ...entry, timestamp: new Date().toISOString() },
  ];
}

function addConsoleError(message: string, stack: string | null) {
  consoleErrors = [
    ...consoleErrors.slice(-(MAX_CONSOLE_ERRORS - 1)),
    { message, stack, timestamp: new Date().toISOString() },
  ];
}

export function getActivitySnapshot(): ActivitySnapshot {
  return {
    navigationHistory: [...navigationHistory],
    apiCallHistory: [...apiCallHistory],
    consoleErrors: [...consoleErrors],
  };
}

export function initActivityTracker() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  setApiCallNotifier(addApiCall);

  const origOnError = window.onerror;
  window.onerror = (message, _source, _lineno, _colno, error) => {
    addConsoleError(String(message), error?.stack ?? null);
    if (typeof origOnError === 'function') {
      origOnError.call(window, message, _source, _lineno, _colno, error);
    }
  };

  const handleRejection = (event: PromiseRejectionEvent) => {
    addConsoleError(String(event.reason?.message ?? event.reason), event.reason?.stack ?? null);
  };
  window.addEventListener('unhandledrejection', handleRejection);
}
