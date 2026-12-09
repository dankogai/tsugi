// The host of a tsugi program in a JavaScript engine: WASI as far as the
// runtime prelude asks for it, and the engine's BigInt for a program built
// with `--js`. It needs nothing of the compiler, and run by itself it runs
// a module:
//
//   deno run --allow-read --allow-write host.ts FILE.wasm [ARG...]
//
// which is what ../bin/tsugi-js does.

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

// The BigInt of this engine, for a program built to use it: what the
// module `bigint` of its imports is. `memory` gives the program's memory,
// which text crosses through.
export function jsBigInt(memory: () => WebAssembly.Memory) {
  // The digits `text` made, for `textCopy`, and what `parsePart` gathers.
  let digits = "";
  let parsing = "";
  const bytes = (at: number, n: number) =>
    new Uint8Array(memory().buffer, at, n);
  return {
    fromI64: (n: bigint) => n,
    toI64: (x: bigint) => BigInt.asIntN(64, x),
    toF64: (x: bigint) => Number(x),
    add: (x: bigint, y: bigint) => x + y,
    sub: (x: bigint, y: bigint) => x - y,
    mul: (x: bigint, y: bigint) => x * y,
    // Null for a division by zero, which the module makes a trap of.
    div: (x: bigint, y: bigint) => y === 0n ? null : x / y,
    rem: (x: bigint, y: bigint) => y === 0n ? null : x % y,
    neg: (x: bigint) => -x,
    abs: (x: bigint) => x < 0n ? -x : x,
    equals: (x: bigint, y: bigint) => x === y ? 1 : 0,
    less: (x: bigint, y: bigint) => x < y ? 1 : 0,
    sign: (x: bigint) => x < 0n ? -1n : x > 0n ? 1n : 0n,
    and: (x: bigint, y: bigint) => x & y,
    or: (x: bigint, y: bigint) => x | y,
    xor: (x: bigint, y: bigint) => x ^ y,
    not: (x: bigint) => ~x,
    shiftLeft: (x: bigint, n: bigint) => x << n,
    shiftRight: (x: bigint, n: bigint) => x >> n,
    pow: (x: bigint, n: bigint) => x ** n,
    // By squaring, a bit of the exponent at a time.
    powModulo: (x: bigint, e: bigint, p: bigint) => {
      let out = 1n % p;
      const bits = e.toString(2);
      for (let i = 0; i < bits.length; i++) {
        out = out * out % p;
        if (bits[i] === "1") out = out * x % p;
      }
      return out;
    },
    bits: (x: bigint) => {
      if (x === 0n) return 0n;
      const hex = (x < 0n ? -x : x).toString(16);
      return BigInt(hex.length * 4 - Math.clz32(parseInt(hex[0], 16)) + 28);
    },
    // What tsugi's own BigInt hashes to: its sign, then its 32-bit limbs
    // from the least.
    hash: (x: bigint) => {
      let h = x < 0n ? 1n : 0n;
      const hex = (x < 0n ? -x : x).toString(16);
      for (let end = x === 0n ? 0 : hex.length; end > 0; end -= 8) {
        const limb = BigInt(parseInt(hex.slice(Math.max(0, end - 8), end), 16));
        h = BigInt.asIntN(64, h * 1000003n + limb);
      }
      return h;
    },
    text: (x: bigint, radix: number) => {
      digits = x.toString(radix);
      return digits.length;
    },
    textCopy: (from: number, at: number, n: number) => {
      const into = bytes(at, n);
      for (let i = 0; i < n; i++) into[i] = digits.charCodeAt(from + i);
    },
    parsePart: (at: number, n: number) => {
      parsing += String.fromCharCode(...bytes(at, n));
    },
    parseEnd: () => {
      const text = parsing;
      parsing = "";
      return BigInt(text);
    },
  };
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
  const bigint = jsBigInt(() => memory);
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
    bigint,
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

// The world as the shell has it, for a program with the command line
// `args`: the standard streams, and files by the paths the program gives.
export function shellHost(args: string[]): Host {
  return {
    write: (bytes) => {
      try {
        Deno.stdout.writeSync(bytes);
      } catch (e) {
        // Nobody reads any more: the program is done, as a signal would
        // have it.
        if (e instanceof Deno.errors.BrokenPipe) Deno.exit(141);
        throw e;
      }
    },
    error: (bytes) => Deno.stderr.writeSync(bytes),
    writeFile: (path, data) => {
      try {
        Deno.writeFileSync(path, data);
        return 0;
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

// Run by itself: the module named first, with the rest as its command line.
if (import.meta.main) {
  const [file] = Deno.args;
  if (file === undefined) {
    console.error("usage: host.ts FILE.wasm [ARG...]");
    Deno.exit(2);
  }
  let wasm: Uint8Array;
  try {
    wasm = Deno.readFileSync(file);
  } catch (e) {
    console.error(file + ": cannot read: " + (e as Error).message);
    Deno.exit(1);
  }
  Deno.exit(run(wasm, shellHost(Deno.args)));
}
