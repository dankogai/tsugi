// Times the maps and sets of the modules critBitTree and hashTrie against
// the built-in `[K:V]` and `[K:]`.
//
//   deno run --config ../stage0/deno.json --allow-read --allow-write \
//     --allow-run --allow-env dictandset.ts [N] [RUNS]
//
// dictandset.tsugi is built by `bin/tsugi build`, as the modules are
// written with Text, which stage0 does not read, and run two ways:
//
//   wasmtime  in `wasmtime run`, a process of its own
//   V8        in this process, which is V8, with host/tsugi.js
//
// The program times each piece of work itself, RUNS times, and says the
// quickest; it says too a number that each kind of map or set must say
// alike, and the two ways must say the same numbers. It is run once more
// in V8 to weigh each kind holding N keys: it says `@` before it puts them
// in and again when it holds them, and each time this collects what is
// not alive and reads how much is. The tables that are printed are
// Markdown: of each kind, how many times the built-in one's its time and
// its weight are.

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { memoryHost, run } from "../host/tsugi.js";

setFlagsFromString("--expose-gc");
const gc = runInNewContext("gc") as () => void;

const n = Deno.args[0] ?? "1000000";
const runs = Deno.args[1] ?? "3";

const here = new URL(".", import.meta.url).pathname;
const built = here + "../.build/dictandset.wasm";
const decoder = new TextDecoder();

function output(command: string, args: string[]): string {
  const done = new Deno.Command(command, { args, stderr: "inherit" })
    .outputSync();
  if (!done.success) {
    console.error(command, args.join(" "), "failed:", done.code);
    Deno.exit(1);
  }
  return decoder.decode(done.stdout);
}

output(here + "../bin/tsugi", ["build", here + "dictandset.tsugi", built]);

const inWasmtime = () =>
  output("wasmtime", [
    "run",
    "-O",
    "gc-heap-initial-size=1073741824",
    built,
    n,
    runs,
  ]);

// What the program says in V8, and at each `@` how many bytes of the heap
// are alive.
function inV8(...more: string[]): [string, number[]] {
  const out: Uint8Array[] = [];
  const weights: number[] = [];
  const status = run(
    Deno.readFileSync(built),
    memoryHost({
      write: (bytes: Uint8Array) => {
        if (bytes[0] !== 64) return out.push(bytes.slice());
        gc();
        gc();
        weights.push(Deno.memoryUsage().heapUsed);
      },
      error: (bytes: Uint8Array) => Deno.stderr.writeSync(bytes),
      args: ["dictandset", n, runs, ...more],
    }),
  );
  if (status !== 0) {
    console.error("dictandset in V8 failed:", status);
    Deno.exit(1);
  }
  return [out.map((b) => decoder.decode(b)).join(""), weights];
}

// Each line: kind, keys, work, milliseconds, what it said.
type Line = {
  kind: string;
  keys: string;
  work: string;
  ms: number;
  said: string;
};
const lines = (text: string): Line[] =>
  text.split("\n").filter((line) => line !== "").map((line) => {
    const [kind, keys, work, ms, said] = line.split(" ");
    return { kind, keys, work, ms: Number(ms), said };
  });

const ways: [string, Line[]][] = [
  ["wasmtime", lines(inWasmtime())],
  ["V8", lines(inV8()[0])],
];

// Each kind's weight: what was alive when it held the keys, less what was
// before it began, in the place of a time.
const [said, weights] = inV8("memory");
const memory = lines(said);
memory.forEach((l, i) => l.ms = weights[2 * i + 1] - weights[2 * i]);
if (weights.length !== 2 * memory.length) {
  console.error("dictandset weighed", weights.length, "times");
  Deno.exit(1);
}

// Every kind says what the built-in one says, and both ways alike.
const builtin = (kind: string) => kind.endsWith("Dict") ? "Dict" : "Set";
for (const [way, got] of [...ways, ["V8", memory] as [string, Line[]]]) {
  const said = new Map<string, string>();
  for (const l of got) {
    if (l.kind === builtin(l.kind)) said.set(l.kind + l.keys + l.work, l.said);
  }
  for (const l of got) {
    const want = said.get(builtin(l.kind) + l.keys + l.work);
    if (l.said !== want) {
      console.error(way, l.kind, l.keys, l.work, "says", l.said, "not", want);
      Deno.exit(1);
    }
  }
}
const [, first] = ways[0];
ways.slice(1).forEach(([way, got]) =>
  got.forEach((l, i) => {
    if (l.said !== first[i].said) {
      console.error(way, l.kind, l.keys, l.work, "differs from", ways[0][0]);
      Deno.exit(1);
    }
  })
);

// How many times the built-in one's a time or a weight is, rounded as
// general.ts does, but for what is next to nothing. A clock that ticks in
// whole milliseconds, as V8's does here, says none for less than one, and
// then there is no ratio.
const times = (t: number, of: number) => {
  if (t === 0 || of === 0) return "–";
  const x = t / of;
  return (x < 0.1 ? x.toPrecision(1) : x.toFixed(x < 10 ? 1 : 0)) + "x";
};
const find = (got: Line[], kind: string, keys: string, work: string) =>
  got.find((l) => l.kind === kind && l.keys === keys && l.work === work);

// A table of each, maps and sets: a row of each work, and of the weight,
// and a column of each kind but the built-in one in each way. wasmtime
// does not say how much is alive, so the weight is V8's alone.
const weighed: [string, Line[]][] = ways.map(([way, got]) => [
  way,
  way === "V8" ? [...got, ...memory] : got,
]);
for (const which of ["Dict", "Set"]) {
  const columns = [...new Set(first.map((l) => l.kind))]
    .filter((k) => builtin(k) === which && k !== which)
    .flatMap((kind) => weighed.map(([way, got]) => ({ kind, way, got })));
  console.log("## " + which + "\n");
  console.log(
    "| Keys | Work | " +
      columns.map((c) => "`" + c.kind + "` " + c.way).join(" | ") + " |",
  );
  console.log("| --- | --- |" + " ---: |".repeat(columns.length));
  for (const keys of [...new Set(first.map((l) => l.keys))]) {
    for (const work of [...new Set(first.map((l) => l.work)), "memory"]) {
      const cells = columns.map(({ kind, got }) => {
        const its = find(got, kind, keys, work);
        const of = find(got, which, keys, work);
        return its && of ? times(its.ms, of.ms) : "–";
      });
      console.log("| " + [keys, work, ...cells].join(" | ") + " |");
    }
  }
  console.log();
}
const machine = Deno.build.os === "darwin"
  ? output("sysctl", ["-n", "machdep.cpu.brand_string"]).trim()
  : Deno.build.arch;
console.log(
  "n = " + n + ", the quickest of " + runs + " runs; " +
    output(here + "../bin/tsugi", ["--version"]).split("\n")[0].trim() +
    ", " + output("wasmtime", ["--version"]).split("\n")[0].trim() +
    ", Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + "), on " +
    machine + ".",
);
