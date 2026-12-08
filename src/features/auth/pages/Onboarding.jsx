import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SpotterWordmark from '../../../shared/components/SpotterWordmark';
import coachImage from '../assets/intro-coach.png';
import gymImage from '../assets/intro-gym.png';
import compareImage from '../assets/intro-compare.png';
import { useAuth } from '../context/AuthContext';
import { completeOnboarding } from '../onboarding';
import IntroSplash from '../components/IntroSplash';
import '../account.css';

const steps = [
  { title: 'Train with the right coach.', description: 'Find expert guidance tailored to your goals.', image: coachImage, name: 'coach' },
  { title: 'Discover local gyms.', description: 'Explore spaces near your location.', image: gymImage, name: 'gym' },
  { title: 'Compare and decide.', description: 'Filter gyms and coaches by your budget and fit.', image: compareImage, name: 'compare' },
];

export default function Onboarding() {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const heading = useRef(null);
  const { demo } = useAuth();
  const navigate = useNavigate();
  const current = steps[index];
  const lastStep = index === steps.length - 1;

  useEffect(() => {
    if (index > 0) heading.current?.focus({ preventScroll: true });
  }, [index]);

  function finish(path) {
    completeOnboarding(demo);
    navigate(path, { replace: true });
  }

  return <section className={'intro-view intro-' + current.name} aria-label="Introduction to Spotter">
    <img key={current.image} className="intro-photo" src={current.image} alt=""
      onLoad={() => setReady(true)} onError={() => setReady(true)} />
    <div className="intro-shade" />
    {import.meta.env.DEV && demo && <p className="account-demo-label">Development demo</p>}
    {ready ? <>
      <SpotterWordmark className="intro-brand" />
      <div className="intro-content">
        <h1 tabIndex={-1} ref={heading}>{current.title}</h1>
        <p>{current.description}</p>
        <div className="intro-progress" role="img" aria-label={'Step ' + (index + 1) + ' of ' + steps.length}>
          {steps.map((step, position) => <span key={step.name} className={position === index ? 'current' : undefined} />)}
        </div>
        <button className="intro-next" type="button" onClick={() => lastStep ? finish('/welcome') : setIndex(index + 1)}>
          {lastStep ? 'Get started' : 'Next'}
        </button>
        <button className="intro-skip" type="button" onClick={() => finish('/')}>Skip intro</button>
      </div>
    </> : <IntroSplash />}
  </section>;
}
