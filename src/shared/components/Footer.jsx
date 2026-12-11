import { Link } from 'react-router-dom';

export default function Footer() {
  return <footer className="site-footer"><div className="container footer-bottom">
    <span>© {new Date().getFullYear()} Spotter. Built for your next chapter.</span>
    <span>Gym and coach discovery in Naga City</span>
    <nav className="footer-legal-links" aria-label="Legal">
      <Link to="/terms">Terms and Conditions</Link>
      <Link to="/privacy">Privacy Policy</Link>
    </nav>
  </div></footer>;
}
