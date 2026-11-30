<script setup lang="ts">
import { computed } from 'vue';

/** `inverted`: drawn on an orange button. `started` and `frozen`: further shares after the learned one, named to a screen reader with it. */
const props = defineProps<{ value: number; started?: number; frozen?: number; inverted?: boolean }>();
const percent = (share: number) => `${Math.round(share * 100)}%`;
const parts = computed(() => props.started === undefined && props.frozen === undefined ? undefined : [
  `${percent(props.value)} learned`,
  ...(props.started ? [`${percent(props.started)} started`] : []),
  ...(props.frozen ? [`${percent(props.frozen)} frozen`] : []),
].join(', '));
/** Each drawn share is parted from the drawn one beside it by a line of the track colour on its own inner edge. */
const drawn = computed(() => (['learned', 'started', 'frozen'] as const).filter(share => ({ learned: props.value, started: props.started, frozen: props.frozen })[share]));
const partingOf = (share: 'learned' | 'started' | 'frozen') => {
  const at = drawn.value.indexOf(share);
  return [
    'border-stone-300 dark:border-stone-700',
    { 'border-l': at > 0, 'border-r': at >= 0 && at < drawn.value.length - 1 },
  ];
};
</script>

<template>
  <div class="flex h-1.5 overflow-hidden rounded-full" :class="inverted ? 'bg-white/30' : 'bg-stone-300 dark:bg-stone-700'" role="progressbar" :aria-valuenow="Math.round(value * 100)" :aria-valuetext="parts" aria-valuemin="0" aria-valuemax="100">
    <div class="h-full transition-[width] duration-300" :class="[inverted ? 'bg-white' : 'bg-learned', partingOf('learned')]" data-testid="bar-learned" :style="{ width: `${value * 100}%` }" />
    <div v-if="started" class="h-full bg-started transition-[width] duration-300" :class="partingOf('started')" data-testid="bar-started" :style="{ width: `${started * 100}%` }" />
    <div v-if="frozen" class="h-full bg-frozen transition-[width] duration-300" :class="partingOf('frozen')" data-testid="bar-frozen" :style="{ width: `${frozen * 100}%` }" />
  </div>
</template>
