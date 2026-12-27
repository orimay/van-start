<script setup lang="ts">
import { useMenu } from '@/composables/useMenu';
import { computed, shallowRef } from 'vue';
import { cardsOf, type DeckNode, isAffixCard } from '@/utils/deck';
import { reviewedOn } from '@/utils/today';
import { GAME_TITLES, playsIn, type ReviewGame, REVIEW_GAMES } from '@/utils/games';
import { longPress } from '@/composables/useLongPress';
import type { ResetRequest } from '@/components/ResetSheet.vue';
import { findSection } from '@/utils/custom';
import { kindsIn } from '@/utils/kinds';

/** `whole`: the nodes are the deck root itself, reached by the path `all`. */
const props = defineProps<{ nodes: DeckNode[]; path: number[]; whole?: boolean }>();
const { isLearned, isThrough, isStarted, isFrozen, sectionCards, freeze, unfreeze, settings, library, reviewLog, forgetLearning, forgetReviews } = useStore();
const open = shallowRef<number | undefined>(props.whole ? 0 : undefined);
/** Row asking whether to learn new cards or review learned ones. */
const menu = useMenu('start-menu');
/** Unique across nested trees; the whole-deck row passes its children an empty path. */
const keyOf = (i: number) => (props.whole ? 'all' : [...props.path, i].join('.'));

/** What the section can start: learning while cards are new, and a review per review game once any is learned. */
function optionsOf(node: DeckNode, i: number) {
  const { learned, frozen, total } = countsOf(node);
  const all = cardsOf(node).map(c => c.id);
  const open = sectionCards(node, true);
  const learn = learned + frozen < total ? [{ id: 'learn', label: 'Learn', to: linkTo('learn', i), done: open.filter(c => isThrough(c.id)).length, total: open.length, reset: { what: 'learning', count: all.length, reset: () => forgetLearning(all) } }] : [];
  const reviewed = reviewedOn(reviewLog.value, new Date());
  const known = cardsOf(node).filter(c => isLearned(c.id));
  const review = REVIEW_GAMES.map(game => ({ game, ids: known.filter(c => playsIn(isAffixCard(c), game)).map(c => c.id) }))
    .filter(({ ids }) => ids.length)
    .map(({ game, ids }) => ({ id: `review-${game}`, label: `Review: ${GAME_TITLES[game]}`, to: linkTo('review', i, game), done: ids.filter(id => reviewed.includes(`${game}:${id}`)).length, total: ids.length, reset: { what: `${GAME_TITLES[game]} reviews`, count: ids.length, reset: () => forgetReviews(ids, [game]) } }));
  return [...review, ...learn];
}

/** A long press on an option offers to reset what it starts. */
const resetting = shallowRef<ResetRequest>();
const askReset = (node: DeckNode, o: { label: string; reset: Omit<ResetRequest, 'title'> }) => (resetting.value = { title: `${node.name}: ${o.label}`, ...o.reset });

/** The section as in the library, its switched-off cards included. */
const fullOf = (node: DeckNode) => (library.value && findSection(library.value, node.id)) || node;
/** Sentences or combinations it holds, to switch from its menu. */
const switchable = (node: DeckNode) => kindsIn(fullOf(node)).length > 0;
const ownKinds = (node: DeckNode) => Object.keys(settings.value.groupKinds?.[node.id] ?? {}).length > 0;
const switching = shallowRef<DeckNode>();
/** Opens over the start menu, which is back once they close. */
const openKinds = (node: DeckNode) => (switching.value = fullOf(node));

/** Goes straight in when only one thing is possible, else asks. */
async function start(node: DeckNode, i: number) {
  const options = optionsOf(node, i);
  if (options.length > 1 || switchable(node) || freezable(node)) return void menu.show(keyOf(i));
  if (options[0]) await navigateTo(options[0].to);
}

/** Cards through learning, the words of other chapters met in the section included; of the rest, those set aside in a frozen section and those started elsewhere. */
function countOf(node: DeckNode) {
  const cards = sectionCards(node);
  const openIds = new Set(sectionCards(node, true).map(c => c.id));
  const rest = cards.filter(c => !isThrough(c.id));
  const open = rest.filter(c => openIds.has(c.id));
  return { learned: cards.length - rest.length, started: open.filter(c => isStarted(c.id)).length, frozen: rest.length - open.length, total: cards.length };
}

/** Counted once per render: the row reads them many times. */
const counts = computed(() => new Map(props.nodes.map(node => [node, countOf(node)])));
const countsOf = (node: DeckNode) => counts.value.get(node)!;

/** Learned, started and frozen shares, all 0 for a section with every card switched off. */
function sharesOf(node: DeckNode) {
  const { learned, started, frozen, total } = countsOf(node);
  return total ? { learned: learned / total, started: started / total, frozen: frozen / total } : { learned: 0, started: 0, frozen: 0 };
}

/** Learning groups the section's new cards still make, out of all it makes, frozen cards left out. */
function groupsOf(node: DeckNode) {
  const open = sectionCards(node, true);
  const size = settings.value.groupSize;
  return { left: Math.ceil(open.filter(c => !isThrough(c.id)).length / size), total: Math.ceil(open.length / size) };
}

/** Any section but the whole deck, unless frozen only by a section over it: only that one thaws it. */
const freezable = (node: DeckNode) => !props.whole && (!isFrozen(node.id) || !!settings.value.frozen?.includes(node.id));
const toggleFrozen = (node: DeckNode) => (isFrozen(node.id) ? unfreeze(node.id) : freeze(node.id));

function linkTo(page: 'learn' | 'review', i: number, game?: ReviewGame) {
  return { path: `/${page}`, query: { path: props.whole ? 'all' : [...props.path, i].join('-'), ...(game && { game }) } };
}
</script>

<template>
  <div>
  <ul class="flex flex-col gap-1">
    <template v-for="(node, i) in nodes" :key="i">
    <li v-if="countsOf(node).total">
      <div class="flex items-center gap-2 rounded-lg py-1.5" :data-testid="`section-${[...path, i].join('-')}`">
        <button class="flex flex-1 items-center gap-2 text-left" @click="open = open === i ? undefined : i">
          <span class="w-4 text-stone-500 dark:text-stone-400">{{ node.children ? (open === i ? '▾' : '▸') : '' }}</span>
          <span class="flex flex-1 flex-col gap-1">
            <span>{{ node.name }}<span v-if="ownKinds(node)" class="ml-2 rounded bg-orange-100 px-1.5 text-xs text-orange-800 dark:bg-orange-950 dark:text-orange-300" title="Keeps its own choice of cards" data-testid="kinds-own">own cards</span><span v-if="isFrozen(node.id)" class="ml-2 rounded bg-sky-100 px-1.5 text-xs text-sky-800 dark:bg-sky-950 dark:text-sky-300" title="Set aside: no new words from it until thawed" data-testid="frozen">frozen</span></span>
            <span class="flex items-center gap-2">
              <ProgressBar :value="sharesOf(node).learned" :started="sharesOf(node).started" :frozen="sharesOf(node).frozen" class="max-w-40 flex-1" />
              <span class="w-9 text-right text-xs font-semibold tabular-nums text-stone-700 dark:text-stone-300" data-testid="learned-share">{{ Math.round(100 * sharesOf(node).learned) }}%</span>
              <span class="rounded bg-stone-100 px-1.5 text-xs tabular-nums text-stone-600 dark:bg-stone-800 dark:text-stone-400" data-testid="learned-count">{{ countsOf(node).learned }}/{{ countsOf(node).total }}</span>
            </span>
            <span v-if="groupsOf(node).left" class="text-xs text-stone-500 dark:text-stone-400" data-testid="groups-left">{{ groupsOf(node).left }}/{{ groupsOf(node).total }} groups left</span>
          </span>
        </button>
        <span class="menu-anchor">
  <button class="flex h-9 w-9 items-center justify-center rounded-full text-white disabled:opacity-40" :class="isFrozen(node.id) ? 'bg-sky-700' : 'bg-orange-700'" aria-label="Start" data-testid="start" :disabled="!optionsOf(node, i).length && !switchable(node) && !freezable(node)" @click="start(node, i)">
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path transform="translate(1.25 0)" d="M5 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 5 4.5Z" /></svg>
          </button>
          <Transition name="sheet" :duration="200">
          <div v-if="menu.openKey.value === keyOf(i)" class="contents">
            <div class="fixed inset-0 z-20" @click="menu.hide()" />
            <div class="menu z-30 flex w-44 flex-col gap-1 rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-700" data-testid="start-menu">
              <div class="mb-1 flex items-center gap-2 border-b border-stone-200 pl-2 dark:border-stone-700" :class="switchable(node) || freezable(node) ? 'py-0.5' : 'hidden py-3 max-sm:flex'" data-testid="start-menu-header">
                <p class="flex-1 truncate font-semibold" data-testid="sheet-title">{{ node.name }}</p>
                <button v-if="freezable(node)" type="button" class="flex size-10 shrink-0 items-center justify-center rounded-full" :class="isFrozen(node.id) ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' : 'text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'" :aria-label="isFrozen(node.id) ? 'Unfreeze' : 'Freeze'" :aria-pressed="isFrozen(node.id)" data-testid="freeze" @click="toggleFrozen(node)">
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h20M12 2v20m8-6-4-4 4-4M4 8l4 4-4 4m12-12-4 4-4-4m0 16 4-4 4 4" /></svg>
                </button>
                <button v-if="switchable(node)" type="button" class="flex size-10 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800" aria-label="Group settings" data-testid="kinds" @click="openKinds(node)">
                  <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
                </button>
              </div>
              <NuxtLink v-for="o in optionsOf(node, i)" :key="o.id" :to="o.to" replace class="flex flex-col gap-1 rounded-lg px-3 py-2" :class="o.id === 'learn' ? 'bg-orange-700 text-white' : 'hover:bg-stone-100 dark:hover:bg-stone-800'" :data-testid="o.id" :data-primary="o.id === 'learn' || undefined" v-on="longPress(() => askReset(node, o))">
                <span class="flex justify-between gap-2"><span>{{ o.label }}</span><span v-if="o.total" class="text-xs tabular-nums" :class="o.id === 'learn' ? 'text-orange-100' : 'text-stone-500 dark:text-stone-400'">{{ o.done }}/{{ o.total }}</span></span>
                <ProgressBar v-if="o.total" :value="o.done / o.total" :inverted="o.id === 'learn'" />
              </NuxtLink>
            </div>
          </div>
          </Transition>
        </span>
      </div>
      <SectionTree v-if="open === i && node.children" :nodes="node.children" :path="whole ? [] : [...path, i]" class="ml-4" />
    </li>
    </template>
  </ul>
  <ResetSheet :request="resetting" @close="resetting = undefined" />
  <KindSheet :node="switching" @close="switching = undefined" />
  </div>
</template>
