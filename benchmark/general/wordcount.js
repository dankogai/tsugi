// word-count: a text of two million words, each of one to three syllables
// from a generator, split at its spaces and counted in a Map. Then the
// number of words, of different words, and the ten most frequent, the more
// frequent first and those as frequent in the order of their characters.
const WORDS = 2000000;

const syllables = [
  "ka", "ri", "to", "su", "me", "no", "ha", "yu",
  "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
];

let seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

// The text.
const made = [];
for (let i = 0; i < WORDS; i++) {
  const n = 1 + (next() >>> 16) % 3;
  let word = "";
  for (let k = 0; k < n; k++) word += syllables[next() >>> 28];
  made.push(word);
}
const text = made.join(" ");

// Its words, counted.
const words = text.split(" ");
const counts = new Map();
for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);

// The most frequent.
const entries = [...counts];
entries.sort((a, b) =>
  b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
);
console.log(`${words.length} ${counts.size}`);
for (const [w, n] of entries.slice(0, 10)) console.log(`${w} ${n}`);
