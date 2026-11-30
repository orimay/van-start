import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardsOf, type DeckNode } from './deck';
import { TAGS } from './tags';

const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode);
const known = new Set<string>(TAGS);

describe('a course card', () => {
  it('says where it comes from: the book, the A2 list, or derived from another card alone', () => {
    const wrong = deck.filter(c => !c.t?.length || c.t.some(t => !known.has(t)) || new Set(c.t).size < c.t.length || (c.t.includes('derived') && c.t.length > 1));
    expect(wrong.map(c => `${c.b} ${JSON.stringify(c.t)}`)).toEqual([]);
  });

  it('of the book is the most of the course', () => {
    const count = (tag: string) => deck.filter(c => c.t?.includes(tag as never)).length;
    expect([count('book') > 6000, count('a2') > 1500, count('derived') < 1000]).toEqual([true, true, true]);
  });
});
