'use client';
import { useEffect } from 'react';
import type { NoteContent, NoteItem } from '@/lib/model/types';
import { RichTextField } from '@/components/RichTextField';
import { ItemFrame } from './ItemFrame';
import { deleteItem } from './deleteItem';
import { useItemSession } from './useItemSession';

type Props = {
  item: NoteItem;
  otherHolderName: string | null;
  onDraft(id: string, content: NoteContent): void;
  onDeleted(): void;
};

export function NoteEditor({ item, otherHolderName, onDraft, onDeleted }: Props) {
  const s = useItemSession<NoteContent>(item);
  useEffect(() => { onDraft(item.id, s.draft); }, [item.id, s.draft, onDraft]);
  return (
    <ItemFrame
      title="Note" lock={s.lock} lockLost={s.lockLost} saveState={s.saveState} otherHolderName={otherHolderName}
      onStart={() => { void s.activate(); }} onDone={() => { void s.done(); }} deleteNoun="note"
      onDelete={async () => {
        const err = await deleteItem(item.id, s.activate);
        if (!err) onDeleted();
        return err;
      }}
    >
      <span className="field-label">Printed between questions after a line, without a number</span>
      <RichTextField label="Note text" value={s.draft.text} onChange={(text) => s.change({ text })} readOnly={!s.editable} onActivate={s.activate}
        placeholder="Note to players: these next questions are…" />
    </ItemFrame>
  );
}
