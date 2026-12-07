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
// `use name` means the file `name.tsugi` next to `path`.
export function load(path: string, read: Read): Program {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const root = path.slice(dir.length).replace(/\.tsugi$/, "");
  const program: Program = {
    types: [],
    aliases: [],
    fns: [],
    globals: [],
    traits: [],
    impls: [],
    imports: [],
  };
  const loaded: string[] = [];

  function add(file: string, mod: string, src: string) {
    const parsed = parse(lex(src, file), mod);
    program.types.push(...parsed.types);
    program.aliases.push(...parsed.aliases);
    program.fns.push(...parsed.fns);
    program.traits.push(...parsed.traits);
    program.impls.push(...parsed.impls);
    for (const imp of parsed.imports) {
      if (imp.name === "core") {
        fail(imp.pos, "`core` is the compiler's own module");
      }
      if (imp.name === root) {
        fail(imp.pos, "cannot use `" + root + "`: it is the main file");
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
  // core's come before everyone else's.
  program.globals.push(...mine);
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

// What a running program can see of the world.
//   write     takes every byte written to standard output
//   args      the command line, the program's name first
//   stdin     fills the buffer and returns how many bytes it put there;
//             0 at the end of input
//   readFile  the contents of a file, or if it cannot be read, WASI's
//             number for why not
//   error     takes every byte written to standard error
//   writeFile makes a file hold `data`: 0, or if it cannot, WASI's number
//             for why not. It is called with no data when a file is opened
//             for writing, and with all of it when the file is closed
export type Host = {
  write: (bytes: Uint8Array) => void;
  error: (bytes: Uint8Array) => void;
  writeFile: (path: string, data: Uint8Array) => number;
  args: string[];
  stdin: (into: Uint8Array) => number;
  readFile: (path: string) => Uint8Array | number;
};

// WASI's number for what Deno threw on reading or writing a file.
export function errno(e: unknown): number {
  if (e instanceof Deno.errors.NotFound) return 44;
  if (e instanceof Deno.errors.PermissionDenied) return 2;
  if (e instanceof Deno.errors.NotCapable) return 76;
  if (e instanceof Deno.errors.IsADirectory) return 31;
  if (e instanceof Deno.errors.NotADirectory) return 54;
  const code = (e as { code?: string }).code;
  if (code === "ENOSPC") return 51;
  if (code === "EROFS") return 69;
  return 29;
}

// Runs a compiled module against the smallest WASI host that satisfies the
// runtime prelude: standard input, output and error, the command line, reading
// and writing whole files, random bytes, and an exit status, which is the
// result. It has opened two directories for the program: descriptor 3 is
// `.`, where paths that do not begin with `/` are looked up, and descriptor 4
// is `/`, for those that do. Which directories those are is up to `readFile` and
// `writeFile`, which get the path as the program wrote it.
export function run(wasm: Uint8Array, host: Host): number {
  let memory: WebAssembly.Memory;
  const write = host.write;
  const BADF = 8;
  const encoder = new TextEncoder();
  const argv = host.args.map((a) => encoder.encode(a + "\0"));
  // Open files: their contents and how far they have been read.
  const files = new Map<number, { data: Uint8Array; at: number }>();
  // Files being written: where they go and what has been written so far.
  const writing = new Map<number, { path: string; chunks: Uint8Array[] }>();
  const DIRS = new Map([[3, "."], [4, "/"]]);
  let nextFd = 5;
  // Thrown by proc_exit to unwind out of the program.
  const exiting: { status: number }[] = [];
  const wasi = {
    fd_read(fd: number, iovs: number, iovsLen: number, nread: number) {
      const view = new DataView(memory.buffer);
      const file = files.get(fd);
      if (fd !== 0 && file === undefined) return BADF;
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovs + i * 8, true);
        const len = view.getUint32(iovs + i * 8 + 4, true);
        const into = new Uint8Array(memory.buffer, ptr, len);
        let n: number;
        if (file === undefined) n = host.stdin(into);
        else {
          n = Math.min(len, file.data.length - file.at);
          into.set(file.data.subarray(file.at, file.at + n));
          file.at += n;
        }
        total += n;
        if (n < len) break;
      }
      view.setUint32(nread, total, true);
      return 0;
    },
    fd_close(fd: number) {
      const out = writing.get(fd);
      if (out !== undefined) {
        writing.delete(fd);
        const data = new Uint8Array(
          out.chunks.reduce((n, c) => n + c.length, 0),
        );
        let at = 0;
        for (const c of out.chunks) {
          data.set(c, at);
          at += c.length;
        }
        return host.writeFile(out.path, data);
      }
      return files.delete(fd) ? 0 : BADF;
    },
    // Only the kind is asked for: 4, a regular file, which is all that
    // `readFile` hands over.
    fd_fdstat_get(fd: number, into: number) {
      if (!files.has(fd) && !writing.has(fd)) return BADF;
      new Uint8Array(memory.buffer, into, 24).fill(0)[0] = 4;
      return 0;
    },
    fd_prestat_get(fd: number, into: number) {
      const name = DIRS.get(fd);
      if (name === undefined) return BADF;
      const view = new DataView(memory.buffer);
      view.setUint32(into, 0, true);
      view.setUint32(into + 4, name.length, true);
      return 0;
    },
    fd_prestat_dir_name(fd: number, into: number, len: number) {
      const name = DIRS.get(fd);
      if (name === undefined) return BADF;
      new Uint8Array(memory.buffer, into, len).set(
        encoder.encode(name).subarray(0, len),
      );
      return 0;
    },
    proc_exit(status: number) {
      exiting.push({ status });
      throw exiting[0];
    },
    path_open(
      dir: number,
      _dirflags: number,
      path: number,
      pathLen: number,
      oflags: number,
      _rights: bigint,
      _inheriting: bigint,
      _fdflags: number,
      opened: number,
    ) {
      if (!DIRS.has(dir)) return BADF;
      const name = (dir === 4 ? "/" : "") + new TextDecoder().decode(
        new Uint8Array(memory.buffer, path, pathLen),
      );
      if ((oflags & 1) !== 0) {
        const failed = host.writeFile(name, new Uint8Array(0));
        if (failed !== 0) return failed;
        writing.set(nextFd, { path: name, chunks: [] });
        new DataView(memory.buffer).setUint32(opened, nextFd, true);
        nextFd++;
        return 0;
      }
      const data = host.readFile(name);
      if (typeof data === "number") return data;
      files.set(nextFd, { data, at: 0 });
      new DataView(memory.buffer).setUint32(opened, nextFd, true);
      nextFd++;
      return 0;
    },
    args_sizes_get(count: number, size: number) {
      const view = new DataView(memory.buffer);
      view.setUint32(count, argv.length, true);
      view.setUint32(size, argv.reduce((n, a) => n + a.length, 0), true);
      return 0;
    },
    random_get(buffer: number, len: number) {
      crypto.getRandomValues(new Uint8Array(memory.buffer, buffer, len));
      return 0;
    },
    args_get(pointers: number, buffer: number) {
      const view = new DataView(memory.buffer);
      for (let i = 0; i < argv.length; i++) {
        view.setUint32(pointers + i * 4, buffer, true);
        new Uint8Array(memory.buffer, buffer, argv[i].length).set(argv[i]);
        buffer += argv[i].length;
      }
      return 0;
    },
    fd_write(fd: number, iovs: number, iovsLen: number, nwritten: number) {
      const view = new DataView(memory.buffer);
      const out = writing.get(fd);
      if (fd !== 1 && fd !== 2 && out === undefined) return BADF;
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovs + i * 8, true);
        const len = view.getUint32(iovs + i * 8 + 4, true);
        const bytes = new Uint8Array(memory.buffer, ptr, len).slice();
        if (out !== undefined) out.chunks.push(bytes);
        else if (fd === 2) host.error(bytes);
        else write(bytes);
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
  try {
    (instance.exports._start as () => void)();
  } catch (e) {
    if (exiting.length === 0 || e !== exiting[0]) throw e;
    return exiting[0].status;
  }
  return 0;
}
