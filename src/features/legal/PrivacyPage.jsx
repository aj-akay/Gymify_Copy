import privacyDocument from './privacy-policy.md?raw';
import LegalDocumentPage from './LegalDocumentPage';

export default function PrivacyPage() {
  return <LegalDocumentPage document={privacyDocument} title="Privacy Policy" />;
}
