import { Link } from 'react-router-dom';
import logo from '../assets/brand.png';

export default function Brand() {
  return <Link to="/" className="app-brand" aria-label="Gymify home"><img src={logo} alt="GYMIFY" /></Link>;
}
