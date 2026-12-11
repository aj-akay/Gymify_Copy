import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const pageNames = {
  '/': 'Find your fit in Naga',
  '/gyms': 'Find a gym',
  '/trainers': 'Find a coach',
  '/trainer/dashboard': 'Trainer dashboard',
  '/gym/dashboard': 'Gym owner dashboard',
  '/saved': 'Saved gyms',
  '/compare': 'Compare gyms and coaches',
  '/plans': 'Plans',
  '/partners': 'Gym partnerships',
  '/login': 'Sign in',
  '/signup': 'Create an account',
  '/welcome': 'Welcome',
  '/onboarding': 'Welcome',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
  '/terms': 'Terms and Conditions',
  '/privacy': 'Privacy Policy',
};

export default function ScrollTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const anchor = hash && document.getElementById(hash.slice(1));
    if (anchor) anchor.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
    const name = pageNames[pathname.replace(/\/$/, '') || '/']
      || (pathname.startsWith('/gyms/') ? 'Gym details'
        : pathname.startsWith('/trainers/') ? 'Coach profile'
        : pathname.startsWith('/admin') ? 'Admin dashboard' : 'Page not found');
    document.title = 'Spotter — ' + name;
  }, [pathname, hash]);
  return null;
}
