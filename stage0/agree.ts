// Checks each part of the compiler written in tsugi against the part of
// stage0 it is a translation of, on one file: compiler_test.ts has every
// file checked, by as many workers as there are processors.

import { CompileError, type Program } from "./ast.ts";
import { assemble } from "./assemble.ts";
import { check } from "./check.ts";
import { compileLibrary, errno, formatError, load, run } from "./compile.ts";
import { dump, dumpInfo } from "./dump.ts";
import { emit } from "./emit.ts";
import { way } from "./glue.ts";
import { lex, type TokKind } from "./lexer.ts";
import { parse } from "./parser.ts";

export const root = new URL("../", import.meta.url);

export function read(path: string): string | undefined {
  try {
    return Deno.readTextFileSync(new URL(path, root));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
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

// What a command printed, how it ended, and the last file it wrote.
type Result = {
  out: string;
  err: string;
  status: number;
  file?: Uint8Array;
  files: Map<string, Uint8Array>;
};

// Runs the compiled compiler with `args`, reading files from the repository.
export function tsugi(wasm: Uint8Array, args: string[]): Result {
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  let file: Uint8Array | undefined = undefined;
  const files = new Map<string, Uint8Array>();
  const status = run(wasm, {
    write: (bytes) => out.push(bytes.slice()),
    error: (bytes) => err.push(bytes.slice()),
    // Nothing is written to disk: the file is kept here.
    writeFile: (path, data) => {
      file = data.slice();
      files.set(path, file);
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
  return { out: text(out), err: text(err), status, file, files };
}

// What stage0 makes of something, or the error it stops with.
type Made<T> = { value: T } | { error: string };

function made<T>(file: string, make: () => T): Made<T> {
  try {
    return { value: make() };
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    return { error: formatError(file, e) + "\n" };
  }
}

// Has the compiler do `command` on `file`, which prints what stage0 made of
// it, or stops with the same error.
function says(
  wasm: Uint8Array,
  command: string,
  file: string,
  want: Made<string>,
) {
  const out = "value" in want ? want.value : "";
  const err = "value" in want ? "" : want.error;
  const status = "value" in want ? 0 : 1;
  const got = tsugi(wasm, [command, file]);
  if (got.out === out && got.err === err && got.status === status) return;
  const a = (out + err).split("\n");
  const b = (got.out + got.err).split("\n");
  const at = a.findIndex((line, n) => line !== b[n]);
  throw new Error(
    file + ": line " + (at + 1) + " of `tsugi " + command + "` differs\n" +
      "stage0: " + a[at] + "\ntsugi:  " + b[at] + "\nstatus " + status +
      " and " + got.status,
  );
}

// Has it build `file`, which writes the module that stage0 makes of it, byte
// for byte, or stops with the same error and writes none.
function builds(
  wasm: Uint8Array,
  file: string,
  how: string | undefined,
  want: Made<Uint8Array>,
) {
  const flags = how === undefined ? [] : [how];
  const got = tsugi(wasm, ["build", ...flags, file, "out.wasm"]);
  const name = file + (how === undefined ? "" : ", built with " + how);
  const error = "value" in want ? "" : want.error;
  if (got.err !== error || got.status !== ("value" in want ? 0 : 1)) {
    throw new Error(
      name + ": stage0 says `" + error + "`, tsugi `" + got.err +
        "`, with status " + got.status,
    );
  }
  if (!("value" in want)) {
    if (got.file === undefined) return;
    throw new Error(name + ": a module was written despite the error");
  }
  const module = got.file;
  if (module === undefined) throw new Error(name + ": no module written");
  const at = want.value.findIndex((b, i) => b !== module[i]);
  if (at >= 0 || want.value.length !== module.length) {
    throw new Error(
      name + ": the modules differ at byte " +
        (at >= 0 ? at : want.value.length) + ", and are " +
        want.value.length + " and " + module.length + " bytes long",
    );
  }
}

// The lexer, the parser, the checker, the emitter and the assembler of the
// compiler `wasm` against stage0's, on `file`. stage0 loads and checks the
// file once for all of them.
export function agree(wasm: Uint8Array, file: string) {
  says(wasm, "tokens", file, made(file, () => tokens(file)));
  says(wasm, "tree", file, made(file, () => tree(file)));
  let typed: Made<string> | undefined = undefined;
  const wat = made(file, () => {
    const program: Program = load(file, read);
    const info = check(program);
    typed = { value: dump(program) + dumpInfo(info) };
    return emit(program, info);
  });
  says(wasm, "typed", file, typed ?? wat);
  says(wasm, "wat", file, wat);
  builds(
    wasm,
    file,
    undefined,
    "value" in wat ? made(file, () => assemble(wat.value)) : wat,
  );
}

// The same of what both build of `file` for a JavaScript engine.
export function agreeJs(wasm: Uint8Array, file: string) {
  const want = made(file, () => {
    const program = load(file, read, { js: true });
    return assemble(emit(program, check(program)));
  });
  builds(wasm, file, "--js", want);
  if (!("value" in want) || !file.includes("bigint")) return;
  if (!new TextDecoder("latin1").decode(want.value).includes("bigint")) {
    throw new Error(file + ": nothing of the host's BigInt is asked for");
  }
}

// And of what both build of it as a library.
export function agreeLib(wasm: Uint8Array, file: string) {
  const want = made(file, () => {
    const program = load(file, read, { lib: true });
    return assemble(emit(program, check(program)));
  });
  builds(wasm, file, "--lib", want);
}

// And of what both write of it with `--lib --js`: the module, the JavaScript
// beside it and the types.
export function agreeBoth(wasm: Uint8Array, file: string) {
  const from = way(file, "out", "");
  const want = made(file, () => compileLibrary(file, read, "out", {}, from));
  const got = tsugi(wasm, ["build", "--lib", "--js", file, "out.wasm"]);
  const name = file + ", built with --lib --js";
  if (!("value" in want)) {
    if (got.err === want.error && got.status === 1 && got.files.size === 0) {
      return;
    }
    throw new Error(
      name + ": stage0 says `" + want.error + "`, tsugi `" +
        got.err + "`, with status " + got.status,
    );
  }
  const { js, types } = want.value;
  const text = new TextEncoder();
  const all = {
    "out.wasm": want.value.wasm,
    "out.js": text.encode(js),
    "out.d.ts": text.encode(types),
  };
  for (const [path, bytes] of Object.entries(all)) {
    const its = got.files.get(path);
    if (
      its === undefined || its.length !== bytes.length ||
      its.some((b, i) => b !== bytes[i])
    ) {
      throw new Error(
        name + ": " + path + " differs, or is not written: `" +
          got.err + "`",
      );
    }
  }
}
