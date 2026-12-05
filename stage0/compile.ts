import { compile as assemble, print } from "watr";
import { CompileError } from "./ast.ts";
import { check } from "./check.ts";
import { emit } from "./emit.ts";
import { lex } from "./lexer.ts";
import { parse } from "./parser.ts";

// Source text -> WAT text. Throws CompileError on a bad program.
export function compileToWat(src: string): string {
  const program = parse(lex(src));
  return emit(program, check(program));
}

// The emitter writes one line per function; this re-indents it for reading.
export function prettyWat(wat: string): string {
  return print(wat) + "\n";
}

export function compileToWasm(src: string): Uint8Array {
  return assemble(compileToWat(src));
}

export function formatError(file: string, e: CompileError): string {
  return file + ":" + e.pos.line + ":" + e.pos.col + ": error: " + e.message;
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
