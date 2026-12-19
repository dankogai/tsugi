# fannkuch: every permutation of 1 to 10, in the order of the Computer
# Language Benchmarks Game's fannkuch-redux, each flipped, its first n
# reversed while its first is n, until it is 1: small arrays. The
# checksum, the flips of each added and taken away in turn, and the most
# flips of any.


def fannkuch(n):
    perm1 = list(range(n))
    count = [0] * n
    max_flips = 0
    checksum = 0
    sign = 1
    r = n
    while True:
        while r != 1:
            count[r - 1] = r
            r -= 1
        perm = perm1[:]
        flips = 0
        k = perm[0]
        while k != 0:
            perm[: k + 1] = perm[k::-1]
            flips += 1
            k = perm[0]
        max_flips = max(max_flips, flips)
        checksum += sign * flips
        sign = -sign
        # The next permutation.
        while True:
            if r == n:
                return checksum, max_flips
            perm1.insert(r, perm1.pop(0))
            count[r] -= 1
            if count[r] > 0:
                break
            r += 1


checksum, max_flips = fannkuch(10)
print(f"{checksum} {max_flips}")
