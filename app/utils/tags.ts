import { cardsOf, type DeckCard, type DeckNode } from './deck';

/** Where a course card comes from: the Van Start book, the LINK 0 to A2 word list, or another card it is a form or part of. */
export const TAGS = ['book', 'a2', 'derived'] as const;
export type Tag = (typeof TAGS)[number];
export type TagSwitches = Partial<Record<Tag, boolean>>;
/** Book and A2 words are studied unless switched off; derived ones only once switched on or added. */
export const TAG_DEFAULTS: Readonly<Record<Tag, boolean>> = { book: true, a2: true, derived: false };

const isOn = (tag: Tag, tags: TagSwitches) => tags[tag] ?? TAG_DEFAULTS[tag];
/** No tag switched on brings it in: it is studied only once added. The learner's own cards carry no tag. */
export const isOptional = (card: Pick<DeckCard, 't'>, tags: TagSwitches) => !!card.t && !card.t.some(tag => isOn(tag, tags));

/** The deck without the optional cards that were not added to study. */
export function studiedCards(node: DeckNode, tags: TagSwitches, added: ReadonlySet<string>): DeckNode {
  const cards = node.cards?.filter(c => !isOptional(c, tags) || added.has(c.id));
  const children = node.children?.map(child => studiedCards(child, tags, added));
  return { ...node, ...(cards && { cards }), ...(children && { children }) };
}

/** Learned cards the switches leave out: added to study once, so tagging the deck takes nothing learned away. */
export function learnedOutOfStudy(node: DeckNode, tags: TagSwitches, learned: readonly string[]): string[] {
  const optional = new Set(cardsOf(node).filter(c => isOptional(c, tags)).map(c => c.id));
  return learned.filter(id => optional.has(id));
}
