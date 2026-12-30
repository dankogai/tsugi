// The host of a tsugi program in a JavaScript engine: WASI as far as the
// runtime prelude asks for it, and for a program built with `--js` the
// engine's BigInt, and its Promise, timers and `fetch`, and the functions
// of the JavaScript modules the program uses. It is plain
// JavaScript that asks nothing of where it runs,
// so Deno, Node, Bun and a browser all take it as it is. What a program
// sees of the world is a `Host`, a handful of functions: deno.js and
// node.js have the shell's, and `memoryHost` here one that is all in
// memory, which is what a page has.
//
//   run(wasm, host)               runs a module, and gives its exit status
//   runAsync(wasm, host)          the same, once what the program has put
//                                 off is done too; and for a page
//   library(wasm, host)           what a module built with `--lib` gives
//                                 out, ready to be called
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
 *   open      opens a file to be read and written in pieces, for `File`, and
 *             gives an OpenFile, or WASI's number for why it cannot. `how`
 *             is 0 to read it, 1 to write to it as well, and 2 to make it
 *             anew, empty. Without it `readFile` and `writeFile` are asked
 *             for the whole file at every piece
 *   makeDirectory makes a directory in one that is there: 0, or WASI's
 *             number for why not, which is 20 if something is there
 *   remove    removes a file, or an empty directory if `directory` is true: 0,
 *             or WASI's number for why not
 *   list      the names of what a directory has in it, or WASI's number for
 *             why it cannot be listed
 *   info      what is at a path, symbolic links followed, or WASI's number
 *             for why it cannot be told. A program is told that a host without
 *             one of these three does not support it
 *   load      the JavaScript module that the program uses by `name`, which
 *             is its path from the program's own file, `./lib/clock.js`:
 *             what `import()` gives of it. A host without it runs only
 *             programs that use none
 *   fetch     what a program's `fetch` asks a server with, in place of
 *             the engine's own `fetch`, and called as that is
 *   env       the environment variables, by name; none if it is not given
 *   terminal  whether standard input (0), output (1) or error (2) is a
 *             terminal; none is if it is not given
 *   about     what `Sys` of a program built with `--js` says of where it
 *             runs, as Node names it: `platform` and `arch`, `host`, the
 *             engine and its version, `pid`, `cwd` and `cpus`. What is
 *             missing is `nil` to the program
 * @typedef {{
 *   write: (bytes: Uint8Array) => void,
 *   error: (bytes: Uint8Array) => void,
 *   args: string[],
 *   stdin: (into: Uint8Array) => number,
 *   readFile: (path: string) => Uint8Array | number,
 *   writeFile: (path: string, data: Uint8Array) => number,
 *   open?: (path: string, how: number) => OpenFile | number,
 *   makeDirectory: (path: string) => number,
 *   remove?: (path: string, directory: boolean) => number,
 *   list?: (path: string) => string[] | number,
 *   info?: (path: string) => PathInfo | number,
 *   load?: (name: string) => Promise<Record<string, unknown>>,
 *   fetch?: typeof fetch,
 *   env?: Record<string, string>,
 *   terminal?: (fd: number) => boolean,
 *   about?: About,
 * }} Host
 */

/**
 * What is at a path. `size` is in bytes, and `modified` in milliseconds since
 * the start of 1970.
 * @typedef {{
 *   kind: "file" | "directory" | "other",
 *   size: number,
 *   modified: number,
 * }} PathInfo
 */

/**
 * An open file. Each of its functions gives WASI's number for what went
 * wrong, negated, if something did.
 *   size      how many bytes it has now
 *   read      fills `into` from the place `at` in it, and returns how many
 *             bytes it put there; 0 at the end of the file
 *   write     writes `from` at the place `at`, and returns how much of it
 *   close     lets go of it: 0
 * @typedef {{
 *   size: () => number,
 *   read: (into: Uint8Array, at: number) => number,
 *   write: (from: Uint8Array, at: number) => number,
 *   close: () => number,
 * }} OpenFile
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

// What stands for JavaScript's null in a program: to WebAssembly null is
// no value of the host's, so a `JSValue` that is null is this, and is
// made null again on its way out.
const NULL = Symbol("null");

/** @param {unknown} x */
const held = (x) => x === null ? NULL : x;
/** @param {unknown} x */
const real = (x) => x === NULL ? null : x;

// What a value is, for saying that it is not what was declared.
/** @param {unknown} x */
function described(x) {
  if (x === null) return "null";
  if (typeof x === "string") return JSON.stringify(x);
  if (typeof x === "bigint") return x + "n";
  if (typeof x === "function") return "a function";
  if (Array.isArray(x)) return "an array";
  if (typeof x === "object") return "an object";
  return String(x);
}

/**
 * @param {unknown} x
 * @param {string} wanted
 * @returns {never}
 */
export function unfit(x, wanted) {
  throw new TypeError(
    "JavaScript gave " + described(real(x)) + " where " + wanted +
      " was declared",
  );
}

// What a value is as text: what `String` makes of it, or what kind of
// thing it is where that throws, as of `Object.create(null)`.
/** @param {unknown} x */
function shown(x) {
  try {
    return String(x);
  } catch {
    return described(x);
  }
}

// How a `JSWorld` keeps what its pieces declare, `let` and `const` too:
// each piece is evaluated in the scope of the one before it, and leaves a
// function that evaluates the next in its own. The first is made by an
// `eval` of the global scope, so that a piece sees no name of this file.
const FIRST = "(function(){return eval(arguments[0])})";
const NEXT = "arguments[1](function(){return eval(arguments[0])});void 0;";

// What a piece that declares something has in it: one of these words, an
// `eval` that may do it, or a `\` that may spell one of them. A piece with
// none is evaluated in the scope that is there, and leaves no other: an
// engine looks a name up through all of them.
const DECLARES = /\b(?:var|let|const|using|function|class|eval)\b|\\/;

/**
 * Evaluates a piece, and hands over what evaluates the next.
 * @typedef {(source: string, leave?: (next: Scope) => void) => unknown} Scope
 */

/**
 * @typedef {{
 *   platform?: string,
 *   arch?: string,
 *   host?: string,
 *   pid?: number,
 *   cwd?: string,
 *   cpus?: number,
 * }} About
 */

// What `about` gives, by the number core asks with.
const ABOUT = /** @type {const} */ ([
  "platform",
  "arch",
  "host",
  "pid",
  "cwd",
  "cpus",
]);

// The values of this engine, for a program that uses the functions of a
// JavaScript module: what the module `value` of its imports is. `memory`
// gives the program's memory, which text and bytes cross through, and
// `about` what the host says of where the program runs.
/**
 * @param {() => WebAssembly.Memory} memory
 * @param {About} [about]
 */
export function jsValue(memory, about = {}) {
  // What `part` gathers, and the bytes that `copy` hands over.
  /** @type {Uint8Array[]} */
  let parts = [];
  /** @type {Uint8Array} */
  let handing = new Uint8Array(0);
  const gathered = () => {
    const all = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    parts = [];
    return all;
  };
  /** @param {Uint8Array} bytes */
  const hand = (bytes) => {
    handing = bytes;
    return bytes.length;
  };
  const encoder = new TextEncoder();
  // What `evaluate` or `call` came to, or what it threw, as text; and the
  // values that the next `call` is given.
  /** @type {unknown} */
  let outcome;
  /** @type {unknown[]} */
  let given = [];
  /** @param {() => unknown} work */
  const attempt = (work) => {
    try {
      outcome = work();
      return 1;
    } catch (e) {
      outcome = shown(e);
      return 0;
    }
  };
  /** @type {Record<string, (...given: any[]) => any>} */
  const made = {
    part: (at, n) => {
      parts.push(new Uint8Array(memory().buffer, at, n).slice());
    },
    // A byte order mark is a code point like any other.
    string: () =>
      new TextDecoder("utf-8", { ignoreBOM: true }).decode(gathered()),
    bytes: gathered,
    text: (x) =>
      typeof x === "string" ? hand(encoder.encode(x)) : unfit(x, "a Text"),
    data: (x) =>
      x instanceof Uint8Array ? hand(x.slice()) : unfit(x, "a Bytes"),
    show: (x) => hand(encoder.encode(shown(real(x)))),
    kind: (x) => hand(encoder.encode(x === NULL ? "null" : typeof x)),
    copy: (from, at, n) => {
      new Uint8Array(memory().buffer, at, n).set(
        handing.subarray(from, from + n),
      );
    },
    null: () => NULL,
    // One thing the host says of where the program runs: a string, or a
    // number as a BigInt; or null where it says nothing.
    about: (which) => {
      const x = about[ABOUT[Number(which)]];
      return typeof x === "number" ? BigInt(x) : x ?? NULL;
    },
    out: real,
    bool: (b) => b !== 0,
    truth: (x) => typeof x === "boolean" ? (x ? 1 : 0) : unfit(x, "a Bool"),
    float: (x) => typeof x === "number" ? x : unfit(x, "a Float64"),
    int: (x) =>
      typeof x === "bigint" && BigInt.asIntN(64, x) === x
        ? x
        : unfit(x, "an Int64"),
    // WebAssembly has the bits of it, whatever the sign.
    natural: (x) =>
      typeof x === "bigint" && BigInt.asUintN(64, x) === x
        ? x
        : unfit(x, "a UInt64"),
    whole: (x, low, high) =>
      typeof x === "number" && Number.isInteger(x) && x >= low && x <= high
        ? BigInt(x)
        : unfit(x, "an integer from " + low + " to " + high),
    big: (x) => typeof x === "bigint" ? x : unfit(x, "a BigInt"),
    unsigned: (n) => BigInt.asUintN(64, n),
    same: (x, y) => Object.is(x, y) ? 1 : 0,
    number: (x) => x,
    isBytes: (x) => x instanceof Uint8Array ? 1 : 0,
    // What a `JSWorld` is: the scope its last piece left, if any has run.
    world: () => ({ scope: undefined }),
    // A piece that throws leaves no scope: what it declared is gone.
    evaluate: (/** @type {{ scope?: Scope }} */ world, source) =>
      attempt(() => {
        /** @type {Scope} */
        const scope = world.scope ?? (0, eval)(FIRST);
        if (!DECLARES.test(source)) {
          const value = scope(source);
          world.scope = scope;
          return value;
        }
        let left = scope;
        const value = scope(NEXT + source, (next) => {
          left = next;
        });
        world.scope = left;
        return value;
      }),
    give: (x) => {
      given.push(real(x));
    },
    call: (f) => {
      const all = given;
      given = [];
      return attempt(() => {
        if (typeof f !== "function") {
          throw new TypeError(described(real(f)) + " is not a function");
        }
        return f(...all);
      });
    },
    outcome: () => {
      const x = outcome;
      outcome = undefined;
      return held(x);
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
// crosses through. `turn()` is what is running, which is asked when a
// function is put off: its `call` takes the number back, and its `fail(e)`
// ends it with what a Promise of a JavaScript module's was rejected with.
// A program has one, and a library one for each call of it: library.js.
/**
 * @typedef {{
 *   call: (id: bigint) => void,
 *   fail: (e: unknown) => void,
 * }} Turn
 */
/**
 * @typedef {{
 *   promise: Promise<void>,
 *   resolve: () => void,
 *   settled: boolean,
 *   waiting: number,
 *   status: number,
 *   body: Uint8Array,
 *   error: Uint8Array,
 *   value: unknown,
 * }} Waited
 */
/**
 * @param {() => WebAssembly.Memory} memory
 * @param {() => Turn} turn
 * @param {(n: number) => void} count
 * @param {typeof fetch} ask
 */
export function jsPromise(memory, turn, count, ask) {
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
      value: undefined,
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
  const back = (/** @type {Turn} */ whose, /** @type {bigint} */ id) => {
    whose.call(id);
    count(-1);
  };
  // The parts of a URL, for `fetch`, and what `fetchText` hands over.
  /** @type {Uint8Array[]} */
  let parts = [];
  let handing = none;
  const sent = () => {
    const all = new Uint8Array(parts.flatMap((part) => [...part]));
    parts = [];
    return all;
  };
  // A method, and a header's name and value, are sent as the bytes they
  // are: a UTF-16 unit for each.
  const bytewise = (/** @type {Uint8Array} */ bytes) =>
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  // What `fetchSet` has for the next `fetch`, and the name of the header
  // whose value comes next.
  /** @type {RequestInit & { headers?: [string, string][] }} */
  let asking = {};
  let header = "";
  /** @type {Record<string, (...given: any[]) => any>} */
  const made = {
    make,
    resolve: settle,
    then: (/** @type {Waited} */ p, /** @type {bigint} */ id) => {
      const whose = turn();
      if (p.settled) count(1);
      else p.waiting++;
      p.promise.then(() => back(whose, id));
    },
    later: (id) => {
      const whose = turn();
      count(1);
      queueMicrotask(() => back(whose, id));
    },
    after: (seconds, id) => {
      const whose = turn();
      count(1);
      setTimeout(() => back(whose, id), seconds * 1000);
    },
    fetchPart: (at, n) => {
      parts.push(new Uint8Array(memory().buffer, at, n).slice());
    },
    fetchSet: (kind) => {
      const given = sent();
      if (kind === 1) asking.method = bytewise(given);
      else if (kind === 2) header = bytewise(given);
      else if (kind === 3) {
        (asking.headers ??= []).push([header, bytewise(given)]);
      } else asking.body = given;
    },
    fetch: () => {
      const url = new TextDecoder().decode(sent());
      const how = asking;
      asking = {};
      const p = make();
      count(1);
      // What cannot be asked at all is a Promise that is rejected, in
      // every engine, as what is not answered is.
      Promise.resolve().then(() => ask(url, how)).then(async (answer) => {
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
    // What a function of a JavaScript module gave, where a Promise was
    // declared: one of the engine's, or a value, which is what it comes
    // to at once.
    adopt: (x) => {
      const p = make();
      const whose = turn();
      count(1);
      Promise.resolve(real(x)).then((value) => {
        p.value = value;
        settle(p);
        count(-1);
      }, (e) => whose.fail(e));
      return p;
    },
    value: (/** @type {Waited} */ p) => held(p.value),
    // The same for a program that asks what became of it: one that is
    // rejected comes to that, as text, and `reached` says which it was.
    wait: (x) => {
      const p = make();
      count(1);
      Promise.resolve(real(x)).then((value) => {
        p.value = value;
      }, (e) => {
        p.status = -1;
        p.value = shown(e);
      }).then(() => {
        settle(p);
        count(-1);
      });
      return p;
    },
    reached: (/** @type {Waited} */ p) => p.status < 0 ? 0 : 1,
    // What a function of a library's gives where it gives a Promise: the
    // engine's own, of the value that `fill` puts in `p`. What stops the
    // function on the way there is what it is rejected with.
    give: (/** @type {Waited} */ p) =>
      new Promise((done, fail) => {
        const whose = turn();
        const before = whose.fail;
        whose.fail = fail;
        p.promise.then(() => {
          whose.fail = before;
          done(p.value);
        });
      }),
    fill: (/** @type {Waited} */ p, x) => {
      p.value = real(x);
      settle(p);
    },
  };
  return made;
}

// Keeps the engine waiting for `ms` milliseconds: asleep where it may
// sleep, which a page's own thread may not, and looking at the clock
// until then where it may not.
/** @param {number} ms */
export function wait(ms) {
  if (!(ms > 0)) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch (_) {
    const until = performance.now() + ms;
    while (performance.now() < until);
  }
}

/**
 * Whether `e` is what an engine throws when calls nest deeper than its
 * stack: V8 and JavaScriptCore a RangeError, SpiderMonkey its own error.
 * @param {unknown} e
 */
function tooDeep(e) {
  return e instanceof Error &&
    /maximum call stack|too much recursion/i.test(e.message);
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
  const environ = Object.entries(host.env ?? {}).map(([name, value]) =>
    encoder.encode(name + "=" + value + "\0")
  );
  // Open files: their contents and how far they have been read.
  /** @type {Map<number, { data: Uint8Array, at: number }>} */
  const files = new Map();
  // Files being written: where they go and what has been written so far.
  /** @type {Map<number, { path: string, chunks: Uint8Array[] }>} */
  const writing = new Map();
  // And those that are read and written in pieces, wherever they are.
  /** @type {Map<number, OpenFile>} */
  const open = new Map();
  const openFile = host.open?.bind(host) ?? wholly(host);
  const DIRS = new Map([[3, "."], [4, "/"]]);
  // The path that a program gives as those bytes of its memory, found in the
  // directory `dir`.
  /** @type {(dir: number, path: number, length: number) => string} */
  const pathAt = (dir, path, length) =>
    (dir === 4 ? "/" : "") + new TextDecoder().decode(
      new Uint8Array(memory.buffer, path, length),
    );
  // The directories that are being listed: the names that each has.
  /** @type {Map<number, Uint8Array[]>} */
  const listing = new Map();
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
  // A trap, or what JavaScript threw: whoever waits for the end is told,
  // and if nobody does, the engine is.
  const failed = (/** @type {unknown} */ e) => {
    over = true;
    if (asked.length === 0) throw e;
    for (const a of asked.splice(0)) a.fail(e);
  };
  const sayTooDeep = () => {
    host.error(encoder.encode("calls nest too deeply\n"));
    return 134;
  };
  /** @type {Turn} */
  const turn = {
    call: (id) => {
      if (over) return;
      try {
        enter(id);
      } catch (e) {
        if (exiting.length > 0 && e === exiting[0]) {
          over = true;
          status = exiting[0].status;
          return;
        }
        if (tooDeep(e)) {
          over = true;
          status = sayTooDeep();
          return;
        }
        failed(e);
      }
    },
    fail: (e) => {
      if (!over) failed(e);
    },
  };
  const promise = jsPromise(() => memory, () => turn, (n) => {
    pending += n;
    settled();
  }, host.fetch ?? ((url, how) => fetch(url, how)));
  const value = jsValue(() => memory, host.about);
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
    // At a place in a file, where `File` reads and writes: one piece each.
    fd_pread(fd, iovs, _iovsLen, at, nread) {
      const view = new DataView(memory.buffer);
      const n = open.get(fd)?.read(
        new Uint8Array(
          memory.buffer,
          view.getUint32(iovs, true),
          view.getUint32(iovs + 4, true),
        ),
        Number(at),
      ) ?? -BADF;
      if (n < 0) return -n;
      view.setUint32(nread, n, true);
      return 0;
    },
    fd_pwrite(fd, iovs, _iovsLen, at, nwritten) {
      const view = new DataView(memory.buffer);
      const n = open.get(fd)?.write(
        new Uint8Array(
          memory.buffer,
          view.getUint32(iovs, true),
          view.getUint32(iovs + 4, true),
        ),
        Number(at),
      ) ?? -BADF;
      if (n < 0) return -n;
      view.setUint32(nwritten, n, true);
      return 0;
    },
    // Only the size is asked for.
    fd_filestat_get(fd, into) {
      const n = open.get(fd)?.size() ?? -BADF;
      if (n < 0) return -n;
      new DataView(memory.buffer).setBigUint64(into + 32, BigInt(n), true);
      return 0;
    },
    fd_close(fd) {
      const piecewise = open.get(fd);
      if (piecewise !== undefined) {
        open.delete(fd);
        return -piecewise.close();
      }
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
      return files.delete(fd) || listing.delete(fd) ? 0 : BADF;
    },
    // Only the kind is asked for: 4, a regular file, which is all that
    // `readFile` hands over.
    // A file is a file, 4, and a standard stream a character device, 2,
    // if it is a terminal, or else a kind the host does not say, 0.
    fd_fdstat_get(fd, into) {
      const stdio = fd >= 0 && fd <= 2;
      if (!stdio && !files.has(fd) && !writing.has(fd) && !open.has(fd)) {
        return BADF;
      }
      new Uint8Array(memory.buffer, into, 24).fill(0)[0] = !stdio
        ? 4
        : host.terminal?.(fd)
        ? 2
        : 0;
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
      rights,
      _inheriting,
      _fdflags,
      opened,
    ) {
      if (!DIRS.has(dir)) return BADF;
      const name = pathAt(dir, path, pathLen);
      // Flag 2 is for a directory, which is opened to be listed.
      if ((oflags & 2) !== 0) {
        const names = host.list?.(name) ?? 52;
        if (typeof names === "number") return names;
        listing.set(nextFd, names.map((n) => encoder.encode(n)));
        new DataView(memory.buffer).setUint32(opened, nextFd, true);
        nextFd++;
        return 0;
      }
      // The right to ask how large it is, bit 21, is what `File` asks for,
      // and bit 6 that to write.
      if ((rights & 0x200000n) !== 0n) {
        const how = (oflags & 1) !== 0 ? 2 : (rights & 64n) !== 0n ? 1 : 0;
        const file = openFile(name, how);
        if (typeof file === "number") return file;
        open.set(nextFd, file);
        new DataView(memory.buffer).setUint32(opened, nextFd, true);
        nextFd++;
        return 0;
      }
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
      return host.makeDirectory(pathAt(dir, path, pathLen));
    },
    // 52 is WASI's number for what is not supported.
    path_unlink_file(dir, path, pathLen) {
      if (!DIRS.has(dir)) return BADF;
      return host.remove?.(pathAt(dir, path, pathLen), false) ?? 52;
    },
    path_remove_directory(dir, path, pathLen) {
      if (!DIRS.has(dir)) return BADF;
      return host.remove?.(pathAt(dir, path, pathLen), true) ?? 52;
    },
    // Only what it is, its size and when it was changed are asked for.
    path_filestat_get(dir, _flags, path, pathLen, into) {
      if (!DIRS.has(dir)) return BADF;
      const info = host.info?.(pathAt(dir, path, pathLen)) ?? 52;
      if (typeof info === "number") return info;
      new Uint8Array(memory.buffer, into, 64).fill(0)[16] =
        info.kind === "directory" ? 3 : info.kind === "file" ? 4 : 0;
      const view = new DataView(memory.buffer);
      view.setBigUint64(into + 32, BigInt(info.size), true);
      view.setBigUint64(
        into + 48,
        BigInt(Math.round(info.modified * 1000)) * 1000n,
        true,
      );
      return 0;
    },
    // The place of an entry is how many come before the next.
    fd_readdir(fd, into, room, from, used) {
      const names = listing.get(fd);
      if (names === undefined) return BADF;
      const memoryNow = new Uint8Array(memory.buffer, into, room);
      let at = 0;
      for (let i = Number(from); i < names.length && at < room; i++) {
        const entry = new Uint8Array(24 + names[i].length);
        const view = new DataView(entry.buffer);
        view.setBigUint64(0, BigInt(i + 1), true);
        view.setUint32(16, names[i].length, true);
        entry.set(names[i], 24);
        memoryNow.set(entry.subarray(0, room - at), at);
        at = Math.min(room, at + entry.length);
      }
      new DataView(memory.buffer).setUint32(used, at, true);
      return 0;
    },
    args_sizes_get(count, size) {
      const view = new DataView(memory.buffer);
      view.setUint32(count, argv.length, true);
      view.setUint32(size, argv.reduce((n, a) => n + a.length, 0), true);
      return 0;
    },
    environ_sizes_get(count, size) {
      const view = new DataView(memory.buffer);
      view.setUint32(count, environ.length, true);
      view.setUint32(size, environ.reduce((n, e) => n + e.length, 0), true);
      return 0;
    },
    environ_get(pointers, buffer) {
      const view = new DataView(memory.buffer);
      for (let i = 0; i < environ.length; i++) {
        view.setUint32(pointers + i * 4, buffer, true);
        new Uint8Array(memory.buffer, buffer, environ[i].length).set(
          environ[i],
        );
        buffer += environ[i].length;
      }
      return 0;
    },
    random_get(buffer, len) {
      crypto.getRandomValues(new Uint8Array(memory.buffer, buffer, len));
      return 0;
    },
    // Clock 0 tells the time of day, since the start of 1970; every other
    // is the one that only goes forward. Both are in nanoseconds.
    clock_time_get(id, _precision, into) {
      new DataView(memory.buffer).setBigUint64(
        into,
        id === 0
          ? BigInt(Date.now()) * 1000000n
          : BigInt(Math.round(performance.now() * 1e6)),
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
    /** @type {WebAssembly.Imports} */
    imports: { wasi_snapshot_preview1: wasi, bigint, promise, value },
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
        if (exiting.length > 0 && e === exiting[0]) status = exiting[0].status;
        else if (tooDeep(e)) status = sayTooDeep();
        else throw e;
      }
      return status;
    },
    // The same for a library, which has no end. What it gives out is given
    // with the errors it has: see `library`.
    /** @param {WebAssembly.Instance} instance */
    open(instance) {
      const given = instance.exports;
      memory = /** @type {WebAssembly.Memory} */ (given.memory);
      const length = /** @type {WebAssembly.Global | undefined} */ (
        given._error
      );
      /** @param {unknown} e */
      const why = (e) => {
        if (length !== undefined && length.value > 0) {
          const said = new Uint8Array(memory.buffer, 64, length.value).slice();
          length.value = 0;
          return new Error(new TextDecoder().decode(said), { cause: e });
        }
        if (!exiting.includes(/** @type {{ status: number }} */ (e))) return e;
        const { status } = /** @type {{ status: number }} */ (e);
        exiting.length = 0;
        return new Error("the library ended with the status " + status);
      };
      /** @param {(...args: unknown[]) => unknown} f */
      const telling = (f) => (/** @type {unknown[]} */ ...args) => {
        try {
          return f(...args);
        } catch (e) {
          throw why(e);
        }
      };
      /** @type {Record<string, (...args: any[]) => any>} */
      const out = {};
      for (const [name, f] of Object.entries(given)) {
        if (typeof f !== "function") continue;
        const told = telling(/** @type {() => unknown} */ (f));
        if (name === "_initialize") told();
        else out[name] = told;
      }
      return out;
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
  for (const { module: from } of WebAssembly.Module.imports(module)) {
    if (!(from in made.imports)) {
      throw new LoadError(
        "`" + from + "` is a JavaScript module, which takes time to " +
          "load: `runAsync` runs a program that uses one",
      );
    }
  }
  return made.start(new WebAssembly.Instance(module, made.imports));
}

/**
 * What a library, a module built with `--lib`, gives out: its functions by
 * their names, once its top-level variables are set. A mistake that stops
 * one, such as an index out of range, is an Error that says what tsugi
 * says of it, and the engine's own error is its `cause`. `host` is the
 * world the library sees, if it prints or reads: one in memory if none is
 * given. A library that imports nothing can do without this: what
 * `WebAssembly.instantiate` gives is ready. One built with `--js` too has
 * a JavaScript file of its own that does all this.
 * @param {Uint8Array | WebAssembly.Module} wasm
 * @param {Host} [host]
 */
export async function library(wasm, host = memoryHost()) {
  const made = prepare(host);
  const module = wasm instanceof WebAssembly.Module
    ? wasm
    : await WebAssembly.compile(/** @type {BufferSource} */ (wasm));
  for (const { module: from } of WebAssembly.Module.imports(module)) {
    if (from === "wasi_snapshot_preview1") continue;
    throw new LoadError(
      "a library built with `--js` is used by the `.js` file beside it",
    );
  }
  return made.open(await WebAssembly.instantiate(module, made.imports));
}

// Why a program did not start: a JavaScript module it uses is not there,
// or has not the function the program calls.
export class LoadError extends Error {}

// What `module` imports: `imports`, and the functions it uses of
// JavaScript modules, each loaded by its name as `load` does it.
/**
 * @param {WebAssembly.Module} module
 * @param {WebAssembly.Imports} imports
 * @param {Host["load"]} load
 */
async function withModules(module, imports, load) {
  /** @type {WebAssembly.Imports} */
  const all = { ...imports };
  /** @type {Map<string, Record<string, unknown>>} */
  const loaded = new Map();
  for (const { module: from, name } of WebAssembly.Module.imports(module)) {
    if (from in imports) continue;
    if (load === undefined) {
      throw new LoadError(
        "`" + from + "` is a JavaScript module, and this host loads none",
      );
    }
    let space = loaded.get(from);
    if (space === undefined) {
      try {
        space = await load(from);
      } catch (e) {
        throw new LoadError(
          "cannot load `" + from + "`: " + /** @type {Error} */ (e).message,
        );
      }
      loaded.set(from, space);
      all[from] = {};
    }
    const f = space[name];
    if (typeof f !== "function") {
      throw new LoadError("`" + from + "` has no function `" + name + "`");
    }
    all[from][name] = /** @type {WebAssembly.ImportValue} */ (f);
  }
  return all;
}

/**
 * The same, with the module compiled off the main thread, which a browser
 * asks of a page for any module but a small one. A module already
 * compiled, a `WebAssembly.Module`, is taken as it is. The statements of
 * the program run to their end before anything else does; the status is
 * given once what they put off is done too: what waits for a Promise, a
 * timer or `fetch`, in a program built with `--js`. The JavaScript modules
 * that the program uses are loaded first, by `host.load`.
 * @param {Uint8Array | WebAssembly.Module} wasm
 * @param {Host} host
 */
export async function runAsync(wasm, host) {
  const made = prepare(host);
  const module = wasm instanceof WebAssembly.Module
    ? wasm
    : await WebAssembly.compile(/** @type {BufferSource} */ (wasm));
  const imports = await withModules(module, made.imports, host.load);
  made.start(await WebAssembly.instantiate(module, imports));
  return await made.finish();
}

// What opens files in pieces for a host that has only whole ones: each piece
// is read from the file as it is then, and written with the rest of it.
/**
 * @param {Pick<Host, "readFile" | "writeFile">} host
 * @returns {NonNullable<Host["open"]>}
 */
function wholly(host) {
  // The buffers made here, which have room for more to be written.
  const roomy = new WeakSet();
  return (path, how) => {
    if (how === 2) {
      const failed = host.writeFile(path, new Uint8Array(0));
      if (failed !== 0) return failed;
    }
    const first = host.readFile(path);
    if (typeof first === "number") return first;
    return {
      size: () => {
        const data = host.readFile(path);
        return typeof data === "number" ? -data : data.length;
      },
      read: (into, at) => {
        const data = host.readFile(path);
        if (typeof data === "number") return -data;
        const piece = data.subarray(at, at + into.length);
        into.set(piece);
        return piece.length;
      },
      write: (from, at) => {
        let data = host.readFile(path);
        if (typeof data === "number") return -data;
        const end = Math.max(data.length, at + from.length);
        if (!roomy.has(data.buffer) || end > data.buffer.byteLength) {
          const room = new Uint8Array(Math.max(end, 2 * data.length));
          room.set(data);
          roomy.add(room.buffer);
          data = room;
        }
        const whole = new Uint8Array(data.buffer, 0, end);
        whole.set(from, at);
        const failed = host.writeFile(path, whole);
        return failed === 0 ? from.length : -failed;
      },
      close: () => 0,
    };
  };
}

// `remove`, `list` and `info` of a Host whose files are `files`, by their
// whole paths. A directory is there if a file is in it, and cannot be removed.
/** @param {Map<string, Uint8Array>} files */
export function inMemory(files) {
  // The path without what says nothing: `./a//b/` is `a/b`, and `.` is ``.
  /** @param {string} path */
  const plain = (path) =>
    (path[0] === "/" ? "/" : "") +
    path.split("/").filter((part) => part !== "" && part !== ".").join("/");
  /** @param {string} path */
  const found = (path) => {
    for (const [name, data] of files) {
      if (plain(name) === plain(path)) return { name, data };
    }
  };
  /** @param {string} path */
  const within = (path) => {
    const base = plain(path);
    const head = base === "" || base === "/" ? base : base + "/";
    /** @type {Set<string>} */
    const names = new Set();
    for (const name of files.keys()) {
      const whole = plain(name);
      if (whole[0] === "/" && head === "") continue;
      if (whole.startsWith(head) && whole !== head) {
        names.add(whole.slice(head.length).split("/")[0]);
      }
    }
    return [...names];
  };
  return {
    // 44 is not there, 54 no directory, 31 a directory and 55 not empty.
    /** @type {(path: string, directory: boolean) => number} */
    remove: (path, directory) => {
      const file = found(path);
      if (file === undefined) {
        return within(path).length === 0 ? 44 : directory ? 55 : 31;
      }
      if (directory) return 54;
      files.delete(file.name);
      return 0;
    },
    /** @type {(path: string) => string[] | number} */
    list: (path) => {
      if (found(path) !== undefined) return 54;
      const names = within(path);
      return names.length === 0 && plain(path) !== "" ? 44 : names;
    },
    /** @type {(path: string) => PathInfo | number} */
    info: (path) => {
      const size = found(path)?.data.length;
      if (size !== undefined) return { kind: "file", size, modified: 0 };
      if (within(path).length === 0 && plain(path) !== "") return 44;
      return { kind: "directory", size: 0, modified: 0 };
    },
  };
}

/**
 * A world that is all in memory: `files` by their paths, which the program
 * reads from and writes to, `input` as its standard input, and what it
 * prints handed to `write` and `error`, or dropped. `load` is how it gets
 * a JavaScript module, which is nothing in memory, if it does, and `fetch`
 * what it asks a server with, if not the engine's. `env` and `about` are
 * the Host's, if they are given.
 * @param {{
 *   files?: Map<string, Uint8Array>,
 *   args?: string[],
 *   input?: Uint8Array,
 *   write?: (bytes: Uint8Array) => void,
 *   error?: (bytes: Uint8Array) => void,
 *   load?: Host["load"],
 *   fetch?: Host["fetch"],
 *   env?: Host["env"],
 *   about?: Host["about"],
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
    ...inMemory(files),
    load: given.load,
    fetch: given.fetch,
    env: given.env,
    about: given.about,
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
 * `load(path)`, the JavaScript module in the file at that path;
 * `compiler`, where the compiler's module is; and `warn(text)`. A program
 * uses a JavaScript module by its path from the program's file, the module
 * or the source that was named.
 * @param {string[]} args
 * @param {{
 *   host: (args: string[]) => Host,
 *   read: (path: string) => Uint8Array,
 *   load: (path: string) => Promise<Record<string, unknown>>,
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
  const dir = file.slice(0, file.lastIndexOf("/") + 1);
  /** @type {Host} */
  const host = {
    ...shell.host(rest),
    load: (name) => shell.load(dir + name),
  };
  /** @param {Uint8Array | undefined} wasm */
  const started = async (wasm) => {
    if (wasm === undefined) return 1;
    try {
      return await runAsync(wasm, host);
    } catch (e) {
      if (!(e instanceof LoadError)) throw e;
      shell.warn(file + ": " + e.message);
      return 1;
    }
  };
  if (!file.endsWith(".tsugi")) return await started(read(file));
  const compiler = read(shell.compiler);
  if (compiler === undefined) return 1;
  return await started(build(compiler, file, shell.host([]), js));
}
