// The extension lets node run scripts/audit-links.ts.
import { FORM_SEPARATOR } from './answer.ts';
import type { DeckCard } from './deck';

/** Note labels whose words a card derives from: `от: ver- (…) + kopen (…)`, `уменьш. от: het boek (…)`. */
const ORIGIN = ['от', 'from', 'deriva de', 'kökü', 'de la', 'уменьш. от', 'diminutive of', 'diminutivo de', 'küçültme', 'diminutiv de la'];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const labelsOf = (labels: string[]) => labels.map(escape).join('|');
/**
 * Any label names a card, `женский род от: de genoot`: a label list would miss every new one.
 * It may hold a gloss, `прошедшее (делал) от: …`, but never end on one: `invullen (заполнять): в, внутрь` is an example and its meaning.
 * A gender mark may stand before it: `pl. m. plural de: …`.
 */
const LABEL = /^((?:pl\. )?(?:[mfn]\.(?:\/[mfn]\.)? )?)((?:[^:()]|\([^()]*\)){0,59}?[^:()\s]): /;
const ORIGIN_LABEL = new RegExp(`^(${labelsOf(ORIGIN)})$`);
/** Labels calling a card a form of another: `форма от:`, `прошедшее (сделал) от:`, `просьба/приказ, от:`, `мн. ч. от:`. */
const FORM_LABEL = /^(форма(?: «[^»]*»)?|прошедшее \([^()]*\)|просьба\/приказ,|мн\. ч\.) от$/;

export interface Segment {
  text: string;
  /** Id of the card the text names. */
  link?: string;
  /** The meaning the note gives the named word. */
  gloss?: string;
}

export interface CardIndex {
  byId: Map<string, DeckCard>;
  bySide: Map<string, DeckCard[]>;
  /** Cards whose origin note names the card, with the meaning it gives. */
  derived: Map<string, Array<{ id: string; gloss?: string }>>;
  /** Cards whose other note labels name the card (a plural, a feminine, a word not to confuse it with), less those its own note links. */
  related: Map<string, Array<{ id: string }>>;
}

const key = (dutch: string) => dutch.trim().toLowerCase();
const ARTICLE = /^(de|het) /;

/** Parts of a reference list, split at ` + `, ` = `, `, ` and ` / ` outside the glosses. */
function partsOf(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === '(') depth++;
    else if (list[i] === ')') depth--;
    else if (depth === 0) {
      const separator = [' + ', ' = ', ', ', ' / '].find(s => list.startsWith(s, i));
      if (separator) {
        parts.push(list.slice(from, i), separator);
        i += separator.length - 1;
        from = i + 1;
      }
    }
  }
  return [...parts, list.slice(from)];
}

function resolve(index: CardIndex, dutch: string, gloss: string | undefined, self: string | undefined) {
  const bare = dutch.replace(ARTICLE, '');
  // An article as written is part of the word; an articleless word may name a noun of either article.
  const candidates = [dutch, ...(bare === dutch ? [`de ${bare}`, `het ${bare}`] : [])].map(k => index.bySide.get(key(k))).find(Boolean)?.filter(c => c.id !== self);
  if (!candidates?.length) return undefined;
  const g = gloss?.toLowerCase();
  if (!g) return candidates[0]!.id;
  const named = candidates.find(c => c.f.toLowerCase().includes(g) || g.includes(c.f.toLowerCase()));
  // A gloss may reword the front: «вести за собой» for «вести (за собой, куда-то)».
  const shared = (c: { f: string }) => wordsOf(c.f.toLowerCase()).filter(word => wordsOf(g).includes(word)).length;
  return (named ?? candidates.reduce((best, c) => (shared(c) > shared(best) ? c : best))).id;
}

const wordsOf = (text: string) => text.match(/\p{L}+/gu) ?? [];

/** The words of a reference list linked to their cards, glosses and separators as text. */
function linkList(list: string, index: CardIndex, self: string | undefined): Segment[] {
  return partsOf(list).flatMap((part, i) => {
    if (i % 2) return [{ text: part }];
    const [, dutch = part, rest = ''] = part.match(/^([^(]*?)(\s*\(.*)?$/) ?? [];
    const gloss = rest.match(/^\s*\((.*)\)$/)?.[1];
    const link = dutch && resolve(index, dutch, gloss, self);
    return [link ? { text: dutch, link, ...(gloss && { gloss }) } : { text: dutch }, { text: rest }];
  });
}

// Neighbouring text runs merge, so a line reads as plain text between its links.
const merged = (segments: Segment[]) =>
  segments.filter(s => s.text).reduce<Segment[]>((out, s) => {
    const last = out.at(-1);
    if (last && !last.link && !s.link) last.text += s.text;
    else out.push({ ...s });
    return out;
  }, []);

/** A note item, its referenced words linked to their cards. */
export function linkSegments(item: string, index: CardIndex, self?: string): Segment[] {
  const label = item.match(LABEL);
  if (!label) return [{ text: item }];
  return merged([{ text: label[0] }, ...linkList(item.slice(label[0].length), index, self)]);
}

/** A word's breakdown, `ver- (…) + kopen (…): букв. «…»`, its parts linked to their cards. */
export function linkBreakdown(text: string, index: CardIndex, self?: string): Segment[] {
  let depth = 0;
  const end = [...text].findIndex((c, i) => (depth += c === '(' ? 1 : c === ')' ? -1 : 0) === 0 && text.startsWith(': ', i));
  const list = end < 0 ? text : text.slice(0, end);
  return merged([...linkList(list, index, self), { text: text.slice(list.length) }]);
}

/** Note items: a line per `; ` item, as `noteLines` splits them. */
const itemsOf = (note: string) => note.split('\n').flatMap(line => line.replace(/^!/, '').split('; '));

function addSide(index: CardIndex, side: string, card: DeckCard) {
  const k = key(side);
  index.bySide.set(k, [...(index.bySide.get(k) ?? []), card]);
}

export function buildIndex(cards: DeckCard[]): CardIndex {
  const index: CardIndex = { byId: new Map(), bySide: new Map(), derived: new Map(), related: new Map() };
  for (const card of cards) {
    index.byId.set(card.id, card);
    addSide(index, card.b, card);
    if (card.b.includes(FORM_SEPARATOR)) for (const form of card.b.split(FORM_SEPARATOR)) addSide(index, form, card);
  }
  const named = new Map<string, Set<string>>();
  for (const card of cards) {
    for (const item of itemsOf(card.n ?? '')) {
      const label = item.match(LABEL)?.[2];
      if (!label) continue;
      for (const { link, gloss } of linkSegments(item, index, card.id)) {
        if (!link) continue;
        named.set(card.id, (named.get(card.id) ?? new Set()).add(link));
        if (ORIGIN_LABEL.test(label)) index.derived.set(link, [...(index.derived.get(link) ?? []), { id: card.id, ...(gloss && { gloss }) }]);
        else index.related.set(link, [...(index.related.get(link) ?? []), { id: card.id }]);
      }
    }
  }
  for (const [id, words] of index.related) {
    const unseen = words.filter(w => !named.get(id)?.has(w.id));
    if (unseen.length) index.related.set(id, unseen);
    else index.related.delete(id);
  }
  return index;
}

/** The card each form card is a form of, from its note: hij pakt → pakken. */
export function basesOf(index: CardIndex): Map<string, string> {
  const bases = new Map<string, string>();
  for (const card of index.byId.values()) {
    const item = itemsOf(card.n ?? '').find(i => FORM_LABEL.test(i.match(LABEL)?.[2] ?? ''));
    const base = item && linkSegments(item, index, card.id).find(s => s.link)?.link;
    if (base) bases.set(card.id, base);
  }
  return bases;
}

/** Every word built on the card or formed from it, at any depth, without the card itself. */
export function familyOfWord(index: CardIndex, bases: Map<string, string>, id: string): string[] {
  const formsOf = new Map<string, string[]>();
  for (const [form, base] of bases) formsOf.set(base, [...(formsOf.get(base) ?? []), form]);
  const seen = new Set([id]);
  const queue = [id];
  for (let next = queue.shift(); next; next = queue.shift()) {
    for (const child of [...(index.derived.get(next) ?? []).map(d => d.id), ...(formsOf.get(next) ?? [])]) {
      if (!seen.has(child)) { seen.add(child); queue.push(child); }
    }
  }
  seen.delete(id);
  return [...seen];
}

/** Words a note builds on the affix whose spelling shows it, in deck order, without a form of a word already listed: verkocht repeats verkopen. */
export function wordsWithAffix(index: CardIndex, affixId: string): DeckCard[] {
  const affix = index.byId.get(affixId);
  if (!affix?.b.match(/^-|-$/)) return [];
  const stem = affix.b.replace(/^-|-$/g, '');
  const shows = (card: DeckCard) => {
    const word = card.b.replace(ARTICLE, '');
    return affix.b.endsWith('-') ? word.startsWith(stem) : word.endsWith(stem);
  };
  // A formation label (`сравнительная степень от: groot + -er`) files the word under related.
  const ids = new Set([...(index.derived.get(affixId) ?? []), ...(index.related.get(affixId) ?? [])].map(w => w.id));
  const isFormOfListed = (id: string) => [...ids].some(other => other !== id && index.related.get(other)?.some(r => r.id === id));
  return [...index.byId.values()].filter(card => ids.has(card.id) && !isFormOfListed(card.id) && shows(card));
}
