// sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
// array of flags: loops over memory. How many there are, and the greatest.
#include <stdio.h>
#include <stdlib.h>

#define N 50000000

int main(void) {
  char *composite = calloc(N, 1);
  for (long i = 2; i * i < N; i++)
    if (!composite[i])
      for (long j = i * i; j < N; j += i) composite[j] = 1;
  long count = 0, last = 0;
  for (long i = 2; i < N; i++)
    if (!composite[i]) count++, last = i;
  printf("%ld %ld\n", count, last);
  free(composite);
  return 0;
}
