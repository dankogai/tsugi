// Golden tests. Each tests/NAME.tsugi is compiled, or tests/NAME/main.tsugi
// when NAME is a directory (a program made of several modules), then:
//   tests/NAME.out  the program must run and print exactly this
//   tests/NAME.err  compilation must fail with exactly this message
// A program that runs gets tests/NAME.in as its standard input and the lines
// of tests/NAME.args as its command line, where those exist, and reads files
// from tests/. What it writes to standard error must be tests/NAME.stderr
// and its exit status the number in tests/NAME.status; without those files,
// nothing and 0. Files it writes are kept in memory, where it can read them
// back; a path with `forbidden` in it cannot be written.

import { CompileError } from "./ast.ts";
import { compileToWasm, errno, formatError, run } from "./compile.ts";

const dir = new URL("./tests/", import.meta.url);

function read(name: string): string | undefined {
  try {
    return Deno.readTextFileSync(new URL(name, dir));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
}

function equal(actual: string, expected: string) {
  if (actual !== expected) {
    throw new Error(
      "expected:\n" + expected + "\nactual:\n" + actual,
    );
  }
}

const names = [...Deno.readDirSync(dir)]
  .filter((entry) => entry.isDirectory || entry.name.endsWith(".tsugi"))
  .map((entry) => entry.isDirectory ? entry.name + "/main.tsugi" : entry.name)
  .sort();

for (const name of names) {
  Deno.test(name, () => {
    const base = name.replace(/(\/main)?\.tsugi$/, "");
    const out = read(base + ".out");
    const err = read(base + ".err");
    if ((out === undefined) === (err === undefined)) {
      throw new Error(
        "need exactly one of " + base + ".out and " + base + ".err",
      );
    }
    let wasm: Uint8Array;
    try {
      wasm = compileToWasm(name, read);
    } catch (e) {
      if (!(e instanceof CompileError) || err === undefined) throw e;
      equal(formatError(name, e) + "\n", err);
      return;
    }
    if (out === undefined) {
      throw new Error("compiled, but an error was expected");
    }
    const chunks: string[] = [];
    const decoder = new TextDecoder();
    const stdin = new TextEncoder().encode(read(base + ".in") ?? "");
    let at = 0;
    const errors: string[] = [];
    const errDecoder = new TextDecoder();
    const written = new Map<string, Uint8Array>();
    const status = run(wasm, {
      error: (bytes) => errors.push(errDecoder.decode(bytes, { stream: true })),
      writeFile: (path, data) => {
        // 2 is WASI's number for what is not allowed.
        if (path.includes("forbidden")) return 2;
        written.set(path, data);
        return 0;
      },
      write: (bytes) => chunks.push(decoder.decode(bytes, { stream: true })),
      args: [name].concat(
        (read(base + ".args") ?? "").split("\n").slice(0, -1),
      ),
      stdin: (into) => {
        const n = Math.min(into.length, stdin.length - at);
        into.set(stdin.subarray(at, at + n));
        at += n;
        return n;
      },
      readFile: (path) => {
        const mine = written.get(path);
        if (mine !== undefined) return mine;
        try {
          return Deno.readFileSync(new URL(path, dir));
        } catch (e) {
          return errno(e);
        }
      },
    });
    equal(chunks.join(""), out);
    equal(errors.join(""), read(base + ".stderr") ?? "");
    equal(String(status) + "\n", read(base + ".status") ?? "0\n");
  });
}
