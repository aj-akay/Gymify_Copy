import { Link } from 'react-router-dom';
import SpotterWordmark from './SpotterWordmark';

export default function Brand() {
  return <Link to="/" className="app-brand" aria-label="Spotter home"><SpotterWordmark /></Link>;
}
