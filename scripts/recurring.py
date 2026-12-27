"""Note in each section the words of other chapters met in it, as `also`: card ids the section teaches too.

Usage: python3 -I scripts/recurring.py ~/Downloads/van-start/book-svg ~/Downloads/van-start/catalog/notes.txt

- A subsection meets the words of its examples and phrases.
- A part (1A, 1B, ...) also meets every word printed on its pages of the book: page_N.svg text, the pages
  from the catalog's `@ pN` markers.
- A word is met as a course card from the book whose Dutch side is that one word, a noun without its article.
- Words of the section's own chapter are left out: the chapter teaches them already.
"""
import html
import json
import re
import sys

DECK = 'public/deck.json'
WORD = re.compile(r"[^\W\d_]+(?:['-][^\W\d_]+)*")
ARTICLE = re.compile(r'^(?:de|het) ')
PIECE = re.compile(r'<textPath href="#([^"]+)"[^>]*>(.*?)</textPath>', re.S)
PART = re.compile(r'^(\d[AB]) ')
CHAPTER = re.compile(r'^\d ')


def page_text(svg_dir, page):
    """The words printed on a page, its text runs joined."""
    svg = open(f'{svg_dir}/page_{page}.svg', encoding='utf-8').read()
    runs = {}
    for ref, text in PIECE.findall(svg):
        runs.setdefault(ref, []).append(html.unescape(text).strip() or ' ')
    return '\n'.join(''.join(run) for run in runs.values())


def part_pages(catalog):
    """Part code → its pages: from the page it starts on to the page before the next part or theme."""
    starts, page = [], None
    for line in open(catalog, encoding='utf-8'):
        if line.startswith('@ p'):
            page = int(line[3:])
        elif line.startswith(('P ', 'T ')):
            starts.append((line.split()[1] if line.startswith('P ') else None, page))
    pages = {}
    for (code, first), (_, following) in zip(starts, starts[1:] + [(None, page + 1)]):
        if code and first:
            pages[code] = range(first, max(following, first + 1))
    return pages


def cards_of(node):
    yield from node.get('cards', [])
    for child in node.get('children', []):
        yield from cards_of(child)


def words_in(text):
    words = WORD.findall(text)
    return set(words) | {w.lower() for w in words}


def single_word(card):
    """The one word a card teaches, or None for a phrase, an affix, a letter or a sound."""
    if 'book' not in card.get('t', []) or card.get('p') == 'letter' or card.get('k') == 'sound':
        return None
    if card['b'].startswith('-') or card['b'].endswith('-'):
        return None
    words = WORD.findall(ARTICLE.sub('', card['b']) if card.get('p') == 'noun' else card['b'])
    return words[0] if len(words) == 1 else None


def stamp(deck, svg_dir, catalog):
    chapters = [n for n in deck['children'] if CHAPTER.match(n['name'])]
    chapter_of = {c['id']: ch['id'] for ch in chapters for c in cards_of(ch)}
    cards_by_word = {}
    for card in cards_of(deck):
        word = single_word(card)
        if word and card['id'] in chapter_of:
            cards_by_word.setdefault(word, []).append(card['id'])
    pages = part_pages(catalog)

    def note(node, chapter, words, noted):
        met = (id for word in sorted(words) for id in cards_by_word.get(word, ()) if chapter_of[id] != chapter and id not in noted)
        also = list(dict.fromkeys(met))
        node.pop('also', None)
        if also:
            node['also'] = also
        return also

    def walk(node, chapter):
        """The ids noted in the node and under it; a part leaves out those its subsections hold."""
        noted = set()
        for child in node.get('children', []):
            noted |= walk(child, chapter)
        cards = node.get('cards', [])
        text = ' '.join(f"{c.get('xb', '')} {c['b'] if not single_word(c) else ''}" for c in cards)
        part = PART.match(node['name'])
        if part and part[1] in pages:
            text += ' ' + ' '.join(page_text(svg_dir, p) for p in pages[part[1]])
        return noted | set(note(node, chapter, words_in(text), noted))

    for chapter in chapters:
        walk(chapter, chapter['id'])


if __name__ == '__main__':
    deck = json.load(open(DECK, encoding='utf-8'))
    stamp(deck, sys.argv[1], sys.argv[2])
    with open(DECK, 'w', encoding='utf-8') as out:
        out.write(json.dumps(deck, ensure_ascii=False, separators=(',', ':')))
    def nodes_of(node):
        yield node
        for child in node.get('children', []):
            yield from nodes_of(child)
    print(sum(len(n.get('also', [])) for n in nodes_of(deck)), 'words of other chapters noted')
