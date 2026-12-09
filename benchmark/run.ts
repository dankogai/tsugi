// Times tsugi's BigInt against the BigInt of the JavaScript engine.
//
//   deno run --allow-read --allow-write --allow-run=wasmtime run.ts
//
// bigint.tsugi is compiled twice, by stage0, with tsugi's own BigInt and
// with `--js`, for the engine's. Each piece of work in it is then run four
// ways:
//
//   JS       bigint.js, in this process: the engine's own BigInt
//   --js     the wasm built with `--js`, in this process: tsugi, with
//            the engine's BigInt
//   V8       the wasm with tsugi's own BigInt, in this process
//   wasmtime that wasm in `wasmtime run`, a process of its own
//
// The four must say the same number. Each is run a few times and the
// quickest counts. The wasm's times are less what it takes to start a
// program that does nothing, which for wasmtime is mostly compiling it.

import { compileToWasm, run } from "../stage0/compile.ts";
import { work } from "./bigint.js";

// Each piece of work, its size, and what the size is of.
const WORK: [string, number, string][] = [
  ["small", 200_000, "steps of arithmetic on 127 bits"],
  ["collatz", 2_000, "the steps down from 2 ** n - 1"],
  ["factorial", 3_000, "n!"],
  ["fibonacci", 50_000, "the nth, by additions"],
  ["power", 200_000, "3 ** n"],
  ["multiply", 2_000, "50 products of n bits by n bits"],
  ["multiply", 100_000, "50 products of n bits by n bits"],
  ["square", 100_000, "50 squares of n bits"],
  ["divide", 2_000, "50 quotients of 2n bits by n bits"],
  ["divide", 50_000, "50 quotients of 2n bits by n bits"],
  ["modpow", 1_024, "5 powers modulo n bits"],
  ["modpow", 2_048, "5 powers modulo n bits"],
  ["text", 50_000, "n bits as decimal text, 5 times"],
  ["parse", 50_000, "decimal text of n bits read, 5 times"],
];
const RUNS = 5;

const here = new URL(".", import.meta.url).pathname;
const read = (path: string): string | undefined => {
  try {
    return Deno.readTextFileSync(path);
  } catch {
    return undefined;
  }
};
const wasm = compileToWasm(here + "bigint.tsugi", read);
const wasmJS = compileToWasm(here + "bigint.tsugi", read, { js: true });
const built = Deno.makeTempFileSync({ suffix: ".wasm" });
Deno.writeFileSync(built, wasm);

// What `f` gives, and the least of the milliseconds it took.
function timed(f: () => string): [string, number] {
  let said = "";
  let least = Infinity;
  for (let k = 0; k < RUNS; k++) {
    const start = performance.now();
    said = f();
    least = Math.min(least, performance.now() - start);
  }
  return [said, least];
}

const inJS = (name: string, n: number) => work(name, n).toString();

function inV8(wasm: Uint8Array, name: string, n: number): string {
  const out: Uint8Array[] = [];
  run(wasm, {
    write: (bytes) => out.push(bytes.slice()),
    error: (bytes) => Deno.stderr.writeSync(bytes),
    writeFile: () => 29,
    args: ["bigint", name, String(n)],
    stdin: () => 0,
    readFile: () => 29,
  });
  return out.map((b) => new TextDecoder().decode(b)).join("").trim();
}

function inWasmtime(name: string, n: number): string {
  const done = new Deno.Command("wasmtime", {
    args: ["run", built, name, String(n)],
    stderr: "inherit",
  }).outputSync();
  return new TextDecoder().decode(done.stdout).trim();
}

// A program that does nothing: what starting one costs.
const [, startV8] = timed(() => inV8(wasm, "none", 0));
const [, startJS] = timed(() => inV8(wasmJS, "none", 0));
const [, startWasmtime] = timed(() => inWasmtime("none", 0));

const ms = (t: number) => t < 10 ? t.toFixed(2) : t.toFixed(0);
const times = (t: number, js: number) => (t / js).toFixed(1) + "x";

console.log(
  "| Work | n | What | JS | tsugi `--js` | | tsugi in V8 | | " +
    "tsugi in wasmtime | |",
);
console.log(
  "| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
);
for (const [name, n, what] of WORK) {
  const [a, js] = timed(() => inJS(name, n));
  const [d, host] = timed(() => inV8(wasmJS, name, n));
  const [b, v8] = timed(() => inV8(wasm, name, n));
  const [c, wt] = timed(() => inWasmtime(name, n));
  if (a !== b || a !== c || a !== d) {
    console.error(name, n, "differs:", a, d, b, c);
    Deno.exit(1);
  }
  const inH = Math.max(host - startJS, 0.01);
  const inV = Math.max(v8 - startV8, 0.01);
  const inW = Math.max(wt - startWasmtime, 0.01);
  console.log(
    "| " + [
      name,
      n,
      what,
      ms(js) + " ms",
      ms(inH) + " ms",
      times(inH, js),
      ms(inV) + " ms",
      times(inV, js),
      ms(inW) + " ms",
      times(inW, js),
    ].join(" | ") + " |",
  );
}
console.log();
console.log(
  "Starting a program that does nothing: " + ms(startV8) + " ms in V8, " +
    ms(startJS) + " ms with `--js`, " + ms(startWasmtime) +
    " ms in wasmtime.",
);
Deno.removeSync(built);
