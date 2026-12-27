// The JavaScript file that `build --lib --js` writes beside a library, and
// the `.d.ts` file that says its types.
//
// The first is made of parts of ../host/library.js and ../host/tsugi.js,
// each with the names of the others it needs, and of a few lines of the
// library's own. `parts` takes those files apart; the compiler in tsugi
// carries what it makes, `glueText`, and does the rest as this does.

import type { FnDecl, Program, Type } from "./ast.ts";
import { givenOut } from "./ast.ts";
import type { FnSig, Info } from "./check.ts";

type Part = { name: string; needs: string[]; text: string };

// The functions of tsugi.js, and the object of library.js, that hold what a
// module imports from one place, by the name of that.
const HOLDS: Record<string, string> = {
  jsBigInt: "bigint",
  jsValue: "value",
  jsPromise: "promise",
  wasi: "wasi_snapshot_preview1",
};
const DECLARED =
  /^(?:export )?(?:async )?(?:function|const|let|class) ([\w$]+)/m;

// The lines of `text` that are laid out `deep` blanks in, each with what
// is further in below it and the comments above.
function chunks(text: string, deep: number): string[] {
  const out: string[] = [];
  let comments = false;
  for (const line of text.split("\n")) {
    if (line === "") {
      // So a comment that stands alone is not of what comes after it.
      comments = false;
      continue;
    }
    const at = line.search(/\S/);
    const begins = at === deep && !/^[})\]]/.test(line.slice(at));
    if (out.length === 0 || (begins && !comments)) out.push(line);
    else out[out.length - 1] += "\n" + line;
    comments = begins && line.slice(at).startsWith("//");
  }
  return out;
}

// The parts of one file. A name is `value.text` for what a module imports,
// `value%hand` for what is beside that, and `value(` and `value)` for the
// lines around it.
function partsOf(source: string): Part[] {
  const text = source
    .replace(/^import [^;]*;\n/gm, "")
    .replace(/^export \{[^}]*\};\n/gm, "")
    .replace(/^export /gm, "")
    .replace(/^ *\/\*\*(?:[^*]|\*(?!\/))*\*\/\n/gm, "")
    .replace(/\/\*\*(?:[^*]|\*(?!\/))*\*\/ /g, "");
  const out: Part[] = [];
  const add = (name: string, text: string, needs: string[] = []) =>
    out.push({ name, needs, text });
  for (const chunk of chunks(text, 0)) {
    const name = DECLARED.exec(chunk)?.[1];
    if (name === undefined) continue;
    const place = HOLDS[name];
    if (place === undefined) {
      add(name, chunk);
      continue;
    }
    // `const wasi = {` holds the functions itself, and the others in the
    // object they give, `const made = {`.
    const made = /^ *const made = \{$/m.exec(chunk);
    const open = made === null
      ? chunk.indexOf("{\n") + 2
      : made.index + made[0].length + 1;
    const deep = made === null ? 2 : 4;
    const close = chunk.lastIndexOf("\n" + " ".repeat(deep - 2) + "}") + 1;
    if (made === null) add(place + "(", chunk.slice(0, open - 1));
    else {
      const first = /^(?:async )?function[^{]*(?:\{\}[^{]*)?\{\n/m.exec(chunk)!;
      const inside = first.index + first[0].length;
      add(place + "(", chunk.slice(0, inside - 1));
      // The last of them may be the comment above `made`.
      let above = "";
      for (const one of chunks(chunk.slice(inside, made.index), 2)) {
        const its = DECLARED.exec(one.replace(/^ {2}/gm, ""))?.[1];
        if (its === undefined) above = one + "\n";
        else add(place + "%" + its, one);
      }
      add(place + "{", above + made[0]);
    }
    for (const one of chunks(chunk.slice(open, close), deep)) {
      const its = /^ *(\w+)[:,]/m.exec(one.replace(/^ *\/\/.*$/gm, ""))![1];
      add(place + "." + its, one);
    }
    add(place + ")", chunk.slice(close));
  }
  return out;
}

let made: Part[] | undefined = undefined;

// All the parts, in the order they are written in, with what each needs.
function parts(): Part[] {
  if (made !== undefined) return made;
  const read = (name: string) =>
    partsOf(Deno.readTextFileSync(new URL("../host/" + name, import.meta.url)));
  const host = read("tsugi.js");
  const library = read("library.js");
  const all = [...host, ...library];
  const names = new Set(all.map((part) => part.name));
  for (const part of all) {
    const place = /^(\w+)[%.({)]/.exec(part.name)?.[1];
    const needs = new Set<string>();
    if (place !== undefined) {
      for (const around of ["(", "{", ")"]) {
        if (names.has(place + around)) needs.add(place + around);
      }
    }
    // A name after a dot is a field, but not after `...`, and one before a
    // colon a label.
    const code = part.text.replace(/^ *\/\/.*$|"(?:[^"\\\n]|\\.)*"/gm, "");
    for (
      const [word] of code.matchAll(/(?<![\w$]|(?<!\.\.)\.)[\w$]+\b(?!:)/g)
    ) {
      const own = place + "%" + word;
      if (names.has(own)) needs.add(own);
      else if (names.has(word)) needs.add(word);
    }
    needs.delete(part.name);
    part.needs = [...needs];
  }
  const asked = all.filter((part) => /\w\.\w/.test(part.name))
    .map((part) => part.name);
  return made = reached(all, [
    ...asked,
    "open",
    "memory",
    "call",
    "enter",
    "now",
    "count",
    "start",
    "number",
  ]);
}

// Those of `all` that the parts named `from` need, and they.
function reached(all: Part[], from: string[]): Part[] {
  const by = new Map(all.map((part) => [part.name, part]));
  const found = new Set<string>();
  const ahead = [...from];
  for (let name = ahead.pop(); name !== undefined; name = ahead.pop()) {
    if (found.has(name) || !by.has(name)) continue;
    found.add(name);
    ahead.push(...by.get(name)!.needs);
  }
  return all.filter((part) => found.has(part.name));
}

// The parts as the compiler in tsugi carries them: before each a line with
// its name and what it needs.
export function glueText(): string {
  return parts().map((part) =>
    "//= " + [part.name, ...part.needs].join(" ") + "\n" + part.text + "\n"
  ).join("");
}

// How a file that `glue` makes begins.
export const MADE = "// Made by `tsugi build --lib --js` of ";

// The words that JavaScript keeps for itself.
const RESERVED = [
  "arguments",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
  "with",
  "yield",
];

const plain = (name: string) => /^\w+$/.test(name);

function quoted(text: string): string {
  return '"' + text.replace(/["\\]/g, "\\$&") + '"';
}

// What TypeScript calls the type `t`, which crosses.
function typeScript(t: Type): string {
  if (t.k === "adt" && t.name === "core.Promise") {
    return "Promise<" + typeScript(t.args[0]) + ">";
  }
  if (t.k === "adt") {
    return t.name === "core.Text"
      ? "string"
      : t.name === "core.BigInt"
      ? "bigint"
      : "unknown";
  }
  if (t.k === "array") return "Uint8Array";
  if (t.k === "unit") return "void";
  if (t.k === "bool") return "boolean";
  return t.k === "int" || (t.k === "sized" && t.bits === 64)
    ? "bigint"
    : "number";
}

// The directories of the path `path`, without those that `..` takes back.
function directories(path: string): string[] {
  const out: string[] = [];
  for (const name of path.split("/")) {
    if (name === "" || name === ".") continue;
    if (name === ".." && out.length > 0 && out[out.length - 1] !== "..") {
      out.pop();
    } else {
      out.push(name);
    }
  }
  return out;
}

// The way from the directory of the file `out` to that of the file `file`,
// as a part of a URL: `../src/`, or nothing if they are one. `here` is the
// directory that both are from, for where the way goes through it; without
// it there is none then.
export function way(
  file: string,
  out: string,
  here: string,
): string | undefined {
  const parent = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
  const between = (from: string[], to: string[]) => {
    let same = 0;
    while (same < from.length && same < to.length && from[same] === to[same]) {
      same++;
    }
    return { up: from.slice(same), down: to.slice(same) };
  };
  let { up, down } = between(
    directories(parent(out)),
    directories(parent(file)),
  );
  if (file.startsWith("/") !== out.startsWith("/") || up.includes("..")) {
    if (here === "") return undefined;
    const whole = (path: string) =>
      directories(
        path.startsWith("/") ? parent(path) : here + "/" +
          parent(path),
      );
    ({ up, down } = between(whole(out), whole(file)));
  }
  return up.map(() => "../").join("") +
    down.map((name) => (name === ".." ? name : address(name)) + "/").join("");
}

// The JavaScript module `place`, a path from the source file, as a path from
// where `from`, a `way`, begins.
function reachedBy(from: string, place: string): string {
  if (from === "") return place;
  const path = directories(from + place).join("/");
  return path.startsWith("../") ? path : "./" + path;
}

// What is written beside the module `wat` of a library of `program`: `file`
// is the name of the source file and `stem` that of the module without its
// `.wasm`, both without the directories they are in, and `from` the `way` from
// the one to the other.
export function glue(
  program: Program,
  info: Info,
  wat: string,
  file: string,
  stem: string,
  from: string,
): { js: string; types: string } {
  const head = MADE + file + ".\n";
  const asked: string[] = [];
  const places: string[] = [];
  for (const line of wat.split("\n")) {
    const found = /^  \(import "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"/.exec(
      line,
    );
    if (found === null) continue;
    asked.push(found[1] + "." + found[2]);
    if (!places.includes(found[1])) places.push(found[1]);
  }
  // Whether a function can be stopped, by a mistake or by what it calls.
  const stops = asked.length > 0 || wat.includes('(export "_error")');
  const waits = wat.includes('(export "asyncCall")');
  const tops = waits && wat.includes("(global $core.asyncTopBusy ");
  const begins = wat.includes('(export "_initialize")');

  const how: Record<string, string> = {
    bigint: "jsBigInt(memory)",
    value: "jsValue(memory)",
    promise: "jsPromise(memory, () => now, count, (url, how) => " +
      "fetch(url, how))",
    wasi_snapshot_preview1: "wasi",
  };
  const needed = [...asked, "open"];
  if (waits) needed.push("enter", "now");
  else if (stops) needed.push("call");
  if (places.includes("promise")) needed.push("count", "now");
  if (tops) needed.push("start");
  if (
    givenOut(program).some((f) =>
      f.gives !== "value" &&
      info.fns.get(f.name)!.params.some((t) =>
        t.k === "float" || t.k === "float32"
      )
    )
  ) needed.push("number");
  if (places.some((p) => how[p]?.includes("(memory"))) needed.push("memory");

  let uses = "";
  let imports = "";
  let n = 0;
  for (const place of places) {
    if (Object.hasOwn(how, place)) {
      imports += "  " + place + ": " + how[place] + ",\n";
    } else {
      uses += "import * as $m" + n + ' from "' + reachedBy(from, place) +
        '";\n';
      imports += '  "' + place + '": $m' + n + ",\n";
      n++;
    }
  }
  let js = head + "// It opens " + stem + ".wasm, beside it, and gives out " +
    "its functions.\n" + '// @ts-self-types="./' + address(stem + ".d.ts") +
    '"\n' + (uses === "" ? "" : "\n" + uses);
  for (const part of reached(parts(), needed)) {
    // A blank line above what is at the left edge, but for a brace.
    js += (/^\w/.test(part.name) && !/[%.{)]/.test(part.name) ? "\n" : "") +
      part.text + "\n";
  }
  const url = "./" + address(stem + ".wasm");
  js += '\nawait open(new URL("' + url + '", import.meta.url), {' +
    (imports === "" ? "" : "\n" + imports) + "});\n";
  if (tops) js += "await start();\n";
  else if (begins) {
    js += waits
      ? "enter(begin(), exports._initialize);\n"
      : "call(exports._initialize);\n";
  }
  js += "\n";

  let types = head + "// The types of what " + stem + ".js gives out.\n\n";
  const names: string[] = [];
  for (const [at, f] of givenOut(program).entries()) {
    const sig = info.fns.get(f.name)!;
    const easy = plain(f.short);
    const mine = "$" + (easy ? f.short : at);
    const given = sig.params.map((_, i) => "$" + i).join(", ");
    // What is not given, or is `undefined`, has the default value. A float
    // is looked at here, and all else by the module.
    const passed = f.params.flatMap((p, i) => {
      const t = sig.params[i];
      const x = "$" + i;
      const it = t.k === "float" || t.k === "float32"
        ? "number(" + x + ', "a ' + (t.k === "float" ? "Float64" : "Float32") +
          '")'
        : x;
      return p.default === undefined ? [it] : [
        it === x ? x : x + " === undefined ? 0 : " + it,
        x +
        " !== undefined",
      ];
    }).join(", ");
    const real = "exports" + (easy ? "." + f.short : '["' + f.short + '"]');
    const as = easy ? f.short : quoted(f.short);
    names.push(mine + " as " + as);
    const direct = easy && !RESERVED.includes(f.short);
    const name = direct ? f.short : mine;
    const also = direct ? "" : "export { " + mine + " as " + as + " };\n";
    if (f.gives === "value") {
      js += "const " + mine + " = " +
        (!stops
          ? real + "()"
          : (waits ? "enter(begin(), " : "call(") + real + ")") +
        ";\n";
      types += (direct ? "export" : "declare") + " const " + name + ": " +
        typeScript(sig.ret) + ";\n" + also;
      continue;
    }
    const later = sig.ret.k === "adt" && sig.ret.name === "core.Promise";
    // As a property it has its name, which a list of calls shows.
    js += "const " + mine + " = " +
      (!stops && given === passed
        ? real
        : "{ " + as + ": " + (later ? "async " : "") + "(" + given + ") => " +
          (!stops ? real + "(" : (waits ? "enter(begin(), " : "call(") + real +
            (passed === "" ? "" : ", ")) +
          passed + ") }" + (easy ? "." + as : "[" + as + "]")) +
      ";\n";
    types += typed(f, sig, name, direct) + also;
  }
  js += "\nexport {\n" + names.map((name) => "  " + name + ",\n").join("") +
    "};\n";
  return { js, types };
}

// The type of a function in the `.d.ts` file. A parameter whose name may be
// none there is told of in a comment.
function typed(
  f: FnDecl,
  sig: FnSig,
  name: string,
  direct: boolean,
): string {
  const other: string[] = [];
  const given = sig.params.map((t, i) => {
    // A function that a variable holds may have no names to tell.
    const its = sig.names?.[i] ?? "p" + i;
    const fits = plain(its) && !RESERVED.includes(its) && its !== "_";
    if (!fits && its !== "_") other.push("$" + i + " " + its);
    return (fits ? its : "$" + i) +
      (f.params[i].default === undefined ? "" : "?") + ": " + typeScript(t);
  });
  return other.map((o) => "/** @param " + o + " */\n").join("") +
    (direct ? "export" : "declare") + " function " + name + "(" +
    given.join(", ") + "): " + typeScript(sig.ret) + ";\n";
}

// `name`, a file's, as a part of a URL.
function address(name: string): string {
  let out = "";
  for (const b of new TextEncoder().encode(name)) {
    const c = String.fromCharCode(b);
    out += /[\w.~-]/.test(c)
      ? c
      : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}
