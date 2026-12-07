import { useState } from 'react';
import { demoSubscription, demoUserForRole } from './fixtures';
import { demoRoles, getDemoRole, isDemoSignedIn, setDemoRole, setDemoSignedIn } from './session';

export default function DemoAuthProvider({ context: Context, children }) {
  const [signedIn, setSignedIn] = useState(isDemoSignedIn);
  const [role, setRole] = useState(getDemoRole);

  function changeSession(value) {
    setDemoSignedIn(value);
    setSignedIn(value);
  }

  function selectDemoRole(value) {
    setDemoRole(value);
    setRole(getDemoRole());
    changeSession(true);
  }

  return <Context.Provider value={{
    user: signedIn ? demoUserForRole(role) : null,
    subscription: demoSubscription,
    loading: false,
    error: '',
    enabled: true,
    demo: true,
    demoRoles,
    selectDemoRole,
    login: () => changeSession(true),
    register: () => undefined,
    recoverPassword: () => undefined,
    updatePassword: () => undefined,
    logout: () => changeSession(false),
  }}>
    {children}
  </Context.Provider>;
}
