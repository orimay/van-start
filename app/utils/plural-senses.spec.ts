import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Card = { id: string; b: string; f: string; n?: string };
type Node = { cards?: Card[]; children?: Node[] };
const cards = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cards)];
const deck = cards(JSON.parse(readFileSync('public/deck.json', 'utf8')));
const byWord = new Map(deck.map(c => [c.b, c]));
const LANGS = ['ru', 'en', 'es', 'pt', 'tr', 'ro'];
const frontIn = (lang: string): ((card: Card) => string) => {
  if (lang === 'ru') return card => card.f;
  const rows: Record<string, string[]> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
  return card => rows[card.id]?.[0] ?? '';
};

/** Splits on a separator outside brackets and quotes. */
const splitOutside = (text: string, separator: string) => {
  const parts = [''];
  let depth = 0;
  for (const char of text) {
    if ('(«“„"'.includes(char)) depth++;
    if (')»”'.includes(char)) depth--;
    if (depth === 0 && char === separator) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts.map(part => part.trim()).filter(Boolean);
};
const PLURAL_MARK = /\s*\((мн\.|pl\.|çoğ\.|plural|plur\.)\)$/;
/** How many words each sense of a front gives: `сторона; край, кромка` is [1, 2]. */
const shapeOf = (front: string) => splitOutside(front.replace(PLURAL_MARK, ''), ';').map(sense => splitOutside(sense, ',').length);

/** A plural that carries only some senses of its singular: Dutch has no plural for the rest, or says it another way. */
const SENSES: Record<string, number[]> = {
  'de staten': [1], 'de veelvouden': [0], 'de kanten': [0, 1], 'de heren': [0], 'de kennissen': [0], 'de bloemen': [0],
  'de pepers': [1], 'de gangen': [0, 2], 'de tablets': [0], 'de tabletten': [1], 'de ruimtes': [1, 2], 'de sloten': [0],
  'de benen': [0], 'de beenderen': [1], 'de inzichten': [0], 'de uitslagen': [0], 'de pedicures': [0],
  'de bladeren': [0], 'de stuks': [0],
};
/** A plural that names one sense its own way, so only the count of senses is kept: de bladen are sheets, never leaves. */
const NARROWED = new Set(['de bladen', 'de bladeren', 'de stuks']);

/** Plurals said in fewer words than their singular, by language: de mensen are people, not human beings. */
const SHORTER: Record<string, string[]> = {
  'de politieagenten': ['es'], 'de verpleegkundigen': ['ro'], 'de opleidingen': ['ro'], 'de straatnamen': ['es'], 'de kaarten': ['es'],
  'de mensen': ['en', 'es', 'pt'], 'de kleinkinderen': ['ru', 'es', 'pt', 'ro'], 'de kantinemedewerkers': ['ro'],
  'de grootouders': ['es', 'pt', 'tr', 'ro'], 'de ouders': ['es', 'pt', 'tr'], 'de tijdjes': ['es', 'pt'], 'de biertjes': ['ro'],
  'de jarigen': ['tr'], 'de bonen': ['tr', 'ro'], 'de producten': ['en'], 'de druiven': ['tr', 'ro'], 'de aardbeien': ['ru'],
  'de frambozen': ['ru', 'ro'], 'de boodschappenlijstjes': ['tr', 'ro'], 'de procenten': ['es', 'pt'], 'de pinpassen': ['ro'],
  'de meubels': ['ru', 'en', 'tr'], 'de bessen': ['tr'], 'de praktijken': ['es'], 'de parkeermogelijkheden': ['en'],
  'de percelen': ['en'], 'de voorzieningen': ['ru', 'pt'], 'de wastafels': ['en'], 'de aansluitingen': ['tr'],
  'de bijzonderheden': ['en'], 'de bloesjes': ['en'], 'de uurtjes': ['en', 'tr'], 'de glitters': ['en'], 'de interviewers': ['tr'],
  'de strijkbouten': ['es'],
  'honderden': ['en', 'ro'], 'de duizenden': ['ro'],
};
/** Words of each sense's every piece, asides left out: `магазин бытовой химии (и аптек)` is [[3]]. */
const wordsOf = (front: string) => splitOutside(front.replace(PLURAL_MARK, ''), ';')
  .map(sense => splitOutside(sense, ',').map(piece => piece.replace(/\([^()]*\)/g, '').trim().split(/\s+/).length));

const pairs = deck.flatMap((plural) => {
  const singular = /(?:^|; )мн\. ч\. от: ([^;(]+?)(?: \(|;|$)/.exec(plural.n ?? '')?.[1]?.trim();
  return singular && byWord.has(singular) ? [[byWord.get(singular)!, plural] as const] : [];
});

describe('a plural', () => {
  it('is found', () => {
    expect(pairs.length).toBeGreaterThan(1000);
  });

  it.each(LANGS)('carries every sense of its singular in %s', (lang) => {
    const front = frontIn(lang);
    const uneven = pairs.filter(([singular, plural]) => {
      const senses = shapeOf(front(singular));
      const expected = (SENSES[plural.b] ?? senses.map((_, at) => at)).map(at => senses[at]);
      const actual = shapeOf(front(plural));
      return NARROWED.has(plural.b) ? actual.length !== expected.length : actual.join() !== expected.join();
    }).map(([singular, plural]) => `${front(singular)} -> ${front(plural)}`);
    expect(uneven).toEqual([]);
  });

  it.each(LANGS)('says each sense of its singular in full in %s', (lang) => {
    const front = frontIn(lang);
    const cut = pairs.filter(([singular, plural]) => {
      if (NARROWED.has(plural.b) || SHORTER[plural.b]?.includes(lang)) return false;
      const senses = wordsOf(front(singular));
      const expected = (SENSES[plural.b] ?? senses.map((_, at) => at)).map(at => senses[at]!);
      const actual = wordsOf(front(plural));
      return expected.some((pieces, at) => pieces.length === actual[at]?.length && pieces.some((words, i) => actual[at]![i]! < words));
    }).map(([singular, plural]) => `${front(singular)} -> ${front(plural)}`);
    expect(cut).toEqual([]);
  });
});
