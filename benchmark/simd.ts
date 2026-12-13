// Times arithmetic on vectors against the same on numbers one at a time.
//
//   deno run --allow-read --allow-write --allow-run=wasmtime simd.ts
//
// simd.tsugi is compiled by stage0, and each piece of work in it is run
// both ways, `scalar` and `vector`, in this process, which is V8, and in
// `wasmtime run`. The two ways must say the same. Each is run a few times
// and the quickest counts, less what it takes to start a program that does
// nothing.

import { compileToWasm, run } from "../stage0/compile.ts";

// Each piece of work and the shape of the vector it is done on.
const WORK: [string, string][] = [
  ["wrap", "i64x2"],
  ["check", "i64x2"],
  ["wrap", "i32x4"],
  ["check", "i32x4"],
  ["wrap", "i16x8"],
  ["check", "i16x8"],
  ["wrap", "i8x16"],
  ["check", "i8x16"],
  ["float", "f64x2"],
  ["float", "f32x4"],
];
const STEPS = 10_000_000;
const RUNS = 5;

const here = new URL(".", import.meta.url).pathname;
const read = (path: string): string | undefined => {
  try {
    return Deno.readTextFileSync(path);
  } catch {
    return undefined;
  }
};
const wasm = compileToWasm(here + "simd.tsugi", read);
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

function inV8(given: string[]): string {
  const out: Uint8Array[] = [];
  run(wasm, {
    write: (bytes) => out.push(bytes.slice()),
    error: (bytes) => Deno.stderr.writeSync(bytes),
    writeFile: () => 29,
    args: ["simd", ...given],
    stdin: () => 0,
    readFile: () => 29,
  });
  return out.map((b) => new TextDecoder().decode(b)).join("").trim();
}

function inWasmtime(given: string[]): string {
  const done = new Deno.Command("wasmtime", {
    args: ["run", built, ...given],
    stderr: "inherit",
  }).outputSync();
  return new TextDecoder().decode(done.stdout).trim();
}

// A program that does nothing: what starting one costs.
const [, startV8] = timed(() => inV8([]));
const [, startWasmtime] = timed(() => inWasmtime([]));

const ms = (t: number) => t < 10 ? t.toFixed(2) : t.toFixed(0);
const faster = (scalar: number, vector: number) =>
  (scalar / vector).toFixed(1) + "x";
const vec = (shape: string) => "V" + shape[0].toUpperCase() + shape.slice(1);
const lane = (shape: string) =>
  shape[0].toUpperCase() + shape.slice(1, shape.indexOf("x"));

console.log(
  "| Work | Numbers | V8 scalar | V8 vector | | wasmtime scalar | " +
    "wasmtime vector | |",
);
console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |");
for (const [work, shape] of WORK) {
  const given = (way: string) => [work, shape, way, String(STEPS)];
  const [a, v8s] = timed(() => inV8(given("scalar")));
  const [b, v8v] = timed(() => inV8(given("vector")));
  const [c, wts] = timed(() => inWasmtime(given("scalar")));
  const [d, wtv] = timed(() => inWasmtime(given("vector")));
  if (a !== b || a !== c || a !== d) {
    console.error(work, shape, "differs:", a, b, c, d);
    Deno.exit(1);
  }
  const at = (t: number, start: number) => Math.max(t - start, 0.01);
  const [s1, v1] = [at(v8s, startV8), at(v8v, startV8)];
  const [s2, v2] = [at(wts, startWasmtime), at(wtv, startWasmtime)];
  const count = Number(shape.slice(shape.indexOf("x") + 1));
  console.log(
    "| " + [
      work,
      count + " `" + lane(shape) + "` / `" + vec(shape) + "`",
      ms(s1) + " ms",
      ms(v1) + " ms",
      faster(s1, v1),
      ms(s2) + " ms",
      ms(v2) + " ms",
      faster(s2, v2),
    ].join(" | ") + " |",
  );
}
console.log();
console.log(
  "Each is " + STEPS.toLocaleString("en") + " steps. Starting a program " +
    "that does nothing: " + ms(startV8) + " ms in V8, " + ms(startWasmtime) +
    " ms in wasmtime.",
);
Deno.removeSync(built);
