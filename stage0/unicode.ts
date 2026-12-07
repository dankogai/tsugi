// Makes the tables of Unicode data in core.tsugi, and the names of
// properties in regexp.ts, from the files of the Unicode Character
// Database in the directory given:
//
//   deno task unicode path/to/ucd
//
// It reads UnicodeData.txt, CaseFolding.txt, SpecialCasing.txt, Scripts.txt,
// ScriptExtensions.txt, PropList.txt, DerivedCoreProperties.txt,
// DerivedNormalizationProps.txt, CompositionExclusions.txt, emoji-data.txt,
// PropertyValueAliases.txt, and for the properties with values
// DerivedBidiClass.txt, Blocks.txt, DerivedAge.txt, EastAsianWidth.txt,
// LineBreak.txt, GraphemeBreakProperty.txt, WordBreakProperty.txt,
// SentenceBreakProperty.txt, VerticalOrientation.txt,
// IndicSyllabicCategory.txt, IndicPositionalCategory.txt,
// HangulSyllableType.txt, BidiBrackets.txt, and DerivedCombiningClass.txt,
// DerivedDecompositionType.txt, DerivedJoiningType.txt,
// DerivedJoiningGroup.txt, DerivedNumericType.txt and
// DerivedNumericValues.txt of `extracted/`, all in the one directory.

const dir = Deno.args[0];
if (!dir) {
  console.error("usage: deno task unicode path/to/ucd");
  Deno.exit(2);
}
const here = new URL(".", import.meta.url).pathname;

const read = (name: string) => Deno.readTextFileSync(`${dir}/${name}`);

// The lines of a file of the UCD that are not comments, split at `;` and
// trimmed.
function rows(name: string): string[][] {
  const out: string[][] = [];
  for (const line of read(name).split("\n")) {
    const text = line.replace(/#.*/, "").trim();
    if (text) out.push(text.split(";").map((f) => f.trim()));
  }
  return out;
}

function range(field: string): [number, number] {
  const [a, b] = field.split("..");
  return [parseInt(a, 16), parseInt(b ?? a, 16)];
}

const version = read("UnicodeData.txt") && (() => {
  const m = read("PropList.txt").match(/PropList-(\d+\.\d+)\.\d+\.txt/);
  return m ? m[1] : "?";
})();

// ---- Numbers as text ----
//
// A number is written in base 32, the last digit one of `0`-`9` and
// `a`-`v`, the digits before it one of `A`-`Z` and `(`-`-`.
const LAST = "0123456789abcdefghijklmnopqrstuv";
const MORE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ()*+,-";

function number(n: number): string {
  if (n < 0) throw new Error(`negative ${n}`);
  let s = LAST[n % 32];
  n = Math.floor(n / 32);
  while (n > 0) {
    s = MORE[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return s;
}

const numbers = (ns: number[]) => ns.map(number).join("");

// Runs of code points: first, last, value.
type Run = [number, number, number];

// `values`, a value for each code point or undefined, as runs.
function runsOf(values: Map<number, number>): Run[] {
  const cps = [...values.keys()].sort((a, b) => a - b);
  const out: Run[] = [];
  for (const cp of cps) {
    const v = values.get(cp)!;
    const last = out[out.length - 1];
    if (last && last[1] == cp - 1 && last[2] == v) last[1] = cp;
    else out.push([cp, cp, v]);
  }
  return out;
}

// Runs as numbers: how far each begins after the one before ends, how
// many more code points it has, and its value if `valued`.
function encodeRuns(runs: Run[], valued: boolean): number[] {
  const out: number[] = [];
  let next = 0;
  for (const [a, b, v] of runs) {
    out.push(a - next, b - a);
    if (valued) out.push(v);
    next = b + 1;
  }
  return out;
}

// A function of core.tsugi giving `text`, its lines at most 78 wide. It is
// a function, not a value, so that a program that never asks for it does
// not carry it.
function literal(name: string, text: string): string {
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += 77) lines.push(text.slice(i, i + 77));
  if (lines.length == 0) lines.push("");
  return `let ${name}():Bytes {\n  '''\\\n` + lines.join("\\\n") +
    "'''\n}";
}

// ---- Grapheme clusters ----

const gcb = new Map<number, string>();
for (const [r, v] of rows("GraphemeBreakProperty.txt")) {
  const [a, b] = range(r);
  for (let c = a; c <= b; c++) gcb.set(c, v);
}
const pictographic = new Set<number>();
for (const [r, v] of rows("emoji-data.txt")) {
  if (v != "Extended_Pictographic") continue;
  const [a, b] = range(r);
  for (let c = a; c <= b; c++) pictographic.add(c);
}
const incb = new Map<number, string>();
for (const f of rows("DerivedCoreProperties.txt")) {
  if (f[1] != "InCB") continue;
  const [a, b] = range(f[0]);
  for (let c = a; c <= b; c++) incb.set(c, f[2]);
}

// The classes as core.tsugi numbers them.
const CLASS: Record<string, number> = {
  CR: 1,
  LF: 2,
  Control: 3,
  ZWJ: 7,
  Regional_Indicator: 8,
  Prepend: 9,
  SpacingMark: 10,
  L: 11,
  V: 13,
  T: 14,
};
const graphemes = new Map<number, number>();
for (let c = 0; c <= 0x10ffff; c++) {
  const g = gcb.get(c);
  const i = incb.get(c);
  let k = 0;
  if (g == "LV" || g == "LVT") continue;
  if (g == "Extend") {
    k = i == "Linker" ? 5 : i == "Extend" ? 4 : 6;
  } else if (g) {
    k = CLASS[g];
    if (!k) throw new Error(`class ${g}`);
    if (i && !(g == "ZWJ" && i == "Extend")) {
      throw new Error(`InCB ${i} of ${g} ${c.toString(16)}`);
    }
  } else if (pictographic.has(c)) {
    k = 16;
    if (i) throw new Error(`InCB of a pictograph ${c.toString(16)}`);
  } else if (i == "Consonant") {
    k = 17;
  } else if (i == "Linker") {
    k = 20;
  } else if (i) {
    throw new Error(`InCB ${i} alone at ${c.toString(16)}`);
  }
  if (k) graphemes.set(c, k);
}

// The grapheme table keeps its own form: base 36, `-` before how many more,
// and a capital letter for the class.
function graphemeText(): string {
  let s = "";
  let next = 0;
  for (const [a, b, v] of runsOf(graphemes)) {
    s += (a - next).toString(36);
    if (b > a) s += "-" + (b - a).toString(36);
    s += String.fromCharCode(64 + v);
    next = b + 1;
  }
  return s;
}

// ---- General categories ----

const categories = [
  "Cc",
  "Cf",
  "Co",
  "Cs",
  "Ll",
  "Lm",
  "Lo",
  "Lt",
  "Lu",
  "Mc",
  "Me",
  "Mn",
  "Nd",
  "Nl",
  "No",
  "Pc",
  "Pd",
  "Pe",
  "Pf",
  "Pi",
  "Po",
  "Ps",
  "Sc",
  "Sk",
  "Sm",
  "So",
  "Zl",
  "Zp",
  "Zs",
];
const category = new Map<number, number>();
{
  let first = -1;
  for (const f of rows("UnicodeData.txt")) {
    const cp = parseInt(f[0], 16);
    const k = categories.indexOf(f[2]);
    if (k < 0) throw new Error(`category ${f[2]}`);
    if (f[1].endsWith(", First>")) {
      first = cp;
      continue;
    }
    const from = f[1].endsWith(", Last>") ? first : cp;
    for (let c = from; c <= cp; c++) category.set(c, k);
  }
}

// ---- Scripts ----

const aliases = rows("PropertyValueAliases.txt");
const scriptNames = aliases.filter((f) => f[0] == "sc").map((f) => f.slice(1));
const scriptIndex = new Map<string, number>();
scriptNames.forEach((names, k) => {
  for (const n of names) scriptIndex.set(n, k);
});
const script = new Map<number, number>();
for (const [r, v] of rows("Scripts.txt")) {
  const [a, b] = range(r);
  const k = scriptIndex.get(v);
  if (k === undefined) throw new Error(`script ${v}`);
  for (let c = a; c <= b; c++) script.set(c, k);
}
// Script_Extensions, where it is not just the script: a set of scripts for
// each run, numbered by `extSets`.
const extSets: number[][] = [];
const extSetIndex = new Map<string, number>();
const extension = new Map<number, number>();
for (const [r, v] of rows("ScriptExtensions.txt")) {
  const [a, b] = range(r);
  const set = v.split(/\s+/).map((n) => {
    const k = scriptIndex.get(n);
    if (k === undefined) throw new Error(`script ${n}`);
    return k;
  }).sort((x, y) => x - y);
  const key = set.join(",");
  if (!extSetIndex.has(key)) {
    extSetIndex.set(key, extSets.length);
    extSets.push(set);
  }
  for (let c = a; c <= b; c++) extension.set(c, extSetIndex.get(key)!);
}

// ---- Binary properties ----

// Each binary property in PropertyValueAliases, with its short name.
const binaryNames: string[][] = [];
{
  const text = read("PropertyValueAliases.txt").split("\n");
  for (let i = 0; i < text.length; i++) {
    const m = text[i].match(/^# (\w+) \((\w+)\)$/);
    if (m && /^\w+\s*; N\s*; No/.test(text[i + 2] ?? "")) {
      binaryNames.push(m[2] == m[1] ? [m[1]] : [m[2], m[1]]);
    }
  }
}
const binary = new Map<string, Set<number>>();
for (
  const file of [
    "PropList.txt",
    "DerivedCoreProperties.txt",
    "DerivedNormalizationProps.txt",
    "emoji-data.txt",
  ]
) {
  for (const f of rows(file)) {
    if (f.length != 2) continue;
    const [a, b] = range(f[0]);
    if (!binary.has(f[1])) binary.set(f[1], new Set());
    const s = binary.get(f[1])!;
    for (let c = a; c <= b; c++) s.add(c);
  }
}
{
  const s = new Set<number>();
  let first = -1;
  for (const f of rows("UnicodeData.txt")) {
    const cp = parseInt(f[0], 16);
    if (f[1].endsWith(", First>")) {
      first = cp;
      continue;
    }
    const from = f[1].endsWith(", Last>") ? first : cp;
    if (f[9] == "Y") { for (let c = from; c <= cp; c++) s.add(c); }
  }
  binary.set("Bidi_Mirrored", s);
}
{
  const s = new Set<number>();
  for (const f of rows("CompositionExclusions.txt")) {
    const [a, b] = range(f[0]);
    for (let c = a; c <= b; c++) s.add(c);
  }
  binary.set("Composition_Exclusion", s);
}
// Those with data, but not those that only make others.
const properties = binaryNames.filter((names) => {
  const long = names[names.length - 1];
  return binary.has(long) && !long.startsWith("Other_");
});

function propertyText(): string {
  const out: number[] = [];
  for (const names of properties) {
    const set = binary.get(names[names.length - 1])!;
    const values = new Map<number, number>();
    for (const c of set) values.set(c, 0);
    const runs = runsOf(values);
    out.push(runs.length, ...encodeRuns(runs, false));
  }
  return numbers(out);
}

// ---- Properties with values ----
//
// Each is read from a file, in which a code point that is not listed
// takes the value of the `@missing` lines that cover it, or `fallback`.
// The value for every code point, the default, is left out of the table.
// In a file of several properties, `key` is the one's name, before its
// value; in one of more fields, `field` is that of the value.

type Valued = {
  short: string;
  file: string;
  key?: string;
  field?: number;
  fallback?: string;
};
const VALUED: Valued[] = [
  { short: "bc", file: "DerivedBidiClass.txt" },
  { short: "blk", file: "Blocks.txt" },
  { short: "age", file: "DerivedAge.txt" },
  { short: "ea", file: "EastAsianWidth.txt" },
  { short: "lb", file: "LineBreak.txt" },
  { short: "GCB", file: "GraphemeBreakProperty.txt" },
  { short: "WB", file: "WordBreakProperty.txt" },
  { short: "SB", file: "SentenceBreakProperty.txt" },
  { short: "vo", file: "VerticalOrientation.txt" },
  { short: "InSC", file: "IndicSyllabicCategory.txt" },
  { short: "InPC", file: "IndicPositionalCategory.txt" },
  { short: "hst", file: "HangulSyllableType.txt" },
  { short: "ccc", file: "DerivedCombiningClass.txt" },
  { short: "dt", file: "DerivedDecompositionType.txt" },
  { short: "nt", file: "DerivedNumericType.txt" },
  { short: "nv", file: "DerivedNumericValues.txt", field: 3, fallback: "NaN" },
  { short: "jt", file: "DerivedJoiningType.txt" },
  { short: "jg", file: "DerivedJoiningGroup.txt" },
  { short: "bpt", file: "BidiBrackets.txt", field: 2, fallback: "n" },
  { short: "InCB", file: "DerivedCoreProperties.txt", key: "InCB" },
  { short: "NFD_QC", file: "DerivedNormalizationProps.txt", key: "NFD_QC" },
  { short: "NFC_QC", file: "DerivedNormalizationProps.txt", key: "NFC_QC" },
  { short: "NFKD_QC", file: "DerivedNormalizationProps.txt", key: "NFKD_QC" },
  { short: "NFKC_QC", file: "DerivedNormalizationProps.txt", key: "NFKC_QC" },
];
const looseName = (n: string) => n.toLowerCase().replace(/[\s_-]/g, "");
// The long name of each property, from the headings of
// PropertyValueAliases.txt.
const propertyLong = new Map<string, string>();
for (const line of read("PropertyValueAliases.txt").split("\n")) {
  const m = line.match(/^# (\w+) \((\w+)\)$/);
  if (m) propertyLong.set(m[2], m[1]);
}
// The value of a number of Numeric_Value, `a` or `a/b`, as a number.
const ratio = (v: string) => {
  const [a, b] = v.split("/");
  return Number(a) / Number(b ?? "1");
};

// For each: its names, the names of its values, the default and the runs.
// The values of Numeric_Value are those of its file, from the least, after
// NaN.
const valued = VALUED.map(({ short, file, key, field, fallback: missing }) => {
  const long = propertyLong.get(short);
  if (!long) throw new Error(`property ${short}`);
  const values = short != "nv"
    ? aliases.filter((f) => f[0] == short).map((f) => f.slice(1))
    : [
      ["NaN"],
      ...[...new Set(rows(file).map((f) => f[field!]))].sort((a, b) =>
        ratio(a) - ratio(b)
      ).map((v) => [v]),
    ];
  const index = new Map<string, number>();
  values.forEach((ns, k) => {
    for (const n of ns) index.set(short == "nv" ? n : looseName(n), k);
  });
  const valueOf = (n: string) => {
    const k = index.get(short == "nv" ? n : looseName(n));
    if (k === undefined) throw new Error(`${short} ${n}`);
    return k;
  };
  const text = read(file);
  let fallback = missing === undefined ? -1 : valueOf(missing);
  const map = new Map<number, number>();
  for (const m of text.matchAll(/^# @missing: (\S+); (.+)$/gm)) {
    const [a, b] = range(m[1]);
    let v = m[2].trim();
    if (key !== undefined) {
      const parts = v.split(";").map((x) => x.trim());
      if (parts[0] != key) continue;
      v = parts[1];
    }
    const k = valueOf(v);
    if (a == 0 && b == 0x10ffff) {
      fallback = k;
      continue;
    }
    for (let c = a; c <= b; c++) map.set(c, k);
  }
  if (fallback < 0) throw new Error(`no default for ${short}`);
  for (const f of rows(file)) {
    if (key !== undefined && (f.length != 3 || f[1] != key)) continue;
    const v = f[key !== undefined ? 2 : field ?? 1];
    const [a, b] = range(f[0]);
    const k = valueOf(v);
    for (let c = a; c <= b; c++) {
      if (k == fallback) map.delete(c);
      else map.set(c, k);
    }
  }
  return {
    names: short == long ? [short] : [short, long],
    values,
    fallback,
    runs: runsOf(map),
  };
});

// The names of each property and of its values, `;` between properties.
// A name the same as one before it is left out.
const valuedNames = () =>
  valued.map((p) =>
    [p.names.join("="), names(p.values.map((ns) => [...new Set(ns)]))].join(
      " ",
    )
  ).join(";");

function valuedText(): string {
  const out: number[] = [];
  for (const p of valued) {
    out.push(p.fallback, p.runs.length, ...encodeRuns(p.runs, true));
  }
  return numbers(out);
}

// ---- Case folding ----
//
// The simple folding, C and S, as runs: where a run begins after the
// last, how many more, how far apart its code points are (1 or 2), and
// the folding of each as the difference, made positive: twice it, or
// twice its size and one if it is negative.
const simple: [number, number][] = [];
const full: [number, number[]][] = [];
for (const [c, status, to] of rows("CaseFolding.txt")) {
  const cp = parseInt(c, 16);
  const cps = to.split(/\s+/).map((x) => parseInt(x, 16));
  if (status == "C" || status == "S") simple.push([cp, cps[0]]);
  if (status == "F") full.push([cp, cps]);
}
simple.sort((a, b) => a[0] - b[0]);

function foldText(): string {
  return mappingText(simple);
}

// A mapping of one code point to one, sorted, as `foldText` writes it.
function mappingText(simple: [number, number][]): string {
  const out: number[] = [];
  let next = 0;
  let i = 0;
  while (i < simple.length) {
    const [a, f] = simple[i];
    const by = f - a;
    let step = 0;
    let n = 1;
    if (i + 1 < simple.length) {
      const [b, g] = simple[i + 1];
      if ((b - a == 1 || b - a == 2) && g - b == by) {
        step = b - a;
        while (
          i + n < simple.length && simple[i + n][0] == a + n * step &&
          simple[i + n][1] - simple[i + n][0] == by
        ) n++;
      }
    }
    out.push(a - next, n - 1, step, by < 0 ? -by * 2 + 1 : by * 2);
    next = a + (n - 1) * step + 1;
    i += n;
  }
  return numbers(out);
}

function fullText(): string {
  const out: number[] = [];
  let next = 0;
  for (const [cp, cps] of full) {
    out.push(cp - next, cps.length, ...cps);
    next = cp + 1;
  }
  return numbers(out);
}

// ---- Case, normalization and the names of code points ----
//
// What `extend U32` and String's `normalize`, `upper` and `lower` read:
// the simple case mappings of UnicodeData.txt, the canonical combining
// classes, the decompositions, and the names.
const upperPairs: [number, number][] = [];
const lowerPairs: [number, number][] = [];
// The simple title case mapping where it is not the upper case, which it
// is wherever UnicodeData.txt leaves it out.
const titlePairs: [number, number][] = [];
const combining = new Map<number, number>();
// Each decomposition: the code point, its kind, 0 canonical, 1 canonical
// and composed again by NFC, 2 compatibility, and what it is made of.
const decompositions: [number, number, number[]][] = [];
// The names given one by one, and the ranges named by a rule: a prefix and
// the code point in hexadecimal.
const explicitNames: [number, string][] = [];
const ruled = new Map<number, number>();
const prefixes: string[] = [];
{
  const excluded = binary.get("Full_Composition_Exclusion")!;
  const prefixOf = (p: string) => {
    if (!prefixes.includes(p)) prefixes.push(p);
    return prefixes.indexOf(p);
  };
  let first = -1;
  for (const f of rows("UnicodeData.txt")) {
    const cp = parseInt(f[0], 16);
    if (f[1].endsWith(", First>")) {
      first = cp;
      continue;
    }
    if (f[1].endsWith(", Last>")) {
      const label = f[1].slice(1, -", Last>".length)
        .replace(/ (Extension \w+|Supplement)$/, "").toUpperCase()
        .replace(/^CJK IDEOGRAPH$/, "CJK UNIFIED IDEOGRAPH");
      if (/IDEOGRAPH|CHARACTER/.test(label)) {
        const k = prefixOf(label + "-");
        for (let c = first; c <= cp; c++) ruled.set(c, k);
      }
      continue;
    }
    if (f[12]) upperPairs.push([cp, parseInt(f[12], 16)]);
    if (f[13]) lowerPairs.push([cp, parseInt(f[13], 16)]);
    const upper = f[12] ? parseInt(f[12], 16) : cp;
    if (f[14] && parseInt(f[14], 16) != upper) {
      titlePairs.push([cp, parseInt(f[14], 16)]);
    }
    if (f[3] != "0") combining.set(cp, Number(f[3]));
    if (f[5]) {
      const compat = f[5].startsWith("<");
      const cps = f[5].replace(/<[^>]*> */, "").split(/\s+/).map((x) =>
        parseInt(x, 16)
      );
      const kind = compat ? 2 : cps.length == 2 && !excluded.has(cp) ? 1 : 0;
      decompositions.push([cp, kind, cps]);
    }
    const hex = cp.toString(16).toUpperCase().padStart(4, "0");
    if (f[1].endsWith("-" + hex)) {
      ruled.set(cp, prefixOf(f[1].slice(0, -hex.length)));
    } else if (!f[1].startsWith("<")) explicitNames.push([cp, f[1]]);
  }
}

function decompositionText(): string {
  const out: number[] = [];
  let next = 0;
  for (const [cp, kind, cps] of decompositions) {
    out.push(cp - next, cps.length * 4 + kind, ...cps);
    next = cp + 1;
  }
  return numbers(out);
}

// The words of the names, the most used first, and the names: each the
// code point after the last, how many of the last one's first words it
// begins with, how many more words it has, and those by their numbers.
const nameWords: string[] = [];
function nameText(): string {
  const uses = new Map<string, number>();
  let last: string[] = [];
  const entries: [number, number, string[]][] = [];
  for (const [cp, name] of explicitNames) {
    const words = name.split(" ");
    let same = 0;
    while (
      same < words.length && same < last.length && words[same] == last[same]
    ) same++;
    entries.push([cp, same, words.slice(same)]);
    for (const w of words.slice(same)) uses.set(w, (uses.get(w) ?? 0) + 1);
    last = words;
  }
  nameWords.push(
    ...[...uses.keys()].sort((a, b) =>
      uses.get(b)! - uses.get(a)! || (a < b ? -1 : 1)
    ),
  );
  const index = new Map(nameWords.map((w, k) => [w, k]));
  const out: number[] = [];
  let next = 0;
  for (const [cp, same, words] of entries) {
    out.push(cp - next, same, words.length, ...words.map((w) => index.get(w)!));
    next = cp + 1;
  }
  return numbers(out);
}
const nameTable = nameText();

// The full case mappings of SpecialCasing.txt, which may map one code point
// to more or to none, and may hold only where a condition does: each the
// code point, after the one before, which may be the same; the number of
// its condition in `conditions`, after 1, or 0 for none; and its lower,
// its title and its upper case, each how many code points and those.
// Those of one code point stay in the order of the file.
const conditions: string[] = [];
function specialText(): string {
  const entries: [number, number, number[], number[], number[]][] = [];
  for (const f of rows("SpecialCasing.txt")) {
    const cps = (t: string) =>
      t ? t.split(/\s+/).map((x) => parseInt(x, 16)) : [];
    let k = 0;
    if (f[4]) {
      if (!conditions.includes(f[4])) conditions.push(f[4]);
      k = conditions.indexOf(f[4]) + 1;
    }
    entries.push([parseInt(f[0], 16), k, cps(f[1]), cps(f[2]), cps(f[3])]);
  }
  entries.sort((a, b) => a[0] - b[0]);
  const out: number[] = [];
  let last = 0;
  for (const [cp, k, lower, title, upper] of entries) {
    out.push(cp - last, k);
    for (const cps of [lower, title, upper]) out.push(cps.length, ...cps);
    last = cp;
  }
  return numbers(out);
}
const specialTable = specialText();

// ---- Names ----

// The names of values, each `=` between its names, and ` ` between values.
const categoryNames = aliases.filter((f) => f[0] == "gc").map((f) =>
  f.slice(1)
);
// The 29 categories come first, in the order of the table; the groups of
// them after.
categoryNames.sort((a, b) => {
  const x = categories.indexOf(a[0]);
  const y = categories.indexOf(b[0]);
  return (x < 0 ? 99 : x) - (y < 0 ? 99 : y);
});
const names = (list: string[][]) => list.map((n) => n.join("=")).join(" ");

// ---- Writing ----

const tables = [
  `// Made by \`deno task unicode\` from the Unicode Character Database,`,
  `// version ${version}. The tables are numbers in base 32, as \`rxNumbers\``,
  `// reads them.`,
  ``,
  `// The general categories, two letters each, in the order the table`,
  `// numbers them, and the groups of them; then the scripts, and the binary`,
  `// properties, in the order of their tables; and the properties with`,
  `// values, \`;\` apart, each its names and then those of its values.`,
  literal("rxCategoryNames", names(categoryNames)),
  literal("rxScriptNames", names(scriptNames)),
  literal("rxPropertyNames", names(properties)),
  literal("rxValuedNames", valuedNames()),
  ``,
  `// The general category of each code point that is not unassigned: runs`,
  `// of where each begins after the last, how many more, and the category.`,
  literal("rxCategoryTable", numbers(encodeRuns(runsOf(category), true))),
  ``,
  `// The script of each code point that is not Unknown, as runs.`,
  literal("rxScriptTable", numbers(encodeRuns(runsOf(script), true))),
  ``,
  `// Script_Extensions, where it is more than the script: the sets of`,
  `// scripts, each its size and its scripts; then runs, each with a set.`,
  literal(
    "rxScriptExtTable",
    numbers([
      extSets.length,
      ...extSets.flatMap((s) => [s.length, ...s]),
      ...encodeRuns(runsOf(extension), true),
    ]),
  ),
  ``,
  `// Each binary property: how many runs it has, then the runs, without`,
  `// values.`,
  literal("rxPropertyTable", propertyText()),
  ``,
  `// Each property with values: its default, how many runs it has, and`,
  `// the runs, of the code points whose value is not the default.`,
  literal("rxValuedTable", valuedText()),
  ``,
  `// Simple case folding: runs, each where it begins after the last, how`,
  `// many more, how far apart, and by how much each folds, as \`rxSigned\``,
  `// reads it.`,
  literal("rxFoldTable", foldText()),
  ``,
  `// Full case folding where it is more than one code point: each code`,
  `// point, after the last, how many it folds to, and those.`,
  literal("rxFoldFull", fullText()),
  ``,
  `// The simple upper and lower case mappings, as \`rxFoldTable\` has the`,
  `// folding, and the title case where it is not the upper.`,
  literal("ucUpperTable", mappingText(upperPairs)),
  literal("ucLowerTable", mappingText(lowerPairs)),
  literal("ucTitleTable", mappingText(titlePairs)),
  ``,
  `// The full case mappings: the conditions, \`;\` apart, each a language,`,
  `// a context, or both; and the mappings, each the code point, after the`,
  `// one before, which may be the same; the number of its condition, after`,
  `// 1, or 0; and its lower, title and upper case, each how many code`,
  `// points and those.`,
  literal("ucSpecialConditions", conditions.join(";")),
  literal("ucSpecialTable", specialTable),
  ``,
  `// The canonical combining class of each code point that is not 0, as`,
  `// runs.`,
  literal(
    "ucCombiningTable",
    numbers(encodeRuns(runsOf(combining), true)),
  ),
  ``,
  `// The decompositions: each code point, after the last; how many code`,
  `// points it is made of, times 4, and its kind, 0 canonical, 1 canonical`,
  `// and composed again, 2 compatibility; and those code points.`,
  literal("ucDecompositionTable", decompositionText()),
  ``,
  `// The names: the prefixes of those made by a rule, \`;\` apart, and the`,
  `// runs of code points named by each; the words of the others, the most`,
  `// used first, \` \` apart; and each name, the code point after the last,`,
  `// how many words of the name before it it begins with, how many more it`,
  `// has, and their numbers.`,
  literal("ucNamePrefixes", prefixes.join(";")),
  literal("ucNameRanges", numbers(encodeRuns(runsOf(ruled), true))),
  literal("ucNameWords", nameWords.join(" ")),
  literal("ucNameTable", nameTable),
].join("\n");

const corePath = `${here}core.tsugi`;
let core = Deno.readTextFileSync(corePath);
core = core.replace(
  /let graphemeTable(?: = |\(\):Bytes \{\n  )'''\\\n[^']*'''(?:\n\})?/,
  literal("graphemeTable", graphemeText()),
);
core = core.replace(
  /(\/\/ ---- Unicode tables ----\n)[\s\S]*?(\/\/ ---- end of Unicode tables ----)/,
  (_, a, b) => a + "\n" + tables + "\n\n" + b,
);
core = core.replace(
  /(clusters of Unicode Standard Annex #29, for Unicode )[\d.]+\./,
  `$1${version}.`,
);
Deno.writeTextFileSync(corePath, core);

const tsPath = `${here}regexp.ts`;
let ts = Deno.readTextFileSync(tsPath);
const tsNames = [
  `const CATEGORIES = ${JSON.stringify(names(categoryNames))};`,
  `const SCRIPTS = ${JSON.stringify(names(scriptNames))};`,
  `const PROPERTIES = ${JSON.stringify(names(properties))};`,
  `const VALUED = ${JSON.stringify(valuedNames())};`,
].join("\n");
ts = ts.replace(
  /(\/\/ ---- Unicode names ----\n)[\s\S]*?(\/\/ ---- end of Unicode names ----)/,
  (_, a, b) => a + tsNames + "\n" + b,
);
Deno.writeTextFileSync(tsPath, ts);

console.log(
  `Unicode ${version}: ${runsOf(graphemes).length} grapheme runs, ` +
    `${runsOf(category).length} category runs, ` +
    `${runsOf(script).length} script runs, ${decompositions.length} ` +
    `decompositions, ${explicitNames.length} names, ` +
    `${properties.length} ` +
    `properties, ` +
    valued.map((p) => `${p.runs.length} ${p.names[0]}`).join(", ") +
    " runs",
);
