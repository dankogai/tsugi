# spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
# 1000, by ten steps of the power method, as in the Computer Language
# Benchmarks Game: float arithmetic in loops over arrays.
from math import sqrt

N = 1000


def a(i, j):
    """The element of the matrix at i, j."""
    return 1.0 / ((i + j) * (i + j + 1) // 2 + i + 1)


def times(u):
    """A u."""
    return [sum(a(i, j) * u[j] for j in range(N)) for i in range(N)]


def times_transposed(u):
    """A^T u."""
    return [sum(a(j, i) * u[j] for j in range(N)) for i in range(N)]


def times_both(u):
    """A^T A u."""
    return times_transposed(times(u))


u = [1.0] * N
v = u
for _ in range(10):
    v = times_both(u)
    u = times_both(v)
vbv = sum(x * y for x, y in zip(u, v))
vv = sum(y * y for y in v)
print(f"{sqrt(vbv / vv):.9f}")
