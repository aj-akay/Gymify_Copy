const sessionKey = 'gymify:dev-demo:signed-in';
const roleKey = 'gymify:dev-demo:role';
const roles = [
  ['gym_goer', 'Gym-goer'], ['trainer', 'Trainer'], ['gym_partner', 'Gym partner'], ['admin', 'Administrator'],
];
let signedIn = true;
let role = 'gym_goer';

try {
  signedIn = sessionStorage.getItem(sessionKey) !== 'false';
  const savedRole = sessionStorage.getItem(roleKey);
  if (roles.some(([key]) => key === savedRole)) role = savedRole;
} catch {
  // Preview remains usable in memory when browser storage is unavailable.
}

export const demoRoles = roles;

export function getDemoRole() {
  return role;
}

export function setDemoRole(value) {
  if (!roles.some(([key]) => key === value)) return;
  role = value;
  try {
    sessionStorage.setItem(roleKey, value);
  } catch {
    // Keep the current preview role in memory.
  }
}

export function isDemoSignedIn() {
  return signedIn;
}

export function setDemoSignedIn(value) {
  signedIn = value;
  try {
    sessionStorage.setItem(sessionKey, String(value));
  } catch {
    // Keep the current preview session in memory.
  }
}
