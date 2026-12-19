# sort: a million numbers of 32 bits from a linear congruential generator,
# sorted by the standard library's sort; then the least, the middle and the
# greatest of them, and a checksum of them all in order.
N = 1000000
MASK = 0xFFFFFFFF

seed = 42


def next_number():
    """The next number of the generator: x * 1664525 + 1013904223, mod 2^32."""
    global seed
    seed = (seed * 1664525 + 1013904223) & MASK
    return seed


xs = [next_number() for _ in range(N)]
xs.sort()
total = 0
for x in xs:
    total = (total * 31 + x) & MASK
print(f"{xs[0]} {xs[N // 2]} {xs[N - 1]} {total}")
