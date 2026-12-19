# regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
# Python's re: how many matches three patterns have, and the text with
# each `(su|me)(no|ha)` written as its second group, a `-` and its first:
# its length and first 40 bytes.
import re

WORDS = 200000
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

print(len(re.findall(r"ka(?:ri|to)+su", text)))
print(len(re.findall(r"[mn][eo] [mn][eo]", text)))
print(len(re.findall(r"(?:ze|po)[a-z]*la", text)))
swapped = re.sub(r"(su|me)(no|ha)", r"\2-\1", text)
print(f"{len(swapped)} {swapped[:40]}")
