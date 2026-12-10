import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('@/lib/comments/actions', async (orig) => ({
  ...(await orig<typeof import('@/lib/comments/actions')>()),
  addComment: vi.fn(), replyTo: vi.fn(), editComment: vi.fn(), deleteComment: vi.fn(), setResolved: vi.fn(),
}));
vi.mock('@/lib/supabase/browser', () => ({ supabaseBrowser: () => ({}) }));

import { CommentsPanel } from '@/components/comments/CommentsPanel';
import type { Comment } from '@/lib/comments/model';
import type { PacketItem } from '@/lib/model/types';
import { emptyTossup } from '@/lib/model/factories';
import { fromPlain } from '@/lib/render/richtext';

const item: PacketItem = {
  id: 't', packetId: 'p', section: 'tossups', position: 1, updatedAt: '', updatedBy: null, kind: 'tossup',
  content: { ...emptyTossup('A'), clues: [
    { id: 'c1', difficulty: 0, text: fromPlain('First.') },
    { id: 'c2', difficulty: 1, text: fromPlain('Second printed clue.') },
  ] },
};
const base = { packetId: 'p', itemId: 't', parentId: null, editedAt: null, resolvedAt: null, resolvedBy: null };
const comments: Comment[] = [
  { ...base, id: 'a', anchor: { kind: 'clue', id: 'c2' }, quote: 'Second printed clue.', body: 'Too easy?', authorId: 'me', createdAt: '2026-12-10T10:00:00Z' },
  { ...base, id: 'b', anchor: { kind: 'question', id: null }, quote: '', body: 'Accept Slough Trading Estate?', authorId: 'other', createdAt: '2026-12-10T10:01:00Z' },
  { ...base, id: 'c', anchor: { kind: 'answer', id: null }, quote: '', body: 'Done thing', authorId: 'other', createdAt: '2026-12-10T10:02:00Z', resolvedAt: 'r', resolvedBy: 'me' },
];
const profiles = new Map([['me', { displayName: 'Alice', username: 'alice' }], ['other', { displayName: 'Bob', username: 'bob' }]]);

function setup() {
  return render(<CommentsPanel item={item} comments={comments} profiles={profiles} meId="me" composeAnchor={null} onComposeDone={() => {}} onHighlight={() => {}} />);
}

describe('CommentsPanel', () => {
  test('shows the anchor label and quote', () => {
    setup();
    expect(screen.getByText('Clue 2')).toBeTruthy();
    expect(screen.getByText('Second printed clue.')).toBeTruthy();
  });

  test('resolved threads are hidden until expanded', () => {
    setup();
    expect(screen.queryByText('Done thing')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show resolved (1)' }));
    expect(screen.getByText('Done thing')).toBeTruthy();
    expect(screen.getByText(/Resolved by Alice/)).toBeTruthy();
  });

  test('edit and delete only on my comments', () => {
    setup();
    const mine = screen.getByText('Too easy?').closest('article')!;
    const theirs = screen.getByText('Accept Slough Trading Estate?').closest('article')!;
    expect(within(mine).queryByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(within(mine).queryByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(within(theirs).queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(within(theirs).queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(within(theirs).getByRole('button', { name: 'Resolve' })).toBeTruthy();
  });

  test('post is disabled for blank text', () => {
    setup();
    const box = screen.getByRole('textbox', { name: 'Comment on the question' });
    fireEvent.change(box, { target: { value: '   ' } });
    expect((screen.getByRole('button', { name: 'Post' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: 'Looks good' } });
    expect((screen.getByRole('button', { name: 'Post' }) as HTMLButtonElement).disabled).toBe(false);
  });

  test('unposted text does not carry over to another question', () => {
    const { rerender } = setup();
    fireEvent.change(screen.getByRole('textbox', { name: 'Comment on the question' }), { target: { value: 'Draft for Q1' } });
    const other: PacketItem = { ...item, id: 't2' };
    rerender(<CommentsPanel item={other} comments={comments} profiles={profiles} meId="me" composeAnchor={null} onComposeDone={() => {}} onHighlight={() => {}} />);
    expect((screen.getByRole('textbox', { name: 'Comment on the question' }) as HTMLTextAreaElement).value).toBe('');
  });

  test('nothing selected', () => {
    render(<CommentsPanel item={null} comments={[]} profiles={profiles} meId="me" composeAnchor={null} onComposeDone={() => {}} onHighlight={() => {}} />);
    expect(screen.getByText('Pick a question to see its comments.')).toBeTruthy();
  });
});
