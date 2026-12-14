/** What picking needs to know about a queued item. */
export interface Pickable {
  /** Identity for "when was this last shown". */
  key: string;
  /** Card ids it holds; its mistakes are the most any of them has. */
  ids: string[];
  /** Times missed before; a later round waits for the earlier one to finish. */
  round?: number;
  /** Step of the miss, for an item that comes back soon after it. */
  missedAt?: number;
  /** Comeback gap of this item, over the state's. */
  spacing?: number;
  /** Goes by without being shown, so no card waits for it. */
  unseen?: boolean;
}

export interface PickState {
  /** Steps done so far. */
  step: number;
  /** Step at which each card id was last on screen, alone or with others. */
  shown: Map<string, number>;
  /** Mistakes per card id. */
  mistakes: Map<string, number>;
  /** Odds of each card id against an unanswered one, from its earlier answers. */
  odds?: Map<string, number>;
  /** Comeback window of missed items; without it, misses only wait for their round. */
  gap?: number;
  /** Fresh items come in queue order; one with higher odds may jump ahead. */
  ordered?: boolean;
  /** Cards each card is built on: it waits while one of them is still to come, so a phrase never gives its words away. */
  builtOn?: ReadonlyMap<string, ReadonlySet<string>>;
  /** Cards akin to each, kept off the step right after one another. */
  akin?: ReadonlyMap<string, ReadonlySet<string>>;
  random?: () => number;
}

/** Odds by time since any of its cards was last shown, times one plus the mistakes and the card's odds: just shown gets none, never shown the most. */
export function freshness(item: Pickable, { step, shown, mistakes, odds }: PickState): number {
  const times = item.ids.flatMap(id => shown.get(id) ?? []);
  const last = times.length ? Math.max(...times) : undefined;
  const misses = Math.max(0, ...item.ids.map(id => mistakes.get(id) ?? 0));
  const scale = Math.max(...item.ids.map(id => odds?.get(id) ?? 1));
  return (last === undefined ? step + 1 : step - 1 - last) * (1 + misses) * scale;
}

/** Whether a missed item is due: from its gap on. */
export function comeback(missedAt: number, step: number, gap: number): number {
  return step - missedAt >= gap ? 1 : 0;
}

/** Index drawn with odds proportional to the weights; -1 when they are all zero. */
export function weightedIndex(weights: number[], random = Math.random): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return -1;
  let roll = random() * total;
  const at = weights.findIndex(w => (roll -= w) < 0);
  return at < 0 ? weights.findLastIndex(w => w > 0) : at;
}

type Indexed = readonly [Pickable, number];

const someOf = <T>(values: Iterable<T> | undefined, test: (value: T) => boolean) => {
  for (const value of values ?? []) if (test(value)) return true;
  return false;
};

/** The items left once those failing the test are out; all of them when none would be left. */
const narrowed = (items: Indexed[], keeps: (item: Pickable) => boolean) => {
  const kept = items.filter(([item]) => keeps(item));
  return kept.length ? kept : items;
};

/** Index of the next item: none built on a card still to come, none akin to the card just shown, none leaving two kin for last, while others are left. */
export function pickIndex(items: Pickable[], state: PickState): number {
  const { builtOn, akin, shown, step } = state;
  if (!builtOn && !akin) return pickAmong(items, state);
  const toCome = new Set(items.flatMap(item => (item.unseen || item.missedAt !== undefined ? [] : item.ids)));
  const waits = (item: Pickable) => item.ids.some(id => someOf(builtOn?.get(id), base => toCome.has(base) && !item.ids.includes(base)));
  const nextToLast = new Set<string>();
  for (const [id, at] of shown) if (at === step - 1) for (const other of akin?.get(id) ?? []) nextToLast.add(other);
  const areAkin = (a: Pickable, b: Pickable) => a.ids.some(id => b.ids.some(other => akin?.get(id)?.has(other)));
  const toShow = items.filter(item => !item.unseen);
  // Two kin left for last would have to follow one another.
  const leavesKinForLast = (item: Pickable) => {
    const rest = toShow.filter(other => other !== item);
    return rest.length === 2 && areAkin(rest[0]!, rest[1]!);
  };
  const preferences = [(item: Pickable) => !waits(item), (item: Pickable) => !item.ids.some(id => nextToLast.has(id)), (item: Pickable) => !leavesKinForLast(item)];
  const eligible = preferences.reduce(narrowed, items.map((item, i) => [item, i] as const));
  return eligible[pickAmong(eligible.map(([item]) => item), state)]![1];
}

/** Index of the next item: a missed one once due, else one of the earliest round by freshness, else the oldest miss. */
function pickAmong(items: Pickable[], state: PickState): number {
  const random = state.random ?? Math.random;
  const missed = items.map((item, i) => [item, i] as const).filter(([item]) => item.missedAt !== undefined).sort(([a], [b]) => a.missedAt! - b.missedAt!);
  if (state.gap !== undefined) {
    const due = missed.find(([item]) => random() < comeback(item.missedAt!, state.step, item.spacing ?? state.gap!));
    if (due) return due[1];
  }
  const round = Math.min(...items.map(i => i.round ?? 0));
  const fresh = items.map((item, i) => [item, i] as const).filter(([i]) => (i.round ?? 0) === round && i.missedAt === undefined);
  if (state.ordered && fresh.length) {
    // The next item always has a chance; a later one only by the odds above even, fading with its distance.
    const weights = fresh.map(([item], rank) => (rank === 0 ? 1 : Math.max(0, Math.max(...item.ids.map(id => state.odds?.get(id) ?? 1)) - 1) / 2 ** rank));
    return fresh[weightedIndex(weights, random)]![1];
  }
  const ripe = (i: Pickable) => i.missedAt === undefined || (state.gap !== undefined && state.step - i.missedAt >= (i.spacing ?? state.gap));
  const at = weightedIndex(items.map(i => ((i.round ?? 0) === round && ripe(i) ? freshness(i, state) : 0)), random);
  if (at >= 0) return at;
  if (fresh.length) return fresh[Math.floor(random() * fresh.length)]![1];
  return missed[0]?.[1] ?? 0;
}
