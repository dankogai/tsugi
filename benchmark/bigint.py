# The work of bigint.tsugi with the int of Python: each function here does
# what the tsugi of the same name does, and gives the same number.
#
#   python bigint.py NAME N        says what `bigint.wasm NAME N` says
#   python bigint.py NAME N RUNS   does it RUNS times, and says after it the
#                                  least of the milliseconds they took

import sys
import time

# An int of more than 4300 digits is not turned to text or read otherwise.
sys.set_int_max_str_digits(0)

modulus = 1_000_000_007


def factorial(n):
    product = 1
    for i in range(2, n + 1):
        product *= i
    return product


def fibonacci(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


def made(bits, seed):
    x = seed
    while x.bit_length() < bits:
        x = x * x + seed
    return x >> (x.bit_length() - bits)


# base ** exponent modulo m, by squaring, as bigint.js does it: Python's own
# pow(base, exponent, m) takes several bits of the exponent at a time.
def powmod(base, exponent, m):
    out = 1 % m
    b = base % m
    e = exponent
    while e > 0:
        if e & 1:
            out = out * b % m
        e >>= 1
        if e > 0:
            b = b * b % m
    return out


def work(name, n):
    if name == "factorial":
        return factorial(n) % modulus
    if name == "fibonacci":
        return fibonacci(n) % modulus
    if name == "power":
        return 3**n % modulus
    if name == "multiply":
        a = made(n, 3)
        b = made(n, 7)
        total = 0
        for i in range(5_000_000 // n):
            total += (a + i) * b % modulus
        return total % modulus
    if name == "square":
        a = made(n, 3)
        total = 0
        for i in range(5_000_000 // n):
            x = a + i
            total += x * x % modulus
        return total % modulus
    if name == "divide":
        a = made(2 * n, 3)
        b = made(n, 7)
        total = 0
        for i in range(2_500_000 // n):
            total += (a + i) // b % modulus
        return total % modulus
    if name == "modpow":
        m = made(n, 3) | 1
        e = made(n, 5)
        total = 0
        for i in range(5):
            total += powmod(made(n - 1, 7) + i, e, m)
        return total % modulus
    if name == "text":
        a = made(n, 3)
        count = 0
        for i in range(5):
            count += len(str(a + i))
        return count
    if name == "parse":
        digits = str(made(n, 3))
        total = 0
        for i in range(5):
            total += int(digits) % modulus + i
        return total % modulus
    if name == "small":
        x = 1
        m = 2**127 - 1
        for i in range(n):
            x = (x * x + i) % m
        return x % modulus
    if name == "collatz":
        x = 2**n - 1
        steps = 0
        while x != 1:
            x = x >> 1 if x & 1 == 0 else 3 * x + 1
            steps += 1
        return steps
    return 0


if len(sys.argv) >= 3:
    name, n = sys.argv[1], int(sys.argv[2])
    if len(sys.argv) == 3:
        print(work(name, n))
    else:
        least = float("inf")
        for _ in range(int(sys.argv[3])):
            start = time.perf_counter()
            said = work(name, n)
            least = min(least, time.perf_counter() - start)
        print(said)
        print(least * 1000)
