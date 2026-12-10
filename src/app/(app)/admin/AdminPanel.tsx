'use client';
import { useState } from 'react';
import type { UserRow } from '@/lib/users/manage';
import { Modal } from '@/components/AccountMenu';
import {
  adminAddUser, adminListUsers, adminRemoveUser, adminResetPassword, adminSetAdmin, adminSetDisplayName,
} from './actions';

type Shown = { title: string; username: string; password: string };

function when(iso: string | null) {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function AdminPanel({ initialUsers, myUsername }: { initialUsers: UserRow[]; myUsername: string }) {
  const [users, setUsers] = useState(initialUsers);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [removing, setRemoving] = useState<UserRow | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const refresh = async () => setUsers(await adminListUsers());
  const run = async (fn: () => Promise<{ error?: string }>) => {
    setError(null);
    const res = await fn();
    if (res.error) setError(res.error);
    await refresh();
  };

  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <h1 className="text-2xl font-bold mb-1">Users</h1>
      <p className="text-ink-soft mb-6">Everyone listed here can sign in and edit every packet. Admins can also manage this list.</p>

      <AddUserForm onAdded={async (s) => { setShown(s); await refresh(); }} />

      {error && <p role="alert" className="text-buzz mb-4">{error}</p>}

      <div className="bg-paper border border-rule rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-soft border-b border-rule">
            <tr><th className="p-3 font-normal">Username</th><th className="p-3 font-normal">Name</th><th className="p-3 font-normal">Admin</th><th className="p-3 font-normal">Last signed in</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const self = u.username === myUsername;
              return (
                <tr key={u.id} className="border-b border-rule last:border-0">
                  <td className="p-3 font-bold">{u.username}{self && <span className="font-normal text-ink-faint"> (you)</span>}</td>
                  <td className="p-3">
                    {editing === u.id ? (
                      <form className="flex gap-2" onSubmit={async (e) => {
                        e.preventDefault();
                        const name = new FormData(e.currentTarget).get('name') as string;
                        setEditing(null);
                        await run(() => adminSetDisplayName(u.username, name));
                      }}>
                        <input name="name" className="input py-1" defaultValue={u.displayName} autoFocus aria-label="Display name" />
                        <button className="btn">Save</button>
                      </form>
                    ) : (
                      <button className="hover:underline text-left" onClick={() => setEditing(u.id)} title="Rename">{u.displayName}</button>
                    )}
                  </td>
                  <td className="p-3">
                    <input type="checkbox" aria-label={`${u.username} is an admin`} checked={u.isAdmin} disabled={self && u.isAdmin}
                      onChange={(e) => run(() => adminSetAdmin(u.username, e.target.checked))} />
                  </td>
                  <td className="p-3 text-ink-soft">{when(u.lastSignInAt)}</td>
                  <td className="p-3 whitespace-nowrap text-right">
                    <button className="btn btn-quiet" onClick={async () => {
                      setError(null);
                      const res = await adminResetPassword(u.username);
                      if ('error' in res) setError(res.error);
                      else setShown({ title: `New password for ${u.displayName}`, username: u.username, password: res.password });
                    }}>Reset password</button>
                    {!self && <button className="btn btn-quiet btn-danger" onClick={() => setRemoving(u)}>Remove</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {shown && <CredentialsDialog shown={shown} onClose={() => setShown(null)} />}
      {removing && (
        <Modal title={`Remove ${removing.displayName}?`} onClose={() => setRemoving(null)}>
          <p className="mb-5">They won’t be able to sign in anymore. Questions they wrote stay in their packets.</p>
          <div className="flex justify-end gap-2">
            <button className="btn" onClick={() => setRemoving(null)}>Cancel</button>
            <button className="btn btn-primary !bg-buzz !border-buzz" onClick={async () => { const u = removing; setRemoving(null); await run(() => adminRemoveUser(u.username)); }}>Remove user</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function AddUserForm({ onAdded }: { onAdded(s: Shown): void }) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await adminAddUser(username, displayName, password);
    setBusy(false);
    if ('error' in res) return setError(res.error);
    setUsername(''); setDisplayName(''); setPassword('');
    onAdded({ title: `Added ${displayName}`, username: res.username, password: res.password });
  }

  return (
    <form onSubmit={submit} className="bg-paper border border-rule rounded-lg p-4 mb-6">
      <h2 className="font-bold mb-3">Add a user</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_1fr_auto] items-end">
        <div><label className="field-label" htmlFor="nu">Username</label><input id="nu" className="input" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required /></div>
        <div><label className="field-label" htmlFor="nd">Name shown on questions</label><input id="nd" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required /></div>
        <div><label className="field-label" htmlFor="np">Password (optional)</label><input id="np" className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Generate one" /></div>
        <button className="btn btn-primary" disabled={busy}>Add user</button>
      </div>
      {error && <p role="alert" className="text-buzz text-sm mt-3">{error}</p>}
    </form>
  );
}

function CredentialsDialog({ shown, onClose }: { shown: Shown; onClose(): void }) {
  const [copied, setCopied] = useState(false);
  const text = `Username: ${shown.username}\nPassword: ${shown.password}\nSite: ${typeof window !== 'undefined' ? window.location.origin : ''}`;
  return (
    <Modal title={shown.title} onClose={onClose}>
      <p className="text-ink-soft mb-3">This password is shown only once. Send it to them now.</p>
      <pre className="bg-panel border border-rule rounded-md p-3 mb-4 text-sm whitespace-pre-wrap select-all">{text}</pre>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Done</button>
        <button className="btn btn-primary" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? 'Copied' : 'Copy credentials'}</button>
      </div>
    </Modal>
  );
}
