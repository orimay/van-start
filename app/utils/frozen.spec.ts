import { describe, expect, it } from 'vitest';
import type { DeckNode } from './deck';
import { frozenIn } from './frozen';

const card = (id: string) => ({ id, f: id, b: id });
const tree: DeckNode = {
  id: 'root', name: 'root', cards: [card('r')],
  children: [
    { id: 'a', name: 'A', cards: [card('a1')], children: [{ id: 'aa', name: 'AA', cards: [card('aa1')] }] },
    { id: 'b', name: 'B', cards: [card('b1')] },
  ],
};

describe('a frozen section', () => {
  it('freezes its subsections', () => {
    expect([...frozenIn(tree, ['a'])]).toEqual(['a', 'aa']);
  });

  it('leaves the rest alone, and nothing is frozen by default', () => {
    expect([[...frozenIn(tree, ['aa'])], [...frozenIn(tree, [])]]).toEqual([['aa'], []]);
  });

  it('is ignored once gone from the deck', () => {
    expect([...frozenIn(tree, ['gone'])]).toEqual([]);
  });
});
