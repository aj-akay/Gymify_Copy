import { MapPin, Dumbbell, Users } from 'lucide-react';
import InquiryForm from '../components/InquiryForm';

const benefits = [
  [MapPin, 'Get listed for free', 'After your external form is completed, Spotter prepares your profile and publishes it when it is ready.'],
  [Dumbbell, 'No gym-owner account needed', 'Share details through the inquiry and external onboarding form; Spotter manages your profile.'],
  [Users, 'Email updates at each stage', 'Spotter will email you when profile setup starts and when your listing is published.'],
];

export default function Partners() {
  return <div className="container discovery-page support-page partner-workspace">
    <div className="partner-layout">
      <div className="support-stack">
        <header className="discovery-heading partner-intro">
          <h1>List your gym on Spotter</h1>
          <p>Start with a free inquiry. Spotter will respond by email and provide the external Google Form. After you complete it, our admins prepare your profile, publish it when ready, and email you updates. No Spotter account or payment is needed.</p>
        </header>
        <ul className="partner-benefits">{benefits.map(([Icon, title, body]) => <li key={title}>
          <Icon size={22} aria-hidden="true" /><div><h2>{title}</h2><p>{body}</p></div>
        </li>)}</ul>
      </div>
      <InquiryForm />
    </div>
  </div>;
}
