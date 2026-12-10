import type { ItemKind, Packet, PacketItem, Section } from '@/lib/model/types';

export type PacketRow = {
  id: string; name: string; header: string[] | null; show_bonus_difficulty: boolean;
  created_at: string; updated_at: string; updated_by: string | null;
};
export type ItemRow = {
  id: string; packet_id: string; kind: ItemKind; section: Section; position: number;
  content: unknown; updated_at: string; updated_by: string | null;
};

export function packetFromRow(r: PacketRow): Packet {
  return {
    id: r.id, name: r.name, header: r.header ?? [], showBonusDifficulty: r.show_bonus_difficulty,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export function itemFromRow(r: ItemRow): PacketItem {
  return {
    id: r.id, packetId: r.packet_id, kind: r.kind, section: r.section, position: r.position,
    content: r.content, updatedAt: r.updated_at, updatedBy: r.updated_by,
  } as PacketItem;
}
