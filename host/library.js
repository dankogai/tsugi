// What `tsugi build --lib --js` writes beside a library, `shapes.js` beside
// `shapes.wasm`, is made of this file and of the parts of tsugi.js that it
// uses: of each only what the library asks for. stage0/glue.ts takes them
// apart, by the way they are laid out:
//
//   - a declaration at the left edge, with the comment above it, is a part;
//   - so is each function in `wasi` here and in the `made` of `jsBigInt`,
//     `jsValue` and `jsPromise` there, which the module imports by name;
//   - a part needs the others that it names, and types are left out.
//
// The last lines of such a file, which open the module and give out its
// functions, are written by the compiler. This file is no module to import:
// it is here to be read, formatted and checked as one.

// @ts-check

import { unfit, wait } from "./tsugi.js";

/** @typedef {import("./tsugi.js").Turn} Turn */

// What the module gives out.
/** @type {Record<string, any>} */
let exports = {};

const memory = () => exports.memory;

// The module beside this file: Node reads a file by other means than
// `fetch`, which a page and the others have for it.
/**
 * @param {URL} url
 * @returns {Promise<BufferSource>}
 */
async function load(url) {
  if (url.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return new Uint8Array(await readFile(url));
  }
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url + ": " + answer.status);
  return await answer.arrayBuffer();
}

/**
 * @param {URL} url
 * @param {WebAssembly.Imports} imports
 */
async function open(url, imports) {
  const { instance } = await WebAssembly.instantiate(await load(url), imports);
  exports = instance.exports;
}

// What JavaScript is told of `e`, which stopped a function: what tsugi says
// of a mistake is in the memory from 64 on, `_error` bytes of it.
/** @param {unknown} e */
function why(e) {
  const length = exports._error?.value ?? 0;
  if (length === 0) return e;
  const said = new Uint8Array(exports.memory.buffer, 64, length).slice();
  exports._error.value = 0;
  return new Error(new TextDecoder().decode(said), { cause: e });
}

// WebAssembly makes a number of what it is given where it takes one, 4 of
// "4" and `NaN` of nothing: only a number is let through.
/**
 * @param {unknown} x
 * @param {string} wanted
 */
function number(x, wanted) {
  return typeof x === "number" ? x : unfit(x, wanted);
}

/**
 * @param {(...given: any[]) => any} f
 * @param {any[]} given
 */
function call(f, ...given) {
  try {
    return f(...given);
  } catch (e) {
    throw why(e);
  }
}

// The same in a library that puts functions off, `asyncCall`. What a call
// puts off is a part of it, and what goes wrong there is what the Promise
// that the call gave is rejected with; or if it gave none, an error of the
// engine's that nobody caught.
/** @returns {Turn} */
function begin() {
  /** @type {Turn} */
  const mine = {
    call: (id) => {
      try {
        enter(mine, exports.asyncCall, id);
      } catch (e) {
        mine.fail(e);
      }
    },
    fail: (e) => {
      throw e;
    },
  };
  return mine;
}

let now = begin();

/**
 * @param {Turn} mine
 * @param {(...given: any[]) => any} f
 * @param {any[]} given
 */
function enter(mine, f, ...given) {
  const before = now;
  now = mine;
  try {
    return f(...given);
  } catch (e) {
    throw why(e);
  } finally {
    now = before;
  }
}

// How many calls are sure to come, and who waits for there to be none.
let pending = 0;

let idle = () => {};

/** @param {number} n */
function count(n) {
  pending += n;
  if (pending === 0) idle();
}

// Sets the variables at the top of the files, and waits for what they wait
// for.
/** @returns {Promise<void>} */
function start() {
  return new Promise((done, fail) => {
    const mine = begin();
    mine.fail = fail;
    idle = done;
    enter(mine, exports._initialize);
    if (pending === 0) done();
  });
}

// What the library prints goes to the console, a line at a time: what does
// not end in one is a line too, once what is running has ended.
const printed = [1, 2].map(() => ({ text: "", decoder: new TextDecoder() }));

/**
 * @param {number} fd
 * @param {Uint8Array} bytes
 */
function print(fd, bytes) {
  const to = printed[fd - 1];
  const say = (/** @type {string} */ line) =>
    fd === 1 ? console.log(line) : console.error(line);
  const lines = (to.text + to.decoder.decode(bytes, { stream: true }))
    .split("\n");
  const rest = lines.pop() ?? "";
  if (lines.length > 0) say(lines.join("\n"));
  if (to.text === "" && rest !== "") {
    queueMicrotask(() => {
      if (to.text !== "") say(to.text);
      to.text = "";
    });
  }
  to.text = rest;
}

// The world of a library is what JavaScript hands it: there is no file, no
// standard input and no command line. 8, 44 and 2 are WASI's numbers for
// what is not open, not there and not allowed.
/** @type {Record<string, (...given: any[]) => number>} */
const wasi = {
  fd_write: (fd, iovs, n, written) => {
    if (fd !== 1 && fd !== 2) return 8;
    const view = new DataView(exports.memory.buffer);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const at = view.getUint32(iovs + i * 8, true);
      const length = view.getUint32(iovs + i * 8 + 4, true);
      print(fd, new Uint8Array(exports.memory.buffer, at, length).slice());
      total += length;
    }
    view.setUint32(written, total, true);
    return 0;
  },
  fd_read: (fd, _iovs, _n, read) => {
    if (fd !== 0) return 8;
    new DataView(exports.memory.buffer).setUint32(read, 0, true);
    return 0;
  },
  fd_pread: () => 8,
  fd_pwrite: () => 8,
  fd_filestat_get: () => 8,
  fd_close: () => 8,
  fd_fdstat_get: (fd, into) => {
    if (fd < 0 || fd > 2) return 8;
    new Uint8Array(exports.memory.buffer, into, 24).fill(0);
    return 0;
  },
  fd_prestat_get: () => 8,
  fd_prestat_dir_name: () => 8,
  path_open: (_dir, _flags, _path, _length, how) => (how & 1) === 0 ? 44 : 2,
  path_create_directory: () => 2,
  path_unlink_file: () => 44,
  path_remove_directory: () => 44,
  path_filestat_get: () => 44,
  fd_readdir: () => 8,
  proc_exit: (status) => {
    throw new Error("the library ended with the status " + status);
  },
  args_sizes_get: (n, size) => {
    const view = new DataView(exports.memory.buffer);
    view.setUint32(n, 0, true);
    view.setUint32(size, 0, true);
    return 0;
  },
  args_get: () => 0,
  environ_sizes_get: (n, size) => {
    const view = new DataView(exports.memory.buffer);
    view.setUint32(n, 0, true);
    view.setUint32(size, 0, true);
    return 0;
  },
  environ_get: () => 0,
  random_get: (into, length) => {
    crypto.getRandomValues(
      new Uint8Array(exports.memory.buffer, into, length),
    );
    return 0;
  },
  // Clock 0 tells the time of day, and every other goes forward, both in
  // nanoseconds.
  clock_time_get: (id, _precision, into) => {
    new DataView(exports.memory.buffer).setBigUint64(
      into,
      id === 0
        ? BigInt(Date.now()) * 1000000n
        : BigInt(Math.round(performance.now() * 1e6)),
      true,
    );
    return 0;
  },
  // One subscription, to a clock: its time is waited for.
  poll_oneoff: (subscriptions, events, _n, happened) => {
    const view = new DataView(exports.memory.buffer);
    wait(Number(view.getBigUint64(subscriptions + 24, true)) / 1e6);
    view.setBigUint64(events, view.getBigUint64(subscriptions, true), true);
    view.setBigUint64(events + 8, 0n, true);
    view.setUint32(happened, 1, true);
    return 0;
  },
};

export { call, count, memory, now, open, start, wasi };
