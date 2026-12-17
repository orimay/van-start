import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORM_SEPARATOR } from './answer';
import { cardsOf, type DeckCard, type DeckNode } from './deck';
import { formsOf } from './verb-forms';

const cards: DeckCard[] = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode);
const ORIGIN = /(?:^|; |\n!?)(?:уменьш\. )?от: /;
// No card for their parts yet: beetje is only ever een beetje, heleboel only een heleboel; boarding is English; the grammar terms are made of words with no card.
const NO_PART_CARD = new Set(['een beetje', 'een heleboel', 'de boarding time', 'het bijvoeglijk naamwoord', 'het voltooid deelwoord', 'het demonstratief pronomen']);
/** Equal forms on one back, `de keuze / de keus`, each read on its own. */
const equalFormsOf = (b: string) => b.split(FORM_SEPARATOR);
/** A name, `Den Haag`: every word capitalised. */
const isName = (b: string) => /^\p{Lu}\S*(?: \p{Lu}\S*)*$/u.test(b);
/** A phrase: several words in every form, not a sentence, not a name. */
const isPhrase = (c: DeckCard) =>
  (!c.k || c.k === 'combination') && equalFormsOf(c.b).every(form => form.replace(/^(de|het) /, '').includes(' ')) && !isName(c.b);

describe('a phrase card', () => {
  it('names the cards it is made of', () => {
    expect(cards.filter(c => isPhrase(c) && !NO_PART_CARD.has(c.b) && !partsIn(c.n ?? '', SPLIT.ru!).length).map(c => c.b)).toEqual([]);
  });

  it('is exempt only while it has no part card', () => {
    expect([...NO_PART_CARD].filter(b => ORIGIN.test(cards.find(c => c.b === b)?.n ?? ''))).toEqual([]);
  });
});

/** The same words as a set, so `klopt dat?` meets `dat klopt`. */
const wordSetOf = (b: string) => [...new Set(b.toLowerCase().replace(/[?!.,]/g, '').split(' '))].sort().join(' ');
const cardsByWordSet = Map.groupBy(cards, c => wordSetOf(c.b));

describe('a question turning a statement around', () => {
  it('names the statement or its parts', () => {
    const turned = cards.filter(c => !c.k && c.b.endsWith('?')).flatMap(question => (cardsByWordSet.get(wordSetOf(question.b)) ?? [])
      .filter(statement => statement !== question).map(statement => ({ question, statement })));
    expect(turned.filter(({ question, statement }) => {
      const named = new Set(partsIn(question.n ?? '', SPLIT.ru!));
      return !named.has(statement.b) && !partsIn(statement.n ?? '', SPLIT.ru!).every(part => named.has(part));
    }).map(({ question }) => question.b)).toEqual([]);
  });
});

const LANGS = ['en', 'es', 'pt', 'tr', 'ro'] as const;
const rowsOf = (lang: string): Record<string, string[]> => JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
const SPLIT: Record<string, RegExp> = {
  ru: /^(?:[^:]{0,60} )?от: (.+)$/,
  en: /^(?:[^:]{0,60} )?(?:from|of): (.+)$/,
  es: /^[^:]{0,60} de: (.+)$/,
  pt: /^[^:]{0,60} de: (.+)$/,
  tr: /^(?:[^:]{0,60} )?(?:kökü|biçimi): (.+)$/,
  ro: /^[^:]{0,60}(?:de la|lui): (.+)$/,
};
const SKIP = new Set(['de', 'het', 'een', "'s", 'ik', 'jij', 'je', 'u', 'hij', 'zij', 'ze', 'wij', 'we', 'jullie', 'me', 'zich', 'ons']);
/** Words fused from two: te den once was ten. */
const FUSED: Record<string, string[]> = { ten: ['te', 'den'], ter: ['te', 'der'] };
const itemsOf = (note: string) => note.split('\n').flatMap(line => line.replace(/^!/, '').split('; '));
const unglossed = (part: string) => part.replace(/ \((?:[^()]|\([^()]*\))*\)/g, '').trim().toLowerCase();
/** The Dutch words a note splits the card into, `от: a (…) + b (…) = c (…)`. */
const partsIn = (note: string, split: RegExp) =>
  itemsOf(note).flatMap(item => split.exec(item)?.[1]?.split(/ \+ | = /).map(unglossed) ?? []);
/** Words a note explains on their own, `verenigd — «объединённые»`. */
const glossedIn = (note: string) => itemsOf(note).filter(item => / [—=] /.test(item) && !item.includes(': ')).flatMap(item => item.split(/ [—=] /)[0]!.toLowerCase().split(' '));
const lemmasOf = (w: string) => {
  const stem = w.slice(0, -1);
  return [w, ...(w.endsWith('e') ? [stem, stem.replace(/([^aeiou])\1$/, '$1'), stem.replace(/^(.*[^aeiou])([aeou])([^aeiou])$/, '$1$2$2$3')] : []),
    ...(w.endsWith('en') ? [w.slice(0, -2)] : []), ...(w.endsWith('s') ? [stem] : [])];
};
const wordsOf = (b: string) => b.toLowerCase().replace(/[?!.,]/g, '').split(' ').map(w => w.replace(/^-|-$/g, '')).filter(w => !SKIP.has(w) && /\p{L}/u.test(w) && !/^\d/.test(w));
const multiWord = cards.filter(c => c.k !== 'sentence' && equalFormsOf(c.b).some(form => wordsOf(form).length > 1) && partsIn(c.n ?? '', SPLIT.ru!).length && !/мн\. ч\. от: /.test(c.n ?? ''));

/** The words of the card its note does not account for: not named, not a form of a named verb, not glossed, not a compound of those. */
const unnamedIn = (c: DeckCard) => {
  const parts = partsIn(c.n ?? '', SPLIT.ru!);
  const known = new Set([...parts, ...parts.flatMap(p => p.split(' ')), ...glossedIn(c.n ?? '')].map(w => w.replace(/^-|-$/g, '').replace(/^(de|het) /, '')));
  for (const p of parts) for (const form of formsOf(p).keys()) for (const w of form.split(' ')) known.add(w);
  const isKnown = (w: string): boolean => lemmasOf(w).some(l => known.has(l)) || (FUSED[w]?.every(isKnown) ?? false);
  const isCompound = (w: string) => [...w].some((_, i) => i > 1 && i < w.length - 1 && isKnown(w.slice(0, i)) && isKnown(w.slice(i)));
  return wordsOf(c.b).filter(w => !isKnown(w) && !isCompound(w));
};

describe('a multi-word card', () => {
  it('names every word it is made of', () => {
    expect(multiWord.map(c => ({ card: c.b, unnamed: unnamedIn(c) })).filter(r => r.unnamed.length)).toEqual([]);
  });

  it.each(LANGS)('names the same parts in %s', (lang) => {
    const rows = rowsOf(lang);
    const differ = multiWord.filter(c => partsIn(rows[c.id]?.[3] ?? '', SPLIT[lang]!).join(' + ') !== partsIn(c.n ?? '', SPLIT.ru!).join(' + '));
    expect(differ.map(c => [c.b, partsIn(c.n ?? '', SPLIT.ru!), partsIn(rows[c.id]?.[3] ?? '', SPLIT[lang]!)])).toEqual([]);
  });
});

const tokensOf = (form: string) => form.toLowerCase().replace(/[?!.,]/g, '').split(' ').filter(Boolean);
/** Several words that make a card of their own: not a noun with its article, `de keuze`, nor a verb form, `ik heb`. */
const isWordGroup = (form: string) => tokensOf(form).length > 1 && !/^(de|het) \S+$/.test(form) && !form.includes('...') && !/^(ik|jij|je|hij|zij|ze|u|we|wij|jullie) /.test(form);
const groupForms = cards.filter(card => card.p !== 'verb').flatMap(card => equalFormsOf(card.b).filter(isWordGroup).map(form => ({ card, words: tokensOf(form) })));
const groupsByFirstWord = Map.groupBy(groupForms, group => group.words[0]!);
/** The cards whose words stand together inside this card's words. */
const heldBy = (card: DeckCard) => new Set(equalFormsOf(card.b).flatMap((form) => {
  const words = tokensOf(form);
  return words.flatMap((word, at) => (groupsByFirstWord.get(word) ?? [])
    .filter(group => group.card !== card && group.words.length < words.length && group.words.every((w, i) => words[at + i] === w))
    .map(group => group.card));
}));
const holds = (card: DeckCard, part: DeckCard) => heldBy(card).has(part);
/** The widest cards inside a card: `hoe gaat het met jou?` holds hoe gaat het and met jou, met alone is a word of those. */
const partCardsOf = (card: DeckCard) => {
  const inside = [...heldBy(card)];
  return inside.filter(part => !inside.some(wider => wider !== part && holds(wider, part)));
};
const namesCard = (card: DeckCard, part: DeckCard) => {
  const named = new Set(partsIn(card.n ?? '', SPLIT.ru!));
  return [part.b, ...equalFormsOf(part.b)].some(form => named.has(form.toLowerCase()));
};
/** The same words, another sense: each with the reason. */
const NOT_A_PART: Record<string, string> = {
  'gefeliciteerd met je verjaardag → met je': 'je is "your"',
  'ben je druk met je werk? → met je': 'je is "your"',
  'ben jij al bijna klaar met je werk? → met je': 'je is "your"',
  'hoe gaat het nu met je Nederlands? → met je': 'je is "your"',
  'ze praat met haar leerlingen → met haar': 'haar is "her"',
  'gaan jullie met jullie auto naar het feest? → met jullie': 'jullie is "your"',
  'vrienden maken afspraken → vrienden maken': 'friends make, not making friends',
  'komt dat jou ook goed uit? → ook goed': 'goed uitkomen, to suit',
  'de garnalencocktail smaakt ook goed → ook goed': 'goed smaken, to taste good',
  'hij staat u ook goed → ook goed': 'goed staan, to suit',
  'zegt u het maar → zegt u?': 'go ahead, not a request to repeat',
  'met veel plezier → veel plezier': 'much pleasure, not a wish',
  'ja, goed idee → ja goed': 'ja and goed idee',
  'dan hebt u een afspraak op dinsdag om 10:00 uur → op dinsdag': 'a single Tuesday, not every one',
};

describe('a card holding another card', () => {
  it('names it among its parts', () => {
    const unnamed = cards.flatMap(card => partCardsOf(card).filter(part => !namesCard(card, part)).map(part => `${card.b} → ${part.b}`));
    expect(unnamed.filter(pair => !(pair in NOT_A_PART))).toEqual([]);
  });

  it('is exempt only while it holds that card unnamed', () => {
    const byBack = new Map(cards.map(card => [card.b, card]));
    const stale = Object.keys(NOT_A_PART).filter((pair) => {
      const [whole, part] = pair.split(' → ').map(b => byBack.get(b!));
      return !whole || !part || !partCardsOf(whole).includes(part) || namesCard(whole, part);
    });
    expect(stale).toEqual([]);
  });
});

const lessonsOf = (node: DeckNode): DeckCard[][] => [...(node.cards?.length ? [node.cards] : []), ...(node.children ?? []).flatMap(lessonsOf)];
const cardByForm = new Map(cards.flatMap(card => [card.b, ...equalFormsOf(card.b)].map(form => [form.toLowerCase(), card] as const)).reverse());

describe('a card in a lesson', () => {
  it('comes after the cards it is made of', () => {
    const early = lessonsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode).flatMap(lesson => lesson.flatMap((card, at) =>
      partsIn(card.n ?? '', SPLIT.ru!).map(part => cardByForm.get(part)).filter(part => part && part !== card && lesson.indexOf(part) > at).map(part => `${card.b} → ${part!.b}`)));
    expect(early).toEqual([]);
  });
});
