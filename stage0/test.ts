// Golden tests. Each tests/NAME.tsugi is compiled, then:
//   tests/NAME.out  the program must run and print exactly this
//   tests/NAME.err  compilation must fail with exactly this message

import { CompileError } from "./ast.ts";
import { compileToWasm, formatError, run } from "./compile.ts";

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
  .map((entry) => entry.name)
  .filter((name) => name.endsWith(".tsugi"))
  .sort();

for (const name of names) {
  Deno.test(name, () => {
    const base = name.slice(0, -".tsugi".length);
    const src = read(name)!;
    const out = read(base + ".out");
    const err = read(base + ".err");
    if ((out === undefined) === (err === undefined)) {
      throw new Error(
        "need exactly one of " + base + ".out and " + base + ".err",
      );
    }
    let wasm: Uint8Array;
    try {
      wasm = compileToWasm(src);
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
    run(wasm, (bytes) => chunks.push(decoder.decode(bytes, { stream: true })));
    equal(chunks.join(""), out);
  });
}
