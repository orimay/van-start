import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardsOf, type DeckCard, type DeckNode } from './deck';

type Row = [string, string?, string?, string?];
const LANGUAGES = ['ru', 'en', 'es', 'pt', 'tr', 'ro'] as const;
type Language = (typeof LANGUAGES)[number];

const cards = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode);
const overlays = Object.fromEntries(LANGUAGES.filter(l => l !== 'ru').map(l => [l, JSON.parse(readFileSync(`public/lang/${l}.json`, 'utf8')).cards as Record<string, Row>]));
const card = (word: string) => cards.find(c => c.b === word)!;
const noteOf = (of: DeckCard, language: Language) => language === 'ru' ? of.n ?? '' : overlays[language]![of.id]![3] ?? '';

/** Each word built on an adjective with the -s it takes after iets, and that adjective. */
const BASE: Record<string, string> = { leuks: 'leuk', 'iets speciaals': 'speciaal', 'iets lekkers': 'lekker' };
const AFTER = ['iets', 'niets', 'wat', 'veel', 'weinig'];

describe.each(Object.keys(BASE))('%s', word => {
  it.each(LANGUAGES)('names the adjective it is built on in %s', language => {
    expect(noteOf(card(word), language)).toContain(`${BASE[word]} (`);
  });

  it.each(LANGUAGES)('names the words an adjective takes -s after in %s', language => {
    expect(noteOf(card(word), language)).toContain(AFTER.join(', '));
  });
});
