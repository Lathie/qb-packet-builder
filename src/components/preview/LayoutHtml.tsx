import type { CSSProperties } from 'react';
import type { Paragraph, Run } from '@/lib/model/types';
import { mergeRuns, type PacketLayout } from '@/lib/render/layout';

function runStyle(r: Run): CSSProperties {
  const s: CSSProperties = {};
  if (r.bold) s.fontWeight = 'bold';
  if (r.italic) s.fontStyle = 'italic';
  if (r.underline) s.textDecoration = 'underline';
  if (r.gray) s.color = '#888';
  return s;
}

/** Paragraphs of styled runs, set like the printed packet. */
export function ParagraphsHtml({ paragraphs }: { paragraphs: Paragraph[] }) {
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} className="m-0">
          {mergeRuns(p).map((r, j) => <span key={j} style={runStyle(r)}>{r.text}</span>)}
        </p>
      ))}
    </>
  );
}

/** One sheet of paper with the whole packet. */
export function LayoutHtml({ layout }: { layout: PacketLayout }) {
  return (
    <div className="qb-text text-[15px] leading-[1.35]">
      {layout.map((b, i) => {
        switch (b.type) {
          case 'header':
            return <div key={i} className="font-bold mb-5">{b.lines.map((l, k) => <div key={k}>{l}</div>)}</div>;
          case 'heading':
            return <div key={i} className="font-bold mb-3">{b.text}</div>;
          case 'pageBreak':
            return <hr key={i} className="my-8 border-0 border-t-2 border-dashed border-rule" aria-label="Page break" />;
          case 'item':
            return (
              <div key={i} className="mb-5">
                {b.kind === 'note' && <hr className="w-1/2 mb-4 border-0 border-t border-ink" />}
                <ParagraphsHtml paragraphs={b.paragraphs} />
              </div>
            );
        }
      })}
    </div>
  );
}
