// sort: a million numbers of 32 bits from a linear congruential generator,
// sorted by the standard library's sort; then the least, the middle and the
// greatest of them, and a checksum of them all in order.
const N = 1000000;

let seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

const xs = [];
for (let i = 0; i < N; i++) xs.push(next());
xs.sort((a, b) => a - b);
let sum = 0;
for (const x of xs) sum = (Math.imul(sum, 31) + x) >>> 0;
console.log(`${xs[0]} ${xs[N >> 1]} ${xs[N - 1]} ${sum}`);
