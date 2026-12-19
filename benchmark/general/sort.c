// sort: a million numbers of 32 bits from a linear congruential generator,
// sorted by the standard library's sort, qsort; then the least, the middle
// and the greatest of them, and a checksum of them all in order.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#define N 1000000

static uint32_t seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
static uint32_t next(void) { return seed = seed * 1664525u + 1013904223u; }

static int compare(const void *a, const void *b) {
  uint32_t x = *(const uint32_t *)a, y = *(const uint32_t *)b;
  return (x > y) - (x < y);
}

int main(void) {
  uint32_t *xs = malloc(N * sizeof *xs);
  for (int i = 0; i < N; i++) xs[i] = next();
  qsort(xs, N, sizeof *xs, compare);
  uint32_t sum = 0;
  for (int i = 0; i < N; i++) sum = sum * 31 + xs[i];
  printf("%u %u %u %u\n", xs[0], xs[N / 2], xs[N - 1], sum);
  free(xs);
  return 0;
}
