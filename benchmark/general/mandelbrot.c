// mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
// 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
// Computer Language Benchmarks Game: float arithmetic and branches. How
// many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
// eight points to a byte, the first the highest bit.
#include <stdint.h>
#include <stdio.h>

#define SIZE 1000

int main(void) {
  long inside = 0;
  uint32_t h = 0;
  for (int y = 0; y < SIZE; y++) {
    double ci = 2.0 * y / SIZE - 1.0;
    int bits = 0, n = 0;
    for (int x = 0; x < SIZE; x++) {
      double cr = 2.0 * x / SIZE - 1.5;
      double zr = 0, zi = 0, tr = 0, ti = 0;
      int k = 0;
      // Each product a statement of its own, so that clang does not fuse
      // a multiplication and an addition, and round once where the others
      // round twice.
      for (; k < 50 && tr + ti <= 4.0; k++) {
        double p = zr * zi;
        zi = p + p + ci;
        zr = tr - ti + cr;
        tr = zr * zr;
        ti = zi * zi;
      }
      bits = bits << 1 | (k == 50);
      inside += k == 50;
      if (++n == 8 || x == SIZE - 1) {
        h = h * 31 + (uint32_t)(bits << (8 - n));
        bits = 0, n = 0;
      }
    }
  }
  printf("%ld %u\n", inside, h);
  return 0;
}
