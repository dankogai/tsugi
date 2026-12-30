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
//
// The programs of ../examples are tested the same way, each against the
// NAME.out beside it. The library there, mandelbrot, is no program, and
// compiler_test.ts builds it.
//
// A test whose name begins with `bigint`, `async` or `promise` is run
// twice: with tsugi's own BigInt and Promise, and built for a JavaScript
// engine, with the engine's. Both must print the same. So is a test with a
// tests/NAME.js.out, which is what it must print when it is built so.
//
// A test whose name begins with `js` is built for a JavaScript engine
// alone: it uses the functions of a JavaScript module, a file beside it.
//
// A test whose name begins with `lib` is a library, built with `--lib`. The
// JavaScript module beside it calls what the library gives out: its
// `test(lib, say)` is given that and how to print a line of tests/NAME.out.
// One that begins with `libjs` is built with `--js` too, and what is called,
// by tests/NAME.call.js, is the JavaScript file that is made beside it,
// whose types are to be tests/NAME.d.ts. If that does not open, `test` is
// given the error instead.
//
// With TSUGI_SHARD=K/N this run is one of N that share the tests: see
// shard.ts.
//
// No test reaches a server. What a program built for a JavaScript engine
// fetches from `echo:` is answered here, with what it was asked: see
// `echo` below.

import { CompileError } from "./ast.ts";
import {
  compileLibrary,
  compileToWasm,
  errno,
  formatError,
  library,
  run,
  runAsync,
} from "./compile.ts";
import { inMemory, memoryHost } from "../host/tsugi.js";
import { lead, mine } from "./shard.ts";

const tests = new URL("./tests/", import.meta.url);
const examples = new URL("../examples/", import.meta.url);
let dir = tests;

function read(name: string): string | undefined {
  try {
    return Deno.readTextFileSync(new URL(name, dir));
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return undefined;
    throw e;
  }
}

// What a server would answer to `fetch` of `echo:NAME`, if it said back
// what it was asked: the method, the name, the headers in the order of
// their names, and the body, as its size and itself if that is short.
// The status is NAME if that is a number, and `echo:fail` is not answered.
function echo(url: string, how: RequestInit = {}): Response {
  const name = url.slice("echo:".length);
  if (name === "fail") throw new TypeError("no answer from " + name);
  const headers = [...new Headers(how.headers)].map(([k, v]) => k + "=" + v);
  const body = new TextDecoder().decode(how.body as Uint8Array | undefined);
  const said = [
    how.method ?? "GET",
    name,
    "[" + headers.sort().join("; ") + "]",
    body.length + ":" + (body.length > 40 ? "..." : body),
  ];
  return new Response(said.join(" "), { status: Number(name) || 200 });
}

// Each of the mistakes that stop a program says why and at which line, and
// ends it with the status 70: tests/trap/main.tsugi makes the one whose
// number it is given, and tests/trap.cases is what they all write.
Deno.test({ name: "trap: what stops a program", ignore: !lead }, () => {
  dir = tests;
  const wasm = compileToWasm("trap/main.tsugi", read);
  let said = "";
  for (let n = 0; n < Number(read("trap.out")); n++) {
    const decoder = new TextDecoder();
    const status = run(wasm, {
      write: (bytes) => said += decoder.decode(bytes),
      error: (bytes) => said += decoder.decode(bytes),
      args: ["trap", String(n)],
      stdin: () => 0,
      readFile: () => 2,
      writeFile: () => 2,
      makeDirectory: () => 2,
    });
    if (status !== 70) said += "case " + n + ": status " + status + "\n";
  }
  equal(said, read("trap.cases")!);
});

// The file `js` beside the library `wasm`, as a module that is nowhere: the
// tests write no files, so the address has all of it, and it that of the
// module. Another module that it uses is where the tests are.
function opened(js: string, base: string, wasm: Uint8Array): string {
  const data = (type: string, bytes: Uint8Array) => {
    let text = "";
    for (const b of bytes) text += String.fromCharCode(b);
    return "data:" + type + ";base64," + btoa(text);
  };
  const place = 'new URL("./' + base + '.wasm", import.meta.url)';
  if (!js.includes(place)) throw new Error("it does not open " + base);
  const whole = js
    .replace(place, 'new URL("' + data("application/wasm", wasm) + '")')
    .replace(
      /^(import .* from )"(.*)";$/gm,
      (_, head, path) => head + '"' + new URL(path, dir).href + '";',
    );
  return data("text/javascript", new TextEncoder().encode(whole));
}

function equal(actual: string, expected: string) {
  if (actual !== expected) {
    throw new Error(
      "expected:\n" + expected + "\nactual:\n" + actual,
    );
  }
}

function programs(of: URL): string[] {
  return [...Deno.readDirSync(of)]
    .filter((entry) => entry.isDirectory || entry.name.endsWith(".tsugi"))
    .map((entry) => entry.isDirectory ? entry.name + "/main.tsugi" : entry.name)
    .sort();
}
const all = programs(tests).map((name) => ({ name, from: tests })).concat(
  programs(examples).filter((name) => !name.startsWith("mandelbrot/"))
    .map((name) => ({ name, from: examples })),
);

const runs = all.flatMap((t) =>
  t.from === tests && t.name.startsWith("js")
    ? [{ ...t, js: true }]
    : t.from === tests &&
        (/^(bigint|async|promise)/.test(t.name) ||
          read(t.name.replace(/\.tsugi$/, ".js.out")) !== undefined)
    ? [{ ...t, js: false }, { ...t, js: true }]
    : [{ ...t, js: false }]
);
for (const { name, from, js } of runs.filter((_, at) => mine(at))) {
  const lib = from === tests && name.startsWith("lib");
  const title = (from === examples ? "examples/" + name : name) +
    (js ? " --js" : "");
  Deno.test(title, async () => {
    dir = from;
    const base = name.replace(/(\/main)?\.tsugi$/, "");
    const out = (js ? read(base + ".js.out") : undefined) ??
      read(base + ".out");
    const err = read(base + ".err");
    if ((out === undefined) === (err === undefined)) {
      throw new Error(
        "need exactly one of " + base + ".out and " + base + ".err",
      );
    }
    let wasm: Uint8Array;
    const both = lib && name.startsWith("libjs");
    let beside = { js: "", types: "" };
    try {
      if (both) ({ wasm, ...beside } = compileLibrary(name, read, base));
      else wasm = compileToWasm(name, read, { js, lib });
    } catch (e) {
      if (!(e instanceof CompileError) || err === undefined) throw e;
      equal(formatError(name, e) + "\n", err);
      return;
    }
    if (out === undefined) {
      throw new Error("compiled, but an error was expected");
    }
    if (both) {
      let said = "";
      equal(beside.types, read(base + ".d.ts") ?? "");
      const { test } = await import(new URL(base + ".call.js", dir).href);
      await test(
        await import(opened(beside.js, base, wasm)).catch((e) => e),
        (line: unknown) => said += line + "\n",
      );
      equal(said, out);
      return;
    }
    if (lib) {
      let said = "";
      const { test } = await import(new URL(base + ".js", dir).href);
      const write = (bytes: Uint8Array) =>
        said += new TextDecoder().decode(bytes);
      await test(
        await library(wasm, memoryHost({ write })),
        (line: unknown) => said += line + "\n",
        wasm,
      );
      equal(said, out);
      return;
    }
    const chunks: string[] = [];
    const decoder = new TextDecoder();
    const stdin = new TextEncoder().encode(read(base + ".in") ?? "");
    let at = 0;
    const errors: string[] = [];
    const errDecoder = new TextDecoder();
    const written = new Map<string, Uint8Array>();
    // What a program built for a JavaScript engine has put off, the engine
    // runs after its statements: `runAsync` waits for that.
    const status = await (js ? runAsync : run)(wasm, {
      error: (bytes) => errors.push(errDecoder.decode(bytes, { stream: true })),
      writeFile: (path, data) => {
        // 2 is WASI's number for what is not allowed.
        if (path.includes("forbidden")) return 2;
        written.set(path, data);
        return 0;
      },
      // Files are kept by their whole paths, in no directories.
      makeDirectory: () => 0,
      ...inMemory(written),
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
      // A JavaScript module is where its path leads from the main file.
      load: (path) => import(new URL(path, new URL(name, dir)).href),
      fetch: (url, how) =>
        String(url).startsWith("echo:")
          ? Promise.resolve().then(() => echo(String(url), how))
          : fetch(url, how),
    });
    equal(chunks.join(""), out);
    equal(errors.join(""), read(base + ".stderr") ?? "");
    equal(String(status) + "\n", read(base + ".status") ?? "0\n");
  });
}
