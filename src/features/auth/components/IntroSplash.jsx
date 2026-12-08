import { useNavigate } from 'react-router-dom';
import SpotterWordmark from '../../../shared/components/SpotterWordmark';
import { useAuth } from '../context/AuthContext';
import { completeOnboarding } from '../onboarding';

export default function IntroSplash() {
  const { demo } = useAuth();
  const navigate = useNavigate();

  function skip() {
    completeOnboarding(demo);
    navigate('/', { replace: true });
  }

  return <div className="intro-splash">
    <SpotterWordmark className="intro-splash-brand" />
    <button className="intro-skip" type="button" onClick={skip}>Skip intro</button>
  </div>;
}
