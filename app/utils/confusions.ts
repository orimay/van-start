/** Cards the learner mixed up, each listing the others; a link goes both ways. */
export type Confusions = Record<string, string[]>;

/** Linked again, a card moves to the end: the list runs oldest to newest. */
const adding = (list: string[] | undefined, id: string) => [...(list ?? []).filter(x => x !== id), id];
function removing(all: Confusions, id: string, other: string): Confusions {
  const rest = all[id]?.filter(x => x !== other) ?? [];
  const { [id]: _, ...others } = all;
  return rest.length ? { ...others, [id]: rest } : others;
}

export const linked = (all: Confusions, a: string, b: string): Confusions =>
  a === b ? all : { ...all, [a]: adding(all[a], b), [b]: adding(all[b], a) };

export const unlinked = (all: Confusions, a: string, b: string): Confusions => removing(removing(all, a, b), b, a);

/** A mix-up of two forms holds for their bases too: hij pakt with hij neemt mixes up pakken and nemen. */
export function withBases(all: Confusions, bases: Map<string, string>): Confusions {
  let out = all;
  for (const [a, others] of Object.entries(all))
    for (const b of others) {
      const [x, y] = [bases.get(a), bases.get(b)];
      if (x && y) out = linked(out, x, y);
    }
  return out;
}

/** Off both ends, with every pair of forms that mixes the two up through their bases. */
export function unlinkedWithForms(all: Confusions, a: string, b: string, bases: Map<string, string>): Confusions {
  const carries = (x: string, y: string) => [bases.get(x), bases.get(y)].sort().join() === [a, b].sort().join();
  return Object.entries(all).reduce((out, [x, others]) => others.filter(y => carries(x, y)).reduce((rest, y) => unlinked(rest, x, y), out), unlinked(all, a, b));
}

/** Cards linked directly or through others, each group once, in the order first met. */
export function groupsOf(all: Confusions): string[][] {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const start of Object.keys(all)) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let i = 0; i < group.length; i++)
      for (const next of all[group[i]!] ?? []) if (!seen.has(next)) seen.add(next), group.push(next);
    groups.push(group.sort());
  }
  return groups;
}

/**
 * The deck with every group its cards belong to taken in whole, each right after its first card.
 * Past `size`, unlinked cards go first, from the end; then the smallest groups, later ones first;
 * a single group still too big keeps its first cards, the deck's own before the ones taken in.
 */
export function withConfusions<T extends { id: string }>(base: T[], candidates: T[], all: Confusions, size: number): T[] {
  const groupOf = new Map(groupsOf(all).flatMap(g => g.map(id => [id, g] as const)));
  const own = new Set(base.map(c => c.id));
  /** Each group of the deck, its own cards first, then the ones taken in, in candidate order. */
  const groups: T[][] = [];
  const taken = new Set<string>();
  /** The deck in order, each group as one block. */
  const blocks: Array<T | T[]> = [];
  for (const card of base) {
    if (taken.has(card.id)) continue;
    const ids = groupOf.get(card.id);
    if (!ids) {
      blocks.push(card);
      continue;
    }
    const inGroup = new Set(ids);
    const members: T[] = [];
    for (const c of base) if (inGroup.has(c.id)) members.push(c);
    for (const c of candidates) if (inGroup.has(c.id) && !own.has(c.id)) members.push(c);
    for (const m of members) taken.add(m.id);
    groups.push(members);
    blocks.push(members);
  }
  const kept = new Set(groups);
  let total = 0;
  for (const g of groups) total += g.length;
  while (total > size && kept.size > 1) {
    let smallest = groups[0]!;
    for (const g of kept) if (!kept.has(smallest) || g.length <= smallest.length) smallest = g;
    kept.delete(smallest);
    total -= smallest.length;
  }
  let room = size - Math.min(size, total);
  const out: T[] = [];
  for (const block of blocks) {
    if (!Array.isArray(block)) {
      if (room-- > 0) out.push(block);
    } else if (kept.has(block)) for (let i = 0; i < Math.min(size, block.length); i++) out.push(block[i]!);
  }
  return out;
}
