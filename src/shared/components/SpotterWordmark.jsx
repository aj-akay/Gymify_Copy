const logoMark = '/spotter-mark.png';

export default function SpotterWordmark({ className = '' }) {
  return <span className={`spotter-wordmark ${className}`.trim()}>
    <img className="spotter-mark" src={logoMark} alt="" />
    <span>Spotter</span>
  </span>;
}
