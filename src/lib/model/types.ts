export type Mark = 'italic' | 'bold' | 'underline' | 'gray';
export type TextNode = { type: 'text'; text: string; marks?: { type: Mark }[] };
export type RichText = { type: 'doc'; content?: { type: 'paragraph'; content?: TextNode[] }[] };

export type Clue = { id: string; difficulty: number; text: RichText };

export type AnswerFields = {
  answer: RichText;
  accept: RichText;
  prompt: RichText;
  reject: RichText;
  answerNotes: RichText;
};

export type TossupContent = AnswerFields & {
  moderatorNote: RichText;
  clues: Clue[];
  author: string;
  editor: string;
};

export type BonusDifficulty = 'e' | 'm' | 'h';
export type BonusPart = AnswerFields & { id: string; value: number; difficulty: BonusDifficulty; text: RichText };
export type BonusContent = {
  moderatorNote: RichText;
  leadin: RichText;
  parts: BonusPart[];
  author: string;
  editor: string;
};

export type NoteContent = { text: RichText };

export type Section = 'tossups' | 'bonuses';
export type ItemKind = 'tossup' | 'bonus' | 'note';

type ItemBase = {
  id: string;
  packetId: string;
  section: Section;
  position: number;
  updatedAt: string;
  updatedBy: string | null;
};

export type TossupItem = ItemBase & { kind: 'tossup'; content: TossupContent };
export type BonusItem = ItemBase & { kind: 'bonus'; content: BonusContent };
export type NoteItem = ItemBase & { kind: 'note'; content: NoteContent };
export type PacketItem = TossupItem | BonusItem | NoteItem;

export type Packet = {
  id: string;
  name: string;
  header: string[];
  showBonusDifficulty: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Run = { text: string; italic?: boolean; bold?: boolean; underline?: boolean; gray?: boolean };
export type Paragraph = Run[];
