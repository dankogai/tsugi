import { compile as assemble, print } from "watr";
import { CompileError, fail, type Program } from "./ast.ts";
import { check } from "./check.ts";
import { emit } from "./emit.ts";
import { lex } from "./lexer.ts";
import { parse } from "./parser.ts";

// core.tsugi sits next to the compiler and is part of every program.
let core: string | undefined = undefined;
function coreSource(): string {
  if (core === undefined) {
    core = Deno.readTextFileSync(new URL("./core.tsugi", import.meta.url));
  }
  return core;
}

// How the compiler gets at source files; undefined means there is none.
export type Read = (path: string) => string | undefined;

// Parses the file at `path` and every module it imports, directly or not.
// `import name;` means the file `name.tsugi` next to `path`.
export function load(path: string, read: Read): Program {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const root = path.slice(dir.length).replace(/\.tsugi$/, "");
  const program: Program = {
    types: [],
    fns: [],
    traits: [],
    impls: [],
    imports: [],
  };
  const loaded: string[] = [];

  function add(file: string, mod: string, src: string) {
    const parsed = parse(lex(src, file), mod);
    program.types.push(...parsed.types);
    program.fns.push(...parsed.fns);
    program.traits.push(...parsed.traits);
    program.impls.push(...parsed.impls);
    for (const imp of parsed.imports) {
      if (imp.name === "core") {
        fail(imp.pos, "`core` is the compiler's own module");
      }
      if (imp.name === root) {
        fail(imp.pos, "cannot import `" + root + "`: it is the main file");
      }
      if (loaded.includes(imp.name)) continue;
      loaded.push(imp.name);
      const target = dir + imp.name + ".tsugi";
      const text = read(target);
      if (text === undefined) {
        fail(imp.pos, "cannot find module `" + imp.name + "` at " + target);
      }
      add(target, imp.name, text);
    }
  }

  const src = read(path);
  if (src === undefined) {
    fail({ line: 1, col: 1, file: path }, "cannot read this file");
  }
  add(path, "", src);
  add("core.tsugi", "core", coreSource());
  return program;
}

// Source file -> WAT text. Throws CompileError on a bad program.
export function compileToWat(path: string, read: Read): string {
  const program = load(path, read);
  return emit(program, check(program));
}

// The emitter writes one line per function; this re-indents it for reading.
export function prettyWat(wat: string): string {
  return print(wat) + "\n";
}

export function compileToWasm(path: string, read: Read): Uint8Array {
  return assemble(compileToWat(path, read));
}

// `file` is used for the few errors that belong to no particular place.
export function formatError(file: string, e: CompileError): string {
  return (e.pos.file ?? file) + ":" + e.pos.line + ":" + e.pos.col +
    ": error: " + e.message;
}

// Runs a compiled module against the smallest WASI host that satisfies the
// runtime prelude: fd_write only, with every byte handed to `write`.
export function run(wasm: Uint8Array, write: (bytes: Uint8Array) => void) {
  let memory: WebAssembly.Memory;
  const wasi = {
    fd_write(_fd: number, iovs: number, iovsLen: number, nwritten: number) {
      const view = new DataView(memory.buffer);
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovs + i * 8, true);
        const len = view.getUint32(iovs + i * 8 + 4, true);
        write(new Uint8Array(memory.buffer, ptr, len).slice());
        total += len;
      }
      view.setUint32(nwritten, total, true);
      return 0;
    },
  };
  const module = new WebAssembly.Module(wasm as BufferSource);
  const instance = new WebAssembly.Instance(module, {
    wasi_snapshot_preview1: wasi,
  });
  memory = instance.exports.memory as WebAssembly.Memory;
  (instance.exports._start as () => void)();
}
