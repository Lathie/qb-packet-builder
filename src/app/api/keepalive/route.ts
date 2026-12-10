import { supabaseAdmin } from '@/lib/supabase/admin';

/** Called daily by Vercel Cron so the free Supabase project never sits idle for 7 days. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { error } = await supabaseAdmin().from('packets').select('id').limit(1);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
