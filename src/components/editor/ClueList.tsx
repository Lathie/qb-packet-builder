'use client';
import { useEffect, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Clue } from '@/lib/model/types';
import { newClue } from '@/lib/model/factories';
import { renumberInOrder, sortClues } from '@/lib/render/clues';
import { RichTextField } from '@/components/RichTextField';
import { CommentBubble } from '@/components/comments/CommentBubble';
import type { CommentHooks } from '@/components/comments/commentHooks';
import { sameAnchor } from '@/lib/comments/model';

type Props = {
  clues: Clue[];
  onChange(clues: Clue[]): void;
  readOnly: boolean;
  onActivate(): Promise<boolean>;
  comments?: CommentHooks;
};

export function ClueList({ clues, onChange, readOnly, onActivate, comments }: Props) {
  const sorted = sortClues(clues);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = sorted.map((c) => c.id);
    const moved = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    onChange(renumberInOrder(clues, moved));
  }

  const update = (id: string, patch: Partial<Clue>) => onChange(clues.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const maxDifficulty = clues.reduce((m, c) => Math.max(m, c.difficulty), -1);

  return (
    <div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => { void onActivate(); }} onDragEnd={onDragEnd}>
        <SortableContext items={sorted.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <ol className="grid gap-1.5" aria-label="Clues, hardest first">
            {sorted.map((c, i) => (
              <ClueRow key={c.id} clue={c} index={i} readOnly={readOnly} onActivate={onActivate} canDelete={clues.length > 1} comments={comments}
                onText={(text) => update(c.id, { text })}
                onDifficulty={(difficulty) => update(c.id, { difficulty })}
                onDelete={() => onChange(clues.filter((x) => x.id !== c.id))} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <button type="button" className="btn btn-quiet mt-1.5 text-[13px]" disabled={readOnly}
        onClick={() => onChange([...clues, newClue(maxDifficulty + 1)])}>+ Clue</button>
    </div>
  );
}

function ClueRow({ clue, index, readOnly, onActivate, canDelete, onText, onDifficulty, onDelete, comments }: {
  clue: Clue; index: number; readOnly: boolean; onActivate(): Promise<boolean>; canDelete: boolean; comments?: CommentHooks;
  onText(t: Clue['text']): void; onDifficulty(d: number): void; onDelete(): void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: clue.id, disabled: readOnly });
  const anchor = { kind: 'clue' as const, id: clue.id };
  const lit = sameAnchor(comments?.highlight ?? null, anchor);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-start gap-1.5 rounded-md ${lit ? 'bg-signal-soft ring-2 ring-signal ring-offset-2 ring-offset-desk' : ''} ${isDragging ? 'relative z-10 shadow-lg bg-paper' : ''}`}>
      <button type="button" {...attributes} {...listeners} disabled={readOnly}
        aria-label={`Drag clue ${index + 1} to reorder`} title="Drag to reorder"
        className="mt-1 h-7 w-5 shrink-0 cursor-grab text-ink-faint hover:text-ink disabled:cursor-default disabled:opacity-40 select-none">⋮⋮</button>
      <DifficultyInput value={clue.difficulty} readOnly={readOnly} onActivate={onActivate} onCommit={onDifficulty} label={`Difficulty of clue ${index + 1}`} />
      <RichTextField className="flex-1 min-w-0" label={`Clue ${index + 1}`} value={clue.text} onChange={onText} readOnly={readOnly} onActivate={onActivate}
        showPowerButton placeholder={index === 0 ? 'Hardest clue first' : undefined} />
      {canDelete && (
        <button type="button" onClick={onDelete} disabled={readOnly} aria-label={`Delete clue ${index + 1}`} title="Delete clue"
          className="mt-1 h-7 w-6 shrink-0 text-ink-faint hover:text-buzz disabled:opacity-40">×</button>
      )}
      {comments && (
        <span className="mt-1.5"><CommentBubble count={comments.openByAnchor(anchor)} label={`Clue ${index + 1}`} onClick={() => comments.onComment(anchor)} /></span>
      )}
    </li>
  );
}

/** Commits on blur / Enter so the list doesn't jump while you type. */
function DifficultyInput({ value, readOnly, onActivate, onCommit, label }: {
  value: number; readOnly: boolean; onActivate(): Promise<boolean>; onCommit(n: number): void; label: string;
}) {
  const [text, setText] = useState(String(value));
  // eslint-disable-next-line react-hooks/set-state-in-effect -- follow outside renumbering
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n) && n >= 0) { if (n !== value) onCommit(n); }
    else setText(String(value));
  };
  return (
    <input
      aria-label={label} title="Difficulty: 0 is hardest; lower numbers print first"
      inputMode="decimal" className="input !w-12 !px-1 text-center tabular-nums font-bold h-[34px] shrink-0"
      value={text} readOnly={readOnly}
      onFocus={() => { void onActivate(); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}
