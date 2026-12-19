// spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
// 1000, by ten steps of the power method, as in the Computer Language
// Benchmarks Game: float arithmetic in loops over arrays.
const N = 1000;

// The element of the matrix at i, j.
const a = (i, j) => 1 / (((i + j) * (i + j + 1)) / 2 + i + 1);

// A u.
function times(u) {
  return Array.from({ length: N }, (_, i) => {
    let sum = 0;
    for (let j = 0; j < N; j++) sum += a(i, j) * u[j];
    return sum;
  });
}

// A^T u.
function timesTransposed(u) {
  return Array.from({ length: N }, (_, i) => {
    let sum = 0;
    for (let j = 0; j < N; j++) sum += a(j, i) * u[j];
    return sum;
  });
}

// A^T A u.
const timesBoth = (u) => timesTransposed(times(u));

let u = new Array(N).fill(1);
let v = u;
for (let k = 0; k < 10; k++) {
  v = timesBoth(u);
  u = timesBoth(v);
}
let vbv = 0;
let vv = 0;
for (let i = 0; i < N; i++) {
  vbv += u[i] * v[i];
  vv += v[i] * v[i];
}
console.log(Math.sqrt(vbv / vv).toFixed(9));
