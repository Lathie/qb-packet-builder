'use client';
import { useEffect } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { BonusContent, BonusDifficulty, BonusItem, BonusPart } from '@/lib/model/types';
import { newBonusPart } from '@/lib/model/factories';
import { RichTextField } from '@/components/RichTextField';
import { AnswerFields } from './AnswerFields';
import { ItemFrame } from './ItemFrame';
import { Attribution } from './TossupEditor';
import { deleteItem } from './deleteItem';
import { useItemSession } from './useItemSession';
import { CommentBubble } from '@/components/comments/CommentBubble';
import type { CommentHooks } from '@/components/comments/commentHooks';
import { sameAnchor } from '@/lib/comments/model';

type Props = {
  item: BonusItem;
  number: number;
  otherHolderName: string | null;
  onDraft(id: string, content: BonusContent): void;
  onDeleted(): void;
  comments?: CommentHooks;
};

const LEADIN = { kind: 'leadin' as const, id: null };

export function BonusEditor({ item, number, otherHolderName, onDraft, onDeleted, comments }: Props) {
  const s = useItemSession<BonusContent>(item);
  const b = s.draft;
  const ro = !s.editable;
  const patch = (p: Partial<BonusContent>) => s.change((c) => ({ ...c, ...p }));
  const patchPart = (id: string, p: Partial<BonusPart>) => s.change((c) => ({ ...c, parts: c.parts.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => { onDraft(item.id, s.draft); }, [item.id, s.draft, onDraft]);

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    s.change((c) => {
      const ids = c.parts.map((p) => p.id);
      const order = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over!.id)));
      return { ...c, parts: order.map((id) => c.parts.find((p) => p.id === id)!) };
    });
  }

  const nextDifficulty = (): BonusDifficulty => (['e', 'm', 'h'] as const)[Math.min(b.parts.length, 2)];

  return (
    <ItemFrame
      title={`Bonus ${number}`} lock={s.lock} lockLost={s.lockLost} saveState={s.saveState} otherHolderName={otherHolderName}
      onStart={() => { void s.activate(); }} onDone={() => { void s.done(); }} deleteNoun="bonus"
      onDelete={async () => {
        const err = await deleteItem(item.id, s.activate);
        if (!err) onDeleted();
        return err;
      }}
    >
      <div className="grid gap-5">
        <div>
          <span className="field-label">Moderator note (optional, printed in italics)</span>
          <RichTextField label="Moderator note" value={b.moderatorNote} onChange={(v) => patch({ moderatorNote: v })} readOnly={ro} onActivate={s.activate} />
        </div>
        <div className={`group rounded-md ${sameAnchor(comments?.highlight ?? null, LEADIN) ? 'bg-signal-soft ring-2 ring-signal ring-offset-4 ring-offset-desk' : ''}`}>
          <div className="flex items-end justify-between gap-2">
            <span className="field-label">Lead-in</span>
            {comments && <CommentBubble count={comments.openByAnchor(LEADIN)} label="Lead-in" onClick={() => comments.onComment(LEADIN)} />}
          </div>
          <RichTextField label="Lead-in" value={b.leadin} onChange={(v) => patch({ leadin: v })} readOnly={ro} onActivate={s.activate}
            placeholder="Lead-in text. For 10 points each:" />
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => { void s.activate(); }} onDragEnd={onDragEnd}>
          <SortableContext items={b.parts.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <ol className="grid gap-4" aria-label="Bonus parts">
              {b.parts.map((part, i) => (
                <PartRow key={part.id} part={part} index={i} readOnly={ro} onActivate={s.activate} comments={comments}
                  onChange={(p) => patchPart(part.id, p)}
                  onDelete={() => s.change((c) => ({ ...c, parts: c.parts.filter((x) => x.id !== part.id) }))} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        <div>
          <button type="button" className="btn btn-quiet text-[13px]" disabled={ro}
            onClick={() => s.change((c) => ({ ...c, parts: [...c.parts, newBonusPart(nextDifficulty())] }))}>+ Part</button>
        </div>

        <Attribution author={b.author} editor={b.editor} readOnly={ro} onActivate={s.activate} onChange={patch} />
      </div>
    </ItemFrame>
  );
}

function PartRow({ part, index, readOnly, onActivate, onChange, onDelete, comments }: {
  part: BonusPart; index: number; readOnly: boolean; onActivate(): Promise<boolean>; comments?: CommentHooks;
  onChange(p: Partial<BonusPart>): void; onDelete(): void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: part.id, disabled: readOnly });
  const anchor = { kind: 'part' as const, id: part.id };
  const lit = sameAnchor(comments?.highlight ?? null, anchor);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group rounded-lg border p-3 ${lit ? 'bg-signal-soft border-signal' : 'bg-panel border-rule'} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}>
      <div className="flex items-center gap-2 mb-2">
        <button type="button" {...attributes} {...listeners} disabled={readOnly} aria-label={`Drag part ${index + 1} to reorder`} title="Drag to reorder"
          className="h-7 w-5 cursor-grab text-ink-faint hover:text-ink disabled:cursor-default disabled:opacity-40 select-none">⋮⋮</button>
        <span className="font-bold text-sm mr-2">Part {index + 1}</span>
        <label className="text-sm text-ink-soft flex items-center gap-1">Points
          <input className="input !w-14 !py-1 text-center tabular-nums" inputMode="numeric" value={part.value} readOnly={readOnly}
            onFocus={() => { void onActivate(); }}
            onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 0) onChange({ value: n }); }} />
        </label>
        <label className="text-sm text-ink-soft flex items-center gap-1">Difficulty
          <select className="input !w-auto !py-1" value={part.difficulty} disabled={readOnly}
            onFocus={() => { void onActivate(); }} onChange={(e) => onChange({ difficulty: e.target.value as BonusDifficulty })}>
            <option value="e">Easy (e)</option>
            <option value="m">Medium (m)</option>
            <option value="h">Hard (h)</option>
          </select>
        </label>
        <button type="button" className="btn btn-quiet btn-danger ml-auto text-[13px]" disabled={readOnly} onClick={onDelete}>Remove part</button>
        {comments && <CommentBubble count={comments.openByAnchor(anchor)} label={`Part ${index + 1}`} onClick={() => comments.onComment(anchor)} />}
      </div>
      <div className="grid gap-2">
        <RichTextField label={`Part ${index + 1} text`} value={part.text} onChange={(v) => onChange({ text: v })} readOnly={readOnly} onActivate={onActivate} />
        <AnswerFields idPrefix={part.id} value={part} onChange={onChange} readOnly={readOnly} onActivate={onActivate} />
      </div>
    </li>
  );
}
