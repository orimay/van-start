import { FORM_SEPARATOR, isCorrect, normalize, stripMarks, type Leniency } from '@/utils/answer';
import { lookalikes } from '@/utils/similar';

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const ARTICLE = /^(de|het|een)\s+/;
const LETTER = /\p{L}/u;
const SPACE = /\s/;
const AFFIX = /^-|-$/;

interface Plain { b: string; f: string; dutch: string; word: string; meanings: string[] }
/** Plain forms per card, built once: a search runs over the whole deck on every key. */
const plainCache = new WeakMap<object, Plain>();
function plainOf(card: { b: string; f?: string }): Plain {
  const f = card.f ?? '';
  let cached = plainCache.get(card);
  if (!cached || cached.b !== card.b || cached.f !== f) {
    const dutch = plain(card.b);
    cached = { b: card.b, f, dutch, word: dutch.replace(ARTICLE, ''), meanings: plain(f).split(/[;,] /) };
    plainCache.set(card, cached);
  }
  return cached;
}

/** Where the query starts in a word of the meaning, or -1. */
function wordStartIn(meaning: string, query: string) {
  for (let at = meaning.indexOf(query); at >= 0; at = meaning.indexOf(query, at + 1)) if (at === 0 || !LETTER.test(meaning[at - 1]!)) return at;
  return -1;
}

type Distance = [at: number, extra: number, side: number];
const byDistance = ([a1, a2, a3]: Distance, [b1, b2, b3]: Distance) => a1 - b1 || a2 - b2 || a3 - b3;
const byHitDistance = (a: Hit<unknown>, b: Hit<unknown>) => byDistance(a.distance, b.distance);
type Hit<T> = { card: T; distance: Distance };

/** How far a card is from the query: where it starts in the Dutch (compounds) or at a word of a meaning, then how much more the text holds; Dutch first among equals. */
function distanceOf(card: { b: string; f: string }, query: string, withArticle: boolean): Distance | undefined {
  const forms = plainOf(card);
  // Typed with its article, the query is read against the article too.
  const dutch = withArticle ? forms.dutch : forms.word;
  const at = dutch.indexOf(query);
  let best: Distance | undefined = at >= 0 ? [at, dutch.length - query.length, 0] : undefined;
  for (const meaning of forms.meanings) {
    const start = wordStartIn(meaning, query);
    if (start < 0) continue;
    const distance: Distance = [start, meaning.length - query.length, 1];
    if (!best || byDistance(distance, best) < 0) best = distance;
  }
  return best;
}

/** Cards whose Dutch word or native meaning holds the query, closest first, deck order among equals. */
export function matching<T extends { b: string; f: string }>(cards: readonly T[], query: string, limit = 30): T[] {
  const q = plain(query);
  if (!q) return [];
  const withArticle = ARTICLE.test(q);
  const hits: Hit<T>[] = [];
  for (const card of cards) {
    const distance = distanceOf(card, q, withArticle);
    if (distance) hits.push({ card, distance });
  }
  return hits.sort(byHitDistance).slice(0, limit).map(hit => hit.card);
}

const isAffix = (b: string) => AFFIX.test(b.trim());
/** The card shaped for `lookalikes`, built once per card. */
const asAnswerCache = new WeakMap<object, { id: string; b: string; answer: string }>();
function asAnswer<T extends { id: string; b: string }>(card: T): T & { answer: string } {
  let shaped = asAnswerCache.get(card);
  if (!shaped || shaped.answer !== card.b) {
    shaped = { ...card, answer: card.b };
    asAnswerCache.set(card, shaped);
  }
  return shaped as T & { answer: string };
}

/** Cards `card` may have been taken for: single words built on its word or it on theirs, then the ones looking most like it. */
export function suspects<T extends { id: string; b: string }>(card: { b: string }, cards: readonly T[], isKnown: (id: string) => boolean, limit = 8): T[] {
  const MIN_PART = 3;
  const word = plainOf(card).word;
  const ownAffix = isAffix(card.b);
  const isOneWord = !SPACE.test(word);
  const sharing: string[] = [];
  const lookable: (T & { answer: string })[] = [];
  for (const other of cards) {
    const its = plainOf(other).word;
    if (isOneWord && !SPACE.test(its) && Math.min(word.length, its.length) >= MIN_PART && (its.includes(word) || word.includes(its))) sharing.push(other.id);
    // An affix looks like an affix, a word like a word: a shared stem (tegen, tegen-) is caught above.
    if (isAffix(other.b) === ownAffix) lookable.push(asAnswer(other));
  }
  const alike = lookalikes(card.b, lookable, { count: limit, isKnown, random: () => 0 });
  for (const other of alike) sharing.push(other.id);
  const byId = new Map(cards.map(c => [c.id, c]));
  return [...new Set(sharing)].slice(0, limit).map(id => byId.get(id)!);
}

/** Text as written, hints and case included: only spacing and trailing punctuation are let go. */
const written = (text: string) => text.replace(/[‘’´`]/g, "'").replace(/\s+/g, ' ').replace(/[\s.!?;:]+$/, '').trim();

/** The answer, or one of its equal forms, passes `test`. */
function someVariant(answer: string, test: (variant: string) => boolean) {
  if (test(answer)) return true;
  if (!answer.includes(FORM_SEPARATOR)) return false;
  for (const variant of answer.split(FORM_SEPARATOR)) if (test(variant)) return true;
  return false;
}

/** Text without marks or the hyphen of a prefix or suffix (`terug-`, `-heid`); `e-mail` keeps its own. */
const bare = (text: string) => stripMarks(text).replace(/(?<=\p{L})-(?=\s|,|$)|(?<=^|\s)-(?=\p{L})/gu, '');

/**
 * The cards a wrong typed answer is the answer of. A form written exactly so is chosen on purpose (`terug-`, `één`),
 * but a plain one may also mean the marked forms it lacks when marks are ignored. Nothing written so: every card the leniency accepts.
 */
export function typedAs<T>(input: string, cards: readonly T[], answerOf: (card: T) => string, leniency: Leniency): T[] {
  const cased = { ignoreCase: leniency.ignoreCase, ignoreMarks: false };
  const typedText = written(input);
  const typedAsIs = leniency.ignoreCase ? typedText.toLowerCase() : typedText;
  const typedBare = normalize(bare(input), cased);
  const isTypedText = (variant: string) => written(variant) === typedText;
  const isTypedAsIs = (variant: string) => normalize(bare(variant), cased) === typedAsIs;
  const isTypedBare = (variant: string) => normalize(bare(variant), cased) === typedBare;
  const exact = typedText === '' ? [] : cards.filter(card => someVariant(answerOf(card), isTypedText));
  if (exact.length) {
    const chosen = new Set(exact);
    return cards.filter(card => chosen.has(card) || (leniency.ignoreMarks && someVariant(answerOf(card), isTypedAsIs)));
  }
  return cards.filter(card => isCorrect(input, answerOf(card), leniency) || (leniency.ignoreMarks && someVariant(answerOf(card), isTypedBare)));
}
