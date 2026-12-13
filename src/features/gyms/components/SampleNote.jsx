export default function SampleNote({ gyms = [] }) {
  const samples = gyms.filter((gym) => gym.sample);
  if (!samples.length) return null;
  return <p className="sample-note">
    Confirm unverified rates and details directly with the gym.{samples.some((gym) => gym.image) && ' Photos may be illustrative.'}
  </p>;
}
