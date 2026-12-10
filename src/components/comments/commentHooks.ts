import type { Anchor } from '@/lib/comments/model';

/** What item editors need to show comment bubbles and highlights. */
export type CommentHooks = {
  openByAnchor(a: Anchor): number;
  onComment(a: Anchor): void;
  highlight: Anchor | null;
};
