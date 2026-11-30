import type { DeckNode } from './deck';

/** The sections set aside under the frozen ids, their subsections included, and every card in them. */
export function frozenIn(root: DeckNode, frozen: readonly string[]): { sections: Set<string>; cards: Set<string> } {
  const ids = new Set(frozen);
  const sections = new Set<string>();
  const cards = new Set<string>();
  const walk = (node: DeckNode, cold: boolean) => {
    const isCold = cold || ids.has(node.id);
    if (isCold) {
      sections.add(node.id);
      for (const card of node.cards ?? []) cards.add(card.id);
    }
    for (const child of node.children ?? []) walk(child, isCold);
  };
  walk(root, false);
  return { sections, cards };
}
