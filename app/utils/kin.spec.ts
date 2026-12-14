import { describe, expect, it } from 'vitest';
import { akinOf, builtOnOf } from './kin';
import { basesOf, buildIndex } from './links';

const card = (id: string, b: string, n?: string) => ({ id, f: id, b, ...(n && { n }) });
const index = buildIndex([
  card('kopen', 'kopen'), card('ver', 'ver-'), card('daar', 'daar'), card('er', 'er'),
  card('verkopen', 'verkopen', 'от: ver- (пере-) + kopen (покупать)'),
  card('kocht', 'ik kocht', 'прошедшее (делал) от: kopen (покупать)'),
  card('hier', 'hier', 'не путать с: daar (там)'),
]);
const bases = basesOf(index);
const sorted = (ids: ReadonlySet<string> | undefined) => [...(ids ?? [])].sort();

describe('the cards a card is built on', () => {
  const builtOn = builtOnOf(index, bases);

  it('are the parts its note names', () => {
    expect(sorted(builtOn.get('verkopen'))).toEqual(['kopen', 'ver']);
  });

  it('are the word a form is of', () => {
    expect(sorted(builtOn.get('kocht'))).toEqual(['kopen']);
  });

  it('leave out a card its note only compares', () => {
    expect(builtOn.get('hier')).toBeUndefined();
  });
});

describe('the kin of a card', () => {
  const akin = akinOf(index, bases, { er: ['daar'], daar: ['er'] });

  it('are the cards built on it and those it is built on', () => {
    expect(sorted(akin.get('kopen'))).toEqual(['kocht', 'verkopen']);
    expect(sorted(akin.get('verkopen'))).toEqual(['kopen', 'ver']);
  });

  it('are the cards either note links', () => {
    expect(sorted(akin.get('hier'))).toEqual(['daar']);
  });

  it('are the cards it was mixed up with', () => {
    expect(sorted(akin.get('daar'))).toEqual(['er', 'hier']);
  });
});
