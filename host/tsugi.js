// The host of a tsugi program in a JavaScript engine: WASI as far as the
// runtime prelude asks for it, and for a program built with `--js` the
// engine's BigInt, and its Promise, timers and `fetch`. It is plain
// JavaScript that asks nothing of where it runs,
// so Deno, Node, Bun and a browser all take it as it is. What a program
// sees of the world is a `Host`, a handful of functions: deno.js and
// node.js have the shell's, and `memoryHost` here one that is all in
// memory, which is what a page has.
//
//   run(wasm, host)               runs a module, and gives its exit status
//   runAsync(wasm, host)          the same, once what the program has put
//                                 off is done too; and for a page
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
 *   makeDirectory makes a directory in one that is there: 0, or WASI's
 *             number for why not, which is 20 if something is there
 * @typedef {{
 *   write: (bytes: Uint8Array) => void,
 *   error: (bytes: Uint8Array) => void,
 *   args: string[],
 *   stdin: (into: Uint8Array) => number,
 *   readFile: (path: string) => Uint8Array | number,
 *   writeFile: (path: string, data: Uint8Array) => number,
 *   makeDirectory: (path: string) => number,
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

// What a program built with `--js` waits with: the module `promise` of its
// imports. A Promise of the program's holds one of these, a Promise of the
// engine's and what resolves it. A function of the program's that waits
// goes by a number, which `call` takes back into the program when its
// time has come. `count(n)` says that `n` more calls are sure to come, or
// with less than 0 that as many have been made: the program is done when
// there are none left. `memory` gives the program's memory, which text
// crosses through.
/**
 * @typedef {{
 *   promise: Promise<void>,
 *   resolve: () => void,
 *   settled: boolean,
 *   waiting: number,
 *   status: number,
 *   body: Uint8Array,
 *   error: Uint8Array,
 * }} Waited
 */
/**
 * @param {() => WebAssembly.Memory} memory
 * @param {(id: bigint) => void} call
 * @param {(n: number) => void} count
 */
function jsPromise(memory, call, count) {
  /** @type {Uint8Array} */
  const none = new Uint8Array(0);
  /** @returns {Waited} */
  const make = () => {
    let resolve = () => {};
    /** @type {Promise<void>} */
    const promise = new Promise((done) => {
      resolve = () => done();
    });
    return {
      promise,
      resolve,
      settled: false,
      waiting: 0,
      status: 0,
      body: none,
      error: none,
    };
  };
  // What waits for it is now sure to be called.
  const settle = (/** @type {Waited} */ p) => {
    if (p.settled) return;
    p.settled = true;
    count(p.waiting);
    p.waiting = 0;
    p.resolve();
  };
  const back = (/** @type {bigint} */ id) => {
    call(id);
    count(-1);
  };
  // The parts of a URL, for `fetch`, and what `fetchText` hands over.
  /** @type {Uint8Array[]} */
  let parts = [];
  let handing = none;
  /** @type {Record<string, (...given: any[]) => any>} */
  const made = {
    make,
    resolve: settle,
    then: (/** @type {Waited} */ p, /** @type {bigint} */ id) => {
      if (p.settled) count(1);
      else p.waiting++;
      p.promise.then(() => back(id));
    },
    later: (id) => {
      count(1);
      queueMicrotask(() => back(id));
    },
    after: (seconds, id) => {
      count(1);
      setTimeout(() => back(id), seconds * 1000);
    },
    fetchPart: (at, n) => {
      parts.push(new Uint8Array(memory().buffer, at, n).slice());
    },
    fetch: () => {
      const url = new TextDecoder().decode(
        new Uint8Array(parts.flatMap((part) => [...part])),
      );
      parts = [];
      const p = make();
      count(1);
      fetch(url).then(async (answer) => {
        p.body = new Uint8Array(await answer.arrayBuffer());
        p.status = answer.status;
      }).catch((e) => {
        p.status = -1;
        p.error = new TextEncoder().encode(String(e?.message ?? e));
      }).then(() => {
        settle(p);
        count(-1);
      });
      return p;
    },
    fetchStatus: (/** @type {Waited} */ p) => BigInt(p.status),
    fetchText: (/** @type {Waited} */ p, which) => {
      handing = which === 0 ? p.body : p.error;
      return handing.length;
    },
    fetchCopy: (from, at, n) => {
      new Uint8Array(memory().buffer, at, n).set(
        handing.subarray(from, from + n),
      );
    },
  };
  return made;
}

// Keeps the engine waiting for `ms` milliseconds: asleep where it may
// sleep, which a page's own thread may not, and looking at the clock
// until then where it may not.
/** @param {number} ms */
function wait(ms) {
  if (!(ms > 0)) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {
    const until = performance.now() + ms;
    while (performance.now() < until);
  }
}

// What a module imports, for a program that sees the world as `host`;
// `start`, which runs an instance made with those and gives its exit
// status; and `finish`, the Promise of that status once the program has
// nothing left that it put off, which only one built with `--js` can have
// when `start` returns. It is the smallest WASI host that satisfies the runtime prelude:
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
  // What the program has put off: how many calls of it are sure to come,
  // and whether it has ended, with an exit or a trap, so that none are
  // made. `asked` is who waits for the end, if `finish` was called.
  let pending = 0;
  let over = false;
  let status = 0;
  /** @type {(id: bigint) => void} */
  let enter = () => {};
  /** @type {{ done: (status: number) => void, fail: (e: unknown) => void }[]} */
  const asked = [];
  const settled = () => {
    if (pending > 0 && !over) return;
    for (const a of asked.splice(0)) a.done(status);
  };
  const promise = jsPromise(() => memory, (id) => {
    if (over) return;
    try {
      enter(id);
    } catch (e) {
      over = true;
      if (exiting.length > 0 && e === exiting[0]) {
        status = exiting[0].status;
        return;
      }
      // A trap: whoever waits for the end is told, and if nobody does,
      // the engine is.
      if (asked.length === 0) throw e;
      for (const a of asked.splice(0)) a.fail(e);
    }
  }, (n) => {
    pending += n;
    settled();
  });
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
    path_create_directory(dir, path, pathLen) {
      if (!DIRS.has(dir)) return BADF;
      const name = (dir === 4 ? "/" : "") + new TextDecoder().decode(
        new Uint8Array(memory.buffer, path, pathLen),
      );
      return host.makeDirectory(name);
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
    // Every clock is the one that only goes forward, in nanoseconds.
    clock_time_get(_id, _precision, into) {
      new DataView(memory.buffer).setBigUint64(
        into,
        BigInt(Math.round(performance.now() * 1e6)),
        true,
      );
      return 0;
    },
    // One subscription, to a clock: this waits for its time, and says so.
    // A program asks for nothing else.
    poll_oneoff(subscriptions, events, _n, count) {
      const view = new DataView(memory.buffer);
      wait(Number(view.getBigUint64(subscriptions + 24, true)) / 1e6);
      view.setBigUint64(events, view.getBigUint64(subscriptions, true), true);
      view.setBigUint64(events + 8, 0n, true);
      view.setUint32(count, 1, true);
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
    imports: { wasi_snapshot_preview1: wasi, bigint, promise },
    /** @param {WebAssembly.Instance} instance */
    start(instance) {
      memory = /** @type {WebAssembly.Memory} */ (instance.exports.memory);
      const call = instance.exports.asyncCall;
      if (call !== undefined) {
        enter = /** @type {(id: bigint) => void} */ (call);
      }
      try {
        /** @type {() => void} */ (instance.exports._start)();
      } catch (e) {
        over = true;
        if (exiting.length === 0 || e !== exiting[0]) throw e;
        status = exiting[0].status;
      }
      return status;
    },
    /** @returns {Promise<number>} */
    finish() {
      return new Promise((done, fail) => {
        asked.push({ done, fail });
        settled();
      });
    },
  };
}

/**
 * Runs a compiled module, and gives its exit status. What a program built
 * with `--js` has put off is not done by then: the engine runs it later,
 * and `runAsync` is what waits for that.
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
 * compiled, a `WebAssembly.Module`, is taken as it is. The statements of
 * the program run to their end before anything else does; the status is
 * given once what they put off is done too: what waits for a Promise, a
 * timer or `fetch`, in a program built with `--js`.
 * @param {Uint8Array | WebAssembly.Module} wasm
 * @param {Host} host
 */
export async function runAsync(wasm, host) {
  const made = prepare(host);
  const module = wasm instanceof WebAssembly.Module
    ? wasm
    : await WebAssembly.compile(/** @type {BufferSource} */ (wasm));
  made.start(await WebAssembly.instantiate(module, made.imports));
  return await made.finish();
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
    // A file here is its whole path, and there is no directory to make.
    makeDirectory: () => 0,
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
 *                                `--js`, for the engine's BigInt and
 *                                Promise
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
export async function command(args, shell) {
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
    return wasm === undefined ? 1 : await runAsync(wasm, shell.host(rest));
  }
  const compiler = read(shell.compiler);
  if (compiler === undefined) return 1;
  const wasm = build(compiler, file, shell.host([]), js);
  return wasm === undefined ? 1 : await runAsync(wasm, shell.host(rest));
}
