// tsugi stage0 command line.
//
//   deno task tsugi0 run   FILE.tsugi [ARG...] compile and run
//   deno task tsugi0 wat   FILE.tsugi          print the generated WAT
//   deno task tsugi0 build FILE.tsugi [OUT]    write a .wasm (default: FILE.wasm)
//   deno task tsugi0 --version                 print `tsugi0`, the version and
//                                              the commit of the checkout
//
// With `--js` after the command the program is built for a JavaScript
// engine, whose BigInt is then the program's: `tsugi0 build --js FILE.tsugi`.
// With `--lib` it is a library, whose exported functions JavaScript calls;
// with both, a JavaScript file and one of types are written beside it.
// What is built with `--js` runs only where the host has that, as `tsugi0 run` and
// ../host do, and not under a WASI runtime alone.

import { CompileError } from "./ast.ts";
import {
  compileLibrary,
  compileToWasm,
  compileToWat,
  formatError,
  prettyWat,
  runAsync,
} from "./compile.ts";
import { MADE, way } from "./glue.ts";
import { shellHost } from "../host/deno.js";

const USAGE =
  "usage: tsugi0 run [--js] FILE.tsugi [ARG...] | wat [--js] [--lib] FILE.tsugi | build [--js] [--lib] FILE.tsugi [OUT.wasm] | --version";

// The version of tsugi, the same as compiler/main.tsugi says: `-dev`
// until the release it leads to is made.
const VERSION = "0.7.15";

// The commit of the checkout this file is in, as git has it, or "" where
// there is no git, no checkout, or no leave to run it.
async function commit(): Promise<string> {
  const run = { name: "run", command: "git" } as const;
  if (Deno.permissions.querySync(run).state !== "granted") return "";
  try {
    const dir = new URL("..", import.meta.url).pathname;
    const out = await new Deno.Command("git", {
      args: ["-C", dir, "rev-parse", "--show-prefix", "--short", "HEAD"],
      stdout: "piped",
      stderr: "null",
    }).output();
    if (!out.success) return "";
    // The first line is where `dir` is in its checkout: nothing, unless the
    // checkout is of something else that tsugi has been put in.
    const [inside, hash] = new TextDecoder().decode(out.stdout).split("\n");
    return inside === "" ? hash : "";
  } catch {
    return "";
  }
}

async function main(given: string[]): Promise<number> {
  if (given.length === 1 && given[0] === "--version") {
    const at = await commit();
    console.log(`tsugi0 ${VERSION}` + (at === "" ? "" : ` (${at})`));
    return 0;
  }
  // `--js`, `--lib` or both after the command.
  let flags = 1;
  while (given[flags] === "--js" || given[flags] === "--lib") flags++;
  const asked = given.slice(1, flags);
  const args = [...given.slice(0, 1), ...given.slice(flags)];
  const options = {
    js: asked.includes("--js"),
    lib: asked.includes("--lib"),
    write: (path: string, text: string) => Deno.writeTextFileSync(path, text),
  };
  const [command, file, out] = args;
  if (
    file === undefined || !["run", "wat", "build"].includes(command) ||
    options.lib && command === "run"
  ) {
    console.error(USAGE);
    return 2;
  }
  const read = (path: string): string | undefined => {
    try {
      return Deno.readTextFileSync(path);
    } catch (e) {
      if (
        e instanceof Deno.errors.NotFound ||
        e instanceof Deno.errors.IsADirectory
      ) return undefined;
      throw e;
    }
  };
  try {
    if (command === "wat") {
      Deno.stdout.writeSync(
        new TextEncoder().encode(prettyWat(compileToWat(file, read, options))),
      );
    } else if (command === "build") {
      const target = out ?? file.replace(/(\.tsugi)?$/, ".wasm");
      if (target.endsWith(".tsugi") || target === file) {
        console.error(
          target +
            ": cannot write: that is the name of a source, and `build` takes one",
        );
        return 1;
      }
      if (!options.js || !options.lib) {
        Deno.writeFileSync(target, compileToWasm(file, read, options));
        return 0;
      }
      // The three have one name, whichever of them is named.
      const stem = target.replace(/\.(?:wasm|js|d\.ts)$/, "");
      const made = compileLibrary(
        file,
        read,
        stem.slice(stem.lastIndexOf("/") + 1),
        options,
        way(file, stem, Deno.cwd()),
      );
      // A file that someone wrote is left as it is.
      for (const beside of [stem + ".js", stem + ".d.ts"]) {
        const there = read(beside);
        if (there === undefined || there.startsWith(MADE)) continue;
        console.error(
          beside + ": cannot write: it is there, and was not made by this",
        );
        return 1;
      }
      Deno.writeFileSync(stem + ".wasm", made.wasm);
      Deno.writeTextFileSync(stem + ".js", made.js);
      Deno.writeTextFileSync(stem + ".d.ts", made.types);
    } else {
      return await runAsync(
        compileToWasm(file, read, options),
        shellHost(args.slice(1)),
      );
    }
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    console.error(formatError(file, e));
    return 1;
  }
  return 0;
}

Deno.exit(await main(Deno.args));
