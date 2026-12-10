import { notFound } from 'next/navigation';
import { getMe } from '@/lib/supabase/server';
import { adminListUsers } from './actions';
import { AdminPanel } from './AdminPanel';

export default async function AdminPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const users = await adminListUsers();
  return <AdminPanel initialUsers={users} myUsername={me.username} />;
}
