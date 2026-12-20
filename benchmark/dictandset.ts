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
// alike, and the two ways must say the same numbers. The tables that are
// printed are Markdown: of each kind, its time and how many times the
// built-in one's that is.

import { memoryHost, run } from "../host/tsugi.js";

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

function inV8(): string {
  const out: Uint8Array[] = [];
  const status = run(
    Deno.readFileSync(built),
    memoryHost({
      write: (bytes: Uint8Array) => out.push(bytes.slice()),
      error: (bytes: Uint8Array) => Deno.stderr.writeSync(bytes),
      args: ["dictandset", n, runs],
    }),
  );
  if (status !== 0) {
    console.error("dictandset in V8 failed:", status);
    Deno.exit(1);
  }
  return out.map((b) => decoder.decode(b)).join("");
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
  text.trim().split("\n").map((line) => {
    const [kind, keys, work, ms, said] = line.split(" ");
    return { kind, keys, work, ms: Number(ms), said };
  });

const ways: [string, Line[]][] = [
  ["wasmtime", lines(inWasmtime())],
  ["V8", lines(inV8())],
];

// Every kind says what the built-in one says, and both ways alike.
const builtin = (kind: string) => kind.endsWith("Dict") ? "Dict" : "Set";
for (const [way, got] of ways) {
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

// A time, and how many times another's it is. A clock that ticks in whole
// milliseconds, as V8's does here, says none for less than one.
const ms = (t: number) =>
  t === 0
    ? "< 1 ms"
    : (t < 1 ? t.toFixed(3) : t < 10 ? t.toFixed(2) : t.toFixed(0)) + " ms";
const times = (t: number, of: number) =>
  t === 0
    ? "–"
    : t / of < 0.1
    ? (t / of).toPrecision(1) + "x"
    : (t / of).toFixed(1) + "x";

for (const [way, got] of ways) {
  for (const which of ["Dict", "Set"]) {
    const kinds = [...new Set(got.map((l) => l.kind))]
      .filter((k) => builtin(k) === which);
    console.log("### " + which + " in " + way + "\n");
    console.log(
      "| Keys | Work | " +
        kinds.map((k, i) => i === 0 ? "`" + k + "`" : "`" + k + "` | ")
          .join(" | ") +
        " |",
    );
    console.log(
      "| --- | --- | " + kinds.map((_, i) => i === 0 ? "---:" : "---: | ---:")
        .join(" | ") +
        " |",
    );
    const rows = got.filter((l) => l.kind === kinds[0]);
    for (const row of rows) {
      const cells = kinds.map((k, i) => {
        const l = got.find((m) =>
          m.kind === k && m.keys === row.keys && m.work === row.work
        )!;
        if (i === 0) return ms(l.ms);
        return ms(l.ms) + " | " + times(l.ms, row.ms);
      });
      console.log(
        "| " + [row.keys, row.work, ...cells].join(" | ") + " |",
      );
    }
    console.log();
  }
}
console.log(
  "n = " + n + ", the quickest of " + runs + " runs; " +
    output(here + "../bin/tsugi", ["--version"]).split("\n")[0].trim() +
    ", " + output("wasmtime", ["--version"]).split("\n")[0].trim() +
    ", Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + ").",
);
