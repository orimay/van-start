import { describe, expect, it } from 'vitest';
import type { DeckNode } from './deck';
import { learnedOutOfStudy, studiedCards } from './tags';

const tree: DeckNode = {
  id: 'root',
  name: 'root',
  children: [
    {
      id: 'a',
      name: 'A',
      cards: [
        { id: 'book', f: 'дом', b: 'het huis', t: ['book'] },
        { id: 'both', f: 'кот', b: 'de kat', t: ['book', 'a2'] },
        { id: 'a2', f: 'собака', b: 'de hond', t: ['a2'] },
        { id: 'form', f: 'дома', b: 'de huizen', t: ['derived'] },
        { id: 'own', f: 'сад', b: 'de tuin' },
      ],
    },
  ],
};
const ids = (node: DeckNode): string[] => [...(node.cards ?? []).map(c => c.id), ...(node.children ?? []).flatMap(ids)];

describe('the studied deck', () => {
  it('holds the book and A2 cards and the learner\'s own, the derived ones left out', () => {
    expect(ids(studiedCards(tree, {}, new Set()))).toEqual(['book', 'both', 'a2', 'own']);
  });

  it('leaves out a tag switched off, keeping a card another tag brings in', () => {
    expect(ids(studiedCards(tree, { a2: false }, new Set()))).toEqual(['book', 'both', 'own']);
  });

  it('takes in a tag switched on', () => {
    expect(ids(studiedCards(tree, { derived: true }, new Set()))).toEqual(['book', 'both', 'a2', 'form', 'own']);
  });

  it('takes in a card added to study', () => {
    expect(ids(studiedCards(tree, { book: false }, new Set(['form', 'book'])))).toEqual(['book', 'both', 'a2', 'form', 'own']);
  });
});

describe('learned cards out of study', () => {
  it('are the learned ones no tag switched on brings in', () => {
    expect(learnedOutOfStudy(tree, {}, ['form', 'book', 'own', 'gone'])).toEqual(['form']);
  });
});
