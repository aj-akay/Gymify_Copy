import { API_BASE_URL, fetchApi } from './api';
import { supabase } from '../lib/supabase';

export const memberApiEnabled = Boolean(supabase);
export const inquiryApiEnabled = !__GYMIFY_DEMO__ && Boolean(API_BASE_URL) && import.meta.env.VITE_INQUIRY_API_ENABLED === 'true';

export async function memberRequest(path, { method = 'GET', body, signal, accessToken } = {}) {
  let token = accessToken;
  if (!token && supabase) {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      if (import.meta.env.DEV) console.warn('Spotter could not restore the member session', error);
      throw new Error('We couldn’t check your session. Please sign in again.');
    }
    token = data.session?.access_token;
  }
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetchApi(path, {
    member: true,
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
}

export function safeReturnPath(value) {
  if (value === '/' || value === '/compare?tab=coaches' || value === '/trainers?tab=favorites') return value;
  // Allow only known in-app destinations. Route guards still enforce account roles.
  return typeof value === 'string'
    && /^\/(compare|saved|plans|trainer\/dashboard|gym\/dashboard|admin(?:\/(?:trainers|inquiries|gyms))?|trainers(?:\/[a-z0-9-]+)?|gyms(?:\/[a-z0-9-]+)?)$/.test(value)
    ? value
    : '/gyms';
}
