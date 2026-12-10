import type { Clue } from '@/lib/model/types';

/** Ascending difficulty (0 = hardest first). Stable: ties keep their array order. */
export function sortClues(clues: Clue[]): Clue[] {
  return clues
    .map((clue, index) => ({ clue, index }))
    .sort((a, b) => a.clue.difficulty - b.clue.difficulty || a.index - b.index)
    .map((x) => x.clue);
}

/** After a drag: put clues in the given order and renumber 0, 1, 2, … */
export function renumberInOrder(clues: Clue[], orderedIds: string[]): Clue[] {
  const byId = new Map(clues.map((c) => [c.id, c]));
  return orderedIds
    .map((id) => byId.get(id))
    .filter((c): c is Clue => c !== undefined)
    .map((c, i) => ({ ...c, difficulty: i }));
}
