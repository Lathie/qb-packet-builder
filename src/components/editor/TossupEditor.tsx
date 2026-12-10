'use client';
import { useEffect } from 'react';
import type { TossupContent, TossupItem } from '@/lib/model/types';
import { RichTextField } from '@/components/RichTextField';
import { ClueList } from './ClueList';
import { AnswerFields } from './AnswerFields';
import { ItemFrame } from './ItemFrame';
import { deleteItem } from './deleteItem';
import { useItemSession } from './useItemSession';

type Props = {
  item: TossupItem;
  number: number;
  otherHolderName: string | null;
  onDraft(id: string, content: TossupContent): void;
  onDeleted(): void;
};

export function TossupEditor({ item, number, otherHolderName, onDraft, onDeleted }: Props) {
  const s = useItemSession<TossupContent>(item);
  const t = s.draft;
  const ro = !s.editable;
  const patch = (p: Partial<TossupContent>) => s.change((c) => ({ ...c, ...p }));

  // The preview follows the local draft as you type.
  useEffect(() => { onDraft(item.id, s.draft); }, [item.id, s.draft, onDraft]);

  return (
    <ItemFrame
      title={`Tossup ${number}`} lock={s.lock} lockLost={s.lockLost} saveState={s.saveState} otherHolderName={otherHolderName}
      onStart={() => { void s.activate(); }} onDone={() => { void s.done(); }} deleteNoun="tossup"
      onDelete={async () => {
        const err = await deleteItem(item.id, s.activate);
        if (!err) onDeleted();
        return err;
      }}
    >
      <div className="grid gap-5">
        <div>
          <span className="field-label">Moderator note (optional, printed in italics)</span>
          <RichTextField label="Moderator note" value={t.moderatorNote} onChange={(v) => patch({ moderatorNote: v })} readOnly={ro} onActivate={s.activate}
            placeholder="e.g. Two answers required." />
        </div>
        <div>
          <span className="field-label">Clues — 0 is hardest; drag or renumber to reorder. Put (*) where power ends.</span>
          <ClueList clues={t.clues} onChange={(clues) => patch({ clues })} readOnly={ro} onActivate={s.activate} />
        </div>
        <AnswerFields idPrefix={item.id} value={t} onChange={patch} readOnly={ro} onActivate={s.activate} />
        <Attribution author={t.author} editor={t.editor} readOnly={ro} onActivate={s.activate} onChange={patch} />
      </div>
    </ItemFrame>
  );
}

export function Attribution({ author, editor, readOnly, onActivate, onChange }: {
  author: string; editor: string; readOnly: boolean; onActivate(): Promise<boolean>; onChange(p: { author?: string; editor?: string }): void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="field-label" htmlFor="author">Written by</label>
        <input id="author" className="input" value={author} readOnly={readOnly} onFocus={() => { void onActivate(); }} onChange={(e) => onChange({ author: e.target.value })} />
      </div>
      <div>
        <label className="field-label" htmlFor="editor">Edited by</label>
        <input id="editor" className="input" value={editor} readOnly={readOnly} onFocus={() => { void onActivate(); }} onChange={(e) => onChange({ editor: e.target.value })} />
      </div>
    </div>
  );
}
