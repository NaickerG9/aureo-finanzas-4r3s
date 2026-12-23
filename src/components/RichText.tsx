import { Fragment, type ReactNode } from 'react';

/** Renderiza **negritas** y _cursivas_ sin usar innerHTML. */
export function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).filter((p) => p.length > 0);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('_') && part.endsWith('_')) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Bloque de texto con viñetas "• ", títulos **…** y saltos de línea. */
export function RichBlock({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n');
  return (
    <div className={className ? `rich-block ${className}` : 'rich-block'}>
      {lines.map((line, i) => {
        if (line.trim() === '') return <span key={i} className="rich-block__gap" aria-hidden="true" />;
        if (line.startsWith('• ')) {
          return (
            <div key={i} className="rich-block__bullet">
              <span className="rich-block__dot" aria-hidden="true" />
              <p>{renderInline(line.slice(2))}</p>
            </div>
          );
        }
        if (/^#{1,3} /.test(line)) {
          return <h5 key={i} className="rich-block__heading">{renderInline(line.replace(/^#{1,3} /, ''))}</h5>;
        }
        return <p key={i} className="rich-block__line">{renderInline(line)}</p>;
      })}
    </div>
  );
}
