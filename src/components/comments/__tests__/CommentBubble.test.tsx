import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { CommentBubble } from '@/components/comments/CommentBubble';

test('no comments: a "+" button to start one', () => {
  const onClick = vi.fn();
  render(<CommentBubble count={0} label="Clue 2" onClick={onClick} />);
  const b = screen.getByRole('button', { name: 'Comment on Clue 2' });
  expect(b.textContent).toBe('+');
  fireEvent.click(b);
  expect(onClick).toHaveBeenCalled();
});

test('open comments: shows the count', () => {
  render(<CommentBubble count={3} label="Clue 2" onClick={() => {}} />);
  const b = screen.getByRole('button', { name: '3 open comments on Clue 2' });
  expect(b.textContent).toBe('3');
});

test('singular wording', () => {
  render(<CommentBubble count={1} label="Answer" onClick={() => {}} />);
  expect(screen.getByRole('button', { name: '1 open comment on Answer' })).toBeTruthy();
});
