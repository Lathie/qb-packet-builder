'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { createPacket, deletePacket, renamePacket } from '@/lib/data/packets';
import { relativeTime } from '@/lib/time';
import { Modal } from '@/components/AccountMenu';

type Row = {
  id: string; name: string; tossups: number; bonuses: number; openComments: number;
  lastEditedAt: string; lastEditedBy: string | null;
};

type Raw = {
  id: string; name: string; updated_at: string; updated_by: string | null;
  packet_items: { kind: string; updated_at: string; updated_by: string | null }[];
  comments: { parent_id: string | null; resolved_at: string | null }[];
};

async function load(): Promise<Row[]> {
  const sb = supabaseBrowser();
  const [{ data, error }, { data: profiles }] = await Promise.all([
    sb.from('packets').select('id, name, updated_at, updated_by, packet_items(kind, updated_at, updated_by), comments(parent_id, resolved_at)'),
    sb.from('profiles').select('id, display_name'),
  ]);
  if (error) throw new Error(error.message);
  const names = new Map((profiles ?? []).map((p) => [p.id as string, p.display_name as string]));
  return (data as Raw[]).map((p) => {
    const latest = [{ updated_at: p.updated_at, updated_by: p.updated_by }, ...p.packet_items]
      .reduce((a, b) => (b.updated_at > a.updated_at ? b : a));
    return {
      id: p.id, name: p.name,
      tossups: p.packet_items.filter((i) => i.kind === 'tossup').length,
      bonuses: p.packet_items.filter((i) => i.kind === 'bonus').length,
      openComments: p.comments.filter((c) => !c.parent_id && !c.resolved_at).length,
      lastEditedAt: latest.updated_at,
      lastEditedBy: latest.updated_by ? names.get(latest.updated_by) ?? null : null,
    };
  }).sort((a, b) => b.lastEditedAt.localeCompare(a.lastEditedAt));
}

export function PacketList() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    try { setRows(await load()); } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); }
    await refresh();
  }

  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <div className="flex items-end justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">Packets</h1>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>New packet</button>
      </div>
      {error && <p role="alert" className="text-buzz mb-4">{error}</p>}

      {rows === null ? (
        <p className="text-ink-soft">Loading packets…</p>
      ) : rows.length === 0 ? (
        <div className="bg-paper border border-dashed border-rule rounded-lg p-10 text-center">
          <p className="qb-text text-lg mb-4">No packets yet. Start the first one.</p>
          <button className="btn btn-primary" onClick={() => setCreating(true)}>New packet</button>
        </div>
      ) : (
        <ul className="bg-paper border border-rule rounded-lg divide-y divide-rule">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3">
              {renaming === r.id ? (
                <form className="flex gap-2 flex-1 min-w-[240px]" onSubmit={(e) => {
                  e.preventDefault();
                  const name = (new FormData(e.currentTarget).get('name') as string).trim();
                  setRenaming(null);
                  if (name && name !== r.name) act(() => renamePacket(r.id, name));
                }}>
                  <input name="name" className="input" defaultValue={r.name} autoFocus aria-label="Packet name" />
                  <button className="btn">Save</button>
                  <button type="button" className="btn btn-quiet" onClick={() => setRenaming(null)}>Cancel</button>
                </form>
              ) : (
                <Link href={`/packets/${r.id}`} className="qb-text text-[18px] font-bold flex-1 min-w-[240px] hover:underline">{r.name}</Link>
              )}
              <span className="text-sm text-ink-soft tabular-nums">
                {r.tossups} tossups, {r.bonuses} bonuses{r.openComments > 0 && <span className="text-signal font-bold">, {r.openComments} open comment{r.openComments === 1 ? '' : 's'}</span>}
              </span>
              <span className="text-sm text-ink-faint w-56">Edited {relativeTime(r.lastEditedAt)}{r.lastEditedBy ? ` by ${r.lastEditedBy}` : ''}</span>
              <span className="flex gap-1">
                <button className="btn btn-quiet" onClick={() => setRenaming(r.id)}>Rename</button>
                <button className="btn btn-quiet btn-danger" onClick={() => setDeleting(r)}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <Modal title="New packet" onClose={() => setCreating(false)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const name = (new FormData(e.currentTarget).get('name') as string).trim();
            if (!name) return;
            try {
              const id = await createPacket(name);
              router.push(`/packets/${id}`);
            } catch (err) { setError((err as Error).message); setCreating(false); }
          }}>
            <label className="field-label" htmlFor="pname">Packet name</label>
            <input id="pname" name="name" className="input mb-2" placeholder="Packet 3" autoFocus required />
            <p className="text-sm text-ink-soft mb-4">This also becomes the first line of the printed header. You can change both later.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Cancel</button>
              <button className="btn btn-primary">Create packet</button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title={`Delete “${deleting.name}”?`} onClose={() => setDeleting(null)}>
          <p className="mb-5">This deletes its {deleting.tossups} tossups and {deleting.bonuses} bonuses for everyone. It can’t be undone.</p>
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setDeleting(null)}>Cancel</button>
            <button className="btn btn-primary !bg-buzz !border-buzz" onClick={() => { const d = deleting; setDeleting(null); act(() => deletePacket(d.id)); }}>Delete packet</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
