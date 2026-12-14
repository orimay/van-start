import type { Confusions } from './confusions';
import type { CardIndex } from './links';

type Kin = Map<string, Set<string>>;

const adding = (kin: Kin, id: string, other: string) => kin.set(id, (kin.get(id) ?? new Set()).add(other));

/** The cards each card is built on: the parts its note names, the word a form is of. */
export function builtOnOf(index: CardIndex, bases: ReadonlyMap<string, string>): Kin {
  const builtOn: Kin = new Map();
  for (const [base, words] of index.derived) for (const { id } of words) adding(builtOn, id, base);
  for (const [form, base] of bases) adding(builtOn, form, base);
  return builtOn;
}

/** The cards akin to each, both ways: built on one another, linked from a note, or mixed up by the learner. */
export function akinOf(index: CardIndex, bases: ReadonlyMap<string, string>, confusions: Confusions): Kin {
  const akin: Kin = new Map();
  const link = (a: string, b: string) => a !== b && (adding(akin, a, b), adding(akin, b, a));
  for (const [id, words] of [...index.derived, ...index.related]) for (const word of words) link(id, word.id);
  for (const [form, base] of bases) link(form, base);
  for (const [id, others] of Object.entries(confusions)) for (const other of others) link(id, other);
  return akin;
}
