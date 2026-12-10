import type { PacketItem } from '@/lib/model/types';
import { plainText } from './richtext';

export function itemLabel(item: PacketItem, n: number): string {
  switch (item.kind) {
    case 'tossup': {
      const a = plainText(item.content.answer).trim();
      return `${n}. ${a || '(no answer yet)'}`;
    }
    case 'bonus': {
      const answers = item.content.parts.map((p) => plainText(p.answer).trim() || '…');
      return `B${n}. ${answers.length ? answers.join(' / ') : '(no parts yet)'}`;
    }
    case 'note': {
      const t = plainText(item.content.text).trim();
      return `Note: ${t.length > 40 ? `${t.slice(0, 40)}…` : t || '(empty)'}`;
    }
  }
}
