import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORM_SEPARATOR } from './answer';

type Card = { id: string; b: string; f: string; p?: string };
type Node = { cards?: Card[]; children?: Node[] };
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));

const SUBJECT = new Set('ik jij je u hij zij ze wij we jullie het er daar men'.split(' '));
const AUXILIARY = new Set('heb hebt heeft hebben ben bent is zijn wordt worden'.split(' '));
/** What a verb carries along: its particle or the preposition it takes. */
const TRAILING = new Set('op aan af uit mee in weg terug toe om door over na bij voor samen thuis met naar van tegen'.split(' '));

/** The words left once the subject, zich, the auxiliary of a participle (ik heb gefietst, hij opgeruimd heeft), and trailing particles are dropped. */
function verbWords(b: string) {
  let words = b.toLowerCase().split(' ').filter(w => w !== 'zich');
  if (SUBJECT.has(words[0]!)) words = words.slice(1);
  if (words.length === 2) words = words.filter(w => !AUXILIARY.has(w));
  while (words.length > 1 && TRAILING.has(words.at(-1)!)) words = words.slice(0, -1);
  return words;
}

describe('a verb card', () => {
  // foto's maken, pijn doen and het licht uitdoen are phrases: a verb tint on them reads as one more verb.
  it('is one verb, with only its subject, zich, particle or preposition around it', () => {
    // thuis blijven is thuisblijven spelled apart.
    const isOneVerb = (form: string, forms: string[]) => verbWords(form).length === 1 || forms.includes(form.replaceAll(' ', ''));
    const phrases = deck.filter(c => c.p === 'verb' && !c.b.includes(',') && !c.b.split(FORM_SEPARATOR).every((form, _, forms) => isOneVerb(form, forms)));
    expect(phrases.map(c => c.b)).toEqual([]);
  });
});

/** Modals take no `to` in English; `teken` (draw!) and `aangeboden` (offered) are forms, not infinitives. */
const BARE = new Set(['kunnen', 'zullen', 'teken', 'aangeboden']);

describe('an English infinitive front', () => {
  it('carries to', () => {
    const en: Record<string, [string?]> = JSON.parse(readFileSync('public/lang/en.json', 'utf8')).cards;
    const bare = deck.filter(c => c.p === 'verb' && /^(zich )?[a-z]+en$/.test(c.b) && !BARE.has(c.b))
      .map(c => `${c.b}: ${en[c.id]?.[0]}`).filter(line => !line.includes(': to '));
    expect(bare).toEqual([]);
  });
});

/** Pieces of an infinitive front that are not verbs: zijn is also his, moeten is must, ervaren is also experienced. */
const NOT_VERB = new Set(['his', 'must', 'experienced']);

describe('an English infinitive front', () => {
  it('carries to before every verb it lists', () => {
    const en: Record<string, [string?]> = JSON.parse(readFileSync('public/lang/en.json', 'utf8')).cards;
    const bare = deck.filter(c => c.p === 'verb' && en[c.id]?.[0]?.startsWith('to '))
      .flatMap(c => (en[c.id]?.[0] ?? '').replace(/\([^()]*\)/g, '').split(/[,;]/).map(piece => piece.trim())
        .filter(piece => piece && !piece.startsWith('to ') && !NOT_VERB.has(piece)).map(piece => `${c.b}: ${piece}`));
    expect(bare).toEqual([]);
  });
});

/** What may follow a verb in an English gloss without being one: must, a sense's hint, a register. */
const GLOSS_TAIL = /^(must|finishing|taking|experienced|of|like|literary|old|literally|once)\b/;

describe('an English verb gloss in a note', () => {
  it('carries to before every verb it lists', () => {
    const en: Record<string, string[]> = JSON.parse(readFileSync('public/lang/en.json', 'utf8')).cards;
    const bare = Object.values(en).flatMap(row => [row[3], row[4]]).flatMap(note => [...(note ?? '').matchAll(/\((to [^()]*)\)/g)])
      .filter(([, gloss]) => gloss!.split(/[,;] /).slice(1).some(piece => !piece.startsWith('to ') && !GLOSS_TAIL.test(piece)))
      .map(([match]) => match);
    expect(bare).toEqual([]);
  });
});
