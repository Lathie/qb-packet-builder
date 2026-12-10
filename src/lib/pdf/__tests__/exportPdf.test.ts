import { expect, test } from 'vitest';
import { sanitizeFilename } from '@/lib/pdf/filename';

test('replaces characters filesystems reject', () => expect(sanitizeFilename('A/B: C?')).toBe('A-B- C-'));
test('keeps ordinary names', () => expect(sanitizeFilename('2026 All-Star Game')).toBe('2026 All-Star Game'));
test('blank name falls back to packet', () => expect(sanitizeFilename('   ')).toBe('packet'));
