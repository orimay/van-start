import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Card = { id: string; b: string };
type Node = { id: string; name: string; cards?: Card[]; children?: Node[]; also?: string[] };
const deck: Node = JSON.parse(readFileSync('public/deck.json', 'utf8'));
const cardsOf = (node: Node): Card[] => [...(node.cards ?? []), ...(node.children ?? []).flatMap(cardsOf)];
const nodesOf = (node: Node): Node[] => [node, ...(node.children ?? []).flatMap(nodesOf)];
const chapters = deck.children!.filter(n => /^\d /.test(n.name));
const chapterOfCard = new Map(chapters.flatMap(chapter => cardsOf(chapter).map(c => [c.id, chapter.name])));
const byId = new Map(cardsOf(deck).map(c => [c.id, c]));
const sectionAt = (...names: string[]) => names.reduce((node, name) => node.children!.find(n => n.name.startsWith(name))!, deck);

describe('the words of other chapters met in a section', () => {
  it('are cards of the course', () => {
    expect(nodesOf(deck).flatMap(n => (n.also ?? []).filter(id => !byId.has(id)))).toEqual([]);
  });

  it('never come from the section own chapter', () => {
    const own = chapters.flatMap(chapter => nodesOf(chapter).flatMap(n => (n.also ?? []).filter(id => chapterOfCard.get(id) === chapter.name).map(id => `${n.name}: ${byId.get(id)!.b}`)));
    expect(own).toEqual([]);
  });

  it('hold a word of an earlier chapter used in the section examples', () => {
    const section = sectionAt('3 ', '3A', '09 ');
    expect(section.also?.map(id => byId.get(id)!.b)).toContain('de docent');
  });

  it('hold a word of an earlier chapter met on the part pages of the book', () => {
    expect(chapters.some(chapter => chapter.children!.some(part => part.also?.length))).toBe(true);
  });
});
