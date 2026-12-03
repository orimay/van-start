import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIGUOUS, wordOf } from '../../tests/ambiguous';

type Card = { id: string; b: string; f: string; n?: string; xb?: string; xf?: string };
type Node = { cards?: Card[]; children?: Node[] };
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const deck = cardsOf(JSON.parse(readFileSync('public/deck.json', 'utf8')));
const LANGS = ['ru', 'en', 'es', 'pt', 'ro', 'tr'] as const;
const overlays = Object.fromEntries(LANGS.filter(lang => lang !== 'ru').map(lang => [lang,
  (JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')) as { cards: Record<string, string[]> }).cards]));
const frontIn = (lang: string, card: Card) => (lang === 'ru' ? card.f : overlays[lang]![card.id]![0]!);

/** The front's senses, split at `; ` and at `, ` outside brackets. */
const piecesOf = (front: string) => front.split(/; |, (?![^(]*\))/).map(piece => piece.trim());
/** A phrase's front is one sense, its commas included: «счёт, пожалуйста». */
const isPhrase = (card: Card) => /[ ,.!?]/.test(card.b.replace(/^(de|het) /, ''));
const sensesOf = (lang: string, card: Card) => (isPhrase(card) ? [frontIn(lang, card)] : piecesOf(frontIn(lang, card)));

/** The base card a form, plural, diminutive or imperative is made from. */
const baseOf = (card: Card) => (card.n ?? '').match(/(?:^|; )(?:форма от|мн\. ч\. от|уменьш\. от|просьба\/приказ, от): (.+?) \(/)?.[1];
const byDutch = new Map(deck.map(card => [card.b, card]));
const hintedWord = (lang: string, base: Card) => sensesOf(lang, base).some(piece => piece.replace(/ \(.*$/, '') in AMBIGUOUS[lang]!);
// A form whose own words already say which sense it is, in one language (`lang:dutch`) or in all (`dutch`).
const CLEAR = new Set([
  'ru:ik heb gebakken', // «я испёк»: только выпекать
  'hij is gehaald', // pulled out, picked up
  'ru:het keertje', // «разок»
  'ru:het groepje', // «группка»
  'ru:het zegeltje', // «наклейка»
  'ru:ik leg', // «я кладу»
  'ru:ik hoor', 'ru:jij hoort', 'ru:hij hoort', 'ru:ik heb gehoord', 'ru:jij hebt gehoord', // «слышу»: только слышать
  'ru:jij spaart', // «ты копишь»
  'tr:jij spaart', // biriktiriyorsun
  'voer telefoongesprekken', // the object says it: phone calls
  'noem de film', // name the film
  'ro:zet een kruis door', // the object says it: a cross
  'stel vragen over', // the object says it: questions
  'stel de volgende vragen', // the object says it: questions
  'pt:jij strijkt', 'pt:ik strijk', 'pt:ik heb gestreken', // passar roupa
  'hij eet', 'ik eet', 'wij aten', 'ik heb gegeten', 'jij hebt gegeten', 'ze hebben gegeten', // «ест», «ел»: только кушать
  'hij vindt', 'u vindt', 'zij vinden', 'ik heb gevonden', 'wij hebben gevonden', 'zij vinden het leuk', // находить, нравиться
  'hij stelt de vraag', // the object says it: the question
  'ru:hij heeft gemaakt', // «приготовил»
  'es:hij pakt', 'pt:hij pakt', // agarra, pega
  'pt:zet', 'ro:zet', 'ro:ik zet', 'pt:jij hebt gezet', 'ro:jij hebt gezet', // pôr, a pune
  'en:het busje', 'en:het plaatje', 'en:het kopje', 'en:het feestje', 'en:het bootje', 'en:het schoteltje', 'en:het stukje', 'en:het pakje', 'en:het potje', // minibus, picture, little cup...
  'en:wissel van rol', // switch roles
  'en:het maatje', 'en:hij rijdt', 'en:ik reed', 'en:wij reden', // buddy; drove, rode: a vehicle
  'pt:het plaatje', 'pt:jij vraagt', 'pt:u vraagt', 'pt:hij vraagt', 'pt:zij vraagt', 'pt:vraag aan', 'pt:ik mis', 'pt:zij mist', 'pt:het beeldje', 'pt:het maatje', // figura, você pergunta, sinto falta, estatueta, amigo
  'pt:hij stuurt', 'pt:ik heb gestuurd', 'pt:vaar', 'pt:hij is gevaren', 'pt:zij rijden', 'pt:wij reden', 'pt:het stukje', // manda, enviei, navegue, foi de barco, vão de carro, pedacinho
  'pt:jij verliest', 'pt:ik heb verloren', 'pt:verlies niet', // perder: both senses of verliezen
  'ro:het beeldje', // statuetă
  'ru:ik ga uit', 'ru:hij uitgaat', // развлекаться says which uitgaan
  'pt:hij wordt', 'pt:ik word', 'pt:hij werd', 'pt:zij werden', // se tornar says which worden
  'tr:het groepje', 'tr:het beeldje', // küçük grup, biblo
  'es:hij noemt', 'es:tik', 'es:hij speelt', 'es:ik speelde', 'es:wij speelden', // él nombra, ¡pulsa!, él juega, jugaba
  'es:het busje', 'es:het tijdje', 'es:het doosje', 'es:het bosje', 'es:het lijstje', // microbús, un rato, cajita, manojito, listita
  'es:het groepje', 'es:hij draagt', 'es:zij draagt', 'es:ik neem', 'es:vaste', 'es:ik heb genomen', 'es:hij hangt', 'es:zij hangen', // grupito, él lleva, me llevo, fijo, está colgado
  'en:ik loop', 'en:hij loopt', 'en:wij lopen', 'en:maak', 'en:zij maakt', 'en:ik maakte', 'en:hij noemt', 'en:zet', 'en:volg', 'en:hij volgt', // walk, make, name, put, follow
  'en:zij vertrekken', 'en:wij vertrekken', 'en:ik ben overgestapt', 'en:ik heb gedekt', 'en:het is gestegen', 'en:zij zijn gebroken', 'en:jij achterlaat', // depart, transferred, set the table, went up, broken, leave behind
  'pt:het busje', 'pt:het tijdje', 'pt:het cadeautje', 'pt:het doosje', 'pt:het blikje', 'pt:het pakje', 'pt:natuurlijke', 'pt:flinke', // van, algum tempo, presentinho, caixinha, latinha, pacotinho, natural, robusto
  'pt:ik lig', 'pt:hij ligt', 'pt:jij hebt gelegen', 'pt:ik hoor', 'pt:jij hoort', 'pt:hij hoort', 'pt:ik heb gehoord', 'pt:jij hebt gehoord', // está deitado, ouve
  'pt:hij draagt', 'pt:zij draagt', 'pt:hij speelt', 'pt:zij heeft geplakt', 'pt:jij achterlaat', // usa, veste, brinca, remendou, deixa para trás
  'ro:ik leer', 'ro:hij leert', 'ro:zij leerden', 'ro:ik heb geleerd', 'ro:ga', 'ro:ga je naar', 'ro:hij is gegaan', // învăț, du-te, mergi la…, a plecat
  'ro:ik loop', 'ro:hij loopt', 'ro:ik heb gelopen', 'ro:onze', 'ro:het is afgelopen', 'ro:het bosje', 'ro:het nootje', 'ro:ik heb genomen', // pe jos, nostru, s-a terminat, buchețel, alună, am luat
  'ro:vaste', 'ro:nette', 'ro:vaar', 'ro:hij is gevaren', 'ro:het bootje', 'ro:het keertje', 'ro:ik heb gedekt', 'ro:flinke', 'ro:het stukje', // permanent, îngrijit, navighează, bărcuță, o dată, am pus masa, zdravăn, bucățică
  'ro:hij vertrekt', 'ro:zij vertrekken', 'ro:wij vertrekken', 'ro:juiste', // pleacă, corect
  'tr:gauwe', 'tr:hele', 'tr:het rondje', 'tr:vele', 'tr:erge', 'tr:ik haal op', 'tr:haal op', 'tr:ik heb opgehaald', 'tr:zij halen op', 'tr:hij ophaalt', 'tr:hij vertrekt', 'tr:zij vertrekken', 'tr:wij vertrekken', 'tr:het stukje', 'tr:het zakje', // çabuk, bütün, küçük tur, birçok, kötü, gidip alıyor, yola çıkıyor, küçük parça, küçük poşet
]);

const noteIn = (lang: string, card: Card) => (lang === 'ru' ? card.n : overlays[lang]![card.id]![3]) ?? '';
const cardOf = (dutch: string) => byDutch.get(dutch) ?? byDutch.get(`de ${dutch}`) ?? byDutch.get(`het ${dutch}`);
/** `doen (делать)` in a note: a word with its gloss, one level of brackets inside. */
const GLOSS = /(?<![^\s:;,+])([a-z][a-z'-]*(?: [a-z][a-z'-]*)?) \(((?:[^()]|\([^()]*\))*)\)/g;

describe.each(LANGS)('a note in %s', (lang) => {
  it("glosses a card's ambiguous word with its hint", () => {
    const bare = deck.flatMap(card => [...noteIn(lang, card).matchAll(GLOSS)].filter(([, word, gloss]) => {
      const named = cardOf(word!);
      return named && (isPhrase(named) ? [gloss!] : piecesOf(gloss!)).some(piece => wordOf(piece) in AMBIGUOUS[lang]!);
    }).map(([match]) => `${card.b}: ${match}`));
    expect(bare).toEqual([]);
  });
});

describe.each(LANGS)('a front in %s', (lang) => {
  it('gives an ambiguous word a hint', () => {
    const bare = deck.filter(card => !/^-|-$/.test(card.b)).flatMap(card => sensesOf(lang, card)
      .filter(piece => wordOf(piece) in AMBIGUOUS[lang]!).map(piece => `${card.b}: ${piece}`));
    expect(bare).toEqual([]);
  });

  it('of a form gives a hint when its base needs one', () => {
    const bare = deck.filter((card) => {
      const base = byDutch.get(baseOf(card) ?? '');
      return base && hintedWord(lang, base) && !frontIn(lang, card).includes('(') && !CLEAR.has(`${lang}:${card.b}`) && !CLEAR.has(card.b);
    }).map(card => `${card.b}: ${frontIn(lang, card)}`);
    expect(bare).toEqual([]);
  });
});

/** A sound card's example line names its words in order: `Примеры: автобус, курс` for `de bus, de cursus`. */
const EXAMPLES: Record<string, RegExp> = { ru: /^Примеры?: /, en: /^Examples?: /, es: /^Ejemplos?: /, pt: /^Exemplos?: /, ro: /^Exemp(le|lu): /, tr: /^Örnek(ler)?: / };
const exampleIn = (lang: string, card: Card) => (lang === 'ru' ? card.xf : overlays[lang]![card.id]![1]) ?? '';
const listing = deck.filter(card => EXAMPLES.ru!.test(card.xf ?? ''));
/** The gloss is a sense of the word's own card, its hint dropped only when the bare word is not ambiguous. */
const glossesCard = (lang: string, gloss: string, card: Card) => sensesOf(lang, card).some(piece => piece === gloss
  || (piece.replace(/ \(.*$/, '') === gloss && !(wordOf(gloss) in AMBIGUOUS[lang]!)));

describe.each(LANGS)('an example list in %s', (lang) => {
  it('glosses each word as its own card', () => {
    expect(listing.length).toBeGreaterThan(50);
    const wrong = listing.flatMap((card) => {
      const line = exampleIn(lang, card);
      const words = card.xb!.split(', ');
      const glosses = line.replace(EXAMPLES[lang]!, '').replace(/\.$/, '').split(/, (?![^(]*\))/);
      if (!EXAMPLES[lang]!.test(line) || glosses.length !== words.length) return [`${card.b}: ${line}`];
      return words.flatMap((word, i) => {
        const named = byDutch.get(word);
        return named && !glossesCard(lang, glosses[i]!, named) ? [`${card.b}: ${word} (${glosses[i]})`] : [];
      });
    });
    expect(wrong).toEqual([]);
  });
});
