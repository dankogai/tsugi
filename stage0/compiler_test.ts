// Tests of the compiler written in tsugi, in ../compiler. Each part of it is
// checked against the part of stage0 it is a translation of: that the two
// lexers give the same tokens, the two parsers the same syntax tree, the two
// checkers the same checked program, and the two emitters the same WAT, or
// the same error, for every tsugi source in the repository.

import { CompileError } from "./ast.ts";
import { check } from "./check.ts";
import {
  compileToWasm,
  compileToWat,
  formatError,
  load,
  run,
} from "./compile.ts";
import { dump, dumpInfo } from "./dump.ts";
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
  int: "IntLit",
  float: "FloatLit",
  str: "StrLit",
  lower: "Lower",
  upper: "Upper",
  kw: "Kw",
  op: "Op",
  eof: "Eof",
};

// What `tsugi tokens FILE` should print, going by stage0.
function tokens(file: string): string {
  return lex(read(file)!, file).map((t) => {
    const text = t.k === "str"
      ? [...t.text].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
      : t.text;
    return t.pos.line + ":" + t.pos.col + " " + KINDS[t.k] + " " + text + "\n";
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

type Result = { out: string; err: string; status: number };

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
  const status = run(wasm, {
    write: (bytes) => out.push(bytes.slice()),
    error: (bytes) => err.push(bytes.slice()),
    writeFile: () => false,
    args: ["tsugi", ...args],
    stdin: () => 0,
    readFile: (path) => {
      // The compiler looks for core.tsugi where it is run.
      if (path === "core.tsugi") path = "stage0/core.tsugi";
      try {
        return Deno.readFileSync(new URL(path, root));
      } catch (_) {
        return undefined;
      }
    },
  });
  const text = (chunks: Uint8Array[]) =>
    chunks.map((c) => new TextDecoder().decode(c)).join("");
  return { out: text(out), err: text(err), status };
}

let compiled: Uint8Array | undefined = undefined;
function compiler(): Uint8Array {
  compiled ??= compileToWasm("compiler/main.tsugi", read);
  return compiled;
}

const files = [
  ...sources("compiler/"),
  ...sources("stage0/tests/"),
  "stage0/core.tsugi",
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
