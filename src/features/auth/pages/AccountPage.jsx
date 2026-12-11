import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { resetDemoOnboarding } from '../onboarding';

const roleLabels = {
  gym_goer: 'Gym-goer',
  trainer: 'Trainer',
  gym_partner: 'Gym partner',
  admin: 'Administrator',
};

export default function AccountPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, demo, demoRoles, selectDemoRole } = useAuth();
  const settings = params.get('tab') === 'settings';

  return <div className="container discovery-page support-page account-hub-page">
    <header className="discovery-heading">
      <div>
        <h1>{settings ? 'Account Settings' : 'Your Profile'}</h1>
        <p>View your Spotter account information and manage sign-in options.</p>
      </div>
    </header>
    <nav className="account-hub-tabs" aria-label="Account sections">
      <Link to="/account" aria-current={!settings ? 'page' : undefined} className={!settings ? 'active' : ''}>Profile</Link>
      <Link to="/account?tab=settings" aria-current={settings ? 'page' : undefined} className={settings ? 'active' : ''}>Account Settings</Link>
    </nav>
    {settings ? <section className="profile-panel account-hub-panel">
      <h2>Sign-in and account</h2>
      <div className="account-setting-row">
        <div>
          <strong>Password</strong>
          <p>Request a password reset using your Spotter account email.</p>
        </div>
        <Link className="button button-secondary" to="/forgot-password">Reset password</Link>
      </div>
      <div className="account-setting-row">
        <div>
          <strong>Terms and Privacy</strong>
          <p>Review the documents that apply to your Spotter account.</p>
        </div>
        <div className="account-setting-links">
          <Link to="/terms">Terms and Conditions</Link>
          <Link to="/privacy">Privacy Policy</Link>
        </div>
      </div>
      {import.meta.env.DEV && demo && <div className="account-demo-settings">
        <h2>Development preview</h2>
        <label>Preview role
          <select value={user?.role || ''} onChange={(event) => selectDemoRole(event.target.value)}>
            <option value="" disabled>Choose a role</option>
            {demoRoles.map(([role, label]) => <option value={role} key={role}>{label}</option>)}
          </select>
        </label>
        <Link to="/welcome">Preview account screens</Link>
        <button type="button" className="text-link" onClick={() => {
          resetDemoOnboarding();
          navigate('/onboarding');
        }}>Reset demo onboarding</button>
      </div>}
    </section> : <section className="profile-panel account-hub-panel">
      <h2>Profile information</h2>
      <dl className="account-hub-details">
        <div><dt>Name</dt><dd>{user?.name || 'Not provided'}</dd></div>
        <div><dt>Email</dt><dd>{user?.email || 'Not available'}</dd></div>
        <div><dt>Account type</dt><dd>{roleLabels[user?.role] || 'Spotter member'}</dd></div>
      </dl>
      {user?.role === 'trainer' && <Link className="button button-secondary" to="/trainer/dashboard">Manage trainer profile</Link>}
      {user?.role === 'gym_partner' && <Link className="button button-secondary" to="/gym/dashboard">Manage gym profiles</Link>}
      <p className="support-footnote">To update your password or review account terms, open Account Settings.</p>
    </section>}
  </div>;
}
