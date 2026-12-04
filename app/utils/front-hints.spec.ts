import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Card = { id: string; b: string; f: string };
type Node = { cards?: Card[]; children?: Node[] };
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));

const WORD_CHAR = /[\p{L}-]/u;
const CAPITAL = /^\p{Lu}/u;
const LANGS = ['en', 'es', 'pt', 'ro', 'tr'] as const;
/** The Dutch word each card asks for, lowercased once: no per-card RegExp, ~3ms to compile with \p{L}. */
const wordOf = new Map(deck.map(card => [card, card.b.replace(/^(de|het) /, '').toLowerCase()]));

const isWordChar = (char = '') => WORD_CHAR.test(char);
/** A place keeps its name in a Latin-script translation: Utrecht (city). */
const isName = (card: Card) => CAPITAL.test(card.b);
/** Whether `at` lies inside a `(hint)`, read off the brackets around it without splitting the text. */
const isInHint = (text: string, at: number) => text.lastIndexOf('(', at) > text.lastIndexOf(')', at) && text.includes(')', at);

function mentions(card: Card, text: string, onlyInHint = false): boolean {
  const word = wordOf.get(card)!;
  const hay = text.toLowerCase();
  for (let at = hay.indexOf(word); at >= 0; at = hay.indexOf(word, at + 1)) {
    const isWhole = !isWordChar(hay[at - 1]) && !isWordChar(hay[at + word.length]);
    if (isWhole && (!onlyInHint || isInHint(hay, at))) return true;
  }
  return false;
}

describe('a front', () => {
  it('never shows the Dutch it asks for in Russian', () => {
    expect(deck.filter(card => mentions(card, card.f)).map(card => `${card.b}: ${card.f}`)).toEqual([]);
  });

  // A cognate may translate itself (warm, modern), never in the hint that tells senses apart.
  it.each(LANGS)('never shows the Dutch it asks for in a hint in %s', (lang) => {
    const rows: Record<string, string[]> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
    const leaks = deck.filter(card => !isName(card) && mentions(card, rows[card.id]?.[0] ?? '', true));
    expect(leaks.map(card => `${card.b}: ${rows[card.id]![0]}`)).toEqual([]);
  });
});

describe('a -man noun built on a word for either sex', () => {
  const MAN: Record<string, RegExp> = { ru: /мужчин/, en: /\bman\b|\bmen\b/, es: /hombre/, pt: /homem|homens/, ro: /bărba/, tr: /erkek/ };
  const eitherSex = new Set(deck.filter(card => /м\. или ж\./.test(card.f)).map(card => card.b));
  const men = deck.filter(card => /man(nen)?$/.test(card.b) && [...eitherSex].some(base => (card as Card & { n?: string }).n?.includes(`${base} (`)));

  it('exists in the deck', () => {
    expect(men.map(card => card.b)).toContain('de buurman');
  });

  it.each(Object.keys(MAN))('names the man in its %s front', (lang) => {
    const rows: Record<string, string[]> = lang === 'ru' ? {} : JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
    const front = (card: Card) => (lang === 'ru' ? card.f : rows[card.id]?.[0] ?? '');
    expect(men.filter(card => !MAN[lang]!.test(front(card))).map(card => `${card.b}: ${front(card)}`)).toEqual([]);
  });
});
