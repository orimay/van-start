import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Row = [string, string?, string?, string?, string?];
const LANGS = ['es', 'pt', 'ro'] as const;
const MARK = /^(pl\. )?[mfn]\.((\/|\/pl\. )[mfn]\.)*( |$)/;
const rows = Object.fromEntries(LANGS.map(lang => [lang, JSON.parse(readFileSync(`public/lang/${lang}.json`, 'utf8')).cards as Record<string, Row>]));

describe("a card's gender mark", () => {
  it('opens its note in es, pt and ro alike, or in none of them', () => {
    const uneven = Object.keys(rows.es!).filter(id => new Set(LANGS.map(lang => MARK.test(rows[lang]![id]?.[3] ?? ''))).size > 1);
    expect(uneven.map(id => rows.es![id]![0])).toEqual([]);
  });

  it('is written as `pl. m.`, never `m.pl.`', () => {
    const glued = LANGS.flatMap(lang => Object.values(rows[lang]!).filter(row => /^[mfn]\.\s?pl\./.test(row[3] ?? '')).map(row => `${lang}: ${row[0]}`));
    expect(glued).toEqual([]);
  });
});
