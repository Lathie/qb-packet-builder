import { expect, test } from 'vitest';
import { relativeTime } from '@/lib/time';

const now = Date.parse('2026-12-10T12:00:00Z');
test('just now', () => expect(relativeTime('2026-12-10T11:59:40Z', now)).toBe('just now'));
test('minutes', () => expect(relativeTime('2026-12-10T11:55:00Z', now)).toBe('5 minutes ago'));
test('one hour', () => expect(relativeTime('2026-12-10T11:00:00Z', now)).toBe('1 hour ago'));
test('days', () => expect(relativeTime('2026-12-07T12:00:00Z', now)).toBe('3 days ago'));
