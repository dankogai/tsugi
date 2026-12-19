# stringbuild: 10^6 numbers from a linear congruential generator, each
# written in decimal and a comma after it, put one after another into
# one string: numbers as text and a string that grows. Its length and
# its last 32 bytes. Python's way is to join the parts once.
N = 1000000
MASK = 0xFFFFFFFF

seed = 42


def next_number():
    """The next number of the generator: x * 1664525 + 1013904223, mod 2^32."""
    global seed
    seed = (seed * 1664525 + 1013904223) & MASK
    return seed


s = "".join(f"{next_number()}," for _ in range(N))
print(f"{len(s)} {s[-32:]}")
