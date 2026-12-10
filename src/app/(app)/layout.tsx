import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getMe } from '@/lib/supabase/server';
import { AccountMenu } from '@/components/AccountMenu';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect('/login');
  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="flex items-center justify-between px-4 h-12 border-b border-rule bg-panel shrink-0">
        <Link href="/" className="qb-text font-bold text-[18px]">Packet Builder</Link>
        <AccountMenu me={me} />
      </header>
      <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">{children}</div>
    </div>
  );
}
