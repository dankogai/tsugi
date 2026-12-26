// Times the `LinkedList<T>` of the module linkedlist against the built-in
// `[T]`.
//
//   deno run --config ../stage0/deno.json --allow-read --allow-write \
//     --allow-run --allow-env arrayvslinkedlist.ts [RUNS] [N...]
//
// arrayvslinkedlist.tsugi is built by `bin/tsugi build`, as the module is
// written with Text, which stage0 does not read, and run two ways:
//
//   wasmtime  in `wasmtime run`, a process of its own
//   V8        in this process, which is V8, with host/tsugi.js
//
// The program times each piece of work itself and says how long one operation
// takes; it says too a number that both kinds must say alike, and so must the
// two ways. It is run once more in V8 to weigh each kind holding the most
// elements: it says `@` before it makes them and again when it holds them, and
// each time this collects what is not alive and reads how much is. The tables
// that are printed are Markdown.

import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { memoryHost, run } from "../host/tsugi.js";

setFlagsFromString("--expose-gc");
const gc = runInNewContext("gc") as () => void;

const runs = Deno.args[0] ?? "3";
const sizes = Deno.args.length > 1
  ? Deno.args.slice(1)
  : ["100", "10000", "1000000"];

const here = new URL(".", import.meta.url).pathname;
const built = here + "../.build/arrayvslinkedlist.wasm";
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

output(here + "../bin/tsugi", [
  "build",
  here + "arrayvslinkedlist.tsugi",
  built,
]);

const inWasmtime = () =>
  output("wasmtime", [
    "run",
    "-O",
    "gc-heap-initial-size=1073741824",
    built,
    runs,
    ...sizes,
  ]);

// What the program says in V8, and at each `@` how many bytes of the heap
// are alive.
function inV8(...args: string[]): [string, number[]] {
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
      args: ["arrayvslinkedlist", ...args],
    }),
  );
  if (status !== 0) {
    console.error("arrayvslinkedlist in V8 failed:", status);
    Deno.exit(1);
  }
  return [out.map((b) => decoder.decode(b)).join(""), weights];
}

// Each line: N, kind, work, nanoseconds, what it said.
type Line = { n: string; kind: string; work: string; ns: number; said: string };
const lines = (text: string): Line[] =>
  text.split("\n").filter((line) => line !== "").map((line) => {
    const [n, kind, work, ns, said] = line.split(" ");
    return { n, kind, work, ns: Number(ns), said };
  });

const ways: [string, Line[]][] = [
  ["wasmtime", lines(inWasmtime())],
  ["V8", lines(inV8(runs, ...sizes)[0])],
];

// Both kinds say the same, and both ways.
const said = new Map<string, string>();
for (const [way, got] of ways) {
  for (const l of got) {
    const what = l.n + " " + l.work;
    if (!said.has(what)) said.set(what, l.said);
    if (said.get(what) !== l.said) {
      console.error(way, l.kind, what, "says", l.said, "not", said.get(what));
      Deno.exit(1);
    }
  }
}

const three = (x: number) =>
  x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2);
const shown = (ns: number) =>
  ns < 1e3
    ? three(ns) + " ns"
    : ns < 1e6
    ? three(ns / 1e3) + " µs"
    : three(ns / 1e6) + " ms";
const times = (x: number) =>
  (x < 0.1 ? String(Number(x.toPrecision(1))) : x.toFixed(x < 10 ? 1 : 0)) +
  "x";

for (const [way, got] of ways) {
  console.log("## In " + way + "\n");
  console.log(
    "| Work |" +
      sizes.map((n) => " `[T]`, " + n + " | `LinkedList<T>` | |").join(""),
  );
  console.log("| --- |" + " ---: | ---: | ---: |".repeat(sizes.length));
  for (const work of new Set(got.map((l) => l.work))) {
    const cells = sizes.flatMap((n) => {
      const of = (kind: string) =>
        got.find((l) => l.n === n && l.kind === kind && l.work === work)!.ns;
      const array = of("Array");
      const list = of("LinkedList");
      return [shown(array), shown(list), times(list / array)];
    });
    console.log("| " + [work, ...cells].join(" | ") + " |");
  }
  console.log();
}

const most = sizes[sizes.length - 1];
const [, weights] = inV8("memory", most);
const each = (i: number) =>
  three((weights[2 * i + 1] - weights[2 * i]) / Number(most));
console.log(
  "An element of " + most + " takes " + each(0) + " bytes in a `[T]` and " +
    each(1) + " in a `LinkedList<T>`, in V8.\n",
);
const machine = Deno.build.os === "darwin"
  ? output("sysctl", ["-n", "machdep.cpu.brand_string"]).trim()
  : Deno.build.arch;
console.log(
  "The quickest of " + runs + " runs; " +
    output(here + "../bin/tsugi", ["--version"]).split("\n")[0].trim() +
    ", " + output("wasmtime", ["--version"]).split("\n")[0].trim() +
    ", Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + "), on " +
    machine + ".",
);
