import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardsOf, type DeckNode } from './deck';

type Row = [string, string?, string?, string?];
const cards = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode);

/** Brands by every spelling a translation may give them; the Dutch spelling first. */
const BRANDS: string[][] = [
  ['whatsapp', 'вотсап', 'ватсап', 'вацап'],
  ['telegram', 'телеграм'],
  ['instagram', 'инстаграм'],
  ['viber', 'вайбер'],
  ['youtube', 'ютуб'],
  ['tiktok', 'тикток'],
  ['iphone', 'айфон'],
];

/** Brands a translation names that the Dutch word and example do not. */
function addedBrands(dutch: string, translations: (string | undefined)[]) {
  const said = dutch.toLowerCase();
  const text = translations.join(' ').toLowerCase();
  return BRANDS.filter(([nl]) => !said.includes(nl!)).flatMap(spellings => spellings.filter(s => text.includes(s)));
}

describe('a translation', () => {
  it('names no brand the Dutch does not in Russian', () => {
    expect(cards.filter(c => addedBrands(`${c.b} ${c.xb ?? ''}`, [c.f, c.xf, c.n]).length).map(c => `${c.b}: ${c.f}`)).toEqual([]);
  });

  it.each(['en', 'es', 'pt', 'tr', 'ro'])('names no brand the Dutch does not in %s', lang => {
    const rows: Record<string, Row> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
    expect(cards.filter(c => addedBrands(`${c.b} ${c.xb ?? ''}`, [rows[c.id]?.[0], rows[c.id]?.[1], rows[c.id]?.[3]]).length).map(c => `${c.b}: ${rows[c.id]![0]}`)).toEqual([]);
  });
});
