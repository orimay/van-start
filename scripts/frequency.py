"""Stamp every course card with `z`, how often its Dutch side is met, on the Zipf scale.

Usage: python3 -I scripts/frequency.py ~/Downloads/van-start/freq/subtlex-nl.tsv

Source: SUBTLEX-NL (Keuleers, Brysbaert & New, 2010), word frequencies from 44 million words of film
and TV subtitles, CC BY-NC-SA 4.0; the TSV is its "with pos and Zipf" sheet saved as tab-separated text.

- A word counts all its forms (the lemma), in the part of speech its card has: `de kom` is the bowl, not `komen`.
- A plural counts only its own form, and never ranks above its singular.
- A word missing from the list is split into two listed words, the compound one step rarer than its rarer part.
- A phrase is as rare as its rarest word, an affix card never standing in for one: it is worth learning once every word in it is.
- Letters and sounds come first.
"""
import json
import math
import re
import sys

DECK = 'public/deck.json'
LETTER_Z = 8.0
UNKNOWN_Z = 1.0
COMPOUND_STEP = 1.0
LINKS = ('', 's', 'en', 'e', '-')
POS = {'noun': 'N', 'proper noun': 'SPEC', 'verb': 'WW', 'adjective': 'ADJ', 'adverb': 'BW', 'pronoun': 'VNW',
       'numeral': 'TW', 'preposition': 'VZ', 'conjunction': 'VG', 'interjection': 'TSW'}
WORD = re.compile(r"[^\W\d_]+(?:['-][^\W\d_]+)*")
ARTICLE = re.compile(r'^(?:de|het) ')
AFFIX = re.compile(r'^-|-$')
PLURAL = re.compile(r'(?:^|; )мн\. ч\. от: ([^;(]+?)(?: \(|;|$)')


def read_counts(path):
    """Form → (form count, lemma count, {pos: (form count, lemma count)})."""
    counts = {}
    with open(path, encoding='utf-8') as lines:
        next(lines)
        for line in lines:
            f = line.rstrip('\n').split('\t')
            parts = f[14].strip('.').split('.')
            forms = [int(n) for n in f[15].strip('.').split('.')]
            lemmas = [int(n) for n in f[16].strip('.').split('.')]
            counts[f[0]] = (int(f[1]), int(f[5] or f[1]), {p: (forms[i], lemmas[i]) for i, p in enumerate(parts)})
    return counts


class Frequencies:
    def __init__(self, counts):
        self.counts = counts
        size = sum(c[0] for c in counts.values()) + len(counts)
        self.per_million = size / 1e6

    def zipf(self, count):
        return math.log10((count + 1) / self.per_million) + 3

    def listed(self, word, part=None, plural=False):
        row = self.counts.get(word) or self.counts.get(word.lower())
        if not row:
            return None
        form, lemma, by_pos = row
        if part in by_pos:
            form, lemma = by_pos[part]
        return self.zipf(form if plural else lemma)

    def word(self, word, part=None, plural=False):
        """A listed word, or else the best split into a listed modifier and head."""
        z = self.listed(word, part, plural)
        if z is not None:
            return z
        splits = []
        lower = word.lower()
        for at in range(3, len(lower) - 2):
            head = self.listed(lower[at:], part, plural)
            if head is None:
                continue
            for link in LINKS:
                stem = lower[:at]
                if link and not stem.endswith(link):
                    continue
                modifier = self.listed(stem[:len(stem) - len(link)] if link else stem)
                if modifier is not None:
                    splits.append(min(head, modifier) - COMPOUND_STEP)
        return max(splits) if splits else None


def cards_of(node):
    yield from node.get('cards', [])
    for child in node.get('children', []):
        yield from cards_of(child)


def stamp(deck, freq):
    cards = list(cards_of(deck))
    for card in cards:
        card.pop('z', None)
    single = {}
    for card in cards:
        words = WORD.findall(ARTICLE.sub('', card['b']))
        if card.get('p') == 'letter':
            card['z'] = LETTER_Z
        elif len(words) == 1:
            z = freq.word(words[0], POS.get(card.get('p')), bool(PLURAL.search(card.get('n', ''))))
            card['z'] = z if z is not None else UNKNOWN_Z
            if not AFFIX.search(card['b']):
                single[words[0]] = max(single.get(words[0], 0), card['z'])
    for card in cards:
        if 'z' in card:
            continue
        zs = []
        for word in WORD.findall(card['b']):
            z = single.get(word) or freq.word(word)
            if z is None and word[0].isupper():
                continue
            zs.append(z if z is not None else UNKNOWN_Z)
        card['z'] = min(zs) if zs else UNKNOWN_Z
    by_word = {card['b']: card for card in cards}
    for card in cards:
        singular = by_word.get((PLURAL.search(card.get('n', '')) or [None, ''])[1].strip())
        if singular:
            card['z'] = min(card['z'], singular['z'])
    for card in cards:
        card['z'] = round(max(card['z'], 0), 2)
    return cards


if __name__ == '__main__':
    deck = json.load(open(DECK, encoding='utf-8'))
    cards = stamp(deck, Frequencies(read_counts(sys.argv[1])))
    with open(DECK, 'w', encoding='utf-8') as out:
        out.write(json.dumps(deck, ensure_ascii=False, separators=(',', ':')))
    print(len(cards), 'cards stamped')
