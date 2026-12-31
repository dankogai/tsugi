import { print } from "watr";
import { assemble } from "./assemble.ts";
import {
  CompileError,
  fail,
  type Import,
  isURL,
  moduleAt,
  moduleFile,
  modulePath,
  type Program,
} from "./ast.ts";
import { sha256 } from "./sha256.ts";
import { gatherTop } from "./awaits.ts";
import { check } from "./check.ts";
import { emit } from "./emit.ts";
import { glue } from "./glue.ts";
import { lex, type Tok } from "./lexer.ts";
import { declarations, type Operators, parse } from "./parser.ts";

// core.tsugi sits next to the compiler and is part of every program.
let core: string | undefined = undefined;
function coreSource(): string {
  if (core === undefined) {
    core = Deno.readTextFileSync(new URL("./core.tsugi", import.meta.url));
  }
  return core;
}

// What a BigInt is made of is more of core, in one of two files:
// bigint.tsugi, where the arithmetic is tsugi's own, and bigint_js.tsugi,
// where it is the JavaScript engine's, for a program built with `js`.
const bigints = new Map<string, string>();
function bigintSource(js: boolean, file?: string): string {
  const name = file ?? (js ? "bigint_js.tsugi" : "bigint.tsugi");
  if (!bigints.has(name)) {
    bigints.set(name, Deno.readTextFileSync(new URL(name, import.meta.url)));
  }
  return bigints.get(name)!;
}

// The tokens of the files of core, which are the same for every program
// that one run of stage0 compiles, as the tests compile them by the
// thousand: each file is read into tokens once. The parser changes no
// token, but puts more among them, where a type derives its extensions: so
// it is given an array of its own each time. The syntax tree it makes is
// not kept so, as the checker writes in it.
const coreLexed = new Map<string, Tok[]>();
function coreTokens(file: string, src: string): Tok[] {
  let toks = coreLexed.get(file);
  if (toks === undefined) {
    toks = lex(src, file);
    coreLexed.set(file, toks);
  }
  return toks.slice();
}

// How a program is built. `js`: for a JavaScript engine, whose BigInt is
// then the program's.
// `write`: how `tsugi.lock` is written, when it has more to say.
export type Options = {
  js?: boolean;
  lib?: boolean;
  write?: (path: string, text: string) => void;
};

// The eval library: the compiler's own lexer, parser and checker, and an
// interpreter, in ../compiler. Its modules have hidden names, `eval%ast` for
// `ast`, so that they meet none of a program's own; `world.tsugi` and
// `value.tsugi` are more of `core`, with `World`, `Value`, `eval` and
// `global`. A program has it when one of its files names one of the last
// three. `inner.tsugi` is what the program of a World has in their place.
const LIBRARY = [
  "ast",
  "lexer",
  "awaits",
  "keeps",
  "parser",
  "check",
  "interp",
  "corelib",
  "remote",
  "sha256",
];

function librarySource(name: string): string {
  return Deno.readTextFileSync(
    new URL("../compiler/" + name + ".tsugi", import.meta.url),
  );
}

// Text as a literal holds it: a UTF-16 unit for each byte of its UTF-8.
function byteString(text: string): string {
  let out = "";
  for (const b of new TextEncoder().encode(text)) {
    out += String.fromCharCode(b);
  }
  return out;
}

// Whether a file names what the eval library has: `World`, `eval` or
// `global`, where it is not a field or a method (after a dot), a function of
// a type's, as `JSValue::eval` is but `STD::eval` is not, a label or a
// parameter (before a colon), a variable being declared, or something the
// file declares itself.
function wantsLibrary(toks: Tok[], parsed: Program): boolean {
  const own = [
    ...parsed.types.map((d) => d.short),
    ...parsed.fns.map((d) => d.short),
    ...parsed.globals.map((d) => d.short),
  ];
  return toks.some((t, i) =>
    (t.k === "upper" ? t.text === "World" : t.k === "lower" &&
      (t.text === "eval" || t.text === "global")) &&
    !own.includes(t.text) &&
    (i === 0 || ![".", "let", "var"].includes(toks[i - 1].text)) &&
    (i < 2 || toks[i - 1].text !== "::" || toks[i - 2].text === "STD") &&
    toks[i + 1]?.text !== ":"
  );
}

// The module that the `use` at `toks[j]` names, in a file of the module
// `mod`, if there is one there and it is well written: as the parser has
// it, for what is wanted of a module before its user is parsed.
function usedAt(toks: Tok[], j: number, mod: string): string | undefined {
  if (toks[j].k !== "kw") return undefined;
  if (toks[j].text !== "use") return undefined;
  const name = toks[j + 1];
  if (name.text === "{" && name.k === "op") {
    // `use { a, b } from 'path'`.
    let k = j + 2;
    while (toks[k].k !== "eof" && toks[k].text !== "}") k++;
    const path = toks[k + 2];
    if (toks[k].k === "eof" || path === undefined || path.k !== "str") {
      return undefined;
    }
    if (toks[k + 1].k !== "lower" || toks[k + 1].text !== "from") {
      return undefined;
    }
    const found = modulePath(path.text);
    return found.path === undefined ? undefined : moduleAt(mod, found.path);
  }
  if (name.k !== "lower") return undefined;
  const from = toks[j + 2];
  const path = toks[j + 3];
  if (
    from === undefined || path === undefined || from.k !== "lower" ||
    from.text !== "from" || from.pos.line !== name.pos.line
  ) {
    return moduleAt(mod, name.text);
  }
  if (path.k !== "str") return undefined;
  const found = modulePath(path.text);
  return found.path === undefined ? undefined : moduleAt(mod, found.path);
}

// How the compiler gets at source files; undefined means there is none.
export type Read = (path: string) => string | undefined;

// Parses the file at `path` and every module it imports, directly or not.
// `use name` means the file `name.tsugi` next to the file that says so,
// and `use name from './a/b.tsugi'` the file there from it.
export function load(path: string, read: Read, options: Options = {}): Program {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  // What the main file would be as a module, which it cannot be.
  const root = moduleAt(
    "",
    "./" + path.slice(dir.length).replace(/\.tsugi$/, ""),
  );
  const program: Program = {
    types: [],
    aliases: [],
    fns: [],
    globals: [],
    traits: [],
    impls: [],
    imports: [],
    joins: [],
  };
  const loaded: string[] = [];
  let library = false;

  // `tsugi.lock`, beside the main file: the SHA-256 of each module used by
  // its URL, as it was when it was first compiled. A line is the hash, two
  // spaces and the URL.
  const lockFile = dir + "tsugi.lock";
  let lock: Map<string, string> | undefined = undefined;
  let added = false;
  function locked(): Map<string, string> {
    if (lock !== undefined) return lock;
    lock = new Map();
    const lines = (read(lockFile) ?? "").split("\n");
    for (let n = 0; n < lines.length; n++) {
      if (lines[n] === "") continue;
      const found = /^([0-9a-f]{64})  ([^ ]+)$/.exec(lines[n]);
      if (found === null) {
        fail(
          { line: n + 1, col: 1, file: lockFile },
          "expected a SHA-256, two spaces and the URL it is of",
        );
      }
      lock.set(found[2], found[1]);
    }
    return lock;
  }
  // The module `imp`, used by its URL, is what the lock says it is, or is
  // new to it.
  function pin(imp: Import, text: string) {
    const url = imp.id + ".tsugi";
    const hash = sha256(new TextEncoder().encode(text));
    const known = locked().get(url);
    if (known === undefined) {
      locked().set(url, hash);
      added = true;
    } else if (known !== hash) {
      fail(
        imp.pos,
        "`" + url + "` is not what `tsugi.lock` says it is: to take it as " +
          "it is now, remove its line there",
      );
    }
  }

  // `hidden`: a file of the eval library, whose modules are its own.
  // The tokens of each file read, by its path.
  const lexed = new Map<string, Tok[]>();
  function tokens(file: string, src: string): Tok[] {
    if (!lexed.has(file)) lexed.set(file, lex(src, file));
    return lexed.get(file)!;
  }

  function add(file: string, mod: string, src: string, hidden = false) {
    // What the compiler carries is not a file of the program's, though
    // one of those may have its name.
    const toks = mod === "core" && !hidden
      ? coreTokens(file, src)
      : hidden
      ? lex(src, file)
      : tokens(file, src);
    // The operators that the modules it uses declare, which it may use.
    const imported: Operators[] = [];
    for (let j = 0; j + 1 < toks.length && !hidden; j++) {
      const id = usedAt(toks, j, mod);
      if (id === undefined) continue;
      const target = moduleFile(dir, id);
      const text = read(target);
      if (text !== undefined) {
        imported.push(declarations(tokens(target, text)));
      }
    }
    const parsed = parse(toks, mod, hidden, imported);
    if (!hidden && mod !== "core" && wantsLibrary(toks, parsed)) {
      library = true;
    }
    program.types.push(...parsed.types);
    program.aliases.push(...parsed.aliases);
    program.fns.push(...parsed.fns);
    program.traits.push(...parsed.traits);
    program.impls.push(...parsed.impls);
    program.joins.push(...parsed.joins);
    for (const imp of parsed.imports) {
      if (imp.id === "core") {
        fail(imp.pos, "`core` is the compiler's own module");
      }
      if (imp.id === root) {
        fail(imp.pos, "cannot use `" + imp.name + "`: it is the main file");
      }
      if (hidden) {
        const name = "eval%" + imp.name;
        if (loaded.includes(name)) continue;
        loaded.push(name);
        if (!LIBRARY.includes(imp.name)) {
          fail(imp.pos, "the eval library has no `" + imp.name + "`");
        }
        if (imp.name === "corelib") {
          // The source of core, which the library parses, and of what a
          // World has of the library: a module of two literals, made here
          // rather than read. The BigInt of a World is tsugi's own,
          // whatever the program's is.
          const inner = librarySource("value") + librarySource("inner");
          const whole = coreSource() + bigintSource(false) +
            bigintSource(false, "promise.tsugi");
          for (
            const [short, text] of [["source", whole], [
              "inner",
              inner,
            ]]
          ) {
            program.globals.push({
              name: name + "." + short,
              short,
              mod: { name, imports: [], ids: [], library: true },
              pos: imp.pos,
              init: { k: "str", value: byteString(text), pos: imp.pos },
              mut: false,
            });
          }
          continue;
        }
        add(imp.name + ".tsugi", name, librarySource(imp.name), true);
        continue;
      }
      if (loaded.includes(imp.id)) continue;
      loaded.push(imp.id);
      const target = moduleFile(dir, imp.id);
      const text = read(target);
      if (text === undefined && isURL(imp.id)) {
        fail(
          imp.pos,
          "`" + imp.id + ".tsugi` has not been fetched to " + target +
            ": `tsugi fetch` does that",
        );
      }
      if (text === undefined) {
        fail(imp.pos, "cannot find module `" + imp.name + "` at " + target);
      }
      if (isURL(imp.id)) pin(imp, text);
      add(target, imp.id, text);
    }
    // What a file uses by bare names is for the checker to look at.
    for (const imp of parsed.imports) {
      if (imp.names !== undefined) program.imports.push(imp);
    }
    // Top-level variables are made in this order: a module's after those of
    // the modules it imports.
    program.globals.push(...parsed.globals);
  }

  const src = read(path);
  if (src === undefined) {
    fail({ line: 1, col: 1, file: path }, "cannot read this file");
  }
  add(path, "", src);
  const mine = program.globals;
  program.globals = [];
  add("core.tsugi", "core", coreSource());
  const js = options.js === true;
  program.js = js;
  program.lib = options.lib === true;
  add(js ? "bigint_js.tsugi" : "bigint.tsugi", "core", bigintSource(js));
  // And so is what a Promise is made of.
  const promise = js ? "promise_js.tsugi" : "promise.tsugi";
  add(promise, "core", bigintSource(false, promise));
  // And a value of JavaScript's, for the functions of its modules.
  if (js) add("value_js.tsugi", "core", bigintSource(false, "value_js.tsugi"));
  if (library) {
    add("world.tsugi", "core", librarySource("world"), true);
    add("value.tsugi", "core", librarySource("value"), true);
  }
  // core's come before everyone else's, which may wait at their tops.
  // A library's `main` is not run.
  const main = program.lib
    ? undefined
    : program.fns.find((f) => f.name === "main");
  program.globals.push(...gatherTop(mine, main));
  if (added && options.write !== undefined) {
    const lines = [...locked()].sort((a, b) => a[0] < b[0] ? -1 : 1);
    options.write(
      lockFile,
      lines.map(([url, hash]) => hash + "  " + url + "\n").join(""),
    );
  }
  return program;
}

// Source file -> WAT text. Throws CompileError on a bad program.
export function compileToWat(
  path: string,
  read: Read,
  options: Options = {},
): string {
  const program = load(path, read, options);
  return emit(program, check(program));
}

// The emitter writes one line per function; this re-indents it for reading.
export function prettyWat(wat: string): string {
  return print(wat) + "\n";
}

export function compileToWasm(
  path: string,
  read: Read,
  options: Options = {},
): Uint8Array {
  return assemble(compileToWat(path, read, options));
}

// A library for JavaScript, built with both `--lib` and `--js`: the module,
// the JavaScript that opens it and the types of what that gives out. `stem`
// is the name of the module's file without its `.wasm`, and `from` the way
// from where that is to where the source file is.
export function compileLibrary(
  path: string,
  read: Read,
  stem: string,
  options: Options = {},
  from = "",
): { wasm: Uint8Array; js: string; types: string } {
  const program = load(path, read, { ...options, js: true, lib: true });
  const info = check(program);
  const wat = emit(program, info);
  const file = path.slice(path.lastIndexOf("/") + 1);
  return { wasm: assemble(wat), ...glue(program, info, wat, file, stem, from) };
}

// `file` is used for the few errors that belong to no particular place.
export function formatError(file: string, e: CompileError): string {
  return (e.pos.file ?? file) + ":" + e.pos.line + ":" + e.pos.col +
    ": error: " + e.message;
}

// Running what is compiled is the work of ../host: tsugi.js for any
// JavaScript engine, and deno.js for the files and streams of this one.
export { jsBigInt, library, run, runAsync } from "../host/tsugi.js";
export type { Host } from "../host/tsugi.js";
export { errno } from "../host/deno.js";
