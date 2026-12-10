'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { usernameToEmail } from '@/lib/users/manage';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: usernameToEmail(username), password });
    setBusy(false);
    if (error) {
      setError('Wrong username or password.');
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6 overflow-y-auto">
      <form onSubmit={onSubmit} className="w-full max-w-sm bg-paper rounded-lg border border-rule p-7 shadow-[0_1px_0_var(--color-rule)]">
        <h1 className="qb-text text-[26px] font-bold leading-tight mb-1">Packet Builder</h1>
        <p className="text-ink-soft text-sm mb-6">Sign in with the username and password you were sent.</p>
        <label className="field-label" htmlFor="username">Username</label>
        <input id="username" className="input mb-4" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required />
        <label className="field-label" htmlFor="password">Password</label>
        <input id="password" type="password" className="input mb-5" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p role="alert" className="text-buzz text-sm mb-4">{error}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
