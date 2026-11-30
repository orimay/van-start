import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardsOf, linkable, type DeckCard, type DeckNode } from './deck';
import { buildIndex, linkSegments } from './links';

const deck = JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode;
const cards = cardsOf(deck);
const index = buildIndex(linkable(deck));
const itemsOf = (card: DeckCard) => (card.n ?? '').split('\n').flatMap(line => line.replace(/^!/, '').split('; '));

const ORIGIN = /^от: /;
/** The Dutch words of an origin list, affixes aside: `ver- (…) + kopen (…): букв. «…»` has one. */
const wordsIn = (list: string) => list.replace(/: .*$/, '').replace(/\((?:[^()]|\([^()]*\))*\)/g, '').split(/ [+=] |, | \/ /)
  .map(p => p.trim()).filter(p => p && !/\p{Script=Cyrillic}/u.test(p) && !/^-|-$/.test(p));
const linksIn = (item: string, card: DeckCard) => linkSegments(item, index, card.id).filter(s => s.link && !/^-|-$/.test(s.text)).length;
/** A Dutch word glossed on its own, `tuig — снаряжение`. */
const ASIDE = /^([a-zë]+) — /;
const PREPOSITION = /^(op|tegen|aan|naar|van|met|om|over|voor|in|uit|bij|tot)$/;
/** Taken whole from another language: no Dutch card to name. */
const LOANED = new Set(['chai', 'pin', 'pop']);
/** Made from the card's own word, so a relative, not its origin. */
const MADE_FROM_IT = new Set(['fitnessen']);
const wordOf = (b: string) => b.toLowerCase().replace(/^(de|het) /, '');
/** A part of the card's word glossed aside: `tentoonstellen: tentoon — напоказ`, or the verb it is made from, `de uitdaging: uitdagen — …`. */
const glossesPart = (card: DeckCard, item: string) => {
  const part = item.match(ASIDE)?.[1];
  const word = wordOf(card.b);
  if (!part || part === word || LOANED.has(part) || MADE_FROM_IT.has(part)) return false;
  const [head, ...rest] = word.split(' ');
  if (part === head && rest.length === 1 && PREPOSITION.test(rest[0]!)) return false;
  const stem = part.replace(/e?n$/, '');
  return word.includes(part) || (stem.length >= 3 && word.includes(stem));
};

describe('a word a note derives from', () => {
  it('has a card', () => {
    const missing = cards.flatMap(card => itemsOf(card).filter(item => ORIGIN.test(item) && linksIn(item, card) < wordsIn(item.replace(ORIGIN, '')).length).map(item => `${card.b}: ${item}`));
    expect(missing).toEqual([]);
  });

  it('is named in the origin list, never glossed aside', () => {
    const aside = cards.flatMap(card => itemsOf(card).filter(item => glossesPart(card, item)).map(item => `${card.b}: ${item}`));
    expect(aside).toEqual([]);
  });
});
