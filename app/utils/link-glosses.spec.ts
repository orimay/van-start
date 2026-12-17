import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIGUOUS, wordOf } from '../../tests/ambiguous';
import { cardsOf, linkable, type DeckCard, type DeckNode } from './deck';
import { buildIndex, linkSegments } from './links';

const deck = JSON.parse(readFileSync('public/deck.json', 'utf8')) as DeckNode;
const cards = cardsOf(deck);
const index = buildIndex(linkable(deck));
const LANGS = ['ru', 'en', 'es', 'pt', 'tr', 'ro'] as const;
const overlays = Object.fromEntries(LANGS.filter(lang => lang !== 'ru').map(lang => [lang,
  (JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')) as { cards: Record<string, string[]> }).cards]));
const frontIn = (lang: string, card: DeckCard) => (lang === 'ru' ? card.f : overlays[lang]![card.id]![0]!);
const noteIn = (lang: string, card: DeckCard) => (lang === 'ru' ? card.n : overlays[lang]![card.id]![3]) ?? '';

/** Glosses that rightly say what no sense on the linked card says, each with the reason. */
const REVIEWED: Record<string, string> = {
  'welkom → wel': 'etymology: wel is "well" in the old sense',
  'de echtgenoot → echt': 'etymology: echt meant "marriage"',
  'doorverwijzen → door': 'the prefix sense "further", not the preposition',
  'hardop → op': 'op adds no sense of its own',
  'het liefst → het liefste': 'variant spelling, same meaning',
  'het liefste → het liefst': 'variant spelling, same meaning',
  'de timmerlieden → de timmerman': 'the gloss marks the plural irregular',
  'inmiddels → middel': 'etymology: middel meant "middle"',
  'aanstaande → aanstaan': 'the old sense "to be imminent" lives on only in the participle',
  'matig → de maat': 'the sense "measure" lives in the note of de maat, not its glosses',
  'wat vervelend → wat': 'exclamative wat is "how", a sense only the phrase has',
  'wat dacht u van deze? → van': 'denken van is "to think of", a sense only the phrase has',
  'ik heb er zin in → er': 'er stands for "it" with in, a sense the er card does not teach',
  'thuis → te': 'etymology: te meant "at"',
  'de tandpasta → de pasta': 'the compound takes the "paste" sense of pasta, not the food',
  'middelbaar → het middel': 'etymology: middel meant "middle"',
  'de middelvinger → het middel': 'etymology: middel meant "middle"',
  'de reis → de reizen': 'the gloss explains the s → z spelling',
  'het regent → regenen': 'a weather verb reads only as its clause',
  'regenachtig → regenen': 'a weather verb reads only as its clause',
  'het regende → regenen': 'a weather verb reads only as its clause',
  'het geld → gelden': 'etymology: gelden meant "to pay"',
  'de visboer → de boer': 'boer means "seller" only in compounds',
  'het gerecht → richten': 'etymology: richten meant "to prepare"',
  'weg → de weg': 'etymology: "on the way", so "away"',
  'de roltrap → rollen': 'the verb "to roll", which has no card of its own',
  'het dekbed → dekken': 'the compound takes the "cover" sense, which no card sense says',
};

/** A gloss that tells where the word came from or how it is used here, not one of its senses. */
const ORIGIN = /^(старое|сокращено|здесь|old|shortened|here|antig|acortado|encurtado|aquí|aqui|eski|kısalt|burada|vechi|scurtat|aici)/;

const normal = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').replace(/^[ .!?]+|[ .!?]+$/g, '');
const unbracketed = (text: string) => text.replace(/\s*\([^)]*\)/g, '');
const piecesOf = (text: string) => text.split(/[;,]/).map(normal).filter(Boolean);
/** Every wording a gloss may take from a front: the front, each sense with or without its hint, and each word of them. */
function wordingsOf(front: string) {
  const unlabelled = front.replace(/:[^;]*/g, '');
  return new Set([
    normal(front),
    ...front.split(';').flatMap(sense => [normal(sense), normal(unbracketed(sense))]),
    ...[...unlabelled.matchAll(/\(([^)]*)\)/g)].flatMap(([, hint]) => piecesOf(hint!)),
    ...piecesOf(unbracketed(unlabelled)),
    ...piecesOf(unlabelled.replace(/[()]/g, '')),
  ]);
}
/** Each piece of the gloss is a wording of the front, or one with a word more or less: `интересный` fits `интересный (о книге)`. */
function takesFrom(gloss: string, front: string) {
  const wordings = [...wordingsOf(front)];
  const fits = (piece: string) => wordings.some(w => w === piece || piece.startsWith(`${w} `) || w.startsWith(`${piece} `));
  return wordings.includes(normal(gloss)) || piecesOf(gloss).every(fits);
}
/** The front's words with their hints dropped. */
const headsOf = (front: string) => front.replace(/:[^;]*/g, '').split(/[;,](?![^(]*\))/).map(sense => sense.replace(/\s*\(.*$/, '').trim()).filter(Boolean);

const byWord = Map.groupBy(cards, card => card.b.toLowerCase());
/** Every `word (gloss)` in a note whose word has a card: `от: komen (приходить) + -end (-ющий)`. */
function linkedGlosses(lang: string) {
  return cards.flatMap(card => noteIn(lang, card).split('\n').flatMap(line => line.replace(/^!/, '').split('; '))
    .map(item => item.includes(': ') ? item.slice(item.indexOf(': ') + 2) : item)
    .flatMap(body => body.split(/ \+ | = |, (?![^()]*\))| \/ /))
    .flatMap((part) => {
      const [, word, gloss] = /^((?:de |het )?\S.*?) \(([^()]*)\)$/.exec(part.trim()) ?? [];
      if (!word || !gloss) return [];
      const spelled = word.toLowerCase();
      const linked = [spelled, ...(/^(de|het) /.test(spelled) ? [] : [`de ${spelled}`, `het ${spelled}`])]
        .flatMap(b => byWord.get(b) ?? []).filter(other => other.id !== card.id);
      return linked.length ? [{ hit: `${card.b} → ${word}`, gloss, linked }] : [];
    }));
}

/** `card → linked word` for every gloss in a language that no front of the card it links to says. */
function strayGlosses(lang: string) {
  return linkedGlosses(lang)
    .filter(({ gloss, linked }) => !ORIGIN.test(gloss.toLowerCase()) && !linked.some(card => takesFrom(gloss, frontIn(lang, card))))
    // An ambiguous word keeps its hint in a gloss, worded for the card at hand.
    .filter(({ linked }) => !linked.some(card => headsOf(frontIn(lang, card)).some(head => wordOf(head) in AMBIGUOUS[lang]!)))
    .map(({ hit, gloss }) => `${hit} (${gloss})`);
}

/** `card → word` for every bare linked word that both a de and a het card spell: `pad` reads as de pad (жаба), never het pad (тропинка). */
function bareHomonyms() {
  const spelled = new Set(cards.map(c => c.b.toLowerCase()));
  return cards.flatMap(card => (card.n ?? '').split('\n').flatMap(line => line.replace(/^!/, '').split('; '))
    .flatMap(item => linkSegments(item, index, card.id))
    .map(({ text, link }) => link && text.trim().toLowerCase())
    .filter((word): word is string => !!word && !spelled.has(word) && spelled.has(`de ${word}`) && spelled.has(`het ${word}`))
    .map(word => `${card.b} → ${word}`));
}

describe('a linked word', () => {
  it('carries its article when a de and a het card share its spelling', () => {
    expect(bareHomonyms()).toEqual([]);
  });
});

describe.each(LANGS)('a linked gloss in %s', (lang) => {
  it('takes its words from the card it links to, unless reviewed', () => {
    expect(strayGlosses(lang).filter(stray => !(stray.slice(0, stray.lastIndexOf(' (')) in REVIEWED))).toEqual([]);
  });
});

describe('a reviewed linked gloss', () => {
  it('is still in the deck', () => {
    const strays = new Set(LANGS.flatMap(strayGlosses).map(stray => stray.slice(0, stray.lastIndexOf(' ('))));
    expect(Object.keys(REVIEWED).filter(hit => !strays.has(hit))).toEqual([]);
  });
});
