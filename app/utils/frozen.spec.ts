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
  it('freezes its subsections and every card under it', () => {
    const { sections, cards } = frozenIn(tree, ['a']);
    expect([[...sections], [...cards]]).toEqual([['a', 'aa'], ['a1', 'aa1']]);
  });

  it('leaves the rest alone, and nothing is frozen by default', () => {
    expect([[...frozenIn(tree, ['aa']).cards], [...frozenIn(tree, []).cards]]).toEqual([['aa1'], []]);
  });

  it('is ignored once gone from the deck', () => {
    expect([...frozenIn(tree, ['gone']).sections]).toEqual([]);
  });
});
