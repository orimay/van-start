import type { StudyCard } from '@/utils/deck';

type Kind = NonNullable<StudyCard['part']>;

const PLAIN = 'border-stone-300 bg-white dark:border-stone-600 dark:bg-stone-900';
// One lightness and chroma for every kind, only the hue tells them apart, ~21° apart across 70-320 (red reads as a mistake); a dark card shows its hue mostly in the border.
// Adverb and adjective, the commonest pair on one word (vroeg: рано; ранний), sit at the two ends.
// A name and a form of address are nouns said bare: the noun's colours, their own label. A sound is a letter heard: the letter's colours, its own label.
const NOUN_TINT = 'border-[oklch(0.78_0.1_237)] bg-[oklch(0.986_0.024_237)] dark:border-[oklch(0.6_0.1_237)] dark:bg-[oklch(0.25_0.035_237)]';
const NOUN_SENSE = 'text-[oklch(0.5_0.14_237)] dark:text-[oklch(0.78_0.12_237)]';
const LETTER_TINT = 'border-[oklch(0.78_0.1_153)] bg-[oklch(0.986_0.024_153)] dark:border-[oklch(0.6_0.1_153)] dark:bg-[oklch(0.25_0.035_153)]';
const LETTER_SENSE = 'text-[oklch(0.5_0.14_153)] dark:text-[oklch(0.78_0.12_153)]';
const TINT: Record<Kind, string> = {
  interjection: 'border-[oklch(0.78_0.1_70)] bg-[oklch(0.986_0.024_70)] dark:border-[oklch(0.6_0.1_70)] dark:bg-[oklch(0.25_0.035_70)]',
  verb: 'border-[oklch(0.78_0.1_91)] bg-[oklch(0.986_0.024_91)] dark:border-[oklch(0.6_0.1_91)] dark:bg-[oklch(0.25_0.035_91)]',
  numeral: 'border-[oklch(0.78_0.1_112)] bg-[oklch(0.986_0.024_112)] dark:border-[oklch(0.6_0.1_112)] dark:bg-[oklch(0.25_0.035_112)]',
  adjective: 'border-[oklch(0.78_0.1_132)] bg-[oklch(0.986_0.024_132)] dark:border-[oklch(0.6_0.1_132)] dark:bg-[oklch(0.25_0.035_132)]',
  letter: LETTER_TINT,
  sound: LETTER_TINT,
  conjunction: 'border-[oklch(0.78_0.1_174)] bg-[oklch(0.986_0.024_174)] dark:border-[oklch(0.6_0.1_174)] dark:bg-[oklch(0.25_0.035_174)]',
  sentence: 'border-[oklch(0.78_0.1_195)] bg-[oklch(0.986_0.024_195)] dark:border-[oklch(0.6_0.1_195)] dark:bg-[oklch(0.25_0.035_195)]',
  preposition: 'border-[oklch(0.78_0.1_216)] bg-[oklch(0.986_0.024_216)] dark:border-[oklch(0.6_0.1_216)] dark:bg-[oklch(0.25_0.035_216)]',
  noun: NOUN_TINT,
  'proper noun': NOUN_TINT,
  'form of address': NOUN_TINT,
  phrase: 'border-[oklch(0.78_0.1_258)] bg-[oklch(0.986_0.024_258)] dark:border-[oklch(0.6_0.1_258)] dark:bg-[oklch(0.25_0.035_258)]',
  pronoun: 'border-[oklch(0.78_0.1_278)] bg-[oklch(0.986_0.024_278)] dark:border-[oklch(0.6_0.1_278)] dark:bg-[oklch(0.25_0.035_278)]',
  affix: 'border-[oklch(0.78_0.1_299)] bg-[oklch(0.986_0.024_299)] dark:border-[oklch(0.6_0.1_299)] dark:bg-[oklch(0.25_0.035_299)]',
  adverb: 'border-[oklch(0.78_0.1_320)] bg-[oklch(0.986_0.024_320)] dark:border-[oklch(0.6_0.1_320)] dark:bg-[oklch(0.25_0.035_320)]',
};
/** Text in a kind's hue, at AA on any kind's tint in either theme. */
const SENSE: Record<Kind, string> = {
  interjection: 'text-[oklch(0.5_0.14_70)] dark:text-[oklch(0.78_0.12_70)]',
  verb: 'text-[oklch(0.5_0.14_91)] dark:text-[oklch(0.78_0.12_91)]',
  numeral: 'text-[oklch(0.5_0.14_112)] dark:text-[oklch(0.78_0.12_112)]',
  adjective: 'text-[oklch(0.5_0.14_132)] dark:text-[oklch(0.78_0.12_132)]',
  letter: LETTER_SENSE,
  sound: LETTER_SENSE,
  conjunction: 'text-[oklch(0.5_0.14_174)] dark:text-[oklch(0.78_0.12_174)]',
  sentence: 'text-[oklch(0.5_0.14_195)] dark:text-[oklch(0.78_0.12_195)]',
  preposition: 'text-[oklch(0.5_0.14_216)] dark:text-[oklch(0.78_0.12_216)]',
  noun: NOUN_SENSE,
  'proper noun': NOUN_SENSE,
  'form of address': NOUN_SENSE,
  phrase: 'text-[oklch(0.5_0.14_258)] dark:text-[oklch(0.78_0.12_258)]',
  pronoun: 'text-[oklch(0.5_0.14_278)] dark:text-[oklch(0.78_0.12_278)]',
  affix: 'text-[oklch(0.5_0.14_299)] dark:text-[oklch(0.78_0.12_299)]',
  adverb: 'text-[oklch(0.5_0.14_320)] dark:text-[oklch(0.78_0.12_320)]',
};

const HUE = Object.fromEntries(Object.entries(TINT).map(([kind, tint]) => [kind, Number(/_(\d+)\)/.exec(tint)![1])])) as Record<Kind, number>;
/** A stop halfway between each two parts: the shorter hue path would otherwise run 320° to 132° through red. */
const huesOf = (parts: Kind[]) => parts.flatMap((part, i) => (i ? [(HUE[parts[i - 1]!] + HUE[part]) / 2, HUE[part]] : [HUE[part]]));
const gradientOf = (lc: string, hues: number[]) => `linear-gradient(in oklch to right, ${hues.map(hue => `oklch(${lc} ${hue})`).join(', ')})`;

/** The word's parts of speech, once each, in the order its senses stand. */
export const partsOf = (card: StudyCard) => [...new Set((card.promptSenses ?? card.answerSenses ?? [card.part]).filter((part): part is Kind => !!part))];

/** A card's border and background: each kind looks apart, so one spelling as an affix, a noun or a verb does too (op-, de boeken, boeken). */
export const surfaceOf = (card: StudyCard) => (partsOf(card).length > 1 ? 'tint-mix' : card.part ? TINT[card.part] : PLAIN);

/** A word of several parts runs its tint left to right through them: vroeg (рано; ранний) goes from adverb to adjective. */
export function surfaceStyleOf(card: StudyCard) {
  const parts = partsOf(card);
  if (parts.length < 2) return undefined;
  const hues = huesOf(parts);
  return {
    '--tint-bg': gradientOf('0.986 0.024', hues),
    '--tint-border': gradientOf('0.78 0.1', hues),
    '--tint-bg-dark': gradientOf('0.25 0.035', hues),
    '--tint-border-dark': gradientOf('0.6 0.1', hues),
  };
}

/** The text colour of a sense of this part. */
export const senseColourOf = (part: Kind) => SENSE[part];
