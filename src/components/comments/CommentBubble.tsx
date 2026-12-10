'use client';

/**
 * Small comment button at the right edge of a clue/field row. Shows the open count, or a "+" that
 * appears when the row (a `group` ancestor) is hovered or focused.
 */
export function CommentBubble({ count, label, onClick }: { count: number; label: string; onClick(): void }) {
  const name = count > 0 ? `${count} open comment${count === 1 ? '' : 's'} on ${label}` : `Comment on ${label}`;
  return (
    <button
      type="button" aria-label={name} title={name} onClick={onClick}
      className={`shrink-0 h-6 min-w-6 px-1.5 rounded-full text-[12px] font-bold leading-none border ${
        count > 0
          ? 'bg-signal border-signal text-white'
          : 'bg-paper border-rule text-ink-faint opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 hover:text-ink'
      }`}
    >{count > 0 ? count : '+'}</button>
  );
}
