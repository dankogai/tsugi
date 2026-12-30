// The host of a tsugi program on Node, and on Bun, which has Node's
// modules: the world as the shell has it, and run by itself, tsugi.js's
// command line.
//
//   node node.js FILE.wasm [ARG...]
//   node node.js [--js] FILE.tsugi [ARG...]
//
// The second builds the program in memory, with the compiler kept in
// ../bootstrap/tsugi.wasm or the one that TSUGI_WASM names, and runs it.
// The engine has to know the garbage collector of WebAssembly, and for a
// program that uses `eval`, its exceptions as `try_table` has them.

// @ts-check

import fs from "node:fs";
import os from "node:os";
import process from "node:process";
import tty from "node:tty";
import { fileURLToPath, pathToFileURL } from "node:url";
import { command } from "./tsugi.js";

/**
 * WASI's number for what Node threw on reading or writing a file.
 * @param {unknown} e
 */
export function errno(e) {
  const code = /** @type {{ code?: string }} */ (e).code;
  if (code === "ENOENT") return 44;
  if (code === "EACCES" || code === "EPERM") return 2;
  if (code === "EISDIR") return 31;
  if (code === "ENOTDIR") return 54;
  if (code === "ENOTEMPTY") return 55;
  if (code === "ENOSPC") return 51;
  if (code === "EROFS") return 69;
  return 29;
}

/**
 * The world as the shell has it, for a program with the command line
 * `args`: the standard streams, files by the paths the program gives, the
 * environment, and what `Sys` says.
 * @param {string[]} args
 * @returns {import("./tsugi.js").Host}
 */
export function shellHost(args) {
  /** @param {number} fd @param {Uint8Array} bytes */
  const all = (fd, bytes) => {
    let at = 0;
    while (at < bytes.length) {
      try {
        at += fs.writeSync(fd, bytes, at);
      } catch (e) {
        const code = /** @type {{ code?: string }} */ (e).code;
        // A pipe that is full for now is tried again. One that nobody
        // reads any more ends the program, as a signal would have it.
        if (code === "EAGAIN") continue;
        if (code === "EPIPE") process.exit(141);
        throw e;
      }
    }
  };
  /** @type {Record<string, string>} */
  const env = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) env[name] = value;
  }
  // Bun runs this file too, and says so.
  const bun = process.versions.bun;
  return {
    env,
    terminal: (fd) => tty.isatty(fd),
    about: {
      platform: process.platform,
      arch: process.arch,
      host: bun ? "bun " + bun : "node " + process.versions.node,
      pid: process.pid,
      cwd: process.cwd(),
      cpus: os.availableParallelism?.() ?? os.cpus().length,
    },
    write: (bytes) => all(1, bytes),
    error: (bytes) => all(2, bytes),
    writeFile: (path, data) => {
      try {
        fs.writeFileSync(path, data);
        return 0;
      } catch (e) {
        return errno(e);
      }
    },
    open: (path, how) => {
      try {
        const fd = fs.openSync(path, ["r", "r+", "w+"][how]);
        if (fs.fstatSync(fd).isDirectory()) {
          fs.closeSync(fd);
          // 31 is WASI's number for a directory.
          return 31;
        }
        /** @type {(f: () => number) => number} */
        const tried = (f) => {
          try {
            return f();
          } catch (e) {
            return -errno(e);
          }
        };
        return {
          size: () => tried(() => fs.fstatSync(fd).size),
          read: (into, at) =>
            tried(() => fs.readSync(fd, into, 0, into.length, at)),
          write: (from, at) =>
            tried(() => fs.writeSync(fd, from, 0, from.length, at)),
          close: () =>
            tried(() => {
              fs.closeSync(fd);
              return 0;
            }),
        };
      } catch (e) {
        return errno(e);
      }
    },
    makeDirectory: (path) => {
      try {
        fs.mkdirSync(path);
        return 0;
      } catch (e) {
        const code = /** @type {{ code?: string }} */ (e).code;
        // 20 is WASI's number for what is there already.
        return code === "EEXIST" ? 20 : errno(e);
      }
    },
    remove: (path, directory) => {
      try {
        if (directory) fs.rmdirSync(path);
        else fs.unlinkSync(path);
        return 0;
      } catch (e) {
        return errno(e);
      }
    },
    list: (path) => {
      try {
        return fs.readdirSync(path);
      } catch (e) {
        return errno(e);
      }
    },
    info: (path) => {
      try {
        const is = fs.statSync(path);
        return {
          kind: is.isDirectory() ? "directory" : is.isFile() ? "file" : "other",
          size: is.size,
          modified: is.mtimeMs,
        };
      } catch (e) {
        return errno(e);
      }
    },
    args,
    stdin: (into) => {
      while (true) {
        try {
          return fs.readSync(0, into, 0, into.length, null);
        } catch (e) {
          const code = /** @type {{ code?: string }} */ (e).code;
          // Nothing there yet, on a terminal or a pipe that is slow.
          if (code === "EAGAIN") continue;
          // The end of the input, as some systems say it.
          if (code === "EOF") return 0;
          throw e;
        }
      }
    },
    // Paths mean what they mean to the shell: relative to where it is.
    readFile: (path) => {
      try {
        return fs.readFileSync(path);
      } catch (e) {
        return errno(e);
      }
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const compiler = process.env.TSUGI_WASM ??
    fileURLToPath(new URL("../bootstrap/tsugi.wasm", import.meta.url));
  process.exit(
    await command(process.argv.slice(2), {
      host: shellHost,
      read: (path) => fs.readFileSync(path),
      load: (path) => import(pathToFileURL(path).href),
      compiler,
      warn: (text) => console.error(text),
    }),
  );
}
