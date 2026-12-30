// Times tsugi at general tasks against C, Swift, Go, Rust, JavaScript,
// Python, Ruby and Perl.
//
//   deno run --allow-read --allow-write --allow-run --allow-env general.ts
//   ... general.ts [--runs=N] [--ways=c,wasmtime,...] [TASK...]
//
// Each task is a program in general/ for each language, TASK.c,
// TASK.tsugi and so on, which makes its own input from a fixed generator
// and prints a small answer. Each is built, if it is built, into
// ../.build/general/, and run eleven ways:
//
//   c         TASK.c built by `clang -O2`
//   wasmtime  TASK.tsugi built by `bin/tsugi build`, in `wasmtime run`
//   v8        that wasm in this process, which is V8, with host/tsugi.js
//   native    that wasm made a program by tsugi-native, a project of its own,
//             and `cc`: the command that TSUGI_NATIVE names, or the one in a
//             checkout beside tsugi's. Without it this way is left out
//   swift     TASK.swift built by `swiftc -O`
//   go        TASK.go built by `go build`
//   rust      TASK.rs built by `rustc -C opt-level=3`, as `cargo build
//             --release` builds, with the standard library alone
//   js        TASK.js in `node`
//   python    TASK.py in CPython, the one `uv run --no-project python` is
//   ruby      TASK.rb in `ruby`, without YJIT, which is not on unasked
//   perl      TASK.pl in `perl`, with the modules Perl comes with alone
//
// Every way must print the very same bytes. Each is run a few times and
// the quickest counts, less the quickest of a program that does nothing,
// general/empty.*, in the same way: what starting a program costs, which
// is printed too. The table that is printed is Markdown: the first way's
// time, C's, and of each other way how many times that it took.
//
// A language is a `Way` below, and a task a name in TASKS and a file for
// each way; more of either is a few lines.

import { memoryHost, run } from "../host/tsugi.js";

// Each task, and what it is, which general.md tells at length.
const TASKS: [string, string][] = [
  ["fib", "`fib(38)`, by two calls for each: function calls"],
  ["nbody", "five bodies, 10^6 steps: float arithmetic, struct fields"],
  ["binarytrees", "trees of depth 16 made and thrown away: allocation"],
  ["sort", "10^6 integers of 32 bits sorted by the standard sort"],
  ["wordcount", "2 * 10^6 words joined, split and counted in a map"],
  ["json", "10^5 records written as JSON, read, walked, written again"],
  ["sieve", "primes below 5 * 10^7 by the sieve of Eratosthenes: loops"],
  ["spectralnorm", "a matrix of 1000 by 1000, ten steps: floats in arrays"],
  ["mandelbrot", "10^6 points, up to 50 steps of z * z + c: floats"],
  ["fannkuch", "every permutation of 10 numbers flipped: small arrays"],
  ["stringbuild", "10^6 numbers written as text into one string"],
  ["regex", "1 MB of words: three patterns counted, one replaced"],
];

const here = new URL(".", import.meta.url).pathname;
const sources = here + "general/";
const built = here + "../.build/general/";
Deno.mkdirSync(built, { recursive: true });

const decoder = new TextDecoder();

// What a command prints, or the program stops if it fails.
// What it writes to standard error goes to ours, or with `quiet` nowhere.
function output(command: string, args: string[], quiet = false): string {
  const stderr = quiet ? "null" : "inherit";
  const done = new Deno.Command(command, { args, stderr }).outputSync();
  if (!done.success) {
    console.error(command, args.join(" "), "failed:", done.code);
    Deno.exit(1);
  }
  return decoder.decode(done.stdout);
}

// A language, or a way to run one: what it builds a source into, if it
// builds it, and a function that runs what was built once and gives what
// it printed.
type Way = {
  name: string;
  extension: string;
  version: () => string;
  prepare: (task: string) => () => string;
};

const command = (cmd: string, ...args: string[]) => () => output(cmd, args);

// `out`, which `make` builds of `source` the first time it is asked for.
const builtOnce = new Map<string, string>();
function build(source: string, out: string, make: () => void): string {
  if (builtOnce.get(out) !== source) {
    make();
    builtOnce.set(out, source);
  }
  return out;
}

const firstLine = (text: string) => text.split("\n")[0].trim();

// The tsugi compiler: as bin/tsugi runs it, and the wasm it makes.
const tsugi = here + "../bin/tsugi";
const wasmOf = (task: string) =>
  build(sources + task + ".tsugi", built + task + ".wasm", () => {
    output(tsugi, ["build", sources + task + ".tsugi", built + task + ".wasm"]);
  });

// The program's heap begins as `bin/tsugi run` begins it: wasmtime's own
// is small, and a program that makes much waits while it grows.
const wasmtimeOptions = ["-O", "gc-heap-initial-size=1073741824"];

// tsugi-native, and which it is: the commit of its checkout.
const native = Deno.env.get("TSUGI_NATIVE") ??
  here + "../../tsugi-native/bin/tsugi-native";
const nativeVersion = () =>
  "tsugi-native " + firstLine(output("git", [
    "-C",
    native.slice(0, native.lastIndexOf("/")),
    "describe",
    "--always",
    "--dirty",
  ])) + ", " + firstLine(output(Deno.env.get("CC") ?? "cc", ["--version"]));

const python = firstLine(output("uv", [
  "run",
  "--no-project",
  "python",
  "-c",
  "import sys; print(sys.executable)",
]));

const WAYS: Way[] = [
  {
    name: "C",
    extension: "c",
    version: () => firstLine(output("clang", ["--version"])),
    prepare: (task) => {
      const out = built + task + "_c";
      const source = sources + task + ".c";
      build(source, out, () => output("clang", ["-O2", "-o", out, source]));
      return command(out);
    },
  },
  {
    name: "tsugi in wasmtime",
    extension: "tsugi",
    version: () =>
      firstLine(output(tsugi, ["--version"])) + ", " +
      firstLine(output("wasmtime", ["--version"])),
    prepare: (task) =>
      command("wasmtime", "run", ...wasmtimeOptions, wasmOf(task)),
  },
  {
    name: "tsugi in V8",
    extension: "tsugi",
    version: () =>
      "Deno " + Deno.version.deno + " (V8 " + Deno.version.v8 + ")",
    prepare: (task) => {
      const wasm = Deno.readFileSync(wasmOf(task));
      return () => {
        const out: Uint8Array[] = [];
        const status = run(
          wasm,
          memoryHost({
            write: (bytes: Uint8Array) => out.push(bytes.slice()),
            error: (bytes: Uint8Array) => Deno.stderr.writeSync(bytes),
            args: [task],
          }),
        );
        if (status !== 0) {
          console.error(task, "in V8 failed:", status);
          Deno.exit(1);
        }
        return out.map((b) => decoder.decode(b)).join("");
      };
    },
  },
  {
    name: "tsugi native",
    extension: "tsugi",
    version: nativeVersion,
    prepare: (task) => {
      const out = built + task + "_native";
      const wasm = wasmOf(task);
      build(wasm, out, () => output(native, [wasm, out]));
      return command(out);
    },
  },
  {
    name: "Swift",
    extension: "swift",
    version: () => firstLine(output("swiftc", ["--version"], true)),
    prepare: (task) => {
      const out = built + task + "_swift";
      const source = sources + task + ".swift";
      build(source, out, () => output("swiftc", ["-O", "-o", out, source]));
      return command(out);
    },
  },
  {
    name: "Go",
    extension: "go",
    version: () => firstLine(output("go", ["version"])),
    prepare: (task) => {
      const out = built + task + "_go";
      const source = sources + task + ".go";
      build(source, out, () => output("go", ["build", "-o", out, source]));
      return command(out);
    },
  },
  {
    name: "Rust",
    extension: "rs",
    version: () => firstLine(output("rustc", ["--version"])),
    prepare: (task) => {
      const out = built + task + "_rust";
      const source = sources + task + ".rs";
      build(source, out, () =>
        output("rustc", [
          "--edition=2024",
          "-C",
          "opt-level=3",
          "-o",
          out,
          source,
        ]));
      return command(out);
    },
  },
  {
    name: "JS",
    extension: "js",
    version: () => "Node " + firstLine(output("node", ["--version"])),
    prepare: (task) => command("node", sources + task + ".js"),
  },
  {
    name: "Python",
    extension: "py",
    version: () => firstLine(output(python, ["--version"])),
    // -P: json.py is named as the module it uses, and must not find itself.
    prepare: (task) => command(python, "-P", sources + task + ".py"),
  },
  {
    name: "Ruby",
    extension: "rb",
    version: () => firstLine(output("ruby", ["--version"])),
    prepare: (task) => command("ruby", sources + task + ".rb"),
  },
  {
    name: "Perl",
    extension: "pl",
    version: () => "Perl " + firstLine(output("perl", ["-e", 'print "$^V\n"'])),
    prepare: (task) => command("perl", sources + task + ".pl"),
  },
];

const there = (path: string) => {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
};
if (!there(native)) {
  console.error("no tsugi-native at", native + ": it is left out");
  WAYS.splice(WAYS.findIndex((w) => w.name === "tsugi native"), 1);
}

// The command line: how many runs, which ways and which tasks.
let runs = 5;
let ways = WAYS;
let tasks = TASKS;
const named: string[] = [];
for (const arg of Deno.args) {
  if (arg.startsWith("--runs=")) {
    runs = Number(arg.slice(7));
  } else if (arg.startsWith("--ways=")) {
    const names = arg.slice(7).toLowerCase().split(",");
    const key = (w: Way) => w.name.toLowerCase().split(" ").pop()!;
    ways = WAYS.filter((w) => names.includes(key(w)));
  } else {
    if (!TASKS.some(([name]) => name === arg)) {
      console.error("no task", arg + ":", TASKS.map(([n]) => n).join(" "));
      Deno.exit(2);
    }
    named.push(arg);
  }
}
if (named.length > 0) tasks = TASKS.filter(([name]) => named.includes(name));

// What `f` gives, and the least of the milliseconds it took. It is run once
// first and not timed: the first run of a program the system has not seen
// is checked by macOS, which takes a quarter of a second.
function timed(f: () => string): [string, number] {
  let said = f();
  let least = Infinity;
  for (let k = 0; k < runs; k++) {
    const start = performance.now();
    said = f();
    least = Math.min(least, performance.now() - start);
  }
  return [said, least];
}

const ms = (t: number) =>
  t >= 1000
    ? (t / 1000).toFixed(2) + " s"
    : t < 10
    ? t.toFixed(2) + " ms"
    : t.toFixed(0) + " ms";
const times = (t: number, c: number) =>
  (t / c).toFixed(t / c < 10 ? 1 : 0) + "x";

// A program that does nothing: what starting one costs.
const start = ways.map((way) => timed(way.prepare("empty"))[1]);

const head = ["Task", ...ways.map((way) => way.name)];
console.log("| " + head.join(" | ") + " |");
console.log("| --- |" + " ---: |".repeat(ways.length));
for (const [task] of tasks) {
  const said: string[] = [];
  const took: number[] = [];
  ways.forEach((way, k) => {
    const [out, t] = timed(way.prepare(task));
    said.push(out);
    took.push(Math.max(t - start[k], 0.01));
  });
  ways.forEach((way, k) => {
    if (said[k] !== said[0]) {
      console.error(task + ":", way.name, "says", JSON.stringify(said[k]));
      console.error("where", ways[0].name, "says", JSON.stringify(said[0]));
      Deno.exit(1);
    }
  });
  const row = [task];
  took.forEach((t, k) => row.push(k === 0 ? ms(t) : times(t, took[0])));
  console.log("| " + row.join(" | ") + " |");
}
console.log();
console.log(
  "Starting a program that does nothing: " +
    ways.map((way, k) => ms(start[k]) + " " + way.name).join(", ") + ".",
);
console.log();
const machine = Deno.build.os === "darwin"
  ? firstLine(output("sysctl", ["-n", "machdep.cpu.brand_string"]))
  : Deno.build.arch;
console.log("Measured on " + machine + " with:");
console.log();
const seen = new Set<string>();
for (const way of ways) {
  const v = way.version();
  if (!seen.has(v)) console.log("- " + way.name + ": " + v);
  seen.add(v);
}
