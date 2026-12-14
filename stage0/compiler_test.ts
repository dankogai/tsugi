// Tests of the compiler written in tsugi, in ../compiler. Each part of it is
// checked against the part of stage0 it is a translation of: that the two
// lexers give the same tokens, the two parsers the same syntax tree, the two
// checkers the same checked program, and the two emitters the same WAT, or
// the same error, for every tsugi source in the repository. Its assembler
// is checked against the one stage0 uses: that the two make the same wasm
// module of each program, byte for byte.

import { CompileError } from "./ast.ts";
import { check } from "./check.ts";
import {
  compileToWasm,
  compileToWat,
  errno,
  formatError,
  load,
  run,
} from "./compile.ts";
import { dump, dumpInfo } from "./dump.ts";
import { corelibTsugi, libraryTsugi, runtimeTsugi } from "./embed.ts";
import { lex, type TokKind } from "./lexer.ts";
import { parse } from "./parser.ts";

const root = new URL("../", import.meta.url);

function read(path: string): string | undefined {
  try {
    return Deno.readTextFileSync(new URL(path, root));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
}

// Every .tsugi file under `dir`, as a path from the root of the repository.
function sources(dir: string): string[] {
  const found: string[] = [];
  for (const entry of Deno.readDirSync(new URL(dir, root))) {
    if (entry.isDirectory) found.push(...sources(dir + entry.name + "/"));
    else if (entry.name.endsWith(".tsugi")) found.push(dir + entry.name);
  }
  return found.sort();
}

const KINDS: Record<TokKind, string> = {
  int: "intLit",
  big: "bigLit",
  float: "floatLit",
  str: "strLit",
  regexp: "regexpLit",
  lower: "lower",
  upper: "upper",
  kw: "kw",
  op: "op",
  eof: "eof",
};

// What `tsugi tokens FILE` should print, going by stage0.
function tokens(file: string): string {
  return lex(read(file)!, file).map((t) => {
    const text = t.k === "str"
      ? [...t.text].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
      : t.text;
    const fix = t.fix === undefined ? "" : " " + t.fix;
    return t.pos.line + ":" + t.pos.col + " " + KINDS[t.k] + " " + text + fix +
      "\n";
  }).join("");
}

// And `tsugi tree FILE`.
function tree(file: string): string {
  return dump(parse(lex(read(file)!, file), ""));
}

// And `tsugi check FILE`, which takes the file as the main one of a program.
function checked(file: string): string {
  const program = load(file, read);
  const info = check(program);
  return dump(program) + dumpInfo(info);
}

// And `tsugi wat FILE`.
function wat(file: string): string {
  return compileToWat(file, read);
}

// What a command printed, how it ended, and the last file it wrote.
type Result = {
  out: string;
  err: string;
  status: number;
  file?: Uint8Array;
};

// What a command should print, and to where, when `show` is what stage0
// makes of the file.
function expected(file: string, show: (file: string) => string): Result {
  try {
    return { out: show(file), err: "", status: 0 };
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    return { out: "", err: formatError(file, e) + "\n", status: 1 };
  }
}

// Runs the compiled compiler with `args`, reading files from the repository.
function tsugi(wasm: Uint8Array, args: string[]): Result {
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  let file: Uint8Array | undefined = undefined;
  const status = run(wasm, {
    write: (bytes) => out.push(bytes.slice()),
    error: (bytes) => err.push(bytes.slice()),
    // Nothing is written to disk: the file is kept here.
    writeFile: (_path, data) => {
      file = data.slice();
      return 0;
    },
    makeDirectory: () => 0,
    args: ["tsugi", ...args],
    stdin: () => 0,
    readFile: (path) => {
      try {
        return Deno.readFileSync(new URL(path, root));
      } catch (e) {
        return errno(e);
      }
    },
  });
  const text = (chunks: Uint8Array[]) =>
    chunks.map((c) => new TextDecoder().decode(c)).join("");
  return { out: text(out), err: text(err), status, file };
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

// Runs `command` on every file and compares it with what stage0 says.
function agree(command: string, show: (file: string) => string) {
  for (const file of files) {
    const want = expected(file, show);
    const got = tsugi(compiler(), [command, file]);
    if (
      got.out !== want.out || got.err !== want.err ||
      got.status !== want.status
    ) {
      const a = (want.out + want.err).split("\n");
      const b = (got.out + got.err).split("\n");
      const at = a.findIndex((line, n) => line !== b[n]);
      throw new Error(
        file + ": line " + (at + 1) + " of the output differs\nstage0: " +
          a[at] + "\ntsugi:  " + b[at] + "\nstatus " + want.status + " and " +
          got.status,
      );
    }
  }
}

Deno.test(
  "compiler: lexer agrees with stage0 on " + files.length + " files",
  () => agree("tokens", tokens),
);

Deno.test(
  "compiler: parser agrees with stage0 on " + files.length + " files",
  () => agree("tree", tree),
);

Deno.test(
  "compiler: checker agrees with stage0 on " + files.length + " files",
  () => agree("check", checked),
);

Deno.test(
  "compiler: emitter agrees with stage0 on " + files.length + " files",
  () => agree("wat", wat),
);

// `tsugi build FILE` writes the module that stage0 makes of the file, or
// stops with the error that stage0 does.
Deno.test(
  "compiler: assembler agrees with stage0 on " + files.length + " files",
  () => {
    for (const file of files) {
      let want: Uint8Array | undefined = undefined;
      let error = "";
      try {
        want = compileToWasm(file, read);
      } catch (e) {
        if (!(e instanceof CompileError)) throw e;
        error = formatError(file, e) + "\n";
      }
      const got = tsugi(compiler(), ["build", file, "out.wasm"]);
      if (got.err !== error || got.status !== (want === undefined ? 1 : 0)) {
        throw new Error(
          file + ": stage0 says `" + error + "`, tsugi `" + got.err +
            "`, with status " + got.status,
        );
      }
      if (want === undefined) {
        if (got.file !== undefined) {
          throw new Error(file + ": a module was written despite the error");
        }
        continue;
      }
      const made = got.file;
      if (made === undefined) throw new Error(file + ": no module written");
      const at = want.findIndex((b, i) => b !== made[i]);
      if (at >= 0 || want.length !== made.length) {
        throw new Error(
          file + ": the modules differ at byte " +
            (at >= 0 ? at : want.length) + ", and are " + want.length +
            " and " + made.length + " bytes long",
        );
      }
    }
  },
);

// `tsugi build --js FILE` writes the module that stage0 makes of the file
// for a JavaScript engine: of the programs with a BigInt or a Promise in
// them, and of those that use a JavaScript module, or stops with the
// error that stage0 does.
Deno.test("compiler: agrees with stage0 on programs built with --js", () => {
  const big = files.filter((f) =>
    /^stage0\/tests\/(bigint|eval|async|promise|fetch|js)[^/]*(\/main)?\.tsugi$/
      .test(f)
  );
  if (big.length < 2) throw new Error("no programs with a BigInt");
  for (const file of big) {
    const got = tsugi(compiler(), ["build", "--js", file, "out.wasm"]);
    let want: Uint8Array;
    try {
      want = compileToWasm(file, read, { js: true });
    } catch (e) {
      if (!(e instanceof CompileError)) throw e;
      const error = formatError(file, e) + "\n";
      if (got.err !== error || got.status !== 1 || got.file !== undefined) {
        throw new Error(
          file + ": built with --js, stage0 says `" + error + "`, tsugi `" +
            got.err + "`",
        );
      }
      continue;
    }
    const made = got.file;
    if (made === undefined) throw new Error(file + ": no module written");
    if (want.length !== made.length || want.some((b, i) => b !== made[i])) {
      throw new Error(file + ": the modules built with --js differ");
    }
    const text = new TextDecoder("latin1").decode(want);
    if (file.includes("bigint") && !text.includes("bigint")) {
      throw new Error(file + ": nothing of the host's BigInt is asked for");
    }
  }
});

// The compiler that stage0 made builds the compiler, and what it built
// builds the compiler again: the two must be the same module.
Deno.test("compiler: builds itself", () => {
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
Deno.test("compiler: the embedded files are up to date", () => {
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
Deno.test("compiler: the bootstrap module builds the compiler", () => {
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
