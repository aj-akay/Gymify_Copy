import { MapPin, Dumbbell, Users } from 'lucide-react';
import InquiryForm from '../components/InquiryForm';

const benefits = [
  [MapPin, 'Explore a local listing', 'A paid Better or Best plan is required before Spotter builds and publishes a real gym profile.'],
  [Dumbbell, 'No gym-owner account needed', 'Share details through the inquiry and external onboarding form; Spotter manages your profile.'],
  [Users, 'Browse and ask for free', 'Browsing Spotter and sending a gym partnership inquiry do not require payment.'],
];

export default function Partners() {
  return <div className="container discovery-page support-page partner-workspace">
    <div className="partner-layout">
      <div className="support-stack">
        <header className="discovery-heading partner-intro">
          <h1>List your gym on Spotter</h1>
          <p>Start with a free inquiry. After the external onboarding form, choose Better or Best; Spotter verifies payment and builds your listing. No Spotter account is needed.</p>
        </header>
        <ul className="partner-benefits">{benefits.map(([Icon, title, body]) => <li key={title}>
          <Icon size={22} aria-hidden="true" /><div><h2>{title}</h2><p>{body}</p></div>
        </li>)}</ul>
      </div>
      <InquiryForm />
    </div>
  </div>;
}
