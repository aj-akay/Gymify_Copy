import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SpotterWordmark from '../../shared/components/SpotterWordmark';

function renderInline(text, keyPrefix) {
  const tokenPattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https:\/\/[^)]+\)|https:\/\/\S+)/g;
  const parts = text.split(tokenPattern).filter(Boolean);

  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    const markdownLink = part.match(/^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/);
    if (markdownLink) {
      return <a key={key} href={markdownLink[2]} target="_blank" rel="noreferrer">{markdownLink[1]}</a>;
    }
    if (part.startsWith('https://')) {
      return <a key={key} href={part} target="_blank" rel="noreferrer">{part}</a>;
    }
    return part;
  });
}

function renderDocument(markdown) {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];

  for (let index = 0; index < lines.length;) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const Heading = `h${heading[1].length}`;
      blocks.push(<Heading key={`heading-${index}`}>{renderInline(heading[2], `heading-${index}`)}</Heading>);
      index += 1;
      continue;
    }

    if (/^-{3,}$/.test(line)) {
      blocks.push(<hr key={`rule-${index}`} />);
      index += 1;
      continue;
    }

    const listMatch = line.match(/^(-|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const ordered = /^\d+\./.test(listMatch[1]);
      const items = [];
      while (index < lines.length) {
        const item = lines[index].trim().match(/^(-|\d+\.)\s+(.+)$/);
        if (!item || /^\d+\./.test(item[1]) !== ordered) break;
        items.push(<li key={`item-${index}`}>{renderInline(item[2], `item-${index}`)}</li>);
        index += 1;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={`list-${index}`}>{items}</List>);
      continue;
    }

    blocks.push(<p key={`paragraph-${index}`}>{renderInline(line, `paragraph-${index}`)}</p>);
    index += 1;
  }

  return blocks;
}

export default function LegalDocumentPage({ document, title }) {
  const [searchParams] = useSearchParams();
  const backTo = searchParams.get('from') === 'signup' ? '/signup' : '/';

  return <div className="legal-layout">
    <a className="skip" href="#legal-document">Skip to document</a>
    <header className="legal-header">
      <Link to="/" className="legal-brand" aria-label="Spotter homepage"><SpotterWordmark /></Link>
      <Link className="button button-secondary legal-back-link" to={backTo}>
        <ArrowLeft size={17} aria-hidden="true" />
        Back to Spotter
      </Link>
    </header>
    <div className="legal-main">
      <article className="legal-document" id="legal-document" aria-label={title}>
        {renderDocument(document)}
      </article>
      <div className="legal-bottom-actions">
        <Link className="button button-secondary legal-back-link" to={backTo}>
          <ArrowLeft size={17} aria-hidden="true" />
          Back to Spotter
        </Link>
      </div>
    </div>
  </div>;
}
