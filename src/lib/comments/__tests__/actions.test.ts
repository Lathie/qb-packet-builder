import { expect, test, vi } from 'vitest';
vi.mock('@/lib/supabase/browser', () => ({ supabaseBrowser: () => ({}) }));
import { cleanBody } from '@/lib/comments/actions';

test('trims', () => expect(cleanBody('  hi \n')).toBe('hi'));
test('blank is null', () => expect(cleanBody('   \n ')).toBeNull());
test('too long is null', () => expect(cleanBody('x'.repeat(4001))).toBeNull());
test('4000 is fine', () => expect(cleanBody('x'.repeat(4000))).toHaveLength(4000));
