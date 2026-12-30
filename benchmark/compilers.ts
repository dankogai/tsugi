// Times the machine code that wasmtime, V8 and tsugi-native make of the same
// wasm, and what it costs them to make it.
//
//   deno run --allow-read --allow-write --allow-run --allow-env compilers.ts
//   ... compilers.ts [--runs=N] [TASK...]
//
// The programs are the tasks of general/, which general.ts tells of, each
// built once by `bin/tsugi build` into ../.build/compilers/, and tsugi's own
// compiler, ../bootstrap/tsugi.wasm. That one file is run four ways:
//
//   wasmtime  `wasmtime run`, as `bin/tsugi run` runs a program
//   V8        `deno run host/deno.js`, as `bin/tsugi-js` runs one
//   native    made a program by tsugi-native, a project of its own, and `cc`:
//             the command that TSUGI_NATIVE names, or the one in a checkout
//             beside tsugi's
//   GCC       the same with GCC, if GCC names one or `gcc-15` is there
//
// Each run is a process of its own, V8's too, where general.ts runs a program
// again and again in one: here V8 begins each time from nothing. A run is
// timed from its start to its end, once first and not counted, and the
// quickest of the rest counts. Every way must print the very same bytes. The
// tables that are printed are Markdown.
//
// How much memory a program took is what macOS calls its peak footprint, by
// `/usr/bin/time -l`; on another system that table is left out.

const TASKS = [
  "fib",
  "nbody",
  "binarytrees",
  "sort",
  "wordcount",
  "json",
  "sieve",
  "spectralnorm",
  "mandelbrot",
  "fannkuch",
  "stringbuild",
  "regex",
];

const here = new URL(".", import.meta.url).pathname;
const root = here + "../";
const built = root + ".build/compilers/";
Deno.mkdirSync(built, { recursive: true });
const tsugi = root + "bin/tsugi";
const native = Deno.env.get("TSUGI_NATIVE") ??
  root + "../tsugi-native/bin/tsugi-native";

const decoder = new TextDecoder();
type Options = { cwd?: string; env?: Record<string, string> };

// What a command prints, or the program stops if it fails.
function output(line: string[], options: Options = {}): string {
  const [cmd, ...args] = line;
  const done = new Deno.Command(cmd, { args, stderr: "piped", ...options })
    .outputSync();
  if (!done.success) {
    console.error(line.join(" "), "failed:", done.code);
    console.error(decoder.decode(done.stderr));
    Deno.exit(1);
  }
  return decoder.decode(done.stdout);
}

const firstLine = (text: string) => text.split("\n")[0].trim();

function found(cmd: string): boolean {
  try {
    return new Deno.Command(cmd, { args: ["--version"], stdout: "null" })
      .outputSync().success;
  } catch {
    return false;
  }
}

let runs = 5;
let tasks = TASKS;
for (const arg of Deno.args) {
  if (arg.startsWith("--runs=")) {
    runs = Number(arg.slice(7));
  } else if (TASKS.includes(arg)) {
    tasks = tasks === TASKS ? [arg] : [...tasks, arg];
  } else {
    console.error("no task", arg + ":", TASKS.join(" "));
    Deno.exit(2);
  }
}

const gcc = Deno.env.get("GCC") ?? "gcc-15";

// Each way: the command that runs the module at `wasm`. `heap` is how large
// wasmtime's heap is to begin with, as `bin/tsugi` has it.
type Way = { name: string; line: (wasm: string, heap: number) => string[] };

const nativeOf = (wasm: string, cc: string) =>
  built + wasm.slice(wasm.lastIndexOf("/") + 1, -5) + "." + cc;

const WAYS: Way[] = [
  { name: "native", line: (wasm) => [nativeOf(wasm, "cc")] },
  {
    name: "wasmtime",
    line: (wasm, heap) => [
      "wasmtime",
      "run",
      "-O",
      "gc-heap-initial-size=" + heap,
      "-W",
      "max-wasm-stack=67108864",
      "--dir",
      ".",
      wasm,
    ],
  },
  {
    name: "V8",
    line: (wasm) => [
      "deno",
      "run",
      "--allow-read",
      "--allow-write",
      "--allow-env",
      root + "host/deno.js",
      wasm,
    ],
  },
];
const withGcc = found(gcc);
if (withGcc) {
  WAYS.push({ name: "GCC", line: (wasm) => [nativeOf(wasm, "gcc")] });
}

// What `f` gives, and the least of the milliseconds it took of `n` runs.
function timed(n: number, f: () => string): [string, number] {
  let said = f();
  let least = Infinity;
  for (let k = 0; k < n; k++) {
    const start = performance.now();
    said = f();
    least = Math.min(least, performance.now() - start);
  }
  return [said, least];
}

// The peak footprint of a command, in bytes.
function footprint(line: string[], options: Options = {}): number {
  const done = new Deno.Command("/usr/bin/time", {
    args: ["-l", ...line],
    stdout: "null",
    ...options,
  }).outputSync();
  const said = decoder.decode(done.stderr);
  return Number(said.match(/(\d+)\s+peak memory footprint/)?.[1] ?? NaN);
}

const ms = (t: number) =>
  t >= 1000
    ? (t / 1000).toFixed(2) + " s"
    : t < 10
    ? t.toFixed(1) + " ms"
    : t.toFixed(0) + " ms";
const size = (n: number) =>
  n >= 1 << 30
    ? (n / (1 << 30)).toFixed(1) + " GB"
    : n >= 1 << 20
    ? (n / (1 << 20)).toFixed(n < 10 << 20 ? 1 : 0) + " MB"
    : n >= 1024
    ? (n / 1024).toFixed(0) + " KB"
    : n + " bytes";
const row = (cells: string[]) => console.log("| " + cells.join(" | ") + " |");
function heading(cells: string[]) {
  row(cells);
  console.log("| --- |" + " ---: |".repeat(cells.length - 1));
}
const mean = (xs: number[]) =>
  Math.exp(xs.reduce((sum, x) => sum + Math.log(x), 0) / xs.length);

// What it takes to make each program: the wasm, and of that wasmtime's code
// and the native programs.
type Made = { wasm: string; took: Record<string, number>; sizes: number[] };
function make(name: string, source: string | undefined): Made {
  const wasm = built + name + ".wasm";
  const took: Record<string, number> = {};
  if (source === undefined) {
    Deno.copyFileSync(root + "bootstrap/tsugi.wasm", wasm);
  } else {
    output([tsugi, "build", source, wasm]);
  }
  const once = (key: string, line: string[], options: Options = {}) => {
    const start = performance.now();
    output(line, options);
    took[key] = performance.now() - start;
  };
  const cwasm = built + name + ".cwasm";
  once("wasmtime", ["wasmtime", "compile", "-o", cwasm, wasm]);
  once("native", [native, wasm, nativeOf(wasm, "cc")]);
  if (withGcc) {
    once("GCC", [native, wasm, nativeOf(wasm, "gcc")], { env: { CC: gcc } });
  }
  const sizes = [wasm, cwasm, nativeOf(wasm, "cc")]
    .map((path) => Deno.statSync(path).size);
  return { wasm, took, sizes };
}

const GiB = 1 << 30;
const empty = make("empty", here + "general/empty.tsugi");
const programs = tasks.map((task) =>
  [task, make(task, here + "general/" + task + ".tsugi")] as const
);
const compiler = make("tsugi", undefined);

// The tasks.
const others = WAYS.slice(1);
console.log("The time of each task:\n");
heading(["Task", ...WAYS.map((way) => way.name)]);
const ratios: number[][] = others.map(() => []);
for (const [task, { wasm }] of programs) {
  const results = WAYS.map((way) =>
    timed(runs, () => output(way.line(wasm, GiB)))
  );
  results.forEach(([said], k) => {
    if (said !== results[0][0]) {
      console.error(task + ":", WAYS[k].name, "says", JSON.stringify(said));
      console.error("where native says", JSON.stringify(results[0][0]));
      Deno.exit(1);
    }
  });
  const base = results[0][1];
  others.forEach((_, k) => ratios[k].push(results[k + 1][1] / base));
  row([
    task,
    ms(base),
    ...others.map((_, k) => (results[k + 1][1] / base).toFixed(1) + "x"),
  ]);
}
row(["geometric mean", "1", ...ratios.map((xs) => mean(xs).toFixed(2) + "x")]);
console.log();
const starts = WAYS.map((way) =>
  timed(20, () => output(way.line(empty.wasm, GiB)))[1]
);
console.log(
  "A program that does nothing: " +
    WAYS.map((way, k) => ms(starts[k]) + " " + way.name).join(", ") + ".\n",
);

// The compiler, building itself and the smallest program there is.
const main = ["build", "compiler/main.tsugi", ".build/compilers/self.wasm"];
const least = [
  "build",
  "benchmark/general/empty.tsugi",
  ".build/compilers/least.wasm",
];
const at = { cwd: root };
const heap = 1.5 * GiB;
const same = () => {
  const one = Deno.readFileSync(built + "self.wasm");
  const two = Deno.readFileSync(root + "bootstrap/tsugi.wasm");
  if (one.length !== two.length || one.some((byte, k) => byte !== two[k])) {
    console.error("the compiler built itself into something else");
    Deno.exit(1);
  }
};
console.log("The compiler:\n");
heading(["", ...WAYS.map((way) => way.name)]);
const selves = WAYS.map((way) => {
  const line = way.line(compiler.wasm, heap);
  const [, t] = timed(Math.min(runs, 3), () => output([...line, ...main], at));
  same();
  return t;
});
row(["building itself", ...selves.map(ms)]);
row([
  "building a program that does nothing",
  ...WAYS.map((way) =>
    ms(
      timed(
        runs,
        () => output([...way.line(compiler.wasm, heap), ...least], at),
      )[1],
    )
  ),
]);
console.log();

// Memory.
if (Deno.build.os === "darwin") {
  console.log("The most memory each took:\n");
  const ways = WAYS.filter((way) => way.name !== "GCC");
  heading(["Task", ...ways.map((way) => way.name)]);
  row([
    "a program that does nothing",
    ...ways.map((way) => size(footprint(way.line(empty.wasm, GiB)))),
  ]);
  for (const [task, { wasm }] of programs) {
    row([task, ...ways.map((way) => size(footprint(way.line(wasm, GiB))))]);
  }
  row([
    "the compiler, building itself",
    ...ways.map((way) =>
      size(footprint([...way.line(compiler.wasm, heap), ...main], at))
    ),
  ]);
  console.log();
}

// What it took to make them.
console.log("The time to make the machine code, all of it, and its size:\n");
const makers = ["wasmtime", "native", ...(withGcc ? ["GCC"] : [])];
heading(["Program", ...makers, "wasm", "wasmtime's code", "native program"]);
for (
  const [name, made] of [
    ["a program that does nothing", empty] as const,
    ...programs,
    ["the compiler", compiler] as const,
  ]
) {
  row([name, ...makers.map((k) => ms(made.took[k])), ...made.sizes.map(size)]);
}
console.log();

const machine = Deno.build.os === "darwin"
  ? firstLine(output(["sysctl", "-n", "machdep.cpu.brand_string"]))
  : Deno.build.arch;
const nativeDir = native.slice(0, native.lastIndexOf("/"));
console.log("Measured on " + machine + " with:\n");
console.log("- " + firstLine(output([tsugi, "--version"])));
console.log("- " + firstLine(output(["wasmtime", "--version"])));
console.log(
  "- V8: Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + ")",
);
console.log(
  "- native: tsugi-native " +
    firstLine(
      output(["git", "-C", nativeDir, "describe", "--always", "--dirty"]),
    ) + ", " + firstLine(output([Deno.env.get("CC") ?? "cc", "--version"])),
);
if (withGcc) console.log("- GCC: " + firstLine(output([gcc, "--version"])));
