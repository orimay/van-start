import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import SectionTree from './SectionTree.vue';
import { LONG_PRESS_MS } from '@/composables/useLongPress';
import { cardsOf, type DeckNode, sectionCardsOf } from '@/utils/deck';
import type { KindSwitches } from '@/utils/kinds';

const { navigate, learned, started, frozen, freeze, unfreeze, settings, library, reviewLog, forgetLearning, forgetReviews, updateSettings } = vi.hoisted(() => ({
  forgetLearning: vi.fn(),
  forgetReviews: vi.fn(),
  updateSettings: vi.fn(),
  freeze: vi.fn(),
  unfreeze: vi.fn(),
  navigate: vi.fn(),
  learned: new Set<string>(),
  started: new Set<string>(),
  /** Frozen sections, own or under a frozen one. */
  frozen: new Set<string>(),
  settings: { value: { groupSize: 5, games: ['recall'] as string[], kinds: {} as KindSwitches, groupKinds: {} as Record<string, KindSwitches>, frozen: undefined as string[] | undefined } },
  library: { value: undefined as DeckNode | undefined },
  reviewLog: { value: undefined as { day: string; ids: string[] } | undefined },
}));
mockNuxtImport('navigateTo', () => navigate);
mockNuxtImport('useStore', () => () => ({ isLearned: (id: string) => learned.has(id), isThrough: (id: string) => learned.has(id), isStarted: (id: string) => started.has(id), isFrozen: (id: string) => frozen.has(id), sectionCards: (node: DeckNode, open = false) => sectionCardsOf(node, new Map(cardsOf(library.value!).map(c => [c.id, c])), open ? n => frozen.has(n.id) : undefined), freeze, unfreeze, settings, library, reviewLog, forgetLearning, forgetReviews, updateSettings }));

const section: DeckNode = { id: 's', name: 'Lesson 1', cards: [{ id: 'a', f: 'f', b: 'b' }, { id: 'b', f: 'f', b: 'b' }] };
const withSentences: DeckNode = {
  id: 's',
  name: 'Lesson 1',
  cards: [{ id: 'a', f: 'f', b: 'b' }, { id: 'x', f: 'f', b: 'b', k: 'sentence' }],
  children: [{ id: 's1', name: 'Part 2', cards: [{ id: 'y', f: 'f', b: 'b', k: 'sentence' }] }],
};

beforeEach(async () => {
  await useRouter().replace({ hash: '' });
  navigate.mockReset();
  forgetLearning.mockReset();
  forgetReviews.mockReset();
  updateSettings.mockReset();
  freeze.mockReset();
  unfreeze.mockReset();
  learned.clear();
  started.clear();
  frozen.clear();
  reviewLog.value = undefined;
  library.value = { id: 'root', name: 'root', children: [section] };
  settings.value = { groupSize: 5, games: ['recall'], kinds: {}, groupKinds: {}, frozen: [] };
});

describe('section progress', () => {
  it('shows the learned share as a percentage before the counts', async () => {
    learned.add('a');
    const w = await doMount();
    expect(w.get('[data-testid="learned-share"]').text()).toBe('50%');
    expect(w.get('[data-testid="learned-count"]').text()).toBe('1/2');
  });

});

describe('the progress bar', () => {
  it('names the learned, started and frozen shares', async () => {
    learned.add('a');
    started.add('b');
    frozen.add('s1');
    const w = await doMount({ ...section, cards: ['a', 'b', 'd'].map(id => ({ id, f: 'f', b: 'b' })), children: [{ id: 's1', name: 'Part 2', cards: ['c', 'e'].map(id => ({ id, f: 'f', b: 'b' })) }] });
    expect(readBar(w)).toBe('20% learned, 20% started, 40% frozen');
  });

  it('names only the learned share while nothing is started or frozen', async () => {
    learned.add('a');
    const w = await doMount();
    expect(readBar(w)).toBe('50% learned');
  });

  it('counts a frozen card already learned as learned', async () => {
    learned.add('a');
    frozen.add('s');
    const w = await doMount();
    expect(readBar(w)).toBe('50% learned, 50% frozen');
  });
});

describe('a frozen section', () => {
  beforeEach(() => {
    frozen.add('s');
    settings.value.frozen = ['s'];
  });

  it('is marked frozen', async () => {
    const w = await doMount();
    expect(w.get('[data-testid="frozen"]').text()).toBe('frozen');
  });

  it('starts from a sky button', async () => {
    const w = await doMount();
    expect(w.get('[data-testid="start"]').classes()).toEqual(expect.arrayContaining(['bg-sky-700']));
  });

  it('offers only the reviews of what was learned', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    expect(w.find('[data-testid="learn"]').exists()).toBe(false);
    expect(w.find('[data-testid="review-recall"]').exists()).toBe(true);
  });

  it('has no groups left', async () => {
    const w = await doMount();
    expect(w.find('[data-testid="groups-left"]').exists()).toBe(false);
  });

  it('thaws on the snowflake in its start menu', async () => {
    const w = await doMount();
    await doStart(w);
    const snowflake = w.get('[data-testid="start-menu-header"] [data-testid="freeze"]');
    expect([snowflake.attributes('aria-label'), snowflake.attributes('aria-pressed')]).toEqual(['Unfreeze', 'true']);
    await snowflake.trigger('click');
    expect(unfreeze).toHaveBeenCalledWith('s');
  });

  it('keeps its subsections frozen, with no snowflake of their own', async () => {
    frozen.add('s1');
    const w = await doMount({ ...section, children: [{ id: 's1', name: 'Part 2', cards: [{ id: 'c', f: 'f', b: 'b' }] }] });
    await w.get('[data-testid="section-0"] button').trigger('click');
    expect(w.findAll('[data-testid="frozen"]').length).toBe(2);
    expect(w.get('[data-testid="section-0-0"] [data-testid="start"]').attributes('disabled')).toBeDefined();
  });
});

describe('a section not frozen', () => {
  it('has no snowflake on its row', async () => {
    const w = await doMount();
    expect(w.find('[data-testid="freeze"]').exists()).toBe(false);
  });

  it('freezes on the snowflake in its start menu, which stays open', async () => {
    const w = await doMount();
    await doStart(w);
    expect(navigate).not.toHaveBeenCalled();
    const snowflake = w.get('[data-testid="start-menu-header"] [data-testid="freeze"]');
    expect([snowflake.attributes('aria-label'), snowflake.attributes('aria-pressed'), w.find('[data-testid="frozen"]').exists()]).toEqual(['Freeze', 'false', false]);
    await snowflake.trigger('click');
    expect(freeze).toHaveBeenCalledWith('s');
    expect(w.find('[data-testid="start-menu"]').exists()).toBe(true);
  });

  it('is not frozen from the whole deck row, which goes straight to learning', async () => {
    const w = await mountSuspended(SectionTree, { props: { nodes: [section], path: [], whole: true } });
    await doStart(w);
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ path: '/learn' }));
    expect(w.find('[data-testid="start-menu"]').exists()).toBe(false);
  });
});

describe('a section the settings leave empty', () => {
  const empty: DeckNode = { id: 'e', name: 'Sentences only', cards: [] };

  it('is hidden', async () => {
    const w = await mountSuspended(SectionTree, { props: { nodes: [section, empty], path: [] } });
    expect(w.findAll('[data-testid^="section-"]').map(row => row.attributes('data-testid'))).toEqual(['section-0']);
  });

  it('keeps the place of the sections after it', async () => {
    const w = await mountSuspended(SectionTree, { props: { nodes: [empty, section], path: [] } });
    expect(w.findAll('[data-testid^="section-"]').map(row => row.attributes('data-testid'))).toEqual(['section-1']);
    await doStart(w);
    expect(w.get('[data-testid="learn"]').attributes('href')).toContain('path=1');
  });
});

describe('a section with sentences', () => {
  beforeEach(() => {
    library.value = { id: 'root', name: 'root', children: [withSentences] };
  });

  it('offers its settings from a gear in the start menu title, even with nothing learned', async () => {
    const w = await doMount(withSentences);
    await doStart(w);
    expect(navigate).not.toHaveBeenCalled();
    expect(w.get('[data-testid="start-menu-header"] [data-testid="kinds"]').attributes('aria-label')).toBe('Group settings');
    expect(w.get('[data-testid="start-menu"]').text()).not.toContain('Cards');
  });

  for (const [how, close] of [
    ['closed', (w: VueWrapper) => w.get('[data-testid="kind-sheet-close"]').trigger('click')],
    ['backed out of', () => window.dispatchEvent(new PopStateEvent('popstate'))],
  ] as const) {
    it(`goes back to the start menu once ${how}`, async () => {
      const w = await doOpenKinds();
      await close(w);
      await flushPromises();
      expect(w.find('[data-testid="kind-sheet"]').exists()).toBe(false);
      expect(w.find('[data-testid="start-menu"]').exists()).toBe(true);
    });
  }

  it('follows the settings until given its own switch', async () => {
    const w = await doOpenKinds();
    expect(w.get('[data-testid="kind-sentence-global"]').attributes('aria-pressed')).toBe('true');
    expect(w.find('[data-testid="kind-combination-global"]').exists()).toBe(false);
  });

  it('keeps its own switch once given one', async () => {
    const w = await doOpenKinds();
    await w.get('[data-testid="kind-sentence-off"]').trigger('click');
    expect(updateSettings).toHaveBeenCalledWith({ groupKinds: { s: { sentence: false } } });
  });

  it('is mixed while its subgroups differ', async () => {
    settings.value.groupKinds = { s1: { sentence: false } };
    const w = await doOpenKinds();
    expect(w.get('[data-testid="kind-sentence-mixed"]').text()).toBe('Mixed: some groups keep their own');
    expect(w.findAll('[aria-pressed="true"]')).toHaveLength(0);
  });

  it('names the subgroups it would override, and saves only on yes', async () => {
    settings.value.groupKinds = { s1: { sentence: true } };
    const w = await doOpenKinds();
    await w.get('[data-testid="kind-sentence-off"]').trigger('click');
    expect(w.get('[data-testid="kind-overrides"]').text()).toContain('Part 2: on → off');
    expect(updateSettings).not.toHaveBeenCalled();
    await w.get('[data-testid="kind-overrides-yes"]').trigger('click');
    expect(updateSettings).toHaveBeenCalledWith({ groupKinds: { s: { sentence: false } } });
  });

  it('saves nothing when the override is cancelled', async () => {
    settings.value.groupKinds = { s1: { sentence: true } };
    const w = await doOpenKinds();
    await w.get('[data-testid="kind-sentence-off"]').trigger('click');
    await w.get('[data-testid="kind-overrides-no"]').trigger('click');
    expect(updateSettings).not.toHaveBeenCalled();
    expect(w.find('[data-testid="kind-overrides"]').exists()).toBe(false);
  });

  it('is marked in the list while it keeps its own switch', async () => {
    settings.value.groupKinds = { s: { sentence: false } };
    const w = await doMount(withSentences);
    expect(w.find('[data-testid="kinds-own"]').exists()).toBe(true);
  });

  it('is not marked without its own switch', async () => {
    const w = await doMount(withSentences);
    expect(w.find('[data-testid="kinds-own"]').exists()).toBe(false);
  });
});

describe('review menu', () => {
  it('shows how many learned cards of the section each game reviewed today', async () => {
    learned.add('a').add('b');
    reviewLog.value = { day: new Date().toDateString(), ids: ['type:a', 'type:x', 'recall:b'] };
    const w = await doMount();
    await doStart(w);
    const writing = w.get('[data-testid="review-type"]');
    expect(writing.findAll('span').filter(s => !s.find('span').exists()).map(s => s.text()).filter(Boolean)).toEqual(['Review: Writing', '1/2']);
    expect(writing.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('50');
  });
});

describe('a word of another chapter met in the section', () => {
  const other: DeckNode = { id: 'o', name: 'Lesson 2', cards: [{ id: 'z', f: 'f', b: 'b' }] };
  const meeting: DeckNode = { ...section, also: ['z'] };

  beforeEach(() => {
    library.value = { id: 'root', name: 'root', children: [meeting, other] };
  });

  it('counts among its words', async () => {
    learned.add('z');
    const w = await doMount(meeting);
    expect(w.get('[data-testid="learned-count"]').text()).toBe('1/3');
  });

  it('makes its groups', async () => {
    settings.value = { groupSize: 1, games: ['recall'], kinds: {}, groupKinds: {} };
    const w = await doMount(meeting);
    expect(w.get('[data-testid="groups-left"]').text()).toBe('3/3 groups left');
  });

  it('is open while its own section is frozen', async () => {
    frozen.add('o');
    const w = await doMount(meeting);
    expect(readBar(w)).toBe('0% learned');
  });

  it('is frozen with the section it is met in', async () => {
    frozen.add('s');
    const w = await doMount(meeting);
    expect(readBar(w)).toBe('0% learned, 100% frozen');
  });
});

describe('groups left', () => {
  it('count the groups the new cards still make', async () => {
    settings.value = { groupSize: 2, games: ['recall'], kinds: {}, groupKinds: {} };
    const w = await doMount({ ...section, cards: Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, f: 'f', b: 'b' })) });
    expect(w.get('[data-testid="groups-left"]').text()).toBe('4/4 groups left');
  });

  it('leave out the learned cards', async () => {
    settings.value = { groupSize: 1, games: ['recall'], kinds: {}, groupKinds: {} };
    learned.add('a');
    const w = await doMount();
    expect(w.get('[data-testid="groups-left"]').text()).toBe('1/2 groups left');
  });

  it('are not shown for a learned section', async () => {
    learned.add('a').add('b');
    const w = await doMount();
    expect(w.find('[data-testid="groups-left"]').exists()).toBe(false);
  });
});

describe('start button', () => {
  it('offers only learning when nothing is learned', async () => {
    const w = await doMount();
    await doStart(w);
    expect(w.findAll('[data-testid="start-menu"] a').map(a => a.attributes('data-testid'))).toEqual(['learn']);
  });

  it('offers a review per review game, on or off, when everything is learned', async () => {
    settings.value = { groupSize: 5, games: ['match'], kinds: {}, groupKinds: {} };
    learned.add('a').add('b');
    const w = await doMount();
    await doStart(w);
    expect(navigate).not.toHaveBeenCalled();
    expect(w.findAll('[data-testid="start-menu"] a').map(a => a.findAll('span').filter(s => !s.find('span').exists()).map(s => s.text()).filter(Boolean).join(' '))).toEqual(['Review: Writing 0/2', 'Review: Dictation 0/2', 'Review: Speaking 0/2', 'Review: Listening 0/2', 'Review: Reading 0/2', 'Review: Pronouncing 0/2']);
    expect(w.get('[data-testid="review-type"]').attributes('href')).toContain('game=type');
  });

  it('leaves affixes out of the games played by ear', async () => {
    learned.add('a').add('b').add('c');
    const w = await doMount({ ...section, cards: [{ id: 'c', f: 'f', b: 'be-', xb: 'bewonen' }, ...section.cards!] });
    await doStart(w);
    expect(w.findAll('[data-testid="start-menu"] a').map(a => a.findAll('span').filter(s => !s.find('span').exists()).map(s => s.text()).filter(Boolean).join(' '))).toEqual(['Review: Writing 0/3', 'Review: Dictation 0/2', 'Review: Speaking 0/3', 'Review: Listening 0/2', 'Review: Reading 0/3', 'Review: Pronouncing 0/3']);
  });

  it('offers no game played by ear to a section of affixes', async () => {
    learned.add('c');
    const w = await doMount({ ...section, cards: [{ id: 'c', f: 'f', b: 'be-', xb: 'bewonen' }] });
    await doStart(w);
    expect(w.findAll('[data-testid="start-menu"] a').map(a => a.attributes('data-testid'))).toEqual(['review-type', 'review-recall', 'review-recallNative', 'review-pronounce']);
  });

  it('offers review and then learn in a popup when both apply, keeping the button', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    expect(navigate).not.toHaveBeenCalled();
    expect(w.findAll('[data-testid="start-menu"] a').map(a => a.findAll('span').filter(s => !s.find('span').exists()).map(s => s.text()).filter(Boolean)[0] ?? a.text())).toEqual(['Review: Writing', 'Review: Dictation', 'Review: Speaking', 'Review: Listening', 'Review: Reading', 'Review: Pronouncing', 'Learn']);
    expect(w.find('[data-testid="start"]').exists()).toBe(true);
  });
});

describe('start menu', () => {
  it('is titled with the section name', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    expect(w.get('[data-testid="sheet-title"]').text()).toBe(section.name);
  });

  it('shows how much of the section is learned on learn', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    expect(w.get('[data-testid="learn"]').text()).toMatch(/Learn\s*1\/\d+/);
    expect(w.find('[data-testid="learn"] [role="progressbar"]').exists()).toBe(true);
  });
});

describe('whole deck row', () => {
  it('links to every card at once', async () => {
    learned.add('a');
    const w = await mountSuspended(SectionTree, { props: { nodes: [section], path: [], whole: true } });
    await doStart(w);
    expect(w.get('[data-testid="learn"]').attributes('href')).toContain('path=all');
  });

  it('keeps the page under it from scrolling while open', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    expect(document.body.style.overflow).toBe('hidden');
    w.unmount();
  });
});

describe('a long press', () => {
  it('on a review game resets that game for the section after two yeses', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    await doLongPress(w, 'review-type');
    expect(w.get('[data-testid="reset-title"]').text()).toBe('Lesson 1: Review: Writing');
    await doConfirm(w);
    expect(forgetReviews).not.toHaveBeenCalled();
    await doConfirm(w);
    expect(forgetReviews).toHaveBeenCalledWith(['a'], ['type']);
    expect(forgetLearning).not.toHaveBeenCalled();
  });

  it('on learn makes the section new again after two yeses', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    await doLongPress(w, 'learn');
    await doConfirm(w);
    await doConfirm(w);
    expect(forgetLearning).toHaveBeenCalledWith(['a', 'b']);
    expect(forgetReviews).not.toHaveBeenCalled();
  });

  it('resets nothing when cancelled at the last step', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    await doLongPress(w, 'learn');
    await doConfirm(w);
    await w.get('[data-testid="reset-cancel"]').trigger('click');
    expect(forgetLearning).not.toHaveBeenCalled();
    expect(w.find('[data-testid="reset-sheet"]').exists()).toBe(false);
  });

  it('is not a tap: a tap asks nothing', async () => {
    learned.add('a');
    const w = await doMount();
    await doStart(w);
    await w.get('[data-testid="learn"]').trigger('pointerdown');
    await w.get('[data-testid="learn"]').trigger('pointerup');
    await new Promise(r => setTimeout(r, LONG_PRESS_MS + 50));
    expect(w.find('[data-testid="reset-sheet"]').exists()).toBe(false);
  });
});

// declarative helpers

async function doLongPress(w: VueWrapper, testId: string) {
  await w.get(`[data-testid="${testId}"]`).trigger('pointerdown');
  await new Promise(r => setTimeout(r, LONG_PRESS_MS + 50));
  await w.get(`[data-testid="${testId}"]`).trigger('pointerup');
  await nextTick();
}

async function doConfirm(w: VueWrapper) {
  await w.get('[data-testid="reset-confirm"]').trigger('click');
  await nextTick();
}

function doMount(node = section) {
  return mountSuspended(SectionTree, { props: { nodes: [node], path: [] } });
}

async function doOpenKinds() {
  const w = await doMount(withSentences);
  await doStart(w);
  await w.get('[data-testid="kinds"]').trigger('click');
  await flushPromises();
  return w;
}

/** What the row's progress bar tells a screen reader. */
function readBar(w: VueWrapper) {
  return w.get('[data-testid="section-0"] [role="progressbar"]').attributes('aria-valuetext');
}

async function doStart(w: VueWrapper) {
  await w.get('[data-testid="start"]').trigger('click');
  // Either it went straight in, or the menu's history entry lands.
  await vi.waitFor(() => expect(navigate.mock.calls.length || useRouter().currentRoute.value.hash).toBeTruthy());
  await flushPromises();
}
