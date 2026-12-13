import { useState, useRef, useCallback } from 'react';

/**
 * Extract a human-readable message from strings or FastAPI/Pydantic error payloads.
 */
function normalizeMessage(rawMessage) {
  if (typeof rawMessage !== 'object' || rawMessage === null) {
    return String(rawMessage || '');
  }
  if (typeof rawMessage.message === 'string') return rawMessage.message;
  if (rawMessage.error && typeof rawMessage.error.message === 'string') return rawMessage.error.message;
  if (typeof rawMessage.detail === 'string') return rawMessage.detail;
  if (rawMessage.detail && typeof rawMessage.detail.error?.message === 'string') {
    return rawMessage.detail.error.message;
  }
  return JSON.stringify(rawMessage);
}

/**
 * Manage transient toast notifications with automatic timer cleanup.
 */
export function useToast(durationMs = 4000) {
  const [toast, setToast] = useState({ type: '', message: '' });
  const timerRef = useRef(null);

  const showToast = useCallback(
    (rawMessage, type = 'info') => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setToast({ message: normalizeMessage(rawMessage), type });
      timerRef.current = setTimeout(() => {
        setToast({ message: '', type: '' });
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs]
  );

  return { toast, showToast };
}
