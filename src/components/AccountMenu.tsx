'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { changePassword } from '@/app/(app)/account/actions';
import type { Me } from '@/lib/supabase/server';

export function AccountMenu({ me }: { me: Me }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  async function logOut() {
    await supabaseBrowser().auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-quiet" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {me.displayName} <span aria-hidden className="text-ink-faint">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-1 w-52 bg-paper border border-rule rounded-lg py-1 z-30 shadow-lg">
          <p className="px-3 py-1.5 text-xs text-ink-faint">Signed in as {me.username}</p>
          <button role="menuitem" className="w-full text-left px-3 py-1.5 hover:bg-signal-soft" onClick={() => { setOpen(false); setPwOpen(true); }}>Change password</button>
          {me.isAdmin && <Link role="menuitem" href="/admin" className="block px-3 py-1.5 hover:bg-signal-soft" onClick={() => setOpen(false)}>Manage users</Link>}
          <button role="menuitem" className="w-full text-left px-3 py-1.5 hover:bg-signal-soft" onClick={logOut}>Log out</button>
        </div>
      )}
      {pwOpen && <ChangePasswordDialog onClose={() => setPwOpen(false)} />}
    </div>
  );
}

function ChangePasswordDialog({ onClose }: { onClose(): void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setMsg({ error: 'The two passwords don’t match.' });
    setBusy(true);
    const res = await changePassword(pw);
    setBusy(false);
    setMsg(res.error ? { error: res.error } : { ok: 'Password changed.' });
    if (!res.error) { setPw(''); setPw2(''); }
  }

  return (
    <Modal title="Change password" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field-label" htmlFor="newpw">New password</label>
        <input id="newpw" type="password" className="input mb-3" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
        <label className="field-label" htmlFor="newpw2">Type it again</label>
        <input id="newpw2" type="password" className="input mb-4" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
        {msg.error && <p role="alert" className="text-buzz text-sm mb-3">{msg.error}</p>}
        {msg.ok && <p role="status" className="text-sm mb-3">{msg.ok}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Close</button>
          <button className="btn btn-primary" disabled={busy}>Change password</button>
        </div>
      </form>
    </Modal>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 p-6 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-paper rounded-lg border border-rule p-5 mt-[8vh] w-full ${wide ? 'max-w-3xl' : 'max-w-md'} shadow-xl`}>
        <h2 className="font-bold text-lg mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}
