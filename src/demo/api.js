import { demoCoaches, demoConnection, demoGyms, demoPrivateCoach, demoSubscription, demoUserForRole } from './fixtures';
import { getDemoRole, isDemoSignedIn } from './session';
import { demoSupportResponse } from './support';

function savedKey(role) {
  return 'gymify:dev-demo:saved-gyms' + (role === 'gym_goer' ? '' : ':' + role);
}
const savedByRole = new Map();
function getSaved(role) {
  if (savedByRole.has(role)) return savedByRole.get(role);
  let ids = [];
  try {
    const stored = JSON.parse(localStorage.getItem(savedKey(role)));
    if (Array.isArray(stored)) ids = stored.filter((id) => demoGyms.some((gym) => gym.id === id));
  } catch {
    // Saving still works in memory if storage is blocked.
  }
  savedByRole.set(role, ids);
  return ids;
}

const trainerRequests = [demoConnection];
const ok = (data, status = 200) => Response.json({ data }, { status });
const fail = (status, code, message) => Response.json({ error: { code, message } }, { status });

function changeSaved(id, method, role) {
  if (!demoGyms.some((gym) => gym.id === id)) return fail(404, 'GYM_NOT_FOUND', 'This gym is unavailable.');
  const previous = getSaved(role);
  const saved = method === 'PUT' ? [...new Set([...previous, id])] : previous.filter((entry) => entry !== id);
  savedByRole.set(role, saved);
  try {
    localStorage.setItem(savedKey(role), JSON.stringify(saved));
  } catch {
    // Keep the saved list in memory for this visit.
  }
  return ok({});
}

function submitRequest(trainerId, body) {
  const { kind, message = '', requestedStart, requestedEnd } = JSON.parse(body || '{}');
  if (trainerRequests.length - 1 >= 5) return fail(429, 'REQUEST_LIMIT_REACHED', 'The demo account has used its five requests for this visit.');
  const connected = trainerRequests.some((request) => request.trainer_id === trainerId && request.kind === 'connection' && request.status === 'accepted');
  if (kind === 'session' && !connected) return fail(403, 'CONNECTION_REQUIRED', 'Connect with this coach before requesting a session.');
  if (kind === 'connection' && trainerRequests.some((request) => request.trainer_id === trainerId && request.kind === 'connection')) {
    return fail(409, 'CONNECTION_EXISTS', 'Your demo account already has a connection request for this coach.');
  }
  if (kind !== 'connection' && kind !== 'session') return fail(400, 'INVALID_INPUT', 'Choose a valid request type.');
  const id = 'demo-request-' + trainerRequests.length;
  trainerRequests.push({
    id, trainer_id: trainerId, kind, status: 'pending', message,
    requested_start: requestedStart || null, requested_end: requestedEnd || null,
  });
  return ok({ requestId: id }, 201);
}

// Requests stay in the browser. Unsupported routes are rejected here, including billing.
export function demoResponse(path, { method, body, signal, member }) {
  signal?.throwIfAborted();
  const { pathname, searchParams } = new URL(path, 'http://gymify-demo.invalid');
  if (member && !isDemoSignedIn()) return fail(401, 'AUTH_REQUIRED', 'Sign in as the demo member.');
  const role = getDemoRole();
  if (method === 'GET' && pathname === '/gyms') return ok(demoGyms);
  if (method === 'GET' && pathname === '/trainers') {
    const query = (searchParams.get('q') || '').trim().toLowerCase();
    return ok(demoCoaches.filter((coach) => [coach.name, coach.bio, ...coach.specialties, ...coach.serviceAreas]
      .some((value) => value.toLowerCase().includes(query))));
  }

  const [, resource, id, action] = pathname.split('/');
  if (method === 'GET' && resource === 'gyms' && id && !action) {
    const gym = demoGyms.find((entry) => entry.id === id);
    return gym ? ok(gym) : fail(404, 'GYM_NOT_FOUND', 'This gym is unavailable.');
  }
  if (resource === 'trainers' && id) {
    const coach = demoCoaches.find((entry) => entry.id === id);
    if (!coach) return fail(404, 'TRAINER_NOT_FOUND', 'This coach is unavailable.');
    if (method === 'GET' && !action) return ok(coach);
    if (member && role === 'gym_goer' && method === 'GET' && action === 'private') {
      return id === demoConnection.trainer_id ? ok(demoPrivateCoach)
        : fail(403, 'CONNECTION_REQUIRED', 'Connect with this coach to view private details.');
    }
    if (member && role === 'gym_goer' && method === 'POST' && action === 'requests') return submitRequest(id, body);
  }

  if (member) {
    const supporting = demoSupportResponse(pathname, method, body, role);
    if (supporting) return supporting;
  }
  if (member && method === 'GET' && pathname === '/me') return ok({ user: demoUserForRole(role), subscription: demoSubscription });
  if (member && method === 'GET' && pathname === '/me/trainer-requests') return ok(role === 'gym_goer' ? trainerRequests : []);
  if (member && method === 'GET' && pathname === '/me/saved-gyms') return ok({ gymIds: getSaved(role) });
  if (member && pathname.startsWith('/me/saved-gyms/') && ['PUT', 'DELETE'].includes(method)) {
    return changeSaved(action, method, role);
  }
  return fail(403, 'DEMO_UNAVAILABLE', 'This action is unavailable in development preview.');
}
