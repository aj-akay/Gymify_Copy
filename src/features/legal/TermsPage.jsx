import termsDocument from './terms-of-use.md?raw';
import LegalDocumentPage from './LegalDocumentPage';

export default function TermsPage() {
  return <LegalDocumentPage document={termsDocument} title="Terms and Conditions" />;
}
