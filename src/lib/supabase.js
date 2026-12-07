import { createClient } from '@supabase/supabase-js';
// Capture callback metadata before Supabase consumes the URL fragment.
import '../features/auth/authLinks';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabase = !__GYMIFY_DEMO__ && url && anonKey
  ? createClient(url, anonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  })
  : null;
