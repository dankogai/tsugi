// stringbuild: 10^6 numbers from a linear congruential generator, each
// written in decimal and a comma after it, put one after another into
// one string: numbers as text and a string that grows. Its length and
// its last 32 bytes.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define N 1000000

static uint32_t seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
static uint32_t next(void) { return seed = seed * 1664525u + 1013904223u; }

int main(void) {
  size_t size = 16, length = 0;
  char *s = malloc(size);
  for (int i = 0; i < N; i++) {
    char part[16];
    int n = snprintf(part, sizeof part, "%u,", next());
    if (length + n > size) s = realloc(s, size *= 2);
    memcpy(s + length, part, n);
    length += n;
  }
  printf("%zu %.32s\n", length, s + length - 32);
  free(s);
  return 0;
}
