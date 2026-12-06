// tsugi stage0 command line.
//
//   deno task tsugi0 run   FILE.tsugi [ARG...] compile and run
//   deno task tsugi0 wat   FILE.tsugi          print the generated WAT
//   deno task tsugi0 build FILE.tsugi [OUT]    write a .wasm (default: FILE.wasm)

import { CompileError } from "./ast.ts";
import {
  compileToWasm,
  compileToWat,
  errno,
  formatError,
  prettyWat,
  run,
} from "./compile.ts";

const USAGE =
  "usage: tsugi0 run FILE.tsugi [ARG...] | wat FILE.tsugi | build FILE.tsugi [OUT.wasm]";

function main(args: string[]): number {
  const [command, file, out] = args;
  if (file === undefined || !["run", "wat", "build"].includes(command)) {
    console.error(USAGE);
    return 2;
  }
  const read = (path: string): string | undefined => {
    try {
      return Deno.readTextFileSync(path);
    } catch (e) {
      if (e instanceof Deno.errors.NotFound) return undefined;
      throw e;
    }
  };
  try {
    if (command === "wat") {
      Deno.stdout.writeSync(
        new TextEncoder().encode(prettyWat(compileToWat(file, read))),
      );
    } else if (command === "build") {
      const target = out ?? file.replace(/(\.tsugi)?$/, ".wasm");
      Deno.writeFileSync(target, compileToWasm(file, read));
    } else {
      return run(compileToWasm(file, read), {
        write: (bytes) => Deno.stdout.writeSync(bytes),
        error: (bytes) => Deno.stderr.writeSync(bytes),
        writeFile: (path, data) => {
          try {
            Deno.writeFileSync(path, data);
            return 0;
          } catch (e) {
            return errno(e);
          }
        },
        args: args.slice(1),
        stdin: (into) => Deno.stdin.readSync(into) ?? 0,
        // Paths mean what they mean to the shell: relative to where it is.
        readFile: (path) => {
          try {
            return Deno.readFileSync(path);
          } catch (e) {
            return errno(e);
          }
        },
      });
    }
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    console.error(formatError(file, e));
    return 1;
  }
  return 0;
}

Deno.exit(main(Deno.args));
