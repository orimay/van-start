import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Card { id: string; b: string; f: string; n?: string; k?: string }
interface Node { cards?: Card[]; children?: Node[] }
type Row = [string, ...unknown[]];
const cardsOf = (n: Node): Card[] => [...(n.cards ?? []), ...(n.children ?? []).flatMap(cardsOf)];
const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));
const byDutch = new Map(deck.map(c => [c.b, c]));
/** Sounds and affixes are no words to ask for. */
const asked = deck.filter(c => c.k !== 'sound' && !/^-|-$/.test(c.b));

const PLURAL_MARK = /\s*\((мн\.|pl\.|çoğ\.|plural|plur\.)\)$/;
const HINT = /\([^)]*\)/g;
const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const setKey = (words: string[]) => [...new Set(words)].sort().join(' ');

/** What a front says outside its hints, every word counted. */
const wordsOf = (front: string) => wordsIn(front.replace(PLURAL_MARK, '').replace(HINT, ''));
/** The words of its hints, together. */
const hintsOf = (front: string) => setKey(wordsIn((front.replace(PLURAL_MARK, '').match(HINT) ?? []).join(' ')));
/** Its senses, split at `; ` and at `, ` outside hints. */
const sensesOf = (front: string) => new Set(front.replace(PLURAL_MARK, '').split(/; |, (?![^(]*\))/)
  .map(sense => setKey(wordsIn(sense.replace(HINT, '')))).filter(Boolean));

/** How many words one says that the other does not, either way. */
function wordsApart(a: string[], b: string[]): number {
  const count = new Map<string, number>();
  for (const w of a) count.set(w, (count.get(w) ?? 0) + 1);
  for (const w of b) count.set(w, (count.get(w) ?? 0) - 1);
  return [...count.values()].reduce((sum, n) => sum + Math.abs(n), 0);
}

/** Share a sense, give the same hints and differ by one word at most. */
const readAlike = (a: string, b: string) =>
  [...sensesOf(a)].some(sense => sensesOf(b).has(sense)) && hintsOf(a) === hintsOf(b) && wordsApart(wordsOf(a), wordsOf(b)) <= 1;

const FORM = /(?:^|; )(?:мн\. ч\. от|уменьш\. от|форма от|женский род от|сравнительная степень от|превосходная степень от|порядковое от|причастие)[^:]*: ([^;(=]+?)(?: \(| =|;|$)/;
/** A card and every base its notes lead back to: forms carry their base's front. */
function familyOf(dutch: string): Set<string> {
  const family = new Set([dutch]);
  for (let base = FORM.exec(byDutch.get(dutch)?.n ?? '')?.[1]?.trim(); base && byDutch.has(base) && !family.has(base);
    base = FORM.exec(byDutch.get(base)!.n ?? '')?.[1]?.trim()) family.add(base);
  return family;
}
const related = (a: string, b: string) => a === `${b}e` || b === `${a}e` || [...familyOf(a)].some(x => familyOf(b).has(x));

/** A phrase built on a word, whose front adds what the phrase adds. */
const builtOn = (phrase: string, word: string) => {
  const inPhrase = new Set(wordsIn(phrase));
  const inWord = new Set(wordsIn(word));
  return inWord.size < inPhrase.size && [...inWord].every(w => inPhrase.has(w));
};
const phrasePair = (a: { dutch: string; front: string }, b: { dutch: string; front: string }) =>
  (builtOn(a.dutch, b.dutch) || builtOn(b.dutch, a.dutch)) && wordsApart(wordsOf(a.front), wordsOf(b.front)) > 0;

function alikeFronts(cards: { dutch: string; front: string }[]): string[] {
  const bySense = new Map<string, typeof cards>();
  for (const card of cards) for (const sense of sensesOf(card.front)) bySense.set(sense, [...(bySense.get(sense) ?? []), card]);
  const found = new Set<string>();
  for (const group of bySense.values()) {
    group.forEach((a, i) => group.slice(i + 1)
      .filter(b => readAlike(a.front, b.front) && !related(a.dutch, b.dutch) && !phrasePair(a, b))
      .forEach(b => found.add([`${a.dutch} «${a.front}»`, `${b.dutch} «${b.front}»`].sort().join(' ~ '))));
  }
  return [...found].sort();
}

describe('a front', () => {
  it('reads unlike every other in Russian', () => {
    expect(alikeFronts(asked.map(c => ({ dutch: c.b, front: c.f })))).toEqual([]);
  });

  for (const lang of ['en', 'es', 'pt', 'tr', 'ro']) {
    it(`reads unlike every other in ${lang}`, () => {
      const rows: Record<string, Row> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
      expect(alikeFronts(asked.filter(c => rows[c.id]).map(c => ({ dutch: c.b, front: rows[c.id]![0] })))).toEqual([]);
    });
  }

  // «dat kan» answers what was just said; «het kan» says a thing can be done.
  for (const lang of ['ru', 'en', 'es', 'pt', 'tr', 'ro']) {
    it(`has no sense within its look-alike's in «het kan» and «dat kan», in ${lang}`, () => {
      const rows: Record<string, Row> = lang === 'ru' ? {} : JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
      const frontOf = (dutch: string) => (lang === 'ru' ? byDutch.get(dutch)!.f : rows[byDutch.get(dutch)!.id]![0]);
      const [het, dat] = [frontOf('het kan'), frontOf('dat kan')];
      const within = (a: string, b: string) => a.split(' ').every(word => b.split(' ').includes(word));
      const overlapping = [...sensesOf(het)].flatMap(a => [...sensesOf(dat)].filter(b => within(a, b) || within(b, a)).map(b => `${a} ~ ${b}`));
      expect(overlapping).toEqual([]);
      expect(readAlike(het, dat)).toBe(false);
    });
  }
});
