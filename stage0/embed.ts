// Writes the three files of ../compiler that hold text the compiler carries
// inside itself, as tsugi literals, line for line:
//
//   runtime.tsugi  the runtime prelude, the WAT of runtime.ts, and the
//                  JavaScript of glue.ts, from ../host
//   corelib.tsugi  the sources of core.tsugi, bigint.tsugi,
//                  bigint_js.tsugi, promise.tsugi, promise_js.tsugi and
//                  value_js.tsugi, and of ../compiler/core, the more of
//                  core that only the compiler in tsugi has
//   library.tsugi  the sources of the eval library
//
// Run it with `deno task embed` after changing runtime.ts, one of those
// files or a file of the eval library.

import { glueText } from "./glue.ts";
import {
  RUNTIME_FUNCS,
  RUNTIME_JS_FUNCS,
  RUNTIME_JS_IMPORTS,
  RUNTIME_LIB_FUNCS,
  RUNTIME_RUN_FUNCS,
  RUNTIME_TYPES,
} from "./runtime.ts";

const WIDTH = 80;

// One line of text as it is written in a `'''` literal: in pieces, each
// but the last ending in a backslash that joins it to the next, if it is too
// long for one line of source. Only printable ASCII is written as it is, and
// `'` is escaped, so that the literal does not end too soon.
function literal(line: string): string[] {
  const units: string[] = [];
  for (const b of new TextEncoder().encode(line)) {
    const ch = String.fromCharCode(b);
    units.push(
      ch === "\\" || ch === "'"
        ? "\\" + ch
        : b < 32 || b > 126
        ? "\\x" + b.toString(16).padStart(2, "0")
        : ch,
    );
  }
  const room = WIDTH - 1;
  const pieces: string[] = [];
  let piece = "";
  for (const u of units) {
    // An escape is not cut in two.
    if (piece.length + u.length > room) {
      pieces.push(piece + "\\");
      piece = "";
    }
    piece += u;
  }
  pieces.push(piece);
  return pieces;
}

// The text as one literal, which WebAssembly keeps as one segment of data.
// `exported`: for the files that use the module to read.
function lines(name: string, text: string, exported = true): string {
  return (exported ? "export let " : "let ") + name + " = '''\\\n" +
    text.split("\n").flatMap(literal).join("\n") + "'''\n";
}

export function runtimeTsugi(): string {
  return "// The WAT that every tsugi module starts with.\n" +
    "//\n" +
    "// This file is made from stage0/runtime.ts by `deno task embed`, and\n" +
    "// that is where it is explained. Change it there.\n\n" +
    lines("types", RUNTIME_TYPES) + "\n" + lines("funcs", RUNTIME_FUNCS) +
    "\n" + lines("runFuncs", RUNTIME_RUN_FUNCS) + "\n" +
    lines("libFuncs", RUNTIME_LIB_FUNCS) + "\n" +
    lines("jsImports", RUNTIME_JS_IMPORTS) + "\n" +
    lines("jsFuncs", RUNTIME_JS_FUNCS) + "\n" +
    "// The parts of the JavaScript beside a library: see stage0/glue.ts.\n" +
    lines("glue", glueText());
}

export function corelibTsugi(): string {
  const read = (name: string) =>
    Deno.readTextFileSync(new URL(name, import.meta.url));
  return "// The source of `core`, the module that is part of every program,\n" +
    "// of the two files either of which is its BigInt, of the two either\n" +
    "// of which is its Promise, and of what a program built for a\n" +
    "// JavaScript engine has besides; and of `Sys`, which only this\n" +
    "// compiler has.\n" +
    "//\n" +
    "// This file is made from core.tsugi, bigint.tsugi, bigint_js.tsugi,\n" +
    "// promise.tsugi, promise_js.tsugi and value_js.tsugi of stage0, and\n" +
    "// sys.tsugi, sys_wasi.tsugi and sys_js.tsugi of compiler/core, by\n" +
    "// `deno task embed`. Change them there.\n\n" +
    lines("source", read("core.tsugi")) + "\n" +
    lines("bigint", read("bigint.tsugi")) + "\n" +
    lines("bigintJS", read("bigint_js.tsugi")) + "\n" +
    lines("promise", read("promise.tsugi")) + "\n" +
    lines("promiseJS", read("promise_js.tsugi")) + "\n" +
    lines("valueJS", read("value_js.tsugi")) + "\n" +
    lines("sys", read("../compiler/core/sys.tsugi")) + "\n" +
    lines("sysWASI", read("../compiler/core/sys_wasi.tsugi")) + "\n" +
    lines("sysJS", read("../compiler/core/sys_js.tsugi"));
}

// The sources of the eval library, which the compiler hands a program that
// uses it: its own front end, the interpreter and more of core.
const LIBRARY = [
  "ast",
  "lexer",
  "awaits",
  "keeps",
  "parser",
  "check",
  "interp",
  "world",
  "value",
  "inner",
  "remote",
  "sha256",
];

export function libraryTsugi(): string {
  const read = (name: string) =>
    Deno.readTextFileSync(
      new URL("../compiler/" + name + ".tsugi", import.meta.url),
    );
  return "// The sources of the eval library, by module.\n" +
    "//\n" +
    "// This file is made from the files of the same names by `deno task\n" +
    "// embed`. Change them there.\n\n" +
    LIBRARY.map((name) => lines(name + "Source", read(name), false)).join(
      "\n",
    ) +
    "\nexport let source(name:Bytes):Bytes {\n" +
    LIBRARY.map((name) =>
      "  if name == '" + name + "' { return " + name + "Source }\n"
    ).join("") +
    "  ''\n}\n";
}

if (import.meta.main) {
  const write = (name: string, text: string) =>
    Deno.writeTextFileSync(
      new URL("../compiler/" + name, import.meta.url),
      text,
    );
  write("runtime.tsugi", runtimeTsugi());
  write("corelib.tsugi", corelibTsugi());
  write("library.tsugi", libraryTsugi());
}
