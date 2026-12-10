'use server';
import { supabaseServer } from '@/lib/supabase/server';

export async function changePassword(newPassword: string): Promise<{ error?: string }> {
  if (newPassword.length < 8) return { error: 'Use at least 8 characters.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  return error ? { error: error.message } : {};
}
