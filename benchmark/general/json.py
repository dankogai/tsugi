# json: a document of 100000 items made from a generator, written as JSON,
# read back by the standard library's json, walked all the way down, and
# written again. Then the lengths of the two texts, and what the walk
# counted: objects, arrays, keys, strings and their characters, numbers
# and their sum.
#
# Its name is the name of the module it uses, so it is run with `python -P`,
# which does not look for modules beside it.
import json

ITEMS = 100000
MASK = 0xFFFFFFFF

SYLLABLES = [
    "ka", "ri", "to", "su", "me", "no", "ha", "yu",
    "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
]  # fmt: skip

seed = 42


def next_number():
    """The next number of the generator: x * 1664525 + 1013904223, mod 2^32."""
    global seed
    seed = (seed * 1664525 + 1013904223) & MASK
    return seed


def item(i):
    a = next_number()
    name = SYLLABLES[a >> 28] + SYLLABLES[(a >> 24) & 15]
    name += SYLLABLES[(a >> 20) & 15]
    b = next_number()
    tags = [SYLLABLES[(b >> (16 + 4 * k)) & 15] for k in range(b >> 30)]
    score = next_number() >> 22
    d = next_number()
    pos = {"x": d >> 22, "y": (d >> 12) & 1023}
    return {"id": i, "name": name, "tags": tags, "score": score, "pos": pos}


class Walk:
    def __init__(self):
        self.objects = self.arrays = self.keys = 0
        self.strings = self.chars = self.numbers = self.sum = 0

    def visit(self, v):
        if isinstance(v, dict):
            self.objects += 1
            self.keys += len(v)
            for x in v.values():
                self.visit(x)
        elif isinstance(v, list):
            self.arrays += 1
            for x in v:
                self.visit(x)
        elif isinstance(v, str):
            self.strings += 1
            self.chars += len(v)
        elif isinstance(v, (int, float)):
            self.numbers += 1
            self.sum += int(v)


doc = {"count": ITEMS, "items": [item(i) for i in range(ITEMS)]}
text = json.dumps(doc, separators=(",", ":"))
parsed = json.loads(text)
walk = Walk()
walk.visit(parsed)
back = json.dumps(parsed, separators=(",", ":"))
print(len(text), len(back))
print(walk.objects, walk.arrays, walk.keys, walk.strings, walk.chars,
      walk.numbers, walk.sum)  # fmt: skip
