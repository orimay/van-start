import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Card = { id: string; b: string; n?: string; p?: string; z?: number };
type Node = { cards?: Card[]; children?: Node[] };
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const cards = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));
const byWord = new Map(cards.map(c => [c.b, c]));
const zOf = (word: string) => byWord.get(word)!.z!;
/** A word met in any of its readings: `rond` round, around. */
const zOfAnyReading = (word: string) => Math.max(...cards.filter(c => c.b === word).map(c => c.z!));

describe('a card frequency', () => {
  it('is given for every course card on the Zipf scale', () => {
    expect(cards.filter(c => typeof c.z !== 'number' || c.z < 0 || c.z > 8).map(c => c.b)).toEqual([]);
  });

  it('ranks everyday words above rare ones', () => {
    const ranked = ['ik', 'komen', 'de keuken', 'het aanrecht', 'de drogisterij'];
    expect([...ranked].sort((a, b) => zOf(b) - zOf(a))).toEqual(ranked);
  });

  it('ranks letters and sounds first', () => {
    const top = Math.max(...cards.filter(c => c.p !== 'letter').map(c => c.z!));
    expect(cards.filter(c => c.p === 'letter' && c.z! <= top).map(c => c.b)).toEqual([]);
  });

  it('never ranks a plural above its singular', () => {
    const above = cards.flatMap((plural) => {
      const singular = byWord.get(/(?:^|; )мн\. ч\. от: ([^;(]+?)(?: \(|;|$)/.exec(plural.n ?? '')?.[1]?.trim() ?? '');
      return singular && plural.z! > singular.z! ? [`${plural.b} ${plural.z} > ${singular.b} ${singular.z}`] : [];
    });
    expect(above).toEqual([]);
  });

  it('ranks a phrase as its rarest word', () => {
    expect(zOf('ik kijk eerst even rond')).toBe(Math.min(...['ik', 'kijk', 'eerst', 'even', 'rond'].map(zOfAnyReading)));
  });
});
