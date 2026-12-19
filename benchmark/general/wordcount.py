# word-count: a text of two million words, each of one to three syllables
# from a generator, split at its spaces and counted in a dict. Then the
# number of words, of different words, and the ten most frequent, the more
# frequent first and those as frequent in the order of their characters.
WORDS = 2000000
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


# The text.
made = []
for _ in range(WORDS):
    n = 1 + (next_number() >> 16) % 3
    made.append("".join(SYLLABLES[next_number() >> 28] for _ in range(n)))
text = " ".join(made)

# Its words, counted.
words = text.split(" ")
counts = {}
for w in words:
    counts[w] = counts.get(w, 0) + 1

# The most frequent.
entries = sorted(counts.items(), key=lambda e: (-e[1], e[0]))
print(f"{len(words)} {len(counts)}")
for w, n in entries[:10]:
    print(f"{w} {n}")
