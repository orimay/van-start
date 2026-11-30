import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ProgressBar from './ProgressBar.vue';

describe('a share after another', () => {
  it('is parted from it by a line of the page colour', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0.2, started: 0.2, frozen: 0.4 } });
    expect(readParted(w)).toEqual({ started: true, frozen: true });
  });

  it('is not parted from an empty share before it', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0, started: 0.5, frozen: 0.2 } });
    expect(readParted(w)).toEqual({ started: false, frozen: true });
  });

  it('stands alone when nothing comes before it', async () => {
    const w = await mountSuspended(ProgressBar, { props: { value: 0, started: 0, frozen: 1 } });
    expect(readParted(w)).toEqual({ frozen: false });
  });
});

// declarative helpers

/** Which shares drawn after the learned one open with a parting line. */
function readParted(w: VueWrapper) {
  return Object.fromEntries((['started', 'frozen'] as const)
    .map(share => [share, w.find(`[data-testid="bar-${share}"]`)] as const)
    .filter(([, part]) => part.exists())
    .map(([share, part]) => [share, part.classes().includes('border-l')]));
}
