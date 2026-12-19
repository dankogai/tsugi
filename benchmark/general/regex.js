// regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
// JavaScript's RegExp: how many matches three patterns have, and the text
// with each `(su|me)(no|ha)` written as its second group, a `-` and its
// first: its length and first 40 bytes.
const WORDS = 200000;

const SYLLABLES = [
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
  for (let k = 0; k < n; k++) word += SYLLABLES[next() >>> 28];
  made.push(word);
}
const text = made.join(" ");

console.log(text.match(/ka(ri|to)+su/g).length);
console.log(text.match(/[mn][eo] [mn][eo]/g).length);
console.log(text.match(/(ze|po)[a-z]*la/g).length);
const swapped = text.replace(/(su|me)(no|ha)/g, "$2-$1");
console.log(`${swapped.length} ${swapped.slice(0, 40)}`);
