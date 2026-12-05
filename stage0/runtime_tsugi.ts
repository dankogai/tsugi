// Writes ../compiler/runtime.tsugi, the runtime prelude as the compiler in
// tsugi has it: the text of runtime.ts, line for line, as tsugi strings.
// Run it with `deno task runtime` after changing runtime.ts.

import { RUNTIME_FUNCS, RUNTIME_TYPES } from "./runtime.ts";

const WIDTH = 80;

// One line of WAT as a tsugi string, in pieces joined by `++` if it is too
// long for one line of source.
function literal(line: string): string[] {
  const text = line.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  const room = WIDTH - 4 - 2 - 4;
  const pieces: string[] = [];
  for (let at = 0; at < text.length || pieces.length === 0;) {
    let end = Math.min(text.length, at + room);
    // An escape is not cut in two.
    while (end < text.length && text[end - 1] === "\\") end--;
    pieces.push('"' + text.slice(at, end) + '"');
    at = end;
  }
  return pieces.map((p, i) =>
    (i === 0 ? "  " : "    ") + p + (i < pieces.length - 1 ? " ++" : ",")
  );
}

function lines(name: string, text: string): string {
  return "let " + name + ' = "\\n".join([\n' +
    text.split("\n").flatMap(literal).join("\n") + "\n])\n";
}

export function runtimeTsugi(): string {
  return "// The WAT that every tsugi module starts with.\n" +
    "//\n" +
    "// This file is made from stage0/runtime.ts by `deno task runtime`, and\n" +
    "// that is where it is explained. Change it there.\n\n" +
    lines("types", RUNTIME_TYPES) + "\n" + lines("funcs", RUNTIME_FUNCS);
}

if (import.meta.main) {
  Deno.writeTextFileSync(
    new URL("../compiler/runtime.tsugi", import.meta.url),
    runtimeTsugi(),
  );
}
