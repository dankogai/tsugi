// stringbuild: 10^6 numbers from a linear congruential generator, each
// written in decimal and a comma after it, put one after another into
// one string: numbers as text and a string that grows. Its length and
// its last 32 bytes.
const N = 1000000;

let seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

let s = "";
for (let i = 0; i < N; i++) s += `${next()},`;
console.log(`${s.length} ${s.slice(-32)}`);
