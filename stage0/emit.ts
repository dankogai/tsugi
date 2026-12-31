// Checked AST -> WAT text. No optimization.
//
// Representation:
//   Int64   i64
//   Bool    i32
//   Float64 f64
//   VI32x4  v128, and so every vector
//   Array   (ref $Array<T>), a struct of a GC array of T's representation
//           ($Array<T>.data) and how many of its elements are in use, so
//           that an array can grow
//   Bytes   (ref $Array<Byte>), the array of Byte, whose GC array is a
//           $Bytes, of i8, which the runtime takes and gives by itself
//   record  (ref $T), a struct with one mutable field per field
//   ADT T   (ref $T); each constructor C is a final subtype $T.C whose
//           fields are the constructor's arguments. Matching is ref.test.
//   fn      (ref $F), a closure: a struct whose field 0 is the code. The
//           code takes the closure itself as an extra first parameter. A
//           lambda that captures variables allocates a subtype of $F with
//           one more field per captured value; its code casts the closure
//           back to that subtype and copies the fields into locals.
//   `()`    no value at all where it is worked out or returned; an i32
//           that is always 0 where it is kept, in a variable, a field, an
//           element or a parameter, which generic code may ask for
//
// Generics are monomorphized: starting from `main`, every distinct
// instantiation of a generic function or type that is reached gets its own
// copy, named like `$length<Int64>` or `$Pair<Int64|Bytes>`. Nothing that is
// unreachable from `main` is emitted.
//
// Reference-typed locals are declared nullable (wasm needs a default value)
// and read back through ref.as_non_null.

import {
  bind,
  BYTES,
  type Capture,
  type Expr,
  fail,
  type FnDecl,
  folded,
  givenOut,
  HELD,
  heldBy,
  INT,
  intRange,
  isBytes,
  opened,
  type Pattern,
  plainly,
  type Pos,
  type Program,
  selfNamed,
  showType,
  type Stmt,
  subst,
  type Type,
  typeHead,
  typeKey,
  UNIT,
  vecName,
} from "./ast.ts";
import {
  type FnSig,
  implOf,
  IN_MEMORY,
  type Info,
  INTRINSICS,
  MATH_ONE,
  MATH_TWO,
} from "./check.ts";
import { forms, Reached } from "./reach.ts";
import {
  RUNTIME_FUNCS,
  RUNTIME_JS_FUNCS,
  RUNTIME_JS_IMPORTS,
  RUNTIME_LIB_FUNCS,
  RUNTIME_RUN_FUNCS,
  RUNTIME_TYPES,
} from "./runtime.ts";
import { keeping } from "./keeps.ts";

type Env = Map<string, Type>;

// Why an index that no element is at stops the program.
const OUTSIDE = "index out of range";

// One wasm function still to be emitted: an instance of a top-level
// function, or a lambda lifted out of one.
type Work = {
  name: string;
  // The top-level instance this code belongs to; prefixes lambda names.
  root: string;
  env: Env;
  // `inout` marks a parameter declared `var`, which comes in as its box.
  params: { local: string; ty: Type; inout?: boolean }[];
  ret: Type;
  body: Expr;
  closure?: Closure;
  // The locals kept in a box: a `var` that a lambda captures.
  boxed: Set<string>;
  // The locals of Bytes given more, `s ++= x`, that keep room at the end
  // of their array to grow into: see `grows`.
  // In a function declared `var .name` the local that is `self`: the value
  // it changes, which its caller has made sure nothing else holds. If a
  // lambda captures it, `lends`, that has it in a box: see `boxOfSelf`.
  self?: string;
  lends?: boolean;
  // In a lambda the local that is `self` of the function it is in, if it is
  // in the box of that.
  outer?: string;
  // Whether the code is the program's rather than core's or the eval
  // library's, so that a line of it is one to show.
  mine: boolean;
  // The parameters, by their locals, that are given a lambda which
  // captures nothing, by the function its code is: a call of one is a
  // call of that function, not through the closure.
  known?: Map<string, string>;
};

// Present on lambdas. `fnType` is the wasm closure type the lambda is used
// as; `struct` is what it allocates, which differs when it captures.
type Closure = {
  fnType: string;
  struct: string;
  captures: Capture[];
  // The local that holds the closure itself, for one that has a name.
  self?: string;
};

// Instantiations nested deeper than this are taken to be runaway
// polymorphic recursion, which monomorphization cannot compile.
const MAX_TYPE_DEPTH = 32;

function depth(t: Type): number {
  let d = 0;
  if (t.k === "array") {
    d = depth(t.elem);
  } else if (t.k === "adt") {
    for (const a of t.args) d = Math.max(d, depth(a));
  } else if (t.k === "fn") {
    for (const p of t.params) d = Math.max(d, depth(p));
    d = Math.max(d, depth(t.ret));
  } else {
    return 0;
  }
  return d + 1;
}

// Whether a value of `t` is an i64: an integer of any size, kept as the
// number it is, or a byte.
function wide(t: Type): boolean {
  return t.k === "int" || t.k === "sized" || t.k === "byte";
}

// The instructions that count the bits of an integer.
const BITS: Record<string, string> = {
  "%bitsLeading": "clz",
  "%bitsTrailing": "ctz",
  "%bitsOn": "popcnt",
};

// How `%loadI16` and `%storeI16` begin, the instructions that an element of a
// Buffer is read and kept by, and nothing for any other name.
function inMemory(name: string | undefined): string | undefined {
  const m = /^%(load|store)(\w+)$/.exec(name ?? "");
  if (m === null || !Object.hasOwn(IN_MEMORY, m[2])) return undefined;
  const { op, as } = IN_MEMORY[m[2]];
  return "(" + op + "." + m[1] + (m[1] === "load" ? as : as.split("_")[0]);
}

// How an element of `t` is kept in a Buffer: the instructions that read one
// and keep one, and how many bytes it is. Undefined of what core has no such
// instruction for.
function keptAs(
  t: Type,
): { load: string; store: string; width: number } | undefined {
  const name = Object.keys(IN_MEMORY).find((n) =>
    typeKey(IN_MEMORY[n].ty) === typeKey(t)
  );
  if (name === undefined) return undefined;
  const { op, as } = IN_MEMORY[name];
  return {
    load: inMemory("%load" + name)!,
    store: inMemory("%store" + name)!,
    width: Number(as.split("_")[0] || op.slice(1)) / 8,
  };
}

// `code`, the result of arithmetic on integers of type `t`, brought back
// into the range of `t`: what does not fit wraps around.
function wrapped(t: Type, code: string): string {
  if (t.k !== "sized" || t.bits === 64) return code;
  if (!t.signed) {
    return "(i64.and " + code + " (i64.const " +
      ((1n << BigInt(t.bits)) - 1n) + "))";
  }
  const by = " (i64.const " + (64 - t.bits) + "))";
  return "(i64.shr_s (i64.shl " + code + by + by;
}

// The texts that every trap is written with, and those that the prelude
// itself gives as the reason for one, by their places there.
const TRAPS = [
  " line ",
  ": ",
  "integer overflow",
  "division by zero",
  "cannot convert nan to an integer",
];
const OVERFLOW = " (i32.const " + TRAPS.indexOf("integer overflow") + ")";

// `code`, the exact result of arithmetic on integers of type `t` smaller
// than 64 bits, which traps if it does not fit `t`. `at` is what a trap is
// told of where it is, here and below: see `$%rt.trap`.
function fitted(t: Type, code: string, at: string): string {
  const [low, high] = intRange(t);
  return (low === 0n
    ? "(call $%rt.fitu " + code + " (i64.const " + high + ")"
    : "(call $%rt.fit " + code + " (i64.const " + low + ") (i64.const " +
      high + ")") + OVERFLOW + at + ")";
}

// Whether `code` is a number above 0 that is written out: dividing by it
// never traps, so it is one instruction, which an engine can make faster.
function divides(code: string): boolean {
  return /^\(i64\.const [1-9]\d*\)$/.test(code);
}

// The count of a shift by a number that is written out, from 0 to one less
// than the width `bits`: such a shift is one instruction, and needs nothing
// of the runtime's. Otherwise -1.
function shiftCount(code: string, bits: number): number {
  const m = /^\(i64\.const (\d{1,2})\)$/.exec(code);
  return m !== null && Number(m[1]) < bits ? Number(m[1]) : -1;
}

// `l op r` on two integers of type `t`. `+`, `-` and `*` trap where the
// result does not fit, as `/` and `%` do on the least signed value by -1,
// and their forms with `&` wrap around. A UInt64 has its own division,
// ordering and shifts; the smaller types are numbers an Int64 holds.
// `<<` and `>>` are Swift's smart shifts, and `&<<` and `&>>` shift by the
// count modulo the number of bits.
function intBinary(
  op: string,
  t: Type,
  l: string,
  r: string,
  at: string,
  by: Type = t,
): string {
  const bits = t.k === "sized" ? t.bits : 64;
  const signed = t.k !== "sized" || t.signed;
  // Whether the count of a shift may be below zero. A UInt64 has shifts of
  // its own for that; the other types are numbers an Int64 holds.
  const either = signed || by.k !== "sized" || by.signed;
  const own = either && !signed && bits === 64 ? "by" : "";
  const word = bits === 64;
  const of = (code: string) => "(" + code + " " + l + " " + r + ")";
  const call = (name: string, ...more: string[]) =>
    "(call $%rt." + name + " " + l + " " + r +
    more.join("") + ")";
  const width = " (i64.const " + bits + ")";
  switch (op) {
    case "+":
    case "-":
    case "*": {
      const name = { "+": "add", "-": "sub", "*": "mul" }[op];
      if (!word) return fitted(t, of(INT_OPS[op]), at);
      return call(signed ? name : name + "u", at);
    }
    case "&+":
    case "&-":
    case "&*":
      return wrapped(t, of(INT_OPS[op.slice(1)]));
    case "/":
      if (divides(r)) return of(signed ? "i64.div_s" : "i64.div_u");
      if (!signed) return call("divu", at);
      return word ? call("div", at) : fitted(t, call("div", at), at);
    case "&/":
      if (divides(r)) return of(signed ? "i64.div_s" : "i64.div_u");
      if (!signed) return call("divu", at);
      return word ? call("divw", at) : wrapped(t, call("div", at));
    case "%":
      if (divides(r)) return of(signed ? "i64.rem_s" : "i64.rem_u");
      if (!signed) return call("remu", at);
      return call("rem", " (i64.const " + intRange(t)[0] + ")", at);
    case "<<":
      if (shiftCount(r, bits) >= 0) return wrapped(t, of("i64.shl"));
      return wrapped(t, call(either ? "shl" + own : "shlu", width));
    case ">>":
      if (shiftCount(r, bits) >= 0) {
        return of(signed ? "i64.shr_s" : "i64.shr_u");
      }
      if (!either) return call("shru", width);
      return wrapped(t, call("shr" + own, width));
    case "&<<":
    case "&>>": {
      const by = word
        ? r
        : "(i64.and " + r + " (i64.const " + (bits - 1) + "))";
      const code = op === "&<<"
        ? "i64.shl"
        : signed || !word
        ? "i64.shr_s"
        : "i64.shr_u";
      const done = "(" + code + " " + l + " " + by + ")";
      return op === "&<<" ? wrapped(t, done) : done;
    }
    default: {
      const code = word && !signed
        ? INT_OPS[op].replace("_s", "_u")
        : INT_OPS[op];
      return of(code);
    }
  }
}

// What a function of type `t` is passed: a parameter declared `var` as a
// link to the variable, which is the box that keeps it.
function passed(t: Type & { k: "fn" }): Type[] {
  return t.params.map((p, n) =>
    t.vars?.[n] ? { k: "adt", name: "core.Link", args: [p] } : p
  );
}

// The name of a concrete type, usable inside a WAT identifier.
// The name of `t` in wasm: of its folded form, so that one type has one
// name, however a self-named alias in it was come at.
// A constructor's name, `P::(x:y:)`, without the parentheses, which no name
// of WebAssembly's text has.
function plainName(name: string): string {
  const at = name.endsWith(")") ? name.lastIndexOf("::(") : -1;
  return at < 0
    ? name
    : name.slice(0, at + 2) + name.slice(at + 3, name.length - 1);
}

function mangle(t: Type): string {
  return mangled(selfNamed.size === 0 ? t : folded(t));
}

function mangled(t: Type): string {
  switch (t.k) {
    case "int":
      return "Int64";
    case "sized":
    case "byte":
      return showType(t);
    case "bool":
      return "Bool";
    case "float":
      return "Float64";
    case "float32":
      return "Float32";
    case "vec":
      return vecName(t.shape);
    case "array":
      return "Array<" + mangled(t.elem) + ">";
    case "unit":
      return "Unit";
    case "adt":
      return t.name + mangledArgs(t.args);
    case "fn":
      return "fn<" + passed(t).map(mangled).join("|") + ":" + mangled(t.ret) +
        ">";
    default:
      throw new Error("type is not concrete: " + t.k);
  }
}

function mangleArgs(args: Type[]): string {
  return mangledArgs(selfNamed.size === 0 ? args : args.map(folded));
}

function mangledArgs(args: Type[]): string {
  return args.length === 0 ? "" : "<" + args.map(mangled).join("|") + ">";
}

function isRef(t: Type): boolean {
  return t.k === "array" || t.k === "adt" || t.k === "fn";
}

// The most elements that an array written out is made of at once, if they
// are more than numbers written out.
const LONG = 32;

// Whether `e` is a number or a Bool written out.
function plain(e: Expr): boolean {
  return e.k === "int" || e.k === "float" || e.k === "bool" ||
    (e.k === "unary" && e.op === "-" && plain(e.e));
}

const INT_OPS: Record<string, string> = {
  "+": "i64.add",
  "-": "i64.sub",
  "*": "i64.mul",
  "/": "i64.div_s",
  "%": "i64.rem_s",
  "<": "i64.lt_s",
  "<=": "i64.le_s",
  ">": "i64.gt_s",
  ">=": "i64.ge_s",
  "==": "i64.eq",
  "!=": "i64.ne",
  "&": "i64.and",
  "|": "i64.or",
  "~": "i64.xor",
  "<<": "i64.shl",
  ">>": "i64.shr_s",
};

const FLOAT_OPS: Record<string, string> = {
  "+": "f64.add",
  "-": "f64.sub",
  "*": "f64.mul",
  "/": "f64.div",
  "<": "f64.lt",
  "<=": "f64.le",
  ">": "f64.gt",
  ">=": "f64.ge",
  "==": "f64.eq",
  "!=": "f64.ne",
};

// A lane of a vector of `shape`, as an instruction is given it: an
// integer of fewer than 64 bits as an i32, which tsugi keeps as an i64.
function laneIn(shape: string, code: string): string {
  return shape[0] === "i" && shape !== "i64x2"
    ? "(i32.wrap_i64 " + code + ")"
    : code;
}

// Lane `n` of the vector `code`, as tsugi keeps a number of its type.
function laneOut(shape: string, n: number, code: string): string {
  if (shape[0] === "f" || shape === "i64x2") {
    return "(" + shape + ".extract_lane " + n + " " + code + ")";
  }
  const signed = shape === "i32x4" ? "" : "_s";
  return "(i64.extend_i32_s (" + shape + ".extract_lane" + signed + " " + n +
    " " + code + "))";
}

// A vector of `shape` of the lanes `lanes`, worked out in order: the
// first in every lane, and each after it in its own.
function vecMake(shape: string, lanes: string[]): string {
  let code = "(" + shape + ".splat " + laneIn(shape, lanes[0]) + ")";
  for (let n = 1; n < lanes.length; n++) {
    code = "(" + shape + ".replace_lane " + n + " " + code + " " +
      laneIn(shape, lanes[n]) + ")";
  }
  return code;
}

// The vector of the integers of the same size as the floats of `shape`,
// which a comparison of them gives.
function vecMask(shape: string): string {
  return shape === "f32x4" ? "i32x4" : shape === "f64x2" ? "i64x2" : shape;
}

// `l op r` on two vectors of `shape`, an operator that the checker left as
// one instruction; `&<<` and `&>>` shift by a lane's number.
function vecBinary(op: string, shape: string, l: string, r: string): string {
  const of = (code: string) => "(" + code + " " + l + " " + r + ")";
  const bits: Record<string, string> = {
    "&": "v128.and",
    "|": "v128.or",
    "~": "v128.xor",
  };
  if (bits[op] !== undefined) return of(bits[op]);
  if (op === "==" || op === "!=") {
    const all = "(" + vecMask(shape) + ".all_true " + of(shape + ".eq") + ")";
    return op === "==" ? all : "(i32.eqz " + all + ")";
  }
  if (op === "&<<" || op === "&>>") {
    const code = shape + (op === "&<<" ? ".shl " : ".shr_s ");
    const by = shape === "i64x2"
      ? "(i32.wrap_i64 " + r + ")"
      : laneIn(shape, r);
    return "(" + code + l + " " + by + ")";
  }
  const names: Record<string, string> = {
    "+": "add",
    "-": "sub",
    "*": "mul",
    "/": "div",
    "&+": "add",
    "&-": "sub",
    "&*": "mul",
  };
  return of(shape + "." + names[op]);
}

// What the closure `f` gives, if it gives the same every time without
// doing anything else: a number or a Bool, written out, or made of such
// with `-`, `+` and `*`. Then `array(n, f)` fills an array with it.
function constantOf(f: Expr): Expr | undefined {
  if (f.k !== "lambda") return undefined;
  let value = f.body;
  if (value.k === "block") {
    if (value.stmts.length > 0 || value.tail === undefined) return undefined;
    value = value.tail;
  }
  return constant(value) ? value : undefined;
}

function constant(e: Expr): boolean {
  switch (e.k) {
    case "int":
    case "float":
    case "bool":
      return true;
    case "unary":
      return e.op === "-" && constant(e.e);
    case "binary":
      return ["+", "-", "*"].includes(e.op) && constant(e.l) &&
        constant(e.r);
    case "ctor":
      // A small integer converted, as `Byte(0)` is: every number type
      // holds it.
      return e.conv !== undefined && e.args.length === 1 &&
        e.args[0].k === "int" && /^\d{1,3}$/.test(e.args[0].text) &&
        Number(e.args[0].text) < 128;
    default:
      return false;
  }
}

const ZERO = "(i32.const 0)";

// Whether every part of `t` is known: it is of no type parameter.
function concrete(t: Type): boolean {
  t = opened(t);
  return t.k === "array"
    ? concrete(t.elem)
    : t.k === "adt"
    ? t.args.every(concrete)
    : t.k === "fn"
    ? t.params.every(concrete) && concrete(t.ret)
    : t.k !== "param" && t.k !== "meta";
}

// The arrays that `shift` or `unshift` is called on begin anywhere in their
// GC array, so that no element has to move. That is one field more, and one
// sum for each index, and other arrays do without: `begins` has the names of
// the types that have it. Those that the checker has seen shifted are known
// before. One that only a generic function shifts is known when all is
// written, and then it is all written again.
export function emit(program: Program, info: Info): string {
  const begins = new Set(
    info.shifted.map((t) => opened(subst(t, new Map()))).filter(concrete).map(
      mangle,
    ),
  );
  while (true) {
    const more = new Set<string>();
    const wat = emitOnce(program, info, begins, more);
    if (more.size === 0) return wat;
    for (const t of more) begins.add(t);
  }
}

function emitOnce(
  program: Program,
  info: Info,
  begins: Set<string>,
  more: Set<string>,
): string {
  // Work lists: entries are appended as they are first referred to.
  const work: Work[] = [];
  const fnSeen = new Set<string>();
  // Of each function asked about, by its full name, the instruction of
  // WebAssembly's that it is, as `(f64.sqrt`, or null: one of core's,
  // not generic, whose body is only `sqrt64(self)` or the like, its
  // parameters in order.
  const mathWrappers = new Map<string, string | null>();
  function mathWrapper(name: string): string | undefined {
    if (!mathWrappers.has(name)) {
      let op: string | null = null;
      const decl = program.fns.find((f) => f.name === name);
      const b = decl?.body;
      const tail = b?.k === "block" && b.stmts.length === 0
        ? b.tail
        : undefined;
      const m = tail?.k === "call" && tail.direct !== undefined
        ? /^%([a-z]+)(64|32)$/.exec(tail.direct)
        : null;
      if (
        decl !== undefined && decl.mod.name === "core" &&
        decl.tparams.length === 0 && decl.js === undefined &&
        info.fns.get(name)?.method === undefined && m !== null &&
        [...MATH_ONE, ...MATH_TWO].includes(m[1]) && tail?.k === "call" &&
        tail.args.length === decl.params.length &&
        tail.args.every((a, i) =>
          a.k === "var" && a.local !== undefined &&
          a.local === decl.params[i].local
        )
      ) op = "(f" + m[2] + "." + m[1];
      mathWrappers.set(name, op);
    }
    return mathWrappers.get(name) ?? undefined;
  }
  // The full names of core's functions, made when first asked for.
  let coreNames: Set<string> | undefined;
  const keeps = keeping((name) => program.fns.find((f) => f.name === name));
  const coreFns = () =>
    coreNames ??= new Set(
      program.fns.filter((f) => f.mod.name === "core").map((f) => f.name),
    );
  // Those of them that are core's, or the eval library's.
  const theirs = new Set<string>();
  const typeInstances: Type[] = [];
  const typeSeen = new Set<string>();
  // Closure structs of capturing lambdas, already rendered.
  const envTypes: string[] = [];

  // The type of a box that keeps a `t`, which a function, the lambdas that
  // capture a `var` of it and the links made to it share: a `t^`.
  function boxType(t: Type): string {
    return heapType({ k: "adt", name: "core.Link", args: [t] });
  }
  // Whether the concrete type `t` implements `trait`, as the checker would
  // find: by an extension of its own, and what that asks of its arguments.
  // A self-named alias that it asks of again is taken to.
  const implementing: string[] = [];
  function implementsTrait(trait: string, t: Type): boolean {
    t = folded(t);
    if (t.k === "adt" && selfNamed.has(t.name)) {
      const duty = trait + " " + t.name;
      if (implementing.includes(duty)) return true;
      implementing.push(duty);
      const yes = implementsTrait(trait, opened(t));
      implementing.pop();
      return yes;
    }
    t = opened(t);
    const head = typeHead(t);
    const impl = implOf(info, trait, head);
    if (impl === undefined) return false;
    const args = t.k === "adt" ? t.args : t.k === "array" ? [t.elem] : [];
    return impl.tparams.every((p, i) =>
      impl.bounds[i].every((b) =>
        implementsTrait(b, args[impl.args.indexOf(p)])
      )
    );
  }
  // Functions that adapt a top-level function to the closure convention.
  const wrappers = new Map<string, string>();
  // Every function named by a ref.func; wasm wants them declared.
  const funcRefs: string[] = [];
  let raises = false;
  // Whether anything calls the BigInt of a JavaScript engine.
  let js = false;
  // Whether a BigInt is that engine's, a value of the host's: where the
  // struct has no fields, as in bigint_js.tsugi.
  // So is a JSPromise, the engine's Promise, of promise_js.tsugi, and what
  // an `Any` holds, an `AnyHeld`, which is any reference at all.
  const hostBig = info.adts.get("core.BigInt")?.fields?.length === 0;
  function isHost(t: Type): boolean {
    t = opened(t);
    if (t.k !== "adt") return false;
    return (hostBig && t.name === "core.BigInt") ||
      t.name === "core.JSPromise" || t.name === "core.JSValue" ||
      t.name === "core.AnyHeld";
  }
  // What the module imports of JavaScript modules: a function for each
  // that a file uses and something calls.
  const uses: string[] = [];
  // A function of a JavaScript module, as the file that uses it knows it:
  // one that calls the host's with what it was given, each as JavaScript
  // has it, and gives what comes back as tsugi does. A Float64 and an
  // Int64 cross as they are, a number and a BigInt; an integer of fewer
  // bits is a number too; and the rest are values of the host's, which
  // value_js.tsugi and the runtime make and take. So is an Int64 that comes
  // back: WebAssembly would drop what is over 64 bits.
  function jsFunction(wasmName: string, decl: FnDecl, sig: FnSig) {
    js = true;
    const pos = decl.pos;
    const head = (t: Type) => typeHead(t)!.replace("core.", "");
    let header = "(func " + wasmName;
    let wires = "";
    let call = "(call " + wasmName + "%js";
    for (const [i, t] of sig.params.entries()) {
      header += " (param $p" + i + " " + valType(t) + ")";
      const x = "(local.get $p" + i + ")";
      const name = head(t);
      if (["Float64", "Float32", "Int64"].includes(name)) {
        wires += " " + valType(t);
        call += " " + x;
      } else if (t.k === "sized" && t.bits < 64) {
        wires += " f64";
        call += " (f64.convert_i64_s " + x + ")";
      } else if (name === "JSValue") {
        wires += " (ref null extern)";
        call += " (call $%rt.jsOut " + x + ")";
      } else {
        wires += " (ref extern)";
        call += " " + (name === "BigInt" ? x : "(call " +
          (name === "Text"
            ? fnRef("core.jsFromText", [], pos)
            : name === "UInt64"
            ? "$%rt.jsUnsigned"
            : "$%rt.js" + name) +
          " " + (name === "Bytes"
            ? "(call " + helper(BYTES, "raw") + " " + x + ")"
            : x) +
          ")");
      }
    }
    call += ")";
    const ret = sig.ret;
    let wire = "";
    let body = call;
    if (ret.k !== "unit") {
      const name = head(ret);
      if (["Float64", "Float32"].includes(name)) {
        wire = " (result " + valType(ret) + ")";
      } else {
        wire = " (result (ref null extern))";
        const value = "(call $%rt.jsValue " + call + ")";
        if (name === "Promise") {
          const of = ret.k === "adt" ? ret.args[0] : ret;
          body = "(call " + fnRef("core.jsAwait", [of], pos) + " " + value +
            " " + fnValue("core.jsTo" + head(of), [], pos) + ")";
        } else if (name === "JSValue") {
          body = value;
        } else {
          body = "(call " + fnRef("core.jsTo" + name, [], pos) + " " + value +
            ")";
        }
      }
    }
    uses.push(
      '  (import "' + decl.js!.module + '" "' + decl.js!.name + '" (func ' +
        wasmName + "%js" + (wires === "" ? "" : " (param" + wires + ")") +
        wire + "))",
    );
    helpers.set(wasmName, "  " + header + result(ret) + "\n    " + body + ")");
  }
  // Making one of those is a call to the host, so one that is written
  // out, `42n` or the `1` of `x + 1`, is made the first time it is come
  // to and kept in a variable of the module's, which `once` gives the
  // function that reads it: `code` is what makes the number of `digits`.
  const written = (direct: string, args: Expr[]): string | undefined => {
    const a = args.length === 1 ? args[0] : undefined;
    const ofInt = direct === "core.BigInt::fromI64" ||
      direct === "core.BigInt::fromReal" ||
      direct === "core.BigInt::fromIntegerLiteral";
    return a?.k === "int" && ofInt
      ? a.text
      : a?.k === "str" && direct === "core.BigInt::literal"
      ? a.value
      : undefined;
  };
  const constants: string[] = [];
  function once(digits: string, code: string): string {
    const name = "$%big." + digits;
    if (!helpers.has(name)) {
      constants.push(
        "  (global " + name + " (mut (ref null extern)) (ref.null extern))",
      );
      helpers.set(
        name,
        "  " + [
          "(func " + name + " (result (ref extern))",
          "(if (ref.is_null (global.get " + name + "))",
          "  (then (global.set " + name + " " + code + ")))",
          "(ref.as_non_null (global.get " + name + ")))",
        ].join("\n    "),
      );
    }
    return "(call " + name + ")";
  }

  // The name of `t`. What core asks to know how a collection writes it, a
  // `kind`, is "Any" of a trait's value, which is written as one.
  function nameAsked(t: Type, kind?: boolean): string {
    const o = opened(t);
    return kind && o.k === "adt" && heldBy(o.name) !== undefined
      ? "Any"
      : showType(t);
  }

  // What the function `make` gives, a `heap`, which is made once and kept.
  function tableOnce(make: string, heap: string): string {
    const name = "$%once." + make.slice(1);
    if (!helpers.has(name)) {
      constants.push(
        "  (global " + name + " (mut (ref null " + heap + ")) (ref.null " +
          heap + "))",
      );
      helpers.set(
        name,
        "  " + [
          "(func " + name + " (result (ref " + heap + "))",
          "(if (ref.is_null (global.get " + name + "))",
          "  (then (global.set " + name + " (call " + make + "))))",
          "(ref.as_non_null (global.get " + name + ")))",
        ].join("\n    "),
      );
    }
    return "(call " + name + ")";
  }

  // Bytes written out, which are made once and kept too. They are flagged
  // as held twice, so that what changes them changes a copy.
  function bytesOnce(value: string): string {
    const bytes = stringLit(value);
    const s = strings.get(value)!;
    const name = "$%bytes." + s.id.slice(5);
    if (!helpers.has(name)) {
      const h = heapType(BYTES);
      constants.push(
        "  (global " + name + " (mut (ref null " + h + ")) (ref.null " + h +
          "))",
      );
      helpers.set(
        name,
        "  " + [
          "(func " + name + " (result (ref " + h + "))",
          "(if (ref.is_null (global.get " + name + "))",
          "  (then (global.set " + name + " (struct.new " + h + " " + bytes +
          " (i32.const " + s.len + ") (i32.const 1)" +
          (moves(BYTES) ? " " + ZERO : "") + "))))",
          "(ref.as_non_null (global.get " + name + ")))",
        ].join("\n    "),
      );
    }
    return "(call " + name + ")";
  }

  // A Text written out, made once and kept: each time it is used it is the
  // same Text, flagged as held twice, so that what changes it changes a
  // copy, as it does any Text held twice. Its bytes are never changed.
  function textOnce(value: string): string {
    const bytes = bytesOnce(value);
    const name = "$%text." + strings.get(value)!.id.slice(5);
    if (!helpers.has(name)) {
      const h = heapType({ k: "adt", name: "core.Text", args: [] });
      constants.push(
        "  (global " + name + " (mut (ref null " + h + ")) (ref.null " + h +
          "))",
      );
      helpers.set(
        name,
        "  " + [
          "(func " + name + " (result (ref " + h + "))",
          "(if (ref.is_null (global.get " + name + "))",
          "  (then (global.set " + name + " (struct.new " + h + " " + bytes +
          " (i64.const 0) (i64.const 0) (i32.const 1)))))",
          "(ref.as_non_null (global.get " + name + ")))",
        ].join("\n    "),
      );
    }
    return "(call " + name + ")";
  }

  // The wasm name of function `name` at type arguments `targs`.
  // `known`, if given, says of each parameter the function of the lambda
  // it is given, or "": the instance is one of its own, in which a call of
  // such a parameter calls that function.
  function fnRef(
    name: string,
    targs: Type[],
    pos: Pos,
    known?: string[],
  ): string {
    // A trait's function is whichever impl fits the type `Self` is here.
    // The checker has made sure there is one.
    const method = info.fns.get(name)!.method;
    if (method !== undefined) {
      const self = opened(targs[0]);
      const impl = implOf(info, method.trait, typeHead(self))!;
      const args = self.k === "adt"
        ? self.args
        : self.k === "array"
        ? [self.elem]
        : [];
      const implArgs = impl.tparams.map((p) => args[impl.args.indexOf(p)]);
      // The function's own type parameters come after `Self` and the
      // trait's, and after the extension's in the function that fits.
      const own = targs.slice(1 + info.traits.get(method.trait)!.params.length);
      return fnRef(
        impl.methods.get(method.short)!,
        implArgs.concat(own),
        pos,
        known,
      );
    }
    // What every array has by a trait, of `[Byte]`, is what Bytes has.
    if (name.startsWith("Array::") && opened(targs[0]).k === "byte") {
      const own = "Bytes::" + name.slice(7);
      const trait = [...info.impls.values()].find((i) =>
        i.head === "Bytes" && i.methods.get(name.slice(7)) === own
      );
      if (trait !== undefined) return fnRef(own, targs.slice(1), pos, known);
    }
    const given = known?.some((k) => k !== "") === true;
    const wasmName = "$" + plainName(name) + mangleArgs(targs) +
      (given ? "%with" + known!.map((k) => "." + k.slice(1)).join("") : "");
    if (!fnSeen.has(wasmName)) {
      if (targs.some((t) => depth(t) > MAX_TYPE_DEPTH)) {
        fail(
          pos,
          "`" + plainly(name) + "` is instantiated at ever-growing types",
        );
      }
      fnSeen.add(wasmName);
      const decl = program.fns.find((f) => f.name === name)!;
      const sig = info.fns.get(name)!;
      if (decl.js !== undefined) {
        jsFunction(wasmName, decl, sig);
        return wasmName;
      }
      const env = bind(sig.tparams, targs);
      const mine = decl.mod.name !== "core" && decl.mod.library !== true;
      if (!mine) theirs.add(wasmName);
      work.push({
        name: wasmName,
        root: wasmName,
        env,
        params: decl.params.map((p, i) => ({
          local: p.local!,
          ty: subst(sig.params[i], env),
          inout: sig.vars?.[i],
        })),
        ret: subst(sig.ret, env),
        body: decl.body,
        boxed: decl.boxed ?? new Set(),
        self: sig.changes ? decl.params[0].local : undefined,
        lends: decl.lendsSelf,
        mine,
        known: given
          ? new Map(
            decl.params.flatMap((p, i) =>
              known![i] === "" ? [] : [[p.local!, known![i]] as const]
            ),
          )
          : undefined,
      });
    }
    return wasmName;
  }

  // A closure value standing for the top-level function `name`.
  function fnValue(name: string, targs: Type[], pos: Pos): string {
    const target = fnRef(name, targs, pos);
    const sig = info.fns.get(name)!;
    const env = bind(sig.tparams, targs);
    const params = sig.params.map((t) => subst(t, env));
    const ret = subst(sig.ret, env);
    const ty: Type & { k: "fn" } = { k: "fn", params, ret, vars: sig.vars };
    const fnType = heapType(ty);
    const wrapper = target + "%clo";
    if (!wrappers.has(wrapper)) {
      let header = "(func " + wrapper + " (type " + fnType + ".code)" +
        " (param $%clo (ref " + fnType + "))";
      // Called through a value, core does not know from where.
      let call =
        (theirs.has(target) ? "(global.set $%rt.at (i32.const 0)) " : "") +
        "(call " + target;
      const given = passed(ty);
      for (let i = 0; i < params.length; i++) {
        header += " (param $%" + i + " " + valType(given[i]) + ")";
        call += " (local.get $%" + i + ")";
      }
      wrappers.set(
        wrapper,
        "  " + header + result(ret) + "\n    " + call + "))",
      );
      funcRefs.push(wrapper);
    }
    return "(struct.new " + fnType + " (ref.func " + wrapper + "))";
  }

  function heapType(t: Type): string {
    // A BigInt of a JavaScript engine's is a value of the host's.
    if (isHost(t)) return "extern";
    const name = "$" + mangle(t);
    if (!typeSeen.has(name)) {
      // Twice the function limit, so that a runaway function is reported as
      // such rather than through the types its instances mention.
      if (t.k === "adt" && depth(t) > 2 * MAX_TYPE_DEPTH) {
        const adt = info.adts.get(t.name)!;
        fail(
          adt.pos,
          "`" + plainly(t.name) + "` contains itself at ever-growing types",
        );
      }
      typeSeen.add(name);
      typeInstances.push(t);
    }
    return name;
  }

  function valType(t: Type): string {
    if (wide(t)) return "i64";
    if (t.k === "bool") return "i32";
    if (t.k === "float") return "f64";
    if (t.k === "float32") return "f32";
    if (t.k === "vec") return "v128";
    if (t.k === "unit") return "i32";
    return "(ref " + heapType(t) + ")";
  }

  // How the elements of an array of `elem` are kept, if not as the i64 or
  // i32 each is outside the array: a Bool and a Byte in one byte, and an
  // integer of fewer than 64 bits in as many as it has, packed.
  function packed(elem: Type): { store: string; signed: boolean } | undefined {
    elem = opened(elem);
    if (elem.k === "byte" || elem.k === "bool") {
      return { store: "i8", signed: false };
    }
    if (elem.k === "sized" && elem.bits < 64) {
      return { store: "i" + elem.bits, signed: elem.signed };
    }
    return undefined;
  }

  // The type an array of `elem` keeps its elements as.
  function storeType(elem: Type): string {
    return packed(elem)?.store ?? valType(elem);
  }

  // Element `i` of `arr`, the GC array `d` of an array of `elem`, as a
  // value of `elem`.
  function readElem(elem: Type, d: string, arr: string, i: string): string {
    const p = packed(elem);
    if (p === undefined) return "(array.get " + d + " " + arr + " " + i + ")";
    const sign = p.signed ? "s" : "u";
    const got = "(array.get" + (p.store === "i32" ? "" : "_" + sign) + " " +
      d + " " + arr + " " + i + ")";
    return valType(elem) === "i64"
      ? "(i64.extend_i32_" + sign + " " + got + ")"
      : got;
  }

  // The same as it is kept, to be put into an array of the same type.
  function moveElem(elem: Type, d: string, arr: string, i: string): string {
    const p = packed(elem);
    return "(array.get" + (p && p.store !== "i32" ? "_u" : "") + " " + d +
      " " + arr + " " + i + ")";
  }

  // The type of what `moveElem` gives.
  function moveType(elem: Type): string {
    return packed(elem) ? "i32" : valType(elem);
  }

  // `code`, a value of `elem`, as an array of it keeps it.
  function storeElem(elem: Type, code: string): string {
    return packed(elem) && valType(elem) === "i64"
      ? "(i32.wrap_i64 " + code + ")"
      : code;
  }

  function localType(t: Type): string {
    return isRef(t) ? "(ref null " + heapType(t) + ")" : valType(t);
  }

  function result(t: Type): string {
    return t.k === "unit" ? "" : " (result " + valType(t) + ")";
  }

  // The field types of constructor `ctor` in the concrete ADT type `t`.
  function fieldTypes(t: Type, ctor: string): Type[] {
    t = opened(t);
    if (t.k !== "adt") throw new Error("not an ADT");
    const env = bind(info.adts.get(t.name)!.params, t.args);
    return info.ctors.get(ctor)!.fields.map((f) => subst(f, env));
  }

  // The wasm struct of constructor `ctor` (a full name) in ADT type `t`.
  function ctorStruct(t: Type, ctor: string): string {
    return heapType(t) + "." + info.ctors.get(ctor)!.short;
  }

  // The fields of the concrete record type `t`, in declaration order.
  function recordFields(t: Type): { name: string; ty: Type }[] {
    t = opened(t);
    if (t.k !== "adt") throw new Error("not a record");
    const adt = info.adts.get(t.name)!;
    const env = bind(adt.params, t.args);
    return adt.fields!.map((f) => ({ name: f.name, ty: subst(f.ty, env) }));
  }

  function fieldIndex(t: Type, name: string): number {
    return recordFields(t).findIndex((f) => f.name === name);
  }

  // Whether a value of `t` is copied when it is changed while something
  // else holds it: an array, or a struct other than a link. Such a
  // value carries a flag, its last field, of three parts:
  //
  // - 1 once a second variable, field or element may hold it, which stays.
  //   What changes it changes a copy instead, its own (see `owned` and
  //   `mutable`).
  // - 2 for each call under way of a function that changes it, where it is:
  //   whatever else is to hold it meanwhile is given a copy.
  // - 65536 for each call under way that it is lent to, as a parameter that
  //   only reads it, if it could be changed by another way meanwhile. What
  //   changes it then changes a copy.
  //
  // An optional of such a type is one too, whose flag is its first field: it
  // is changed by `a!.n = 1`.
  function cow(t: Type): boolean {
    t = opened(t);
    if (t.k === "array") return true;
    if (t.k === "adt" && t.name === "core.Option") return cow(t.args[0]);
    return t.k === "adt" && t.name !== "core.Link" && !isHost(t) &&
      info.adts.get(t.name)!.fields !== undefined;
  }

  function isOption(t: Type): t is Type & { k: "adt" } {
    t = opened(t);
    return t.k === "adt" && t.name === "core.Option";
  }

  function isMap(t: Type): t is Type & { k: "adt" } {
    t = opened(t);
    return t.k === "adt" && t.name === "core.Dict";
  }

  // Where the first value of a choice of the union `t` is: after the flag.
  function firstValue(t: Type): number {
    return cow(t) ? 1 : 0;
  }

  // Where the flag of a `cow` type is.
  function flagField(t: Type): number {
    t = opened(t);
    if (isOption(t)) return 0;
    return t.k === "array" ? 2 : recordFields(t).length;
  }

  // `$T.share`, which says that a `T` is held twice and gives it back, or
  // a copy if it is being changed; `$T.copy`, a copy of it whose own flag
  // is clear, though what it holds is now held twice and so flagged;
  // `$T.unique`, a `T` that nothing else holds: the one given, or a copy
  // of it if it is held twice or lent; `$T.lend`, the `T` given, or a copy
  // of it if it is being changed.
  //
  // For a `T` that a call was given by a parameter declared `var`: `$T.leave`
  // flags it, even if it is being changed, as a closure is left with it;
  // `$T.part` is then what the closure is to have, a copy if it is being
  // changed; and `$T.keep` takes the flag off again if it is.
  function cowHelper(t: Type, op: string): string {
    t = opened(t);
    const h = heapType(t);
    const name = h + "." + op;
    if (helpers.has(name)) return name;
    helpers.set(name, "");
    const ref = "(ref " + h + ")";
    const a = "(local.get $a)";
    const flag = flagField(t);
    const some = h + ".some";
    const flagOf = "(struct.get " + h + " " + flag + " " + a + ")";
    const head = "(func " + name + " (param $a " + ref + ") (result " + ref +
      ")";
    const lines: string[] = [];
    // `code`, a value of `u`, flagged if that is a `cow` type.
    const shared = (u: Type, code: string) =>
      cow(u) ? "(call " + cowHelper(u, "share") + " " + code + ")" : code;
    if (op === "share") {
      lines.push(
        head,
        "(if (i32.and " + flagOf + " (i32.const 65534)) (then (return (call " +
          cowHelper(t, "copy") + " " + a + "))))",
        "(struct.set " + h + " " + flag + " " + a + " (i32.or " + flagOf +
          " (i32.const 1)))",
        a + ")",
      );
    } else if (op === "lend") {
      lines.push(
        head,
        "(if (result " + ref + ") (i32.and " + flagOf +
          " (i32.const 65534)) (then (call " + cowHelper(t, "copy") + " " +
          a + ")) (else " + a + ")))",
      );
    } else if (op === "leave") {
      lines.push(
        head,
        "(struct.set " + h + " " + flag + " " + a + " (i32.or " + flagOf +
          " (i32.const 1)))",
        a + ")",
      );
    } else if (op === "part") {
      lines.push(
        head,
        "(if (result " + ref + ") (i32.and (i32.and " + flagOf +
          " (i32.const 1)) (i32.ne (i32.and " + flagOf +
          " (i32.const 65534)) (i32.const 0))) (then (call " +
          cowHelper(t, "copy") + " " + a + ")) (else " + a + ")))",
      );
    } else if (op === "keep") {
      lines.push(
        head,
        "(if (i32.and " + flagOf + " (i32.const 65534)) (then (struct.set " +
          h + " " + flag + " " + a + " (i32.and " + flagOf +
          " (i32.const -2)))))",
        a + ")",
      );
    } else if (op === "unique") {
      lines.push(
        head,
        "(if (result " + ref + ") (i32.and " + flagOf +
          " (i32.const -65535)) (then (call " + cowHelper(t, "copy") + " " +
          a + ")) (else " + a + ")))",
      );
    } else if (t.k === "array") {
      const d = dataType(t);
      const data = (x: string) => "(struct.get " + h + " 0 " + x + ")";
      const elem = (x: string, i: string) => moveElem(t.elem, d, x, i);
      lines.push(
        head,
        "(local $r (ref null " + d + ")) (local $n i32) (local $i i32)",
        "(local.set $n (struct.get " + h + " 1 " + a + "))",
        "(if (i32.eqz (local.get $n)) (then (return (struct.new " + h +
          " (array.new_fixed " + d + " 0) (i32.const 0)" + newEnd(t) + "))))",
        "(local.set $r (array.new " + d + " " + elem(data(a), startOf(t, a)) +
          " (local.get $n)))",
        "(array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " " + startOf(t, a) + " (local.get $n))",
      );
      if (cow(t.elem)) {
        lines.push(
          "(block $done (loop $next",
          "  (br_if $done (i32.ge_u (local.get $i) (local.get $n)))",
          "  (array.set " + d + " (local.get $r) (local.get $i) " +
            shared(t.elem, elem("(local.get $r)", "(local.get $i)")) + ")",
          "  (local.set $i (i32.add (local.get $i) (i32.const 1)))",
          "  (br $next)))",
        );
      }
      lines.push(
        "(struct.new " + h +
          " (ref.as_non_null (local.get $r)) (local.get $n)" + newEnd(t) + "))",
      );
    } else if (isOption(t)) {
      const value = "(struct.get " + some + " 1 (ref.cast (ref " + some +
        ") " + a + "))";
      lines.push(
        head,
        "(if (result " + ref + ") (ref.test (ref " + some + ") " + a +
          ") (then (struct.new " + some + " (i32.const 0) " +
          shared(t.args[0], value) + ")) (else (struct.new " + h +
          ".nil (i32.const 0)))))",
      );
    } else {
      const read = (i: number) => " (struct.get " + h + " " + i + " " + a + ")";
      // What a trait's value holds, the table knows how to say is held twice.
      const trait = heldBy(typeHead(t as Type) ?? "");
      const args = (t as Type).k === "adt"
        ? (t as unknown as { args: Type[] }).args
        : [];
      const fields = trait === undefined
        ? recordFields(t).map((f, i) => " " + shared(f.ty, read(i).slice(1)))
        : [
          read(0),
          " (call " +
          fnRef(trait + "%twice", args, { line: 1, col: 1 }) +
          read(0) + read(1) +
          ")",
        ];
      lines.push(
        head,
        "(struct.new " + h + fields.join("") + " (i32.const 0)))",
      );
    }
    helpers.set(name, "  " + lines.join("\n    "));
    return name;
  }

  // The type of the GC array that is in an array `t`. That of Bytes is
  // `$Bytes`, which is what the runtime takes and gives: see `raw`.
  function dataType(t: Type): string {
    return isBytes(t) ? "$Bytes" : heapType(t) + ".data";
  }

  // Whether the array `t` begins anywhere in its GC array; where `arr`, one
  // of it, does, its place `i` there, and the end of what makes one that
  // begins at the start and that nothing else holds.
  const moves = (t: Type) => begins.has(mangle(t));
  const startOf = (t: Type, arr: string) =>
    moves(t) ? "(struct.get " + heapType(t) + " 3 " + arr + ")" : ZERO;
  const placeOf = (t: Type, arr: string, i: string) =>
    moves(t) ? "(i32.add " + startOf(t, arr) + " " + i + ")" : i;
  const newEnd = (t: Type) => moves(t) ? " " + ZERO + " " + ZERO : " " + ZERO;

  // Operations on each array type are wasm functions written out on first
  // use, named like `$Array<Int64>.concat`.
  const helpers = new Map<string, string>();

  // Makes the local `k` a place among `n` elements, an i64: one below zero
  // counts from the end, and any other outside of them traps at `at`. The
  // sum is here, and not in a function, as a call that comes back would
  // have every loop that indexes keep what it holds out of its way. One
  // that is `up`, known not to be below zero, is asked once and stays as it
  // is: a loop can then keep what it has found at that place.
  function placed(k: string, n: string, at: string, up = false): string {
    const i = "(local.get " + k + ")";
    const beyond = "(if (i64.ge_u " + i + " " + n + ") (then ";
    const stop = beyond + "(call $%rt.trap (i32.const " + text(OUTSIDE) +
      ") " + at + ") (unreachable)))";
    if (up) return stop;
    return beyond + "(local.set " + k + " (i64.add " + i + " " + n + ")) " +
      stop + "))";
  }

  // How many elements an array of `elem` may have. The array of the engine
  // that they are in has to be smaller than 1.5 GiB under wasmtime as `tsugi run`
  // starts it, and than 1 in a JavaScript engine: one larger would stop the
  // program there, with nothing said of where.
  function most(elem: Type): number {
    const kept = storeType(elem);
    const bits = kept === "v128" ? 128 : Number(/^[if](\d+)$/.exec(kept)?.[1]);
    const room = program.js === true || program.lib === true
      ? 2 ** 30
      : 1.5 * 2 ** 30;
    return Math.min(
      2 ** 31 - 1,
      Math.floor((room - 1024) / ((bits || 64) / 8)),
    );
  }

  function helper(t: Type, op: string): string {
    t = opened(t);
    const h = heapType(t);
    const name = h + "." + op;
    if (helpers.has(name)) return name;
    helpers.set(name, "");
    const ref = "(ref " + h + ")";
    const a = "(local.get $a)";
    // An array is a struct around a GC array, of which only the first
    // `size` elements count. `d` is the GC array's type, `data` gets at it,
    // and `whole` makes a value of a GC array that is all in use.
    const d = t.k === "array" ? dataType(t) : "";
    const data = (x: string) => "(struct.get " + h + " 0 " + x + ")";
    const size = (x: string) => "(struct.get " + h + " 1 " + x + ")";
    const whole = (x: string) =>
      "(struct.new " + h + " " + x + " (array.len " + x + ")" + newEnd(t) + ")";
    const empty = whole("(array.new_fixed " + d + " 0)");
    const elemOf: Type = t.k === "array" ? t.elem : UNIT;
    // Where the array begins in its GC array, and its place `i` there.
    const start = (x: string) => startOf(t, x);
    const place = (x: string, i: string) =>
      i === ZERO ? start(x) : placeOf(t, x, i);
    // An element as it is kept, to be put into an array of the same type.
    const at = (arr: string, i: string) =>
      moveElem(elemOf, d, data(arr), place(arr, i));
    // An element as a value of its type.
    const valueAt = (arr: string, i: string) =>
      readElem(elemOf, d, data(arr), place(arr, i));
    // A value of the element type as the array keeps it, and how it
    // travels outside it.
    const keep = (code: string) => storeElem(elemOf, code);
    const stored = t.k === "array" ? valType(t.elem) : "";
    // What `at` gives.
    const moved = t.k === "array" ? moveType(t.elem) : "";
    // What is in the GC array `arr` from `$i` until `end` is held by the
    // array it was copied from as well.
    const sharing = (arr: string, end: string): string[] => {
      if (!cow(elemOf)) return [];
      const i = "(local.get $i)";
      return [
        "(block $done (loop $next",
        "  (br_if $done (i32.ge_u " + i + " " + end + "))",
        "  (array.set " + d + " " + arr + " " + i + " (call " +
        cowHelper(elemOf, "share") + " " + moveElem(elemOf, d, arr, i) + "))",
        "  (local.set $i (i32.add " + i + " (i32.const 1)))",
        "  (br $next)))",
      ];
    };
    const lines: string[] = [];
    // What the operation does where it cannot be done.
    const trap = (why: string) =>
      " (then (call $%rt.trap (i32.const " + text(why) +
      ") (local.get $at)) (unreachable)))";
    const inside = (n: string) =>
      placed("$i", "(i64.extend_i32_u " + n + ")", "(local.get $at)");
    const given = " (param $at i32)";
    // Stops where there are to be more than an array can have.
    const atMost = (n: string, type = "i32") =>
      "(if (" + type + ".gt_u " + n + " (" + type + ".const " + most(elemOf) +
      "))" + trap("cannot make an array of that size");
    // Two Bytes joined need no such check under wasmtime, whose memory ends
    // before them, and says so. What joins them is in nearly every program,
    // and stays small without.
    const roomy = isBytes(t) && program.js !== true && program.lib !== true;
    if (op === "sure") {
      // Only an optional: the `.some` that it has to be.
      const some = "(ref " + h + ".some)";
      lines.push(
        "(func " + name + " (param $a " + ref + ")" + given + " (result " +
          some + ")",
        "(if (i32.eqz (ref.test " + some + " " + a + "))" +
          trap("`!` found nil"),
        "(ref.cast " + some + " " + a + "))",
      );
    } else if (op === "set") {
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $i i64) (param $v " +
          stored + ")" + given,
        inside(size(a)),
        "(array.set " + d + " " + data(a) + " " +
          place(a, "(i32.wrap_i64 (local.get $i))") + " " +
          keep("(local.get $v)") + "))",
      );
    } else if (op === "uniqueAt") {
      // Only an array of a `cow` type: the element at $i made one that
      // nothing else holds, a copy of it put in its place if need be. What
      // `$T.get`, `$T.unique` and `$T.set` would do, in one call.
      const e = opened((t as Type & { k: "array" }).elem);
      const he = heapType(e);
      const v = "(ref.as_non_null (local.get $v))";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $i i64)" + given +
          " (result (ref " + he + "))",
        "(local $v (ref null " + he + "))",
        inside(size(a)),
      );
      lines.push(
        "(local.set $v " + at(a, "(i32.wrap_i64 (local.get $i))") + ")",
        "(if (i32.and (struct.get " + he + " " + flagField(e) + " " + v +
          ") (i32.const -65535)) (then (local.set $v (call " +
          cowHelper(e, "copy") + " " + v + ")) (array.set " + d + " " +
          data(a) + " " + place(a, "(i32.wrap_i64 (local.get $i))") + " " + v +
          ")))",
        v + ")",
      );
    } else if (op === "get") {
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $i i64)" + given +
          " (result " + stored + ")",
        inside(size(a)),
        valueAt(a, "(i32.wrap_i64 (local.get $i))") + ")",
      );
    } else if (op === "sliced") {
      lines.push(
        "(func " + name + " (param $a " + ref +
          ") (param $from i64) (param $to i64)" + given + " (result " + ref +
          ")",
        "(local $r (ref null " + d + ")) (local $n i32) (local $i i32)",
        // An end below zero counts from the last.
        "(if (i64.lt_s (local.get $to) (i64.const 0)) (then (local.set $to " +
          "(i64.add (local.get $to) (i64.extend_i32_u " + size(a) + ")))))",
        "(if (i64.gt_u (local.get $to) (i64.extend_i32_u " + size(a) +
          "))" + trap("slice out of range"),
        "(if (i64.gt_u (local.get $from) (local.get $to))" +
          trap("slice out of range"),
        "(local.set $i (i32.wrap_i64 (local.get $from)))",
        "(local.set $n (i32.sub (i32.wrap_i64 (local.get $to)) (local.get $i)))",
        "(if (i32.eqz (local.get $n)) (then (return " + empty + ")))",
        "(local.set $r (array.new " + d + " " + at(a, "(local.get $i)") +
          " (local.get $n)))",
        "(array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " " + place(a, "(local.get $i)") + " (local.get $n))",
        ...(cow(elemOf) ? ["(local.set $i (i32.const 0))"] : []),
        ...sharing("(local.get $r)", "(local.get $n)"),
        whole("(ref.as_non_null (local.get $r))") + ")",
      );
    } else if (op === "concat") {
      const b = "(local.get $b)";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $b " + ref +
          ")" + given + " (result " + ref + ")",
        "(local $r (ref null " + d + ")) (local $n i32) (local $m i32)" +
          (cow(elemOf) ? " (local $i i32)" : ""),
        "(local.set $n " + size(a) + ")",
        "(local.set $m " + size(b) + ")",
        ...(roomy ? [] : [atMost("(i32.add (local.get $n) (local.get $m))")]),
        // Always a new array, never an operand: arrays can be assigned to.
        "(if (i32.eqz (i32.add (local.get $n) (local.get $m)))" +
          " (then (return " + empty + ")))",
        "(local.set $r (array.new " + d + " (if (result " + moved +
          ") (local.get $n) (then " + at(a, "(i32.const 0)") + ") (else " +
          at(b, "(i32.const 0)") + "))" +
          " (i32.add (local.get $n) (local.get $m))))",
        "(array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " " + start(a) + " (local.get $n))",
        "(array.copy " + d + " " + d + " (local.get $r) (local.get $n) " +
          data(b) + " " + start(b) + " (local.get $m))",
        ...sharing(
          "(local.get $r)",
          "(i32.add (local.get $n) (local.get $m))",
        ),
        whole("(ref.as_non_null (local.get $r))") + ")",
      );
    } else if (op === "append") {
      // `s ++= x`: the elements of `$b` put after those of `$a`, in the
      // room at the end of its GC array, or else in one of twice the
      // length.
      const b = "(local.get $b)";
      const n = "(local.get $n)";
      const m = "(local.get $m)";
      const all = "(local.get $size)";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $b " + ref + ")" +
          given,
        "(local $r (ref null " + d + ")) (local $n i32) (local $m i32)" +
          " (local $size i32)" + (cow(elemOf) ? " (local $i i32)" : ""),
        "(local.set $m " + size(b) + ")",
        "(if (i32.eqz " + m + ") (then (return)))",
        "(local.set $n " + size(a) + ")",
        "(local.set $size (i32.add " + n + " " + m + "))",
        ...(roomy ? [] : [atMost(all)]),
        "(if (i32.gt_u " + place(a, all) + " (array.len " + data(a) +
          ")) (then",
        "  (local.set $r (array.new " + d + " " + at(b, "(i32.const 0)") +
          " (select (i32.shl " + all + " (i32.const 1)) " + all +
          " (i32.lt_u " + all + " (i32.const " + (most(elemOf) >>> 1) + ")))))",
        "  (array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " " + start(a) + " " + n + ")",
        "  (array.copy " + d + " " + d + " (local.get $r) " + n + " " +
          data(b) + " " + start(b) + " " + m + ")",
        ...(moves(t)
          ? ["  (struct.set " + h + " 3 " + a + " " + ZERO + ")"]
          : []),
        "  (struct.set " + h + " 0 " + a +
          " (ref.as_non_null (local.get $r))))",
        " (else (array.copy " + d + " " + d + " " + data(a) + " " +
          place(a, n) + " " + data(b) + " " + start(b) + " " + m + ")))",
        ...(cow(elemOf) ? ["(local.set $i " + place(a, n) + ")"] : []),
        ...sharing(data(a), place(a, all)),
        "(struct.set " + h + " 1 " + a + " " + all + "))",
      );
    } else if (op === "raw") {
      // The bytes of `$a` as the runtime takes them, all in use: the GC
      // array it has, or a new one that it has from here on.
      lines.push(
        "(func " + name + " (param $a " + ref + ") (result (ref " + d + "))",
        "(local $r (ref null " + d + "))",
        "(if (i32.eq (array.len " + data(a) + ") " + size(a) +
          ") (then (return " + data(a) + ")))",
        "(local.set $r (array.new_default " + d + " " + size(a) + "))",
        "(array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " " + start(a) + " " + size(a) + ")",
        ...(moves(t)
          ? ["(struct.set " + h + " 3 " + a + " " + ZERO + ")"]
          : []),
        "(struct.set " + h + " 0 " + a + " (ref.as_non_null (local.get $r)))",
        "(ref.as_non_null (local.get $r)))",
      );
    } else if (op === "wrap") {
      // Bytes of what the runtime gives.
      lines.push(
        "(func " + name + " (param $a (ref " + d + ")) (result " + ref + ")",
        whole(a) + ")",
      );
    } else if (op === "fill") {
      // array(n, f) where f gives the same number or Bool every time.
      lines.push(
        "(func " + name + " (param $n i64) (param $v " + stored +
          ")" + given + " (result " + ref + ")",
        atMost("(local.get $n)", "i64"),
        whole(
          "(array.new " + d + " " + keep("(local.get $v)") +
            " (i32.wrap_i64 (local.get $n)))",
        ) + ")",
      );
    } else if (op === "make") {
      // array(n, f): element i is f(i), computed in order.
      if (t.k !== "array") throw new Error("not an array");
      const f = heapType({ k: "fn", params: [{ k: "int" }], ret: t.elem });
      // A function that returns nothing still fills the element.
      const call = (i: string) =>
        "(call_ref " + f + ".code (local.get $f) " + i + " (struct.get " + f +
        " 0 (local.get $f)))" + (t.elem.k === "unit" ? " (i32.const 0)" : "");
      lines.push(
        "(func " + name + " (param $n i64) (param $f (ref " + f +
          "))" + given + " (result " + ref + ")",
        "(local $r (ref null " + d + ")) (local $i i32)",
        atMost("(local.get $n)", "i64"),
        "(if (i64.eqz (local.get $n)) (then (return " + empty + ")))",
        "(local.set $r (array.new " + d + " " + keep(call("(i64.const 0)")) +
          " (i32.wrap_i64 (local.get $n))))",
        "(local.set $i (i32.const 1))",
        "(block $done (loop $next",
        "  (br_if $done (i32.ge_u (local.get $i) (i32.wrap_i64 (local.get $n))))",
        "  (array.set " + d + " (local.get $r) (local.get $i) " +
          keep(call("(i64.extend_i32_u (local.get $i))")) + ")",
        "  (local.set $i (i32.add (local.get $i) (i32.const 1)))",
        "  (br $next)))",
        whole("(ref.as_non_null (local.get $r))") + ")",
      );
    } else if (op === "push" && moves(t)) {
      // `$e` is where the elements end in the GC array. If there is no room
      // after them, they are put at its start where at least as much is free
      // there, or it can be no longer; else in one of twice the length,
      // where they begin at the same place.
      const n = "(local.get $n)";
      const e = "(local.get $e)";
      const max = "(i32.const " + most(elemOf) + ")";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $v " + stored + ")" +
          given,
        "(local $n i32) (local $e i32) (local $r (ref null " + d + "))",
        "(local.set $n " + size(a) + ")",
        "(local.set $e " + place(a, n) + ")",
        "(if (i32.eq " + e + " (array.len " + data(a) + ")) (then",
        "  " + atMost("(i32.add " + n + " (i32.const 1))"),
        "  (if (i32.gt_u " + start(a) + " (select (i32.const 0) " + n +
          " (i32.ge_u " + e + " " + max + "))) (then",
        "    (array.copy " + d + " " + d + " " + data(a) + " (i32.const 0) " +
          data(a) + " " + start(a) + " " + n + ")",
        "    (struct.set " + h + " 3 " + a + " (i32.const 0))",
        "    (local.set $e " + n + "))",
        "  (else",
        "    (local.set $r (array.new " + d + " " + keep("(local.get $v)") +
          " (select (i32.const 4) (select (i32.shl " + e + " (i32.const 1)) " +
          max + " (i32.lt_u " + e + " (i32.const " + (most(elemOf) >>> 1) +
          "))) (i32.lt_u " + e + " (i32.const 2)))))",
        "    (array.copy " + d + " " + d + " (local.get $r) " + start(a) +
          " " + data(a) + " " + start(a) + " " + n + ")",
        "    (struct.set " + h + " 0 " + a +
          " (ref.as_non_null (local.get $r)))))))",
        "(array.set " + d + " " + data(a) + " " + e + " " +
          keep("(local.get $v)") + ")",
        "(struct.set " + h + " 1 " + a + " (i32.add " + n +
          " (i32.const 1))))",
      );
    } else if (op === "push") {
      // Room is made by doubling, filled with the new element until used.
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $v " + stored + ")" +
          given,
        "(local $n i32) (local $r (ref null " + d + "))",
        "(local.set $n " + size(a) + ")",
        "(if (i32.eq (local.get $n) (array.len " + data(a) + ")) (then",
        "  " + atMost("(i32.add (local.get $n) (i32.const 1))"),
        "  (local.set $r (array.new " + d + " " + keep("(local.get $v)") +
          " (select" +
          " (i32.const 4) (select (i32.shl (local.get $n) (i32.const 1))" +
          " (i32.const " + most(elemOf) + ") (i32.lt_u (local.get $n)" +
          " (i32.const " + (most(elemOf) >>> 1) + ")))" +
          " (i32.lt_u (local.get $n) (i32.const 2)))))",
        "  (array.copy " + d + " " + d + " (local.get $r) (i32.const 0) " +
          data(a) + " (i32.const 0) (local.get $n))",
        "  (struct.set " + h + " 0 " + a +
          " (ref.as_non_null (local.get $r)))))",
        "(array.set " + d + " " + data(a) + " (local.get $n) " +
          keep("(local.get $v)") + ")",
        "(struct.set " + h + " 1 " + a +
          " (i32.add (local.get $n) (i32.const 1))))",
      );
    } else if (op === "pop") {
      lines.push(
        "(func " + name + " (param $a " + ref + ")" + given + " (result " +
          stored + ")",
        "(local $n i32)",
        "(local.set $n " + size(a) + ")",
        "(if (i32.eqz (local.get $n))" + trap("pop from an empty array"),
        "(local.set $n (i32.sub (local.get $n) (i32.const 1)))",
        "(struct.set " + h + " 1 " + a + " (local.get $n))",
        valueAt(a, "(local.get $n)") + ")",
      );
    } else if (op === "shift") {
      // The first is given back, and the array begins one place later. What
      // is left there would keep what it holds: the next goes there too.
      if (!moves(t)) more.add(mangle(t));
      const n = "(local.get $n)";
      const s = "(local.get $s)";
      const next = "(i32.add " + s + " (i32.const 1))";
      lines.push(
        "(func " + name + " (param $a " + ref + ")" + given + " (result " +
          stored + ")",
        "(local $n i32) (local $s i32)",
        "(local.set $n " + size(a) + ")",
        "(if (i32.eqz " + n + ")" + trap("shift from an empty array"),
        "(local.set $n (i32.sub " + n + " (i32.const 1)))",
        "(local.set $s " + start(a) + ")",
        readElem(elemOf, d, data(a), s),
        ...(isRef(opened(elemOf))
          ? [
            "(if " + n + " (then (array.set " + d + " " + data(a) + " " + s +
            " " + moveElem(elemOf, d, data(a), next) + ")))",
          ]
          : []),
        "(struct.set " + h + " 3 " + a + " (select " + next +
          " (i32.const 0) " +
          n + "))",
        "(struct.set " + h + " 1 " + a + " " + n + "))",
      );
    } else if (op === "_front") {
      // `$v` is put before the first. If there is no room there, they all go
      // in the middle of a GC array of three times the length, and `$m` is
      // how many can be put before them.
      if (!moves(t)) more.add(mangle(t));
      const n = "(local.get $n)";
      const m = "(local.get $m)";
      const max = "(i32.const " + most(elemOf) + ")";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $v " + stored + ")" +
          given,
        "(local $n i32) (local $m i32) (local $r (ref null " + d + "))",
        "(local.set $n " + size(a) + ")",
        "(if (i32.eqz " + start(a) + ") (then",
        "  " + atMost("(i32.add " + n + " (i32.const 1))"),
        "  (local.set $m (i32.shr_u (i32.add (i32.sub " + max + " " + n +
          ") (i32.const 1)) (i32.const 1)))",
        "  (if (i32.gt_u " + m + " (i32.add " + n + " (i32.const 4))) (then " +
          "(local.set $m (i32.add " + n + " (i32.const 4)))))",
        "  (local.set $r (array.new " + d + " " + keep("(local.get $v)") +
          " (i32.sub (i32.add " + n + " (i32.shl " + m +
          " (i32.const 1))) (i32.const 1))))",
        "  (array.copy " + d + " " + d + " (local.get $r) " + m + " " +
          data(a) + " (i32.const 0) " + n + ")",
        "  (struct.set " + h + " 0 " + a +
          " (ref.as_non_null (local.get $r)))",
        "  (struct.set " + h + " 3 " + a + " " + m + ")))",
        "(struct.set " + h + " 3 " + a + " (i32.sub " + start(a) +
          " (i32.const 1)))",
        "(array.set " + d + " " + data(a) + " " + start(a) + " " +
          keep("(local.get $v)") + ")",
        "(struct.set " + h + " 1 " + a + " (i32.add " + n +
          " (i32.const 1))))",
      );
    } else if (op === "eq") {
      // Only of Bytes.
      const b = "(local.get $b)";
      lines.push(
        "(func " + name + " (param $a " + ref + ") (param $b " + ref +
          ") (result i32)",
        "(local $i i32)",
        "(if (i32.ne " + size(a) + " " + size(b) +
          ") (then (return (i32.const 0))))",
        "(block $done (loop $next",
        "  (br_if $done (i32.ge_u (local.get $i) " + size(a) + "))",
        "  (if (i32.ne " + at(a, "(local.get $i)") + " " +
          at(b, "(local.get $i)") + ") (then (return (i32.const 0))))",
        "  (local.set $i (i32.add (local.get $i) (i32.const 1)))",
        "  (br $next)))",
        "(i32.const 1))",
      );
    } else {
      throw new Error("unknown helper " + op);
    }
    helpers.set(name, "  " + lines.join("\n    "));
    return name;
  }

  // The texts that traps are written with, and the files whose lines they
  // name, each by its place: see `$%rt.trap`.
  const texts = [...TRAPS];
  const files: string[] = [];
  function placeIn(list: string[], s: string): number {
    const i = list.indexOf(s);
    return i < 0 ? list.push(s) - 1 : i;
  }
  const text = (why: string) => placeIn(texts, why);
  // The function `name` that gives all of `list`, a zero byte after each,
  // and the data it makes them of.
  function table(name: string, list: string[]): [string, string] {
    const all = list.map((s) => s + "\0").join("");
    const bytes = new TextEncoder().encode(all);
    return [
      "  (data " + name + '.data "' +
      [...bytes].map((b) => "\\" + b.toString(16).padStart(2, "0")).join("") +
      '")',
      "  (func " + name + " (result (ref $Bytes)) (array.new_data $Bytes " +
      name + ".data (i32.const 0) (i32.const " + bytes.length + ")))",
    ];
  }

  // Bytes literals become passive data segments, one per distinct value.
  const strings = new Map<string, { id: string; len: number; data: string }>();

  function stringLit(value: string): string {
    let s = strings.get(value);
    if (s === undefined) {
      // The lexer left one char per byte.
      let data = "";
      for (let i = 0; i < value.length; i++) {
        data += "\\" + value.charCodeAt(i).toString(16).padStart(2, "0");
      }
      s = { id: "$str." + strings.size, len: value.length, data };
      strings.set(value, s);
    }
    return "(array.new_data $Bytes " + s.id + " (i32.const 0) (i32.const " +
      s.len + "))";
  }

  function emitCode(w: Work): string {
    const locals: string[] = [];
    let fresh = 0;
    // Labels of the loops around the code being emitted, innermost last.
    const loops: { brk: string; cont: string; name?: string }[] = [];
    // The local Arrays that a loop around the code only indexes, made
    // before it ones that nothing else holds: `a[i] = v` in it changes
    // them without asking that again.
    const ownArrays = new Set<string>();
    // The elements, `a[k]`, of those that are ones nothing else holds,
    // by the Array's key and the index's: `a[k].f = v` changes them
    // without asking.
    const ownElems = new Set<string>();
    // The locals of an Int64 that is not below zero: see `notBelow`.
    const above = new Set<string>();
    // The locals that keep what holds the place a call is to change, as
    // `holder` has found them.
    let watched: [string, Type][] = [];
    // The places given to parameters declared `var` by the call that is
    // being made, each changed where it is until the call returns.
    const apart: Expr[] = [];
    // The loop a `break` or `continue` means: the innermost, or the one named.
    const loop = (name?: string) =>
      name === undefined
        ? loops[loops.length - 1]
        : loops.findLast((l) => l.name === name)!;

    // Where `pos` is, as a trap is given it: 0 in what is not the
    // program's own, and past what the number holds.
    function where(pos: Pos): number {
      if (!w.mine || pos.file === undefined || pos.line >= 1 << 21) return 0;
      const file = placeIn(files, pos.file);
      return file < 1024 ? pos.line * 1024 + file : 0;
    }
    const at = (pos: Pos) => " (i32.const " + where(pos) + ")";
    // What goes after the arguments of a call of `target`: a note of where
    // it is, if that is core's and may trap.
    const noted = (target: string, pos: Pos) =>
      w.mine && theirs.has(target)
        ? " (global.set $%rt.at" + at(pos) + ")"
        : "";

    // The concrete type of `e` in this instance.
    function typeOf(e: Expr): Type {
      return opened(subst(e.ty!, w.env));
    }

    // `%` cannot appear in a tsugi identifier, so these never collide.
    function temp(t: Type): string {
      const name = "$%" + fresh++;
      locals.push("(local " + name + " " + localType(t) + ")");
      return name;
    }
    // `l * r`, or `l &* r` if `checked` is false, of two vectors of bytes,
    // Int16s or Int32s, of type `t`, worked out in lanes of twice the size,
    // where every product fits: those of the low half of the lanes and of
    // the high half. `&*` of bytes, which no one instruction multiplies,
    // is then the low byte of each. `*` traps where a product does not
    // fit, which is where narrowing the products, which saturates, gives
    // other lanes than wrapping them around. No instruction narrows Int64s,
    // so the wrapped Int32s are widened again to be compared with them.
    function vecTimes(
      checked: boolean,
      t: Type,
      l: string,
      r: string,
      pos: Pos,
    ) {
      const shape = t.k === "vec" ? t.shape : "";
      const bytes = shape === "i8x16";
      const wider = bytes ? "i16x8" : shape === "i16x8" ? "i32x4" : "i64x2";
      const a = temp(t);
      const b = temp(t);
      const half = (h: string) =>
        "(" + wider + ".extmul_" + h + "_" + shape + "_s " + get(a, t) +
        " " + get(b, t) + ")";
      const set = "(block (result v128) (local.set " + a + " " + l +
        ") (local.set " + b + " " + r + ") ";
      const low = (x: string, y: string) =>
        "(i8x16.shuffle 0 2 4 6 8 10 12 14 16 18 20 22 24 26 28 30 " + x +
        " " + y + ")";
      if (!checked) return set + low(half("low"), half("high")) + ")";
      const lo = temp(t);
      const hi = temp(t);
      const out = temp(t);
      const [gl, gh, go] = [get(lo, t), get(hi, t), get(out, t)];
      const wrapped = bytes
        ? low(gl, gh)
        : "(" + shape + ".mul " + get(a, t) + " " + get(b, t) + ")";
      const same = (x: string, h: string) =>
        "(i64x2.eq " + x + " (i64x2.extend_" + h + "_i32x4_s " + go + "))";
      const fits = wider === "i64x2"
        ? "(i64x2.all_true (v128.and " + same(gl, "low") + " " +
          same(gh, "high") + "))"
        : "(" + shape + ".all_true (" + shape + ".eq " + go + " (" + shape +
          ".narrow_" + wider + "_s " + gl + " " + gh + ")))";
      return set + "(local.set " + lo + " " + half("low") + ") (local.set " +
        hi + " " + half("high") + ") (local.set " + out + " " + wrapped +
        ") (if (i32.eqz " + fits + ") (then (call $%rt.overflow" + at(pos) +
        ") (unreachable))) " + go + ")";
    }
    // Whether `l` and `r`, of type `t`, are identical, which is `===`.
    function identical(t: Type, l: string, r: string, pos: Pos): string {
      t = opened(t);
      if (wide(t)) return "(i64.eq " + l + " " + r + ")";
      if (t.k === "bool" || t.k === "unit") {
        return "(i32.eq " + l + " " + r + ")";
      }
      if (t.k === "vec" && t.shape[0] === "i") {
        return "(i8x16.all_true (i8x16.eq " + l + " " + r + "))";
      }
      if (t.k === "adt" && t.name === "core.BigInt") {
        // A number, whatever it is made of: the same number, the work of
        // `bigSame` in core.tsugi.
        return "(call " + fnRef("core.bigSame", [], pos) + " " + l + " " + r +
          ")";
      }
      if (t.k === "adt" && t.name === "core.JSValue") {
        // A value of JavaScript's, which is the one to say.
        return "(call " + fnRef("core.jsSameValue", [], pos) + " " + l + " " +
          r + ")";
      }
      const a = temp(t);
      const b = temp(t);
      const set = "(block (result i32) (local.set " + a + " " + l +
        ") (local.set " + b + " " + r + ") ";
      if (t.k === "vec") {
        // Lane by lane, the same bits or both nan, as of the floats.
        const i = vecMask(t.shape);
        const nan = (x: string) =>
          "(" + t.shape + ".ne " + get(x, t) + " " + get(x, t) + ")";
        return set + "(" + i + ".all_true (v128.or (" + i + ".eq " +
          get(a, t) + " " + get(b, t) + ") (v128.and " + nan(a) + " " +
          nan(b) + "))))";
      }
      if (t.k === "float" || t.k === "float32") {
        // The same bits, or both nan, whatever a nan's bits are.
        const [f, i] = t.k === "float" ? ["f64", "i64"] : ["f32", "i32"];
        const bits = (x: string) =>
          "(" + i + ".reinterpret_" + f + " " + get(x, t) + ")";
        const nan = (x: string) =>
          "(" + f + ".ne " + get(x, t) + " " + get(x, t) + ")";
        return set + "(i32.or (" + i + ".eq " + bits(a) + " " + bits(b) +
          ") (i32.and " + nan(a) + " " + nan(b) + ")))";
      }
      // The same object. A constructor without fields makes a new object
      // every time, and any two of them are the same nonetheless.
      let same = "(ref.eq " + get(a, t) + " " + get(b, t) + ")";
      const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
      for (const c of adt?.fields === undefined ? adt?.ctors ?? [] : []) {
        if (c.fields.length > 0) continue;
        const is = (x: string) =>
          "(ref.test (ref " + ctorStruct(t, c.name) + ") " + get(x, t) + ")";
        same = "(i32.or " + same + " (i32.and " + is(a) + " " + is(b) + "))";
      }
      return set + same + ")";
    }
    // `x === .c`, where `.c` is a choice without fields, and so `x == .c`
    // of an `enum`, and the same the other way round and negated: whether
    // `x` is that choice, without making one to compare it with.
    function choiceTest(op: string, l: Expr, r: Expr): string | undefined {
      const identity = op === "===" || op === "!==";
      if (!identity && op !== "==" && op !== "!=") return undefined;
      const fieldless = (e: Expr) =>
        e.k === "ctor" && e.args.length === 0 && e.ctor !== undefined
          ? e.ctor
          : undefined;
      let x = l;
      let ctor = fieldless(r);
      if (ctor === undefined) {
        x = r;
        ctor = fieldless(l);
      }
      if (ctor === undefined) return undefined;
      const t = typeOf(x);
      if (t.k !== "adt") return undefined;
      if (!identity && !info.adts.get(t.name)!.isEnum) return undefined;
      if (info.ctors.get(ctor)!.fields.length > 0) return undefined;
      const test = "(ref.test (ref " + ctorStruct(t, ctor) + ") " + value(x) +
        ")";
      return op === "===" || op === "==" ? test : "(i32.eqz " + test + ")";
    }
    function label(base: string): string {
      return "$" + base + "%" + fresh++;
    }
    // `w[i]`, `w[i] = v`, `w.vector(at: i)` and `w.setVector(v, at: i)` of a
    // Buffer, where they are: whether there is such a place and one
    // instruction, not a call. Where there is none, core says what of that:
    // the place may count from the end. Undefined if `e` is no such call.
    function inBuffer(e: Expr & { k: "call" }): string | undefined {
      const m = /^core\.Buffer::(\[I64\]|_bufferPut|vector|setVector)$/
        .exec(e.direct ?? "");
      if (m === null) return undefined;
      const [of, by] = e.targs!.map((t) => subst(t, w.env));
      const width = keptAs(of)?.width;
      const op = keptAs(by ?? of);
      if (width === undefined || op === undefined) return undefined;
      const buffer = typeOf(e.args[0]);
      const b = temp(buffer);
      const i = temp(INT);
      const sets = m[1] === "_bufferPut" || m[1] === "setVector";
      const value = m[1] === "_bufferPut" ? 2 : 1;
      const where = m[1] === "setVector" ? 2 : 1;
      const lanes = op.width / width;
      const field = (f: string) =>
        "(struct.get " + heapType(buffer) + " " + fieldIndex(buffer, f) +
        " " + get(b, buffer) + ")";
      const count = "(struct.get " +
        heapType({ k: "adt", name: "core.Link", args: [INT] }) + " 0 " +
        field("_count") + ")";
      const there = lanes === 1
        ? "(i64.lt_u " + get(i, INT) + " " + count + ")"
        : "(i32.and (i64.lt_u " + get(i, INT) + " " + count +
          ") (i64.lt_u (i64.add " + get(i, INT) + " (i64.const " +
          (lanes - 1) + ")) " + count + "))";
      const target = fnRef(
        "core.Buffer::" + (by === undefined ? "_outside" : "_short"),
        [of],
        e.pos,
      );
      const place = "(if (result i64) " + there + " (then " + get(i, INT) +
        ") (else (call " + target + " " + get(b, buffer) + " " +
        get(i, INT) + noted(target, e.pos) + ")))";
      const at = "(i32.wrap_i64 (i64.add " + field("_at") + " " +
        (width === 1 ? place : "(i64.shl " + place + " (i64.const " +
          Math.log2(width) + "))") +
        "))";
      const codes = e.args.map(expr);
      const code = "(local.set " + b + " " + codes[0] + ") ";
      if (!sets) {
        return "(block (result " + valType(by ?? of) + ") " + code +
          "(local.set " + i + " " + codes[1] + ") " + op.load + " " + at +
          "))";
      }
      const v = temp(by ?? of);
      const set = (n: number) =>
        "(local.set " + (n === where ? i : v) + " " + codes[n] + ") ";
      return "(block " + code + set(1) + set(2) + op.store + " " + at + " " +
        get(v, by ?? of) + "))";
    }

    function get(local: string, t: Type): string {
      const g = "(local.get " + local + ")";
      return isRef(t) ? "(ref.as_non_null " + g + ")" : g;
    }
    // The value of the local variable `local`, kept in a box or not.
    function readLocal(local: string, t: Type): string {
      if (!w.boxed.has(local)) return get("$" + local, t);
      const g = "(struct.get " + boxType(t) + " 0 (local.get $" + local + "))";
      return isRef(t) ? "(ref.as_non_null " + g + ")" : g;
    }
    // The local of `self`, if a lambda captures it, and that of the box the
    // lambdas have it in. It is the same value as long as the function runs,
    // where whatever changes it does so in place; what the function itself
    // does with it goes without the box.
    const lent = w.lends && w.self !== undefined && cow(w.params[0].ty)
      ? w.self
      : undefined;
    const boxOfSelf = "$" + lent + "%box";
    // What the function does as it ends, for the lambdas that may be left:
    // see keeps.ts. The box of `self` gets a copy, and what a parameter
    // declared `var` holds is flagged, as it may be put back in a field as
    // well: `body` of the caller does the rest.
    let parts: string | undefined;
    function parting(): string {
      if (parts !== undefined) return parts;
      parts = "";
      if (lent !== undefined && keeps.leaves(w.body, lent)) {
        const t = w.params[0].ty;
        const box = "(local.get " + boxOfSelf + ")";
        parts += " (struct.set " + boxType(t) + " 0 " + box + " (call " +
          cowHelper(t, "copy") + " (struct.get " + boxType(t) + " 0 " + box +
          ")))";
      }
      for (const p of w.params) {
        if (!p.inout || !cow(p.ty) || !keeps.leaves(w.body, p.local)) continue;
        parts += " (drop (call " + cowHelper(p.ty, "leave") +
          " (struct.get " + boxType(p.ty) + " 0 (local.get $" + p.local +
          "))))";
      }
      return parts;
    }
    // Declares the local `local` and sets it to `code`, a `t`: in a box of
    // its own if it is kept in one.
    function bindLocal(local: string, t: Type, code: string): string {
      if (w.boxed.has(local)) {
        const box = boxType(t);
        locals.push("(local $" + local + " (ref null " + box + "))");
        return "(local.set $" + local + " (struct.new " + box + " " + code +
          "))";
      }
      locals.push("(local $" + local + " " + localType(t) + ")");
      return "(local.set $" + local + " " + code + ")";
    }
    // A top-level variable. Like a local it is nullable if a reference,
    // and null until its initializer has run. Only the program's own may
    // be read before that, as core's are made first.
    function globalGet(name: string, t: Type, pos?: Pos): string {
      return globalMade(name, t, pos);
    }
    // The value of the top-level variable `name` as it is held.
    function globalMade(name: string, t: Type, pos?: Pos): string {
      const g = "(global.get $" + name + ")";
      if (!isRef(t)) return g;
      if (!w.mine || pos === undefined || name.startsWith("core.")) {
        return "(ref.as_non_null " + g + ")";
      }
      const made = label("made");
      return "(block " + made + " (result " + valType(t) +
        ") (br_on_non_null " + made + " " + g +
        ") (call $%rt.trap (i32.const " +
        text("`" + name + "` is used before it is given a value") + ")" +
        at(pos) + ") (unreachable))";
    }

    // The value of `e` to keep or pass on: for `()`, the 0 that stands for
    // it, after whatever `e` does.
    function value(e: Expr): string {
      const code = expr(e);
      return typeOf(e).k === "unit" ? code + " (i32.const 0)" : code;
    }

    // The variable, field or element that `e` reads, if it reads one.
    function place(e: Expr): boolean {
      if (e.k === "var") return e.fn === undefined;
      if (e.k === "field") return e.fn === undefined;
      return e.k === "index" && typeOf(e.e).k !== "adt";
    }

    // The variable that the place `e` is part of: `a` of `a.b[i]`, or
    // `r^`'s `r`, which stands for what it links to.
    function root(e: Expr): Expr {
      let at = e;
      while (
        (at.k === "field" && !at.follow && at.global === undefined) ||
        at.k === "index"
      ) at = at.e;
      return at;
    }

    // Whether the place `e` can be reached in some other way than through
    // the local variable it starts at: a top-level variable, a local a
    // closure shares, or what a link links to.
    function reachable(e: Expr): boolean {
      const r = root(e);
      if (r.k === "field") return true;
      if (r.k !== "var") return true;
      return r.global !== undefined || w.boxed.has(r.local!) || asked(r);
    }

    // Whether `e` is `%maybe`, the value that `a?.b` asks for `b`: it is
    // read where `a` holds it, which may change.
    function asked(e: Expr): boolean {
      return e.k === "var" && e.local !== undefined &&
        e.local.startsWith("%maybe");
    }

    // A long array of `es`, put in it one after another. With all of them
    // made before it is, each would be held while those after it are made,
    // which takes an engine as long as the square of how many there are to
    // compile.
    function filled(ty: Type, es: Expr[]): string {
      const elem = (ty as Type & { k: "array" }).elem;
      const h = heapType(ty);
      const d = dataType(ty);
      const xs = temp(ty);
      const count = "(i32.const " + es.length + ")";
      const kept = es.map((x) => storeElem(elem, owned(x)));
      const whole = "(ref.as_non_null (local.get " + xs + "))";
      return "(block (result (ref " + h + ")) (local.set " + xs +
        " (struct.new " + h + " (array.new " + d + " " + kept[0] + " " +
        count + ") " + count + newEnd(ty) + "))" +
        kept.slice(1).map((x, i) =>
          " (array.set " + d + " (struct.get " + h + " 0 " + whole +
          ") (i32.const " + (i + 1) + ") " + x + ")"
        ).join("") + " " + whole + ")";
    }

    // The value of `e` to keep where it is given: in a variable, a field
    // or an element, or as what a function returns. Unless `e` has just
    // been made, what it gives is held elsewhere too, and is flagged; but
    // `self` of a function that changes it is copied, as nothing else may
    // hold it while the function runs.
    function owned(e: Expr): string {
      const t = typeOf(e);
      if (!cow(t)) return value(e);
      if (e.k === "var" && e.local !== undefined && e.local === w.self) {
        return "(call " + cowHelper(t, "copy") + " " + expr(e) + ")";
      }
      if (!place(e) && e.k !== "block" && e.k !== "if" && e.k !== "match") {
        return value(e);
      }
      return "(call " + cowHelper(t, "share") + " " + expr(e) + ")";
    }

    // What a function returns: as `owned`, except that a local variable of
    // its own, which nothing else holds, is given up as it is.
    function returned(e: Expr): string {
      if (
        e.k === "var" && e.local !== undefined && e.global === undefined &&
        e.fn === undefined && !w.boxed.has(e.local) && e.local !== w.self &&
        !asked(e) &&
        !w.params.some((p) => p.local === e.local)
      ) {
        return value(e);
      }
      return owned(e);
    }

    // Whether a call of `direct` changes the first thing it is given:
    // `self` of one declared `var .name`, or the array `push` and `pop`
    // work on.
    function changing(direct?: string): boolean {
      return direct === "%push" || direct === "%pop" ||
        direct === "%shift" || direct === "%_front" ||
        (direct !== undefined && info.fns.get(direct)?.changes === true);
    }

    // Whether working out `e` surely changes no variable but one in a box,
    // where `calls` says whether a call of a function, by its full name or
    // "" for a function value, may change one. Without it, whether working
    // out `e` surely changes nothing and keeps nothing that is there: only
    // the length of an array is then asked for by a call.
    function quiet(e: Expr, calls?: (direct: string) => boolean): boolean {
      const all = (es: Expr[]) => es.every((x) => quiet(x, calls));
      const kept = (es: Expr[]) =>
        all(es) &&
        (calls !== undefined || !es.some((x) =>
          ["var", "field", "index", "if", "block"].includes(x.k)
        ));
      switch (e.k) {
        case "int":
        case "bool":
        case "float":
        case "str":
        case "typename":
        case "var":
        case "callee":
        case "lambda":
          return true;
        case "field":
        case "unary":
          return quiet(e.e, calls);
        case "index":
          return all([e.e, e.i]);
        case "binary":
          return all([e.l, e.r]);
        case "if":
          return all([e.cond, e.then]) &&
            (e.else === undefined || quiet(e.else, calls));
        case "match":
          return calls !== undefined && quiet(e.scrut, calls) &&
            e.arms.every((a) =>
              quiet(a.body, calls) &&
              (a.guard === undefined || quiet(a.guard, calls))
            );
        case "inout":
          // A variable's box: what is given it changes it later.
          return e.local !== undefined || quiet(e.e, calls);
        case "block":
          return e.stmts.length === 0 &&
            (e.tail === undefined || quiet(e.tail, calls));
        case "ctor":
          return kept(e.args);
        case "array":
          return kept(e.elems);
        case "call":
          return (calls === undefined
            ? e.direct === "%len" || e.direct === "core.mapSure"
            : !calls(e.direct ?? "")) &&
            all(e.args) && (e.direct !== undefined || quiet(e.callee, calls));
        default:
          return false;
      }
    }

    // Whether `es`, which come after the place `target` in the source, are
    // to be worked out before it is made ready to be changed: they may
    // change or keep it, or what it is part of, so that it would have to be
    // made ready again. Where finding the place takes a call, what is
    // written first is done first all the same.
    function early(target: Expr, es: Expr[]): boolean {
      if (!place(target) || es.every((x) => quiet(x))) return false;
      let at = target;
      while (place(at) && (at.k === "field" || at.k === "index")) {
        if (at.k === "field" && at.global !== undefined) return true;
        if (at.k === "index" && !quiet(at.i)) return false;
        at = at.e;
      }
      return quiet(at);
    }

    // `by` added to the flag of what is in the local `name`, a `t`, or
    // taken from it.
    function mark(name: string, t: Type, op: "add" | "sub", by: number) {
      const at = heapType(t) + " " + flagField(t) + " " + get(name, t);
      return " (struct.set " + at + " (i32." + op + " (struct.get " + at +
        ") (i32.const " + by + ")))";
    }

    // The value at the place `e`, about to be changed by a call, as `mutable`
    // gives it, and what marks each value that holds it, on the way to it,
    // before the call and after. While that is marked, what is to hold it
    // too is given a copy, with one of the place in it.
    function watching(e: Expr): [string, string, string] {
      const outer = watched;
      watched = [];
      const code = mutable(e, true);
      const by = (op: "add" | "sub") =>
        watched.map(([name, t]) => mark(name, t, op, 2)).join("");
      const marks: [string, string, string] = [code, by("add"), by("sub")];
      watched = outer;
      return marks;
    }

    // The value of `e`, kept in a local and marked with `by` while the call
    // it is given to is under way: what comes before the call, and after.
    function during(code: string, t: Type, by: number): [string, string] {
      const name = temp(t);
      return [
        "(ref.as_non_null (local.tee " + name + " " + code + "))" +
        mark(name, t, "add", by),
        mark(name, t, "sub", by),
      ];
    }

    // The way from the variable that the place `e` begins at: the names of
    // the fields, and `[]` for an element.
    function steps(e: Expr): string[] {
      if (e.k === "field" && !e.follow && e.global === undefined) {
        return [...steps(e.e), e.name];
      }
      return e.k === "index" ? [...steps(e.e), "[]"] : [];
    }

    // Whether the place `part` may be a part of the place `e`, and not all
    // of it, where both begin at the same variable.
    function within(part: Expr, e: Expr): boolean {
      const [inner, outer] = [steps(part), steps(e)];
      return inner.length > outer.length &&
        outer.every((s, i) => s === inner[i]);
    }

    // What the place `e` begins at: a local, a top-level variable by `@` and
    // its name, or `^` for what a link links to.
    function rootKey(e: Expr): string | undefined {
      const r = root(e);
      if (r.k === "caret") return "^";
      if (r.k !== "var" && r.k !== "field") return undefined;
      if (r.global !== undefined) return "@" + r.global;
      return r.k === "var" ? r.local : "^";
    }

    // Whether one of the places `a` and `b` may be a part of the other, or the
    // same. What two links link to may be the same.
    function overlap(a: Expr, b: Expr): boolean {
      const [p, q] = [rootKey(a), rootKey(b)];
      if (p === undefined || p !== q) return false;
      const [way, other] = [steps(a), steps(b)];
      return way.every((s, i) => i >= other.length || s === other[i]);
    }

    // Argument `i` of `args`, given to a parameter of `direct` that is a
    // `let`, which only reads it, and what is to follow the call. It is
    // lent if where it is held could be changed meanwhile: by the callee,
    // which could reach it another way, or by an argument after it.
    function given(args: Expr[], i: number, direct?: string): [string, string] {
      const e = args[i];
      const t = typeOf(e);
      if (!cow(t)) return [value(e), ""];
      const after = args.slice(i + 1);
      const still = after.every((x) => quiet(x, changing));
      const changes = changing(direct);
      const lent = (): [string, string] =>
        during(
          "(call " + cowHelper(t, "lend") + " " + value(e) + ")",
          t,
          65536,
        );
      // `self` of a function that changes it is changed where it is, lent
      // or not.
      const self = e.k === "var" && e.local !== undefined &&
        e.local === w.self;
      if (!place(e)) {
        // What one of these gives may be held anywhere.
        const side = e.k === "if" || e.k === "match" || e.k === "block";
        return side ? lent() : [value(e), ""];
      }
      if (direct !== undefined && direct[0] === "%") {
        // Read at once, and by nothing of the program's.
        const calm = reachable(e) ? after.every((x) => quiet(x)) : still;
        return calm ? [value(e), ""] : self ? [owned(e), ""] : lent();
      }
      if (apart.some((p) => overlap(p, e))) return lent();
      if (changes) {
        const [mine, other] = [root(e), root(args[0])];
        const same = mine.k === "var" && other.k === "var" &&
          mine.local === other.local && mine.global === other.global;
        if (still && !same && !reachable(e)) return [value(e), ""];
        // What the callee changes is part of this, and changed where it is.
        if (same && within(args[0], e)) {
          return ["(call " + cowHelper(t, "copy") + " " + value(e) + ")", ""];
        }
        return lent();
      }
      if (still && (!reachable(e) || mapReader(direct, t))) {
        return [value(e), ""];
      }
      return self ? [owned(e), ""] : lent();
    }

    // Whether `direct` is one of core's that read a map, given the map
    // `t`, whose key core hashes and compares: it then reaches nothing of
    // the program's.
    function mapReader(direct: string | undefined, t: Type): boolean {
      return (direct === "core.mapFind" || direct === "core.mapValueOr" ||
        direct === "core.mapValueAt") &&
        t.k === "adt" &&
        t.name === "core.Dict" && plainTy(opened(t.args[0]));
    }

    // The value at the place `e`, about to be changed: one that nothing
    // else holds, copied first if need be and put back where it was. Each
    // part of the place on the way is made so first.
    // What `$T.unique` does, where it is: a copy only if it is flagged.
    function uniqueHere(t: Type, code: string): string {
      const ref = "(ref " + heapType(t) + ")";
      const u = temp(t);
      const v = get(u, t);
      return "(block (result " + ref + ") (local.set " + u + " " + code +
        ") (if (result " + ref + ") (i32.and (struct.get " + heapType(t) +
        " " + flagField(t) + " " + v + ") (i32.const -65535)) (then (call " +
        cowHelper(t, "copy") + " " + v + ")) (else " + v + ")))";
    }

    // The same as `placed`, of `n` elements, an i32, for what is at `pos`.
    function inside(k: string, n: string, pos: Pos, up: boolean): string {
      return placed(k, "(i64.extend_i32_u " + n + ")", at(pos), up);
    }

    // Whether `e` is an Int64 that is known not to be below zero: a number
    // written out, a count, an unsigned integer converted, a local made of
    // such, or what is worked out of them. What would pass the greatest
    // stops the program.
    function notBelow(e: Expr): boolean {
      if (typeOf(e).k !== "int") return false;
      switch (e.k) {
        case "int":
          return true;
        case "var":
          return e.local !== undefined && above.has(e.local);
        case "call":
          return e.direct === "%len";
        case "ctor": {
          if (e.conv === undefined) return false;
          const from = typeOf(e.args[0]);
          return from.k === "byte" || from.k === "sized" && !from.signed ||
            notBelow(e.args[0]);
        }
        case "binary":
          return ["+", "*", "/", "%"].includes(e.op) && notBelow(e.l) &&
            notBelow(e.r);
        default:
          return false;
      }
    }

    // Notes the local that `s` makes if it is never below zero: one that is
    // not changed, or the counter of a `for`, which only goes up, and as
    // far as its end.
    function noteAbove(s: Stmt & { k: "let" }): void {
      if (
        s.local !== undefined && !s.unique && !w.boxed.has(s.local) &&
        (!s.mut || s.name === "%i") && notBelow(s.init)
      ) above.add(s.local);
    }

    // What `$T.uniqueAt` does, where it is: the element at `i` of `from`,
    // an array `t`, made one that nothing else holds, a copy of it put in
    // its place if need be.
    function uniqueAtHere(
      t: Type,
      from: string,
      i: string,
      pos: Pos,
      up: boolean,
    ): string {
      const e = opened((t as Type & { k: "array" }).elem);
      const he = heapType(e);
      const h = heapType(t);
      const c = temp(t);
      const k = temp({ k: "int" });
      const v = temp(e);
      const arr = get(c, t);
      const val = get(v, e);
      const n = "(i32.wrap_i64 (local.get " + k + "))";
      const data = "(struct.get " + h + " 0 " + arr + ")";
      const to = placeOf(t, arr, n);
      return "(block (result (ref " + he + ")) (local.set " + c + " " + from +
        ") (local.set " + k + " " + i + ") " +
        inside(k, "(struct.get " + h + " 1 " + arr + ")", pos, up) +
        " (local.set " + v + " (array.get " +
        dataType(t) + " " + data + " " + to + ")) (if (i32.and (struct.get " +
        he +
        " " + flagField(e) + " " + val + ") (i32.const -65535)) (then " +
        "(local.set " + v + " (call " + cowHelper(e, "copy") + " " + val +
        ")) (array.set " + dataType(t) + " " + data + " " + to + " " + val +
        "))) " +
        val + ")";
    }

    // What a loop changes by index, made before it one that nothing else
    // holds: a local, or a top-level variable `global`, by its key.
    type Own = { key: string; t: Type; local?: string; global?: string };
    // The Array that `e` is, if it is a variable and nothing else.
    function ownOf(e: Expr): Own | undefined {
      if (e.k !== "var" || e.fn !== undefined) return undefined;
      const t = typeOf(e);
      if (e.local !== undefined) return { key: e.local, t, local: e.local };
      if (e.global !== undefined) {
        return { key: "@" + e.global, t, global: e.global };
      }
      return undefined;
    }
    // A number, Bool or Bytes: what no code of the program's works on.
    function plainTy(t: Type): boolean {
      return isBytes(t) ||
        ["int", "sized", "byte", "bool", "float", "float32"].includes(t.k);
    }
    // The key of `i` as an index that a loop does not change: a number
    // written out, or a local not in `assigned`.
    function steadyIndex(i: Expr, assigned: Set<string>): string | undefined {
      if (i.k === "int") return "#" + i.text;
      if (
        i.k === "var" && i.fn === undefined && i.local !== undefined &&
        !assigned.has(i.local) && !w.boxed.has(i.local)
      ) return i.local;
      return undefined;
    }

    // The Arrays, by their keys, that `loop` changes by `a[i] = v` or
    // `a[i].f = v` and does nothing else with but read by `a[i]` and ask
    // the count of: no `a` alone, which could give it to something else
    // to hold, and no new value. Those that a lambda captures, or that are
    // made in the loop, are left out, and all are if the loop has anything
    // not looked into here. A top-level one is left out too where the loop
    // may run code of the program's, which could do anything with it.
    // `elems` are the elements, `a[k]` for a `k` that the loop does not
    // change, of which the loop changes a field and does nothing else
    // with: those of the Arrays it gives, or of those already made so.
    function indexedOnly(
      loop: Expr,
    ): { arrays: Own[]; elems: { own: Own; i: Expr; key: string }[] } {
      const written = new Map<string, Own>();
      const other = new Set<string>();
      const assigned = new Set<string>();
      const whole = new Set<string>();
      const fieldWrites: { own: Own; i: Expr }[] = [];
      let unknown = false;
      let pure = true;
      const bound = (p: Pattern): void => {
        if (p.k === "bind") {
          other.add(p.local!);
          assigned.add(p.local!);
        }
        if ("args" in p) p.args.forEach(bound);
      };
      const walk = (e: Expr | undefined): void => {
        if (e === undefined || unknown) return;
        switch (e.k) {
          case "int":
          case "bool":
          case "float":
          case "str":
          case "type":
          case "typename":
          case "callee":
          case "break":
          case "continue":
            return;
          case "var":
            if (e.local !== undefined) other.add(e.local);
            if (e.global !== undefined) other.add("@" + e.global);
            return;
          case "index": {
            const o = ownOf(e.e);
            if (o !== undefined) whole.add(o.key);
            else walk(e.e);
            if (typeOf(e.e).k !== "array") pure = false;
            return walk(e.i);
          }
          case "assign": {
            let to = e.target;
            let depth = 0;
            while (
              to.k === "field" && to.fn === undefined && to.global === undefined
            ) {
              to = to.e;
              depth++;
            }
            const o = to.k === "index" ? ownOf(to.e) : undefined;
            if (to.k === "index" && o !== undefined && o.t.k === "array") {
              if (!written.has(o.key)) written.set(o.key, o);
              if (depth > 0) fieldWrites.push({ own: o, i: to.i });
            }
            if (e.target.k === "var" && e.target.local !== undefined) {
              assigned.add(e.target.local);
            }
            walk(e.target);
            return walk(e.value);
          }
          case "field": {
            if (e.e.k === "index" && ownOf(e.e.e) !== undefined) {
              if (typeOf(e.e.e).k !== "array") pure = false;
              return walk(e.e.i);
            }
            return walk(e.e);
          }
          case "inout":
          case "caret":
            if (e.e.k === "var" && e.e.local !== undefined) {
              assigned.add(e.e.local);
            }
            return walk(e.e);
          case "unary":
            if (!plainTy(typeOf(e.e))) pure = false;
            return walk(e.e);
          case "optional":
          case "try":
            return walk(e.e);
          case "binary":
            if (!plainTy(typeOf(e.l)) || !plainTy(typeOf(e.r))) pure = false;
            walk(e.l);
            return walk(e.r);
          case "fits":
            pure = false;
            walk(e.e);
            return bound(e.pat);
          case "if":
            walk(e.cond);
            walk(e.then);
            return walk(e.else);
          case "while":
            walk(e.cond);
            return walk(e.body);
          case "block":
            for (const s of e.stmts) {
              if (s.k === "let") {
                other.add(s.local ?? s.name);
                assigned.add(s.local ?? s.name);
                walk(s.init);
              } else walk(s.e);
            }
            return walk(e.tail);
          case "match":
            pure = false;
            walk(e.scrut);
            for (const a of e.arms) {
              bound(a.pat);
              walk(a.guard);
              walk(a.body);
            }
            return;
          case "return":
            return walk(e.value);
          case "call":
            // Its count is all that is asked of the Array.
            if (
              e.direct === "%len" && e.args.length === 1 &&
              ownOf(e.args[0]) !== undefined
            ) return;
            if (
              e.direct === undefined || !coreFns().has(e.direct) ||
              !e.args.every((a) => plainTy(typeOf(a)))
            ) pure = false;
            walk(e.callee);
            return e.args.forEach(walk);
          case "ctor":
            if (e.conv === undefined) pure = false;
            return e.args.forEach(walk);
          case "record":
            pure = false;
            return e.fields.forEach((f) => walk(f.value));
          case "array":
            return e.elems.forEach(walk);
          default:
            unknown = true;
        }
      };
      walk(loop);
      if (unknown) return { arrays: [], elems: [] };
      const arrays = [...written.values()].filter((o) =>
        cow(o.t) && !other.has(o.key) && !ownArrays.has(o.key) &&
        (o.local !== undefined
          ? !w.boxed.has(o.local) && o.local !== w.self
          : pure)
      );
      const owners = new Set(arrays.map((o) => o.key));
      const elems: { own: Own; i: Expr; key: string }[] = [];
      for (const { own, i } of fieldWrites) {
        const k = steadyIndex(i, assigned);
        if (k === undefined) continue;
        const key = own.key + "[" + k + "]";
        if (
          (owners.has(own.key) || ownArrays.has(own.key)) &&
          !whole.has(own.key) &&
          cow((own.t as Type & { k: "array" }).elem) && !ownElems.has(key) &&
          !elems.some((x) => x.key === key)
        ) elems.push({ own, i, key });
      }
      return { arrays, elems };
    }

    // The key of the element that `e`, a statement, changes a field of,
    // as `a[k].f = v` does where `v` gives nothing to hold and calls no
    // code of the program's: when the statement before changed the same,
    // nothing since can have made another hold it.
    function fieldOfElement(e: Expr): string | undefined {
      if (e.k !== "assign") return undefined;
      let to = e.target;
      let depth = 0;
      while (
        to.k === "field" && to.fn === undefined && to.global === undefined
      ) {
        to = to.e;
        depth++;
      }
      if (depth === 0 || to.k !== "index") return undefined;
      const o = ownOf(to.e);
      if (o === undefined || o.t.k !== "array" || !cow(o.t.elem)) {
        return undefined;
      }
      const k = steadyIndex(to.i, new Set());
      if (k === undefined || !still(e.value)) return undefined;
      return o.key + "[" + k + "]";
    }
    // Whether working out `e` changes nothing, calls no code of the
    // program's, and gives nothing that something else holds to hold.
    function still(e: Expr): boolean {
      switch (e.k) {
        case "int":
        case "bool":
        case "float":
        case "str":
          return true;
        case "var":
          return e.fn === undefined && !cow(typeOf(e));
        case "field": {
          let base = e.e;
          while (
            base.k === "field" && base.fn === undefined &&
            base.global === undefined
          ) base = base.e;
          if (base.k === "var") return base.fn === undefined;
          if (base.k === "index") {
            return ownOf(base.e) !== undefined &&
              typeOf(base.e).k === "array" && still(base.i);
          }
          return false;
        }
        case "index":
          return ownOf(e.e) !== undefined && typeOf(e.e).k === "array" &&
            !cow(typeOf(e)) && still(e.i);
        case "unary":
          return plainTy(typeOf(e.e)) && still(e.e);
        case "binary":
          return plainTy(typeOf(e.l)) && plainTy(typeOf(e.r)) && still(e.l) &&
            still(e.r);
        case "if":
          return still(e.cond) && still(e.then) &&
            (e.else === undefined || still(e.else));
        case "call":
          return e.direct !== undefined && coreFns().has(e.direct) &&
            e.args.every((a) => plainTy(typeOf(a)) && still(a));
        default:
          return false;
      }
    }

    // With `watch`, what holds it is kept for `watching`.
    function mutable(e: Expr, watch = false): string {
      const t = typeOf(e);
      if (!cow(t)) return expr(e);
      const ref = "(ref " + heapType(t) + ")";
      const unique = (code: string) => uniqueHere(t, code);
      if (e.k === "var" && e.fn === undefined) {
        if (e.global !== undefined && ownArrays.has("@" + e.global)) {
          return globalGet(e.global, t, e.pos);
        }
        if (e.global !== undefined) {
          return "(block (result " + ref + ") (global.set $" + e.global +
            " " + unique(globalGet(e.global, t, e.pos)) + ") " +
            globalGet(e.global, t) + ")";
        }
        const local = e.local!;
        if (local === w.self || ownArrays.has(local)) {
          return readLocal(local, t);
        }
        if (w.boxed.has(local)) {
          const tmp = temp(t);
          return "(block (result " + ref + ") (local.set " + tmp + " " +
            unique(readLocal(local, t)) + ") (struct.set " + boxType(t) +
            " 0 (local.get $" + local + ") " + get(tmp, t) + ") " +
            get(tmp, t) + ")";
        }
        return "(ref.as_non_null (local.tee $" + local + " " +
          unique(get("$" + local, t)) + "))";
      }
      if (e.k === "field" && e.fn === undefined) {
        if (e.global !== undefined) {
          return "(block (result " + ref + ") (global.set $" + e.global +
            " " + unique(globalGet(e.global, t, e.pos)) + ") " +
            globalGet(e.global, t) + ")";
        }
        if (e.name === "%some") {
          return changeSome(
            e,
            unique,
            (c, read) => "(block (result " + ref + ") " + c + " " + read + ")",
            watch,
          );
        }
        const ct = typeOf(e.e);
        const c = temp(ct);
        const h = heapType(ct);
        const at = fieldIndex(ct, e.name);
        const read = "(struct.get " + h + " " + at + " " + get(c, ct) + ")";
        return "(block (result " + ref + ") (local.set " + c + " " +
          holder(e.e, watch) + ") (struct.set " + h + " " + at + " " +
          get(c, ct) +
          " " + unique(read) + ") " + read + ")";
      }
      if (e.k === "index" && typeOf(e.e).k === "array") {
        const ct = typeOf(e.e);
        const o = ownOf(e.e);
        const k = o === undefined ? undefined : steadyIndex(e.i, new Set());
        const mine = k !== undefined && ownElems.has(o!.key + "[" + k + "]");
        const c = holder(e.e, watch);
        const i = expr(e.i);
        const up = notBelow(e.i);
        if (mine) return element(ct, c, i, e.pos, up);
        return uniqueAtHere(ct, c, i, e.pos, up);
      }
      return unique(expr(e));
    }

    // What `mutable` gives of `e`, which holds a place. With `watch` a local
    // keeps it, but for `self`, which is marked as it is.
    function holder(e: Expr, watch: boolean): string {
      const code = mutable(e, watch);
      const t = typeOf(e);
      if (!watch || !cow(t) || isSelf(e)) return code;
      const name = temp(t);
      watched.push([name, t]);
      return "(ref.as_non_null (local.tee " + name + " " + code + "))";
    }

    // Whether `e` is `self` of a function that changes it.
    function isSelf(e: Expr): boolean {
      return e.k === "var" && e.local !== undefined && e.local === w.self;
    }

    // The element at `i` of `from`, an array `t`, read where it
    // is rather than by a call of `$T.get`, which wasmtime does not put in
    // place: the same bounds checked, the same trap.
    function element(
      t: Type,
      from: string,
      i: string,
      pos: Pos,
      up: boolean,
    ): string {
      if (t.k !== "array") throw new Error("not an array");
      const c = temp(t);
      const k = temp({ k: "int" });
      const arr = get(c, t);
      const h = heapType(t);
      const n = "(i32.wrap_i64 (local.get " + k + "))";
      const size = "(struct.get " + h + " 1 " + arr + ")";
      const elem = readElem(
        t.elem,
        dataType(t),
        "(struct.get " + h + " 0 " + arr + ")",
        placeOf(t, arr, n),
      );
      const out = valType(t.elem);
      return "(block (result " + out + ") (local.set " + c + " " + from +
        ") (local.set " + k + " " + i + ") " + inside(k, size, pos, up) +
        " " + elem + ")";
    }

    // `a[i] = v`, for `a` an array, put in place rather than by a call of
    // `$T.set`, which wasmtime does not put in place: `a`, `i` and `v`
    // worked out in that order, then the same bounds checked, the same
    // trap.
    function putElement(
      t: Type,
      to: string,
      i: string,
      v: string,
      pos: Pos,
      up: boolean,
    ): string {
      const c = temp(t);
      const k = temp({ k: "int" });
      const elem = (t as Type & { k: "array" }).elem;
      const x = temp(elem);
      const arr = get(c, t);
      const h = heapType(t);
      return "(block (local.set " + c + " " + to + ") (local.set " + k + " " +
        i + ") (local.set " + x + " " + v + ") " +
        inside(k, "(struct.get " + h + " 1 " + arr + ")", pos, up) +
        " (array.set " + dataType(t) +
        " (struct.get " + h + " 0 " + arr + ") " +
        placeOf(t, arr, "(i32.wrap_i64 (local.get " + k + "))") + " " +
        storeElem(elem, get(x, elem)) + "))";
    }

    // Puts in place of what the optional of `e`, which is `a!`, holds what
    // `by` makes of it, a piece of code that reads it. `done` is given the
    // code that does so, and one that reads what is there then.
    function changeSome(
      e: Expr & { k: "field" },
      by: (old: string) => string,
      done: (code: string, read: string) => string,
      watch = false,
    ): string {
      const t = typeOf(e);
      const of = e.e;
      if (of.k === "index" && isMap(typeOf(of.e))) {
        // `m[k]!` is an element of the array of the map's values.
        const mt = typeOf(of.e) as Type & { k: "adt" };
        const values: Type = { k: "array", elem: mt.args[1] };
        const m = temp(mt);
        const i = temp({ k: "int" });
        const path = heapType(mt) + " " + fieldIndex(mt, "_allValues") + " " +
          get(m, mt);
        const all = "(struct.get " + path + ")";
        const read = "(call " + helper(values, "get") + " " + all +
          " (local.get " + i + ")" + at(e.namePos) + ")";
        let kept = "";
        if (watch) {
          const name = temp(values);
          watched.push([name, values]);
          kept = " (local.set " + name + " " + all + ")";
        }
        return done(
          "(local.set " + m + " " + holder(of.e, watch) + ") (local.set " + i +
            " " + entry(mt, get(m, mt), of.i, e.namePos) + ") (struct.set " +
            path + " (call " + cowHelper(values, "unique") + " " + all + "))" +
            kept + " (call " + helper(values, "set") + " " + all +
            " (local.get " +
            i + ") " + by(read) + at(e.namePos) + ")",
          read,
        );
      }
      const ot = typeOf(of);
      const some = heapType(ot) + ".some";
      const o = temp(ot);
      const sure = "(call " + helper(ot, "sure") + " " + get(o, ot) +
        at(e.namePos) + ")";
      const read = "(struct.get " + some + " " + firstValue(ot) + " " + sure +
        ")";
      if (cow(t)) {
        return done(
          "(local.set " + o + " " + holder(of, watch) + ") (struct.set " +
            some + " 1 " + sure + " " + by(read) + ")",
          read,
        );
      }
      // Nothing says who else holds this optional: a new one takes its place.
      return done(
        change(
          of,
          (old) =>
            "(block (result " + valType(ot) + ") (local.set " + o + " " + old +
            ") (struct.new " + some + " " + by(read) + "))",
        ),
        read,
      );
    }

    // Puts in the place `e` what `by` makes of the value there, a piece of
    // code that reads it.
    function change(e: Expr, by: (old: string) => string): string {
      const t = typeOf(e);
      if (e.k === "field" && e.name === "%some") {
        return changeSome(e, by, (code) => "(block " + code + ")");
      }
      if ((e.k === "var" || e.k === "field") && e.global !== undefined) {
        return "(global.set $" + e.global + " " +
          by(globalGet(e.global, t, e.pos)) + ")";
      }
      if (e.k === "var") {
        const v = by(readLocal(e.local!, t));
        return w.boxed.has(e.local!)
          ? "(struct.set " + boxType(t) + " 0 (local.get $" + e.local! + ") " +
            v + ")"
          : "(local.set $" + e.local! + " " + v + ")";
      }
      if (e.k !== "field" && e.k !== "index") throw new Error("not a place");
      const ct = typeOf(e.e);
      const c = temp(ct);
      const set = "(block (local.set " + c + " " + mutable(e.e) + ") ";
      if (e.k === "field") {
        const path = heapType(ct) + " " + fieldIndex(ct, e.name) + " " +
          get(c, ct);
        return set + "(struct.set " + path + " " +
          by("(struct.get " + path + ")") + "))";
      }
      const i = temp({ k: "int" });
      const path = " " + get(c, ct) + " (local.get " + i + ")";
      return set + "(local.set " + i + " " + expr(e.i) + ") (call " +
        helper(ct, "set") + path + " " +
        by("(call " + helper(ct, "get") + path + at(e.pos) + ")") +
        at(e.pos) + "))";
    }

    // The entry of the map in `m`, a `t`, whose key is `k`, which it has.
    function entry(t: Type & { k: "adt" }, m: string, k: Expr, pos: Pos) {
      const target = fnRef("core.mapSure", t.args, pos);
      return "(call " + target + " " + m + " " + owned(k) +
        noted(target, pos) + ")";
    }

    // `code`, which gives a `ty`, and `after`, which is to follow it.
    function followed(ty: Type, code: string, after: string): string {
      if (after === "") return code;
      const gives = ty.k === "unit" ? "" : " (result " + valType(ty) + ")";
      return "(block" + gives + " " + code + after + ")";
    }

    // Of each argument of `e`, a call of a function of core's, the function
    // of the lambda that captures nothing which it is, or "": a lambda
    // written there, the default of a parameter, or a parameter given one.
    // Nothing if none is.
    function knownArgs(e: Expr & { k: "call" }): string[] | undefined {
      const decl = program.fns.find((f) => f.name === e.direct);
      if (decl === undefined || decl.mod.name !== "core") return undefined;
      const known = e.args.map((a): string => {
        if (a.k === "lambda") {
          return a.captures!.length === 0 ? w.root + "%fn" + a.id! : "";
        }
        if (
          a.k === "call" && a.direct?.includes("%default.") === true &&
          a.args.length === 0
        ) {
          const d = program.fns.find((f) => f.name === a.direct);
          const b = d?.body;
          const l = b?.k === "block" && b.stmts.length === 0
            ? b.tail
            : undefined;
          if (l?.k !== "lambda" || l.captures!.length > 0) return "";
          const targs = a.targs!.map((t) => subst(t, w.env));
          return fnRef(a.direct!, targs, a.pos) + "%fn" + l.id!;
        }
        if (a.k === "var" && a.local !== undefined) {
          return w.known?.get(a.local) ?? "";
        }
        return "";
      });
      return known.some((k) => k !== "") ? known : undefined;
    }

    // The call `e`, which gives a `ty`, of the arguments written in `args`.
    function called(e: Expr & { k: "call" }, ty: Type, args: string): string {
      if (
        e.direct === undefined && e.callee.k === "var" &&
        e.callee.local !== undefined && w.known?.has(e.callee.local)
      ) {
        // A parameter given a lambda that captures nothing: its function,
        // called by name.
        return "(call " + w.known.get(e.callee.local) + " (ref.as_non_null " +
          expr(e.callee) + ")" + args + ")";
      }
      if (e.direct === undefined) {
        // Evaluate the closure once: it is both an argument and the
        // place the code pointer comes from.
        const fnTy = typeOf(e.callee);
        const fnType = heapType(fnTy);
        const clo = temp(fnTy);
        return "(call_ref " + fnType + ".code (ref.as_non_null (local.tee " +
          clo + " " + expr(e.callee) + "))" + args + " (struct.get " +
          fnType + " 0 " + get(clo, fnTy) + "))";
      }
      if (e.direct === "%len") {
        return "(i64.extend_i32_u (struct.get " +
          heapType(typeOf(e.args[0])) + " 1" + args + "))";
      }
      if (["%push", "%pop", "%shift", "%_front"].includes(e.direct)) {
        const code = "(call " +
          helper(typeOf(e.args[0]), e.direct.slice(1)) + args + at(e.pos) +
          ")";
        return ["%pop", "%shift"].includes(e.direct) && ty.k === "unit"
          ? "(drop " + code + ")"
          : code;
      }
      if (e.direct === "%sliced") {
        return "(call " + helper(typeOf(e.args[0]), "sliced") + args +
          at(e.pos) + ")";
      }
      if (e.direct === "array") {
        return "(call " + helper(ty, "make") + args + at(e.pos) + ")";
      }
      const math = /^%([a-z]+)(64|32)$/.exec(e.direct);
      if (math !== null && [...MATH_ONE, ...MATH_TWO].includes(math[1])) {
        // An instruction of WebAssembly's own.
        return "(f" + math[2] + "." + math[1] + args + ")";
      }
      const kept = inMemory(e.direct);
      if (kept !== undefined) return kept + args + ")";
      const bits = BITS[e.direct];
      if (bits !== undefined) return "(i64." + bits + args + ")";
      if (e.direct === "%textNoted") {
        const h = heapType(typeOf(e.args[0]));
        const [text, counted, placed] = e.args.map((a) => expr(a));
        return "(block (struct.set " + h + " 1 " + text + " " + counted +
          ") (struct.set " + h + " 2 " + text + " " + placed + "))";
      }
      if (e.direct === "%floatBits32") {
        return "(i64.extend_i32_u (i32.reinterpret_f32" + args + "))";
      }
      if (e.direct === "%floatBits") {
        return "(i64.reinterpret_f64" + args + ")";
      }
      if (e.direct === "%floatFromBits") {
        return "(f64.reinterpret_i64" + args + ")";
      }
      if (e.direct === "%floatFromBits32") {
        return "(f32.reinterpret_i32 (i32.wrap_i64" + args + "))";
      }
      if (e.direct === "%raise") {
        raises = true;
        return "(throw $%fail" + args + ")";
      }
      if (e.direct === "%catching") {
        // '' if the closure finishes, or what it raised.
        raises = true;
        const fnTy = typeOf(e.args[0]);
        const fnType = heapType(fnTy);
        const clo = temp(fnTy);
        const caught = label("caught");
        return "(call " + helper(BYTES, "wrap") + " (block " + caught +
          " (result (ref $Bytes)) (try_table" +
          " (catch $%fail " + caught + ") (call_ref " + fnType +
          ".code (ref.as_non_null (local.tee " + clo + args + "))" +
          " (struct.get " + fnType + " 0 " + get(clo, fnTy) + ")))" +
          " (array.new_fixed $Bytes 0)))";
      }
      if (e.direct === "%exit") {
        // Nothing follows; saying so lets it stand where a value is due.
        return "(unreachable (call $%rt.exit" + args + "))";
      }
      if (e.direct === "%trap") {
        return "(unreachable (call $%rt.trapWith" + args + at(e.pos) +
          "))";
      }
      if (e.direct === "%hold" || e.direct === "%put") {
        const t = subst(e.targs![0], w.env);
        return hold(t, args.slice(1), e.direct === "%put");
      }
      if (e.direct === "%own") {
        // One that nothing else holds, to be changed.
        const t = opened(subst(e.targs![0], w.env));
        const x = args.slice(1);
        const own = cow(t)
          ? "(call " + cowHelper(t, "unique") + " " + x + ")"
          : x;
        return hold(t, own, true);
      }
      if (e.direct === "%unhold") {
        return unhold(subst(e.targs![0], w.env), args.slice(1), true);
      }
      if (e.direct === "%equal") {
        // Whether `x` is equal to what an `Any` holds. Of a trait's value,
        // that is asked of what it holds.
        const t = subst(e.targs![0], w.env);
        const o = opened(t);
        const trait = o.k === "adt" ? heldBy(o.name) : undefined;
        const to = trait === undefined
          ? fnRef("core.anyEquals", [t], e.pos)
          : fnRef(trait + "%equal", (o as Type & { k: "adt" }).args, e.pos);
        return "(call " + to + args + ")";
      }
      if (e.direct === "%table") {
        // The table of a type for a trait, by the name of the table's type.
        const of = (opened(ty) as Type & { k: "adt" }).name;
        const targs = e.targs!.map((t) => subst(t, w.env));
        return tableOnce(fnRef(of, targs, e.pos), heapType(ty));
      }
      if (e.direct.endsWith("%of")) {
        // What is a `Shape` already is that.
        const t = opened(subst(e.targs![0], w.env));
        if (t.k === "adt" && t.name === e.direct.slice(0, -3) + HELD) {
          return args.slice(1);
        }
      }
      if (e.direct === "%any") {
        // `Any(x)`: `x` with its type, and a way to write it if it can be.
        // Of a trait's value, `x` is what that holds.
        const t = subst(e.targs![0], w.env);
        const o = opened(t);
        // And of an `Any`, it is that.
        if (o.k === "adt" && o.name === "core.Any") return args.slice(1);
        const trait = o.k === "adt" ? heldBy(o.name) : undefined;
        if (trait !== undefined) {
          const { args: own } = o as Type & { k: "adt" };
          return "(call " + fnRef(trait + "%any", own, e.pos) + args + ")";
        }
        const key = bytesOnce(typeKey(folded(t))) + " " +
          bytesOnce(showType(t));
        if (!implementsTrait("core.Textable", t)) {
          return "(call " + fnRef("core.anyPlain", [], e.pos) + " " +
            hold(t, args.slice(1)) + " " + key + ")";
        }
        const x = temp(t);
        const tee = "(local.tee " + x + args + ")";
        return "(call " + fnRef("core.anyText", [t], e.pos) + " " +
          (isRef(opened(t)) ? "(ref.as_non_null " + tee + ")" : tee) + " " +
          hold(t, get(x, t)) + " " + key + ")";
      }
      if (e.direct === "%as") {
        // `a as T`: what `a` holds if it is a `T`, or else `nil`.
        const t = subst(e.targs![0], w.env);
        const anyT: Type = { k: "adt", name: "core.Any", args: [] };
        const a = temp(anyT);
        const held = "(struct.get " + heapType(anyT) + " 3 " + get(a, anyT) +
          ")";
        return "(if (result " + valType(ty) + ") (call " +
          fnRef("core.anyIs", [], e.pos) + " (ref.as_non_null (local.tee " +
          a + args + ")) " +
          bytesOnce(typeKey(folded(t))) + ") (then (call " +
          fnRef("core.anySome", [t], e.pos) + " " + unhold(t, held) +
          ")) (else (call " + fnRef("core.anyNone", [t], e.pos) + ")))";
      }
      if (e.direct.startsWith("%")) {
        // The host's BigInt: the module then asks for all of it.
        if (e.direct.startsWith("%js")) js = true;
        const code = "(call $%rt." + e.direct.slice(1) + args + ")";
        return isBytes(ty)
          ? "(call " + helper(BYTES, "wrap") + " " + code + ")"
          : code;
      }
      // A function of core's that is an instruction of WebAssembly's,
      // as `.sqrt()` is, is that instruction, not a call of it.
      const op = mathWrapper(e.direct);
      if (op !== undefined) return op + args + ")";
      const targs = e.targs!.map((t) => subst(t, w.env));
      const target = fnRef(e.direct, targs, e.pos, knownArgs(e));
      // A Text that is written out is made once,
      if (e.direct === "core.stringLiteral" && e.args.length === 1) {
        const text = e.args[0];
        if (text.k === "str") return textOnce(text.value);
      }
      // and so is a BigInt of the host's.
      const digits = hostBig ? written(e.direct, e.args) : undefined;
      return digits === undefined
        ? "(call " + target + args + noted(target, e.pos) + ")"
        : once(digits, "(call " + target + args + ")");
    }

    // The operator of `e`, which gives a `ty`, between `l` and `r`.
    function joined(
      e: Expr & { k: "binary" },
      ty: Type,
      l: string,
      r: string,
    ): string {
      if (e.op === "++") {
        return "(call " + helper(ty, "concat") + " " + l + " " + r +
          at(e.pos) + ")";
      }
      const lt = typeOf(e.l);
      if (e.op === "===" || e.op === "!==") {
        const same = identical(lt, l, r, e.pos);
        return e.op === "===" ? same : "(i32.eqz " + same + ")";
      }
      const equality = e.op === "==" || e.op === "!=";
      const ordering = [">", "<", "<=", ">="].includes(e.op);
      const simple = wide(lt) || lt.k === "float" ||
        lt.k === "float32" || lt.k === "vec" ||
        (equality && (lt.k === "bool" || isBytes(lt)));
      if ((equality || ordering) && !simple) {
        // Not a machine comparison: the type's `Equatable` or `Comparable` impl, or
        // for the other orderings core's functions built on `lt`.
        const fns: Record<string, string> = {
          "==": "core.Equatable::equals",
          "!=": "core.Equatable::equals",
          "<": "core.Comparable::less",
          ">": "core.gt",
          "<=": "core.le",
          ">=": "core.ge",
        };
        const call = "(call " + fnRef(fns[e.op], [lt], e.pos) + " " + l +
          " " + r + ")";
        return e.op === "!=" ? "(i32.eqz " + call + ")" : call;
      }
      if (lt.k === "vec") {
        const bytes = lt.shape === "i8x16";
        const wide = lt.shape[0] === "i" && lt.shape !== "i64x2";
        if ((bytes && e.op === "&*") || (e.op === "*" && wide)) {
          return vecTimes(e.op === "*", lt, l, r, e.pos);
        }
        return vecBinary(e.op, lt.shape, l, r);
      }
      if (isBytes(typeOf(e.l))) {
        const eq = "(call " + helper(typeOf(e.l), "eq") + " " + l + " " +
          r + ")";
        return e.op === "==" ? eq : "(i32.eqz " + eq + ")";
      }
      if (typeOf(e.l).k === "bool") {
        return "(" + (e.op === "==" ? "i32.eq" : "i32.ne") + " " + l +
          " " + r + ")";
      }
      if (typeOf(e.l).k === "float") {
        return "(" + FLOAT_OPS[e.op] + " " + l + " " + r + ")";
      }
      if (typeOf(e.l).k === "float32") {
        return "(" + FLOAT_OPS[e.op].replace("f64", "f32") + " " + l +
          " " + r + ")";
      }
      if (
        (e.op === "+" || e.op === "-" || e.op === "*") &&
        (lt.k !== "sized" || (lt.bits === 64 && lt.signed))
      ) return checkedHere(e.op, l, r, at(e.pos));
      return intBinary(e.op, lt, l, r, at(e.pos), typeOf(e.r));
    }

    // `l op r` of two Int64s, for `op` one of `+`, `-` and `*`, checked
    // where it is worked out rather than in a function of the runtime's:
    // wasmtime does not put a function in place where it is called, and
    // in a loop of integer arithmetic the calls took most of the time.
    // A sum with a number that is written out is checked by its result
    // alone: `x + c`, for `c` of 0 or more, overflowed if the result is
    // less than `Int64.min + c`, and `x - c` if it is more than
    // `Int64.max - c`. A product is checked by the runtime only where both
    // are not Int32s, whose product always fits.
    function checkedHere(op: string, l: string, r: string, at: string) {
      const trap = " (then (call $%rt.overflow" + at + ") (unreachable))";
      const number = (code: string) =>
        /^\(i64\.const -?\d+\)$/.test(code)
          ? BigInt(code.slice(11, -1))
          : undefined;
      if (op !== "-" && number(l) !== undefined && number(r) === undefined) {
        [l, r] = [r, l];
      }
      const c = number(r);
      const t = temp({ k: "int" });
      const get = (name: string) => "(local.get " + name + ")";
      const ins = op === "+" ? "i64.add" : op === "-" ? "i64.sub" : "i64.mul";
      if (op !== "*" && c !== undefined) {
        const d = op === "-" ? -c : c;
        const [cmp, bound] = d >= 0n
          ? ["i64.lt_s", -(2n ** 63n) + d]
          : ["i64.gt_s", 2n ** 63n - 1n + d];
        return "(block (result i64) (if (" + cmp + " (local.tee " + t +
          " (" + ins + " " + l + " " + r + ")) (i64.const " + bound + "))" +
          trap + ") " + get(t) + ")";
      }
      const plain = (code: string) =>
        /^\(local\.get \$[^ ()]+\)$/.test(code) || number(code) !== undefined;
      // The left is read again after the right is worked out, which may
      // set the local that it reads.
      const x = plain(l) && plain(r) ? l : get(temp({ k: "int" }));
      const y = plain(r) ? r : get(temp({ k: "int" }));
      const tee = (kept: string, code: string) =>
        kept === code ? code : "(local.tee " + kept.slice(11, -1) + " " +
          code + ")";
      const worked = "(local.set " + t + " (" + ins + " " + tee(x, l) + " " +
        tee(y, r) + "))";
      if (op === "*") {
        const wide = (v: string) =>
          "(i64.add " + v + " (i64.const 2147483648))";
        const small = c !== undefined && -(2n ** 31n) <= c && c < 2n ** 31n;
        const both = small ? wide(x) : "(i64.or " + wide(x) + " " + wide(y) +
          ")";
        return "(block (result i64) " + worked + " (if (i64.ge_u " + both +
          " (i64.const 4294967296)) (then (drop (call $%rt.mul " + x + " " +
          y + at + ")))) " + get(t) + ")";
      }
      const sign = op === "+"
        ? "(i64.and (i64.xor " + x + " " + get(t) + ") (i64.xor " + y + " " +
          get(t) + "))"
        : "(i64.and (i64.xor " + x + " " + y + ") (i64.xor " + x + " " +
          get(t) + "))";
      return "(block (result i64) " + worked + " (if (i64.lt_s " + sign +
        " (i64.const 0))" + trap + ") " + get(t) + ")";
    }

    // One folded instruction that leaves the value of `e` (nothing for `()`).
    function expr(e: Expr): string {
      const ty = typeOf(e);
      // What is read from where a `()` is kept is the 0, which is not
      // wanted.
      const read = (code: string) =>
        ty.k === "unit" ? "(drop " + code + ")" : code;
      switch (e.k) {
        case "int":
          // A UInt64 past the greatest Int64 is written as the Int64 of
          // the same bits.
          if (ty.k === "sized" && ty.bits === 64) {
            return "(i64.const " + BigInt.asIntN(64, BigInt(e.text)) + ")";
          }
          return "(i64.const " + e.text + ")";
        case "bool":
          return "(i32.const " + (e.value ? 1 : 0) + ")";
        case "float":
          // Spelled as bits so that no decimal text has to round-trip.
          if (ty.k === "float32") {
            return "(f32.reinterpret_i32 (i32.const " + e.bits32 + "))";
          }
          return "(f64.reinterpret_i64 (i64.const " + e.bits + "))";
        case "str":
          return bytesOnce(e.value);
        case "typename":
          return bytesOnce(nameAsked(subst(e.of, w.env), e.kind));
        case "static":
          throw new Error("the checker replaces `Type::name`");
        case "type":
        case "optional":
          throw new Error("the checker replaces a type");
        case "inout":
          // A local `var` is given as its box; `r^` as `r`.
          if (e.local !== undefined) {
            return "(ref.as_non_null (local.get $" + e.local + "))";
          }
          if (e.e.k !== "field") throw new Error("bad `var` argument");
          return expr(e.e.e);
        case "caret":
          // A `var` kept in a box is shared by a link to it, which is
          // the box itself.
          if (e.local !== undefined) {
            return "(ref.as_non_null (local.get $" + e.local + "))";
          }
          return "(struct.new " + heapType(ty) + " " + owned(e.e) + ")";
        case "for":
          throw new Error("the checker replaces `for`");
        case "try":
          throw new Error("the checker replaces `try`");
        case "var": {
          if (e.global !== undefined) return globalGet(e.global, ty, e.pos);
          if (e.fn === undefined) {
            return ty.k === "unit" ? "" : readLocal(e.local!, ty);
          }
          const targs = e.targs!.map((t) => subst(t, w.env));
          return fnValue(e.fn, targs, e.pos);
        }
        case "call": {
          const quick = inBuffer(e);
          if (quick !== undefined) return quick;
          if (e.direct === "array") {
            const v = constantOf(e.args[1]);
            if (v !== undefined) {
              return "(call " + helper(ty, "fill") + " " + value(e.args[0]) +
                " " + expr(v) + at(e.pos) + ")";
            }
          }
          // What a function changes is made its own first, and while one
          // declared `var .name` runs it is marked as being changed.
          const changes = changing(e.direct);
          const ahead = changes && early(e.args[0], e.args.slice(1));
          let before = "";
          let after = "";
          const parts = e.args.map((a, i) => {
            let code: [string, string];
            if (i === 0 && changes) {
              const t = typeOf(a);
              if (cow(t) && e.direct![0] !== "%") {
                const watch = reachable(a) || isSelf(root(a)) ||
                  e.args.some((x, i) => i > 0 && cow(typeOf(x)));
                const [mine, before, then] = watch
                  ? watching(a)
                  : [mutable(a), "", ""];
                code = during(mine, t, 2);
                code[0] += before;
                code[1] += then;
              } else {
                code = [mutable(a), ""];
              }
            } else if (
              i === 1 && (e.direct === "%push" || e.direct === "%_front")
            ) {
              code = [owned(a), ""];
            } else {
              code = given(e.args, i, e.direct);
            }
            // The runtime takes the bytes alone.
            if (
              e.direct?.[0] === "%" &&
              INTRINSICS[e.direct.slice(1)] !== undefined &&
              isBytes(typeOf(a))
            ) code[0] = "(call " + helper(BYTES, "raw") + " " + code[0] + ")";
            // A place in memory is an address of 32 bits.
            if (i === 0 && inMemory(e.direct) !== undefined) {
              code[0] = "(i32.wrap_i64 " + code[0] + ")";
            }
            after += code[1];
            if (i === 0 || !ahead) return " " + code[0];
            const t = typeOf(a);
            const name = temp(t);
            before += " (local.set " + name + " " + code[0] + ")";
            return " " + get(name, t);
          });
          const args = before + parts.join("");
          return followed(ty, called(e, ty, args), after);
        }
        case "callee":
          // Inside a closure, `$` is the closure it was called through.
          return "(local.get $%clo)";
        case "lambda": {
          if (ty.k !== "fn") throw new Error("lambda is not a function");
          const fnType = heapType(ty);
          const name = w.root + "%fn" + e.id!;
          const captures = e.captures!.map((c) => ({
            local: c.local,
            ty: subst(c.ty, w.env),
          }));
          let struct = fnType;
          let alloc = "(ref.func " + name + ")";
          if (captures.length > 0) {
            struct = name + ".env";
            let fields = "(field (ref " + fnType + ".code))";
            for (const c of captures) {
              if (c.local === lent) {
                fields += " (field (ref " + boxType(c.ty) + "))";
                alloc += " (ref.as_non_null (local.get " + boxOfSelf + "))";
              } else if (w.boxed.has(c.local)) {
                fields += " (field (ref " + boxType(c.ty) + "))";
                alloc += " (ref.as_non_null (local.get $" + c.local + "))";
              } else {
                // A parameter is only lent, and the closure may outlast
                // the call.
                const v = get("$" + c.local, c.ty);
                const held = cow(c.ty) && c.local !== w.self &&
                  w.params.some((p) => p.local === c.local);
                fields += " (field " + valType(c.ty) + ")";
                alloc += " " +
                  (held
                    ? "(call " + cowHelper(c.ty, "share") + " " + v + ")"
                    : v);
              }
            }
            envTypes.push(
              "(type " + struct + " (sub final " + fnType + " (struct " +
                fields + ")))",
            );
          }
          funcRefs.push(name);
          work.push({
            name,
            root: w.root,
            env: w.env,
            params: e.params.map((p, i) => ({
              local: p.local!,
              ty: ty.params[i],
              inout: ty.vars?.[i],
            })),
            ret: ty.ret,
            body: e.body,
            closure: { fnType, struct, captures, self: e.nameLocal },
            boxed: lent === undefined ? w.boxed : new Set([...w.boxed, lent]),
            self: lent === undefined ? w.self : undefined,
            outer: lent ?? w.outer,
            mine: w.mine,
          });
          return "(struct.new " + struct + " " + alloc + ")";
        }
        case "ctor":
          if (ty.k === "vec") return vecMake(ty.shape, e.args.map(expr));
          // Traps on NaN and on anything outside the range of Int64.
          if (e.conv !== undefined && wide(ty)) {
            // To an integer, or a byte: traps if the number does not fit,
            // or is not one.
            const from = typeOf(e.args[0]);
            const unsigned = (t: Type) => t.k === "sized" && t.bits === 64;
            const [low, high] = intRange(ty);
            const max = "(i64.const " + 9223372036854775807n + ")";
            const why = " (i32.const " +
              text("the number does not fit in " + showType(ty)) + ")" +
              at(e.pos) + ")";
            let code = expr(e.args[0]);
            let big = unsigned(from);
            if (from.k === "float" || from.k === "float32") {
              big = unsigned(ty);
              if (from.k === "float32") code = "(f64.promote_f32 " + code + ")";
              code = "(call $%rt.whole" + (big ? "u " : " ") + code + why;
            }
            if (big) {
              // An unsigned 64 bits, which fit a UInt64 as they are.
              if (unsigned(ty)) return code;
              return "(call $%rt.fitu " + code + " (i64.const " + high + ")" +
                why;
            }
            if (ty.k === "int") return code;
            if (unsigned(ty)) {
              return "(call $%rt.fit " + code + " (i64.const 0) " + max + why;
            }
            if (
              from.k !== "int" && from.k !== "float" && from.k !== "float32"
            ) {
              const [l, h] = intRange(from);
              if (l >= low && h <= high) return code;
            }
            return "(call $%rt.fit " + code + " (i64.const " + low +
              ") (i64.const " + high + ")" + why;
          }
          if (e.conv === "Float64" || e.conv === "Float32") {
            // core.tsugi answers with the bits of the number: `compose`
            // of a sign, an exponent and a significand, and `parse` of
            // text. The names of the Float32 ones end in 32.
            const single = e.conv === "Float32";
            const source = typeOf(e.args[0]);
            const from = source.k;
            const of = (name: string) =>
              "(call " +
              fnRef("core." + name + (single ? "32" : ""), [], e.pos) +
              " " + e.args.map(expr).join(" ") + ")";
            const bits = (code: string) =>
              single
                ? "(f32.reinterpret_i32 (i32.wrap_i64 " + code + "))"
                : "(f64.reinterpret_i64 " + code + ")";
            if (e.args.length === 3) return bits(of("compose"));
            if (isBytes(source)) return bits(of("parse"));
            const f = single ? "f32" : "f64";
            const how = from === "sized" && source.bits === 64
              ? f + ".convert_i64_u"
              : from === "int" || from === "sized"
              ? f + ".convert_i64_s"
              : single
              ? "f32.demote_f64"
              : "f64.promote_f32";
            return "(" + how + " " + expr(e.args[0]) + ")";
          }
          return "(struct.new " + ctorStruct(ty, e.ctor!) + " " +
            (cow(ty) ? "(i32.const 0) " : "") + e.args.map(owned).join(" ") +
            ")";
        case "record": {
          // The checker has put the values in the order declared.
          const fields = recordFields(ty);
          const out: string[] = [];
          const temps = new Map<string, string>();
          for (const init of e.fields) {
            const t = fields.find((f) => f.name === init.name)!.ty;
            const tmp = temp(t);
            temps.set(init.name, get(tmp, t));
            out.push("(local.set " + tmp + " " + owned(init.value) + ")");
          }
          const h = heapType(ty);
          return "(block (result (ref " + h + ")) " + out.join(" ") +
            " (struct.new " + h +
            fields.map((f) => " " + temps.get(f.name)!).join("") +
            (cow(ty) ? " (i32.const 0)" : "") + "))";
        }
        case "field": {
          if (e.global !== undefined) return globalGet(e.global, ty, e.pos);
          if (e.fn !== undefined) {
            const targs = e.targs!.map((t) => subst(t, w.env));
            return fnValue(e.fn, targs, e.pos);
          }
          if (e.name === "%some") {
            const of = e.e;
            const from = typeOf(of);
            if (of.k === "index" && isMap(typeOf(of.e))) {
              // Read where it is, and not by an optional made of it.
              const mt = typeOf(of.e) as Type & { k: "adt" };
              const m = temp(mt);
              const [code, after] = given([of.e, of.i], 0, "%get");
              return followed(
                ty,
                read(
                  "(call " + helper({ k: "array", elem: mt.args[1] }, "get") +
                    " (struct.get " + heapType(mt) + " " +
                    fieldIndex(mt, "_allValues") + " (local.tee " + m + " " +
                    code + ")) " + entry(mt, get(m, mt), of.i, e.namePos) +
                    at(e.namePos) + ")",
                ),
                after,
              );
            }
            return read(
              "(struct.get " + heapType(from) + ".some " + firstValue(from) +
                " (call " + helper(from, "sure") + " " + expr(of) +
                at(e.namePos) + "))",
            );
          }
          const t = typeOf(e.e);
          if (t.k === "vec") {
            return laneOut(t.shape, Number(e.name.slice(1)), expr(e.e));
          }
          return read(
            "(struct.get " + heapType(t) + " " + fieldIndex(t, e.name) +
              " " + expr(e.e) + ")",
          );
        }
        case "array":
          if (e.elems.length > LONG && !e.elems.every(plain)) {
            return filled(ty, e.elems);
          }
          return "(struct.new " + heapType(ty) + " (array.new_fixed " +
            dataType(ty) + " " + e.elems.length +
            e.elems.map((x) =>
              " " + storeElem((ty as Type & { k: "array" }).elem, owned(x))
            ).join("") + ") (i32.const " +
            e.elems.length + ")" + newEnd(ty) + ")";
        case "map":
          throw new Error("the checker replaces a map literal");
        case "index": {
          const t = typeOf(e.e);
          const [from, after] = given([e.e, e.i], 0, "%get");
          if (t.k === "adt") {
            return followed(
              ty,
              "(call " + fnRef("core.mapGet", t.args, e.pos) + " " + from +
                " " + expr(e.i) + ")",
              after,
            );
          }
          const found = element(t, from, expr(e.i), e.pos, notBelow(e.i));
          return followed(ty, read(found), after);
        }
        case "unary":
          if (e.op === "+") return expr(e.e);
          if (e.op === "-" && ty.k === "float") {
            return "(f64.neg " + expr(e.e) + ")";
          }
          if (e.op === "-" && ty.k === "float32") {
            return "(f32.neg " + expr(e.e) + ")";
          }
          if (e.op === "-" && ty.k === "vec") {
            return "(" + ty.shape + ".neg " + expr(e.e) + ")";
          }
          if (e.op === "~" && ty.k === "vec") {
            return "(v128.not " + expr(e.e) + ")";
          }
          if (e.op === "-") {
            const [low] = intRange(ty);
            // `-x` of an Int64 is `0 - x`, checked where it is worked out.
            return low === -(1n << 63n)
              ? checkedHere("-", "(i64.const 0)", expr(e.e), at(e.pos))
              : fitted(
                ty,
                "(i64.sub (i64.const 0) " + expr(e.e) + ")",
                at(e.pos),
              );
          }
          if (e.op === "~") {
            return wrapped(ty, "(i64.xor " + expr(e.e) + " (i64.const -1))");
          }
          return "(i32.eqz " + expr(e.e) + ")";
        case "binary": {
          const test = choiceTest(e.op, e.l, e.r);
          if (test !== undefined) return test;
          if (e.op === "&&") {
            return "(if (result i32) " + expr(e.l) + " (then " + expr(e.r) +
              ") (else (i32.const 0)))";
          }
          if (e.op === "||") {
            return "(if (result i32) " + expr(e.l) +
              " (then (i32.const 1)) (else " + expr(e.r) + "))";
          }
          const [l, after] = given([e.l, e.r], 0, "%" + e.op);
          const [r, last] = given([e.l, e.r], 1, "%" + e.op);
          return followed(ty, joined(e, ty, l, r), after + last);
        }
        case "if": {
          const els = e.else === undefined
            ? ""
            : " (else " + body(e.else) + ")";
          return "(if" + result(ty) + " " + expr(e.cond) + " (then " +
            body(e.then) + ")" + els + ")";
        }
        case "match": {
          const scrutTy = typeOf(e.scrut);
          const inMap = askedOfMap(e, ty);
          if (inMap !== undefined) return inMap;
          const scrut = temp(scrutTy);
          const end = label("end");
          const out: string[] = [
            "(local.set " + scrut + " " + expr(e.scrut) + ")",
          ];
          for (const arm of e.arms) {
            const next = label("next");
            const test = pattern(arm.pat, scrut, scrutTy, next).join(" ") +
              (arm.guard === undefined
                ? ""
                : " (br_if " + next + " (i32.eqz " + expr(arm.guard) + "))");
            const value = ty.k === "unit"
              ? body(arm.body) + " (br " + end + ")"
              : "(br " + end + " " + expr(arm.body) + ")";
            out.push("(block " + next + " " + test + " " + value + ")");
          }
          // The checker proved the arms exhaustive.
          out.push("(unreachable)");
          return "(block " + end + result(ty) + " " + out.join(" ") + ")";
        }
        case "fits": {
          const t = typeOf(e.e);
          const of = temp(t);
          const yes = label("yes");
          const no = label("no");
          return "(block " + yes + " (result i32) (block " + no +
            " (local.set " + of + " " + expr(e.e) + ") " +
            pattern(e.pat, of, t, no).join(" ") + " (br " + yes +
            " (i32.const 1))) (i32.const 0))";
        }
        case "block": {
          if (e.stmts.length === 0 && e.tail !== undefined) return expr(e.tail);
          return "(block" + result(ty) + " " + body(e) + ")";
        }
        case "while": {
          const brk = label("break");
          const cont = label("continue");
          // The Arrays the loop only indexes are made ones that nothing
          // else holds once, before it, rather than at each `a[i] = v`.
          // So are the elements whose fields it changes, at an index that
          // it does not change, if the index is in range.
          const own = indexedOnly(e);
          let before = "";
          for (const o of own.arrays) {
            if (o.local !== undefined) {
              before += "(local.set $" + o.local + " " +
                uniqueHere(o.t, readLocal(o.local, o.t)) + ") ";
            } else {
              const g = "(global.get $" + o.global + ")";
              before += "(if (i32.eqz (ref.is_null " + g +
                ")) (then (global.set $" + o.global + " " +
                uniqueHere(o.t, "(ref.as_non_null " + g + ")") + "))) ";
            }
          }
          for (const x of own.elems) {
            const o = x.own;
            const arr = o.local !== undefined
              ? readLocal(o.local, o.t)
              : "(ref.as_non_null (global.get $" + o.global + "))";
            const k = expr(x.i);
            const made = "(if (i64.lt_u " + k + " (i64.extend_i32_u " +
              "(struct.get " + heapType(o.t) + " 1 " + arr + "))) (then " +
              "(drop (call " + helper(o.t, "uniqueAt") + " " + arr + " " + k +
              " (i32.const 0)))))";
            before += o.local !== undefined ? made + " " : "(if (i32.eqz " +
              "(ref.is_null (global.get $" + o.global + "))) (then " + made +
              ")) ";
          }
          for (const o of own.arrays) ownArrays.add(o.key);
          for (const x of own.elems) ownElems.add(x.key);
          loops.push({ brk, cont, name: e.label });
          const inner = body(e.body);
          loops.pop();
          const cond = expr(e.cond);
          for (const o of own.arrays) ownArrays.delete(o.key);
          for (const x of own.elems) ownElems.delete(x.key);
          const code = (before === "" ? "" : "(block " + before) + "(block " +
            brk + " (loop " + cont + " (br_if " + brk + " (i32.eqz " + cond +
            ")) " + inner + " (br " + cont + ")))" + (before === "" ? "" : ")");
          // A `while true` that is never left is whatever is wanted of it.
          return ty.k === "unit"
            ? code
            : "(block" + result(ty) + " " + code + " (unreachable))";
        }
        case "break":
          return "(br " + loop(e.label).brk + ")";
        case "continue":
          return "(br " + loop(e.label).cont + ")";
        case "return":
          return e.value === undefined
            ? parting() === ""
              ? "(return)"
              : "(block" + parting() + " (return))"
            : "(return " + followed(w.ret, returned(e.value), parting()) +
              ")";
        case "assign": {
          const target = e.target;
          const more = appended(target, e.value);
          if (more !== undefined) return more;
          if (!e.moved) return store(target, e.value, owned(e.value));
          // A value put back after a call that was given it, `moved`, is
          // there already if the call changed it where it was. Else it is
          // held only here again, unless something is changing it.
          const t = typeOf(e.value);
          if (!cow(t)) return store(target, e.value, value(e.value));
          const now = expr({ ...target, ty: e.value.ty } as Expr);
          const there = "(ref.eq " + value(e.value) + " " + now + ")";
          const back = "(call " + cowHelper(t, "lend") + " " +
            value(e.value) + ")";
          return "(if " + there + " (then) (else " +
            store(target, e.value, back) + "))";
        }
      }
    }

    // Puts `stored`, the code of `given`, in the place `target`.
    function store(target: Expr, given: Expr, stored: string): string {
      if (target.k === "field" && target.name === "%some") {
        const t = typeOf(given);
        const was = temp(t);
        // What was there is read first: there has to be something.
        const put = (code: string) =>
          change(
            target,
            (old) =>
              "(block (result " + valType(t) + ") (local.set " + was + " " +
              old + ") " + code + ")",
          );
        if (!early(target, [given])) return put(stored);
        const v = temp(t);
        return "(block (local.set " + v + " " + stored + ") " +
          put(get(v, t)) + ")";
      }
      if (target.k === "index") {
        const t = typeOf(target.e);
        if (t.k === "adt") {
          throw new Error("the checker replaces `m[k] = v`");
        }
        if (early(target.e, [given])) {
          const i = temp({ k: "int" });
          const v = temp(typeOf(given));
          return "(block (local.set " + i + " " + expr(target.i) +
            ") (local.set " + v + " " + stored + ") " +
            putElement(
              t,
              mutable(target.e),
              "(local.get " + i + ")",
              get(v, typeOf(given)),
              target.pos,
              notBelow(target.i),
            ) + ")";
        }
        return putElement(
          t,
          mutable(target.e),
          expr(target.i),
          stored,
          target.pos,
          notBelow(target.i),
        );
      }
      if (
        (target.k === "var" || target.k === "field") &&
        target.global !== undefined
      ) {
        const g = target.global;
        return "(global.set $" + g + " " + stored + ")";
      }
      if (target.k === "field") {
        const t = typeOf(target.e);
        const set = "(struct.set " + heapType(t) + " " +
          fieldIndex(t, target.name) + " ";
        if (early(target.e, [given])) {
          const v = temp(typeOf(given));
          return "(block (local.set " + v + " " + stored + ") " + set +
            mutable(target.e) + " " + get(v, typeOf(given)) + "))";
        }
        return set + mutable(target.e) + " " + stored + ")";
      }
      if (target.k !== "var") throw new Error("bad assignment target");
      if (target.local === (w.self ?? w.outer)) {
        // `self` stays the value the caller has, and is given what
        // the copy a call changed holds.
        const t = typeOf(given);
        if (!cow(t)) return "";
        const h = heapType(t);
        const v = temp(t);
        const own = temp(t);
        // Of an array all but the flag: what holds its elements, how many
        // they are and, if it may be shifted, where they start.
        const fields = t.k !== "array"
          ? recordFields(t).map((_, i) => i)
          : moves(t)
          ? [0, 1, 3]
          : [0, 1];
        let code = "(local.set " + v + " (call " + cowHelper(t, "unique") +
          " " + value(given) + ")) (local.set " + own + " " +
          mutable({ ...target, ty: given.ty } as Expr) +
          ")";
        for (const i of fields) {
          code += " (struct.set " + h + " " + i + " " +
            get(own, t) + " (struct.get " + h + " " + i +
            " " + get(v, t) + "))";
        }
        return "(block " + code + ")";
      }
      if (w.boxed.has(target.local!)) {
        return "(struct.set " + boxType(typeOf(given)) +
          " 0 (local.get $" +
          target.local! + ") " + stored + ")";
      }
      return "(local.set $" + target.local! + " " + stored + ")";
    }

    // The two that `e` joins with `++`, if it joins two arrays or Texts.
    function joins(e: Expr): [Expr, Expr] | undefined {
      if (e.k === "binary" && e.op === "++" && typeOf(e).k === "array") {
        return [e.l, e.r];
      }
      return e.k === "call" && e.direct === "core.Text::concat"
        ? [e.args[0], e.args[1]]
        : undefined;
    }

    // Whether `a` and `b` are the one place, whatever `x` does that is
    // worked out between them: a variable, or a field or an element of one,
    // at a number written out or a variable that `x` does not change.
    function samePlace(a: Expr, b: Expr, x: Expr): boolean {
      if (
        a.k !== "int" && (a.k === "var" || a.k === "field") &&
        a.global !== undefined
      ) return (b.k === "var" || b.k === "field") && b.global === a.global;
      if (a.k === "var") {
        return b.k === "var" && b.global === undefined && b.fn === undefined &&
          a.local !== undefined && a.local === b.local && !asked(a);
      }
      if (a.k === "field") {
        return b.k === "field" && a.name === b.name && a.name !== "%some" &&
          a.fn === undefined && b.fn === undefined && !a.follow &&
          samePlace(a.e, b.e, x);
      }
      if (a.k !== "index" || b.k !== "index") return false;
      const [i, j] = [a.i, b.i];
      return typeOf(a.e).k === "array" && samePlace(a.e, b.e, x) &&
        (i.k === "int"
          ? j.k === "int" && i.text === j.text
          : i.k === "var" && i.global === undefined &&
            i.local !== undefined && !w.boxed.has(i.local) &&
            samePlace(i, j, x) && quiet(x, () => false));
    }

    // `target = target ++ x`: what is in `x` is put at the end of the array
    // that is there, made its own if something else holds it too. Where
    // working out `x` may do anything, the array is lent meanwhile, so that
    // what changes the target changes a copy; then the two are joined anew.
    // A Text is what its Bytes are: it is lent, and they are what is added
    // to. `target ++ x ++ y` is `target ++ (x ++ y)`.
    function appended(target: Expr, value: Expr): string | undefined {
      let both = joins(value);
      if (both === undefined) return undefined;
      let r = both[1];
      const after: Expr[] = [];
      for (let l = joins(both[0]); l !== undefined; l = joins(both[0])) {
        after.unshift(r);
        both = l;
        r = l[1];
      }
      for (const x of after) {
        r = value.k === "binary"
          ? { ...value, l: r, r: x }
          : { ...value, args: [r, x] } as Expr;
      }
      const l = both[0];
      if (!samePlace(target, l, r)) return undefined;
      if (l.k === "var" && l.local !== undefined && l.local === w.self) {
        return undefined;
      }
      const text = value.k === "call";
      const t = typeOf(value);
      const g = target.k === "var" || target.k === "field"
        ? target.global
        : undefined;
      const append = helper(text ? BYTES : t, "append");
      const place: Expr = g === undefined ? l : { ...l, k: "var" } as Expr;
      const held = (e: Expr): Expr =>
        !text ? e : {
          k: "field",
          pos: e.pos,
          e,
          name: "_bytes",
          namePos: e.pos,
          ty: BYTES,
        };
      if (quiet(r)) {
        return "(call " + append + " " + mutable(held(place)) + " " +
          expr(held(r)) + at(value.pos) + ")";
      }
      const b = temp(t);
      const x = temp(t);
      const concat = text
        ? fnRef("core.Text::concat", [], value.pos)
        : helper(t, "concat");
      const joined = "(call " + concat + " " + get(b, t) + " " + get(x, t) +
        (text ? noted(concat, value.pos) : at(value.pos)) + ")";
      // Else what is there now is let go.
      let put: string;
      if (g !== undefined) {
        put = "(global.set $" + g + " " + joined + ")";
      } else if (place.k !== "var") {
        const kept: Expr = {
          k: "var",
          pos: value.pos,
          name: "",
          local: x.slice(1),
          ty: t,
        };
        put = "(local.set " + x + " " + joined + ") " +
          store(place, kept, expr(kept));
      } else {
        put = w.boxed.has(place.local!)
          ? "(struct.set " + boxType(t) + " 0 (local.get $" + place.local! +
            ") " + joined + ")"
          : "(local.set $" + place.local! + " " + joined + ")";
      }
      const more = text
        ? "(struct.get " + heapType(t) + " " + fieldIndex(t, "_bytes") + " " +
          get(x, t) + ")"
        : get(x, t);
      return "(block (local.set " + b + " " + expr(place) + ")" +
        mark(b, t, "add", 65536) + " (local.set " + x + " " + expr(r) +
        ")" + mark(b, t, "sub", 65536) + " (if (ref.eq " + get(b, t) + " " +
        expr(place) + ") (then (call " + append + " " +
        mutable(held(place)) + " " + more + at(value.pos) + ")) (else " +
        put + ")))";
    }

    // A sequence of instructions for `e`, for places that allow a sequence.
    // `last` gives the code of what it ends in.
    function body(e: Expr, last: (e: Expr) => string = expr): string {
      if (e.k !== "block") return last(e);
      const out: string[] = [];
      // The element whose field the statement before changed, which
      // `a[k].f = v` here, of the same, changes without asking again.
      let changed: string | undefined;
      // What is to follow a call that is given places, and the variables
      // that hold them, which a closure may be left with.
      let after = "";
      const left: { local: string; ty: Type }[] = [];
      const places = apart.length;
      for (const s of e.stmts) {
        const now = s.k === "expr" ? fieldOfElement(s.e) : undefined;
        const again = now !== undefined && now === changed &&
          !ownElems.has(now);
        changed = now;
        if (again) ownElems.add(now);
        if (s.k === "let" && s.global !== undefined) {
          // A top-level variable made after an `await`.
          out.push(
            "(global.set $" + s.global + " " + owned(s.init) + ")",
          );
        } else if (s.k === "let") {
          // A copy given to a parameter declared `var`, `unique`, is the
          // value of its place made its own, as that is put back after.
          let init: string;
          if (s.unique && cow(typeOf(s.init))) {
            const [mine, before, then] = watching(s.init);
            init = mine + before;
            after += then;
            apart.push(s.init);
            if (keeps.leaves(e, s.local!)) {
              left.push({ local: s.local!, ty: typeOf(s.init) });
            }
          } else {
            init = s.unique ? mutable(s.init) : owned(s.init);
          }
          noteAbove(s);
          out.push(bindLocal(s.local!, typeOf(s.init), init));
        } else if (typeOf(s.e).k === "unit") {
          out.push(expr(s.e));
        } else {
          out.push("(drop " + expr(s.e) + ")");
        }
        if (again) ownElems.delete(now!);
      }
      apart.length = places;
      if (after !== "") out.push(after.slice(1));
      const own = left.map(({ local, ty }) => {
        const v = temp(ty);
        out.push("(local.set " + v + " " + readLocal(local, ty) + ")");
        return v;
      });
      left.forEach(({ local, ty }, i) =>
        out.push(
          "(struct.set " + boxType(ty) + " 0 (local.get $" + local +
            ") (call " + cowHelper(ty, "part") + " " + get(own[i], ty) + "))",
        )
      );
      left.forEach(({ ty }, i) =>
        out.push(
          "(drop (call " + cowHelper(ty, "keep") + " " +
            get(own[i], ty) + "))",
        )
      );
      if (e.tail !== undefined) out.push(last(e.tail));
      return out.join(" ");
    }

    // `code`, a value of `t` that something else holds too, flagged as
    // such: what a pattern binds is held by the value matched as well.
    function shared(t: Type, code: string): string {
      return cow(t)
        ? "(call " + cowHelper(t, "share") + " " + code + ")"
        : code;
    }

    // `code`, a `t`, as an `Any` keeps it: a reference as the host's, and
    // a number or anything else in a box first. What it holds is held
    // twice from then on, unless it is only `lent`.
    function hold(t: Type, code: string, lent = false): string {
      t = opened(t);
      const ref = isRef(t) && !isHost(t)
        ? lent ? code : shared(t, code)
        : "(struct.new " + boxType(t) + " " + code + ")";
      return "(extern.convert_any " + ref + ")";
    }
    // What `hold` made of a `t`, as that again.
    function unhold(t: Type, code: string, lent = false): string {
      t = opened(t);
      const any = "(any.convert_extern " + code + ")";
      if (isRef(t) && !isHost(t)) {
        const is = "(ref.cast (ref " + heapType(t) + ") " + any + ")";
        return lent ? is : shared(t, is);
      }
      const box = boxType(t);
      return "(struct.get " + box + " 0 (ref.cast (ref " + box + ") " + any +
        "))";
    }

    // `m[k]?.b`, where `m` is a map: what it holds is read where it is, and
    // not by an optional made of it.
    function askedOfMap(
      e: Expr & { k: "match" },
      ty: Type,
    ): string | undefined {
      const p = e.arms[0].pat;
      const from = e.scrut;
      if (
        e.arms.length !== 2 || e.arms[1].pat.k !== "wild" ||
        e.arms[0].guard !== undefined || p.k !== "ctor" ||
        p.args.length !== 1 || from.k !== "index" ||
        !isMap(typeOf(from.e))
      ) return undefined;
      const sub = p.args[0];
      const bound = sub.k === "bind" && sub.name === "%maybe";
      if (!bound && sub.k !== "wild") return undefined;
      const mt = typeOf(from.e) as Type & { k: "adt" };
      const m = temp(mt);
      const i = temp({ k: "int" });
      const [code, after] = given([from.e, from.i], 0, "%get");
      const target = fnRef("core.mapFind", mt.args, e.pos);
      const values: Type = { k: "array", elem: mt.args[1] };
      const value = "(call " + helper(values, "get") + " (struct.get " +
        heapType(mt) + " " + fieldIndex(mt, "_allValues") + " " + get(m, mt) +
        ") (local.get " + i + ")" + at(e.pos) + ")";
      const find = "(local.set " + i + " (call " + target +
        " (ref.as_non_null" +
        " (local.tee " + m + " " + code + ")) " + owned(from.i) +
        noted(target, e.pos) + "))" + after;
      const some =
        (bound ? bindLocal(sub.local!, mt.args[1], value) + " " : "") +
        body(e.arms[0].body);
      // Where it is a statement there is nothing to do without a value.
      const none = body(e.arms[1].body);
      return "(block" + result(ty) + " " + find + " (if" + result(ty) +
        " (i64.ge_s (local.get " + i + ") (i64.const 0)) (then " + some +
        ")" + (none === "" ? "" : " (else " + none + ")") + "))";
    }

    // Instructions that fall through with `p`'s variables bound if the value
    // in local `v` (of concrete type `t`) matches, and branch to `next`
    // otherwise.
    function pattern(p: Pattern, v: string, t: Type, next: string): string[] {
      switch (p.k) {
        case "wild":
          return [];
        case "bind":
          return [bindLocal(p.local!, t, shared(t, get(v, t)))];
        case "int":
          return [
            "(br_if " + next + " (i64.ne " + get(v, t) + " (i64.const " +
            p.text + ")))",
          ];
        case "big":
          return [
            "(br_if " + next + " (i32.eqz " +
            identical(t, get(v, t), expr(p.value), p.pos) + "))",
          ];
        case "str":
          return [
            "(br_if " + next + " (i32.eqz (call " + helper(t, "eq") + " " +
            get(v, t) + " " + bytesOnce(p.value) + ")))",
          ];
        case "range": {
          // A UInt64 is ordered as one; the rest are numbers an Int64 holds.
          const s = t.k === "sized" && t.bits === 64 ? "_u" : "_s";
          const out: string[] = [];
          if (p.lo !== undefined) {
            out.push(
              "(br_if " + next + " (i64.lt" + s + " " + get(v, t) +
                " (i64.const " + p.lo + ")))",
            );
          }
          if (p.hi !== undefined) {
            out.push(
              "(br_if " + next + " (i64." + (p.closed ? "gt" : "ge") + s +
                " " + get(v, t) + " (i64.const " + p.hi + ")))",
            );
          }
          return out;
        }
        case "float": {
          // A `nan` fits none: it is not equal to it, below it or above.
          const op = t.k === "float32" ? "f32." : "f64.";
          const tests = !p.text.includes("..")
            ? [["eq", p.lo] as const]
            : [["ge", p.lo] as const, [p.closed ? "le" : "lt", p.hi] as const];
          return tests.flatMap(([test, end]) =>
            end === undefined ? [] : [
              "(br_if " + next + " (i32.eqz (" + op + test + " " + get(v, t) +
              " " + expr(end) + ")))",
            ]
          );
        }
        case "bool":
          return [
            "(br_if " + next + " (i32.ne " + get(v, t) + " (i32.const " +
            (p.value ? 1 : 0) + ")))",
          ];
        case "or": {
          // The first that fits goes on; the last, if it does not, is what
          // says so. The locals of the names are the same in each.
          const found = label("found");
          const from = locals.length;
          const out = p.args.map((a, n) => {
            const last = n === p.args.length - 1;
            const on = last ? next : label("next");
            const made = locals.length;
            const test = pattern(a, v, t, on).join(" ");
            const before = locals.slice(from, made);
            const fresh = locals.slice(made).filter((l) => !before.includes(l));
            locals.splice(made, locals.length, ...fresh);
            return last
              ? test
              : "(block " + on + " " + test + " (br " + found + "))";
          });
          return ["(block " + found + " " + out.join(" ") + ")"];
        }
        case "record":
          throw new Error("a struct's pattern is not checked");
        case "tuple": {
          // Each member that is looked at goes to a local of its own, and
          // so does each field of a struct.
          const fields = recordFields(t);
          const out: string[] = [];
          for (let i = 0; i < p.args.length; i++) {
            const sub = p.args[i];
            if (sub.k === "wild") continue;
            const tmp = temp(fields[i].ty);
            out.push(
              "(local.set " + tmp + " (struct.get " + heapType(t) + " " + i +
                " " + get(v, t) + "))",
            );
            out.push(...pattern(sub, tmp, fields[i].ty, next));
          }
          return out;
        }
        case "ctor": {
          const fields = fieldTypes(t, p.ctor!);
          const struct = ctorStruct(t, p.ctor!);
          const first = firstValue(t);
          const out = [
            "(br_if " + next + " (i32.eqz (ref.test (ref " + struct + ") " +
            get(v, t) + ")))",
          ];
          for (let i = 0; i < p.args.length; i++) {
            const sub = p.args[i];
            if (sub.k === "wild") continue;
            const field = "(struct.get " + struct + " " + (first + i) +
              " (ref.cast (ref " + struct + ") " + get(v, t) + "))";
            if (sub.k === "bind") {
              // What `a?.b` asks is asked of it where it is.
              const value = sub.name === "%maybe"
                ? field
                : shared(fields[i], field);
              out.push(bindLocal(sub.local!, fields[i], value));
            } else {
              const tmp = temp(fields[i]);
              out.push("(local.set " + tmp + " " + field + ")");
              out.push(...pattern(sub, tmp, fields[i], next));
            }
          }
          return out;
        }
      }
    }

    let header = "(func " + w.name;
    const prologue: string[] = [];
    if (w.closure !== undefined) {
      const c = w.closure;
      header += " (type " + c.fnType + ".code) (param $%clo (ref " + c.fnType +
        "))";
      // Captured values keep the local names they have outside the lambda.
      for (let i = 0; i < c.captures.length; i++) {
        const cap = c.captures[i];
        const kept = w.boxed.has(cap.local)
          ? "(ref null " + boxType(cap.ty) + ")"
          : localType(cap.ty);
        locals.push("(local $" + cap.local + " " + kept + ")");
        prologue.push(
          "(local.set $" + cap.local + " (struct.get " + c.struct + " " +
            (i + 1) + " (ref.cast (ref " + c.struct +
            ") (local.get $%clo))))",
        );
      }
    }
    if (w.closure?.self !== undefined) {
      const c = w.closure;
      locals.push("(local $" + c.self + " (ref null " + c.fnType + "))");
      prologue.push("(local.set $" + c.self + " (local.get $%clo))");
    }
    for (const p of w.params) {
      if (p.inout) {
        // The caller's variable, in its box.
        header += " (param $" + p.local + " (ref " + boxType(p.ty) + "))";
      } else if (w.boxed.has(p.local)) {
        // The argument comes in as itself, and goes into a box.
        header += " (param $" + p.local + "%arg " + valType(p.ty) + ")";
        prologue.push(
          bindLocal(p.local, p.ty, "(local.get $" + p.local + "%arg)"),
        );
      } else {
        header += " (param $" + p.local + " " + valType(p.ty) + ")";
      }
    }
    if (lent !== undefined) {
      const t = w.params[0].ty;
      locals.push("(local " + boxOfSelf + " (ref null " + boxType(t) + "))");
      prologue.push(
        "(local.set " + boxOfSelf + " (struct.new " + boxType(t) + " " +
          get("$" + lent, t) + "))",
      );
    }
    header += result(w.ret);
    // What the function ends in is what it returns.
    const code = followed(
      w.ret,
      cow(w.ret) ? body(w.body, returned) : body(w.body),
      parting(),
    );
    return "  " + header + "\n    " +
      [...locals, ...prologue, code].join("\n    ") + ")";
  }

  // Top-level variables are wasm globals, each set once by `_start`, in
  // order, before it calls `main`. One of core's is set only if something
  // reads it: to make its value does nothing else.
  const globals: string[] = [];
  const sets: [string, string][] = [];
  const made = new Map<string, string>();
  for (const g of program.globals) {
    // A statement at the top of the file is run, and leaves nothing.
    if (g.stmt) {
      sets.push(["", " (call " + fnRef(g.name + "%init", [], g.pos) + ")"]);
      continue;
    }
    const t = g.ty!;
    const zero = wide(t)
      ? "(i64.const 0)"
      : t.k === "float"
      ? "(f64.const 0)"
      : t.k === "float32"
      ? "(f32.const 0)"
      : t.k === "vec"
      ? "(v128.const i64x2 0 0)"
      : t.k === "bool"
      ? "(i32.const 0)"
      : "(ref.null " + heapType(t) + ")";
    globals.push(
      "  (global $" + g.name + " (mut " + localType(t) + ") " + zero + ")",
    );
    // One made after an `await` is set by the statement that waits.
    if (g.late) continue;
    const set = " (global.set $" + g.name + " (call " +
      fnRef(g.name + "%init", [], g.pos) + "))";
    const own = g.mod.name === "core" || g.mod.library === true;
    if (own) made.set("$" + g.name, set);
    sets.push([own ? "$" + g.name : "", set]);
  }

  // Emitting code may append to any of the work lists.
  // A file with statements at its top is its own program. One without
  // them runs its `main`, if it has one.
  const runsMain = info.fns.has("main") && !program.lib &&
    !program.globals.some((g) => g.stmt);
  if (runsMain) fnRef("main", [], { line: 1, col: 1 });
  // What a library built with `--js` gives JavaScript for `code`, a `t`: the
  // type it is to WebAssembly, and how it is made.
  const gives = (t: Type, code: string, pos: Pos): [string, string] => {
    const name = typeHead(t)!.replace("core.", "");
    if (name === "JSValue") {
      return [" (result (ref null extern))", "(call $%rt.jsOut " + code + ")"];
    }
    if (name !== "Promise") {
      const by = fnRef("core.jsFrom" + name, [], pos);
      return [" (result (ref extern))", "(call " + by + " " + code + ")"];
    }
    const of = t.k === "adt" ? t.args[0] : t;
    const made = of.k === "unit"
      ? "(call " + fnRef("core.jsDone", [], pos) + " " + code + ")"
      : "(call " + fnRef("core.jsPromised", [of], pos) + " " + code + " " +
        fnValue(
          "core.jsFrom" + typeHead(of)!.replace("core.", ""),
          [],
          pos,
        ) + ")";
    return [" (result (ref extern))", made];
  };
  // Whether a `t` is to JavaScript what it is to WebAssembly.
  const direct = (t: Type) =>
    t.k === "float" || t.k === "float32" || t.k === "int";
  // A library's functions, as JavaScript calls them: an integer of less than
  // 64 bits is a number there, and has to be one of its type. In a library
  // built with `--js` all but a float is a value of the host's, as what comes
  // back from a JavaScript module is, and a parameter with a default value is
  // followed by whether it was given: glue.ts says so.
  const given = givenOut(program).map((f) => {
    const sig = info.fns.get(f.name)!;
    let head = '(func (export "' + f.short + '")';
    // What is given for each parameter is kept for the defaults after it.
    let locals = "";
    let call = "(call " + fnRef(f.name, [], f.pos);
    for (const [i, t] of sig.params.entries()) {
      const x = "(local.get $" + i + ")";
      const small = t.k === "sized" && t.bits < 64;
      const value = program.js === true && t.k !== "float" &&
        t.k !== "float32";
      head += " (param $" + i + " " +
        (value ? "(ref null extern)" : small ? "f64" : valType(t)) + ")";
      let arg: string;
      if (value) {
        js = true;
        const name = typeHead(t)!.replace("core.", "");
        arg = "(call " + fnRef("core.jsTo" + name, [], f.pos) +
          " (call $%rt.jsValue " + x + "))";
      } else if (small) {
        const [low, high] = intRange(t);
        const why = "`" + (sig.names?.[i] ?? "p" + i) +
          "` takes a whole number from " +
          low + " to " + high;
        const file = placeIn(files, f.pos.file!);
        arg = "(call $%rt.given " + x + " (f64.const " + low +
          ") (f64.const " + high + ") (i32.const " + text(why) +
          ") (i32.const " + (f.pos.line * 1024 + file) + "))";
      } else {
        arg = t.k === "bool" ? "(i32.ne " + x + " (i32.const 0))" : x;
      }
      const other = f.params[i].default;
      if (program.js === true && other !== undefined) {
        head += " (param $" + i + "? i32)";
        const uses = info.fns.get(other)!.names!.map((u) =>
          " (local.get $" +
          (u[0] === "$" ? u.slice(1) : sig.names!.indexOf(u)) + "=)"
        ).join("");
        arg = "(if (result " + valType(t) + ") (local.get $" + i +
          "?) (then " + arg + ") (else (call " + fnRef(other, [], f.pos) +
          uses + ")))";
      }
      if (
        program.js === true && f.params.some((p) =>
          p.default !== undefined &&
          info.fns.get(p.default)!.names!.some((u) =>
            u === (f.params[i].place ?? f.params[i].name)
          )
        )
      ) {
        locals += " (local $" + i + "= " + valType(t) + ")";
        arg = "(local.tee $" + i + "= " + arg + ")";
      }
      call += " " + arg;
    }
    call += ")";
    if (sig.ret.k === "sized" && sig.ret.bits < 64) {
      return "\n  " + head + " (result f64)" + locals + " (f64.convert_i64_s " +
        call + "))";
    }
    if (program.js === true && sig.ret.k !== "unit" && !direct(sig.ret)) {
      js = true;
      const [type, made] = gives(sig.ret, call, f.pos);
      return "\n  " + head + type + locals + " " + made + ")";
    }
    return "\n  " + head + result(sig.ret) + locals + " " + call + ")";
  }).join("");
  const fns: string[] = [];
  let emitted = 0;
  for (; emitted < work.length; emitted++) fns.push(emitCode(work[emitted]));
  // A program that can put a function off until later ends by running
  // what it has put off: core's `asyncRun`. One built for a JavaScript
  // engine leaves that to the engine, which calls what waits by its
  // number: core's `asyncCall`, which the module gives out.
  let last = "";
  let called = "";
  if (info.fns.has("core.asyncRun") && fnSeen.has("$core.asyncLater")) {
    last = " (call " + fnRef("core.asyncRun", [], { line: 1, col: 1 }) + ")";
    for (; emitted < work.length; emitted++) fns.push(emitCode(work[emitted]));
  }
  if (info.fns.has("core.asyncCall") && fnSeen.has("$core.asyncWait")) {
    called = '\n  (func (export "asyncCall") (param $id i64) (call ' +
      fnRef("core.asyncCall", [], { line: 1, col: 1 }) + " (local.get $id)))";
    for (; emitted < work.length; emitted++) fns.push(emitCode(work[emitted]));
  }

  // The types that others extend, a union and a function type, go first:
  // a type is written after the one it extends.
  const parents: string[] = [];
  const types: string[] = [];
  for (let i = 0; i < typeInstances.length; i++) {
    const t = opened(typeInstances[i]);
    const name = heapType(t);
    if (t.k === "adt" && info.adts.get(t.name)!.fields !== undefined) {
      const fields = recordFields(t)
        .map((f) => " (field (mut " + valType(f.ty) + "))").join("") +
        (cow(t) ? " (field (mut i32))" : "");
      types.push("(type " + name + " (struct" + fields + "))");
    } else if (t.k === "adt") {
      // The flag of an optional that has one is in `nil` too.
      const flag = cow(t) ? " (field (mut i32))" : "";
      const kept = cow(t) ? (f: Type) => "(mut " + valType(f) + ")" : valType;
      parents.push("(type " + name + " (sub (struct" + flag + ")))");
      for (const c of info.adts.get(t.name)!.ctors) {
        const fields = fieldTypes(t, c.name)
          .map((f) => " (field " + kept(f) + ")").join("");
        types.push(
          "(type " + name + "." + c.short + " (sub final " + name + " (struct" +
            flag + fields + ")))",
        );
      }
    } else if (t.k === "array") {
      types.push(
        ...(isBytes(t) ? [] : [
          "(type " + name + ".data (array (mut " + storeType(t.elem) + ")))",
        ]),
        "(type " + name + " (struct (field (mut (ref " + dataType(t) +
          "))) (field (mut i32)) (field (mut i32))" +
          (moves(t) ? " (field (mut i32))" : "") + "))",
      );
    } else if (t.k === "fn") {
      const params = passed(t).map((p) => " (param " + valType(p) + ")").join(
        "",
      );
      types.push(
        "(type " + name + ".code (func (param (ref " + name + "))" + params +
          result(t.ret) + "))",
      );
      parents.push(
        "(type " + name + " (sub (struct (field (ref " + name + ".code)))))",
      );
    }
  }
  types.unshift(...parents);
  types.push(...envTypes);

  const data = [...strings.values()].map((s) =>
    "  (data " + s.id + ' "' + s.data + '")'
  );
  const [textsData, textsFn] = table("$%rt.texts", texts);
  const [filesData, filesFn] = table("$%rt.files", files);
  // The tag that `raise` throws, if anything does.
  const tag = raises ? ["  (tag $%fail (param (ref $Bytes)))"] : [];
  const runtime = [
    ...forms(RUNTIME_FUNCS),
    ...forms(program.lib ? RUNTIME_LIB_FUNCS : RUNTIME_RUN_FUNCS),
  ];
  const before = [
    ...(js ? forms(RUNTIME_JS_IMPORTS) : []),
    ...uses,
    ...runtime,
    ...(js ? forms(RUNTIME_JS_FUNCS) : []),
    ...globals,
    ...constants,
    ...tag,
    ...data,
    textsData,
    filesData,
  ];
  const after = [
    textsFn,
    filesFn,
    ...fns,
    ...wrappers.values(),
    ...helpers.values(),
  ];
  const ends = (runsMain ? " (call $main)" : "") + last;

  // Only what the module gives out, `_start` or the functions of a library,
  // leads to is in it.
  const found = new Reached(
    [...types, ...before, ...after],
    called + given +
      sets.map(([name, set]) => name === "" ? set : "").join("") + ends,
    made,
  );
  const start = sets.map(([name, set]) =>
    name === "" || found.has(name) ? set : ""
  ).join("");
  const refs = funcRefs.filter((name) => found.has(name));
  const elem = refs.length === 0
    ? []
    : ["  (elem declare func " + refs.join(" ") + ")"];
  // All types share one recursion group so they can refer to each other.
  const typed = found.of(types);
  const rec = typed.length === 0
    ? ""
    : "\n  (rec\n    " + typed.join("\n    ") + ")";
  // A program is run by a host, which writes into its memory. A library
  // that asks nothing of one has a memory if it writes there itself, and
  // is ready as soon as it is made; else the host is there before it begins.
  const hosted = found.of(before).some((f) => f.startsWith("  (import "));
  const remembers = hosted || !program.lib ||
    found.of(runtime).some((form) => /\.(?:load|store)/.test(form)) ||
    found.has("$%rt.memGrow");
  const parts = [...found.of(before), ...elem, ...found.of(after)]
    .filter((form) => remembers || !form.startsWith("  (memory "));
  // A mistake at the top of a file is told of by who opens the library, and
  // the JavaScript file of one built with `--js` does that. It has nothing to
  // ask of a module that stops while it is being made.
  const told = program.js === true && start + ends !== "" &&
    found.has("$%rt.error");
  const first = !program.lib
    ? '\n  (func (export "_start")' + start + ends + ")"
    : hosted || told
    ? '\n  (func (export "_initialize")' + start + ends + ")"
    : start + ends === ""
    ? ""
    : "\n  (func $%start" + start + ends + ")\n  (start $%start)";
  return "(module" + RUNTIME_TYPES + rec + "\n" + parts.join("\n") +
    called + given + first + ")\n";
}
