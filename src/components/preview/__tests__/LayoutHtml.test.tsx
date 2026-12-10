import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import { LayoutHtml, ParagraphsHtml } from '@/components/preview/LayoutHtml';
import type { Paragraph } from '@/lib/model/types';

const para: Paragraph = [
  { text: '1. ', bold: true }, { text: 'Hello (*)', bold: true }, { text: ' world ' }, { text: 'cow', gray: true },
];

test('power text is bold and the rest is not', () => {
  const { container } = render(<ParagraphsHtml paragraphs={[para]} />);
  const spans = Array.from(container.querySelectorAll('span'));
  const bold = spans.filter((s) => s.style.fontWeight === 'bold').map((s) => s.textContent).join('');
  expect(bold).toBe('1. Hello (*)');
  expect(container.textContent).toBe('1. Hello (*) world cow');
});

test('gray run is #888', () => {
  const { container } = render(<ParagraphsHtml paragraphs={[para]} />);
  const gray = Array.from(container.querySelectorAll('span')).find((s) => s.textContent === 'cow')!;
  expect(gray.style.color).toBe('rgb(136, 136, 136)');
});

test('italic and underline styles', () => {
  const { container } = render(<ParagraphsHtml paragraphs={[[{ text: 'T', italic: true, underline: true }]]} />);
  const s = container.querySelector('span')!;
  expect(s.style.fontStyle).toBe('italic');
  expect(s.style.textDecoration).toBe('underline');
});

test('LayoutHtml renders header, headings, rule for notes and page breaks', () => {
  const { container, getByText } = render(<LayoutHtml layout={[
    { type: 'header', lines: ['2026 PACE NSC', 'All-Star Game'] },
    { type: 'heading', text: 'Tossups' },
    { type: 'item', itemId: 'n', kind: 'note', paragraphs: [[{ text: 'Note to players' }]] },
    { type: 'pageBreak' },
  ]} />);
  expect(getByText('All-Star Game')).toBeTruthy();
  expect(getByText('Tossups')).toBeTruthy();
  expect(container.querySelectorAll('hr').length).toBeGreaterThanOrEqual(1);
});
