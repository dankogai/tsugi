// fannkuch: every permutation of 1 to 10, in the order of the Computer
// Language Benchmarks Game's fannkuch-redux, each flipped, its first n
// reversed while its first is n, until it is 1: small arrays. The
// checksum, the flips of each added and taken away in turn, and the most
// flips of any.
#include <stdio.h>

#define N 10

int main(void) {
  int perm[N], perm1[N], count[N];
  int maxFlips = 0, checksum = 0, sign = 1;
  for (int i = 0; i < N; i++) perm1[i] = i;
  int r = N;
  for (;;) {
    for (; r != 1; r--) count[r - 1] = r;
    for (int i = 0; i < N; i++) perm[i] = perm1[i];
    int flips = 0;
    for (int k = perm[0]; k != 0; k = perm[0]) {
      for (int i = 0, j = k; i < j; i++, j--) {
        int t = perm[i];
        perm[i] = perm[j];
        perm[j] = t;
      }
      flips++;
    }
    if (flips > maxFlips) maxFlips = flips;
    checksum += sign * flips;
    sign = -sign;
    // The next permutation.
    for (;;) {
      if (r == N) {
        printf("%d %d\n", checksum, maxFlips);
        return 0;
      }
      int first = perm1[0];
      for (int i = 0; i < r; i++) perm1[i] = perm1[i + 1];
      perm1[r] = first;
      if (--count[r] > 0) break;
      r++;
    }
  }
}
