// The host of a tsugi program in a JavaScript engine: WASI as far as the
// runtime prelude asks for it, and the engine's BigInt for a program built
// with `--js`. It is plain JavaScript that asks nothing of where it runs,
// so Deno, Node, Bun and a browser all take it as it is. What a program
// sees of the world is a `Host`, a handful of functions: deno.js and
// node.js have the shell's, and `memoryHost` here one that is all in
// memory, which is what a page has.
//
//   run(wasm, host)               runs a module, and gives its exit status
//   runAsync(wasm, host)          the same, for a page: see there
//   build(compiler, file, host)   the module the compiler makes of a
//                                 source file, without writing it anywhere
//   memoryHost({ files, ... })    a world in memory
//   command(args, shell)          what deno.js and node.js do with their
//                                 command lines

// @ts-check

/**
 * What a running program can see of the world.
 *   write     takes every byte written to standard output
 *   error     takes every byte written to standard error
 *   args      the command line, the program's name first
 *   stdin     fills the buffer and returns how many bytes it put there;
 *             0 at the end of input
 *   readFile  the contents of a file, or if it cannot be read, WASI's
 *             number for why not
 *   writeFile makes a file hold `data`: 0, or if it cannot, WASI's number
 *             for why not. It is called with no data when a file is opened
 *             for writing, and with all of it when the file is closed
 * @typedef {{
 *   write: (bytes: Uint8Array) => void,
 *   error: (bytes: Uint8Array) => void,
 *   args: string[],
 *   stdin: (into: Uint8Array) => number,
 *   readFile: (path: string) => Uint8Array | number,
 *   writeFile: (path: string, data: Uint8Array) => number,
 * }} Host
 */

// The BigInt of this engine, for a program built to use it: what the
// module `bigint` of its imports is. `memory` gives the program's memory,
// which text crosses through.
/** @param {() => WebAssembly.Memory} memory */
export function jsBigInt(memory) {
  // The digits `text` made, for `textCopy`, and what `parsePart` gathers.
  let digits = "";
  let parsing = "";
  const bytes = (/** @type {number} */ at, /** @type {number} */ n) =>
    new Uint8Array(memory().buffer, at, n);
  // Every one takes and gives numbers: BigInts, and for a place in the
  // memory, a size, a radix or a yes or no, plain ones.
  /** @type {Record<string, (...given: any[]) => any>} */
  const made = {
    fromI64: (n) => n,
    toI64: (x) => BigInt.asIntN(64, x),
    toF64: (x) => Number(x),
    add: (x, y) => x + y,
    sub: (x, y) => x - y,
    mul: (x, y) => x * y,
    // Null for a division by zero, which the module makes a trap of.
    div: (x, y) => y === 0n ? null : x / y,
    rem: (x, y) => y === 0n ? null : x % y,
    neg: (x) => -x,
    abs: (x) => x < 0n ? -x : x,
    equals: (x, y) => x === y ? 1 : 0,
    less: (x, y) => x < y ? 1 : 0,
    sign: (x) => x < 0n ? -1n : x > 0n ? 1n : 0n,
    and: (x, y) => x & y,
    or: (x, y) => x | y,
    xor: (x, y) => x ^ y,
    not: (x) => ~x,
    shiftLeft: (x, n) => x << n,
    shiftRight: (x, n) => x >> n,
    pow: (x, n) => x ** n,
    // By squaring, a bit of the exponent at a time.
    powModulo: (x, e, p) => {
      let out = 1n % p;
      const bits = e.toString(2);
      for (let i = 0; i < bits.length; i++) {
        out = out * out % p;
        if (bits[i] === "1") out = out * x % p;
      }
      return out;
    },
    bits: (x) => {
      if (x === 0n) return 0n;
      const hex = (x < 0n ? -x : x).toString(16);
      return BigInt(hex.length * 4 - Math.clz32(parseInt(hex[0], 16)) + 28);
    },
    // What tsugi's own BigInt hashes to: its sign, then its 32-bit limbs
    // from the least.
    hash: (x) => {
      let h = x < 0n ? 1n : 0n;
      const hex = (x < 0n ? -x : x).toString(16);
      for (let end = x === 0n ? 0 : hex.length; end > 0; end -= 8) {
        const limb = BigInt(parseInt(hex.slice(Math.max(0, end - 8), end), 16));
        h = BigInt.asIntN(64, h * 1000003n + limb);
      }
      return h;
    },
    text: (x, radix) => {
      digits = x.toString(radix);
      return digits.length;
    },
    textCopy: (from, at, n) => {
      const into = bytes(at, n);
      for (let i = 0; i < n; i++) into[i] = digits.charCodeAt(from + i);
    },
    parsePart: (at, n) => {
      parsing += String.fromCharCode(...bytes(at, n));
    },
    parseEnd: () => {
      const text = parsing;
      parsing = "";
      return BigInt(text);
    },
  };
  return made;
}

// What a module imports, for a program that sees the world as `host`, and
// `start`, which runs an instance made with those and gives its exit
// status. It is the smallest WASI host that satisfies the runtime prelude:
// standard input, output and error, the command line, reading and writing
// whole files, random bytes, and an exit status. It has opened two directories for the program: descriptor 3 is
// `.`, where paths that do not begin with `/` are looked up, and descriptor 4
// is `/`, for those that do. Which directories those are is up to `readFile` and
// `writeFile`, which get the path as the program wrote it.
/** @param {Host} host */
function prepare(host) {
  /** @type {WebAssembly.Memory} */
  let memory;
  const bigint = jsBigInt(() => memory);
  const write = host.write;
  const BADF = 8;
  const encoder = new TextEncoder();
  const argv = host.args.map((a) => encoder.encode(a + "\0"));
  // Open files: their contents and how far they have been read.
  /** @type {Map<number, { data: Uint8Array, at: number }>} */
  const files = new Map();
  // Files being written: where they go and what has been written so far.
  /** @type {Map<number, { path: string, chunks: Uint8Array[] }>} */
  const writing = new Map();
  const DIRS = new Map([[3, "."], [4, "/"]]);
  let nextFd = 5;
  // Thrown by proc_exit to unwind out of the program.
  /** @type {{ status: number }[]} */
  const exiting = [];
  /** @type {Record<string, (...given: any[]) => number>} */
  const wasi = {
    fd_read(fd, iovs, iovsLen, nread) {
      const view = new DataView(memory.buffer);
      const file = files.get(fd);
      if (fd !== 0 && file === undefined) return BADF;
      let total = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = view.getUint32(iovs + i * 8, true);
        const len = view.getUint32(iovs + i * 8 + 4, true);
        const into = new Uint8Array(memory.buffer, ptr, len);
        let n;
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
    fd_close(fd) {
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
    fd_fdstat_get(fd, into) {
      if (!files.has(fd) && !writing.has(fd)) return BADF;
      new Uint8Array(memory.buffer, into, 24).fill(0)[0] = 4;
      return 0;
    },
    fd_prestat_get(fd, into) {
      const name = DIRS.get(fd);
      if (name === undefined) return BADF;
      const view = new DataView(memory.buffer);
      view.setUint32(into, 0, true);
      view.setUint32(into + 4, name.length, true);
      return 0;
    },
    fd_prestat_dir_name(fd, into, len) {
      const name = DIRS.get(fd);
      if (name === undefined) return BADF;
      new Uint8Array(memory.buffer, into, len).set(
        encoder.encode(name).subarray(0, len),
      );
      return 0;
    },
    proc_exit(status) {
      exiting.push({ status });
      throw exiting[0];
    },
    path_open(
      dir,
      _dirflags,
      path,
      pathLen,
      oflags,
      _rights,
      _inheriting,
      _fdflags,
      opened,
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
    args_sizes_get(count, size) {
      const view = new DataView(memory.buffer);
      view.setUint32(count, argv.length, true);
      view.setUint32(size, argv.reduce((n, a) => n + a.length, 0), true);
      return 0;
    },
    random_get(buffer, len) {
      crypto.getRandomValues(new Uint8Array(memory.buffer, buffer, len));
      return 0;
    },
    args_get(pointers, buffer) {
      const view = new DataView(memory.buffer);
      for (let i = 0; i < argv.length; i++) {
        view.setUint32(pointers + i * 4, buffer, true);
        new Uint8Array(memory.buffer, buffer, argv[i].length).set(argv[i]);
        buffer += argv[i].length;
      }
      return 0;
    },
    fd_write(fd, iovs, iovsLen, nwritten) {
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
  return {
    imports: { wasi_snapshot_preview1: wasi, bigint },
    /** @param {WebAssembly.Instance} instance */
    start(instance) {
      memory = /** @type {WebAssembly.Memory} */ (instance.exports.memory);
      try {
        /** @type {() => void} */ (instance.exports._start)();
      } catch (e) {
        if (exiting.length === 0 || e !== exiting[0]) throw e;
        return exiting[0].status;
      }
      return 0;
    },
  };
}

/**
 * Runs a compiled module, and gives its exit status.
 * @param {Uint8Array} wasm
 * @param {Host} host
 */
export function run(wasm, host) {
  const made = prepare(host);
  const module = new WebAssembly.Module(/** @type {BufferSource} */ (wasm));
  return made.start(new WebAssembly.Instance(module, made.imports));
}

/**
 * The same, with the module compiled off the main thread, which a browser
 * asks of a page for any module but a small one. A module already
 * compiled, a `WebAssembly.Module`, is taken as it is. The program itself
 * still runs to its end before this gives anything.
 * @param {Uint8Array | WebAssembly.Module} wasm
 * @param {Host} host
 */
export async function runAsync(wasm, host) {
  const made = prepare(host);
  const module = wasm instanceof WebAssembly.Module
    ? wasm
    : await WebAssembly.compile(/** @type {BufferSource} */ (wasm));
  return made.start(await WebAssembly.instantiate(module, made.imports));
}

/**
 * A world that is all in memory: `files` by their paths, which the program
 * reads from and writes to, `input` as its standard input, and what it
 * prints handed to `write` and `error`, or dropped.
 * @param {{
 *   files?: Map<string, Uint8Array>,
 *   args?: string[],
 *   input?: Uint8Array,
 *   write?: (bytes: Uint8Array) => void,
 *   error?: (bytes: Uint8Array) => void,
 * }} [given]
 * @returns {Host}
 */
export function memoryHost(given = {}) {
  const files = given.files ?? new Map();
  const input = given.input ?? new Uint8Array(0);
  let at = 0;
  return {
    write: given.write ?? (() => {}),
    error: given.error ?? (() => {}),
    args: given.args ?? ["program"],
    stdin: (into) => {
      const n = Math.min(into.length, input.length - at);
      into.set(input.subarray(at, at + n));
      at += n;
      return n;
    },
    // 44 is WASI's number for a file that is not there.
    readFile: (path) => files.get(path) ?? 44,
    writeFile: (path, data) => {
      files.set(path, data);
      return 0;
    },
  };
}

// The compiler's command line for building `file`, and a host for it that
// is `host` but for the module it writes, which is kept here.
/**
 * @param {string} file
 * @param {Host} host
 * @param {boolean} js
 */
function building(file, host, js) {
  const out = "%built.wasm";
  /** @type {Uint8Array | undefined} */
  let module = undefined;
  return {
    /** @type {Host} */
    host: {
      ...host,
      args: ["tsugi", "build", ...(js ? ["--js"] : []), file, out],
      writeFile: (path, data) => {
        if (path !== out) return host.writeFile(path, data);
        module = data;
        return 0;
      },
    },
    module: () => module,
  };
}

/**
 * The module that `compiler`, the tsugi compiler as a wasm module, makes of
 * the source file `file`, which it reads through `host` with the files it
 * uses; `js` builds it for a JavaScript engine's BigInt. The module is
 * written nowhere. If the program does not compile, what is wrong with it
 * goes to `host.error` and this gives undefined.
 * @param {Uint8Array} compiler
 * @param {string} file
 * @param {Host} host
 * @param {boolean} [js]
 */
export function build(compiler, file, host, js = false) {
  const b = building(file, host, js);
  return run(compiler, b.host) === 0 ? b.module() : undefined;
}

/**
 * The same, for a page.
 * @param {Uint8Array | WebAssembly.Module} compiler
 * @param {string} file
 * @param {Host} host
 * @param {boolean} [js]
 */
export async function buildAsync(compiler, file, host, js = false) {
  const b = building(file, host, js);
  return await runAsync(compiler, b.host) === 0 ? b.module() : undefined;
}

/**
 * What deno.js and node.js do with a command line, and the exit status:
 *
 *   FILE.wasm [ARG...]           run a module
 *   [--js] FILE.tsugi [ARG...]   build a program in memory and run it; with
 *                                `--js`, for the engine's BigInt
 *
 * `shell` is the world as each has it: `host(args)`, the Host of a program
 * with that command line; `read(path)`, a file's bytes, or a thrown error;
 * `compiler`, where the compiler's module is; and `warn(text)`.
 * @param {string[]} args
 * @param {{
 *   host: (args: string[]) => Host,
 *   read: (path: string) => Uint8Array,
 *   compiler: string,
 *   warn: (text: string) => void,
 * }} shell
 */
export function command(args, shell) {
  const js = args[0] === "--js";
  const rest = js ? args.slice(1) : args;
  const file = rest[0];
  if (file === undefined || (js && !file.endsWith(".tsugi"))) {
    shell.warn(
      "usage: FILE.wasm [ARG...]\n       [--js] FILE.tsugi [ARG...]",
    );
    return 2;
  }
  /** @param {string} path */
  const read = (path) => {
    try {
      return shell.read(path);
    } catch (e) {
      shell.warn(path + ": cannot read: " + /** @type {Error} */ (e).message);
      return undefined;
    }
  };
  if (!file.endsWith(".tsugi")) {
    const wasm = read(file);
    return wasm === undefined ? 1 : run(wasm, shell.host(rest));
  }
  const compiler = read(shell.compiler);
  if (compiler === undefined) return 1;
  const wasm = build(compiler, file, shell.host([]), js);
  return wasm === undefined ? 1 : run(wasm, shell.host(rest));
}
