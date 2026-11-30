import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ProgressBar from './ProgressBar.vue';

describe('a share', () => {
  it('is parted by a line of the page colour on each side another share is drawn', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0.2, started: 0.2, frozen: 0.4 } });
    expect(readParted(w)).toEqual({
      learned: { left: false, right: true },
      started: { left: true, right: true },
      frozen: { left: true, right: false },
    });
  });

  it('is not parted from an empty share', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0, started: 0.5, frozen: 0.2 } });
    expect(readParted(w)).toEqual({
      started: { left: false, right: true },
      frozen: { left: true, right: false },
    });
  });

  it('is not parted from the empty track after the last share', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0.3, started: 0.2 } });
    expect(readParted(w)).toEqual({
      learned: { left: false, right: true },
      started: { left: true, right: false },
    });
  });

  it('stands alone when no other share is drawn', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0, started: 0, frozen: 1 } });
    expect(readParted(w)).toEqual({ frozen: { left: false, right: false } });
  });
});

// declarative helpers

/** Which sides of each drawn share carry a parting line. An empty learned share stays in the bar at no width, so it can grow from there. */
function readParted(w: VueWrapper) {
  return Object.fromEntries((['learned', 'started', 'frozen'] as const)
    .map(share => [share, w.find(`[data-testid="bar-${share}"]`)] as const)
    .filter(([, part]) => part.exists() && part.attributes('style') !== 'width: 0%;')
    .map(([share, part]) => [share, { left: part.classes().includes('border-l'), right: part.classes().includes('border-r') }]));
}
