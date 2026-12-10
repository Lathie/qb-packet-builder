'use client';
import { useMemo, useState } from 'react';
import type { Packet, PacketItem } from '@/lib/model/types';
import { lintPacket } from '@/lib/render/lint';
import { exportPacketPdf } from '@/lib/pdf/exportPdf';
import { Modal } from '@/components/AccountMenu';

type Props = { packet: Packet; items: PacketItem[]; onClose(): void; onJump(itemId: string): void };

export function ExportDialog({ packet, items, onClose, onJump }: Props) {
  const [checkForTenPoints, setCheck] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = useMemo(() => lintPacket(items, { checkForTenPoints }), [items, checkForTenPoints]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await exportPacketPdf(packet, items);
      onClose();
    } catch (e) {
      setError(`Couldn’t make the PDF: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Export PDF" onClose={onClose}>
      <label className="flex items-start gap-2 mb-4">
        <input type="checkbox" className="mt-1" checked={checkForTenPoints} onChange={(e) => setCheck(e.target.checked)} />
        <span>Check for “For 10 points”
          <span className="block text-sm text-ink-soft">In each tossup’s last clue, and “For 10 points each” in each bonus lead-in.</span>
        </span>
      </label>

      {issues.length === 0 ? (
        <p className="mb-5 text-sm">No problems found.</p>
      ) : (
        <div className="mb-5">
          <p className="text-sm mb-2"><b>{issues.length} {issues.length === 1 ? 'problem' : 'problems'}</b> — click one to go to it:</p>
          <ul className="max-h-64 overflow-y-auto border border-rule rounded-md divide-y divide-rule">
            {issues.map((i, k) => (
              <li key={k}>
                <button className="w-full text-left px-3 py-2 hover:bg-signal-soft text-sm" onClick={() => { onJump(i.itemId); onClose(); }}>
                  <b>{i.label}</b> <span className="text-ink-soft">{i.message}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p role="alert" className="text-buzz text-sm mb-3">{error}</p>}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={run}>
          {busy ? 'Making PDF…' : issues.length ? 'Export anyway' : 'Export PDF'}
        </button>
      </div>
    </Modal>
  );
}
