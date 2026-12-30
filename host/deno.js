// The host of a tsugi program on Deno: the world as the shell has it, and
// run by itself, tsugi.js's command line.
//
//   deno run --allow-read --allow-write --allow-env deno.js FILE.wasm [ARG...]
//   ... deno.js [--js] FILE.tsugi [ARG...]
//
// The second builds the program in memory, with the compiler kept in
// ../bootstrap/tsugi.wasm or the one that TSUGI_WASM names, and runs it.
// ../bin/tsugi-js is this.

// @ts-check

import { pathToFileURL } from "node:url";
import { command } from "./tsugi.js";

/**
 * WASI's number for what Deno threw on reading or writing a file.
 * @param {unknown} e
 */
export function errno(e) {
  if (e instanceof Deno.errors.NotFound) return 44;
  if (e instanceof Deno.errors.PermissionDenied) return 2;
  if (e instanceof Deno.errors.NotCapable) return 76;
  if (e instanceof Deno.errors.IsADirectory) return 31;
  if (e instanceof Deno.errors.NotADirectory) return 54;
  const code = /** @type {{ code?: string }} */ (e).code;
  if (code === "ENOTEMPTY") return 55;
  if (code === "ENOSPC") return 51;
  if (code === "EROFS") return 69;
  return 29;
}

// Deno's names for a system and a machine, as Node has them.
/** @type {Record<string, string>} */
const PLATFORM = { windows: "win32" };
/** @type {Record<string, string>} */
const ARCH = { x86_64: "x64", aarch64: "arm64" };

/**
 * Whether Deno was let do this, without asking whoever runs it.
 * @param {Deno.PermissionDescriptor} what
 */
const granted = (what) => Deno.permissions.querySync(what).state === "granted";

/**
 * The world as the shell has it, for a program with the command line
 * `args`: the standard streams, files by the paths the program gives, the
 * environment if Deno was let read it, and what `Sys` says.
 * @param {string[]} args
 * @returns {import("./tsugi.js").Host}
 */
export function shellHost(args) {
  const streams = [Deno.stdin, Deno.stdout, Deno.stderr];
  // writeSync may write less than it is given, when a pipe takes no more
  // for now: what is left is written again until it is all written.
  /**
   * @param {{ writeSync(p: Uint8Array): number }} to
   * @param {Uint8Array} bytes
   */
  const all = (to, bytes) => {
    let at = 0;
    while (at < bytes.length) {
      try {
        at += to.writeSync(bytes.subarray(at));
      } catch (e) {
        // A pipe that is full for now is tried again.
        if (e instanceof Deno.errors.WouldBlock) continue;
        throw e;
      }
    }
  };
  return {
    env: granted({ name: "env" }) ? Deno.env.toObject() : {},
    terminal: (fd) => streams[fd]?.isTerminal() ?? false,
    about: {
      platform: PLATFORM[Deno.build.os] ?? Deno.build.os,
      arch: ARCH[Deno.build.arch] ?? Deno.build.arch,
      host: "deno " + Deno.version.deno,
      pid: Deno.pid,
      cwd: granted({ name: "read" }) ? Deno.cwd() : undefined,
      cpus: navigator.hardwareConcurrency,
    },
    write: (bytes) => {
      try {
        all(Deno.stdout, bytes);
      } catch (e) {
        // Nobody reads any more: the program is done, as a signal would
        // have it.
        if (e instanceof Deno.errors.BrokenPipe) Deno.exit(141);
        throw e;
      }
    },
    error: (bytes) => all(Deno.stderr, bytes),
    writeFile: (path, data) => {
      try {
        Deno.writeFileSync(path, data);
        return 0;
      } catch (e) {
        return errno(e);
      }
    },
    open: (path, how) => {
      try {
        const file = Deno.openSync(
          path,
          how === 2
            ? { read: true, write: true, create: true, truncate: true }
            : { read: true, write: how === 1 },
        );
        if (file.statSync().isDirectory) {
          file.close();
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
        /** @param {number} at */
        const seek = (at) => file.seekSync(at, Deno.SeekMode.Start);
        return {
          size: () => tried(() => file.statSync().size),
          read: (into, at) =>
            tried(() => {
              seek(at);
              return file.readSync(into) ?? 0;
            }),
          write: (from, at) =>
            tried(() => {
              seek(at);
              return file.writeSync(from);
            }),
          close: () =>
            tried(() => {
              file.close();
              return 0;
            }),
        };
      } catch (e) {
        return errno(e);
      }
    },
    makeDirectory: (path) => {
      try {
        Deno.mkdirSync(path);
        return 0;
      } catch (e) {
        // 20 is WASI's number for what is there already.
        return e instanceof Deno.errors.AlreadyExists ? 20 : errno(e);
      }
    },
    remove: (path, directory) => {
      try {
        // Deno removes either, and 31 and 54 are WASI's numbers for a
        // directory and for what is none.
        const is = Deno.lstatSync(path).isDirectory;
        if (is !== directory) return is ? 31 : 54;
        Deno.removeSync(path);
        return 0;
      } catch (e) {
        return errno(e);
      }
    },
    list: (path) => {
      try {
        return Array.from(Deno.readDirSync(path), (entry) => entry.name);
      } catch (e) {
        return errno(e);
      }
    },
    info: (path) => {
      try {
        const is = Deno.statSync(path);
        return {
          kind: is.isDirectory ? "directory" : is.isFile ? "file" : "other",
          size: is.size,
          modified: is.mtime?.getTime() ?? 0,
        };
      } catch (e) {
        return errno(e);
      }
    },
    args,
    stdin: (into) => Deno.stdin.readSync(into) ?? 0,
    // Paths mean what they mean to the shell: relative to where it is.
    readFile: (path) => {
      try {
        return Deno.readFileSync(path);
      } catch (e) {
        return errno(e);
      }
    },
  };
}

if (import.meta.main) {
  const compiler = Deno.env.get("TSUGI_WASM") ??
    new URL("../bootstrap/tsugi.wasm", import.meta.url).pathname;
  Deno.exit(
    await command(Deno.args, {
      host: shellHost,
      read: (path) => Deno.readFileSync(path),
      load: (path) => import(pathToFileURL(path).href),
      compiler,
      warn: (text) => console.error(text),
    }),
  );
}
