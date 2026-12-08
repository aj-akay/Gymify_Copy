import { MapPin, Dumbbell, Users } from 'lucide-react';
import InquiryForm from '../components/InquiryForm';

const benefits = [
  [MapPin, 'Reach local gym-goers', 'Help people find your gym when they search in Naga City.'],
  [Dumbbell, 'Show what your gym offers', 'Share your equipment, facilities, membership rates, and hours.'],
  [Users, 'Help members choose', 'Give prospective members the information they need before a visit.'],
];

export default function Partners() {
  return <div className="container discovery-page support-page partner-workspace">
    <div className="partner-layout">
      <div className="support-stack">
        <header className="discovery-heading partner-intro">
          <h1>List your gym on Spotter</h1>
          <p>Introduce your gym to people looking for their next place to train in Naga City.</p>
        </header>
        <ul className="partner-benefits">{benefits.map(([Icon, title, body]) => <li key={title}>
          <Icon size={22} aria-hidden="true" /><div><h2>{title}</h2><p>{body}</p></div>
        </li>)}</ul>
      </div>
      <InquiryForm />
    </div>
  </div>;
}
