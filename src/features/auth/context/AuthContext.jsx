import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { memberApiEnabled, memberRequest, safeReturnPath } from '../../../services/memberApi';
import { supabase } from '../../../lib/supabase';
import { useToast } from '../../../shared/contexts/ToastContext';
import { saveEmailReturn } from '../authLinks';
import { TERMS_VERSION } from '../../legal/termsVersion';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const DemoAuthProvider = __GYMIFY_DEMO__
  ? lazy(() => import('../../../demo/DemoAuthProvider'))
  : null;

function authRedirectUrl(path) {
  if (import.meta.env.VITE_GITHUB_PAGES === 'true') {
    return new URL(`${import.meta.env.BASE_URL}#${path}`, window.location.origin).toString();
  }
  return new URL(path, window.location.origin).toString();
}

export function AuthProvider({ children }) {
  if (DemoAuthProvider) return <Suspense fallback={<p className="container page" role="status">Loading demo preview…</p>}>
    <DemoAuthProvider context={AuthContext}>{children}</DemoAuthProvider>
  </Suspense>;
  return <SupabaseAuthProvider>{children}</SupabaseAuthProvider>;
}

function SupabaseAuthProvider({ children }) {
  const notify = useToast();
  const [user, setUser] = useState(null);
  const [subscription, setSubscription] = useState({ tier: 'free', status: 'free', current_period_end: null });
  const [loading, setLoading] = useState(memberApiEnabled);
  const [error, setError] = useState('');
  const sessionIdentity = useRef({ id: null });

  const setSessionIdentity = useCallback((id) => {
    if (sessionIdentity.current.id === id) return;
    sessionIdentity.current = { id };
    setUser(null);
    setSubscription({ tier: 'free', status: 'free', current_period_end: null });
    setError('');
  }, []);

  const recordTermsAcceptance = useCallback(async (termsVersion) => {
    if (!supabase) throw new Error('Account services are unavailable. Please try again later.');
    if (termsVersion !== TERMS_VERSION) throw new Error('The Terms and Conditions version is invalid. Refresh the page and try again.');
    const { error: termsError } = await supabase.rpc('record_terms_acceptance', { p_terms_version: termsVersion });
    if (termsError) throw termsError;
  }, []);

  const refreshAccount = useCallback(async (accessToken, signal) => {
    const identity = sessionIdentity.current;
    const data = await memberRequest('/me', { accessToken, signal });
    // A slow response must never restore the account after sign-out or a session change.
    if (signal?.aborted || sessionIdentity.current !== identity) throw new DOMException('Session changed', 'AbortError');
    if (!identity.id || data?.user?.id !== identity.id) throw new Error('Could not verify your account.');
    setUser(data.user);
    setSubscription(data.subscription || { tier: 'free', status: 'free', current_period_end: null });
    return data.user;
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    let controller;
    const load = async (session, signal) => {
      if (!session?.user?.id) {
        setLoading(false);
        return;
      }
      try {
        await refreshAccount(session.access_token, signal);
        if (!signal.aborted) setError('');
      } catch (e) {
        if (!signal.aborted && e.name !== 'AbortError') {
          const message = e.message || 'Could not load your account. Please sign in again.';
          setError(message);
          notify(message, 'error');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    const { data: { subscription: authSubscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      controller?.abort();
      controller = new AbortController();
      const id = session?.user?.id || null;
      if (id && sessionIdentity.current.id !== id) setLoading(true);
      setSessionIdentity(id);
      void load(session, controller.signal);
    });
    return () => {
      controller?.abort();
      authSubscription.unsubscribe();
    };
  }, [refreshAccount, notify, setSessionIdentity]);

  async function login(email, password) {
    if (!supabase) throw new Error('Set the Supabase URL and public key to connect account services.');
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) throw loginError;
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !data.session?.user?.id) throw new Error('Could not check your session. Try signing in again.');
    setSessionIdentity(data.session.user.id);
    await refreshAccount(data.session.access_token);
    setError('');
  }

  async function loginWithProvider(provider, next, termsVersion) {
    if (!['google', 'apple'].includes(provider)) throw new Error('Choose Google or Apple to continue.');
    if (!supabase) throw new Error('Account services are unavailable. Please use email sign-in for now.');
    if (termsVersion) {
      if (termsVersion !== TERMS_VERSION) throw new Error('The Terms and Conditions version is invalid. Refresh the page and try again.');
      try {
        sessionStorage.setItem('gymify:pending-terms-version', termsVersion);
      } catch {
        throw new Error('Your Terms acceptance could not be saved in this browser. Use email sign-up or enable browser storage and try again.');
      }
    }
    const callback = '/login?oauth=true' + (next ? '&next=' + encodeURIComponent(safeReturnPath(next)) : '');
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: authRedirectUrl(callback),
        ...(provider === 'apple' ? { scopes: 'name email' } : {}),
      },
    });
    if (oauthError) {
      if (termsVersion) sessionStorage.removeItem('gymify:pending-terms-version');
      throw oauthError;
    }
  }

  async function register({ name, email, password, role, next, termsVersion }) {
    if (!supabase) throw new Error('Set the Supabase URL and public key to connect account services.');
    if (termsVersion !== TERMS_VERSION) throw new Error('Accept the current Terms and Conditions before creating your account.');
    const { error: signupError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name, role, terms_version: termsVersion },
        emailRedirectTo: authRedirectUrl('/login'),
      },
    });
    if (signupError) throw signupError;
    saveEmailReturn('verification', safeReturnPath(next));
  }

  async function recoverPassword(email, next) {
    if (!supabase) throw new Error('Set the Supabase URL and public key to connect account services.');
    const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: authRedirectUrl('/reset-password'),
    });
    if (recoveryError) throw recoveryError;
    saveEmailReturn('recovery', safeReturnPath(next));
  }

  async function updatePassword(password) {
    if (!supabase) throw new Error('Set the Supabase URL and public key to connect account services.');
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) throw updateError;
  }

  async function logout() {
    if (!supabase) return;
    const { error: logoutError } = await supabase.auth.signOut();
    if (logoutError) throw logoutError;
    setSessionIdentity(null);
  }

  return <AuthContext.Provider value={{ user, subscription, loading, error, login, loginWithProvider, register, recoverPassword, updatePassword, refreshAccount, recordTermsAcceptance, logout, enabled: memberApiEnabled }}>
    {children}
  </AuthContext.Provider>;
}
