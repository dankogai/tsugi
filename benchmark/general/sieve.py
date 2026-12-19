# sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
# array of flags: loops over memory. How many there are, and the greatest.
N = 50000000

composite = bytearray(N)
composite[0] = composite[1] = 1
i = 2
while i * i < N:
    if not composite[i]:
        composite[i * i :: i] = b"\x01" * len(range(i * i, N, i))
    i += 1
print(f"{composite.count(0)} {composite.rindex(0)}")
