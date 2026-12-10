import type { BonusContent, BonusDifficulty, BonusPart, Clue, NoteContent, TossupContent } from './types';
import { emptyDoc } from '@/lib/render/richtext';

const newId = () => crypto.randomUUID();

export function newClue(difficulty: number): Clue {
  return { id: newId(), difficulty, text: emptyDoc() };
}

function emptyAnswer() {
  return { answer: emptyDoc(), accept: emptyDoc(), prompt: emptyDoc(), reject: emptyDoc(), answerNotes: emptyDoc() };
}

export function emptyTossup(author: string): TossupContent {
  return { moderatorNote: emptyDoc(), clues: [newClue(0)], ...emptyAnswer(), author, editor: '' };
}

export function newBonusPart(difficulty: BonusDifficulty): BonusPart {
  return { id: newId(), value: 10, difficulty, text: emptyDoc(), ...emptyAnswer() };
}

export function emptyBonus(author: string): BonusContent {
  return {
    moderatorNote: emptyDoc(),
    leadin: emptyDoc(),
    parts: (['e', 'm', 'h'] as const).map(newBonusPart),
    author,
    editor: '',
  };
}

export function emptyNote(): NoteContent {
  return { text: emptyDoc() };
}
