// @vitest-environment node
import path from 'node:path';
import { expect, test } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { PacketPdf, registerFonts } from '@/lib/pdf/PacketPdf';
import type { PacketLayout } from '@/lib/render/layout';

const layout: PacketLayout = [
  { type: 'header', lines: ['2026 PACE NSC', 'All-Star Game'] },
  { type: 'heading', text: 'Tossups' },
  { type: 'item', itemId: 'a', kind: 'tossup', paragraphs: [
    [{ text: '3. ', bold: true }, { text: 'A song in Zhōngwén (*)', bold: true }, { text: ' by Mehmet Ali Ağca — “quotes” ' }, { text: 'Fedora', italic: true }],
    [{ text: 'ANSWER: ' }, { text: 'Chinese', bold: true, underline: true }, { text: ' (rhymes with “cow”)', gray: true }],
    [{ text: '<Forrest Weintraub>' }],
  ] },
  { type: 'item', itemId: 'n', kind: 'note', paragraphs: [[{ text: 'Note to players.' }]] },
  { type: 'pageBreak' },
  { type: 'heading', text: 'Bonuses' },
];

test('renders a PDF with the embedded Tinos fonts', async () => {
  registerFonts(path.resolve(__dirname, '../../../../public/fonts'));
  const buf = await renderToBuffer(<PacketPdf layout={layout} />);
  expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  const raw = buf.toString('latin1');
  expect(raw).toMatch(/Tinos/);
  // Regular, bold, italic all used → at least three embedded font programs.
  expect((raw.match(/\/FontFile2/g) ?? []).length).toBeGreaterThanOrEqual(3);
  // The page break produced a second page.
  expect((raw.match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
}, 30000);
