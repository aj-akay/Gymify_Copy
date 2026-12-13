export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.DEV || import.meta.env.VITE_GITHUB_PAGES !== 'true' ? '/api/v1' : '')
).replace(/\/+$/, '');

const unavailable = 'This service is temporarily unavailable. Please try again.';
const validationCodes = new Set([
  'INVALID_INPUT', 'INVALID_AVAILABILITY', 'UNAVAILABLE_TIME', 'CONSENT_REQUIRED', 'FORM_DETAILS_REQUIRED', 'GYM_PROFILE_EXISTS',
  'CONNECTION_REQUIRED', 'CONNECTION_EXISTS', 'REQUEST_NOT_PENDING', 'SESSION_TIME_TAKEN',
  'INQUIRY_LIMIT_REACHED',
]);

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function requestError(method, path, status, details) {
  const code = details?.code;
  if (import.meta.env.DEV) {
    console.warn('Spotter API request failed', { method, path: path.split('?')[0], status, code, detail: details?.message });
  }
  let message = unavailable;
  if (status >= 400 && status < 500) {
    if (code === 'REQUEST_LIMIT_REACHED') message = 'You have reached your trainer request limit.';
    else if (validationCodes.has(code) && typeof details.message === 'string') message = details.message;
    else if (status === 401) message = 'Please sign in to continue.';
    else if (status === 403) message = 'You don’t have access to this feature.';
    else if (status === 404) message = 'We couldn’t find what you requested.';
    else if (status === 429) message = 'Too many requests. Please wait and try again.';
    else message = 'We couldn’t complete your request. Please check your details and try again.';
  }
  return new ApiError(message, status, code);
}

export async function fetchApi(path, { method = 'GET', headers, body, signal, member = false } = {}) {
  if (!__GYMIFY_DEMO__ && !API_BASE_URL) throw requestError(method, path, undefined, { message: 'API base URL is missing.' });

  let response;
  let payload;
  try {
    if (__GYMIFY_DEMO__) {
      const { demoResponse } = await import('../demo/api');
      response = demoResponse(path, { method, body, signal, member });
    } else {
      response = await fetch(API_BASE_URL + path, { method, headers, body, signal });
    }
    payload = await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw requestError(method, path, response?.status, error);
  }
  if (!response.ok) throw requestError(method, path, response.status, payload?.error);
  if (!payload || !Object.hasOwn(payload, 'data')) {
    throw requestError(method, path, response.status, { message: 'The response is missing its data field.' });
  }
  return payload.data;
}
