// sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
// array of flags: loops over memory. How many there are, and the greatest.
const N = 50000000;

const composite = new Uint8Array(N);
for (let i = 2; i * i < N; i++) {
  if (!composite[i]) {
    for (let j = i * i; j < N; j += i) composite[j] = 1;
  }
}
let count = 0;
let last = 0;
for (let k = 2; k < N; k++) {
  if (!composite[k]) {
    count++;
    last = k;
  }
}
console.log(`${count} ${last}`);
