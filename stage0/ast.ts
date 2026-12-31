// AST for the stage0 subset of tsugi.
//
// Style rule for all of stage0: plain functions over tagged unions, no
// classes or clever TypeScript, so each file translates near-verbatim into
// tsugi once the language can compile itself.

export type Pos = { line: number; col: number; file?: string };

// One source file. Its top-level names are known everywhere by their full
// name, `module.name`; the file being compiled is the module "" and its
// names stay bare.
// `imports`: the names it uses modules by, and `ids` which module each of
// them is: see `moduleAt`.
// `library`: one of the eval library's, whose modules have hidden names:
// what it writes as `use ast` is the module `eval%ast`.
// `names`: what it uses of other modules by a bare name, and `fulls` the
// full name of each: see `bare`.
export type Module = {
  name: string;
  imports: string[];
  ids: string[];
  names?: string[];
  fulls?: string[];
  library?: boolean;
};

// The full name of what a file of `mod` writes as the bare `name`: what it
// uses of another module by that name, or else its own.
export function bare(mod: Module, name: string): string {
  // What is of several traits is no module's: its name is a full one.
  if (name.includes("&")) return name;
  const at = mod.names === undefined ? -1 : mod.names.indexOf(name);
  return at < 0 ? qualify(mod.name, name) : mod.fulls![at];
}

// Which module the file at `path` is to the module `from`, whose file it
// is relative to. `path` is as `use` has it, less its `.tsugi`: `./a/b`,
// `../c`, or a bare name, which is the file of that name beside `from`.
//
// A module is known by where its file is from the main file: by its name
// alone if it is beside it and named as a module is, `geometry`, and else
// by its path with `.` and `..` worked out, `./lib/geometry` or `../c`. So
// two paths to one file are one module, and two files of one name are two.
//
// A module used by its URL is known by the URL, and so is what it uses in
// turn, whose path is from that URL as a link in a page is.
export function moduleAt(from: string, path: string): string {
  if (isURL(path)) return path;
  if (isURL(from)) {
    const root = from.indexOf("/", from.indexOf("://") + 3);
    const under = from.slice(root + 1).split("/");
    under.pop();
    for (const part of path.split("/")) {
      if (part === ".") continue;
      // Nothing is above the top of a site.
      if (part === "..") under.pop();
      else under.push(part);
    }
    return from.slice(0, root) + "/" + under.join("/");
  }
  const at = (from.startsWith("./") ? from.slice(2) : from).split("/");
  at.pop();
  for (const part of path.split("/")) {
    if (part === ".") continue;
    if (part === ".." && at.length > 0 && at[at.length - 1] !== "..") {
      at.pop();
    } else {
      at.push(part);
    }
  }
  if (at.length === 1 && /^[a-z_][A-Za-z0-9_]*$/.test(at[0])) return at[0];
  return (at[0] === ".." ? "" : "./") + at.join("/");
}

// Whether a module's `id`, or the path it is used by, is a URL.
export function isURL(id: string): boolean {
  return id.startsWith("https://") || id.startsWith("http://");
}

// The file of the module `id`, where `dir` is the main file's directory.
// One that is used by its URL is in `.tsugi` there, where it was fetched
// to: `.tsugi/https/example.com/lib/geometry.tsugi`, a port after `_`.
export function moduleFile(dir: string, id: string): string {
  if (isURL(id)) {
    const [scheme, rest] = id.split("://");
    return dir + ".tsugi/" + scheme + "/" + rest.replace(":", "_") + ".tsugi";
  }
  return dir + (id.startsWith("./") ? id.slice(2) : id) + ".tsugi";
}

// What is wrong with `text`, the URL of a module, if anything is.
function wrongURL(text: string): string | undefined {
  if (!/^[A-Za-z0-9_.\/:-]*$/.test(text)) {
    return "the URL of a module has letters, digits, `_`, `-`, `.`, `/` " +
      "and `:` alone";
  }
  if (!text.endsWith(".tsugi")) {
    return "a module is a file whose name ends in `.tsugi`";
  }
  const parts = text.slice(text.indexOf("://") + 3, text.length - 6).split("/");
  const path = parts.slice(1);
  if (
    !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*(:[0-9]+)?$/.test(parts[0]) ||
    path.length === 0 ||
    path.some((p) => p === "" || p === "." || p === ".." || p.includes(":"))
  ) {
    return "this is not the URL of a file";
  }
  return undefined;
}

// What `use name from 'path'` has between its quotes, less its `.tsugi`,
// or else what is wrong with it.
export function modulePath(text: string): { path?: string; wrong?: string } {
  if (isURL(text)) {
    const wrong = wrongURL(text);
    if (wrong !== undefined) return { wrong };
    return { path: text.slice(0, text.length - 6) };
  }
  if (!text.startsWith("./") && !text.startsWith("../")) {
    return {
      wrong: "the path of a module begins with `./`, `../` or `https://`",
    };
  }
  if (!/^[A-Za-z0-9_.\/-]*$/.test(text)) {
    return {
      wrong: "the path of a module has letters, digits, `_`, `-`, `.` " +
        "and `/` alone",
    };
  }
  if (!text.endsWith(".tsugi")) {
    return { wrong: "a module is a file whose name ends in `.tsugi`" };
  }
  const path = text.slice(0, text.length - 6);
  const parts = path.split("/");
  const last = parts[parts.length - 1];
  if (parts.includes("") || last === "." || last === "..") {
    return { wrong: "this is not the path of a file" };
  }
  return { path };
}

// Whether what `use` has between its quotes names a file of JavaScript.
export function isJS(text: string): boolean {
  return text.endsWith(".js") || text.endsWith(".mjs");
}

// What is wrong with `text`, the path of a JavaScript module, if anything
// is: it is written as a module's is, but for how it ends, and is no URL.
export function wrongJS(text: string): string | undefined {
  if (!text.startsWith("./") && !text.startsWith("../")) {
    return "the path of a JavaScript module begins with `./` or `../`";
  }
  if (!/^[A-Za-z0-9_.\/-]*$/.test(text)) {
    return "the path of a module has letters, digits, `_`, `-`, `.` " +
      "and `/` alone";
  }
  const parts = text.split("/");
  if (parts.includes("") || parts[parts.length - 1].startsWith(".")) {
    return "this is not the path of a file";
  }
  return undefined;
}

export function qualify(mod: string, name: string): string {
  return mod === "" ? name : mod + "." + name;
}

export class CompileError extends Error {
  pos: Pos;
  constructor(pos: Pos, message: string) {
    super(message);
    this.pos = pos;
  }
}

export function fail(pos: Pos, message: string): never {
  throw new CompileError(pos, message);
}

// Resolved types, produced by the checker.
//   bytes  a sequence of bytes; what a literal in `'` is
//   param  a type parameter of the enclosing generic function or type
//   meta   an inference variable; `sol` is filled in by unification. `div`
//          marks the type of `return`, `break` and `continue`, which never
//          produce a value and so fit anywhere
export type Type =
  | { k: "int" }
  // An integer of another size than Int64: `UInt8`, `Int32` and so on.
  | { k: "sized"; bits: number; signed: boolean }
  // One element of a Bytes.
  | { k: "byte" }
  | { k: "bool" }
  | { k: "float" }
  | { k: "float32" }
  // A vector of 128 bits, its lanes all of one number type: `VI32x4` is
  // `{ k: "vec", shape: "i32x4" }`, the shape as WebAssembly names it.
  | { k: "vec"; shape: string }
  | { k: "unit" }
  // An array of Byte is what `Bytes` is another name for.
  | { k: "array"; elem: Type }
  // `labels`: the names of a tuple's members, where the type was written
  // with them. They are no part of the type: two tuples are one type
  // whatever the names.
  | { k: "adt"; name: string; args: Type[]; labels?: string[] }
  // `vars`, when present, marks the parameters declared `var`.
  | { k: "fn"; params: Type[]; ret: Type; vars?: boolean[] }
  | { k: "param"; name: string }
  | { k: "meta"; id: number; sol?: Type; div?: boolean };

export const INT: Type = { k: "int" };
export const BYTE: Type = { k: "byte" };
export const BOOL: Type = { k: "bool" };

// The integer types by each of their names. `Int64` is the one that is
// not `sized`.
export const INT_TYPES: Record<string, Type> = { Int64: INT, I64: INT };
for (const bits of [8, 16, 32, 64]) {
  for (const signed of [true, false]) {
    if (bits === 64 && signed) continue;
    const t: Type = { k: "sized", bits, signed };
    INT_TYPES[(signed ? "I" : "U") + bits] = t;
    INT_TYPES[(signed ? "Int" : "UInt") + bits] = t;
  }
}
export function isInteger(t: Type): boolean {
  return t.k === "int" || t.k === "sized";
}
// The least and the greatest value of an integer type.
export function intRange(t: Type): [bigint, bigint] {
  if (t.k === "byte") return [0n, 255n];
  const bits = t.k === "sized" ? BigInt(t.bits) : 64n;
  if (t.k === "sized" && !t.signed) return [0n, (1n << bits) - 1n];
  return [-(1n << (bits - 1n)), (1n << (bits - 1n)) - 1n];
}

// A range pattern as it is written: `1...5`, `..<0`.
export function rangeText(
  p: { lo?: string; hi?: string; closed: boolean; byte?: boolean },
): string {
  const end = (text?: string) =>
    text === undefined ? "" : p.byte ? byteText(Number(text)) : text;
  return end(p.lo) + (p.closed ? "..." : "..<") + end(p.hi);
}
// The Byte of number `n` as a literal of it is written: `'a'`, `'\n'`,
// `'\x9f'`.
export function byteText(n: number): string {
  const names: Record<number, string> = {
    0: "\\0",
    9: "\\t",
    10: "\\n",
    13: "\\r",
    39: "\\'",
    92: "\\\\",
  };
  const inside = names[n] ??
    (n >= 32 && n < 127
      ? String.fromCharCode(n)
      : "\\x" + n.toString(16).padStart(2, "0"));
  return "'" + inside + "'";
}
export const FLOAT: Type = { k: "float" };
export const FLOAT32: Type = { k: "float32" };

// The shapes of the vectors, each the type of its lanes and how many
// there are of them. The vector is named after it: `VI8x16` and so on.
export const VEC_SHAPES = [
  "i8x16",
  "i16x8",
  "i32x4",
  "i64x2",
  "f32x4",
  "f64x2",
];
export function vecName(shape: string): string {
  return "V" + shape[0].toUpperCase() + shape.slice(1);
}
// The type of a vector of the name, if it is one.
export function vecNamed(name: string): Type | undefined {
  const shape = VEC_SHAPES.find((s) => vecName(s) === name);
  return shape === undefined ? undefined : { k: "vec", shape };
}
export function vecLane(shape: string): Type {
  const bits = shape.slice(1, shape.indexOf("x"));
  if (shape[0] === "f") return bits === "32" ? FLOAT32 : FLOAT;
  return INT_TYPES["I" + bits];
}
export function vecCount(shape: string): number {
  return Number(shape.slice(shape.indexOf("x") + 1));
}
// `Bytes` is `[Byte]`, one type with two names.
export const BYTES: Type = { k: "array", elem: BYTE };
export const UNIT: Type = { k: "unit" };

// Follows solved inference variables to the type they stand for.
export function prune(t: Type): Type {
  while (t.k === "meta" && t.sol !== undefined) t = t.sol;
  return t;
}

// The aliases that name themselves, `typealias VI = [VI:]`, by full name:
// what each stands for, in which the alias is a type of its name with no
// arguments. A type is endless there, `[[[...:]:]:]`, so it is kept
// folded, and opened one level where what it is made of is asked.
export const selfNamed = new Map<string, Type>();

export function isSelfNamed(t: Type): boolean {
  return t.k === "adt" && selfNamed.has(t.name);
}

// `prune`, and a self-named alias opened: `VI` is `[VI:]`.
export function opened(t: Type): Type {
  t = prune(t);
  while (t.k === "adt") {
    const body = selfNamed.get(t.name);
    if (body === undefined) break;
    t = prune(body);
  }
  return t;
}

// `t` with each part of it that is what a self-named alias stands for
// written as that alias, so that one type has one form whichever way it
// was come at: `[[VI:]:]` and `[VI:]` are `VI`.
export function folded(t: Type): Type {
  t = prune(t);
  let out: Type = t;
  if (t.k === "array") out = { k: "array", elem: folded(t.elem) };
  else if (t.k === "adt") {
    out = {
      k: "adt",
      name: t.name,
      args: t.args.map(folded),
      labels: t.labels,
    };
  } else if (t.k === "fn") {
    out = {
      k: "fn",
      params: t.params.map(folded),
      ret: folded(t.ret),
      vars: t.vars,
    };
  }
  if (selfNamed.size === 0 || isSelfNamed(out)) return out;
  const key = typeKey(out);
  for (const [name, body] of selfNamed) {
    if (typeKey(body) === key) return { k: "adt", name, args: [] };
  }
  return out;
}

// `t` written out in full, each type by its full name.
export function typeKey(t: Type): string {
  t = prune(t);
  if (t.k === "array") return "[" + typeKey(t.elem) + "]";
  if (t.k === "adt") {
    return t.name + "<" + t.args.map(typeKey).join(",") + ">";
  }
  if (t.k === "fn") {
    return "(" + t.params.map((p, n) =>
      (t.vars?.[n] ? "var " : "") +
      typeKey(p)
    ).join(",") + "):" + typeKey(t.ret);
  }
  return showType(t);
}

// A trait used as a type, `[Shape]`, is a type of its own, whose name is the
// trait's and this.
export const HELD = "%held";
// The trait whose values the type of this name holds, if it is such a one.
export function heldBy(name: string): string | undefined {
  return name.endsWith(HELD) ? name.slice(0, -HELD.length) : undefined;
}

// What is of each of several traits is of a hidden one that refines them, whose
// name is theirs in order: `Named&Shape`, or `Boxed'1&Shape` where one takes a
// type argument. Those traits, or none if `name` is that of another.
export function joinedOf(name: string): string[] {
  return name.includes("&")
    ? name.split("&").map((of) => of.split("'")[0])
    : [];
}

// The type or the trait of the full name `name`, given `args`, as a message
// shows it: `Pair<Int64, Bool>`, `Boxed<Int64> & Shape`.
export function showNamed(name: string, args: Type[]): string {
  const all = name.split("&");
  let from = 0;
  return all.map((one) => {
    const [of, count] = one.split("'");
    const n = all.length === 1 ? args.length : Number(count ?? 0);
    const own = args.slice(from, from += n).map(showType);
    // The standard ones are known by their bare names.
    return (of.startsWith("core.") ? of.slice(5) : of) +
      (own.length === 0 ? "" : "<" + own.join(", ") + ">");
  }).join(" & ");
}

// The name of a function or a type as the program has it, without what is
// hidden in it: `Shape` of `Shape%of`, and `Shape::area` of
// `Shape%held::area`.
export function plainly(name: string): string {
  const at = name.indexOf("%");
  if (at <= 0) return name;
  const of = name.indexOf("::", at);
  return showNamed(name.slice(0, at), []) + (of < 0 ? "" : name.slice(of));
}

// Replaces type parameters by their bindings in `env`.
export function subst(t: Type, env: Map<string, Type>): Type {
  t = prune(t);
  if (t.k === "param") return env.get(t.name) ?? t;
  if (t.k === "array") return { k: "array", elem: subst(t.elem, env) };
  if (t.k === "adt") {
    return {
      k: "adt",
      name: t.name,
      args: t.args.map((a) => subst(a, env)),
      labels: t.labels,
    };
  }
  if (t.k === "fn") {
    return {
      k: "fn",
      params: t.params.map((p) => subst(p, env)),
      ret: subst(t.ret, env),
      vars: t.vars,
    };
  }
  return t;
}

// The parameters of `params` declared `var`, as a function type marks
// them: absent if none is. `self` is not one of them.
export function varsOf(
  params: { mut?: boolean }[],
  self?: boolean,
): boolean[] | undefined {
  const vars = params.map((p, n) => p.mut === true && !(self && n === 0));
  return vars.includes(true) ? vars : undefined;
}

// Whether two function types mark the same parameters `var`.
export function sameVars(
  a: boolean[] | undefined,
  b: boolean[] | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((v, n) => v === b[n]);
}

export function bind(params: string[], args: Type[]): Map<string, Type> {
  const env = new Map<string, Type>();
  for (let i = 0; i < params.length; i++) env.set(params[i], args[i]);
  return env;
}

// A tuple of n members is the struct `core.Tuple`n, with fields `_0`, `_1`
// and so on, for n from 2 to 8.
export const MAX_TUPLE = 8;
export function isTupleName(name: string): boolean {
  return name.length === 11 && name.startsWith("core.Tuple");
}
export function isTuple(t: Type): boolean {
  return t.k === "adt" && isTupleName(t.name);
}

// Whether `t` is `Bytes`, which is `[Byte]`.
export function isBytes(t: Type): boolean {
  t = opened(t);
  return t.k === "array" && opened(t.elem).k === "byte";
}

export function showType(t: Type): string {
  t = prune(t);
  switch (t.k) {
    case "int":
      return "Int64";
    case "sized":
      return (t.signed ? "Int" : "UInt") + t.bits;
    case "byte":
      return "Byte";
    case "bool":
      return "Bool";
    case "float":
      return "Float64";
    case "float32":
      return "Float32";
    case "vec":
      return vecName(t.shape);
    case "array": {
      if (isBytes(t)) return "Bytes";
      // A function of two parameters or more is in parentheses, where
      // it would read as a map with a tuple for its key.
      const of = prune(t.elem);
      const elem = showType(t.elem);
      return of.k === "fn" && of.params.length > 1
        ? "[(" + elem + ")]"
        : "[" + elem + "]";
    }
    case "unit":
      return "()";
    case "adt": {
      // Options, maps and sets are shown the short way, as arrays are.
      if (t.name === "core.Option" || t.name === "core.Link") {
        const of = prune(t.args[0]);
        const inner = showType(of);
        const apart = of.k === "fn" || of.k === "adt" && of.name.includes("&");
        return (apart ? "(" + inner + ")" : inner) +
          (t.name === "core.Link" ? "^" : "?");
      }
      if (t.name === "core.Dict") {
        return "[" + showType(t.args[0]) + ":" + showType(t.args[1]) + "]";
      }
      if (t.name === "core.Set") return "[" + showType(t.args[0]) + ":]";
      if (isTupleName(t.name)) {
        return "(" + t.args.map(showType).join(", ") + ")";
      }
      return showNamed(heldBy(t.name) ?? t.name, t.args);
    }
    case "fn":
      return "(" +
        t.params.map((p, n) => (t.vars?.[n] ? "var " : "") + showType(p))
          .join(", ") +
        "):" + showType(t.ret);
    case "param":
      return t.name;
    case "meta":
      return "_";
  }
}

// A type as written in source: `List<Int>` or `fn(Int, Int): Bool`. `std`
// marks the standard type of that name, which is what the short forms
// `T?`, `[T]` and `[K:V]` mean whatever else the file declares.
export type TypeExpr =
  | {
    k: "name";
    pos: Pos;
    name: string;
    mod?: string;
    args: TypeExpr[];
    std?: boolean;
    // The names of a tuple's members: `(x: I64, y: I64)`.
    labels?: string[];
  }
  | {
    k: "fn";
    pos: Pos;
    params: TypeExpr[];
    ret?: TypeExpr;
    vars?: boolean[];
  };

// An end of a range of floats in a pattern: a literal, which has its sign.
export type FloatEnd = Expr & { k: "float" };

// Fields marked "set by the checker" are absent after parsing.
export type Pattern =
  | { k: "wild"; pos: Pos }
  // `mut` for `var name`: a `var` rather than a `let`.
  | { k: "bind"; pos: Pos; name: string; local?: string; mut?: boolean }
  // `byte` for `'a'` where a Byte is matched: the number of that Byte,
  // which the checker makes of a `str`.
  | { k: "int"; pos: Pos; text: string; byte?: boolean }
  // `3n`: the BigInt that is that number. `value` is what makes it.
  | { k: "big"; pos: Pos; text: string; value: Expr }
  // `'yes'`: the Bytes that are equal to these.
  | { k: "str"; pos: Pos; value: string }
  // `lo...hi` and `lo..<hi`, integer literals, either of which may be left
  // out, as in `lo...` and `..<hi`.
  // `byte` for `'a'...'z'`: the ends are the numbers of Bytes.
  | {
    k: "range";
    pos: Pos;
    lo?: string;
    hi?: string;
    closed: boolean;
    byte?: boolean;
  }
  // `lo...hi` of float literals, either of which may be left out, and `18.5`,
  // which is both ends. `text` is how it is written.
  | {
    k: "float";
    pos: Pos;
    lo?: FloatEnd;
    hi?: FloatEnd;
    closed: boolean;
    text: string;
  }
  | { k: "bool"; pos: Pos; value: boolean }
  // `(p, q)`: a tuple whose members fit the patterns.
  | { k: "tuple"; pos: Pos; args: Pattern[] }
  // `p | q`: what fits any of the patterns, none of which is an `or`, and
  // each of which binds the same names.
  | { k: "or"; pos: Pos; args: Pattern[] }
  // `Point(p, q)` and `Point(x: p)`: a struct whose fields fit the patterns,
  // `labels` and `mod` as below. The checker makes a `tuple` of it, with a pattern for every field, in the order declared.
  | {
    k: "record";
    pos: Pos;
    name: string;
    mod?: string;
    args: Pattern[];
    labels?: string[];
  }
  // mod: the module written before the name, as in `shapes.Circle(r)`
  // ctor: the constructor's full name (set by the checker)
  | {
    k: "ctor";
    pos: Pos;
    name: string;
    mod?: string;
    args: Pattern[];
    // `Ctor(name: pattern)`: the field each argument is for.
    labels?: string[];
    // The standard `Some`, whatever the file may call its own.
    std?: boolean;
    adt?: string;
    ctor?: string;
  };

// `guard`: with `pat if guard => body`, what is asked once `pat` fits.
// `own`: written in a `match`, and not made of an `if let` or the like.
export type Arm = { pat: Pattern; guard?: Expr; body: Expr; own?: boolean };

export type Stmt =
  | {
    k: "let";
    pos: Pos;
    name: string;
    ann?: TypeExpr;
    init: Expr;
    mut: boolean; // `var` rather than `let`
    local?: string; // set by the checker
    // The full name of the top-level variable this gives its value, where
    // it is no local: one made after an `await` at the top of a file.
    global?: string;
    // The value must be a tuple of this many members: `let (a, b) = ...`.
    arity?: number;
    // What the members of that tuple are then assigned to, in `(a, b) =
    // value`: what is written out in `value` is of their types.
    to?: Expr[];
    // A copy given to a parameter declared `var`, which is put back after
    // the call: `init` is a place, made to hold a value of its own.
    unique?: boolean;
    // Written by the parser for an index in `x[i] += v`: what is wanted of
    // it is known where it is first used, and it is checked there.
    late?: boolean;
    // A function of a body that one before it calls: `ahead` declares it,
    // with a value of its type that is never called, before them both, and
    // the one that `fills` it is where it is written.
    ahead?: boolean;
    fills?: boolean;
  }
  // `semi` is false for a block-like expression used as a statement.
  | { k: "expr"; pos: Pos; e: Expr; semi: boolean };

export type Expr =
  & { pos: Pos; ty?: Type } // ty is set by the checker
  & (
    | { k: "int"; text: string }
    | { k: "bool"; value: boolean }
    // bits: the IEEE 754 binary64 pattern, as a signed decimal integer
    // `bits32` is the literal as a Float32, should it turn out to be one.
    | { k: "float"; bits: string; bits32: string }
    | { k: "str"; value: string }
    // A type written where a value is expected, which only `.name` may
    // follow: `Pair<Bytes, I64>`, a name with its arguments, and `e?`, the
    // Option of the type that `e` is.
    | { k: "type"; t: TypeExpr }
    | { k: "optional"; e: Expr }
    // `e^`: what the link `e` links to or, if `e` is not one, a link to
    // it. The checker makes the first a `field`, `follow`, and
    // sets `local` on the second when `e` is a `var` it shares.
    | { k: "caret"; e: Expr; local?: string }
    // `var e`, given to a parameter declared `var`: the variable `e`
    // itself, which the call may change. `local` is set by the checker when
    // `e` is a local `var`; otherwise it is `r^`.
    | { k: "inout"; e: Expr; local?: string }
    // `Type.name`, made by the checker: the name of the type `of`, which
    // inside a generic function may be one of its type parameters.
    // `kind`: core asks what it is, and is told "Any" of a trait's value.
    | { k: "typename"; of: Type; kind?: boolean }
    // A variable is either a local or, when `fn` is set by the checker, a
    // top-level function used as a value at type arguments `targs`.
    // When `global` is set instead, it is a top-level `let` or `var`, by its
    // full name.
    | {
      k: "var";
      name: string;
      local?: string;
      fn?: string;
      targs?: Type[];
      global?: string;
    }
    // The checker sets `direct` when the callee is a top-level function (or
    // the built-in `print`) called by name, with its type arguments in
    // `targs`; any other call goes through a closure value.
    | {
      k: "call";
      callee: Expr;
      args: Expr[];
      direct?: string;
      targs?: Type[];
      // What was written is a property, which this call reads.
      reads?: boolean;
      // `(x.f)(y)`: what is called was written in parentheses.
      grouped?: boolean;
      // `.rect(w: 1, h: 2)`: the names given, when what is called turns
      // out to be a choice of a union.
      labels?: string[];
    }
    // id: unique within the enclosing top-level function (set by the checker)
    // captures: the enclosing locals the body uses (set by the checker)
    | {
      k: "lambda";
      params: LambdaParam[];
      ret?: TypeExpr;
      body: Expr;
      id?: number;
      captures?: Capture[];
      // Its parameters are `$0`, `$1`...: as many as the body uses, or
      // as many as are wanted where it stands.
      implicit?: boolean;
      // `let name(...) { }` in a body: the function's own name, which
      // its body can call. `nameLocal` is set by the checker.
      name?: string;
      nameLocal?: string;
    }
    // `$`: the function it is written in. `fn` and `targs` are set by the
    // checker when that is a declared one, and not a closure.
    | { k: "callee"; fn?: string; targs?: Type[] }
    | {
      k: "ctor";
      name: string;
      mod?: string;
      args: Expr[];
      // `Ctor(name: value)`: the field each argument is for.
      labels?: string[];
      // `Pair<Bytes, I64>(...)`: the type arguments, if they are written.
      written?: TypeExpr[];
      // The standard choice of that name, `some`, `ok`, `err` or `nil`;
      // only the parser and the checker write these.
      std?: boolean;
      // The union this is a choice of: the checker makes one of these
      // from `Type.name(...)` and from `.name(...)` where a union is wanted.
      of?: Type;
      // Written by `awaits` for a side of an `if` whose other side is a
      // `nil`: a `.some(x)` that is only `x` if `x` is an optional
      // already, and a `nil` that is an optional's unless told otherwise.
      soft?: boolean;
      // Written by the parser for `var x? = v`: a `.some(v)` that is only
      // `v` if `v` is an optional already.
      declared?: boolean;
      // Written by the parser for a name with no parentheses after it: `C`,
      // which is the type, and not `C()`, which makes a value of it.
      bare?: boolean;
      adt?: string;
      ctor?: string; // full name, set by the checker
      // Set instead of `ctor` when this is a number conversion such as
      // `F64(n)`: the type converted to, "Int64" or "Float64".
      conv?: string;
    }
    // `Point { x: 1, y: 2 }`; adt is the record type's full name
    | {
      k: "record";
      name: string;
      mod?: string;
      fields: FieldInit[];
      written?: TypeExpr[];
      adt?: string;
      // A tuple, whose struct is core's whatever the file declares.
      std?: boolean;
      // Where the checker made it of `Point(x)`: what a message adds of the
      // other ways to make one.
      ways?: string;
    }
    // `e.name`: a record field or, when `fn` is set by the checker, the
    // function `name` of module `e` used as a value, or when `global` is,
    // that module's top-level `let` or `var`.
    | {
      k: "field";
      e: Expr;
      name: string;
      namePos: Pos;
      // Written `.name`, with nothing before the dot.
      dot?: boolean;
      // And that where a line begins, under one that could go on.
      below?: boolean;
      // `r^`: the one field of a Link, which can always be changed.
      follow?: boolean;
      // What a property is kept in, put for it by the checker: its `set`
      // changes the field, whichever file this is.
      ours?: boolean;
      fn?: string;
      targs?: Type[];
      global?: string;
    }
    // `Type::name`: something that belongs to a type rather than to one of
    // its values. The checker turns it into a `var` with `fn` or `global`.
    | {
      k: "static";
      tyName: string;
      mod?: string;
      name: string;
      namePos: Pos;
      // The type's full name, where the checker made the node and knows it.
      head?: string;
      // `Complex<F64>::sin`: the type's arguments, where they are written.
      written?: TypeExpr[];
    }
    // `[a, b, c]`; `rest` for what a call makes of the arguments that a
    // variadic parameter takes
    | { k: "array"; elems: Expr[]; rest?: boolean }
    | { k: "map"; entries: MapEntry[] } // `[k: v, k: v]`, or `[:]` if empty
    | { k: "index"; e: Expr; i: Expr } // `e[i]`
    | { k: "unary"; op: string; e: Expr }
    // `try e`: the value of a `Result` or an `Option`, or else the failure
    // is what the function around it returns. The checker turns it into a
    // `match`.
    // to: in an `async` function, the Promise a failure is passed to
    | { k: "try"; e: Expr; to?: string }
    | { k: "binary"; op: string; l: Expr; r: Expr }
    | { k: "if"; cond: Expr; then: Expr; else?: Expr }
    // `quiet`: written as an `if let` without `else`, so it has no value.
    | { k: "match"; scrut: Expr; arms: Arm[]; quiet?: boolean }
    // `let pat = e` after a comma in the condition of an `if` or a `while`,
    // which stands in the guard of an arm: whether `e` fits `pat`, whose
    // names are the arm's from there on.
    | { k: "fits"; pat: Pattern; e: Expr }
    | { k: "block"; stmts: Stmt[]; tail?: Expr }
    | { k: "while"; cond: Expr; body: Expr; label?: string }
    // `for name in iter { }`, or `for name in iter ..< to { }` (`through`
    // for `...`). The checker rewrites it into a block around a `while`.
    | {
      k: "for";
      name: string;
      namePos: Pos;
      mut?: boolean; // `for var name`
      iter: Expr;
      to?: Expr;
      through?: boolean;
      body: Expr;
      label?: string;
    }
    // target is a `var`, `index`, `field` or `static` expression
    // `moved` puts back a copy that a call was given.
    | { k: "assign"; target: Expr; value: Expr; moved?: boolean }
    | { k: "return"; value?: Expr }
    | { k: "break"; label?: string }
    | { k: "continue"; label?: string }
  );

// `mut` for one declared `var name`: it can be assigned to in the body.
export type LambdaParam = {
  name: string;
  pos: Pos;
  ann?: TypeExpr;
  local?: string;
  mut?: boolean;
  // As a declared function's, of a closure that a `let` names. In a body
  // `default` is a hidden local.
  default?: string;
  variadic?: boolean;
  place?: string;
};
export type Capture = { local: string; ty: Type };

export type MapEntry = { key: Expr; value: Expr };

export type FieldInit = { name: string; pos: Pos; value: Expr };

// `names` when the fields are written `name: Type`; `defaults` then holds,
// for each field, the hidden function that makes its default value, if any.
export type CtorDecl = {
  name: string;
  pos: Pos;
  fields: TypeExpr[];
  names?: string[];
  defaults?: (string | undefined)[];
};
// `.old = .new` in a union: another name for the choice `.new`, which
// makes it and matches it as `.new` does.
export type CtorAlias = { name: string; pos: Pos; of: string };
// `default`: the hidden function that makes the field's default value.
export type FieldDecl = {
  name: string;
  pos: Pos;
  ty: TypeExpr;
  default?: string;
  // Declared `name: T...`: the last field, a `[T]` that takes the values
  // given after the others.
  variadic?: boolean;
};
// A type is a record when `fields` is set, and an ADT otherwise.
// `exported`: declared `export`, and so there for the files that use the
// module; what is not is the file's own. A type's fields and choices go
// where the type does.
export type TypeDecl = {
  name: string; // full name
  short: string; // as written
  mod: Module;
  exported?: boolean;
  fields?: FieldDecl[];
  pos: Pos;
  tparams: TypeParam[];
  ctors: CtorDecl[];
  aliases?: CtorAlias[];
  // Declared as an `enum`, whose equality is the one derived for it.
  isEnum?: boolean;
  // Declared `recursive struct` or `recursive union`: it may hold a value
  // of its own type.
  recursive?: boolean;
};
// `typealias Name = Type` or `typealias Name<T> = Type`: another name for
// a type that exists, or for one of several according to `T`.
export type AliasDecl = {
  name: string; // full name
  short: string; // as written
  mod: Module;
  exported?: boolean;
  pos: Pos;
  tparams: TypeParam[];
  target: TypeExpr;
  // Declared `recursive typealias`: it may name itself in what it holds.
  recursive?: boolean;
};
// `T` or `T: Show & Eq`; bounds name the traits `T` must implement.
export type TypeParam = { name: string; pos: Pos; bounds: TraitRef[] };
// `args` are the types a trait with parameters is given:
// `Sequence<I64>`.
export type TraitRef = {
  name: string;
  mod?: string;
  pos: Pos;
  args: TypeExpr[];
};

// `trait Show { fn show(x: Self): Bytes; }`. Each method becomes a function
// of the trait's module, generic in `Self`.
// `self`: the first parameter is `self`, so it is called on a value.
export type MethodSig = {
  name: string;
  pos: Pos;
  params: Param[];
  ret?: TypeExpr;
  self: boolean;
  // `get .name:T`: a property.
  prop?: boolean;
  // `let .name<U>(...)`: the type parameters of the function's own.
  tparams?: TypeParam[];
};
export type TraitDecl = {
  name: string; // full name
  short: string;
  mod: Module;
  exported?: boolean;
  pos: Pos;
  // `trait Sequence<Element>`: types that each extension settles.
  tparams: TypeParam[];
  // `trait FloatingPoint: ElementaryFunctions`: the traits it refines.
  supers: TraitRef[];
  methods: MethodSig[];
};

// `extend List<T: Textable>: Textable { fn text(self): Bytes { .. } }`,
// or without a trait, `extend List<T> { .. }`. The checker gives each
// function the full name `Type::name` and adds it to the program's
// functions; `globals` are the `let`s and `var`s written inside, which are
// also among the program's globals.
export type ImplDecl = {
  mod: Module;
  pos: Pos;
  tparams: TypeParam[];
  trait?: TraitRef;
  // The others, of `extend Type: A & B { .. }`: the checker sees which of
  // them each function is for.
  also?: TraitRef[];
  target: TypeExpr;
  methods: FnDecl[];
  globals: GlobalDecl[];
  // Written by the compiler for the struct or union of this full name,
  // which has it where its fields allow.
  derived?: string;
  // Written by the compiler for an `enum`: what is in it gives way to what
  // the program gives the type by the same name.
  spare?: boolean;
};

// `variadic` for one declared `name: T...`: the last parameter, a `[T]` of
// the arguments that follow the others. `mut` for one declared `var name`:
// it can be assigned to in the body, which the caller does not see.
// `default` for one declared `name:T = value`: the full name of the hidden
// function that makes the value for a call that gives none.
// `place` is what the body calls one written `_`: `$0` if it is the first.
export type Param = {
  name: string;
  pos: Pos;
  ty: TypeExpr;
  default?: string;
  local?: string;
  variadic?: boolean;
  mut?: boolean;
  place?: string;
};
// `exported`: declared `export`, by itself or by the `extend` it is in.
// `local`: one a file declares without it, which is the file's own. A
// function has neither if it is not for a file to say: one the compiler
// makes, or one a type has by a trait, which goes where the two do.
export type FnDecl = {
  name: string; // full name
  short: string; // as written
  mod: Module;
  exported?: boolean;
  local?: boolean;
  // Declared in an `extend`, or as `let Type::name`: the type's own.
  member?: boolean;
  pos: Pos;
  tparams: TypeParam[];
  params: Param[];
  ret?: TypeExpr;
  body: Expr; // always a block
  // In an extension: the type `Self` stands for (set by the checker).
  selfTy?: Type;
  // A function of a JavaScript module, which a file uses with this type:
  // `use { name(x:T):R as local } from './file.js'`. `module` is the file
  // as the program knows it, by its path from the main file, and `name`
  // what it calls the function. There is no body.
  js?: { module: string; name: string; pos: Pos };
  // What gives JavaScript a library's `export let name = value`, by its
  // `short`: the value, or if that is a function, what it gives when it is
  // called (made by the checker).
  gives?: "value" | "call";
  // What makes the default of a field, if a `[:]` is written in it.
  empties?: boolean;
  // What makes a default: the names of the parameters or the fields it is
  // among, of which it sees those before its own.
  among?: string[];
  // The first parameter is `self`.
  self?: boolean;
  // `get .name:T { ... }`: a property, read as `value.name`.
  prop?: boolean;
  // `let ::(infix ±)(...)`: the function of an operator.
  operator?: boolean;
  // `let ::(x:T, y:U):Self`: a constructor, which has no name of its own and
  // is known by those of its parameters, `(x:y:)`.
  maker?: boolean;
  // The locals of the body, lambdas included, that are a `var` a lambda
  // captures: each is kept in a box, which the lambda shares (set by the
  // checker).
  boxed?: Set<string>;
  // Whether a lambda in it captures `self`, which it is declared to change
  // (set by the checker).
  lendsSelf?: boolean;
};

// A top-level `let` or `var`: one value for the whole program, made before
// `main` runs. The checker sets `ty`.
export type GlobalDecl = {
  name: string; // full name
  short: string; // as written
  mod: Module;
  // As a function's.
  exported?: boolean;
  local?: boolean;
  // Declared in an `extend`, or as `let Type::name`: the type's own.
  member?: boolean;
  pos: Pos;
  ann?: TypeExpr;
  init: Expr;
  mut: boolean; // `var` rather than `let`
  // A statement at the top of the file being compiled, run in its place
  // among the variables: `init` is the statement and there is no value.
  stmt?: boolean;
  // A variable made after an `await` at the top of a file: a `let` in
  // the statement that waits gives it its value, and `init` is nothing.
  // That statement is `late` too: see `gatherTop` of awaits.ts.
  late?: boolean;
  // Such a statement, in a program whose main file has no statements of
  // its own: the last of them ends by calling `main`.
  callsMain?: boolean;
  // Of a `late` one, the `takesOf` of the value it is given.
  takes?: Takes;
  ty?: Type;
  // In an extension: the type `Self` stands for (set by the checker).
  selfTy?: Type;
};

// `id`: the module that `name` is to the file: see `moduleAt`.
// `names`: with `use { a, b as c } from 'path'`, what the file `by` uses
// of the module by a bare name; `name` is then the name of the module's
// file, for messages.
export type Import = {
  name: string;
  pos: Pos;
  id: string;
  names?: UseName[];
  by?: Module;
};

// `name as local`: `pos` is where `name` is, and `at` where `local` is.
// `sig`: the type it was given, as a function of a JavaScript module is.
export type UseName = {
  name: string;
  local: string;
  pos: Pos;
  at: Pos;
  sig?: { params: Param[]; ret?: TypeExpr };
};

// What one file parses to, and what all of a program's files add up to.
export type Program = {
  // Built with `--js`, for a JavaScript engine.
  js?: boolean;
  // Built with `--lib`: a library, whose functions JavaScript calls.
  lib?: boolean;
  types: TypeDecl[];
  aliases: AliasDecl[];
  fns: FnDecl[];
  globals: GlobalDecl[];
  traits: TraitDecl[];
  impls: ImplDecl[];
  imports: Import[];
  // Every `Shape & Named` that is written where a type is.
  joins: Join[];
};

// Traits joined where a type is asked for: `t` is named `&`, and has the
// traits for its arguments.
export type Join = { mod: Module; t: TypeExpr & { k: "name" } };

// The functions that a library gives out by their `short` names: those its
// main file exports, but for those of a type; and once it is checked, one
// for each variable that it exports.
export function givenOut(program: Program): FnDecl[] {
  if (program.lib !== true) return [];
  return program.fns.filter((f) =>
    f.mod.name === "" && f.exported === true && !f.name.includes("::")
  );
}

// What decides which impl of a trait a type uses: the type without its
// arguments. Function types have none.
export function typeHead(t: Type): string | undefined {
  switch (t.k) {
    case "int":
      return "Int64";
    case "sized":
      return (t.signed ? "Int" : "UInt") + t.bits;
    case "byte":
      return "Byte";
    case "float":
      return "Float64";
    case "float32":
      return "Float32";
    case "vec":
      return vecName(t.shape);
    case "bool":
      return "Bool";
    case "unit":
      return "Unit";
    case "array":
      return isBytes(t) ? "Bytes" : "Array";
    case "adt":
      return t.name;
    default:
      return undefined;
  }
}

// `42n` is `BigInt::fromI64(42)`, and one of more digits than an Int64 is
// sure to hold is `BigInt::literal` of them. In a pattern `-` may be before
// the digits.
export function bigLiteral(pos: Pos, text: string): Expr {
  const small = text.length <= 18;
  const callee: Expr = {
    k: "static",
    pos,
    tyName: "BigInt",
    name: small ? "fromI64" : "literal",
    namePos: pos,
    head: "core.BigInt",
  };
  const digits: Expr = small
    ? { k: "int", pos, text }
    : { k: "str", pos, value: text };
  return { k: "call", pos, callee, args: [digits] };
}

// The pattern `text`, an integer with `-` before it or not, of a BigInt.
export function bigPattern(pos: Pos, text: string): Pattern {
  const minus = text.startsWith("-");
  const digits = text.slice(minus ? 1 : 0).replace(/^0+(?=.)/, "");
  const shown = minus && digits !== "0" ? "-" + digits : digits;
  return { k: "big", pos, text: shown, value: bigLiteral(pos, shown) };
}

// Whether `name` is that of a `set`, `count=` or `[Int64]=`, and not of the
// function of an operator, `infix<=`.
export function setsName(name: string): boolean {
  return /[\]A-Za-z0-9_]=$/.test(name);
}

// Whether a function of a type by the name `short` is a constructor, which
// is known by what its parameters are called: `(x:y:)`.
export function isMaker(short: string): boolean {
  return short === "()" || (short.startsWith("(") && short.endsWith(":)"));
}

// Whether `e` is `nil` as it is written, or a block that ends in one.
export function bareNil(e: Expr): boolean {
  if (e.k === "block") return e.tail !== undefined && bareNil(e.tail);
  return e.k === "ctor" && e.std === true && e.name === "nil" &&
    e.of === undefined;
}

// The ways through `e` that give its value, if it is an `if` with an
// `else` or a `match`: the two blocks, or the arms.
export function sidesOf(e: Expr): Expr[] | undefined {
  if (e.k === "if") {
    return e.else === undefined ? undefined : [e.then, e.else];
  }
  if (e.k !== "match" || e.quiet) return undefined;
  // `a ?? b` is a `match` too, whose `b` is no side of this kind.
  const first = e.arms[0]?.body;
  if (first?.k === "var" && first.name === "%value") return undefined;
  return e.arms.map((a) => a.body);
}

// Whether some way through `e`, a block, an `if` or a `match`, ends in a
// `nil` as it is written.
export function endsNil(e: Expr): boolean {
  if (e.k === "block") return e.tail !== undefined && endsNil(e.tail);
  return sidesOf(e)?.some(endsNil) ?? bareNil(e);
}

// What a call may ask of a function beside the types of its parameters:
// their `names`, the `defaults` of the last ones, each a hidden function,
// and whether it is `variadic`.
export type Takes = {
  names?: string[];
  defaults?: (string | undefined)[];
  variadic?: boolean;
};

// That of `e`, if it is a closure that names its parameters, for the `let`
// whose value it is. It is the variable's and no part of its type, so a
// `var`, which may be given another function, has none.
export function takesOf(e: Expr): Takes | undefined {
  return e.k === "lambda" && !e.implicit
    ? {
      names: e.params.map((p) => p.name),
      defaults: defaultsOf(e.params),
      variadic: e.params.at(-1)?.variadic,
    }
    : undefined;
}

// The hidden functions that make the default values of `params`, if any
// has one.
export function defaultsOf(
  params: { default?: string }[],
): (string | undefined)[] | undefined {
  return params.some((p) => p.default !== undefined)
    ? params.map((p) => p.default)
    : undefined;
}
