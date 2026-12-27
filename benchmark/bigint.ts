// Times tsugi's BigInt against the BigInt of the JavaScript engine, the int
// of Python and the Integer of Ruby.
//
//   deno run --allow-read --allow-write --allow-run bigint.ts
//   ... bigint.ts [--ms] [NAME...]
//
// bigint.tsugi is compiled twice, by stage0, with tsugi's own BigInt and
// with `--js`, for the engine's. Each piece of work in it is then run six
// ways:
//
//   JS       bigint.js, in this process: the engine's own BigInt
//   --js     the wasm built with `--js`, in this process: tsugi, with
//            the engine's BigInt
//   V8       the wasm with tsugi's own BigInt, in this process
//   wasmtime that wasm in `wasmtime run`, a process of its own
//   Python   bigint.py in CPython, the one `uv run --no-project python` is
//   Ruby     bigint.rb in `ruby`
//
// The six must say the same number. Each is run a few times and the
// quickest counts. The wasm's times are less what it takes to start a
// program that does nothing, which for wasmtime is mostly compiling it.
// JS, Python and Ruby time the work alone, inside the program. The table
// that is printed is Markdown: how many times JS's time each way took.
// `--ms` writes the milliseconds to standard error, and names of work run
// those alone.

import { memoryHost, run } from "../host/tsugi.js";
import { compileToWasm } from "../stage0/compile.ts";
import { work } from "./bigint.js";

// Each piece of work and its size, which bigint.md tells of.
const WORK: [string, number][] = [
  ["small", 200_000],
  ["collatz", 2_000],
  ["factorial", 3_000],
  ["fibonacci", 50_000],
  ["power", 200_000],
  ["multiply", 2_000],
  ["multiply", 100_000],
  ["square", 100_000],
  ["divide", 2_000],
  ["divide", 50_000],
  ["modpow", 1_024],
  ["modpow", 2_048],
  ["text", 50_000],
  ["parse", 50_000],
];
const RUNS = 5;

const named = Deno.args.filter((arg) => arg !== "--ms");
for (const arg of named) {
  if (!WORK.some(([name]) => name === arg)) {
    console.error("no work", arg);
    Deno.exit(2);
  }
}
const chosen = WORK.filter(([name]) =>
  named.length === 0 || named.includes(name)
);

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

const decoder = new TextDecoder();

// What a command prints, or the program stops if it fails.
function output(command: string, ...args: string[]): string {
  const done = new Deno.Command(command, { args, stderr: "inherit" })
    .outputSync();
  if (!done.success) {
    console.error(command, args.join(" "), "failed:", done.code);
    Deno.exit(1);
  }
  return decoder.decode(done.stdout).trim();
}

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

function inV8(wasm: Uint8Array, name: string, n: number): string {
  const out: Uint8Array[] = [];
  run(
    wasm,
    memoryHost({
      write: (bytes: Uint8Array) => out.push(bytes.slice()),
      error: (bytes: Uint8Array) => Deno.stderr.writeSync(bytes),
      args: ["bigint", name, String(n)],
    }),
  );
  return out.map((b) => decoder.decode(b)).join("").trim();
}

// A way to do the work: what gives the number it says and the milliseconds
// it took.
type Way = {
  name: string;
  version: string;
  time: (name: string, n: number) => [string, number];
};

// A way whose times are less those of a program that does nothing.
function started(
  name: string,
  version: string,
  f: (name: string, n: number) => string,
): Way {
  const [, start] = timed(() => f("none", 0));
  return {
    name,
    version,
    time: (name, n) => {
      const [said, t] = timed(() => f(name, n));
      return [said, Math.max(t - start, 0.01)];
    },
  };
}

// A script that times itself: it says the number, and then the least of
// the milliseconds of its runs.
function script(name: string, version: string, ...command: string[]): Way {
  const [program, ...args] = command;
  return {
    name,
    version,
    time: (name, n) => {
      const lines = output(program, ...args, name, String(n), String(RUNS))
        .split("\n");
      return [lines[0], Number(lines[1])];
    },
  };
}

const python = output(
  "uv",
  "run",
  "--no-project",
  "python",
  "-c",
  "import sys; print(sys.executable)",
);
const deno = "Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + ")";
// Ruby multiplies and divides large numbers by GMP if it was built with it.
const gmp = 'puts defined?(Integer::GMP_VERSION) ? "with GMP" : "without GMP"';

const WAYS: Way[] = [
  {
    name: "JS",
    version: deno,
    time: (name, n) => timed(() => work(name, n).toString()),
  },
  started("tsugi `--js`", deno, (name, n) => inV8(wasmJS, name, n)),
  started("tsugi in V8", deno, (name, n) => inV8(wasm, name, n)),
  started(
    "tsugi in wasmtime",
    output("wasmtime", "--version"),
    (name, n) => output("wasmtime", "run", built, name, String(n)),
  ),
  script("Python", output(python, "--version"), python, here + "bigint.py"),
  script(
    "Ruby",
    output("ruby", "--version") + ", " + output("ruby", "-e", gmp),
    "ruby",
    here + "bigint.rb",
  ),
];

const times = (t: number, js: number) =>
  (t / js).toFixed(t / js < 10 ? 1 : 0) + "x";

console.log("| Work | n | " + WAYS.map((way) => way.name).join(" | ") + " |");
console.log("| --- | ---: |" + " ---: |".repeat(WAYS.length));
for (const [name, n] of chosen) {
  const done = WAYS.map((way) => way.time(name, n));
  const [said, js] = done[0];
  done.forEach(([other], k) => {
    if (other !== said) {
      console.error(name, n + ":", WAYS[k].name, "says", other, "not", said);
      Deno.exit(1);
    }
  });
  const row = [name, n, ...done.map(([, t]) => times(t, js))];
  console.log("| " + row.join(" | ") + " |");
  if (Deno.args.includes("--ms")) {
    console.error(name, n, ...done.map(([, t]) => t.toFixed(3)));
  }
}
Deno.removeSync(built);

console.log();
const machine = Deno.build.os === "darwin"
  ? output("sysctl", "-n", "machdep.cpu.brand_string")
  : Deno.build.arch;
console.log("Measured on " + machine + " with:");
console.log();
for (const version of new Set(WAYS.map((way) => way.version))) {
  const names = WAYS.filter((way) => way.version === version)
    .map((way) => way.name);
  console.log("- " + names.join(", ") + ": " + version);
}
