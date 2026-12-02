import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Card { id: string; f: string; xf?: string; n?: string }
interface Node { cards?: Card[]; children?: Node[] }
type Row = [string, string?, string?, string?];
const deck: Node = JSON.parse(readFileSync('public/deck.json', 'utf8'));
const cardsOf = (n: Node): Card[] => [...(n.cards ?? []), ...(n.children ?? []).flatMap(cardsOf)];
const cards = cardsOf(deck);

/** Each language quotes in its own style, the one its letter cards use; any other mark is foreign. */
const FOREIGN: Record<string, RegExp> = {
  ru: /["“”„]/,
  en: /["«»„]/,
  es: /["“”„]/,
  pt: /["«»„]/,
  tr: /["«»„]/,
  ro: /["«»“]/,
};

function foreignQuotes(lang: string, sides: (c: Card) => (string | undefined)[]): string[] {
  return cards.flatMap(c => sides(c).filter(text => text && FOREIGN[lang]!.test(text)).map(text => `${c.id}: ${text}`));
}

describe('a quote', () => {
  it('uses Russian marks in Russian', () => {
    expect(foreignQuotes('ru', c => [c.f, c.xf, c.n])).toEqual([]);
  });

  for (const lang of ['en', 'es', 'pt', 'tr', 'ro']) {
    it(`uses ${lang} marks in ${lang}`, () => {
      const rows: Record<string, Row> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
      expect(foreignQuotes(lang, c => [rows[c.id]?.[0], rows[c.id]?.[1], rows[c.id]?.[3]])).toEqual([]);
    });
  }
});

describe('an English dialog', () => {
  it('quotes each line, where other languages dash it', () => {
    const rows: Record<string, Row> = JSON.parse(readFileSync('public/lang/en.json', 'utf8')).cards;
    expect(cards.map(c => rows[c.id]?.[1]).filter(xf => xf?.startsWith('—'))).toEqual([]);
  });
});
