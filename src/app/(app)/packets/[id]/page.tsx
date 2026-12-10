import { redirect } from 'next/navigation';
import { getMe } from '@/lib/supabase/server';
import { PacketEditor } from '@/components/editor/PacketEditor';

export default async function PacketPage({ params }: PageProps<'/packets/[id]'>) {
  const { id } = await params;
  const me = await getMe();
  if (!me) redirect('/login');
  return <PacketEditor packetId={id} me={{ id: me.id, displayName: me.displayName }} />;
}
