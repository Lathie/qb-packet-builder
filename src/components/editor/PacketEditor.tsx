'use client';
import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { addItem, usePacket } from '@/lib/data/usePacket';
import { useNow } from '@/lib/hooks/useNow';
import { emptyBonus, emptyNote, emptyTossup } from '@/lib/model/factories';
import type { PacketItem, Section } from '@/lib/model/types';
import { itemNumbers, layoutItem, layoutPacket } from '@/lib/render/layout';
import { LayoutHtml, ParagraphsHtml } from '@/components/preview/LayoutHtml';
import { Modal } from '@/components/AccountMenu';
import { itemKey, lockHolder, packetKey } from '@/lib/locks/lockState';
import { FormattingProvider } from '@/components/RichTextField';
import { useLock } from '@/lib/locks/useLock';
import { computeMove, moveOptimistically, persistMove } from '@/lib/data/reorder';
import { ItemList } from './ItemList';
import { TossupEditor } from './TossupEditor';
import { BonusEditor } from './BonusEditor';
import { NoteEditor } from './NoteEditor';
import { HeaderEditor } from './HeaderEditor';
import { ExportDialog } from './ExportDialog';
import { CommentsPanel } from '@/components/comments/CommentsPanel';
import { useComments } from '@/lib/comments/useComments';
import { openCounts, sameAnchor, type Anchor } from '@/lib/comments/model';
import type { CommentHooks } from '@/components/comments/commentHooks';

export type MeLite = { id: string; displayName: string };

export function PacketEditor({ packetId, me }: { packetId: string; me: MeLite }) {
  const data = usePacket(packetId);
  const now = useNow();
  const [selectedId, setSelectedId] = useState<string | 'header' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const { comments, error: commentsError } = useComments(packetId);
  // Right pane: which tab (kept while moving between questions), what to highlight, and a pending comment anchor.
  const [rightTab, setRightTab] = useState<'preview' | 'comments'>('preview');
  const [highlight, setHighlight] = useState<Anchor | null>(null);
  const [composeAnchor, setComposeAnchor] = useState<Anchor | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const select = useCallback((id: string | 'header') => { setSelectedId(id); setComposeAnchor(null); setHighlight(null); }, []);
  const onComment = useCallback((a: Anchor) => {
    setComposeAnchor(a);
    setRightTab('comments');
    if (window.innerWidth < 1280) setCommentsOpen(true);
  }, []);
  // The selected item's unsaved local content, for the live preview.
  const [draft, setDraft] = useState<{ id: string; content: unknown } | null>(null);
  const onDraft = useCallback((id: string, content: unknown) => setDraft({ id, content }), []);
  const packetLock = useLock(packetKey(packetId), packetId);
  // If I already hold the packet lock (header editor open), a drag must not release it afterwards.
  const keepPacketLock = useRef(false);

  if (data.loading) return <p className="p-6 text-ink-soft">Loading packet…</p>;
  if (!data.packet) return <p className="p-6">{data.error} <Link className="underline" href="/">Back to packets</Link></p>;

  async function onAdd(kind: PacketItem['kind'], section: Section) {
    setError(null);
    const content = kind === 'tossup' ? emptyTossup(me.displayName) : kind === 'bonus' ? emptyBonus(me.displayName) : emptyNote();
    try {
      setSelectedId(await addItem(packetId, kind, section, content));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onDragStart(): Promise<boolean> {
    keepPacketLock.current = selectedId === 'header' && lockHolder(data.locks, packetKey(packetId), Date.now()) === me.id;
    if (keepPacketLock.current) return true;
    const ok = await packetLock.acquire();
    if (!ok) setError('Someone else is rearranging this packet right now.');
    return ok;
  }

  async function onMove(activeId: string, overId: string | null) {
    const moves = overId ? computeMove(data.items, activeId, overId) : null;
    try {
      if (!moves) {
        if (overId && overId !== activeId) setError('Tossups stay in the Tossups section and bonuses in Bonuses. Notes can go in either.');
        return;
      }
      setError(null);
      await moveOptimistically(data.items, moves, data.setItems, (m) => persistMove(packetId, m));
    } catch (e) {
      setError(`Couldn’t move it: ${(e as Error).message}`);
    } finally {
      if (!keepPacketLock.current) await packetLock.release();
    }
  }

  const selected = data.items.find((i) => i.id === selectedId) ?? null;
  const counts = openCounts(comments);
  const commentHooks: CommentHooks = {
    openByAnchor: (a) => comments.filter((c) => c.itemId === selectedId && !c.parentId && !c.resolvedAt && sameAnchor(c.anchor, a)).length,
    onComment,
    highlight,
  };
  // Preview the selected item from its local draft, so it updates as you type.
  const live = selected && draft?.id === selected.id ? ({ ...selected, content: draft.content } as PacketItem) : selected;
  const liveItems = live ? data.items.map((i) => (i.id === live.id ? live : i)) : data.items;
  const preview = live
    ? <ParagraphsHtml paragraphs={layoutItem(live, liveItems, data.packet.showBonusDifficulty)} />
    : <LayoutHtml layout={layoutPacket(data.packet, liveItems)} />;
  const nums = itemNumbers(data.items);
  const nameOf = (userId: string | null) => (userId && userId !== me.id ? data.profiles.get(userId)?.displayName ?? 'Someone' : null);
  const otherHolder = (key: string) => nameOf(lockHolder(data.locks, key, now));

  function editorFor(item: PacketItem) {
    const common = { number: nums.get(item.id) ?? 0, otherHolderName: otherHolder(itemKey(item.id)), onDeleted: () => setSelectedId(null) };
    switch (item.kind) {
      case 'tossup': return <TossupEditor key={item.id} item={item} {...common} onDraft={onDraft} comments={commentHooks} />;
      case 'bonus': return <BonusEditor key={item.id} item={item} {...common} onDraft={onDraft} comments={commentHooks} />;
      case 'note': return <NoteEditor key={item.id} item={item} otherHolderName={common.otherHolderName} onDeleted={common.onDeleted} onDraft={onDraft} />;
    }
  }

  return (
    <FormattingProvider>
    <div className="flex-1 min-h-0 grid grid-cols-[300px_1fr] xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]">
      <ItemList
        packet={data.packet} items={data.items} locks={data.locks} profiles={data.profiles}
        meId={me.id} now={now} selectedId={selectedId} onSelect={select} openComments={counts} onAdd={onAdd} onExport={() => setExportOpen(true)}
        onDragStart={onDragStart} onMove={onMove}
        onDragCancel={() => { if (!keepPacketLock.current) void packetLock.release(); }}
      />
      <section aria-label="Editor" className="min-h-0 overflow-y-auto p-5">
        <div className="xl:hidden flex justify-end gap-2 mb-2">
          {live && <button className="btn" onClick={() => setCommentsOpen(true)}>Comments{counts.get(live.id) ? ` (${counts.get(live.id)})` : ''}</button>}
          <button className="btn" onClick={() => setPreviewOpen(true)}>Preview packet</button>
        </div>
        {error && <p role="alert" className="text-buzz mb-3">{error}</p>}
        {data.error && <p role="alert" className="text-buzz mb-3">{data.error}</p>}
        {commentsError && <p role="alert" className="text-buzz mb-3">{commentsError}</p>}
        {selectedId === 'header' ? <HeaderEditor packet={data.packet} otherHolderName={otherHolder(packetKey(packetId))} />
          : selected ? editorFor(selected) : <p className="text-ink-soft">Pick a question on the left, or add one.</p>}
      </section>
      <aside aria-label="Preview and comments" className="hidden xl:block min-h-0 overflow-y-auto bg-desk p-5 border-l border-rule">
        <div role="tablist" aria-label="Side panel" className="flex gap-1 mb-3">
          {(['preview', 'comments'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={rightTab === t} onClick={() => setRightTab(t)}
              className={`px-3 py-1 rounded-md text-sm ${rightTab === t ? 'bg-paper border border-rule font-bold' : 'text-ink-soft hover:bg-paper'}`}>
              {t === 'preview' ? 'Preview' : `Comments${live && counts.get(live.id) ? ` (${counts.get(live.id)})` : ''}`}
            </button>
          ))}
        </div>
        {rightTab === 'preview' ? (
          <>
            <p className="text-sm text-ink-soft mb-2">{live ? 'As it will print' : 'Whole packet, as it will print'}</p>
            <div className="bg-paper border border-rule rounded-sm px-8 py-7 shadow-[0_1px_2px_rgba(26,34,51,.08)] qb-text text-[15px] leading-[1.35]">{preview}</div>
          </>
        ) : (
          <CommentsPanel item={live} comments={comments} profiles={data.profiles} meId={me.id}
            composeAnchor={composeAnchor} onComposeDone={() => setComposeAnchor(null)} onHighlight={setHighlight} />
        )}
      </aside>
      {commentsOpen && (
        <Modal title="Comments" wide onClose={() => { setCommentsOpen(false); setComposeAnchor(null); }}>
          <div className="max-h-[70vh] overflow-y-auto">
            <CommentsPanel item={live} comments={comments} profiles={data.profiles} meId={me.id}
              composeAnchor={composeAnchor} onComposeDone={() => setComposeAnchor(null)} onHighlight={setHighlight} />
          </div>
        </Modal>
      )}
      {exportOpen && <ExportDialog packet={data.packet} items={liveItems} onClose={() => setExportOpen(false)} onJump={setSelectedId} />}
      {previewOpen && (
        <Modal title="Preview" wide onClose={() => setPreviewOpen(false)}>
          <div className="bg-paper border border-rule px-6 py-5 max-h-[70vh] overflow-y-auto"><LayoutHtml layout={layoutPacket(data.packet, liveItems)} /></div>
        </Modal>
      )}
    </div>
    </FormattingProvider>
  );
}
