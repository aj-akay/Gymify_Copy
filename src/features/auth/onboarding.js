const completedInMemory = new Set();

function storageKey(demo) {
  return demo ? 'gymify:dev-demo:onboarding:v1' : 'gymify:onboarding:v1';
}

export function hasCompletedOnboarding(demo) {
  const key = storageKey(demo);
  if (completedInMemory.has(key)) return true;
  try {
    return localStorage.getItem(key) === 'complete';
  } catch {
    return false;
  }
}

export function completeOnboarding(demo) {
  const key = storageKey(demo);
  completedInMemory.add(key);
  try {
    localStorage.setItem(key, 'complete');
  } catch {
    // Keep the current visit usable if local storage is blocked.
  }
}

export function resetDemoOnboarding() {
  const key = storageKey(true);
  completedInMemory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // The demo still resets for this visit.
  }
}
