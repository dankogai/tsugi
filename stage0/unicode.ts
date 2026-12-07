// Makes the tables of Unicode data in core.tsugi, and the names of
// properties in regexp.ts, from the files of the Unicode Character
// Database in the directory given:
//
//   deno task unicode path/to/ucd
//
// It reads UnicodeData.txt, CaseFolding.txt, Scripts.txt,
// ScriptExtensions.txt, PropList.txt, DerivedCoreProperties.txt,
// DerivedNormalizationProps.txt, emoji-data.txt,
// GraphemeBreakProperty.txt and PropertyValueAliases.txt.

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

// ---- Bidi_Class ----
//
// From UnicodeData.txt, field 4. Unassigned code points take the defaults
// that DerivedBidiClass.txt gives them: R or AL in blocks kept for scripts
// written from right to left, ET in Currency Symbols, BN where they are
// Default_Ignorable_Code_Point or Noncharacter_Code_Point, and L elsewhere.

const bidiNames = aliases.filter((f) => f[0] == "bc").map((f) => f.slice(1));
const bidiIndex = new Map<string, number>();
bidiNames.forEach((names, k) => bidiIndex.set(names[0], k));
const BIDI_DEFAULTS: [number, number, string][] = [
  [0x0590, 0x05ff, "R"],
  [0x0600, 0x07bf, "AL"],
  [0x07c0, 0x085f, "R"],
  [0x0860, 0x08ff, "AL"],
  [0x20a0, 0x20cf, "ET"],
  [0xfb1d, 0xfb4f, "R"],
  [0xfb50, 0xfdcf, "AL"],
  [0xfdf0, 0xfdff, "AL"],
  [0xfe70, 0xfeff, "AL"],
  [0x10800, 0x10cff, "R"],
  [0x10d00, 0x10d3f, "AL"],
  [0x10d40, 0x10ebf, "R"],
  [0x10ec0, 0x10eff, "AL"],
  [0x10f00, 0x10f2f, "R"],
  [0x10f30, 0x10f6f, "AL"],
  [0x10f70, 0x10fff, "R"],
  [0x1e800, 0x1ec6f, "R"],
  [0x1ec70, 0x1ecbf, "AL"],
  [0x1ecc0, 0x1ecff, "R"],
  [0x1ed00, 0x1ed4f, "AL"],
  [0x1ed50, 0x1edff, "R"],
  [0x1ee00, 0x1eeff, "AL"],
  [0x1ef00, 0x1efff, "R"],
];
// The class of each code point that is not L.
const bidi = new Map<number, number>();
{
  for (const [a, b, v] of BIDI_DEFAULTS) {
    for (let c = a; c <= b; c++) bidi.set(c, bidiIndex.get(v)!);
  }
  const bn = bidiIndex.get("BN")!;
  for (
    const name of ["Default_Ignorable_Code_Point", "Noncharacter_Code_Point"]
  ) {
    for (const c of binary.get(name)!) bidi.set(c, bn);
  }
  let first = -1;
  for (const f of rows("UnicodeData.txt")) {
    const cp = parseInt(f[0], 16);
    if (f[1].endsWith(", First>")) {
      first = cp;
      continue;
    }
    const k = bidiIndex.get(f[4]);
    if (k === undefined) throw new Error(`Bidi_Class ${f[4]}`);
    const from = f[1].endsWith(", Last>") ? first : cp;
    for (let c = from; c <= cp; c++) {
      if (f[4] == "L") bidi.delete(c);
      else bidi.set(c, k);
    }
  }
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
  `// properties, in the order of their tables, and the values of`,
  `// Bidi_Class.`,
  literal("rxCategoryNames", names(categoryNames)),
  literal("rxScriptNames", names(scriptNames)),
  literal("rxPropertyNames", names(properties)),
  literal("rxBidiNames", names(bidiNames)),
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
  `// The Bidi_Class of each code point that is not L, as runs.`,
  literal("rxBidiTable", numbers(encodeRuns(runsOf(bidi), true))),
  ``,
  `// Simple case folding: runs, each where it begins after the last, how`,
  `// many more, how far apart, and by how much each folds, as \`rxSigned\``,
  `// reads it.`,
  literal("rxFoldTable", foldText()),
  ``,
  `// Full case folding where it is more than one code point: each code`,
  `// point, after the last, how many it folds to, and those.`,
  literal("rxFoldFull", fullText()),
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
  `const BIDI = ${JSON.stringify(names(bidiNames))};`,
].join("\n");
ts = ts.replace(
  /(\/\/ ---- Unicode names ----\n)[\s\S]*?(\/\/ ---- end of Unicode names ----)/,
  (_, a, b) => a + tsNames + "\n" + b,
);
Deno.writeTextFileSync(tsPath, ts);

console.log(
  `Unicode ${version}: ${runsOf(graphemes).length} grapheme runs, ` +
    `${runsOf(category).length} category runs, ` +
    `${runsOf(script).length} script runs, ${runsOf(bidi).length} ` +
    `Bidi_Class runs, ${properties.length} properties`,
);
