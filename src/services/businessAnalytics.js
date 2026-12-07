import { fetchApi } from './api';

const visitorKeyName = 'gymify:analytics:visitor:v1';

function visitorKey() {
  if (typeof window === 'undefined') return null;
  try {
    let value = window.sessionStorage.getItem(visitorKeyName);
    if (!value) {
      value = window.crypto?.randomUUID?.();
      if (!value) value = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const random = Math.random() * 16 | 0;
        return (char === 'x' ? random : random & 3 | 8).toString(16);
      });
      window.sessionStorage.setItem(visitorKeyName, value);
    }
    return value;
  } catch {
    return window.crypto?.randomUUID?.() || null;
  }
}

export function trackBusinessEvent(entityType, entityId, eventType) {
  const key = visitorKey();
  if (!key) return;
  fetchApi('/analytics/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entityType, entityId, eventType, visitorKey: key }),
  }).catch(() => {});
}
