// json: a document of 100000 items made from a generator, written as JSON,
// read back by the standard library's JSON, walked all the way down, and
// written again. Then the lengths of the two texts, and what the walk
// counted: objects, arrays, keys, strings and their characters, numbers
// and their sum.
const ITEMS = 100000;

const syllables = [
  "ka", "ri", "to", "su", "me", "no", "ha", "yu",
  "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
];

let seed = 42;

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

function item(i) {
  const a = next();
  const name = syllables[a >>> 28] + syllables[(a >>> 24) & 15] +
    syllables[(a >>> 20) & 15];
  const b = next();
  const tags = [];
  for (let k = 0; k < b >>> 30; k++) {
    tags.push(syllables[(b >>> (16 + 4 * k)) & 15]);
  }
  const score = next() >>> 22;
  const d = next();
  const pos = { x: d >>> 22, y: (d >>> 12) & 1023 };
  return { id: i, name, tags, score, pos };
}

const walk = {
  objects: 0,
  arrays: 0,
  keys: 0,
  strings: 0,
  chars: 0,
  numbers: 0,
  sum: 0,
};

function visit(v) {
  if (Array.isArray(v)) {
    walk.arrays++;
    for (const x of v) visit(x);
  } else if (typeof v === "object" && v !== null) {
    walk.objects++;
    for (const k in v) {
      walk.keys++;
      visit(v[k]);
    }
  } else if (typeof v === "string") {
    walk.strings++;
    walk.chars += v.length;
  } else if (typeof v === "number") {
    walk.numbers++;
    walk.sum += Math.trunc(v);
  }
}

const items = [];
for (let i = 0; i < ITEMS; i++) items.push(item(i));
const doc = { count: ITEMS, items };
const text = JSON.stringify(doc);
const parsed = JSON.parse(text);
visit(parsed);
const back = JSON.stringify(parsed);
console.log(`${text.length} ${back.length}`);
console.log(
  [
    walk.objects,
    walk.arrays,
    walk.keys,
    walk.strings,
    walk.chars,
    walk.numbers,
    walk.sum,
  ].join(" "),
);
