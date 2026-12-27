import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import Learn from './learn.vue';
import type { DeckCard } from '@/utils/deck';
import { installAtMove, noteMove } from '@/utils/update-hold';
import { markUpdateReload } from '@/utils/update-reload';
import { sessions } from '@/db/sessions';

vi.mock('@/utils/speak');

const cards: DeckCard[] = Array.from({ length: 4 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` }));

beforeEach(async () => {
  for (const k of sessions.keys()) sessions.remove(k);
  sessionStorage.clear();
  const store = useStore();
  await store.ready;
  store.progress.value = {};
  store.passed.value = {};
  store.scores.value = {};
  store.deck.value = { id: 'root', name: 'Root', cards: structuredClone(cards) };
  store.updateSettings({ groupSize: 5, games: ['match', 'choice', 'recallNative', 'recall', 'type'], topUp: undefined });
});

describe('a section not started', () => {
  it('opens on its games ahead with Start', async () => {
    const w = await doMount();
    expect(w.find('[data-testid="prompt"]').exists()).toBe(false);
    expect(w.get('[data-testid="preview-title"]').text()).toBe('Games ahead');
    expect(readProgress(w).map(g => g.passed)).toEqual(['0', '0', '0', '0', '0', '0']);
    expect(w.get('[data-testid="resume"]').text()).toBe('Start');
    await doClick(w, 'resume');
    expect(promptOf(w)).toBe('p0');
  });
});

describe('the intro of a group with sections', () => {
  it('shows the group own words first, then each section in deck order', async () => {
    useStore().deck.value = {
      id: 'root', name: 'Root', cards: [{ id: 'o', f: 'own', b: 'own' }],
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }], children: [{ id: 'aa', name: 'AA', cards: [{ id: 'aa1', f: 'aa1', b: 'aa1' }] }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }] },
      ],
    };
    const w = await doOpen();
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(promptOf(w));
      await doClick(w, 'next');
    }
    expect(seen).toEqual(['own', 'a1', 'aa1', 'b1']);
  });

  it('leaves out a frozen section and the sections under it', async () => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root', cards: [{ id: 'o', f: 'own', b: 'own' }],
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }], children: [{ id: 'aa', name: 'AA', cards: [{ id: 'aa1', f: 'aa1', b: 'aa1' }] }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }] },
      ],
    };
    store.freeze('a');
    onTestFinished(() => store.unfreeze('a'));
    expect(await introPrompts(await doOpen(), 2)).toEqual(['own', 'b1']);
  });
});

describe('a group taken by frequency', () => {
  beforeEach(() => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1', z: 2 }, { id: 'a2', f: 'a2', b: 'a2', z: 6 }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1', z: 3 }, { id: 'b2', f: 'b2', b: 'b2', z: 5 }] },
      ],
    };
    store.updateSettings({ groupSize: 2, order: undefined });
  });

  it('holds the most frequent words of the section first', async () => {
    expect((await introPrompts(await doOpen(), 2)).sort()).toEqual(['a2', 'b2']);
  });

  it('holds the words in deck order when set so', async () => {
    const store = useStore();
    store.updateSettings({ order: 'book' });
    onTestFinished(() => store.updateSettings({ order: undefined }));
    expect(await introPrompts(await doOpen(), 2)).toEqual(['a1', 'a2']);
  });

  it('leaves out a frozen section', async () => {
    const store = useStore();
    store.freeze('a');
    onTestFinished(() => store.unfreeze('a'));
    expect((await introPrompts(await doOpen(), 2)).sort()).toEqual(['b1', 'b2']);
  });

  it('is topped up with the most frequent words that follow when set so', async () => {
    const store = useStore();
    store.updateSettings({ topUp: 'next' });
    store.rate('a1', store.Rating.Again);
    expect((await introPrompts(await doOpen('0'), 2)).sort()).toEqual(['a2', 'b2']);
  });
});

describe('a word of another chapter met in the section', () => {
  beforeEach(() => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }, { id: 'a2', f: 'a2', b: 'a2' }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }], also: ['a1', 'a2'] },
      ],
    };
    store.updateSettings({ groupSize: 2 });
  });

  it('joins its group after the section own words', async () => {
    expect(await introPrompts(await doOpen('1'), 2)).toEqual(['b1', 'a1']);
  });

  it('is not taught again once learned', async () => {
    const store = useStore();
    store.rate('a1', store.Rating.Good);
    expect(await introPrompts(await doOpen('1'), 2)).toEqual(['b1', 'a2']);
  });

  it('is taught when its own section is frozen', async () => {
    const store = useStore();
    store.freeze('a');
    onTestFinished(() => store.unfreeze('a'));
    expect(await introPrompts(await doOpen('1'), 2)).toEqual(['b1', 'a1']);
  });

  it('is topped up from a section after where it is met, while its own section is frozen', async () => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'x', name: 'X', cards: [{ id: 'x1', f: 'x1', b: 'x1' }] },
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }], also: ['a1'] },
      ],
    };
    store.freeze('a');
    onTestFinished(() => store.unfreeze('a'));
    store.updateSettings({ groupSize: 3, topUp: 'next' });
    expect(await introPrompts(await doOpen('0'), 3)).toEqual(['x1', 'b1', 'a1']);
  });

  it('is not topped up twice from the words that follow', async () => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }], also: ['b1'] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }] },
      ],
    };
    store.updateSettings({ groupSize: 4, topUp: 'next' });
    expect(leftOf(await doOpen('0'))).toBe(2);
  });
});

describe('a word mixed up with another', () => {
  afterEach(() => useStore().unconfuse('a1', 'b1'));

  it('brings the other into its group, from any section, right after it', async () => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }, { id: 'a2', f: 'a2', b: 'a2' }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }] },
      ],
    };
    store.confuse('a1', 'b1');
    const w = await doOpen('0');
    expect(await introPrompts(w, 3)).toEqual(['a1', 'b1', 'a2']);
  });
});

describe('a hard word', () => {
  it('missed on the last card moves to the next group, as the summary says', async () => {
    useStore().updateSettings({ games: ['recall'] });
    const w = await doOpen();
    await introPrompts(w, 4);
    await doClick(w, 'start-game');
    while (!w.find('[data-testid="done"]').exists()) {
      const last = leftOf(w) === 1;
      await doClick(w, 'reveal');
      await doClick(w, last ? 'forgot' : 'remembered');
    }
    expect(w.get('[data-testid="carried"]').text()).toBe('1 hard word moves to the next group');
  });

  it('opens the next visit on its ring, not as a new word', async () => {
    useStore().updateSettings({ games: ['recall'] });
    const first = await doOpen();
    await introPrompts(first, 4);
    await doClick(first, 'start-game');
    let carried = '';
    while (!first.find('[data-testid="done"]').exists()) {
      const last = leftOf(first) === 1;
      if (last) carried = promptOf(first);
      await doClick(first, 'reveal');
      await doClick(first, last ? 'forgot' : 'remembered');
    }
    first.unmount();
    const w = await doMount();
    await doContinue(w);
    expect(promptOf(w)).toBe(carried);
    ensureExists(w, 'shows-left');
  });
});

describe('a carried word missed again', () => {
  it('starts its ring over on the next visit', async () => {
    useStore().updateSettings({ games: ['recall'] });
    sessions.set('learn-rungs', JSON.stringify({ k0: { recall: 1 } }));
    const first = await doOpen();
    await introPrompts(first, 4);
    await doClick(first, 'start-game');
    while (!first.find('[data-testid="shows-left"]').exists()) await doRecall(first);
    const carried = promptOf(first);
    const full = Number(first.get('[data-testid="shows-left"]').attributes('aria-label')!.split(' ')[0]) + 1;
    await doClick(first, 'reveal');
    await doClick(first, 'forgot');
    first.unmount();
    // A group built afresh asks the word from its stored rung.
    sessions.remove('learn-resume:all');
    const w = await doMount();
    await doContinue(w);
    while (promptOf(w) !== carried) await doRecall(w);
    expect(w.get('[data-testid="shows-left"]').attributes('aria-label')).toBe(`${full} left`);
  });
  it('keeps its ring when Back takes the miss back', async () => {
    useStore().updateSettings({ games: ['recall'] });
    sessions.set('learn-rungs', JSON.stringify({ k0: { recall: 1 } }));
    const first = await doOpen();
    await introPrompts(first, 4);
    await doClick(first, 'start-game');
    while (!first.find('[data-testid="shows-left"]').exists()) await doRecall(first);
    const carried = promptOf(first);
    const ring = first.get('[data-testid="shows-left"]').attributes('aria-label');
    await doClick(first, 'reveal');
    await doClick(first, 'forgot');
    await doClick(first, 'previous');
    first.unmount();
    // A group built afresh asks the word from its stored rung.
    sessions.remove('learn-resume:all');
    const w = await doMount();
    await doContinue(w);
    while (promptOf(w) !== carried) await doRecall(w);
    expect(w.get('[data-testid="shows-left"]').attributes('aria-label')).toBe(ring);
  });
});

describe('a group left halfway', () => {
  it('offers only Continue, under where it was left off', async () => {
    await doLeaveAfter(2);
    const w = await doMount();
    expect(w.get('[data-testid="preview-title"]').text()).toBe('Where you left off');
    expect(w.findAll('button').map(b => b.text()).filter(t => t !== '‹')).toEqual(['Continue']);
  });

  it('can be continued at the card it was left on', async () => {
    await doLeaveAfter(2);
    const w = await doMount();
    await doContinue(w);
    expect(promptOf(w)).toBe('p2');
  });

  it('continues at the page of the game it was left on', async () => {
    useStore().updateSettings({ games: ['recallNative', 'recall'] });
    const before = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(before, 'next');
    await doClick(before, 'start-game');
    for (let i = 0; i < 40 && !before.find('[data-testid="start-game"]').exists(); i++) {
      await doRecall(before);
    }
    expect(before.get('[data-testid="stage"]').text()).toContain('Speaking');
    before.unmount();
    const w = await doMount();
    await doClick(w, 'resume');
    expect(w.get('[data-testid="stage"]').text()).toContain('Speaking');
  });

  it('continues at the earliest game a word of it has not passed', async () => {
    useStore().updateSettings({ games: ['recallNative', 'recall'] });
    const before = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(before, 'next');
    await doClick(before, 'start-game');
    await doClick(before, 'reveal');
    await doClick(before, 'forgot');
    for (let i = 0; i < 40 && !before.find('[data-testid="start-game"]').exists(); i++) await doRecall(before);
    await doClick(before, 'start-game');
    expect(before.get('[data-testid="stage"]').text()).toContain('Speaking');
    await doRecall(before);
    before.unmount();
    const w = await doMount();
    await doClick(w, 'resume');
    expect(w.get('[data-testid="stage"]').text()).toContain('Reading');
  });

  it('continues listening with the word hidden', async () => {
    useStore().updateSettings({ games: ['recallNative', 'listen'] });
    const before = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(before, 'next');
    await doClick(before, 'start-game');
    for (let i = 0; i < 40 && !before.find('[data-testid="start-game"]').exists(); i++) await doRecall(before);
    await doClick(before, 'start-game');
    await doRecall(before);
    before.unmount();
    const w = await doMount();
    await doContinue(w);
    expect(w.get('[data-testid="stage"]').text()).toContain('Listening');
    expect(w.find('[data-testid="prompt"]').exists()).toBe(false);
  });

  it('goes on listening with the word hidden after an app update', async () => {
    useStore().updateSettings({ games: ['recallNative', 'listen'] });
    const before = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(before, 'next');
    await doClick(before, 'start-game');
    for (let i = 0; i < 40 && !before.find('[data-testid="start-game"]').exists(); i++) await doRecall(before);
    await doClick(before, 'start-game');
    await doRecall(before);
    history.replaceState(null, '', '/learn?path=all');
    await doUpdate(before);
    const w = await doMount();
    if (w.find('[data-testid="start-game"]').exists()) await doClick(w, 'start-game');
    expect(w.get('[data-testid="stage"]').text()).toContain('Listening');
    expect(w.find('[data-testid="prompt"]').exists()).toBe(false);
  });

  it('goes on at the page of the game it was left on after an app update', async () => {
    useStore().updateSettings({ games: ['recallNative', 'recall'] });
    const before = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(before, 'next');
    await doClick(before, 'start-game');
    for (let i = 0; i < 40 && !before.find('[data-testid="start-game"]').exists(); i++) await doRecall(before);
    history.replaceState(null, '', '/learn?path=all');
    await doUpdate(before);
    const w = await doMount();
    expect(w.get('[data-testid="stage"]').text()).toContain('Speaking');
    w.unmount();
    const again = await doMount();
    await doClick(again, 'resume');
    expect(again.get('[data-testid="stage"]').text()).toContain('Speaking');
  });

  it('keeps its misses on their ladder when continued', async () => {
    // Enough words after the miss to bring it back.
    useStore().deck.value = { id: 'root', name: 'Root', cards: Array.from({ length: 10 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` })) };
    useStore().updateSettings({ groupSize: 10, games: ['pronounce', 'recall'], pronounceFirst: true });
    const before = await doOpen();
    await doClick(before, 'start-game');
    await doClick(before, 'reveal');
    await doClick(before, 'forgot');
    await doRecall(before);
    before.unmount();
    const w = await doMount();
    await doContinue(w);
    while (promptOf(w) !== 'p0') await doRecall(w);
    ensureExists(w, 'shows-left');
  });

  it('keeps a miss on its ladder after some of its words went through every game', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: Array.from({ length: 10 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` })) };
    useStore().updateSettings({ groupSize: 10, games: ['recall'] });
    const first = await doOpen();
    await introPrompts(first, 10);
    await doClick(first, 'start-game');
    await doRecall(first);
    const missed = promptOf(first);
    await doClick(first, 'reveal');
    await doClick(first, 'forgot');
    first.unmount();
    const w = await doMount();
    await doContinue(w);
    while (promptOf(w) !== missed) await doRecall(w);
    ensureExists(w, 'shows-left');
  });

  it('keeps a miss on its ladder after a mix-up brought another word to its words', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: Array.from({ length: 10 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` })) };
    useStore().updateSettings({ groupSize: 5, games: ['recall'] });
    const first = await doOpen();
    await introPrompts(first, 5);
    await doClick(first, 'start-game');
    const missed = promptOf(first);
    await doClick(first, 'reveal');
    await doClick(first, 'forgot');
    first.unmount();
    useStore().confuse('k1', 'k8');
    const w = await doMount();
    await doContinue(w);
    while (promptOf(w) !== missed) await doRecall(w);
    ensureExists(w, 'shows-left');
  });

  it('meets the words a larger group adds before going on', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: Array.from({ length: 15 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` })) };
    useStore().updateSettings({ groupSize: 10, games: ['recall'] });
    const first = await doOpen();
    await introPrompts(first, 10);
    await doClick(first, 'start-game');
    await doRecall(first);
    await doRecall(first);
    first.unmount();
    useStore().updateSettings({ groupSize: 15 });
    const w = await doMount();
    await doContinue(w);
    expect(await introPrompts(w, 5)).toEqual(['p10', 'p11', 'p12', 'p13', 'p14']);
  });

  it('starts afresh at the first game when the words it holds are no longer the group', async () => {
    useStore().updateSettings({ games: ['pronounce', 'recall'], pronounceFirst: true });
    useStore().passed.value = { k2: ['pronounce'], k3: ['pronounce'] };
    const at = { stage: 1, queue: [{ match: false, ids: ['k3'] }], size: 2, reported: [] };
    sessions.set('learn-resume:all', JSON.stringify({ path: 'all', ids: ['k2', 'k3'], stage: 1, typeMistakes: [], at }));
    const w = await doMount();
    await doContinue(w);
    expect(promptOf(w)).toBe('p0');
  });

  it('goes on without asking after an app update', async () => {
    await doLeaveAfter(2);
    history.replaceState(null, '', '/learn?path=all');
    markUpdateReload();
    const w = await doMount();
    expect(w.find('[data-testid="resume"]').exists()).toBe(false);
    expect(promptOf(w)).toBe('p2');
  });

  it('is offered as usual after an app update reloaded another page', async () => {
    await doLeaveAfter(2);
    history.replaceState(null, '', '/');
    markUpdateReload();
    history.replaceState(null, '', '/learn?path=all');
    const w = await doMount();
    expect(w.find('[data-testid="resume"]').exists()).toBe(true);
  });

  it('is offered as usual on the next visit after an update', async () => {
    await doLeaveAfter(2);
    markUpdateReload();
    (await doMount()).unmount();
    const w = await doMount();
    expect(w.find('[data-testid="resume"]').exists()).toBe(true);
  });

  it('shows the games its words passed', async () => {
    await doLeaveAfter(2);
    const w = await doMount();
    expect(readProgress(w)).toEqual([
      { game: 'Intro', passed: '2', of: '4' },
      { game: 'Associating', passed: '0', of: '4' },
      { game: 'Recognizing', passed: '0', of: '4' },
      { game: 'Reading', passed: '0', of: '4' },
      { game: 'Speaking', passed: '0', of: '4' },
      { game: 'Writing', passed: '0', of: '4' },
    ]);
  });

  // Pronouncing first skips the intro, and a group topped up from the deck brings words with games passed but no answers.
  it('counts the intro passed for a word with answers on record, and only then', async () => {
    await doLeaveAfter(2);
    useStore().saveScore('k2', 'recall', { right: 0, wrong: 1 });
    useStore().pass('k3', 'match');
    const w = await doMount();
    expect(readProgress(w).slice(0, 2)).toEqual([
      { game: 'Intro', passed: '3', of: '4' },
      { game: 'Associating', passed: '1', of: '4' },
    ]);
  });

  it('counts an affix through the games played by ear', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [{ id: 'af', f: 'acting on someone', b: 'be-', xb: 'bewonen' }, ...structuredClone(cards)] };
    useStore().updateSettings({ games: ['listen', 'recall', 'dictation'] });
    await doLeaveAfter(2);
    const w = await doMount();
    expect(readProgress(w)).toEqual([
      { game: 'Intro', passed: '2', of: '5' },
      { game: 'Listening', passed: '1', of: '5' },
      { game: 'Speaking', passed: '0', of: '5' },
      { game: 'Dictation', passed: '1', of: '5' },
    ]);
  });

  // One cell per word: each game's runs read back over the words, lined up the same way in every game.
  it('lines up the words each game passed, so a word one game lacks sits under the others', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [{ id: 'af', f: 'acting on someone', b: 'be-', xb: 'bewonen' }, ...structuredClone(cards)] };
    useStore().updateSettings({ games: ['listen', 'recall', 'dictation'] });
    await doLeaveAfter(2);
    const w = await doMount();
    expect(readRuns(w)).toEqual(['##___', '#____', '_____', '#____']);
  });

  it('leaves a section none of its words are in not started', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 2) }, { id: 'b', name: 'B', cards: structuredClone(cards).slice(2) }] };
    useStore().updateSettings({ groupSize: 2 });
    await doLeaveAfter(1, '0');
    const w = await doMount('1');
    expect(w.get('[data-testid="resume"]').text()).toBe('Start');
  });
});

describe('an app update', () => {
  it('keeps a learned group on its done screen', async () => {
    useStore().updateSettings({ games: ['recallNative'] });
    useStore().deck.value = { id: 'root', name: 'Root', cards: Array.from({ length: 8 }, (_, i) => ({ id: `k${i}`, f: `p${i}`, b: `a${i}` })) };
    useStore().updateSettings({ groupSize: 4 });
    const first = await doOpen();
    await introPrompts(first, 4);
    await doClick(first, 'start-game');
    for (let i = 0; i < 4; i++) await doRecall(first);
    ensureExists(first, 'next-group');
    await doUpdate(first);
    ensureExists(await doMount(), 'next-group');
  });
});

describe('the games of a group', () => {
  it('follow the intro with the first game turned on', async () => {
    useStore().updateSettings({ games: ['recallNative', 'type'] });
    const w = await doOpen();
    for (let i = 0; i < cards.length; i++) await doClick(w, 'next');
    expect(w.get('[data-testid="stage"]').text()).toBe('Reading · 2/3');
  });

  it('run recall native after choice', async () => {
    useStore().updateSettings({ games: ['choice', 'recallNative'] });
    const w = await doOpen();
    expect(w.get('[data-testid="stage"]').text()).toBe('Intro · 1/3');
  });
});

describe('pronouncing in place of the intro', () => {
  it('meets the words in deck order', async () => {
    useStore().updateSettings({ games: ['pronounce', 'recall'], pronounceFirst: true });
    const w = await doOpen();
    await doClick(w, 'start-game');
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(promptOf(w));
      await doRecall(w);
    }
    expect(seen).toEqual(['p0', 'p1', 'p2', 'p3']);
  });

  it('meets the words of a continued group in deck order', async () => {
    useStore().updateSettings({ games: ['pronounce', 'recall'], pronounceFirst: true });
    useStore().pass('k2', 'recall');
    const w = await doMount();
    await doContinue(w);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(promptOf(w));
      await doRecall(w);
    }
    expect(seen).toEqual(['p0', 'p1', 'p2', 'p3']);
  });
});

describe('a short last group', () => {
  beforeEach(() => {
    const store = useStore();
    store.deck.value = {
      id: 'root', name: 'Root',
      children: [
        { id: 'a', name: 'A', cards: [{ id: 'a1', f: 'a1', b: 'a1' }, { id: 'a2', f: 'a2', b: 'a2' }, { id: 'a3', f: 'a3', b: 'a3' }] },
        { id: 'b', name: 'B', cards: [{ id: 'b1', f: 'b1', b: 'b1' }, { id: 'b2', f: 'b2', b: 'b2' }] },
      ],
    };
    store.updateSettings({ groupSize: 3 });
    store.rate('a1', store.Rating.Again);
  });

  it('is topped up from the next section when set so', async () => {
    useStore().updateSettings({ topUp: 'next' });
    const w = await doOpen('0');
    expect(await introPrompts(w, 3)).toEqual(['a2', 'a3', 'b1']);
  });

  it('is topped up with the words that gave trouble by default', async () => {
    const w = await doOpen('0');
    expect((await introPrompts(w, 3)).sort()).toEqual(['a1', 'a2', 'a3']);
  });
});

describe('words met in another group', () => {
  beforeEach(() => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 3) }, { id: 'b', name: 'B', cards: structuredClone(cards).slice(3) }] };
    useStore().updateSettings({ groupSize: 3, games: ['recall'] });
  });

  it('are skipped in the intro of a section', async () => {
    await doLeaveAfter(2);
    const w = await doMount('0');
    await doContinue(w);
    expect(promptOf(w)).toBe('p2');
  });

  it('are skipped in the games they passed', async () => {
    const all = await doOpen();
    await introPrompts(all, 3);
    await doClick(all, 'start-game');
    const recalled = [promptOf(all)];
    await doRecall(all);
    recalled.push(promptOf(all));
    await doRecall(all);
    all.unmount();
    const w = await doMount('0');
    await doContinue(w);
    expect(promptOf(w)).toBe(['p0', 'p1', 'p2'].find(p => !recalled.includes(p)));
    await doRecall(w);
    ensureExists(w, 'done');
  });

  it('are skipped in the parent group too', async () => {
    await doLeaveAfter(2, '0');
    const w = await doMount();
    await doContinue(w);
    expect(promptOf(w)).toBe('p2');
  });

  it('come back for a game turned on after they were learned', async () => {
    const store = useStore();
    for (const c of cards.slice(0, 3)) store.rate(c.id, store.Rating.Good);
    for (const c of cards.slice(0, 3)) for (const g of ['intro', 'recall']) store.pass(c.id, g);
    store.pass('k0', 'type');
    store.updateSettings({ groupSize: 2, games: ['recall', 'type'] });
    const w = await doMount('0');
    await doContinue(w);
    ensureExists(w, 'session-progress');
    expect(w.get('[data-testid="stage"]').text()).toContain('Writing');
    expect(w.get('[data-testid="left"]').text()).toBe('left 2');
  });

  it('skip the games they passed when they top up a short group', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 1) }, { id: 'b', name: 'B', cards: structuredClone(cards).slice(1) }] };
    await doLeaveAfter(2, '1');
    useStore().updateSettings({ topUp: 'next' });
    const w = await doOpen('0');
    expect(promptOf(w)).toBe('p0');
    await doClick(w, 'next');
    ensureExists(w, 'start-game');
  });


  it('continue a topped-up group at the card it was left on', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 1) }, { id: 'b', name: 'B', cards: structuredClone(cards).slice(1) }] };
    useStore().updateSettings({ topUp: 'next' });
    const first = await doOpen('0');
    await doClick(first, 'next');
    await doClick(first, 'next');
    first.unmount();
    const w = await doMount('0');
    await doContinue(w);
    expect(promptOf(w)).toBe('p2');
  });
});

describe('a continued group', () => {
  it('holds as many words as a group holds now', async () => {
    sessions.set('learn-resume:all', JSON.stringify({ path: 'all', ids: ['k0', 'k1', 'k2', 'k3'], stage: 0, typeMistakes: [] }));
    useStore().pass('k0', 'intro');
    useStore().updateSettings({ groupSize: 2 });
    const w = await doMount();
    await doContinue(w);
    expect(w.get('[data-testid="left"]').text()).toBe('left 1');
  });

  it('takes the words not learned yet in deck order, started or not', async () => {
    useStore().updateSettings({ games: ['pronounce', 'recall'], pronounceFirst: true, groupSize: 2 });
    useStore().pass('k3', 'recall');
    const w = await doMount();
    await doContinue(w);
    const seen = [promptOf(w)];
    await doRecall(w);
    seen.push(promptOf(w));
    expect(seen).toEqual(['p0', 'p1']);
  });
});

describe('a spot topped up past a multiple of five', () => {
  it('is not continued', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 1) }, { id: 'b', name: 'B', cards: Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, f: `n${i}`, b: `n${i}` })) }] };
    sessions.set('learn-resume:0', JSON.stringify({ path: '0', ids: ['k0', 'n0', 'n1', 'n2', 'n3', 'n4'], stage: 0, typeMistakes: [] }));
    const w = await doMount('0');
    expect(w.get('[data-testid="resume"]').text()).toBe('Start');
  });
});

describe('words started under other settings', () => {
  it('count as new when they passed none of the games on', async () => {
    const store = useStore();
    for (const c of cards.slice(0, 3)) {
      store.rate(c.id, store.Rating.Good);
      store.pass(c.id, 'intro');
    }
    store.updateSettings({ groupSize: 2, games: ['pronounce', 'recall'], pronounceFirst: true });
    const w = await doMount();
    expect(w.get('[data-testid="resume"]').text()).toBe('Start');
    await doClick(w, 'resume');
    await doClick(w, 'start-game');
    expect(promptOf(w)).toBe('p0');
  });

  it('are offered to continue when they are past the first group', async () => {
    useStore().pass('k3', 'intro');
    useStore().updateSettings({ groupSize: 2, games: ['recall'] });
    const w = await doMount();
    // The group to continue is the first two words; the started k3 is not in it.
    expect(readProgress(w)).toEqual([{ game: 'Intro', passed: '0', of: '2' }, { game: 'Speaking', passed: '0', of: '2' }]);
  });

  it('are offered to continue before a short group asks to be topped up', async () => {
    useStore().deck.value = { id: 'root', name: 'Root', cards: [], children: [{ id: 'a', name: 'A', cards: structuredClone(cards).slice(0, 2) }, { id: 'b', name: 'B', cards: structuredClone(cards).slice(2) }] };
    useStore().pass('k1', 'intro');
    useStore().updateSettings({ groupSize: 3, games: ['recall'] });
    const w = await doMount('0');
    ensureExists(w, 'resume');
    expect(w.find('[data-testid="top-up-next"]').exists()).toBe(false);
  });
});

// declarative helpers

async function introPrompts(w: VueWrapper, n: number) {
  const seen = [];
  for (let i = 0; i < n; i++) {
    seen.push(promptOf(w));
    await doClick(w, 'next');
  }
  return seen;
}

const mounted: VueWrapper[] = [];
afterEach(() => mounted.splice(0).forEach(w => w.unmount()));

async function doMount(path = 'all') {
  const w = await mountSuspended(Learn, { route: `/learn?path=${path}` });
  mounted.push(w);
  return w;
}

/** Mounts the section and goes past its games ahead into the group. */
async function doOpen(path = 'all') {
  const w = await doMount(path);
  await doClick(w, 'resume');
  return w;
}

function promptOf(w: VueWrapper) {
  return w.get('[data-testid="prompt"]').text();
}

async function doClick(w: VueWrapper, testId: string) {
  await w.get(`[data-testid="${testId}"]`).trigger('click');
  await nextTick();
}

async function doRecall(w: VueWrapper) {
  await doClick(w, 'reveal');
  await doClick(w, 'remembered');
}

function ensureExists(w: VueWrapper, testId: string) {
  expect(w.find(`[data-testid="${testId}"]`).exists()).toBe(true);
}

/** Installs an update the way the app does, then leaves the page as the reload would. */
/** Installs an update the moment the writes so far have landed, as the app would. */
async function doUpdate(w: VueWrapper) {
  const scope = effectScope();
  let installed = false;
  noteMove();
  scope.run(() => installAtMove(() => true, () => (installed = true)));
  await vi.waitFor(() => expect(installed).toBe(true));
  scope.stop();
  w.unmount();
}

async function doLeaveAfter(n: number, path = 'all') {
  const w = await doOpen(path);
  for (let i = 0; i < n; i++) await doClick(w, 'next');
  w.unmount();
}

const RUN_LEFT = /left: ([\d.]+)%/;
const RUN_WIDTH = /width: ([\d.]+)%/;
/** Each game's bar as one character a word, `#` where the game passed it. */
function readRuns(w: VueWrapper) {
  return w.findAll('[role="progressbar"]').map(bar => {
    const size = Number(bar.attributes('aria-valuemax'));
    const cells = Array.from({ length: size }, () => '_');
    for (const run of bar.findAll('[data-testid="resume-run"]')) {
      const style = run.attributes('style') ?? '';
      const left = parseFloat(RUN_LEFT.exec(style)![1]!);
      const width = parseFloat(RUN_WIDTH.exec(style)![1]!);
      cells.fill('#', Math.round((left / 100) * size), Math.round(((left + width) / 100) * size));
    }
    return cells.join('');
  });
}

/** Each game's bar on the offer to continue. */
function readProgress(w: VueWrapper) {
  return w.findAll('[data-testid="resume-progress"]').map(row => {
    const bar = row.get('[role="progressbar"]');
    return { game: row.get('[data-testid="resume-game"]').text(), passed: bar.attributes('aria-valuenow'), of: bar.attributes('aria-valuemax') };
  });
}

/** Continues the saved spot, past the page of its game. */
async function doContinue(w: VueWrapper) {
  await doClick(w, 'resume');
  if (w.find('[data-testid="start-game"]').exists()) await doClick(w, 'start-game');
}

function leftOf(w: VueWrapper) {
  return Number(w.get('[data-testid="left"]').text().replace('left ', ''));
}

