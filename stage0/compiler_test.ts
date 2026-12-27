// Tests of the compiler written in tsugi, in ../compiler. Each part of it is
// checked against the part of stage0 it is a translation of: that the two
// lexers give the same tokens, the two parsers the same syntax tree, the two
// checkers the same checked program, and the two emitters the same WAT, or
// the same error, for every tsugi source in the repository. Its assembler
// is checked against the one stage0 uses: that the two make the same wasm
// module of each program, byte for byte.

import { compileToWasm } from "./compile.ts";
import { read, root, tsugi } from "./agree.ts";
import { corelibTsugi, libraryTsugi, runtimeTsugi } from "./embed.ts";
import { lead, mine, part } from "./shard.ts";

// Every .tsugi file under `dir`, as a path from the root of the repository.
function sources(dir: string): string[] {
  const found: string[] = [];
  for (const entry of Deno.readDirSync(new URL(dir, root))) {
    if (entry.isDirectory) found.push(...sources(dir + entry.name + "/"));
    else if (entry.name.endsWith(".tsugi")) found.push(dir + entry.name);
  }
  return found.sort();
}

let compiled: Uint8Array | undefined = undefined;
function compiler(): Uint8Array {
  compiled ??= compileToWasm("compiler/main.tsugi", read);
  return compiled;
}

// The tests in compiler/tests/string have `String` literals in them, which
// stage0 does not read: bootstrap/test.sh runs those. So has the more of
// core in compiler/core, which only the compiler in tsugi has.
const files = [
  ...sources("compiler/").filter((f) =>
    !f.startsWith("compiler/tests/string/") && !f.startsWith("compiler/core/")
  ),
  ...sources("stage0/tests/"),
  "stage0/core.tsugi",
  "stage0/bigint.tsugi",
  "stage0/bigint_js.tsugi",
  "stage0/promise.tsugi",
  "stage0/promise_js.tsugi",
  "stage0/value_js.tsugi",
];

// Those with a BigInt, a Promise or a JavaScript module in them, which are
// built with `--js` too.
const forJs = files.filter((f) =>
  /^stage0\/tests\/(bigint|eval|async|promise|fetch|js)[^/]*(\/main)?\.tsugi$/
    .test(f)
);

// And the tests of libraries, which are built with `--lib` too.
const libs = files.filter((f) => /^stage0\/tests\/lib[^/]*\.tsugi$/.test(f));
// Those of libraries with a JavaScript file beside them, with both.
const beside = [
  ...libs.filter((f) => f.includes("/libjs")),
  "examples/mandelbrot/mandelbrot.tsugi",
];

// Has a process of its own check the files that `next` gives, one after
// another, until there are no more or one differs. They are processes and
// not workers of this one, as the WebAssembly of all the workers of a process
// waits for one lock of V8's: eight of them take longer than one.
async function checking(wasm: Uint8Array, next: () => string | undefined) {
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      "--no-check",
      "--allow-read",
      "--config",
      new URL("deno.json", import.meta.url).pathname,
      new URL("agree_child.ts", import.meta.url).pathname,
    ],
    stdin: "piped",
    stdout: "piped",
  }).spawn();
  const to = child.stdin.getWriter();
  const from = child.stdout.pipeThrough(new TextDecoderStream()).getReader();
  try {
    const size = new Uint8Array(4);
    new DataView(size.buffer).setUint32(0, wasm.length);
    await to.write(size);
    await to.write(wasm);
    for (let job = next(); job !== undefined; job = next()) {
      await to.write(new TextEncoder().encode(job + "\n"));
      let line = "";
      while (!line.endsWith("\n")) {
        const { value, done } = await from.read();
        if (done) throw new Error(job + ": the process that checks it ended");
        line += value;
      }
      const said = JSON.parse(line);
      if (said !== "") throw new Error(said);
    }
  } finally {
    await to.close().catch(() => {});
    await from.cancel();
    await child.status;
  }
}

// As many processes as there are processors share the files. They stop at
// the first that differs. A run that is one of several, as shard.ts has it,
// takes its part of them, and only the one that leads has the tests after
// this one.
const all = [
  ...files,
  ...forJs.map((file) => file + " --js"),
  ...libs.map((file) => file + " --lib"),
  ...beside.map((file) => file + " --lib --js"),
];
const jobs = all.filter((_, at) => mine(at));
const plain = jobs.filter((job) => job.endsWith(".tsugi")).length;
Deno.test(
  "compiler: agrees with stage0 on " + plain + " files, and on " +
    (jobs.length - plain) + " built with --js or --lib" + part,
  async () => {
    if (forJs.length < 2) throw new Error("no programs with a BigInt");
    if (beside.length < 2) throw new Error("no libraries");
    const wasm = compiler();
    let at = 0;
    let wrong: unknown = undefined;
    const next = () => wrong === undefined ? jobs[at++] : undefined;
    await Promise.all(
      Array.from(
        { length: navigator.hardwareConcurrency },
        () => checking(wasm, next).catch((e) => wrong ??= e),
      ),
    );
    if (wrong !== undefined) throw wrong;
  },
);

// The compiler that stage0 made builds the compiler, and what it built
// builds the compiler again: the two must be the same module.
Deno.test({ name: "compiler: builds itself", ignore: !lead }, () => {
  const build = ["build", "compiler/main.tsugi", "out.wasm"];
  const second = tsugi(compiler(), build).file;
  if (second === undefined) throw new Error("no module written");
  const third = tsugi(second, build).file;
  if (third === undefined) throw new Error("no module written the second time");
  if (
    second.length !== third.length || second.some((b, i) => b !== third[i])
  ) {
    throw new Error("the compiler does not build itself into itself");
  }
});

// The text the compiler carries inside itself is written by `deno task
// embed`, which has to be run again when what it is made from changes.
Deno.test({
  name: "compiler: the embedded files are up to date",
  ignore: !lead,
}, () => {
  for (
    const [name, text] of [
      ["runtime.tsugi", runtimeTsugi()],
      ["corelib.tsugi", corelibTsugi()],
      ["library.tsugi", libraryTsugi()],
    ]
  ) {
    if (read("compiler/" + name) !== text) {
      throw new Error("compiler/" + name + " is stale: run `deno task embed`");
    }
  }
});

// bootstrap/tsugi.wasm is a compiler built some time ago, kept so that the
// compiler can be built without stage0. It need not be the newest, but it
// must still build today's compiler, and that one must build itself into
// what stage0 makes of it. `deno task bootstrap` writes it anew.
Deno.test({
  name: "compiler: the bootstrap module builds the compiler",
  ignore: !lead,
}, () => {
  const build = ["build", "compiler/main.tsugi", "out.wasm"];
  const kept = Deno.readFileSync(new URL("bootstrap/tsugi.wasm", root));
  const first = tsugi(kept, build);
  if (first.file === undefined) {
    throw new Error("the bootstrap module cannot build: " + first.err);
  }
  const second = tsugi(first.file, build).file;
  const want = compiler();
  if (
    second === undefined || second.length !== want.length ||
    second.some((b, i) => b !== want[i])
  ) {
    throw new Error("built from the bootstrap module, the compiler differs");
  }
});
