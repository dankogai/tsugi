// Writes the two files of ../compiler that hold text the compiler carries
// inside itself, as tsugi strings, line for line:
//
//   runtime.tsugi  the runtime prelude, the WAT of runtime.ts
//   corelib.tsugi  the source of core.tsugi
//
// Run it with `deno task embed` after changing runtime.ts or core.tsugi.

import { RUNTIME_FUNCS, RUNTIME_TYPES } from "./runtime.ts";

const WIDTH = 80;

// One line of text as a tsugi literal, in pieces joined by `++` if it is too
// long for one line of source. Only printable ASCII is written as it is.
function literal(line: string): string[] {
  const units: string[] = [];
  for (const b of new TextEncoder().encode(line)) {
    const ch = String.fromCharCode(b);
    units.push(
      ch === "\\" || ch === "'"
        ? "\\" + ch
        : b < 32 || b > 126
        ? "\\x" + b.toString(16).padStart(2, "0")
        : ch,
    );
  }
  const room = WIDTH - 4 - 2 - 4;
  const pieces: string[] = [];
  let piece = "";
  for (const u of units) {
    // An escape is not cut in two.
    if (piece.length + u.length > room) {
      pieces.push("'" + piece + "'");
      piece = "";
    }
    piece += u;
  }
  if (piece.length > 0 || pieces.length === 0) pieces.push("'" + piece + "'");
  return pieces.map((p, i) =>
    (i === 0 ? "  " : "    ") + p + (i < pieces.length - 1 ? " ++" : ",")
  );
}

// An array literal of WebAssembly may have at most 10000 elements, so a
// long text is joined in parts of fewer lines.
const PART = 5000;

function lines(name: string, text: string): string {
  const all = text.split("\n");
  const parts: string[] = [];
  for (let i = 0; i < all.length; i += PART) {
    parts.push(
      "'\\n'.join([\n" +
        all.slice(i, i + PART).flatMap(literal).join("\n") + "\n])",
    );
  }
  return "let " + name + " = " + parts.join(" ++ '\\n' ++ ") + "\n";
}

export function runtimeTsugi(): string {
  return "// The WAT that every tsugi module starts with.\n" +
    "//\n" +
    "// This file is made from stage0/runtime.ts by `deno task embed`, and\n" +
    "// that is where it is explained. Change it there.\n\n" +
    lines("types", RUNTIME_TYPES) + "\n" + lines("funcs", RUNTIME_FUNCS);
}

export function corelibTsugi(): string {
  const core = Deno.readTextFileSync(new URL("core.tsugi", import.meta.url));
  return "// The source of `core`, the module that is part of every program.\n" +
    "//\n" +
    "// This file is made from stage0/core.tsugi by `deno task embed`. Change\n" +
    "// it there.\n\n" +
    lines("source", core);
}

if (import.meta.main) {
  const write = (name: string, text: string) =>
    Deno.writeTextFileSync(
      new URL("../compiler/" + name, import.meta.url),
      text,
    );
  write("runtime.tsugi", runtimeTsugi());
  write("corelib.tsugi", corelibTsugi());
}
