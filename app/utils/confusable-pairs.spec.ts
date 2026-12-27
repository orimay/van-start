import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Card = { b: string; f: string; n?: string; k?: string };
type Node = { cards?: Card[]; children?: Node[] };
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));

const FORM = /(^|; )(мн\. ч\. от|уменьш\. от|форма от|женский род от|сравнительная степень от|превосходная степень от|порядковое от|причастие)/;
/** A single word of its own: no sound, phrase, affix, plural or form of another card. */
const isBase = (card: Card) =>
  card.k !== 'sound' && !/[ ,.!?]/.test(card.b.replace(/^(de|het) /, '')) && !/^-|-$/.test(card.b) && !/\(мн\.\)/.test(card.f) && !FORM.test(card.n ?? '');
/** The front's senses, split at `; ` and at `, ` outside brackets. */
const piecesOf = (front: string) => front.split(/; |, (?![^(]*\))/).map(s => s.trim());
const LABEL = /^(от|не путать с|синоним|вариант|родственное|форма от|мн\. ч\. от|уменьш\. от|женский род от|процесс): ?/;
/** Every card a note's reference items name. */
const namesIn = (note: string) => new Set(note.split('\n')[0]!.split('; ').filter(item => LABEL.test(item))
  .flatMap(item => item.replace(LABEL, '').split(/, (?![^(]*\))| \+ /)).map(name => name.replace(/ \(.*$/, '').trim()));
const confusables = (card: Card) => new Set((card.n ?? '').split('\n')[0]!.split('; ').filter(item => item.startsWith('не путать с: '))
  .flatMap(item => item.slice(13).split(/, (?![^(]*\))/)).map(name => name.replace(/ \(.*$/, '').trim()));

// Pairs whose shared word means one thing apart from the context the front already gives
const DIFFERENT = new Set([
  'ha|over', 'de verzorger|die',
]);

// Pairs learners mix up though their fronts differ: one Russian word covers both
const MIXED = [['het spel', 'de game'], ['hoog', 'lang'], ['hoge', 'lange'], ['zich', 'zichzelf'], ['praten', 'spreken'], ['allebei', 'beiden'], ['allebei', 'beide'], ['leiden', 'lijden'], ['het pak', 'pak'], ['de bladen', 'de bladeren'], ['letten op', 'opletten'], ['met ze', 'met haar'], ['met ze', 'ermee']];

const bases = deck.filter(isBase);
const keyOf = (a: Card, b: Card) => [a.b, b.b].sort().join('|');
const pairs = bases.flatMap((a, i) => bases.slice(i + 1).flatMap((b) => {
  const shared = piecesOf(a.f).filter(piece => !piece.includes('(') && piecesOf(b.f).includes(piece));
  return shared.length ? [{ a, b, shared }] : [];
}));

describe('two cards whose fronts share a sense', () => {
  it('name each other in their notes', () => {
    const unnamed = pairs.filter(({ a, b }) => !DIFFERENT.has(keyOf(a, b)) && !(namesIn(a.n ?? '').has(b.b) && namesIn(b.n ?? '').has(a.b)))
      .map(({ a, b, shared }) => `${shared.join('/')}: ${a.b} | ${b.b}`);
    expect(unnamed).toEqual([]);
  });

  it('each say how they differ when they are told apart', () => {
    const plain = (card: Card) => (card.n ?? '').split('\n')[0]!.split('; ').some(item => !LABEL.test(item));
    const bare = bases.filter(card => confusables(card).size && !plain(card)).map(card => card.b);
    expect(bare).toEqual([]);
  });

  it('are told apart, like pairs one Russian word covers', () => {
    const byWord = new Map(deck.map(card => [card.b, card]));
    const unnamed = MIXED.filter(([a, b]) => !(confusables(byWord.get(a!)!).has(b!) && confusables(byWord.get(b!)!).has(a!)))
      .map(pair => pair.join(' | '));
    expect(unnamed).toEqual([]);
  });

  it('are listed as different only while they share a sense', () => {
    const stale = [...DIFFERENT].filter(key => !pairs.some(({ a, b }) => keyOf(a, b) === key));
    expect(stale).toEqual([]);
  });
});

const byWord = new Map(deck.map(card => [card.b, card]));
const BASE_OF = /^(форма от|мн\. ч\. от|просьба\/приказ, от): (.+)$/;
/** The card a form stands for: the base its note names, followed down to a word of its own. */
const baseOf = (word: string): string => {
  const item = (byWord.get(word)!.n ?? '').split('\n')[0]!.split('; ').map(it => BASE_OF.exec(it)?.[2]).find(Boolean);
  const base = item?.replace(/ \(.*$/, '').trim();
  return base && byWord.has(base) ? baseOf(base) : word;
};
// A word hiding an old look-alike inside: the plain word needn't warn back
const ONE_WAY = new Set(['tegenwoordig|het woord']);

describe('a card one note warns about', () => {
  it('warns back about that note\'s card', () => {
    const oneWay = deck.flatMap(card => [...confusables(card)].filter(word => byWord.has(word)).flatMap((word) => {
      const [from, to] = [baseOf(card.b), baseOf(word)];
      const warnedBack = [word, to].some(it => [...confusables(byWord.get(it)!)].some(back => baseOf(back) === from || back === card.b));
      return from === to || warnedBack || ONE_WAY.has(`${from}|${to}`) ? [] : [`${from} -> ${to}`];
    }));
    expect([...new Set(oneWay)].sort()).toEqual([]);
  });
});

describe('a look-alike a note warns about', () => {
  it('is not also shown as an example of the card', () => {
    const doubled = deck.flatMap(card => (card.n ?? '').split('; ')
      // One `word — gloss` pair; `A — x, B — y` contrasts the two and stays
      .filter(item => item.split(' — ').length === 2 && [...confusables(card)].includes(item.split(' — ')[0]!))
      .map(item => `${card.b}: ${item}`));
    expect(doubled).toEqual([]);
  });
});

type Overlay = { cards: Record<string, string[]> };
const IDS = new Map(deck.map(card => [card, (card as Card & { id: string }).id]));
/** Each language's front and note of a card, and how its notes name a look-alike. */
const SIDES = [
  { lang: 'ru', label: 'не путать с: ', sides: (card: Card) => [card.f, card.n ?? ''] },
  ...([['en', "don't confuse with: "], ['es', 'no confundir con: '], ['pt', 'não confundir com: '], ['ro', 'a nu se confunda cu: '], ['tr', 'karıştırma: ']] as const).map(([lang, label]) => {
    const rows = (JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')) as Overlay).cards;
    return { lang, label, sides: (card: Card) => [rows[IDS.get(card)!]?.[0] ?? '', rows[IDS.get(card)!]?.[3] ?? ''] };
  }),
];
const plainOf = (text: string) => text.toLowerCase().replace(/ё/g, 'е').trim();
/** A front's senses, their hints dropped, and each hint's own pieces. */
const sensesOf = (front: string) => new Set([
  ...front.split(/[;,](?![^(]*\))/).map(sense => plainOf(sense.replace(/\s*\(.*$/, ''))),
  ...[...front.matchAll(/\(([^()]*)\)/g)].flatMap(([, hint]) => hint!.split(/[;,]/).map(plainOf)),
].filter(Boolean));

describe.each(SIDES)('a look-alike named in $lang', ({ label, sides }) => {
  it('is glossed by a sense the card itself lacks', () => {
    const same = deck.flatMap((card) => {
      const [front, note] = sides(card);
      const own = sensesOf(front!);
      return note!.split('\n').flatMap(line => line.split('; ')).filter(item => item.startsWith(label))
        .flatMap(item => item.slice(label.length).split(/, (?![^(]*\))/))
        .filter(named => / \(([^()]*)\)$/.test(named) && / \(([^()]*)\)$/.exec(named)![1]!.split(/[;,]/).map(plainOf).every(piece => own.has(piece)))
        .map(named => `${card.b} -> ${named}`);
    });
    expect(same).toEqual([]);
  });
});
