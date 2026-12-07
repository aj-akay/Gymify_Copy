import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const dismiss = useCallback(() => {
    setToast(null);
    setHovered(false);
    setFocused(false);
  }, []);

  const notify = useCallback((message, type = 'success') => {
    if (message) setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast || hovered || focused) return;
    const timer = window.setTimeout(dismiss, toast.type === 'error' ? 8000 : 5500);
    return () => window.clearTimeout(timer);
  }, [toast, hovered, focused, dismiss]);

  const Icon = toast?.type === 'error' ? AlertCircle : toast?.type === 'info' ? Info : CheckCircle2;
  return <ToastContext.Provider value={notify}>
    {children}
    {toast && <div className={'toast toast-' + toast.type}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <Icon size={20} aria-hidden="true" />
      <p role={toast.type === 'error' ? 'alert' : 'status'} aria-atomic="true">{toast.message}</p>
      <button type="button" aria-label="Dismiss notification" onClick={dismiss}><X size={18} aria-hidden="true" /></button>
    </div>}
  </ToastContext.Provider>;
}
