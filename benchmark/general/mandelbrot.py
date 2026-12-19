# mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
# 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
# Computer Language Benchmarks Game: float arithmetic and branches. How
# many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
# eight points to a byte, the first the highest bit.
SIZE = 1000
MASK = 0xFFFFFFFF

inside = 0
h = 0
for y in range(SIZE):
    ci = 2.0 * y / SIZE - 1.0
    bits = 0
    n = 0
    for x in range(SIZE):
        cr = 2.0 * x / SIZE - 1.5
        zr = zi = tr = ti = 0.0
        k = 0
        while k < 50 and tr + ti <= 4.0:
            p = zr * zi
            zi = p + p + ci
            zr = tr - ti + cr
            tr = zr * zr
            ti = zi * zi
            k += 1
        is_in = 1 if k == 50 else 0
        bits = bits << 1 | is_in
        inside += is_in
        n += 1
        if n == 8 or x == SIZE - 1:
            h = (h * 31 + (bits << (8 - n))) & MASK
            bits = 0
            n = 0
print(f"{inside} {h}")
