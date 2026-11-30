import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardsOf, type DeckCard, type DeckNode } from './deck';

type Row = [string, string?, string?, string?];
const LANGUAGES = ['ru', 'en', 'es', 'pt', 'tr', 'ro'] as const;
type Language = (typeof LANGUAGES)[number];

const cards = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode);
const overlays = Object.fromEntries(LANGUAGES.filter(l => l !== 'ru').map(l => [l, JSON.parse(readFileSync(`public/lang/${l}.json`, 'utf8')).cards as Record<string, Row>]));
const card = (word: string) => cards.find(c => c.b === word)!;

function sideOf(of: DeckCard, language: Language) {
  if (language === 'ru') return { front: of.f, note: of.n ?? '' };
  const row = overlays[language]![of.id]!;
  return { front: row[0], note: row[3] ?? '' };
}

/** Lenen goes both ways: taking from someone and giving to someone. Each language names both, each in words that go one way only. */
const WAYS: Record<Language, { borrow: RegExp; lend: RegExp; oneWord?: RegExp }> = {
  ru: { borrow: /брать на время \(у кого-то\)/, lend: /давать на время \(кому-то\)/, oneWord: /одалживать/ },
  en: { borrow: /to borrow/, lend: /to lend/ },
  es: { borrow: /pedir prestado/, lend: /prestar/ },
  pt: { borrow: /pegar emprestado/, lend: /emprestar/ },
  tr: { borrow: /ödünç almak/, lend: /ödünç vermek/ },
  ro: { borrow: /a lua cu împrumut/, lend: /a da cu împrumut/, oneWord: /^a împrumuta/ },
};

describe('lenen', () => {
  it.each(LANGUAGES)('names taking from someone and giving to someone in %s', language => {
    const { front } = sideOf(card('lenen'), language);
    expect(front).toMatch(WAYS[language].borrow);
    expect(front).toMatch(WAYS[language].lend);
    if (WAYS[language].oneWord) expect(front).not.toMatch(WAYS[language].oneWord!);
  });

  it.each(LANGUAGES)('says which preposition goes which way in %s', language => {
    const { note } = sideOf(card('lenen'), language);
    for (const phrase of ['lenen van', 'lenen aan', 'uitlenen']) expect(note).toContain(phrase);
  });
});
