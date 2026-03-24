const SESSION_TIMEOUT_EVENT = 'spectra:session-timeout';

export function emitSessionTimeout() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SESSION_TIMEOUT_EVENT));
}

export function onSessionTimeout(handler: () => void) {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const listener = (_event: Event) => {
    handler();
  };

  window.addEventListener(SESSION_TIMEOUT_EVENT, listener);
  return () => window.removeEventListener(SESSION_TIMEOUT_EVENT, listener);
}
