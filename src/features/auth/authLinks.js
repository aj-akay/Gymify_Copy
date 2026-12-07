const initialUrl = new URL(globalThis.location?.href || 'http://localhost/');
const hashRoute = initialUrl.hash.startsWith('#/') ? new URL(initialUrl.hash.slice(1), initialUrl.origin) : null;
const authQuery = hashRoute?.searchParams || initialUrl.searchParams;
const fragment = new URLSearchParams((hashRoute?.hash || initialUrl.hash).slice(1));
const route = hashRoute?.pathname || initialUrl.pathname;
export const initialLogin = route === '/login';
const linkErrors = ['error', 'error_code', 'error_description'];
export const initialEmailLinkError = linkErrors.some((key) => authQuery.has(key) || fragment.has(key));
export const initialAuthCallback = initialEmailLinkError || authQuery.has('code') || initialUrl.searchParams.has('code') || fragment.has('access_token');
export const initialVerification = route === '/login' && initialAuthCallback && !initialEmailLinkError;
export const initialRecovery = route === '/reset-password';

const lifetime = 2 * 60 * 60 * 1000;

export function saveEmailReturn(kind, path) {
  try {
    localStorage.setItem('gymify:auth-return:' + kind, JSON.stringify({ path, expires: Date.now() + lifetime }));
  } catch {
    // The email link still works if browser storage is unavailable.
  }
}

export function readEmailReturn(kind) {
  try {
    const record = JSON.parse(localStorage.getItem('gymify:auth-return:' + kind));
    return record?.expires > Date.now() ? record.path : null;
  } catch {
    return null;
  }
}
