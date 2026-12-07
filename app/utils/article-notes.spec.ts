import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { articlesOf, explainsArticle as explains, noteLines, shownArticlesOf } from './deck';

interface Card { id: string; b: string; n?: string; p?: string }
interface Node { cards?: Card[]; children?: Node[] }
type Row = [string, string?, string?, string?, string?];
const deck: Node = JSON.parse(readFileSync('public/deck.json', 'utf8'));
const cardsOf = (n: Node): Card[] => [...(n.cards ?? []), ...(n.children ?? []).flatMap(cardsOf)];
const withArticle = cardsOf(deck).filter(c => /^(de|het) /.test(c.b));

/** The deck writes the article on every noun; a hint about dropping it talks a learner out of typing it. */
const DROPS_ARTICLE: Record<string, RegExp> = {
  ru: /без (артикля|de|het)/,
  en: /without (an? )?(article|de|het)|takes no article/,
  es: /sin (artículo|de |het )/,
  pt: /sem (artigo|de |het )/,
  tr: /artikelsiz|de'siz|het'siz/,
  ro: /fără (articol|de |het )/,
};

describe('a card with an article', () => {
  it('never hints at dropping it in Russian', () => {
    expect(withArticle.filter(c => DROPS_ARTICLE.ru!.test(c.n ?? '')).map(c => `${c.b}: ${c.n}`)).toEqual([]);
  });

  for (const lang of ['en', 'es', 'pt', 'tr', 'ro']) {
    it(`never hints at dropping it in ${lang}`, () => {
      const rows: Record<string, Row> = JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
      expect(withArticle.filter(c => DROPS_ARTICLE[lang]!.test(rows[c.id]?.[3] ?? '')).map(c => `${c.b}: ${rows[c.id]![3]}`)).toEqual([]);
    });
  }
});

/** A form of address, said alone when calling someone, with the noun it is as said with its article (and plural). */
const ADDRESS_NOUN: Record<string, string[]> = {
  mam: ['de mama'], mama: ['de mama'], papa: ['de papa'], meneer: ['de meneer'], mevrouw: ['de mevrouw'], schat: ['de schat', 'de schatten'],
};
/** A word mostly said of many at once, with how one of them is said. */
const ONE_OF_MANY: Record<string, string> = { 'de bloesem': 'een bloesem' };

describe('a form of address', () => {
  it('is its own part of speech', () => {
    expect(cardsOf(deck).filter(c => c.b in ADDRESS_NOUN).map(c => `${c.b}: ${c.p}`).sort()).toEqual(Object.keys(ADDRESS_NOUN).sort().map(b => `${b}: form of address`));
  });

  it.each(['ru', 'en', 'es', 'pt', 'tr', 'ro'])('names the noun with its article in %s', (lang) => {
    const rows: Record<string, Row> = lang === 'ru' ? {} : JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
    const silent = cardsOf(deck).filter(c => c.b in ADDRESS_NOUN)
      .filter(c => !ADDRESS_NOUN[c.b]!.every(form => ((lang === 'ru' ? c.n : rows[c.id]?.[3]) ?? '').includes(form))).map(c => c.b);
    expect(silent).toEqual([]);
  });
});

describe('a common noun', () => {
  it('writes its article', () => {
    expect(cardsOf(deck).filter(c => c.p === 'noun' && !/^(de|het) /.test(c.b)).map(c => c.b)).toEqual([]);
  });

  it('is a card of its own, never a sense of a bare word', () => {
    expect(cardsOf(deck).filter(c => c.ps?.includes('noun') && !/^(de|het) /.test(c.b)).map(c => c.b)).toEqual([]);
  });

  it('names a language with het', () => {
    const LANGUAGE = /^[а-яё]+ий (\(язык\)|язык)$/;
    expect(cardsOf(deck).filter(c => c.f.split('; ').some(s => LANGUAGE.test(s)) && !c.b.startsWith('het ')).map(c => c.b)).toEqual([]);
  });

  it.each(['ru', 'en', 'es', 'pt', 'tr', 'ro'])('said of many names how one is said in %s', (lang) => {
    const rows: Record<string, Row> = lang === 'ru' ? {} : JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards;
    const silent = cardsOf(deck).filter(c => c.b in ONE_OF_MANY)
      .filter(c => !((lang === 'ru' ? c.n : rows[c.id]?.[3]) ?? '').includes(ONE_OF_MANY[c.b]!)).map(c => c.b);
    expect(silent).toEqual([]);
  });
});

const VERB = /^een (\S+ )+(maken|nemen|bezoeken|boeken|plannen|kopen|verkopen|huren|verhuren|geven|stellen|voeren|schrijven|leggen|doen|vinden|leren|bestellen|opladen)$/;
/** Russian has no article: "совершить велопрогулку" reads as one particular ride unless the prompt says otherwise. */
const SAYS_ANY: Record<string, RegExp> = {
  ru: /нибудь|одн(им|у|о)\b|глазком/,
  tr: /\bbir\b/,
};

describe('a phrase doing something with een', () => {
  const phrases = cardsOf(deck).filter(c => VERB.test(c.b)) as (Card & { f: string })[];

  it('exists in the deck', () => {
    expect(phrases.length).toBeGreaterThan(30);
  });

  it('says in Russian that any one will do', () => {
    expect(phrases.filter(c => !SAYS_ANY.ru!.test(c.f)).map(c => `${c.b}: ${c.f}`)).toEqual([]);
  });

  it('puts bir in Turkish', () => {
    const rows: Record<string, Row> = JSON.parse(readFileSync('public/lang/tr.json', 'utf8')).cards;
    expect(phrases.filter(c => !SAYS_ANY.tr!.test(rows[c.id]![0])).map(c => `${c.b}: ${rows[c.id]![0]}`)).toEqual([]);
  });
});

const noteItems = (note?: string) => (note ? noteLines(note).map(l => l.text) : []);

describe('the articles of a card of two equal forms', () => {
  it('are those of each form, its leading one left out', () => {
    expect(articlesOf('het einde / het eind')).toEqual([]);
    expect(articlesOf('aan het einde van / aan het eind van')).toEqual(['het einde', 'het eind']);
  });

  it('shown in a translation are those of each form', () => {
    expect(shownArticlesOf('de centra / de centrums')).toEqual([]);
    expect(shownArticlesOf('de laatste dag / de laatste dagen')).toEqual(['de laatste']);
  });
});

/** Russian and Turkish have no definite article: a phrase says why it takes een (any one, first mention) or de/het (the known one, a set phrase). English, Spanish, Portuguese and Romanian show it with their own. */
describe('a phrase with an article', () => {
  const phrases = cardsOf(deck).filter(c => articlesOf(c.b).length);

  it('exists in the deck', () => {
    expect(phrases.length).toBeGreaterThan(400);
  });

  it('explains each article in its Russian note', () => {
    const missing = phrases.flatMap(c => articlesOf(c.b).filter(a => !noteItems(c.n).some(i => explains(i, a))).map(a => `${c.b}: ${a}`));
    expect(missing).toEqual([]);
  });

  it('explains each article in Turkish at its Russian twin', () => {
    const rows: Record<string, Row> = JSON.parse(readFileSync('public/lang/tr.json', 'utf8')).cards;
    const missing = phrases.flatMap(c => {
      const own = noteItems(rows[c.id]?.[3]);
      return articlesOf(c.b).filter(a => {
        const at = noteItems(c.n).findIndex(i => explains(i, a));
        return at < 0 || !explains(own[at] ?? '', a);
      }).map(a => `${c.b}: ${a}`);
    });
    expect(missing).toEqual([]);
  });
});
