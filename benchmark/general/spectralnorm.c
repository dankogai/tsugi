// spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
// 1000, by ten steps of the power method, as in the Computer Language
// Benchmarks Game: float arithmetic in loops over arrays.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#define N 1000

// The element of the matrix at i, j.
static double a(long i, long j) {
  return 1.0 / ((i + j) * (i + j + 1) / 2 + i + 1);
}

// v = A u.
static void times(const double *u, double *v) {
  for (long i = 0; i < N; i++) {
    double sum = 0;
    for (long j = 0; j < N; j++) sum += a(i, j) * u[j];
    v[i] = sum;
  }
}

// v = A^T u.
static void timesTransposed(const double *u, double *v) {
  for (long i = 0; i < N; i++) {
    double sum = 0;
    for (long j = 0; j < N; j++) sum += a(j, i) * u[j];
    v[i] = sum;
  }
}

// v = A^T A u, through w.
static void timesBoth(const double *u, double *v, double *w) {
  times(u, w);
  timesTransposed(w, v);
}

int main(void) {
  double *u = malloc(N * sizeof *u), *v = malloc(N * sizeof *v);
  double *w = malloc(N * sizeof *w);
  for (long i = 0; i < N; i++) u[i] = 1;
  for (int k = 0; k < 10; k++) {
    timesBoth(u, v, w);
    timesBoth(v, u, w);
  }
  double vbv = 0, vv = 0;
  for (long i = 0; i < N; i++) {
    vbv += u[i] * v[i];
    vv += v[i] * v[i];
  }
  printf("%.9f\n", sqrt(vbv / vv));
  free(u), free(v), free(w);
  return 0;
}
