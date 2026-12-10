import { expect, test } from 'vitest';
import { itemFromRow, packetFromRow, type ItemRow, type PacketRow } from '@/lib/data/mappers';

test('packetFromRow maps snake_case to camelCase', () => {
  const row: PacketRow = {
    id: 'p1', name: 'All-Star', header: ['2026 PACE NSC'], show_bonus_difficulty: false,
    created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T01:00:00Z', updated_by: 'u1',
  };
  expect(packetFromRow(row)).toEqual({
    id: 'p1', name: 'All-Star', header: ['2026 PACE NSC'], showBonusDifficulty: false,
    createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T01:00:00Z',
  });
});

test('itemFromRow maps fields and keeps content', () => {
  const row: ItemRow = {
    id: 'i1', packet_id: 'p1', kind: 'note', section: 'bonuses', position: 3,
    content: { text: { type: 'doc' } }, updated_at: 't', updated_by: null,
  };
  expect(itemFromRow(row)).toEqual({
    id: 'i1', packetId: 'p1', kind: 'note', section: 'bonuses', position: 3,
    content: { text: { type: 'doc' } }, updatedAt: 't', updatedBy: null,
  });
});

test('packetFromRow tolerates a null header', () => {
  const row = { id: 'p', name: 'n', header: null, show_bonus_difficulty: true, created_at: '', updated_at: '', updated_by: null } as unknown as PacketRow;
  expect(packetFromRow(row).header).toEqual([]);
});
