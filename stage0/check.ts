// Name resolution and type checking. Annotates the AST in place: every
// expression gets `ty`, every binding gets a `local` name that is unique
// within its function, and every call gets the type arguments it was
// inferred to use.
//
// Type arguments are never written at use sites. Each use of a generic
// function or constructor gets fresh inference variables, which unification
// solves from the surrounding code; whatever is still unsolved at the end of
// a function is an error asking for an annotation.

import {
  type Arm,
  bare,
  bareNil,
  bigPattern,
  bind,
  BOOL,
  BYTE,
  BYTES,
  byteText,
  defaultsOf,
  endsNil,
  type Expr,
  fail,
  type FieldInit,
  FLOAT,
  FLOAT32,
  type FnDecl,
  givenOut,
  type GlobalDecl,
  HELD,
  heldBy,
  type ImplDecl,
  INT,
  INT_TYPES,
  intRange,
  isBytes,
  isInteger,
  isMaker,
  isSelfNamed,
  isTupleName,
  joinedOf,
  type Module,
  opened,
  type Param,
  type Pattern,
  type Pos,
  type Program,
  prune,
  qualify,
  rangeText,
  sameVars,
  selfNamed,
  setsName,
  showNamed,
  showType,
  sidesOf,
  type Stmt,
  subst,
  type Takes,
  takesOf,
  type TraitDecl,
  type TraitRef,
  type Type,
  type TypeDecl,
  type TypeExpr,
  typeHead,
  type TypeParam,
  UNIT,
  varsOf,
  VEC_SHAPES,
  vecCount,
  vecLane,
  vecName,
  vecNamed,
} from "./ast.ts";
import { TOP } from "./awaits.ts";
import {
  BUILTIN_INFIX,
  NO_DOT,
  operatorMethod,
  SPREAD,
  spreadEntry,
  spreads,
} from "./parser.ts";

// Field, parameter and return types mention type parameters as `param`.
// Every `name` here is a full name; `short` is the name as declared.
// The unions whose choices `try`, `if let`, `??` and `nil` mean.
const STD_CHOICES: Record<string, string> = {
  some: "core.Option",
  nil: "core.Option",
  ok: "core.Result",
  err: "core.Result",
};
// The type that is a block of memory: see core.tsugi.
const BUFFER = "core.Buffer";
const VECTOR_OF = "core.VectorOf";
// The functions by which a type's name makes a value of one that is no field:
// `T(x)`.
const CONVERSIONS = [
  "from",
  "fromReal",
  "fromText",
  "fromIntegerLiteral",
  "fromFloatLiteral",
];

export type CtorInfo = {
  name: string;
  short: string;
  adt: string;
  fields: Type[];
  // Set when the fields have names; `defaults` then holds, for each field,
  // the function that makes its default value, if it has one.
  names?: string[];
  defaults?: (string | undefined)[];
};
export type FieldInfo = {
  name: string;
  ty: Type;
  default?: string;
  variadic?: boolean;
};
// A record when `fields` is set (it then has no constructors).
export type AdtInfo = {
  name: string;
  pos: Pos;
  params: string[];
  ctors: CtorInfo[];
  fields?: FieldInfo[];
  // An `enum`: two of its values are equal when they are the same choice.
  isEnum?: boolean;
  // Declared `recursive struct` or `recursive union`.
  recursive?: boolean;
  // `.old = .new`: the choice that each other name stands for.
  aliases?: Map<string, string>;
  // The module that declares it.
  home: string;
  // The constructor that takes the place of the fields, by its full name.
  instead?: string;
};
// bounds[i] lists the traits (full names) that type parameter i must
// implement. `method` is set on a trait's method: a function generic in
// `Self` with no body of its own, standing for whichever impl fits.
// `boundArgs[i][j]` are the types that bound j of parameter i gives its
// trait, `S:Sequence<E>`, in terms of the function's type parameters.
export type FnSig = {
  tparams: string[];
  bounds: string[][];
  boundArgs?: Type[][][];
  params: Type[];
  ret: Type;
  method?: { trait: string; short: string };
  // The first parameter is `self`: called as `value.name(...)`.
  self?: boolean;
  // The parameters declared `var`, if any is: `self` is not one.
  vars?: boolean[];
  // Declared `var .name`: it changes the value it is called on.
  changes?: boolean;
  // The last parameter takes the arguments left over, as an array.
  variadic?: boolean;
  // For each parameter, the hidden function that makes its value in a
  // call that gives none, if it has one.
  defaults?: (string | undefined)[];
  // The names of the parameters, by which a call may give its arguments;
  // absent for what is built in.
  names?: string[];
  // A property: read as `value.name`, never called.
  prop?: boolean;
  // The type whose extension the function is in, in the function's type
  // parameters: `Complex<F64>::sin` settles them by it.
  owner?: Type;
  // The `get` or `set` of a value that only gives a place in it, or only
  // assigns to one: see `placeOf`.
  place?: string[];
};
// `params` are the trait's own type parameters. `defaults` maps the short
// name of each function an extension of the trait gives to its full name:
// a function generic in `Self`, which every type of the trait then has.
export type TraitInfo = {
  name: string;
  short: string;
  methods: string[];
  params: string[];
  defaults: Map<string, string>;
  // The traits it refines, directly: every type of it is of those too. And
  // the types it gives each, of its own `params`: `[Element]` for
  // `trait Collection<Element>: Sequence<Element>`.
  supers: string[];
  superArgs: Type[][];
};
// One `extend Head<A, B>: Trait`. `args` are the impl's type parameters in
// the order the type takes them; `methods` maps a method's short name to
// the full name of the function that implements it.
export type ImplInfo = {
  trait: string;
  head: string;
  tparams: string[];
  bounds: string[][];
  boundArgs: Type[][][];
  args: string[];
  // What the trait's own parameters are for this type, in terms of
  // `tparams`: `[T]` for `extend Array<T>:Sequence<T>`.
  traitArgs: Type[];
  methods: Map<string, string>;
};
// A top-level `let` or `var`. `ready` is false until its initializer has
// been checked: the ones before it can be used there, the ones after cannot.
export type GlobalInfo = {
  ty: Type;
  mut: boolean;
  ready: boolean;
  // What a call may ask of the closure that a `let` names.
  takes?: Takes;
  // As a `Binding`'s.
  from?: string;
};
// `typealias Name<T> = Type`. `ty` is what it stands for, in terms of its
// `params`, once that has been worked out; `busy` is true while it is, to
// catch one that names itself.
export type AliasInfo = {
  name: string;
  mod: Module;
  pos: Pos;
  params: string[];
  target: TypeExpr;
  ty?: Type;
  busy: boolean;
  // It names itself: `typealias VI = [VI:]`.
  named?: boolean;
  // It is on the way round from one that names itself to itself.
  round?: boolean;
  // Declared `recursive typealias`, under the name `short`.
  recursive: boolean;
  short: string;
};
export type Info = {
  adts: Map<string, AdtInfo>;
  aliases: Map<string, AliasInfo>;
  ctors: Map<string, CtorInfo>;
  fns: Map<string, FnSig>;
  globals: Map<string, GlobalInfo>;
  traits: Map<string, TraitInfo>;
  // `typealias Textable = Textable`: the trait each other name is of.
  traitAliases: Map<string, string>;
  // Every trait declared, which is known before what each one asks for.
  traitNames: Map<string, TraitDecl>;
  // The traits used as types, and where each first is; and whether what
  // each trait asks for is known: see `heldType`.
  held: { trait: string; pos: Pos }[];
  holds: boolean;
  impls: Map<string, ImplInfo>;
  // The traits each type implements, by the type's head, in order.
  conforms: Map<string, string[]>;
  // What a module declares without `export`, by its full name: the name
  // of the module, whose files alone may use it.
  local: Map<string, string>;
  // The constructors of each type, by the type's head: their full names.
  makers: Map<string, string[]>;
  // The types of the arrays that `shift` is called on: see `emit`.
  shifted: Type[];
};

export function implKey(trait: string, head: string): string {
  return trait + " for " + head;
}

// `Bytes` is `[Byte]`: what it has of its own goes before what every array
// has, and it has all of that.
//
// The function `m` of the type of head `head`, by its full name.
export function fnOf(
  info: Info,
  head: string | undefined,
  m: string,
): string | undefined {
  if (head === undefined) return undefined;
  if (info.fns.has(head + "::" + m)) return head + "::" + m;
  if (head === "Bytes" && info.fns.has("Array::" + m)) return "Array::" + m;
  return undefined;
}
// The extension that makes the type of head `head` one of `trait`.
export function implOf(
  info: Info,
  trait: string,
  head: string | undefined,
): ImplInfo | undefined {
  if (head === undefined) return undefined;
  return info.impls.get(implKey(trait, head)) ??
    (head === "Bytes" ? info.impls.get(implKey(trait, "Array")) : undefined);
}
// The traits of the type of head `head`: the program's before the standard
// library's, for what each gives.
function traitsOf(info: Info, head: string): string[] {
  const own = info.conforms.get(head) ?? [];
  if (head !== "Bytes") return ownFirst(own);
  const all = info.conforms.get("Array") ?? [];
  return ownFirst([...own, ...all.filter((t) => !own.includes(t))]);
}

function ownFirst(traits: string[]): string[] {
  const core = (t: string) => t.startsWith("core.");
  return [...traits.filter((t) => !core(t)), ...traits.filter(core)];
}

// Two of `traits`, each of the program and neither of which refines the
// other, whose extensions both give `m`, if there are: nothing says which is
// meant. The first is the one that would be taken.
function rivals(
  info: Info,
  traits: string[],
  m: string,
): [string, string] | undefined {
  const all = traits.filter((t) =>
    !t.startsWith("core.") && info.traits.get(t)!.defaults.has(m)
  );
  const other = all.find((t) =>
    t !== all[0] && !refined(info, all[0]).includes(t)
  );
  return other === undefined ? undefined : [all[0], other];
}

// What to say of the function `m` that `of` has from both of `two`.
function rivalry(
  info: Info,
  of: string,
  m: string,
  two: [string, string],
  ends: string,
): string {
  const [a, b] = two.map((t) => "`" + info.traits.get(t)!.short + "`");
  const full = info.traits.get(two[0])!.defaults.get(m)!;
  return "`" + of + "` has a " + memberKind(m, info.fns.get(full)!.prop) +
    " from " + a + " and one from " + b + ends;
}
const ONE_OF_ITS_OWN = ": give it one of its own";

// Whether `e` is `Self(...)` or `Self { ... }`.
function isSelf(e: Expr & { k: "ctor" | "record" }): boolean {
  return !e.std && e.mod === undefined && e.name === "Self" &&
    (e.k === "record" || e.of === undefined);
}

const NOT_VALUE =
  "this is a type, not a value: only its `.name` can be asked for";
const NOT_OPTIONAL =
  "`?` makes a type of a type, and this is a value; to give a default " +
  "use `??`";
// What `Self` means in the signature or body being checked, if anything.
let selfType: Type | undefined = undefined;
// The type after `extend`, while it is looked at.
let targeted: TypeExpr | undefined = undefined;

// `level` counts the lambdas a binding sits inside: 0 for the function's own
// parameters and locals, 1 inside a lambda, 2 inside a lambda in a lambda.
// `mut` for a `var`, which can be assigned to; `through` for one through
// which what it holds can be changed: a `var`, and `self` in a function
// declared `var`.
type Binding = {
  local: string;
  ty: Type;
  level: number;
  mut: boolean;
  through: boolean;
  // Set for the name a function declared in a body, or a closure that
  // is the value of a variable, has for itself.
  own?: boolean;
  // Set for a function that is declared ahead of where it is written: it is
  // given its value there, and what shares it finds it then.
  ahead?: boolean;
  // What a call may ask of the closure that a `let` names.
  takes?: Takes;
  // The integer written out that a `var` with no declared type begins with.
  from?: string;
  // The same of what `reduce` begins with, of the first parameter of the
  // closure it is given.
  start?: string;
};
type Scope = { level: number; vars: Map<string, Binding> };

const BUILTIN_TYPES = [
  ...Object.keys(INT_TYPES),
  "Bool",
  "Byte",
  "Bytes",
  "Array",
  "Int",
  "Float",
  "Float64",
  "F64",
  "Float32",
  "F32",
  "Self",
  "Unit",
  ...VEC_SHAPES.map(vecName),
];
// The number types say their size: `Int64` and `Float64`, with `I64` and
// `F64` as shorter names for the same two types. Each name also converts to
// that type when written like a constructor: `F64(n)`.
const INT_NAMES = Object.keys(INT_TYPES);
const FLOAT_NAMES = ["Float64", "F64"];
const FLOAT32_NAMES = ["Float32", "F32"];
// What a float is made of: sign * significand * 2^exponent.
const FLOAT_PARTS = ["sign", "exponent", "significand"];
const UNSIZED: Record<string, string> = {
  Int: "there is no `Int` type; use `I64` (`Int64`)",
  Float: "there is no `Float` type; use `F64` (`Float64`)",
};
const BUILTIN_FNS = [
  "array",
  "die",
  "exit",
  "sequence",
];
const SEQUENCE = "`sequence` takes `first:` or `state:`, and then `next:`";
const DIE = "`die` takes `status:`, `message:`, or both in that order";
// Where a call of `warn` or `die` is, as it writes it in front of what it
// writes: `door.tsugi line 42: `, a literal of the bytes of that.
function located(pos: Pos): Expr {
  const line = pos.line === 0 ? "" : " line " + pos.line;
  const where = (pos.file ?? "") + line + ": ";
  let value = "";
  for (const b of new TextEncoder().encode(where)) {
    value += String.fromCharCode(b);
  }
  return { k: "str", pos, value };
}
// What `Bytes` and arrays can do that is not written in tsugi.
const BUILTIN_METHODS = ["sliced", "push", "pop", "shift"];
// Those that change the array.
const CHANGING = ["push", "pop", "shift"];

// Operators on the bits of an Int64.
const BITWISE = ["&", "|", "~", "<<", ">>", "&<<", "&>>"];
const SHIFTS = ["<<", ">>", "&<<", "&>>"];
const RANGE = "core.Range";
// What an `enum` has from the start, and no extension gives it.
const OF_ENUMS = ["equals", "less", "hashValue", "toText"];
const OF_ENUM = ["Equatable", "Comparable", "Hashable", "Textable"].map((t) =>
  "core." + t
);
// The functions of core.tsugi that write values out, each of which takes
// one value or several.
const WRITERS = ["core.say", "core.print", "core.warn", "core.eprint"];
const NO_ELSE = "this `if` has no `else`, so it gives no value";
const NO_RANGE = "a range is of integers, floats, `Byte`s or `Grapheme`s, " +
  "not of ";
const STRING = "core.Text";
const GRAPHEME = "core.Grapheme";
const FROM_CODE_POINTS = "core.Text::fromCodePoints";
// The traits whose first argument is what an array of the type holds.
const ARRAY_LIKE = ["core.Sequence", "core.Collection"];
// The functions that read an integer of a type.
const PARSES =
  /^(U?Int(8|16|32|64)|Float(32|64)|core\.(BigInt|Integer))::parse(Radix)?$/;
// A value of any type with its type: `Any(x)`.
const ANY = "core.Any";
// What `holder` calls: `x` as an `Any` keeps it, that as an `x` again, and the
// table of a type, which is made once. What is taken out is not held twice
// for that, and `%put` puts it back, as it is after a function changed it.
// `%own` puts back one that nothing else holds, before a function changes it:
// what else changes it meanwhile changes the same one.
const HOLDING = ["%hold", "%put", "%own", "%unhold", "%table", "%equal"];
const LINK = "core.Link";
const SEQUENCES = "core.Sequence";
// The field that `a!` is of the optional `a`, and what `a?.b` calls the
// value it asks for `b`, as parser.ts names them.
const SOME = "%some";
const MAYBE = "%maybe";
// The ranges with one end, as the parser names them, and what in
// core.tsugi makes each.
const ONE_SIDED: Record<string, string> = {
  "x...": "rangeFrom",
  "...x": "rangeEndingThrough",
  "..<x": "rangeEndingUpTo",
};
// On anything but integers `a | b` is `a.union(b)`, and so on: a set's,
// or those of a type of the program's.
// On a BigInt they are of its bits, and the shifts are by an Int64.
const BIG_OPS: Record<string, string> = {
  "&": "bitAnd",
  "|": "bitOr",
  "~": "bitXor",
  "<<": "shiftLeft",
  ">>": "shiftRight",
};
const BIG: Type & { k: "adt" } = { k: "adt", name: "core.BigInt", args: [] };
function isBig(t: Type | undefined): boolean {
  return t?.k === "adt" && t.name === "core.BigInt";
}
function isMap(t: Type): boolean {
  return t.k === "adt" && t.name === "core.Dict";
}
// Whether a key of type `t` is hashed and compared by core alone, and not
// by a function of a program's.
function coreHashed(t: Type): boolean {
  const p = prune(t);
  return ["int", "sized", "byte", "bool", "float"].includes(p.k) ||
    isBytes(p) || (p.k === "adt" && p.name === "core.Text");
}
// Whether a key of a map literal is written out, as it was parsed: a
// number, `true` or `false`, Bytes or a Text, none of which does anything
// when it is made.
function writtenKey(e: Expr): boolean {
  if (e.k === "int" || e.k === "float" || e.k === "bool" || e.k === "str") {
    return true;
  }
  return e.k === "call" && e.callee.k === "var" &&
    e.callee.name === "core.stringLiteral" && e.args.length === 1 &&
    e.args[0].k === "str";
}
// Whether `e` is a Text written out, which the parser makes a call.
function isText(e: Expr): boolean {
  return e.k === "call" && e.callee.k === "var" &&
    e.callee.name === "core.stringLiteral";
}
// Whether `t` is what a number is read from: a Text or Bytes.
function isTextual(t: Type): boolean {
  return isBytes(t) || isNamed(t, STRING);
}
// Whether `t` is the type `name`, which has no type parameters.
function isNamed(t: Type, name: string): boolean {
  return t.k === "adt" && t.name === name;
}
// Whether `arms` are those that the parser makes of `a ?? b`.
function orElse(arms: Arm[]): boolean {
  return arms.length === 2 && arms[1].pat.k === "wild" &&
    arms[0].body.k === "var" && arms[0].body.name === "%value";
}
// Whether nothing in `t` is open.
function allKnown(t: Type): boolean {
  t = prune(t);
  if (t.k === "meta") return false;
  if (t.k === "array") return allKnown(t.elem);
  if (t.k === "adt") return t.args.every(allKnown);
  if (t.k === "fn") return allKnown(t.ret) && t.params.every(allKnown);
  return true;
}
// The integer that `init`, which nothing says the type of, is, if it is one
// written out.
function integerText(init: Expr, ann: unknown): string | undefined {
  return ann === undefined && init.k === "int" && /^[0-9]+$/.test(init.text)
    ? init.text
    : undefined;
}
// What a message says of `name`, which begins with the integer `text` and
// is given floats.
function beginFloat(text: string, name: string): string {
  return "; write `" + text + ".0` for the `" + text + "` that `" + name +
    "` begins with";
}
// What a message says of a function that says no result and gives a `t`:
// what to write after its parameters.
function sayResult(t: Type | undefined): string {
  return "write " +
    (t !== undefined && allKnown(t) && !isNamed(prune(t), "core.Nil")
      ? "`:" + showType(t) + "`"
      : "its type") +
    " after the parameters";
}
// Whether `e`, at `pos`, is what `body` ends in, or a branch of that.
function endsAt(body: Expr | undefined, pos: Pos): boolean {
  if (body === undefined) return false;
  switch (body.k) {
    case "block":
      return endsAt(body.tail, pos);
    case "if":
      return endsAt(body.then, pos) || endsAt(body.else, pos);
    case "match":
      return body.arms.some((a) => endsAt(a.body, pos));
  }
  return body.pos.line === pos.line && body.pos.col === pos.col;
}
// What to add of `+` after a value of type `t`, which another language would
// have join two.
function joins(t: Type): string {
  return t.k === "array" || isTextual(t) ? "; `++` joins two of them" : "";
}
// What makes a number type of core's of its text: `Complex(text)`.
const OF_TEXT: Record<string, string> = {
  "core.BigInt": "core.bigIntOfText",
  "core.Complex": "core.complexOfText",
  "core.GaussianInt": "core.gaussianOfText",
};
// What begins with a value, its first argument, and goes on with a closure.
const REDUCES = /^(Array|core\.\w+)::reduce(Into)?$/;
const SET_OPS: Record<string, string> = {
  "|": "union",
  "&": "intersection",
  "~": "symmetricDifference",
};
// On anything but a number `a + b` is `a.plus(b)`, and so on, and `-a` is
// `a.unaryMinus()`: the arithmetic of a type of core's or the program's.
// `a &+ b`, which on integers wraps around where `a + b` traps, is
// `a.plusNocheck(b)`.
const ARITH_OPS: Record<string, string> = {
  "+": "plus",
  "-": "minus",
  "*": "times",
  "/": "div",
  "%": "rem",
  "&+": "plusNocheck",
  "&-": "minusNocheck",
  "&*": "timesNocheck",
  "&/": "divNocheck",
};
// The operator that a call of the function `name` is made of.
function operatorOf(name: string): string | undefined {
  if (name === "concat") return "++";
  for (const ops of [ARITH_OPS, SET_OPS, BIG_OPS]) {
    const op = Object.keys(ops).find((op) => ops[op] === name);
    if (op !== undefined) return op;
  }
  return undefined;
}
const UNARY_OPS: Record<string, string> = {
  "-": "unaryMinus",
  "+": "unaryPlus",
};
// `x.count`, how many items a Bytes or an array holds, is read like a field:
// it is kept, not worked out.
const COUNT = "count";
const INT_MAX = 9223372036854775807n;
// How many rows of patterns are looked at to tell whether a `match` covers
// everything, before it is asked for a catch-all arm.
const MATCH_STEPS = 100000;

let metaCount = 0;

function fresh(): Type {
  return { k: "meta", id: metaCount++ };
}

// The type of an expression that never finishes: it unifies with whatever
// its context wants, and counts as `()` if nothing wants anything.
function diverge(): Type {
  return { k: "meta", id: metaCount++, div: true };
}

function samePos(a: Pos | undefined, b: Pos): boolean {
  return a?.line === b.line && a.col === b.col;
}

function occurs(meta: Type, t: Type): boolean {
  t = prune(t);
  if (t === meta) return true;
  if (t.k === "array") return occurs(meta, t.elem);
  if (t.k === "adt") return t.args.some((a) => occurs(meta, a));
  if (t.k === "fn") {
    return occurs(meta, t.ret) || t.params.some((p) => occurs(meta, p));
  }
  return false;
}

// The pairs of types that `unify` is making one, of which one is a
// self-named alias.
const unifying: string[] = [];

// Makes `a` and `b` the same type by solving inference variables, or
// returns false if that is impossible.
function unify(a: Type, b: Type): boolean {
  a = prune(a);
  b = prune(b);
  if (a === b) return true;
  if (a.k === "meta") {
    // Keep `div` on whichever variable stays unsolved.
    if (b.k === "meta" && a.div && !b.div) return unify(b, a);
    if (occurs(a, b)) return false;
    a.sol = b;
    return true;
  }
  if (b.k === "meta") return unify(b, a);
  // A self-named alias is what it stands for: opened, unless the other side
  // is the same alias. Two that are endless alike are the same type, so a
  // pair met again while it is being made one is taken to be one.
  if (
    (isSelfNamed(a) || isSelfNamed(b)) &&
    !(a.k === "adt" && b.k === "adt" && a.name === b.name)
  ) {
    const pair = showType(a) + " = " + showType(b);
    if (unifying.includes(pair)) return true;
    unifying.push(pair);
    const same = unify(opened(a), opened(b));
    unifying.pop();
    return same;
  }
  if (a.k === "array" && b.k === "array") return unify(a.elem, b.elem);
  if (a.k === "adt" && b.k === "adt") {
    if (a.name !== b.name) return false;
    for (let i = 0; i < a.args.length; i++) {
      if (!unify(a.args[i], b.args[i])) return false;
    }
    return true;
  }
  if (a.k === "fn" && b.k === "fn") {
    if (a.params.length !== b.params.length) return false;
    if (!sameVars(a.vars, b.vars)) return false;
    for (let i = 0; i < a.params.length; i++) {
      if (!unify(a.params[i], b.params[i])) return false;
    }
    return unify(a.ret, b.ret);
  }
  if (a.k === "param" && b.k === "param") return a.name === b.name;
  if (a.k === "sized" && b.k === "sized") {
    return a.bits === b.bits && a.signed === b.signed;
  }
  if (a.k === "vec" && b.k === "vec") return a.shape === b.shape;
  return a.k === b.k && (a.k === "int" || a.k === "bool" || a.k === "float" ||
    a.k === "byte" ||
    a.k === "float32" ||
    a.k === "unit");
}

function isFloat(t: Type): boolean {
  return t.k === "float" || t.k === "float32";
}

// Whether `op` on vectors of `shape` is a few instructions of
// WebAssembly's: the arithmetic of floats, of integers the forms that wrap
// around and the bits, and `*` of all but Int64s, which is worked out in
// lanes of twice the size. The rest are functions of the vector in
// core.tsugi, which work out each lane as its number would: `a + b` is
// `a.plus(b)`, and traps if a lane does not fit.
function vecNative(op: string, shape: string): boolean {
  if (shape[0] === "f") return ["+", "-", "*", "/"].includes(op);
  if (op === "*") return shape !== "i64x2";
  return ["&+", "&-", "&*", "&", "|", "~", "&<<", "&>>"].includes(op);
}

// Gives the closure `e` the name `name`, if it is one and has none.
function naming(e: Expr, name: string) {
  if (e.k === "lambda" && e.name === undefined) e.name = name;
}

// The arguments `args` of a call of `shown`, as many as it has parameters,
// `count`, and in their order. `labels` has the names they are given, `""`
// for none. The first `skip` are there already, have no labels and are not
// counted among the arguments in messages. `full` is the function's name, if
// it is a declared one.
function arranged(
  info: Info,
  full: string | undefined,
  pos: Pos,
  shown: string,
  f: Takes,
  count: number,
  args: Expr[],
  labels: string[],
  skip: number,
): Expr[] {
  const takes = () => {
    const least = f.defaults?.findIndex((d) => d !== undefined) ?? count;
    return "`" + shown + "` takes " +
      (least < count ? (least - skip) + " to " : "") + (count - skip) +
      " argument(s), found " + (args.length - skip);
  };
  // A call of the hidden function that makes a default value.
  const made = (name: string): Expr => ({
    k: "call",
    pos,
    callee: { k: "var", pos, name },
    args: [],
  });
  const names = f.names;
  if (names !== undefined && labels.some((l) => l !== "")) {
    // Arguments given by name go to the parameters of those names, in
    // whatever order. Those before the first name go to the first
    // parameters, and those after the last, a closure that follows the
    // call, to the parameters still left. What is then left takes its
    // default value.
    if (f.variadic) {
      fail(
        pos,
        "`" + shown + "` takes any number of arguments, and none by name",
      );
    }
    const slots: (Expr | undefined)[] = names.map((_, n) =>
      n < skip ? args[n] : undefined
    );
    const rest: Expr[] = [];
    let named = false;
    for (let n = skip; n < args.length; n++) {
      const label = labels[n - skip] ?? "";
      const arg = args[n];
      if (label === "") {
        if (named) rest.push(arg);
        else if (n < slots.length) slots[n] = arg;
        else fail(pos, takes());
        continue;
      }
      named = true;
      const at = names.indexOf(label, skip);
      if (at < 0) {
        fail(
          arg.pos,
          "`" + shown + "` has no parameter `" + label + "`" +
            (near(label, names.slice(skip)) ||
              itHas([...names.slice(skip), ...pickedBy(info, full)])),
        );
      }
      if (slots[at] !== undefined) {
        fail(arg.pos, "`" + label + "` is given twice");
      }
      slots[at] = arg;
    }
    for (const arg of rest) {
      const at = slots.indexOf(undefined);
      if (at < 0) fail(pos, takes());
      slots[at] = arg;
    }
    return slots.map((arg, n) => {
      if (arg !== undefined) return arg;
      const d = f.defaults?.[n];
      if (d !== undefined) return made(d);
      return fail(
        pos,
        names[n] === "_"
          ? "argument " + (n - skip + 1) + " of `" + shown + "` is missing: " +
            "it is given with no name"
          : "`" + shown + "` is given no `" + names[n] + "`",
      );
    });
  }
  if (f.defaults !== undefined && args.length !== count) {
    // The arguments left out, the last ones, take their default values.
    const least = f.defaults.findIndex((d) => d !== undefined);
    if (args.length < least || args.length > count) fail(pos, takes());
    return [...args, ...f.defaults.slice(args.length).map((d) => made(d!))];
  }
  if (f.variadic) {
    // The arguments past the other parameters make one array.
    const own = count - 1;
    if (args.length < own) {
      fail(
        pos,
        "`" + shown + "` takes " + (own - skip) +
          " or more argument(s), found " + (args.length - skip),
      );
    }
    const rest = args.slice(own);
    const at = rest.length > 0 ? rest[0].pos : pos;
    const array: Expr = { k: "array", pos: at, elems: rest, rest: true };
    return [...args.slice(0, own), array];
  }
  return args;
}

// The fully solved form of `t`; fails if inference left a gap.
function zonk(t: Type, pos: Pos): Type {
  t = prune(t);
  if (t.k === "meta") {
    if (t.div) return UNIT;
    fail(pos, "cannot infer a type here; add a type annotation");
  }
  if (t.k === "fn") {
    return {
      k: "fn",
      params: t.params.map((p) => zonk(p, pos)),
      ret: zonk(t.ret, pos),
      vars: t.vars,
    };
  }
  if (t.k === "array") {
    return { k: "array", elem: zonk(t.elem, pos) };
  }
  if (t.k !== "adt") return t;
  return {
    k: "adt",
    name: t.name,
    args: t.args.map((a) => zonk(a, pos)),
    labels: t.labels,
  };
}

// The full name meant by `name`, or by `q.name`, written in module `mod`.
// The module that `name` before a dot is, if `mod` can see one by that
// name: one it uses, or `STD`, which the parser makes of `STD::` and which
// is core.
function moduleNamed(mod: Module, name: string): string | undefined {
  if (name === "STD") return "core";
  const at = mod.imports.indexOf(name);
  if (at < 0) return undefined;
  return mod.library ? "eval%" + name : mod.ids[at];
}

// A full name as an error shows it: one of core's as the program writes
// it, `STD::name`.
function shownName(full: string): string {
  // A trait's default is named `Trait%::name`.
  full = heldBy(full.replace("%::", "::").replace(HELD + "::", "::")) ??
    full.replace("%::", "::").replace(HELD + "::", "::");
  if (full.includes("&")) {
    const cut = full.indexOf("::");
    const of = cut < 0 ? full : full.slice(0, cut);
    return showNamed(of, []) + full.slice(of.length);
  }
  return full.startsWith("core.") ? "STD::" + full.slice(5) : full;
}

function fullName(
  mod: Module,
  q: string | undefined,
  name: string,
  pos: Pos,
): string {
  if (q === undefined) return bare(mod, name);
  if (q === "STD") return "core." + name;
  if (!mod.imports.includes(q)) {
    fail(pos, "unknown module `" + q + "`; add `use " + q + "`");
  }
  return moduleNamed(mod, q) + "." + name;
}

// Whether a function of `params`, called on a value if `self`, is declared
// `var .name`, which changes the value: its `self` is a `var`.
// What a type's function of this name is called when it is there twice.
// What is built into a value of type `t` by the name `name`, as a function
// would be declared: `count`, `sliced`, `push` and `pop` of Bytes and
// arrays, and the parts of a float.
function builtIn(t: Type, name: string): FnSig | undefined {
  const base = { tparams: [], bounds: [], self: true };
  if (t.k === "array") {
    if (name === COUNT) return { ...base, params: [t], ret: INT, prop: true };
    if (name === "sliced") return { ...base, params: [t, INT, INT], ret: t };
  }
  if (t.k === "array" && name === "push") {
    return { ...base, params: [t, t.elem], ret: UNIT, changes: true };
  }
  if (t.k === "array" && (name === "pop" || name === "shift")) {
    return { ...base, params: [t], ret: t.elem, changes: true };
  }
  if (isFloat(t) && FLOAT_PARTS.includes(name)) {
    return { ...base, params: [t], ret: INT, prop: true };
  }
  return undefined;
}

// Whether a value of type `t` has a `[]` of its own: an array, a map and a
// Text.
function ownIndex(t: Type): boolean {
  return t.k === "array" ||
    (t.k === "adt" && (t.name === "core.Dict" || t.name === STRING));
}

// What `value[i]` is of such a value, as a subscript would be declared,
// where `i` is of type `at`; with `sets`, what `value[i] = x` is, which
// is a function of the type as a subscript's `set` is. Only an array and
// a map are assigned into, and no range of places is.
function builtInSubscript(
  t: Type,
  at: Type,
  sets: boolean,
): FnSig | undefined {
  at = opened(at);
  const base = { tparams: [], bounds: [] };
  const got = (index: Type, value: Type): FnSig =>
    sets
      ? {
        ...base,
        params: [t, index, value],
        ret: UNIT,
        vars: [true, false, false],
      }
      : { ...base, params: [t, index], ret: value, self: true };
  if (t.k === "adt" && t.name === "core.Dict") {
    // A map may not have the key, and is given a value for it.
    return got(
      t.args[0],
      sets ? t.args[1] : { k: "adt", name: "core.Option", args: [t.args[1]] },
    );
  }
  const text = t.k === "adt" && t.name === STRING;
  if (t.k !== "array" && !text) return undefined;
  if (at.k === "adt" && at.name === RANGE) {
    return sets ? undefined : got({ k: "adt", name: RANGE, args: [INT] }, t);
  }
  if (t.k === "array") return got(INT, t.elem);
  if (sets) return undefined;
  return got(INT, { k: "adt", name: "core.Grapheme", args: [] });
}

// How a function that a trait asks for is declared, with `Self` and the
// trait's parameters as the type has them: `let .plus(Money):Money`.
function asked(
  short: string,
  wanted: FnSig,
  want: Type,
  own = "",
): string {
  if (want.k !== "fn") return short;
  if (short.startsWith("[")) {
    // A subscript, or its `set`, which is given the new value last.
    const set = short.endsWith("=");
    return (set ? "set" : "get") + " ([" + showType(want.params[1]) + "])" +
      (set ? "=value:" : ":") + showType(set ? want.params[2] : want.ret);
  }
  const head = wanted.self ? "." : "::";
  if (wanted.prop) return "get " + head + short + ":" + showType(want.ret);
  if (wanted.changes && short.endsWith("=")) {
    return "set ." + short + "value:" + showType(want.params[1]);
  }
  const maker = isMaker(short);
  const all = want.params.map((t, i) =>
    (maker ? wanted.names![i] + ":" : "") + (want.vars?.[i] ? "var " : "") +
    showType(t)
  );
  const last = want.params.at(-1);
  if (wanted.variadic && last?.k === "array") {
    all[all.length - 1] = showType(last.elem) + "...";
  }
  if (wanted.self) all.shift();
  const r = want.ret.k === "unit" ? "" : ":" + showType(want.ret);
  return (wanted.changes ? "var" : "let") + " " + head +
    (maker ? "" : short) + own + "(" +
    all.join(", ") + ")" + r;
}

// The type parameters of `f`'s own, those after its first `skip`, as they
// are declared: `<U:Textable, V>`. `env` says what the ones before them
// are. A trait that another of the same parameter's refines goes unsaid.
function generics(
  info: Info,
  f: FnSig,
  skip: number,
  env: Map<string, Type>,
): string {
  const all = f.tparams.slice(skip).map((name, n) => {
    const bounds = f.bounds[skip + n];
    const shown = bounds.flatMap((b, j) =>
      bounds.some((o) => refined(info, o).includes(b)) ? [] : [showTrait(
        info.traits.get(b)!.short,
        (f.boundArgs?.[skip + n]?.[j] ?? []).map((t) => subst(t, env)),
      )]
    );
    return name + (shown.length === 0 ? "" : ":" + shown.join(" & "));
  });
  return all.length === 0 ? "" : "<" + all.join(", ") + ">";
}

// The type parameters of a function's own, those after its first `skip`,
// as a comparison of two functions has them: each by its place, whatever
// it is named. `env` says what the type parameters before them are.
function placed(
  f: FnSig,
  skip: number,
  env: Map<string, Type>,
): Map<string, Type> {
  const out = new Map(env);
  f.tparams.slice(skip).forEach((name, n) =>
    out.set(name, { k: "param", name: "%" + n })
  );
  return out;
}

// Whether the function `got` is of the type of `wanted`: it has as many
// type parameters of its own, those after its first `g` and after
// `wanted`'s first `w`, each asking for no trait that the one in its
// place does not, and then takes and returns the same. `from` and `to`
// say what the type parameters before those are.
function sameFn(
  got: FnSig,
  g: number,
  from: Map<string, Type>,
  wanted: FnSig,
  w: number,
  to: Map<string, Type>,
): boolean {
  if (got.tparams.length - g !== wanted.tparams.length - w) return false;
  const theirs = placed(got, g, from);
  const ours = placed(wanted, w, to);
  for (let n = g; n < got.tparams.length; n++) {
    const asks = wanted.bounds[w + n - g];
    for (let j = 0; j < got.bounds[n].length; j++) {
      const k = asks.indexOf(got.bounds[n][j]);
      if (k < 0) return false;
      const a = (got.boundArgs?.[n]?.[j] ?? []).map((t) => subst(t, theirs));
      const b = (wanted.boundArgs?.[w + n - g]?.[k] ?? []).map((t) =>
        subst(t, ours)
      );
      if (a.length !== b.length || a.some((t, i) => !unify(t, b[i]))) {
        return false;
      }
    }
  }
  const typed = (f: FnSig, env: Map<string, Type>): Type => ({
    k: "fn",
    params: f.params.map((t) => subst(t, env)),
    ret: subst(f.ret, env),
    vars: f.vars,
  });
  return unify(typed(got, theirs), typed(wanted, ours));
}

// A pattern that is a name or `_`, which fits anything.
function nameOnly(p: Pattern): boolean {
  return p.k === "wild" || p.k === "bind";
}

// A pattern that fits anything. A tuple of such fits any tuple.
function fitsAll(p: Pattern): boolean {
  return nameOnly(p) || (p.k === "tuple" && p.args.every(fitsAll)) ||
    (p.k === "or" && p.args.some(fitsAll));
}

// The choice `c` as a pattern, with `args` for its fields: `.some(_)`. Of
// fields with names, only those that are more than `_`.
function choiceShown(c: CtorInfo, args: string[]): string {
  const name = c.short === "nil" ? "nil" : "." + c.short;
  const shown = c.names === undefined
    ? args
    : args.flatMap((a, i) => a === "_" ? [] : [c.names![i] + ": " + a]);
  return shown.length === 0 ? name : name + "(" + shown.join(", ") + ")";
}

// A tuple as a pattern, with `args` for its members.
function tupleShown(args: string[]): string {
  return args.every((a) => a === "_") ? "_" : "(" + args.join(", ") + ")";
}

// A value of the struct `name` as a pattern, with `args` for its fields, of
// which only those are named that are more than `_`.
function structShown(
  name: string,
  fields: { name: string }[],
  args: string[],
): string {
  const shown = args.flatMap((a, i) =>
    a === "_" ? [] : [fields[i].name + ": " + a]
  );
  if (shown.length === 0) return "_";
  return showType({ k: "adt", name, args: [] }) + "(" + shown.join(", ") + ")";
}

// What a subscript takes, as an error says it.
function taken(t: Type): string {
  return t.k === "array" && !isBytes(t) ? "an array" : showType(t);
}

// Where in `self` the value of the property or subscript `f` is kept, if
// `f` is `get .p:T { .a.b }`, `get ([i:I64]):T { .a[i] }` or a `set` that
// assigns to such a place what it is given: the name of each field, `^` for
// what is linked to, `[]` for the element that the subscript is given, and
// `#0` for one at a place written out. Of a property of the type it begins
// with `@` and the full name of a top-level variable: `{ store }`.
function placeOf(f: FnDecl): string[] | undefined {
  const sets = f.short.endsWith("=");
  const sub = f.short.startsWith("[");
  if (!sub && !(sets || f.prop) || f.body.k !== "block") return undefined;
  const own = f.params[0]?.name === "self";
  if (!own && (sub || f.params.length !== (sets ? 1 : 0))) return undefined;
  const { stmts, tail } = f.body;
  let e = tail;
  if (stmts.length === 1 && e === undefined && stmts[0].k === "expr") {
    if (sets) e = stmts[0].e;
  } else if (stmts.length > 0) return undefined;
  if (sets) {
    if (e?.k !== "assign" || e.value.k !== "var") return undefined;
    if (e.value.name !== f.params.at(-1)!.name) return undefined;
    e = e.target;
  }
  const path: string[] = [];
  while (e !== undefined && e.k !== "var") {
    if (e.k === "field" && !e.name.startsWith("%")) path.push(e.name);
    else if (e.k === "caret") path.push("^");
    else if (e.k === "index" && e.i.k === "var") {
      if (!sub || e.i.name !== f.params[1].name) return undefined;
      path.push("[]");
    } else if (e.k === "index" && e.i.k === "int") path.push("#" + e.i.text);
    else if (e.k === "index" && e.i.k === "unary" && e.i.e.k === "int") {
      if (e.i.op !== "-") return undefined;
      path.push("#-" + e.i.e.text);
    } else return undefined;
    e = e.e;
  }
  if (e === undefined) return undefined;
  if (!own) {
    if (e.name === f.params[0]?.name) return undefined;
    path.push("@" + qualify(f.mod.name, e.name));
  } else if (e.name !== "self" || path.length === 0) return undefined;
  if (path.filter((s) => s === "[]").length !== (sub ? 1 : 0)) return undefined;
  return path.reverse();
}

// The index that the step `#0` or `#-1` of a place stands for.
function indexOf(step: string, pos: Pos): Expr {
  const text = step.replace(/^#-?/, "");
  const e: Expr = { k: "int", pos, text, ty: INT };
  return step[1] === "-" ? { k: "unary", pos, op: "-", e, ty: INT } : e;
}

function memberKind(short: string, prop = false): string {
  if (setsName(short)) return "`set` of `" + short.slice(0, -1) + "`";
  return (short.startsWith("[")
    ? "subscript"
    : short.startsWith("(")
    ? "constructor"
    : prop
    ? "property"
    : "function") + " `" + short + "`";
}

// Whether a function that returns a `ret` makes a value of the type `head`:
// returns one, or one that may be missing or have failed.
// A `head` that is none is that of a `Self` that a trait does not know.
function made(ret: Type, head: string | undefined): Type | undefined {
  const r = opened(ret);
  if (typeHead(r) === head) return r;
  if (r.k !== "adt") return undefined;
  if (r.name !== "core.Option" && r.name !== "core.Result") return undefined;
  const of = opened(r.args[0]);
  return typeHead(of) === head ? of : undefined;
}

// The literal of the byte whose number is written `text`, if it is one.
function byteOf(text: string): string | undefined {
  const n = Number(text);
  return n >= 0 && n <= 255 ? byteText(n) : undefined;
}

// What `I32(5)` or `Byte(97)` in a pattern is to be written as, if the
// pattern `p` is one: `5`, `'a'`.
function bareNumber(p: Pattern & { k: "record" }): string | undefined {
  const [a] = p.args;
  if (p.mod !== undefined || p.labels !== undefined || p.args.length !== 1) {
    return undefined;
  }
  if (p.name === "Byte") {
    return a.k === "int"
      ? byteOf(a.text)
      : a.k === "str" && a.value.length === 1
      ? byteText(a.value.charCodeAt(0))
      : undefined;
  }
  const float = FLOAT_NAMES.includes(p.name) ||
    FLOAT32_NAMES.includes(p.name);
  if (!float && !INT_NAMES.includes(p.name)) return undefined;
  return a.k === "int"
    ? a.text + (float ? ".0" : "")
    : a.k === "float" && float
    ? a.text
    : undefined;
}

// An integer pattern, or an end of a range one, `text`, which must be an
// integer of `t`.
function patternEnd(
  pos: Pos,
  text: string | undefined,
  t: Type,
): bigint | undefined {
  if (text === undefined) return undefined;
  const n = BigInt(text);
  const [least, most] = intRange(t);
  if (n < least || n > most) {
    fail(pos, "integer literal is out of range for " + showType(t));
  }
  return n;
}

// Fails unless the constructor `m` of `target`, `shown`, returns one and has
// a name for everything it takes.
function makerFits(
  m: { pos: Pos; params: Param[] },
  params: Type[],
  ret: Type,
  target: Type,
  shown: string,
) {
  const of = made(ret, typeHead(target));
  if (of === undefined || showType(of) !== showType(target)) {
    fail(
      m.pos,
      "a constructor of `" + shown + "` returns a `Self`, a `Self?` or a " +
        "`Result` of one, not " + showType(ret),
    );
  }
  for (const [n, p] of m.params.entries()) {
    if (p.name === "_" && n > 0 && m.params[n - 1].name !== "_") {
      fail(
        p.pos,
        "what a constructor is given with no name goes before what has one: " +
          "`_` comes before `" + m.params[n - 1].name + "`",
      );
    }
    if (p.variadic) {
      fail(
        p.pos,
        "a constructor is given everything by name, which what is variadic " +
          "has not: `" + p.name + ":" + showType(params[n]) + "`",
      );
    }
    if (p.mut) {
      fail(p.pos, "a constructor changes none of the caller's variables");
    }
  }
}

// Whether `names` are those of fields of the struct `adt`, whose place no
// constructor takes, and every other field has a default.
function filled(adt: AdtInfo | undefined, names: string[]): boolean {
  const fields = adt?.fields;
  return fields !== undefined && adt!.instead === undefined &&
    names.every((n) => fields.some((f) => f.name === n)) &&
    fields.every((f) => names.includes(f.name) || f.default !== undefined);
}

// What a call by names may give, and what it must.
// of those written `_`, which are given with no name, `most` and `least`.
type Asks = { all: string[]; must: string[]; most: number; least: number };

function asksOf(f: FnSig, skip = 0): Asks {
  const all = f.names!.slice(skip);
  const must = all.filter((_, n) => !f.defaults?.[n + skip]);
  const named = (n: string) => n !== "_";
  return {
    all: all.filter(named),
    must: must.filter(named),
    most: all.filter((n) => n === "_").length,
    least: must.filter((n) => n === "_").length,
  };
}

// Whether one call could be of both: it gives what each must have, and
// nothing that either does not take.
function meet(a: Asks, b: Asks): boolean {
  return a.least <= b.most && b.least <= a.most &&
    a.must.every((n) => b.all.includes(n)) &&
    b.must.every((n) => a.all.includes(n));
}

// `fromAbs`, for the label `abs`.
function fromOf(label: string): string {
  return "from" + label[0].toUpperCase() + label.slice(1);
}

// Fails where a call could be of two constructors of a type, or of one and
// of a function `from...` or the fields. One whose parameters are called as
// all the fields are takes the place of the fields.
function makersApart(info: Info, fns: FnDecl[]) {
  for (const m of fns) {
    if (!m.maker) continue;
    const head = m.name.slice(0, m.name.lastIndexOf("::("));
    const adt = info.adts.get(head);
    if (adt?.fields === undefined) continue;
    const { all } = asksOf(info.fns.get(m.name)!);
    if (
      all.length !== adt.fields.length ||
      !adt.fields.every((f) => all.includes(f.name))
    ) continue;
    if (m.mod.name !== adt.home) {
      fail(
        m.pos,
        "`" + m.short + "` takes the place of the fields of `" +
          shownName(head) + "`, which only the file that declares it may do",
      );
    }
    adt.instead ??= m.name;
  }
  for (const m of fns) {
    if (!m.maker) continue;
    const head = m.name.slice(0, m.name.lastIndexOf("::("));
    const adt = info.adts.get(head);
    const fields = adt?.fields;
    const mine = asksOf(info.fns.get(m.name)!);
    const type = shownName(head);
    if (mine.most > 0 && mine.must.length === 0) {
      // A call with no names, `T(x)`, is of this one alone.
      const many = fields?.some((f) => f.variadic) === true;
      const least = fields?.filter((f) =>
        f.default === undefined && !f.variadic
      ).length ?? 1;
      const most = many ? Infinity : fields?.length ?? 0;
      if (adt === undefined || adt.home === "core") {
        fail(
          m.pos,
          "what `" + type + "(x)` makes is the library's to say: give `" +
            m.short + "` a name",
        );
      }
      if (
        fields !== undefined && m.mod.name !== adt.home && mine.least <= most &&
        least <= mine.most
      ) {
        fail(
          m.pos,
          "`" + m.short + "` takes the place of the fields of `" + type +
            "`, which only the file that declares it may do",
        );
      }
    }
    const from = info.fns.get(head + "::from");
    if (
      from?.names !== undefined && !from.self && from.names.length > 0 &&
      meet(mine, { ...asksOf(from, 1), most: 1, least: 1 })
    ) {
      fail(
        m.pos,
        "a call could be of `" + m.short + "` or of `from`: one of them is " +
          "enough",
      );
    }
    const both = (other: string) =>
      fail(
        m.pos,
        "a call could be of `" + m.short + "` or of " + other +
          ": give them other names",
      );
    for (const other of info.makers.get(head)!) {
      if (other === m.name) break;
      if (meet(mine, asksOf(info.fns.get(other)!))) {
        both("`" + other.slice(head.length + 2) + "`");
      }
    }
    for (const label of mine.all) {
      const from = info.fns.get(head + "::" + fromOf(label));
      if (
        from?.names === undefined || from.self || from.names.length === 0 ||
        fields?.some((f) => f.name === label)
      ) continue;
      const rest = asksOf(from, 1);
      const theirs = {
        ...rest,
        all: [label, ...rest.all],
        must: [label, ...rest.must],
      };
      if (meet(mine, theirs)) both("`" + fromOf(label) + "`");
    }
    if (fields === undefined || info.adts.get(head)!.instead) continue;
    const theirs = {
      all: fields.map((f) => f.name),
      must: fields.filter((f) => f.default === undefined && !f.variadic)
        .map((f) => f.name),
      most: 0,
      least: 0,
    };
    if (meet(mine, theirs)) {
      both("the fields of `" + type + "`");
    }
  }
}

// What tells the types that two subscripts take apart: a type parameter,
// which is any type, is "".
function subscriptHead(t: Type): string {
  t = opened(t);
  if (t.k === "param") return "";
  if (isBytes(t)) return "bytes";
  if (t.k === "sized") return (t.signed ? "Int" : "UInt") + t.bits;
  return t.k === "adt" ? t.name : t.k;
}

function changes(params: { mut?: boolean }[], self?: boolean): boolean {
  return self === true && params[0]?.mut === true;
}

// Refuses a type of `types` that holds a value of its own type, through
// other types or not, unless one of the types around the loop is
// declared `recursive` or the loop goes through a link: a value is
// made of the values it holds, and only such a type says that it may go
// on without end. A link holds no value of its own.
function noLoops(types: TypeDecl[], info: Info) {
  // The types that a value of `name` holds values of, as its fields say:
  // a function holds none, and nor does a link. A self-named alias says
  // that it may go on without end, as a recursive union does.
  const held = (name: string): string[] => {
    const out: string[] = [];
    const walk = (t: Type) => {
      if (t.k === "array") walk(t.elem);
      else if (t.k === "adt" && t.name !== LINK && !isSelfNamed(t)) {
        if (!out.includes(t.name)) out.push(t.name);
        t.args.forEach(walk);
      }
    };
    const adt = info.adts.get(name)!;
    for (const f of adt.fields ?? []) walk(f.ty);
    for (const c of adt.ctors) c.fields.forEach(walk);
    return out;
  };
  for (const d of types) {
    // Whether a loop from `d` back to it passes no recursive union.
    const seen = new Set<string>();
    const back = (name: string): boolean => {
      for (const next of held(name)) {
        if (next === d.name) return true;
        if (seen.has(next) || info.adts.get(next)?.recursive) continue;
        seen.add(next);
        if (back(next)) return true;
      }
      return false;
    };
    if (d.recursive || !back(d.name)) continue;
    fail(
      d.pos,
      "`" + d.short + "` holds a value of its own type: " +
        "declare it `recursive " +
        (d.fields !== undefined ? "struct " : "union ") + d.short + "`",
    );
  }
}

// `extending`: they are of an extension, which gives its type no arguments.
function typeParams(
  tparams: TypeParam[],
  info: Info,
  mod: Module,
  extending = false,
): string[] {
  const names: string[] = [];
  for (const p of tparams) {
    const trait = (n: string) =>
      info.traitNames.has(n) || info.traitAliases.has(n);
    if (
      extending && trait(standard(info, mod, undefined, p.name, p.pos, trait))
    ) {
      fail(
        p.pos,
        "`" + p.name + "` is a trait, and an extension is of its type " +
          "whatever the arguments are: write a name of your own and the " +
          "trait after it, as `T:" + p.name + "`",
      );
    }
    if (
      BUILTIN_TYPES.includes(p.name) ||
      info.adts.has(bare(mod, p.name)) ||
      info.aliases.has(bare(mod, p.name))
    ) {
      fail(
        p.pos,
        extending
          ? "`" + p.name + "` is a type, and an extension is of its type " +
            "whatever the arguments are: write a name of your own, as `T`"
          : "type parameter `" + p.name + "` shadows a type",
      );
    }
    if (names.includes(p.name)) {
      fail(p.pos, "type parameter `" + p.name + "` is defined twice");
    }
    names.push(p.name);
  }
  return names;
}

// As fullName, for the kinds of thing `core` has standard ones of: a bare
// name that the module itself does not define means core's, if `has` it.
function standard(
  info: Info,
  mod: Module,
  q: string | undefined,
  name: string,
  pos: Pos,
  has: (full: string) => boolean,
): string {
  const full = fullName(mod, q, name, pos);
  if (q === undefined && !has(full) && has("core." + name)) {
    return "core." + name;
  }
  if (q !== undefined) reach(info, mod, full, pos);
  return full;
}

// The trait that `t`, or what makes a value, names, where a trait can be a
// type: not where it is extended.
function traitMeant(
  info: Info,
  mod: Module,
  t: { mod?: string; name: string; pos: Pos },
): string | undefined {
  if (t === targeted) return undefined;
  const named = standard(
    info,
    mod,
    t.mod,
    t.name,
    t.pos,
    (n) => info.traitNames.has(n) || info.traitAliases.has(n),
  );
  const full = info.traitAliases.get(named) ?? named;
  return info.traitNames.has(full) ? full : undefined;
}

// What `t`, `Shape & Named`, says: the traits in the order of their names, each
// with what it is given, and the name of what is of them all. A trait that
// another of them refines asks for no more, and is left out.
function joined(
  info: Info,
  mod: Module,
  t: TypeExpr & { k: "name" },
): { name: string; traits: string[]; args: TypeExpr[] } {
  const all = t.args.map((of) => {
    const at = of as TypeExpr & { k: "name" };
    const trait = traitMeant(info, mod, at);
    if (trait === undefined) {
      const near = at.mod === undefined ? nearTrait(info, mod, at.name) : "";
      fail(at.pos, "unknown trait `" + at.name + "`" + near);
    }
    takesTypes(info, trait, at);
    return { trait, at };
  });
  const kept = all.filter(({ trait, at }, i) => {
    const by = all.find((o, j) =>
      o.trait === trait ? j < i : above(info, o.trait).includes(trait)
    );
    if (by !== undefined && at.args.length > 0) {
      fail(
        at.pos,
        "`" + at.name + "` is " +
          (by.trait === trait
            ? "joined twice"
            : "refined by `" + by.at.name + "`: leave it out"),
      );
    }
    return by === undefined;
  }).sort((a, b) => a.trait < b.trait ? -1 : 1);
  return {
    name: kept.length === 1
      ? kept[0].trait
      : kept.map(({ trait, at }) =>
        trait + (at.args.length === 0 ? "" : "'" + at.args.length)
      ).join("&"),
    traits: kept.map(({ trait }) => trait),
    args: kept.flatMap(({ at }) => at.args),
  };
}

// The traits that `trait` refines, as they are written: `refined` before what
// each refines is known.
function above(info: Info, trait: string, out: string[] = []): string[] {
  const { mod, supers } = info.traitNames.get(trait)!;
  for (const s of supers) {
    const of = traitMeant(info, mod, s);
    if (of === undefined || out.includes(of)) continue;
    out.push(of);
    above(info, of, out);
  }
  return out;
}

// Declares the hidden trait of every `Shape & Named` of the program, which
// refines those and asks for nothing more.
function declareJoins(program: Program, info: Info) {
  for (const { mod, t } of program.joins) {
    const { name, traits, args } = joined(info, mod, t);
    if (info.traitNames.has(name)) continue;
    const params = args.map((_, i) => "%" + (i + 1));
    info.traitNames.set(name, {
      name,
      short: name,
      mod,
      pos: t.pos,
      tparams: params.map((name) => ({ name, pos: t.pos, bounds: [] })),
      supers: [],
      methods: [],
    });
    let from = 0;
    info.traits.set(name, {
      name,
      short: name,
      methods: [],
      params,
      defaults: new Map(),
      supers: traits,
      superArgs: traits.map((of) => {
        const n = info.traitNames.get(of)!.tparams.length;
        return params.slice(from, from += n).map((name): Type => ({
          k: "param",
          name,
        }));
      }),
    });
  }
}

// Fails if `name`, written where a type is asked for, is a trait or another
// name of one, which is no type to make a value of by its fields.
function notTrait(
  info: Info,
  mod: Module,
  q: string | undefined,
  name: string,
  pos: Pos,
) {
  const trait = (n: string) =>
    info.traitNames.has(n) || info.traitAliases.has(n);
  const full = standard(info, mod, q, name, pos, trait);
  if (trait(full)) {
    fail(
      pos,
      "`" + (q === undefined ? name : shownName(full)) +
        "` is a trait: `" + (q === undefined ? name : shownName(full)) +
        "(x)` makes a value of it of any `x` that has it",
    );
  }
  if (q === undefined && name === "Character") {
    fail(pos, "unknown type `Character`; it is `Grapheme` since 0.6.3");
  }
  if (q === undefined && (name === "JSValue" || name === "JSWorld")) {
    const adt = (n: string) => info.adts.has(n);
    if (adt(standard(info, mod, q, name, pos, adt))) return;
    fail(
      pos,
      "`" + name + "` needs a JavaScript engine: build with `--js`",
    );
  }
}

// Fails unless `full`, named at `pos` in a file of `mod`, is that module's
// own or one that its module exports.
function reach(info: Info, mod: Module, full: string, pos: Pos) {
  const home = info.local.get(full);
  if (home !== undefined && home !== mod.name) {
    fail(
      pos,
      (setsName(full)
        ? "the `set` of `" + shownName(full.slice(0, -1))
        : "`" + shownName(full)) + "` is not exported by its module",
    );
  }
}

// Whether what `mod` declares without `export` is its own: all but the
// standard library's, which is everyone's.
function keeps(mod: Module): boolean {
  return mod.name !== "core";
}

// The first thing in `t` that its module does not export, if there is one.
function unexported(info: Info, t: Type): string | undefined {
  t = prune(t);
  if (t.k === "array") return unexported(info, t.elem);
  if (t.k === "fn") {
    return [...t.params, t.ret].map((p) => unexported(info, p)).find((n) =>
      n !== undefined
    );
  }
  if (t.k !== "adt") return undefined;
  if (info.local.has(t.name)) return t.name;
  const of = joinedOf(heldBy(t.name) ?? "").find((of) => info.local.has(of));
  if (of !== undefined) return of;
  return t.args.map((a) => unexported(info, a)).find((n) => n !== undefined);
}

// What a file exports, other files read the type of, so that type can
// have nothing in it that the file keeps: fails if `types` or `traits`,
// which `short` at `pos` is declared with, have.
function exportable(
  info: Info,
  short: string,
  pos: Pos,
  types: Type[],
  traits: string[] = [],
) {
  const kept =
    types.map((t) => unexported(info, t)).find((n) => n !== undefined) ??
      traits.find((t) => info.local.has(t));
  if (kept !== undefined) {
    fail(
      pos,
      "`" + short + "` is exported, but `" + shownName(kept) +
        "` in its type is not",
    );
  }
}

// Functions of `core` that every module can call by their bare name, along
// with the functions of core's traits.
const STANDARD_FNS = [
  "bytes",
  "say",
  "input",
  "readLine",
  "args",
  "readFile",
  "writeFile",
  "makeDirectory",
  "readDirectory",
  "removeFile",
  "removeDirectory",
  "fileInfo",
  "warn",
  "print",
  "eprint",
  // The functions of JavaScript's `Math`, for any float type.
  "abs",
  "acos",
  "acosh",
  "asin",
  "asinh",
  "atan",
  "atan2",
  "atanh",
  "cbrt",
  "ceil",
  "cos",
  "cosh",
  "exp",
  "expm1",
  "floor",
  "hypot",
  "log",
  "log10",
  "log1p",
  "log2",
  "max",
  "min",
  "pow",
  "round",
  "sign",
  "sin",
  "sinh",
  "sqrt",
  "tan",
  "tanh",
  "trunc",
  // C11's `conj` and `cproj` of a complex number.
  "conj",
  "proj",
  // And its `random`, a Float64.
  "random",
  // A Promise that is resolved after some time.
  "sleep",
  "fetch",
  // The eval library's, when a program has it.
  "eval",
];

// Top-level variables of `core` that every module can read by their bare
// name: the eval library's `global`, when a program has it.
const STANDARD_GLOBALS = ["global"];

// The instructions WebAssembly has for a float, of one operand and of two,
// which core.tsugi calls as `sqrt64`, `min32` and so on.
export const MATH_ONE = ["sqrt", "abs", "ceil", "floor", "trunc", "nearest"];
export const MATH_TWO = ["min", "max", "copysign"];
function mathIntrinsics(): Record<string, { params: Type[]; ret: Type }> {
  const out: Record<string, { params: Type[]; ret: Type }> = {};
  for (const [size, t] of [["64", FLOAT], ["32", FLOAT32]] as const) {
    for (const op of MATH_ONE) out[op + size] = { params: [t], ret: t };
    for (const op of MATH_TWO) out[op + size] = { params: [t, t], ret: t };
  }
  return out;
}

// What a Buffer keeps its elements by: `loadI16(at)` is the Int16 at a place
// in memory, and `storeI16(at, x)` puts one there. Each is an instruction of
// WebAssembly's, here without its `load` or `store`: the type it is of, and
// what comes after the word.
export const IN_MEMORY: Record<string, { ty: Type; op: string; as: string }> = {
  Byte: { ty: BYTE, op: "i64", as: "8_u" },
  I8: { ty: { k: "sized", signed: true, bits: 8 }, op: "i64", as: "8_s" },
  I16: { ty: { k: "sized", signed: true, bits: 16 }, op: "i64", as: "16_s" },
  I32: { ty: { k: "sized", signed: true, bits: 32 }, op: "i64", as: "32_s" },
  I64: { ty: INT, op: "i64", as: "" },
  U8: { ty: { k: "sized", signed: false, bits: 8 }, op: "i64", as: "8_u" },
  U16: { ty: { k: "sized", signed: false, bits: 16 }, op: "i64", as: "16_u" },
  U32: { ty: { k: "sized", signed: false, bits: 32 }, op: "i64", as: "32_u" },
  U64: { ty: { k: "sized", signed: false, bits: 64 }, op: "i64", as: "" },
  F32: { ty: FLOAT32, op: "f32", as: "" },
  F64: { ty: FLOAT, op: "f64", as: "" },
  VI8x16: { ty: { k: "vec", shape: "i8x16" }, op: "v128", as: "" },
  VI16x8: { ty: { k: "vec", shape: "i16x8" }, op: "v128", as: "" },
  VI32x4: { ty: { k: "vec", shape: "i32x4" }, op: "v128", as: "" },
  VI64x2: { ty: { k: "vec", shape: "i64x2" }, op: "v128", as: "" },
  VF32x4: { ty: { k: "vec", shape: "f32x4" }, op: "v128", as: "" },
  VF64x2: { ty: { k: "vec", shape: "f64x2" }, op: "v128", as: "" },
};
function memoryIntrinsics(): Record<string, { params: Type[]; ret: Type }> {
  const out: Record<string, { params: Type[]; ret: Type }> = {};
  for (const [name, { ty }] of Object.entries(IN_MEMORY)) {
    out["load" + name] = { params: [INT], ret: ty };
    out["store" + name] = { params: [INT, ty], ret: UNIT };
  }
  return out;
}

// What bigint_js.tsugi calls: the BigInt of a JavaScript engine, each a
// function of the host's. The `BigInt` of that file is one of the
// engine's, a value that only these make and take.
function jsIntrinsics(): Record<string, { params: Type[]; ret: Type }> {
  const J: Type = { k: "adt", name: "core.BigInt", args: [] };
  const P: Type = { k: "adt", name: "core.JSPromise", args: [] };
  const V: Type = { k: "adt", name: "core.JSValue", args: [] };
  const out: Record<string, { params: Type[]; ret: Type }> = {
    jsFromI64: { params: [INT], ret: J },
    jsToI64: { params: [J], ret: INT },
    jsToF64: { params: [J], ret: FLOAT },
    jsNeg: { params: [J], ret: J },
    jsAbs: { params: [J], ret: J },
    jsNot: { params: [J], ret: J },
    jsEquals: { params: [J, J], ret: BOOL },
    jsLess: { params: [J, J], ret: BOOL },
    jsSign: { params: [J], ret: INT },
    jsShiftLeft: { params: [J, INT], ret: J },
    jsShiftRight: { params: [J, INT], ret: J },
    jsPow: { params: [J, INT], ret: J },
    jsPowModulo: { params: [J, J, J], ret: J },
    jsBits: { params: [J], ret: INT },
    jsHash: { params: [J], ret: INT },
    jsText: { params: [J, INT], ret: BYTES },
    jsParse: { params: [BYTES], ret: J },
    // And what promise_js.tsugi calls: the engine's Promise, its timers
    // and its `fetch`. A function of the program's that waits for one of
    // them goes by a number, which the host gives back to `asyncCall`.
    jsPromise: { params: [], ret: P },
    jsResolve: { params: [P], ret: UNIT },
    jsThen: { params: [P, INT], ret: UNIT },
    jsLater: { params: [INT], ret: UNIT },
    jsAfter: { params: [FLOAT, INT], ret: UNIT },
    jsFetch: { params: [BYTES], ret: P },
    jsFetchSet: { params: [INT, BYTES], ret: UNIT },
    jsFetchStatus: { params: [P], ret: INT },
    jsFetchText: { params: [P, INT], ret: BYTES },
    // And value_js.tsugi: what crosses to the functions of a JavaScript
    // module and back, and the Promise one of them gave.
    jsString: { params: [BYTES], ret: V },
    jsUTF8: { params: [V], ret: BYTES },
    jsData: { params: [V], ret: BYTES },
    jsShow: { params: [V], ret: BYTES },
    jsKind: { params: [V], ret: BYTES },
    jsTruth: { params: [V], ret: BOOL },
    jsFloat: { params: [V], ret: FLOAT },
    jsInt: { params: [V], ret: INT },
    jsNatural: { params: [V], ret: INT },
    jsWhole: { params: [V, INT, INT], ret: INT },
    jsBig: { params: [V], ret: J },
    jsSame: { params: [V, V], ret: BOOL },
    jsNumber: { params: [FLOAT], ret: V },
    jsBool: { params: [BOOL], ret: V },
    jsBytes: { params: [BYTES], ret: V },
    jsOfBig: { params: [J], ret: V },
    jsIsBytes: { params: [V], ret: BOOL },
    jsWorld: { params: [], ret: V },
    jsEvaluate: { params: [V, V], ret: BOOL },
    jsGive: { params: [V], ret: UNIT },
    jsCall: { params: [V], ret: BOOL },
    jsOutcome: { params: [], ret: V },
    jsAdopt: { params: [V], ret: P },
    jsSettled: { params: [P], ret: V },
    jsWait: { params: [V], ret: P },
    jsReached: { params: [P], ret: BOOL },
    // And of a library, whose functions JavaScript calls.
    jsUnsigned: { params: [INT], ret: V },
    jsFill: { params: [P, V], ret: UNIT },
    jsGiven: { params: [P], ret: V },
  };
  for (const op of ["Add", "Sub", "Mul", "Div", "Rem", "And", "Or", "Xor"]) {
    out["js" + op] = { params: [J, J], ret: J };
  }
  return out;
}

// What core.tsugi and the eval library alone may call: functions of the
// hand-written runtime.
export const INTRINSICS: Record<string, { params: Type[]; ret: Type }> = {
  floatBits: { params: [FLOAT], ret: INT },
  floatBits32: { params: [FLOAT32], ret: INT },
  floatFromBits: { params: [INT], ret: FLOAT },
  floatFromBits32: { params: [INT], ret: FLOAT32 },
  floatHex: { params: [FLOAT], ret: BYTES },
  ...mathIntrinsics(),
  readFd: { params: [INT], ret: BYTES },
  readSome: { params: [INT], ret: BYTES },
  readError: { params: [], ret: INT },
  open: { params: [BYTES], ret: INT },
  close: { params: [INT], ret: INT },
  create: { params: [BYTES], ret: INT },
  makeDir: { params: [BYTES], ret: INT },
  removeAt: { params: [BYTES, INT], ret: INT },
  infoAt: { params: [BYTES], ret: BYTES },
  openDir: { params: [BYTES], ret: INT },
  readDir: { params: [INT, INT], ret: BYTES },
  openFile: { params: [BYTES, INT], ret: INT },
  fileSize: { params: [INT], ret: INT },
  readAt: { params: [INT, INT, INT], ret: BYTES },
  writeAt: { params: [INT, INT, BYTES], ret: INT },
  readMem: { params: [INT, INT, INT, INT], ret: INT },
  writeMem: { params: [INT, INT, INT, INT], ret: INT },
  memPages: { params: [], ret: INT },
  memGrow: { params: [INT], ret: INT },
  memFill: { params: [INT, INT, INT], ret: UNIT },
  memCopy: { params: [INT, INT, INT], ret: UNIT },
  ...memoryIntrinsics(),
  writeFd: { params: [INT, BYTES], ret: INT },
  argCount: { params: [], ret: INT },
  arg: { params: [INT], ret: BYTES },
  randomBits: { params: [], ret: INT },
  clockNow: { params: [], ret: INT },
  clockTime: { params: [], ret: INT },
  clockSleep: { params: [INT], ret: UNIT },
  // New Bytes of so many zeros, and Bytes copied into them at a place:
  // what `joined` makes its result in, at once. Nothing else is let change
  // Bytes, and these only Bytes that nothing else has seen.
  bytesNew: { params: [INT], ret: BYTES },
  // What a walk over a Text has found, put into it, though it is a `let`.
  textNoted: {
    params: [{ k: "adt", name: "core.Text", args: [] }, INT, INT],
    ret: UNIT,
  },
  bitsLeading: { params: [INT], ret: INT },
  bitsTrailing: { params: [INT], ret: INT },
  bitsOn: { params: [INT], ret: INT },
  bytesFill: { params: [INT, BYTE], ret: BYTES },
  decimalBelow: { params: [INT], ret: BYTES },
  bytesCopy: { params: [BYTES, INT, BYTES], ret: UNIT },
  // What the eval library unwinds with: `raise(why)` leaves every function
  // up to the nearest `catching(f)`, which hands back `why`, or '' if `f`
  // finished.
  raise: { params: [BYTES], ret: UNIT },
  // Stops the program, saying why, as `exit` ends it: it does not return.
  trap: { params: [BYTES], ret: UNIT },
  catching: { params: [{ k: "fn", params: [], ret: UNIT }], ret: BYTES },
  ...jsIntrinsics(),
};

// What takes a closure that says which of two goes first, with the name
// `by` or without it.
// What is said of `_` where a value is wanted.
const NAMELESS = "`_` names nothing: a value that is used is given a name";
const TAKES_ORDER = ["sorted", "sort", "min", "max"];

// The names of parameters that pick another function than `full` does:
// `radix` for `toText`, as there is a `toTextRadix`.
function pickedBy(info: Info, full: string | undefined): string[] {
  if (full === undefined) return [];
  const found: string[] = [];
  for (const [name, f] of info.fns) {
    if (!name.startsWith(full) || !/^[A-Z]/.test(name.slice(full.length))) {
      continue;
    }
    const label = name[full.length].toLowerCase() +
      name.slice(full.length + 1);
    if (f.names?.includes(label)) found.push(label);
  }
  return found.sort();
}

// The name of a field as it is written: the first of a tuple, `_0`, is `0`.
function asNumber(name: string): string {
  return /^_[0-9]+$/.test(name) ? name.slice(1) : name;
}
// What a message says of the parameters a function has, where it is given
// another: `names`, of which those that begin with `_` cannot be given.
function itHas(names: string[]): string {
  const shown = [...new Set(names)].filter((n) => /^[^_%]/.test(n))
    .map((n) => "`" + n + "`");
  if (shown.length === 0) return "";
  const last = shown.pop()!;
  return "; it has " +
    (shown.length > 0 ? shown.join(", ") + " and " : "") + last;
}

// The functions renamed, in 0.4.0 where a method that makes another type
// became `toX()`: where the new name is there, a message says it.
const RENAMED: Record<string, [string, string]> = {
  text: ["toText", "0.4.0"],
  array: ["toArray", "0.4.0"],
  bits: ["toBits", "0.4.0"],
  json: ["toJSON", "0.4.0"],
  randomElement: ["picked", "0.5.4"],
  removing: ["removed", "0.5.4"],
  findFrom: ["indexOf", "0.5.4"],
  uppered: ["uppercased", "0.6.4"],
  lowered: ["lowercased", "0.6.4"],
  upper: ["uppercase", "0.6.4"],
  lower: ["lowercase", "0.6.4"],
  codepoints: ["codePoints", "0.8.0"],
};
// What is said of a Result that nothing looks at.
const UNASKED = "this may have failed, and nothing asks whether it has: " +
  "`try` before it hands the error on, `.value!` after it stops the program, " +
  "and `let _ =` before it lets it be";
// And what other languages call it.
const KNOWN_AS: Record<string, string[]> = {
  contains: ["includes", "has"],
  find: ["indexOf"],
  length: ["count"],
  size: ["count"],
  append: ["push"],
  toUpperCase: ["uppercased"],
  toLowerCase: ["lowercased"],
  toString: ["toText"],
  any: ["some"],
  all: ["every"],
  hasPrefix: ["startsWith"],
  hasSuffix: ["endsWith"],
  split: ["splitted"],
  join: ["joined"],
  substring: ["sliced"],
  firstIndex: ["findIndex"],
  subtracting: ["difference"],
};
// What is a RegExp's and not of what it looks through.
const OF_REGEXPS: Record<string, string> = {
  matchAll: "re.matchAll(s)",
  match: "re.exec(s)",
  test: "re.test(s)",
  search: "re.exec(s)?.index",
};
// The same of a variable and of a function that belongs to no type.
const VALUES_KNOWN_AS: Record<string, string> = {
  null: "nil",
  undefined: "nil",
  print: "say",
  println: "say",
  printf: "say",
  puts: "say",
  loop: "while true { ... }",
  zip: "xs.zip(ys)",
};
// The same of a type.
const TYPES_KNOWN_AS: Record<string, string> = {
  Double: "F64",
  Integer: "I64",
  Boolean: "Bool",
  Char: "Grapheme",
  Void: "()",
  List: "[T]",
  Vec: "[T]",
  HashMap: "[K:V]",
  HashSet: "[T:]",
  Optional: "T?",
  Maybe: "T?",
};
function unknownType(
  info: Info,
  mod: Module,
  pos: Pos,
  name: string,
): never {
  const now = Object.hasOwn(TYPES_KNOWN_AS, name)
    ? "; it is `" + TYPES_KNOWN_AS[name] + "`"
    : nearType(info, mod, name);
  return fail(pos, "unknown type `" + name + "`" + now);
}
// The types that every file has and that a slip may be meant for.
const STANDARD_TYPES = [
  "Any",
  "Array",
  "BigInt",
  "Bool",
  "Byte",
  "Bytes",
  "Complex",
  "Date",
  "Dict",
  "Duration",
  "Float32",
  "Float64",
  "Grapheme",
  "Int64",
  "Iterator",
  "JSON",
  "Option",
  "Promise",
  "Random",
  "Range",
  "RegExp",
  "Result",
  "SION",
  "Set",
  "Text",
];
// The same of a type: one of this file's, or one of those.
function nearType(info: Info, mod: Module, name: string): string {
  const all = [...STANDARD_TYPES];
  for (const full of [...info.adts.keys(), ...info.aliases.keys()]) {
    const short = full.slice(full.lastIndexOf(".") + 1);
    if (full === bare(mod, short)) all.push(short);
  }
  return near(name, all);
}
function knownAs(name: string): string {
  if (name === "defer") {
    return "; there is none: what is to be done last is written last";
  }
  return Object.hasOwn(VALUES_KNOWN_AS, name)
    ? "; it is `" + VALUES_KNOWN_AS[name] + "`"
    : "";
}
// Whether `a` is `b` but for one slip: a letter more, a letter less, another
// letter, or two side by side in the other order.
function slip(a: string, b: string): boolean {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = a.length;
  let k = b.length;
  while (j > i && k > i && a[j - 1] === b[k - 1]) {
    j--;
    k--;
  }
  const m = j - i;
  const n = k - i;
  // Of three letters, another one makes another word.
  return m + n === 1 || m === 1 && n === 1 && a.length > 3 ||
    m === 2 && n === 2 && a[i] === b[i + 1] && a[i + 1] === b[i];
}
// What a message says after that there is no `name`, if one of `all` is
// nearly that.
function near(name: string, all: Iterable<string>): string {
  if (name.length < 3) return "";
  const found = [...all].filter((n) =>
    n.length > 2 && /^[A-Za-z][A-Za-z0-9]*$/.test(n) && slip(name, n)
  );
  return found.length === 0 ? "" : "; did you mean `" + found.sort()[0] + "`?";
}
// Whether the float pattern `a` fits nothing that `b` does not. A literal of a
// Float32 is looked at as that of a Float64 is.
function floatsWithin(
  a: Pattern & { k: "float" },
  b: Pattern & { k: "float" },
): boolean {
  if (b.lo !== undefined) {
    if (a.lo === undefined || floatOf(a.lo) < floatOf(b.lo)) return false;
  }
  if (b.hi === undefined) return true;
  if (a.hi === undefined) return false;
  const [mine, theirs] = [floatOf(a.hi), floatOf(b.hi)];
  return mine < theirs || mine === theirs && (b.closed || !a.closed);
}
// A number that orders the float literal `e` among others: its bits, as a
// Float32 if it is to be one, turned about below zero.
function floatOf(e: Expr & { k: "float" }, t?: Type): bigint {
  const single = t?.k === "float32";
  const n = BigInt(single ? e.bits32 : e.bits);
  return n < 0n ? -(1n << (single ? 31n : 63n)) - n : n;
}
// The same as `renamed` says of a name that `m` is nearly.
function nearlyRenamed(m: string, has: (now: string) => boolean): string {
  for (const k of ["forEach", ...Object.keys(KNOWN_AS)]) {
    if (m.length < 3 || !slip(m, k)) continue;
    const now = renamed(k, has);
    if (now !== "") return now;
  }
  return "";
}
// The same of a trait: one of this file's, or one of core's.
function nearTrait(info: Info, mod: Module, name: string): string {
  const all: string[] = [];
  for (const full of [...info.traitNames.keys(), ...info.traitAliases.keys()]) {
    if (full.includes("&")) continue;
    const short = full.slice(full.lastIndexOf(".") + 1);
    if (full === bare(mod, short) || full === "core." + short) all.push(short);
  }
  return near(name, all);
}
function renamed(m: string, has: (now: string) => boolean): string {
  if (m === "forEach" && has("map")) {
    return "; it is a loop, `for x in xs { ... }`";
  }
  if (Object.hasOwn(RENAMED, m) && has(RENAMED[m][0])) {
    return "; it is `" + RENAMED[m][0] + "` since " + RENAMED[m][1];
  }
  const now = Object.hasOwn(KNOWN_AS, m) ? KNOWN_AS[m].find(has) : undefined;
  return now === undefined ? "" : "; it is `" + now + "`";
}

// What makes anew what a function that changes its value makes of it:
// where a type has it, a message says so.
const ANEW: Record<string, string> = {
  slice: "sliced",
  splice: "spliced",
  push: "pushed",
  _pushAll: "pushed",
  unshift: "unshifted",
  pick: "picked",
  insert: "inserted",
  remove: "removed",
  merge: "merged",
  reverse: "reversed",
  sort: "sorted",
  sortBy: "sorted",
  shuffle: "shuffled",
  trim: "trimmed",
  trimStart: "trimmedStart",
  trimEnd: "trimmedEnd",
  padStart: "paddedStart",
  padEnd: "paddedEnd",
  uppercase: "uppercased",
  lowercase: "lowercased",
  title: "titled",
  ucfirst: "ucfirsted",
  lcfirst: "lcfirsted",
  fold: "folded",
  normalize: "normalized",
  escape: "escaped",
  unescape: "unescaped",
  repeat: "repeated",
  replace: "replaced",
  replaceAll: "replacedAll",
};
// What a message says of it, `full` being the function that changes.
function anew(info: Info, full: string): string {
  if (full.startsWith("%")) full = "Array::" + full.slice(1);
  const cut = full.lastIndexOf("::");
  if (cut < 0) return "";
  const head = full.slice(0, cut);
  const m = full.slice(cut + 2);
  if (!Object.hasOwn(ANEW, m)) return "";
  const now = ANEW[m];
  const has = now === "sliced" && (head === "Array" || head === "Bytes") ||
    fnOf(info, head, now) !== undefined ||
    inherited(info, head, now) !== undefined;
  return has ? "; `" + now + "` gives a new one" : "";
}

// Refuses to take what `e` gives, where it is a call of a function that
// changes a value and so gives nothing, and one makes a new one.
function gives(info: Info, e: Expr) {
  if (e.k !== "call" || e.direct === undefined) return;
  const made = anew(info, e.direct);
  if (made === "" || e.ty === undefined || opened(e.ty).k !== "unit") return;
  const m = e.direct.slice(e.direct.lastIndexOf(":") + 1);
  const shown: Record<string, string> = {
    "%push": "push",
    _pushAll: "push",
    sortBy: "sort",
  };
  fail(
    e.pos,
    "`" + (shown[m] ?? m) + "` changes the one it is " +
      "called on, and gives nothing" + made,
  );
}

// What else gives a new value and does nothing beside, of core's: no name
// here is one that changes a value.
const FRESH = [
  "splitted",
  "joined",
  "filter",
  "prefix",
  "prefixWhile",
  "zip",
  "union",
  "intersection",
  "difference",
  "symmetricDifference",
];

// What a message says of a function that makes anew, `full`, where nothing
// takes what it gives: what changes the value itself, if its type has it.
// `undefined` where it is no such function.
// `on` is the type it is called on, where a trait gives it.
function unused(info: Info, full: string, on: Type): string | undefined {
  if (full.startsWith("%")) full = "Array::" + full.slice(1);
  const cut = full.lastIndexOf("::");
  if (cut < 0) return undefined;
  const m = full.slice(cut + 2) === "sortedBy" ? "sorted" : full.slice(cut + 2);
  const owner = full.slice(0, cut);
  if (
    FRESH.includes(m) &&
      (owner === "Array" || owner === "Bytes" || owner.startsWith("core.")) ||
    owner === "core.RegExp" && m.startsWith("replace")
  ) return "`" + m + "` gives a new value, which is not used";
  const now = Object.keys(ANEW).find((k) => ANEW[k] === m);
  if (now === undefined || info.fns.get(full)?.changes) return undefined;
  const head = info.traits.has(full.slice(0, cut))
    ? typeHead(on)
    : full.slice(0, cut);
  const has = fnOf(info, head, now) !== undefined ||
    (head === "Array" || head === "Bytes") && CHANGING.includes(now);
  return "`" + m + "` gives a new one, which is not used" +
    (has ? "; `" + now + "` changes the one it is called on" : "");
}

function traitName(info: Info, mod: Module, ref: TraitRef): string {
  const named = standard(
    info,
    mod,
    ref.mod,
    ref.name,
    ref.pos,
    (n) => info.traits.has(n) || info.traitAliases.has(n),
  );
  const full = info.traitAliases.get(named) ?? named;
  if (!info.traits.has(full)) {
    const alias = info.aliases.get(
      standard(info, mod, ref.mod, ref.name, ref.pos, (n) => isType(info, n)),
    );
    if (alias !== undefined) {
      fail(
        ref.pos,
        "`" + ref.name + "` is no trait, but another name for the type `" +
          showType(aliasType(info, alias)) + "`",
      );
    }
    const near = ref.mod === undefined ? nearTrait(info, mod, ref.name) : "";
    fail(ref.pos, "unknown trait `" + ref.name + "`" + near);
  }
  return full;
}

// The extension of the type `adt`'s for a trait that gives all that `d`, an
// extension derived for it, would: `extend Named { let
// .toText():Text { .name } }`. Not one that asks something of the trait's
// parameters, which it may not have here.
function instead(
  info: Info,
  d: ImplDecl,
  adt: AdtInfo,
): ImplInfo | undefined {
  const t = traitsOf(info, adt.name).find((t) =>
    d.methods.every((m) => {
      const given = info.traits.get(t)!.defaults.get(m.short);
      if (given === undefined) return false;
      const home = info.local.get(given);
      return (home === undefined || home === d.mod.name) &&
        info.fns.get(given)!.bounds
          .slice(1, 1 + info.traits.get(t)!.params.length)
          .every((b) => b.length === 0);
    })
  );
  return t === undefined ? undefined : implOf(info, t, adt.name);
}

// Of the extensions derived for structs and unions, those kept: each for
// a trait that the type has not been given otherwise, and that all of its
// fields are of. What that asks of a type parameter becomes the bound of
// the extension's. A field of a type derived for is of the trait while
// that extension is kept, so that a type may hold itself.
function derivable(info: Info, derived: ImplDecl[]): Set<ImplDecl> {
  type Wish = {
    d: ImplDecl;
    trait: string;
    adt: AdtInfo;
    types: Type[];
    // What the fields ask of the type parameters: `A core.Hashable`.
    asks: string[];
    kept: boolean;
    // The extension for a trait that gives what this one would.
    from?: ImplInfo;
  };
  const wishes: Wish[] = derived.map((d) => {
    const trait = traitName(info, d.mod, d.trait!);
    const adt = info.adts.get(d.derived!)!;
    const named = (adt.fields ?? []).map((f) => f.name);
    // A function of the type's own, or a field, of the name it would give.
    const taken = d.methods.some((m) =>
      info.fns.has(adt.name + "::" + m.short) || named.includes(m.short)
    );
    let kept = !taken && !info.impls.has(implKey(trait, adt.name));
    // What one of its traits gives every type goes before what would be
    // derived, and asks nothing of the fields.
    const from = kept ? instead(info, d, adt) : undefined;
    if (from !== undefined) {
      // What that extension asks of the type parameters is asked here too, if
      // it is what a derived one can ask: traits of the standard library that
      // take nothing. If not, one that refines `trait` leaves the type without
      // it, so that the program has to say what it asks.
      const plain = from.bounds.flat().every((b) => b.startsWith("core.")) &&
        from.boundArgs.flat(2).length === 0;
      if (plain) d.methods = [];
      else if (refined(info, from.trait).includes(trait)) kept = false;
    }
    const given = d.methods.length === 0;
    return {
      d,
      trait,
      adt,
      types: given
        ? []
        : adt.fields?.map((f) => f.ty) ?? adt.ctors.flatMap((c) => c.fields),
      asks: [],
      kept,
      from: given ? from : undefined,
    };
  });
  const wish = (trait: string, head: string) =>
    wishes.find((w) => w.kept && w.trait === trait && w.adt.name === head);
  // Whether `t` is of `trait`, given what is added to `asks`.
  const of = (trait: string, t: Type, asks: string[]): boolean => {
    if (t.k === "param") {
      if (!trait.startsWith("core.")) return false;
      const ask = t.name + " " + trait;
      if (!asks.includes(ask)) asks.push(ask);
      return true;
    }
    const head = typeHead(t);
    if (head === undefined) return false;
    const args = t.k === "adt" ? t.args : t.k === "array" ? [t.elem] : [];
    const impl = implOf(info, trait, head);
    if (impl !== undefined) {
      return impl.tparams.every((p, i) =>
        impl.bounds[i].every((b, j) =>
          impl.boundArgs[i][j].length === 0 &&
          of(b, args[impl.args.indexOf(p)], asks)
        )
      );
    }
    const w = wish(trait, head);
    return w !== undefined &&
      w.adt.params.every((p, i) =>
        w.asks.every((ask) =>
          !ask.startsWith(p + " ") || of(ask.slice(p.length + 1), args[i], asks)
        )
      );
  };
  for (let again = true; again;) {
    again = false;
    for (const w of wishes) {
      if (!w.kept) continue;
      const asks: string[] = [];
      w.from?.bounds.forEach((bs, i) => {
        for (const b of bs) {
          const ask = w.adt.params[i] + " " + b;
          if (!asks.includes(ask)) asks.push(ask);
        }
      });
      w.kept = w.types.every((t) => of(w.trait, t, asks)) &&
        refined(info, w.trait).every((s) =>
          info.impls.has(implKey(s, w.adt.name)) ||
          wish(s, w.adt.name) !== undefined
        );
      asks.sort();
      if (!w.kept || asks.join() !== w.asks.join()) again = true;
      w.asks = asks;
    }
  }
  const kept = new Set<ImplDecl>();
  for (const w of wishes) {
    if (!w.kept) continue;
    for (const p of w.d.tparams) {
      for (const ask of w.asks) {
        if (!ask.startsWith(p.name + " ")) continue;
        const short = ask.slice(p.name.length + 1 + "core.".length);
        p.bounds.push({ name: short, mod: "STD", pos: p.pos, args: [] });
      }
    }
    kept.add(w.d);
  }
  return kept;
}

function boundsOf(tparams: TypeParam[], info: Info, mod: Module): string[][] {
  return tparams.map((p) => bounded(p, info, mod).map(([name]) => name));
}

// The traits a type parameter is bounded by: those written, each followed
// by those it refines, directly or not, and each once: with the one that
// is written.
function bounded(
  p: TypeParam,
  info: Info,
  mod: Module,
): [string, TraitRef][] {
  const out: [string, TraitRef][] = [];
  for (const b of p.bounds) {
    const name = traitName(info, mod, b);
    if (!out.some(([n]) => n === name)) out.push([name, b]);
    for (const s of refined(info, name)) {
      if (!out.some(([n]) => n === s)) out.push([s, b]);
    }
  }
  return out;
}

// Every trait that `trait` refines, directly or through another.
export function refined(info: Info, trait: string): string[] {
  const out: string[] = [];
  const visit = (t: string) => {
    for (const s of info.traits.get(t)?.supers ?? []) {
      if (!out.includes(s)) {
        out.push(s);
        visit(s);
      }
    }
  };
  visit(trait);
  return out;
}

// `bounds`, the traits of a type parameter, with those that ask for `m`
// first: what a type has of its own is called, before what an extension of
// one of the traits gives every type.
function asking(info: Info, bounds: string[], m: string): string[] {
  if (bounds.length < 2) return bounds;
  const asks = (b: string) => info.fns.get(b + "::" + m)?.method !== undefined;
  return [
    ...bounds.filter(asks),
    ...ownFirst(bounds.filter((b) => !asks(b))),
  ];
}

// The types a trait is given where it is named, `Sequence<E>`; `names` are
// the type parameters in scope.
function traitArgs(
  ref: TraitRef,
  info: Info,
  mod: Module,
  names: string[],
): Type[] {
  const trait = info.traits.get(traitName(info, mod, ref))!;
  if (ref.args.length !== trait.params.length) {
    fail(
      ref.pos,
      "`" + ref.name + "` takes " + trait.params.length +
        " type argument(s), found " + ref.args.length,
    );
  }
  return ref.args.map((a) => resolveType(info, mod, names, a));
}

function boundArgsOf(
  tparams: TypeParam[],
  info: Info,
  mod: Module,
  names: string[],
): Type[][][] {
  return tparams.map((p) =>
    bounded(p, info, mod).map(([name, b]) =>
      refinedArgs(
        info,
        traitName(info, mod, b),
        traitArgs(b, info, mod, names),
        name,
      )
    )
  );
}

// What `trait`, given `args`, gives `to`: itself, or one it refines.
function refinedArgs(
  info: Info,
  trait: string,
  args: Type[],
  to: string,
): Type[] {
  if (trait === to) return args;
  const of = info.traits.get(trait)!;
  const n = of.supers.findIndex((s) =>
    s === to || refined(info, s).includes(to)
  );
  const env = bind(of.params, args);
  return refinedArgs(
    info,
    of.supers[n],
    of.superArgs[n].map((t) => subst(t, env)),
    to,
  );
}

// The function that `head` has through one of its traits' extensions.
// What puts elements in, takes them out or orders them is for an array: a
// Text is one value, though it can be walked by its graphemes.
const OF_ARRAYS = [
  "push",
  "pushed",
  "pop",
  "shift",
  "unshift",
  "unshifted",
  "splice",
  "spliced",
  "pick",
  "picked",
  "shuffle",
  "shuffled",
  "reverse",
  "reversed",
  "sort",
  "sorted",
  "sortedBy",
];
function inherited(
  info: Info,
  head: string | undefined,
  m: string,
): string | undefined {
  if (head === undefined) return undefined;
  if (head === STRING && OF_ARRAYS.includes(m)) return undefined;
  for (const trait of traitsOf(info, head)) {
    const full = info.traits.get(trait)!.defaults.get(m);
    if (full !== undefined) return full;
  }
  return undefined;
}

// `Trait<A, B>` as it is shown in an error.
function showTrait(short: string, args: Type[]): string {
  return showNamed(short, args);
}

// Whether `full` is the name of a type or of another name for one.
function isType(info: Info, full: string): boolean {
  return info.adts.has(full) || info.aliases.has(full);
}

// The aliases being worked out, the outermost first.
const aliasPath: AliasInfo[] = [];

// The type a `typealias` stands for. One that names itself in what it
// holds, `recursive typealias VI = [VI:]`, is there a type of its own name,
// which `selfNamed` opens. Each alias on the way round must be `recursive`.
function aliasType(info: Info, a: AliasInfo): Type {
  if (a.ty !== undefined) return a.ty;
  if (a.busy) {
    if (a.params.length > 0) {
      fail(a.pos, "`" + a.name + "`, which has type parameters, names itself");
    }
    for (const b of aliasPath.slice(aliasPath.indexOf(a))) b.round = true;
    a.named = true;
    return { k: "adt", name: a.name, args: [] };
  }
  a.busy = true;
  aliasPath.push(a);
  const outer = selfType;
  selfType = undefined;
  a.ty = resolveType(info, a.mod, a.params, a.target);
  selfType = outer;
  aliasPath.pop();
  a.busy = false;
  if (a.named) {
    const top = prune(a.ty);
    if (top.k === "adt" && top.name === a.name) {
      fail(a.pos, "`" + a.name + "` is another name for itself");
    }
    if (
      top.k !== "array" &&
      (top.k !== "adt" || top.name === "core.Option" || top.name === LINK)
    ) {
      fail(
        a.pos,
        "`" + a.name + "`, which names itself, must be an array, a map, " +
          "a set or another type with arguments: not an optional, a link " +
          "or a function",
      );
    }
    selfNamed.set(a.name, a.ty);
  }
  if (a.round && !a.recursive) {
    fail(
      a.pos,
      "`" + a.name + "` names itself: declare it `recursive typealias " +
        a.short + "`",
    );
  }
  return a.ty;
}

// The type of the values of `trait`, given `args`, whatever type each is of,
// as `pos` names it: a struct of what is held, kept as an `Any` keeps it, and
// of a table of functions that do with it what the trait asks for. It is of
// the trait too, and has the trait's parameters.
function heldType(info: Info, trait: string, args: Type[], pos: Pos): Type {
  const name = trait + HELD;
  if (!info.adts.has(name)) {
    const { mod, tparams } = info.traitNames.get(trait)!;
    const params = tparams.map((p) => p.name);
    const made = (name: string): AdtInfo => ({
      name,
      pos,
      params,
      ctors: [],
      fields: [],
      home: mod.name,
    });
    info.adts.set(name, made(name));
    info.adts.set(trait + "%table", made(trait + "%table"));
    // As an `Any`, it can be written whatever it holds.
    isOf(info, name, params, "core.Textable", []);
    const home = info.local.get(trait);
    if (home !== undefined) info.local.set(name, home);
    comparing(info, trait);
    info.held.push({ trait, pos });
    if (info.holds) holding(info, trait, pos);
  }
  return { k: "adt", name, args };
}

// Makes the type of the values of `trait` one that has `==`, and one of keys,
// if what it refines is. What is derived for a struct that holds one asks.
function comparing(info: Info, trait: string) {
  const { params } = info.adts.get(trait + HELD)!;
  const all = [trait, ...refined(info, trait)];
  for (const t of [EQUATABLE, "core.Hashable"]) {
    if (all.includes(t)) isOf(info, trait + HELD, params, t, []);
  }
}

// The type that `t` names, which is `trait`'s.
function heldNamed(
  info: Info,
  mod: Module,
  tparams: string[],
  t: TypeExpr & { k: "name" },
  trait: string,
): Type {
  takesTypes(info, trait, t);
  const args = t.args.map((a) => resolveType(info, mod, tparams, a));
  return heldType(info, trait, args, t.pos);
}

// Fails unless `t`, which names `trait`, gives it as many types as it takes.
function takesTypes(
  info: Info,
  trait: string,
  t: TypeExpr & { k: "name" },
) {
  const { length } = info.traitNames.get(trait)!.tparams;
  if (t.args.length !== length) {
    fail(
      t.pos,
      "`" + (t.mod === undefined ? "" : t.mod + ".") + t.name + "` takes " +
        length + " type argument(s), found " + t.args.length,
    );
  }
}

// Makes the type `head`, of the parameters `tparams`, of `trait`.
function isOf(
  info: Info,
  head: string,
  tparams: string[],
  trait: string,
  traitArgs: Type[],
) {
  info.impls.set(implKey(trait, head), {
    trait,
    head,
    tparams,
    bounds: tparams.map(() => []),
    boundArgs: tparams.map(() => []),
    args: tparams,
    traitArgs,
    methods: new Map(),
  });
  info.conforms.set(head, [...(info.conforms.get(head) ?? []), trait]);
}

// Whether `t` has a `Self` in it.
function hasSelf(t: Type): boolean {
  t = prune(t);
  return t.k === "param"
    ? t.name === "Self"
    : t.k === "array"
    ? hasSelf(t.elem)
    : t.k === "adt"
    ? t.args.some(hasSelf)
    : t.k === "fn" && (t.params.some(hasSelf) || hasSelf(t.ret));
}

// What `trait` and those that it refines ask for, each once, by its short
// name, with the function that stands for it.
//
// But not the `toText` of Textable, which it has as an `Any` has it: that
// writes a Text between quotes in a collection. Nor the `equals` of Equatable:
// the other value may be of another type, and is then not equal.
function wants(info: Info, trait: string): Map<string, FnSig> {
  const out = new Map<string, FnSig>();
  const all = [trait, ...refined(info, trait)];
  const written = all.includes("core.Textable");
  for (const t of all) {
    for (const m of info.traits.get(t)!.methods) {
      if (out.has(m) || written && m === "toText") continue;
      if (t === EQUATABLE) continue;
      out.set(m, info.fns.get(t + "::" + m)!);
    }
  }
  return out;
}

// What `trait` and those that it refines ask for by one name and each in a way
// of its own, which no one function can be, if there is such: the two traits
// and the name.
function clash(
  info: Info,
  trait: string,
): [string, string, string] | undefined {
  const args = info.traits.get(trait)!.params
    .map((name): Type => ({ k: "param", name }));
  const found = new Map<string, [string, string]>();
  for (const t of [trait, ...refined(info, trait)]) {
    const of = info.traits.get(t)!;
    const env = bind(of.params, refinedArgs(info, trait, args, t));
    for (const m of of.methods) {
      const f = info.fns.get(t + "::" + m)!;
      const is = [
        showType(subst(
          { k: "fn", params: f.params, ret: f.ret, vars: f.vars },
          env,
        )),
        f.self === true,
        f.prop === true,
        f.changes === true,
        f.variadic === true,
      ].join(" ");
      const was = found.get(m);
      if (was === undefined) found.set(m, [t, is]);
      else if (was[1] !== is) return [was[0], t, m];
    }
  }
  return undefined;
}

const EQUATABLE = "core.Equatable";
const HELD_ANY: Type = { k: "adt", name: "core.AnyHeld", args: [] };

// Settles what the type of the values of `trait` holds and has, or fails if
// what the trait asks for cannot be asked of a value of an unknown type.
function holding(info: Info, trait: string, pos: Pos) {
  const { short: called, params: own } = info.traits.get(trait)!;
  const short = showNamed(called, []);
  const args: Type[] = own.map((name) => ({ k: "param", name }));
  const self: Type = { k: "adt", name: trait + HELD, args };
  const table = info.adts.get(trait + "%table")!;
  const none = own.map(() => []);
  const generic = { tparams: own, bounds: none, boundArgs: none };
  const add = (m: string, params: Type[], ret: Type, vars?: boolean[]) =>
    table.fields!.push({ name: m, ty: { k: "fn", params, ret, vars } });
  for (const [m, f] of wants(info, trait)) {
    const set = m.startsWith("[") && m.endsWith("=");
    const no = !f.self && !set
      ? "is asked of a type, and not of a value"
      : f.tparams.length > 1 + info.traits.get(f.method!.trait)!.params.length
      ? "has type parameters of its own"
      : f.params.slice(1).some(hasSelf)
      ? "takes another `Self`, which may be of another type"
      : hasSelf(f.ret) && prune(f.ret).k !== "param"
      ? "gives a `Self` within another type"
      : m === "toText" && (f.params.length > 1 || f.prop || f.changes ||
          showType(f.ret) !== "Text")
      ? "is not as that of `Textable`"
      : undefined;
    if (no !== undefined) {
      fail(
        pos,
        "`" + short + "` cannot be a type: its `" +
          (f.self || set ? "" : "::") +
          (isMaker(m) ? m.slice(m.indexOf("(")) : m) + "` " + no,
      );
    }
  }
  const two = clash(info, trait);
  if (two !== undefined) {
    const [a, b, m] = two;
    fail(
      pos,
      "`" + short + "` cannot be a type: `" + info.traits.get(a)!.short +
        "` and `" + info.traits.get(b)!.short + "` both ask for `" + m +
        "`, each of another type",
    );
  }
  for (const [m, f] of wants(info, trait)) {
    const set = m.startsWith("[") && m.endsWith("=");
    const of = f.method!.trait;
    const given = refinedArgs(info, trait, args, of);
    const env = bind(["Self", ...info.traits.get(of)!.params], [
      self,
      ...given,
    ]);
    const params = f.params.map((t) => subst(t, env));
    const ret = subst(f.ret, env);
    const mut = f.changes === true || set;
    const rest = params.slice(1);
    const others = rest.map((_, i) => f.vars?.[i + 1] === true);
    const vars = mut || others.includes(true) ? [mut, ...others] : undefined;
    add(m, [HELD_ANY, ...rest], ret, vars);
    info.fns.set(self.name + "::" + m, {
      ...generic,
      params,
      ret,
      self: f.self,
      vars: f.vars,
      changes: f.changes,
      variadic: f.variadic,
      defaults: f.defaults,
      names: f.names,
      prop: f.prop,
      owner: self,
    });
  }
  const any: Type = { k: "adt", name: ANY, args: [] };
  add("%any", [HELD_ANY], any);
  add("%twice", [HELD_ANY], HELD_ANY);
  add("%own", [HELD_ANY], HELD_ANY);
  const equal = [trait, ...refined(info, trait)].includes(EQUATABLE);
  if (equal) {
    add("%same", [HELD_ANY, HELD_ANY], BOOL);
    add("%equal", [HELD_ANY, any], BOOL);
  }
  info.adts.get(self.name)!.fields!.push(
    { name: "%table", ty: { k: "adt", name: table.name, args } },
    { name: "%held", ty: HELD_ANY },
  );
  const supers = refined(info, trait);
  const param: Type = { k: "param", name: "%T" };
  // Nothing is said to be of a hidden trait: it is of those that are joined.
  const all = joinedOf(trait).length > 0 ? supers : [trait, ...supers];
  const bounds = [all, ...none];
  const boundArgs = [
    all.map((s) => refinedArgs(info, trait, args, s)),
    ...none,
  ];
  const tparams = ["%T", ...own];
  info.fns.set(trait + "%table", {
    tparams,
    bounds,
    boundArgs,
    params: [],
    ret: { k: "adt", name: table.name, args },
  });
  info.fns.set(trait + "%of", {
    tparams,
    bounds,
    boundArgs,
    params: [param],
    ret: self,
  });
  const plain = (name: string, params: Type[], ret: Type, prop = false) =>
    info.fns.set(name, {
      ...generic,
      params,
      ret,
      self: name.includes("::"),
      prop,
      names: params.map(() => "self"),
      owner: name.includes("::") ? self : undefined,
    });
  plain(trait + "%any", [self], any);
  const its: Type = { k: "adt", name: table.name, args };
  plain(trait + "%twice", [its, HELD_ANY], HELD_ANY);
  if (equal) {
    plain(trait + "%equal", [self, any], BOOL);
    plain(self.name + "::equals", [self, self], BOOL);
  }
  const text = self.name + "::toText";
  if (!info.fns.has(text)) {
    plain(text, [self], { k: "adt", name: STRING, args: [] });
  }
  const typeName = self.name + "::typeName";
  if (
    !info.fns.has(typeName) &&
    !all.some((t) => info.traits.get(t)!.defaults.has("typeName"))
  ) plain(typeName, [self], { k: "adt", name: STRING, args: [] }, true);
  info.conforms.set(self.name, []);
  for (const t of all) {
    isOf(info, self.name, own, t, refinedArgs(info, trait, args, t));
    const { methods } = info.impls.get(implKey(t, self.name))!;
    for (const m of info.traits.get(t)!.methods) {
      methods.set(m, self.name + "::" + m);
    }
  }
  if (!all.includes("core.Textable")) {
    info.conforms.get(self.name)!.push("core.Textable");
    info.impls.get(implKey("core.Textable", self.name))!.methods
      .set("toText", text);
  }
}

// The functions of the type of the values of `trait`, whose signatures
// `holding` settled. The checker goes by those, not by what types are
// written here.
function holder(info: Info, trait: string): FnDecl[] {
  const { mod, pos } = info.traitNames.get(trait)!;
  const own: TypeExpr = { k: "name", pos, name: "%T", args: [] };
  const theirs = info.traits.get(trait)!.params
    .map((name) => ({ name, pos, bounds: [] }));
  const v = (name: string): Expr => ({ k: "var", pos, name });
  const at = (e: Expr, name: string): Expr => ({
    k: "field",
    pos,
    e,
    name,
    namePos: pos,
  });
  const call = (callee: Expr, ...args: Expr[]): Expr => ({
    k: "call",
    pos,
    callee,
    args,
  });
  const lets = (
    name: string,
    init: Expr,
    mut = false,
    ann?: TypeExpr,
  ): Stmt => ({ k: "let", pos, name, init, mut, ann });
  const does = (e: Expr): Stmt => ({ k: "expr", pos, e, semi: true });
  const block = (stmts: Stmt[], tail?: Expr): Expr => ({
    k: "block",
    pos,
    stmts,
    tail,
  });
  const param = (name: string, mut = false): Param => ({
    name,
    pos,
    ty: own,
    mut,
  });
  const by = (e: Expr, mut?: boolean): Expr => mut ? { k: "inout", pos, e } : e;
  const fn = (
    name: string,
    short: string,
    params: Param[],
    body: Expr,
    more: Partial<FnDecl> = {},
  ): FnDecl => ({
    name,
    short,
    mod,
    pos,
    tparams: theirs,
    params,
    body,
    ...more,
  });
  const generic = { tparams: [{ name: "%T", pos, bounds: [] }, ...theirs] };
  const type = trait + HELD;
  const me: Type = {
    k: "adt",
    name: type,
    args: theirs.map(({ name }) => ({ k: "param", name })),
  };
  const out: FnDecl[] = [];
  const fields: FieldInit[] = [];
  const taken = (from = "%h") => call(v("%unhold"), v(from));
  for (const [m, f] of wants(info, trait)) {
    const set = m.endsWith("=");
    const subscript = m.startsWith("[");
    const mut = f.changes === true || subscript && set;
    const names = f.params.slice(1).map((_, i) => "%p" + (i + 1));
    const vars = names.map((_, i) => f.vars?.[i + 1] === true);
    // `s.area(x)` is `s.%table.area(s.%held, x)`.
    out.push(fn(
      type + "::" + m,
      m,
      [param("self", mut), ...names.map((n, i) => param(n, vars[i]))],
      block(
        [
          ...mut
            ? [
              lets("%mine", at(at(v("self"), "%table"), "%own")),
              does({
                k: "assign",
                pos,
                target: at(v("self"), "%held"),
                value: call(v("%mine"), at(v("self"), "%held")),
              }),
            ]
            : [],
          lets("%do", at(at(v("self"), "%table"), m)),
        ],
        call(
          v("%do"),
          by(at(v("self"), "%held"), mut),
          ...names.map((n, i) => by(v(n), vars[i])),
        ),
      ),
      {
        self: f.self,
        prop: f.prop,
        selfTy: me,
      },
    ));
    // And that of the table does it with what is held, as a `T`.
    const last = names.length - 1;
    const place = subscript
      ? { k: "index", pos, e: v("%x"), i: v("%p1") } as Expr
      : at(v("%x"), set ? m.slice(0, -1) : m);
    const does1: Expr = set
      ? { k: "assign", pos, target: place, value: v(names[last]) }
      : subscript || f.prop
      ? place
      : call(
        place,
        ...names.map((n, i) =>
          f.variadic && i === last
            ? { k: "unary", pos, op: SPREAD, e: v(n) } as Expr
            : by(v(n), vars[i])
        ),
      );
    const stmts = [lets("%x", taken(), mut, own)];
    const back = does({
      k: "assign",
      pos,
      target: v("%h"),
      value: call(v("%put"), v("%x")),
    });
    const nothing = prune(f.ret).k === "unit";
    if (nothing) stmts.push(does(does1));
    else if (mut) stmts.push(lets("%r", does1));
    if (mut) stmts.push(back);
    fields.push({
      name: m,
      pos,
      value: {
        k: "lambda",
        pos,
        params: [
          { name: "%h", pos, mut },
          ...names.map((name, i) => ({ name, pos, mut: vars[i] })),
        ],
        body: block(stmts, nothing ? undefined : mut ? v("%r") : does1),
      },
    });
  }
  for (
    const [name, make] of [
      ["%any", { k: "ctor", pos, name: "Any", mod: "STD", args: [v("%x")] }],
      ["%twice", call(v("%hold"), v("%x"))],
      ["%own", call(v("%own"), v("%x"))],
    ] as [string, Expr][]
  ) {
    fields.push({
      name,
      pos,
      value: {
        k: "lambda",
        pos,
        params: [{ name: "%h", pos, mut: false }],
        body: block([lets("%x", taken(), false, own)], make),
      },
    });
  }
  // Whether what is held is equal to what another value of the same table
  // holds, which is of the same type, and whether to what an `Any` holds.
  const equal = info.fns.has(trait + "%equal");
  const binary = (l: Expr, op: string, r: Expr): Expr => ({
    k: "binary",
    pos,
    op,
    l,
    r,
  });
  const compared = (name: string, stmts: Stmt[], body: Expr): FieldInit => ({
    name,
    pos,
    value: {
      k: "lambda",
      pos,
      params: ["%h", "%o"].map((name) => ({ name, pos, mut: false })),
      body: block([lets("%x", taken(), false, own), ...stmts], body),
    },
  });
  if (equal) {
    fields.push(
      compared(
        "%same",
        [lets("%y", taken("%o"), false, own)],
        binary(v("%x"), "==", v("%y")),
      ),
      compared("%equal", [], call(v("%equal"), v("%x"), v("%o"))),
    );
  }
  const short = info.traits.get(trait)!.short;
  const record = (name: string, fields: FieldInit[]): Expr => ({
    k: "record",
    pos,
    name,
    fields,
  });
  const asAny = block(
    [lets("%do", at(at(v("self"), "%table"), "%any"))],
    call(v("%do"), at(v("self"), "%held")),
  );
  out.push(
    fn(
      trait + "%table",
      "%table",
      [],
      block([], record(short + "%table", fields)),
      generic,
    ),
    fn(
      trait + "%of",
      "%of",
      [param("%x")],
      block(
        [],
        record(short + HELD, [
          { name: "%table", pos, value: call(v("%table")) },
          { name: "%held", pos, value: call(v("%hold"), v("%x")) },
        ]),
      ),
      generic,
    ),
    fn(trait + "%any", "%any", [param("self")], asAny),
    // What a copy of the value has: what is held is then held twice.
    fn(
      trait + "%twice",
      "%twice",
      [param("%t"), param("%h")],
      block(
        [lets("%do", at(v("%t"), "%twice"))],
        call(v("%do"), v("%h")),
      ),
    ),
  );
  if (equal) {
    out.push(
      fn(
        trait + "%equal",
        "%equal",
        [param("self"), param("%o")],
        block(
          [lets("%do", at(at(v("self"), "%table"), "%equal"))],
          call(v("%do"), at(v("self"), "%held"), v("%o")),
        ),
      ),
      fn(
        type + "::equals",
        "equals",
        [param("self"), param("%o")],
        block([lets("%t", at(v("self"), "%table"))], {
          k: "if",
          pos,
          cond: binary(v("%t"), "===", at(v("%o"), "%table")),
          then: block(
            [lets("%do", at(v("%t"), "%same"))],
            call(v("%do"), at(v("self"), "%held"), at(v("%o"), "%held")),
          ),
          else: block(
            [],
            call(
              v(trait + "%equal"),
              v("self"),
              { k: "ctor", pos, name: "Any", mod: "STD", args: [v("%o")] },
            ),
          ),
        }),
        { self: true, selfTy: me },
      ),
    );
  }
  // And what it has as an `Any` has it.
  for (const m of ["toText", "typeName"]) {
    const f = info.fns.get(type + "::" + m);
    if (f === undefined || wants(info, trait).has(m)) continue;
    const place = at(call(v(trait + "%any"), v("self")), m);
    out.push(fn(
      type + "::" + m,
      m,
      [param("self")],
      block([], f.prop ? place : call(place)),
      { self: true, prop: f.prop, selfTy: me },
    ));
  }
  return out;
}

function resolveType(
  info: Info,
  mod: Module,
  tparams: string[],
  t: TypeExpr,
): Type {
  if (t.k === "fn") {
    return {
      k: "fn",
      params: t.params.map((p) => resolveType(info, mod, tparams, p)),
      ret: t.ret === undefined ? UNIT : resolveType(info, mod, tparams, t.ret),
      vars: t.vars,
    };
  }
  if (t.name === "&") {
    const { name, args } = joined(info, mod, t);
    const given = args.map((a) => resolveType(info, mod, tparams, a));
    return heldType(info, name, given, t.pos);
  }
  let arity = 0;
  let ty: Type;
  if (t.mod === undefined && t.name === "Self") {
    if (selfType === undefined) {
      fail(
        t.pos,
        "`Self` only means something inside a type, a trait or an extension",
      );
    }
    if (t.args.length !== 0) fail(t.pos, "`Self` takes no type arguments");
    return selfType;
  }
  const full = t.std
    ? "core." + t.name
    : standard(info, mod, t.mod, t.name, t.pos, (n) => isType(info, n));
  const shown = t.mod === undefined ? t.name : full;
  const alias = t.std || (t.mod === undefined && tparams.includes(t.name))
    ? undefined
    : info.aliases.get(full);
  if (alias !== undefined) {
    if (t.args.length !== alias.params.length) {
      fail(
        t.pos,
        "`" + shown + "` takes " + alias.params.length +
          " type argument(s), found " + t.args.length,
      );
    }
    const args = t.args.map((a) => resolveType(info, mod, tparams, a));
    return subst(aliasType(info, alias), bind(alias.params, args));
  }
  if (t.mod !== undefined || t.std) {
    const adt = info.adts.get(full);
    if (adt === undefined) {
      const trait = t.std ? undefined : traitMeant(info, mod, t);
      if (trait !== undefined) return heldNamed(info, mod, tparams, t, trait);
      if (!t.std) notTrait(info, mod, t.mod, t.name, t.pos);
      fail(t.pos, "unknown type `" + shownName(full) + "`");
    }
    arity = adt.params.length;
    const args = t.args.map((a) => resolveType(info, mod, tparams, a));
    ty = { k: "adt", name: full, args, labels: t.labels };
  } else if (tparams.includes(t.name)) ty = { k: "param", name: t.name };
  else if (INT_NAMES.includes(t.name)) ty = INT_TYPES[t.name];
  else if (t.name === "Byte") ty = BYTE;
  else if (FLOAT_NAMES.includes(t.name)) ty = FLOAT;
  else if (FLOAT32_NAMES.includes(t.name)) ty = FLOAT32;
  else if (vecNamed(t.name) !== undefined) ty = vecNamed(t.name)!;
  else if (UNSIZED[t.name] !== undefined) fail(t.pos, UNSIZED[t.name]);
  else if (t.name === "Bool") ty = BOOL;
  else if (t.name === "Bytes") ty = BYTES;
  else if (t.name === "Unit") ty = UNIT;
  else if (t.name === "Array") {
    arity = 1;
    if (t.args.length === 1) {
      ty = { k: "array", elem: resolveType(info, mod, tparams, t.args[0]) };
    } else ty = UNIT; // replaced by the arity error below
  } else {
    const adt = info.adts.get(full);
    if (adt === undefined) {
      const trait = traitMeant(info, mod, t);
      if (trait !== undefined) return heldNamed(info, mod, tparams, t, trait);
      notTrait(info, mod, t.mod, t.name, t.pos);
      unknownType(info, mod, t.pos, t.name);
    }
    arity = adt.params.length;
    const args = t.args.map((a) => resolveType(info, mod, tparams, a));
    ty = { k: "adt", name: full, args };
  }
  if (t.args.length !== arity) {
    const names = info.adts.get(full)?.params ?? ["T"];
    fail(
      t.pos,
      "`" + shown + "` takes " + arity + " type argument(s), found " +
        t.args.length +
        (t === targeted && t.args.length === 0
          ? "; write `extend " + shown + "<" + names.join(", ") + ">`"
          : ""),
    );
  }
  return ty;
}

// Whether a value of type `t` crosses to JavaScript and back: a number, a
// Bool, a Text, Bytes, a BigInt, or a value of JavaScript's own.
function crosses(t: Type): boolean {
  if (t.k === "adt") {
    return ["core.Text", "core.BigInt", "core.JSValue"].includes(t.name);
  }
  return ["int", "sized", "float", "float32", "bool"].includes(t.k) ||
    isBytes(t);
}

// What a module has of its own to give out: a library's functions have
// other names.
const GIVEN = ["memory", "asyncCall", "_error", "_initialize", "_start"];

// Fails if what a library gives out as `name`, a function or a variable as
// `its` says, cannot be called so.
function nameGiven(pos: Pos, its: string, name: string) {
  if (GIVEN.includes(name)) {
    fail(pos, its + "is not called `" + name + "`: the module has its own");
  }
  // `import()` of a module that has a `then` calls it, and waits for good.
  if (name === "then") {
    fail(
      pos,
      its + "is not called `then`: JavaScript takes what has one for a Promise",
    );
  }
}

// What `f` makes of each of `xs` in turn, one when the last is done with.
function* allOf<A, B>(xs: A[], f: (x: A) => B[]): Generator<B> {
  for (const x of xs) yield* f(x);
}

// What a library gives JavaScript for the variable `g`, which it exports: a
// function that calls the one it holds, or in one built with `--js`, one
// that gives its value.
function givingValue(g: GlobalDecl, info: Info, js: boolean): FnDecl {
  const its = "an exported variable of a library ";
  nameGiven(g.pos, its, g.short);
  if (g.mut) {
    fail(
      g.pos,
      its + "is declared with `let`: JavaScript would not see a `var` change",
    );
  }
  const pos = g.pos;
  const ty = g.ty!;
  const held: Expr = { k: "var", pos, name: g.short };
  const made = (params: Param[], tail: Expr, sig: Partial<FnSig>) => {
    const name = g.name + "%given";
    info.fns.set(name, {
      tparams: [],
      bounds: [],
      params: [],
      ret: ty,
      ...sig,
    });
    const f: FnDecl = {
      name,
      short: g.short,
      mod: g.mod,
      exported: true,
      pos,
      tparams: [],
      params,
      body: { k: "block", pos, stmts: [], tail },
      gives: ty.k === "fn" ? "call" : "value",
    };
    return f;
  };
  if (ty.k === "fn") {
    const takes = info.globals.get(g.name)!.takes;
    const last = ty.params.length - 1;
    // The checker goes by the signature, not by the types written here.
    const params = ty.params.map((_, i): Param => ({
      name: "%p" + i,
      pos,
      ty: { k: "name", pos, name: "Self", args: [] },
      default: takes?.defaults?.[i],
      variadic: i === last && takes?.variadic === true,
      mut: ty.vars?.[i] === true,
    }));
    const args = params.map((p): Expr => ({ k: "var", pos, name: p.name }));
    const f = made(params, { k: "call", pos, callee: held, args }, {
      params: ty.params,
      ret: ty.ret,
      names: takes?.names,
    });
    giving(f, info.fns.get(f.name)!, js);
    return f;
  }
  const of = ty.k === "adt" && ty.name === "core.Promise" ? ty.args[0] : ty;
  const may = crosses(of) || (of !== ty && of.k === "unit");
  if (!js || !may) {
    fail(
      pos,
      its + "holds " +
        (js
          ? "a number, a `Bool`, a `Text`, a `Bytes`, a `BigInt`, a " +
            "`JSValue`, a `Promise` of one or of nothing, or a function"
          : "a function") +
        ", not " + showType(ty) + (!js && may ? "; with `--js` it may" : ""),
    );
  }
  return made([], held, {});
}

// A function that a library gives JavaScript takes numbers and `Bool`s, and
// gives one or nothing. In one built with `--js`, which has a JavaScript
// file beside it, whatever crosses to a JavaScript module does here too.
function giving(f: FnDecl, sig: FnSig, js: boolean) {
  const its = "an exported function of a library ";
  nameGiven(f.pos, its, f.short);
  if (f.tparams.length > 0) {
    fail(f.pos, its + "has no type parameters");
  }
  const plain = (t: Type) =>
    crosses(t) && (js || (t.k !== "adt" && !isBytes(t)));
  const what = js
    ? "a number, a `Bool`, a `Text`, a `Bytes`, a `BigInt` or a `JSValue`"
    : "a number or a `Bool`";
  const ret = sig.ret;
  const given = ret.k === "adt" && ret.name === "core.Promise"
    ? ret.args[0]
    : ret;
  // What `--js` would let through is told so.
  const more = (may: boolean) => !js && may ? "; with `--js` it may" : "";
  for (const [i, t] of sig.params.entries()) {
    const p = f.params[i];
    if (p.variadic) fail(p.pos, its + "has no variadic parameter");
    if (p.mut) fail(p.pos, its + "has no `var` parameter");
    if (plain(t)) continue;
    fail(
      p.ty.pos,
      its + "takes " + what + ", not " + showType(t) +
        more(crosses(t)),
    );
  }
  if (ret.k === "unit" || plain(ret)) return;
  if (js && (given.k === "unit" || plain(given))) return;
  fail(
    f.ret?.pos ?? f.pos,
    its + "gives " +
      (js
        ? what + ", a `Promise` of one or of nothing, or nothing"
        : "a number, a `Bool` or nothing") +
      ", not " + showType(ret) + more(given.k === "unit" || crosses(given)),
  );
}

// A function of a JavaScript module takes what crosses, and gives that,
// the Promise of that or of nothing, or nothing.
function crossing(f: FnDecl, sig: FnSig) {
  const what = "a number, a `Bool`, a `Text`, a `Bytes`, a `BigInt` or " +
    "a `JSValue`";
  for (const [i, t] of sig.params.entries()) {
    if (crosses(t)) continue;
    fail(
      f.params[i].ty.pos,
      "a function of a JavaScript module takes " + what + ", not " +
        showType(t),
    );
  }
  const ret = sig.ret;
  const given = ret.k === "adt" && ret.name === "core.Promise"
    ? ret.args[0]
    : ret;
  if (given.k === "unit" || crosses(given)) return;
  fail(
    f.ret!.pos,
    "a function of a JavaScript module gives " + what +
      ", a `Promise` of one or of nothing, or nothing, not " + showType(ret),
  );
}

export function check(program: Program): Info {
  selfType = undefined;
  selfNamed.clear();
  aliasPath.length = 0;
  const info: Info = {
    adts: new Map(),
    aliases: new Map(),
    ctors: new Map(),
    fns: new Map(),
    globals: new Map(),
    traits: new Map(),
    traitAliases: new Map(),
    traitNames: new Map(program.traits.map((d) => [d.name, d])),
    held: [],
    holds: false,
    impls: new Map(),
    conforms: new Map(),
    local: new Map(),
    makers: new Map(),
    shifted: [],
  };
  // The functions of a JavaScript module are the host's to call, which a
  // program built for a JavaScript engine has one that can.
  const used = program.fns.find((f) => f.js !== undefined);
  if (
    used !== undefined && !program.types.some((d) => d.name === "core.JSValue")
  ) {
    fail(
      used.js!.pos,
      "a program that uses a JavaScript module is built with `--js`",
    );
  }
  const given = new Set(givenOut(program));
  const out = (g: GlobalDecl) =>
    program.lib === true && g.exported === true && !g.member &&
    g.mod.name === "";
  if (program.lib && given.size === 0 && !program.globals.some(out)) {
    fail(
      { line: 1, col: 1 },
      "a library exports a function, with `export let`: this one has none",
    );
  }
  // What each module keeps to itself is known before any name is read.
  for (const d of [...program.types, ...program.aliases]) {
    if (!d.exported && keeps(d.mod)) info.local.set(d.name, d.mod.name);
  }
  for (const d of program.traits) {
    if (d.exported || !keeps(d.mod)) continue;
    info.local.set(d.name, d.mod.name);
    for (const m of d.methods) {
      info.local.set(d.name + "::" + m.name, d.mod.name);
    }
  }
  for (const d of program.fns) {
    if (d.local && keeps(d.mod)) info.local.set(d.name, d.mod.name);
  }
  // What a file uses by a bare name is something that the module declares
  // at its top and exports, and not what the file declares too.
  const declared = new Set<string>();
  for (
    const d of [
      ...program.types,
      ...program.aliases,
      ...program.traits,
      ...program.fns,
      ...program.globals.filter((g) => !g.member && !g.stmt),
    ]
  ) declared.add(d.name);
  for (const g of program.globals) {
    if (g.local && !g.member && keeps(g.mod)) {
      info.local.set(g.name, g.mod.name);
    }
  }
  for (const imp of program.imports) {
    for (const n of imp.names ?? []) {
      const full = qualify(imp.id, n.name);
      if (!declared.has(full)) {
        fail(n.pos, "module `" + imp.id + "` has no `" + n.name + "`");
      }
      reach(info, imp.by!, full, n.pos);
      if (BUILTIN_TYPES.includes(n.local)) {
        fail(n.at, "`" + n.local + "` is a built-in type");
      }
      if (BUILTIN_FNS.includes(n.local)) {
        fail(n.at, "`" + n.local + "` is a built-in function");
      }
      if (declared.has(qualify(imp.by!.name, n.local))) {
        fail(n.at, "`" + n.local + "` is declared here too");
      }
    }
  }

  // Declare every type name first so constructors can refer to any of them.
  for (const d of program.types) {
    if (UNSIZED[d.short] !== undefined) fail(d.pos, UNSIZED[d.short]);
    if (BUILTIN_TYPES.includes(d.short)) {
      fail(d.pos, "`" + d.short + "` is a built-in type");
    }
    if (info.adts.has(d.name)) {
      fail(d.pos, "type `" + d.name + "` is defined twice");
    }
    info.adts.set(d.name, {
      name: d.name,
      pos: d.pos,
      params: [],
      ctors: [],
      isEnum: d.isEnum,
      recursive: d.recursive,
      home: d.mod.name,
    });
  }
  // `typealias Textable = Textable` is another name for a trait, not
  // for a type.
  // One may name another, in any order.
  const traits = new Set(program.traits.map((d) => d.name));
  for (let more = true; more;) {
    more = false;
    for (const d of program.aliases) {
      const t = d.target;
      if (
        info.traitAliases.has(d.name) || d.tparams.length > 0 ||
        t.k !== "name" || t.args.length > 0
      ) continue;
      const full = standard(
        info,
        d.mod,
        t.mod,
        t.name,
        t.pos,
        (n) => traits.has(n) || info.traitAliases.has(n),
      );
      const trait = traits.has(full) ? full : info.traitAliases.get(full);
      if (trait !== undefined) {
        info.traitAliases.set(d.name, trait);
        more = true;
      }
    }
  }
  declareJoins(program, info);
  for (const d of program.aliases) {
    if (info.traitAliases.has(d.name)) {
      if (traits.has(d.name)) {
        fail(d.pos, "`" + d.name + "` is defined twice");
      }
      continue;
    }
    if (UNSIZED[d.short] !== undefined) fail(d.pos, UNSIZED[d.short]);
    if (BUILTIN_TYPES.includes(d.short)) {
      fail(d.pos, "`" + d.short + "` is a built-in type");
    }
    if (isType(info, d.name)) {
      fail(d.pos, "type `" + d.name + "` is defined twice");
    }
    info.aliases.set(d.name, {
      name: d.name,
      mod: d.mod,
      pos: d.pos,
      params: [],
      target: d.target,
      busy: false,
      recursive: d.recursive === true,
      short: d.short,
    });
  }
  for (const d of program.types) {
    for (const p of d.tparams) {
      if (p.bounds.length > 0) {
        const asked = d.tparams.map((p) =>
          p.name + (p.bounds.length === 0 ? "" : ":") +
          p.bounds.map((b) => b.name).join(" & ")
        );
        const plain = d.tparams.every((p) =>
          p.bounds.every((b) => b.args.length === 0 && b.mod === undefined)
        );
        fail(
          p.bounds[0].pos,
          "a type's parameters cannot have bounds; the extension that needs " +
            "one has it" + (plain
              ? ": `extend " + d.short + "<" + asked.join(", ") +
                "> { ... }`"
              : ""),
        );
      }
    }
    info.adts.get(d.name)!.params = typeParams(d.tparams, info, d.mod);
  }
  for (const d of program.aliases) {
    if (info.traitAliases.has(d.name)) continue;
    for (const p of d.tparams) {
      if (p.bounds.length > 0) {
        fail(p.bounds[0].pos, "a type's parameters cannot have bounds");
      }
    }
    info.aliases.get(d.name)!.params = typeParams(d.tparams, info, d.mod);
  }
  // Every type now has its name and its parameters, which is all that
  // another name for one needs.
  for (const a of info.aliases.values()) aliasType(info, a);
  const defaultsIn = new Map<string, Type>();
  for (const d of program.types) {
    const adt = info.adts.get(d.name)!;
    // Its fields may call it `Self`, with the parameters that it has, and so
    // may the functions that make their default values.
    selfType = {
      k: "adt",
      name: d.name,
      args: adt.params.map((name): Type => ({ k: "param", name })),
    };
    const made = [
      ...(d.fields ?? []).map((f) => f.default),
      ...d.ctors.flatMap((c) => c.defaults ?? []),
    ];
    for (const f of made) if (f !== undefined) defaultsIn.set(f, selfType);
    if (d.fields !== undefined) {
      adt.fields = [];
      for (const f of d.fields) {
        if (adt.fields.some((g) => g.name === f.name)) {
          fail(f.pos, "field `" + f.name + "` is defined twice");
        }
        const ty = resolveType(info, d.mod, adt.params, f.ty);
        adt.fields.push({
          name: f.name,
          ty,
          default: f.default,
          variadic: f.variadic,
        });
      }
      continue;
    }
    if (d.ctors.length === 0) {
      fail(d.pos, "type `" + d.name + "` has no constructors");
    }
    for (const c of d.ctors) {
      // A choice is named after its union: `Option.some`.
      const full = d.name + "." + c.name;
      if (info.ctors.has(full)) {
        fail(c.pos, "choice `." + c.name + "` is defined twice");
      }
      const fields = c.fields.map((t) =>
        resolveType(info, d.mod, adt.params, t)
      );
      for (const [n, name] of (c.names ?? []).entries()) {
        if (c.names!.indexOf(name) !== n) {
          fail(
            c.pos,
            "field `" + name + "` of `." + c.name + "` is defined twice",
          );
        }
      }
      const ctor: CtorInfo = {
        name: full,
        short: c.name,
        adt: d.name,
        fields,
        names: c.names,
        defaults: c.defaults,
      };
      info.ctors.set(full, ctor);
      adt.ctors.push(ctor);
    }
    for (const a of d.aliases ?? []) {
      if (
        adt.ctors.some((c) => c.short === a.name) || adt.aliases?.has(a.name)
      ) {
        fail(a.pos, "choice `." + a.name + "` is defined twice");
      }
      if (!adt.ctors.some((c) => c.short === a.of)) {
        fail(a.pos, "`" + d.short + "` has no choice `." + a.of + "`");
      }
      (adt.aliases ??= new Map()).set(a.name, a.of);
    }
  }
  selfType = undefined;
  noLoops(program.types, info);
  // Traits, and the functions their methods are.
  for (const d of program.traits) {
    if (BUILTIN_TYPES.includes(d.short)) {
      fail(d.pos, "`" + d.short + "` is a built-in type");
    }
    if (isType(info, d.name) || info.traits.has(d.name)) {
      fail(d.pos, "`" + d.name + "` is defined twice");
    }
    info.traits.set(d.name, {
      name: d.name,
      short: d.short,
      methods: [],
      params: [],
      defaults: new Map(),
      supers: [],
      superArgs: [],
    });
  }
  // What each trait refines, which refines nothing that refines it.
  for (const d of program.traits) {
    const supers: string[] = [];
    for (const r of d.supers) {
      const name = traitName(info, d.mod, r);
      if (supers.includes(name)) {
        fail(r.pos, "`" + r.name + "` is refined twice");
      }
      supers.push(name);
    }
    info.traits.get(d.name)!.supers = supers;
  }
  for (const { trait } of info.held) comparing(info, trait);
  for (const d of program.traits) {
    if (refined(info, d.name).includes(d.name)) {
      fail(d.pos, "`" + d.short + "` refines itself");
    }
  }
  // Every trait's parameters are known before a function of one names
  // another in a bound of its own: `let .zip<O:Sequence<X>, X>(o:O)`.
  for (const d of program.traits) {
    for (const p of d.tparams) {
      if (p.bounds.length > 0) {
        fail(p.bounds[0].pos, "a trait's parameters cannot have bounds");
      }
    }
    info.traits.get(d.name)!.params = typeParams(d.tparams, info, d.mod);
  }
  for (const d of program.traits) {
    const trait = info.traits.get(d.name)!;
    trait.superArgs = d.supers.map((r) =>
      traitArgs(r, info, d.mod, trait.params)
    );
  }
  for (const d of program.traits) {
    const self: Type = { k: "param", name: "Self" };
    selfType = self;
    const outer = info.traits.get(d.name)!.params;
    const given = outer.map((name): Type => ({ k: "param", name }));
    for (const m of d.methods) {
      // A trait's functions are named after it: `Textable::toText`.
      const full = d.name + "::" + m.name;
      if (info.fns.has(full)) {
        fail(m.pos, memberKind(m.name, m.prop) + " is defined twice");
      }
      // A function may add type parameters of its own to the trait's.
      const own = m.tparams ?? [];
      const names = outer.concat(typeParams(own, info, d.mod));
      for (const p of own) {
        if (names.indexOf(p.name) < outer.length) {
          fail(p.pos, "type parameter `" + p.name + "` is defined twice");
        }
      }
      const params = m.params.map((p) => resolveType(info, d.mod, names, p.ty));
      const ret = m.ret ? resolveType(info, d.mod, names, m.ret) : UNIT;
      if (m.name.startsWith("[") && !m.name.endsWith("=")) {
        // The subscripts it asks for are told apart by what they take.
        for (const other of info.traits.get(d.name)!.methods) {
          const f = info.fns.get(d.name + "::" + other)!;
          if (
            other.startsWith("[") && !other.endsWith("=") &&
            subscriptHead(f.params[1]) === subscriptHead(params[1])
          ) {
            fail(
              m.pos,
              "`" + d.short + "` already asks for a subscript that takes " +
                taken(params[1]) + ": `" + other + "`",
            );
          }
        }
      }
      if (isMaker(m.name)) makerFits(m, params, ret, self, d.short);
      info.fns.set(full, {
        tparams: ["Self", ...names],
        bounds: [[d.name], ...outer.map((): string[] => [])].concat(
          boundsOf(own, info, d.mod),
        ),
        boundArgs: [[given], ...outer.map((): Type[][] => [])].concat(
          boundArgsOf(own, info, d.mod, ["Self", ...names]),
        ),
        params,
        ret,
        method: { trait: d.name, short: m.name },
        self: m.self,
        vars: varsOf(m.params, m.self),
        changes: changes(m.params, m.self),
        variadic: m.params.at(-1)?.variadic,
        defaults: defaultsOf(m.params),
        names: m.params.map((p) => p.name),
        prop: m.prop,
      });
      info.traits.get(d.name)!.methods.push(m.name);
    }
    selfType = undefined;
  }
  // The type parameters in `t`, the type of a field, that have to be
  // Hashable for its default value: those in the keys of a map or a set, if
  // `own` says that `[:]` is written there, and those that the defaults of
  // a struct or a union in it ask that of. `[:]` is all there is to write of
  // such a type, so that nothing else asks it.
  function keyed(t: Type, own: boolean, seen: string[]): Set<string> {
    const out = new Set<string>();
    const all = (t: Type) => {
      if (t.k === "param") out.add(t.name);
      else if (t.k === "array") all(t.elem);
      else if (t.k === "adt") t.args.forEach(all);
    };
    const visit = (t: Type) => {
      if (t.k === "array") return visit(t.elem);
      if (t.k !== "adt") return;
      t.args.forEach(visit);
      if (t.name === "core.Dict" || t.name === "core.Set") {
        if (own) all(t.args[0]);
        return;
      }
      if (seen.includes(t.name)) return;
      seen.push(t.name);
      const adt = info.adts.get(t.name)!;
      const made: [Type, string | undefined][] = [
        ...(adt.fields ?? []).map((
          f,
        ): [Type, string | undefined] => [f.ty, f.default]),
        ...adt.ctors.flatMap((c) =>
          c.fields.map((
            f,
            n,
          ): [Type, string | undefined] => [f, c.defaults?.[n]])
        ),
      ];
      for (const [ty, name] of made) {
        if (name === undefined) continue;
        const asks = keyed(ty, emptied.has(name), seen);
        adt.params.forEach((p, n) => {
          if (asks.has(p)) all(t.args[n]);
        });
      }
      seen.pop();
    };
    visit(t);
    return out;
  }
  const emptied = new Set(
    program.fns.filter((f) => f.empties).map((f) => f.name),
  );
  for (const f of program.fns) {
    if (BUILTIN_FNS.includes(f.short)) {
      fail(f.pos, "`" + f.short + "` is a built-in function");
    }
    if (info.fns.has(f.name)) {
      fail(f.pos, "function `" + f.name + "` is defined twice");
    }
    if (f.self) {
      fail(f.params[0].pos, "only a function in an extension can take `self`");
    }
    selfType = f.selfTy = defaultsIn.get(f.name);
    if (selfType !== undefined && f.tparams.length > 0) {
      const of = typeParams(f.tparams, info, f.mod);
      const keys = keyed(resolveType(info, f.mod, of, f.ret!), f.empties!, []);
      f.tparams = f.tparams.map((p) => ({
        ...p,
        bounds: keys.has(p.name)
          ? [{ name: "Hashable", mod: "STD", pos: f.pos, args: [] }]
          : p.bounds,
      }));
    }
    const tparams = typeParams(f.tparams, info, f.mod);
    info.fns.set(f.name, {
      tparams,
      bounds: boundsOf(f.tparams, info, f.mod),
      boundArgs: boundArgsOf(f.tparams, info, f.mod, tparams),
      params: f.params.map((p) => resolveType(info, f.mod, tparams, p.ty)),
      ret: f.ret ? resolveType(info, f.mod, tparams, f.ret) : UNIT,
      vars: varsOf(f.params),
      variadic: f.params.at(-1)?.variadic,
      defaults: defaultsOf(f.params),
      names: f.params.map((p) => p.name),
    });
    if (f.js !== undefined) crossing(f, info.fns.get(f.name)!);
    if (given.has(f)) {
      giving(f, info.fns.get(f.name)!, program.js === true);
    }
    selfType = undefined;
  }
  // Impls. Each method is an ordinary function under a name of its own,
  // generic in the impl's type parameters.
  // core's come first, so that a second impl of a standard trait is
  // reported where the program wrote it.
  // Those the compiler derived for structs and unions come last, kept
  // where what the others give allows.
  // An enum's `all` and `parse` give way to the program's own, and so
  // come after them all.
  const impls = program.impls.filter((d) => d.mod.name === "core" && !d.spare)
    .concat(
      program.impls.filter((d) =>
        d.mod.name !== "core" && d.derived === undefined && !d.spare
      ),
      program.impls.filter((d) => d.derived !== undefined),
      program.impls.filter((d) => d.spare),
    );
  // An extension of a trait gives functions to every type of the trait.
  // Each is a function generic in `Self`, the trait's parameters and its
  // own. They are known before the types' own extensions are looked at.
  const extended = (d: ImplDecl): string | undefined => {
    const t = d.target;
    if (d.trait !== undefined || t.k !== "name") return undefined;
    if (t.mod === undefined && isType(info, bare(d.mod, t.name))) {
      return undefined;
    }
    const full = standard(
      info,
      d.mod,
      t.mod,
      t.name,
      t.pos,
      (n) => info.traits.has(n) || info.traitAliases.has(n),
    );
    const named = info.traitAliases.get(full) ?? full;
    return info.traits.has(named) ? named : undefined;
  };
  for (const d of impls) {
    const full = extended(d);
    if (full === undefined) continue;
    const trait = info.traits.get(full)!;
    // `extend Sequence<Element:Comparable>` names the trait's parameters
    // again, as it likes, and gives its functions only where they are
    // of those traits.
    const named = d.tparams.length > 0;
    if (named && d.tparams.length !== trait.params.length) {
      fail(
        d.target.pos,
        "`" + trait.short + "` takes " + trait.params.length +
          " type argument(s), found " + d.tparams.length,
      );
    }
    if (d.globals.length > 0) {
      fail(d.globals[0].pos, "a trait cannot have variables of its own");
    }
    const self: Type = { k: "param", name: "Self" };
    selfType = self;
    const mine = ["Self"].concat(
      named ? typeParams(d.tparams, info, d.mod) : trait.params,
    );
    const bounds = named
      ? boundsOf(d.tparams, info, d.mod)
      : trait.params.map((): string[] => []);
    const askedArgs = named
      ? boundArgsOf(d.tparams, info, d.mod, mine)
      : trait.params.map((): Type[][] => []);
    for (const m of d.methods) {
      if (m.maker) {
        fail(
          m.pos,
          "a constructor is of one type, and `" + trait.short +
            "` is a trait",
        );
      }
      // The `set` of a subscript is a function of the type, given the
      // variable to change.
      const setter = m.short.startsWith("[") && m.short.endsWith("=");
      if (!m.self && !m.operator && !setter) {
        fail(
          m.pos,
          "an extension of a trait gives functions of values and of " +
            "operators: `" + (m.prop ? "get" : "let") + " ." + m.short + "`",
        );
      }
      // The function of an operator is found from the type of a value it
      // is given, which is what `Self` is.
      if (
        m.operator &&
        !m.params.some((p) =>
          p.ty.k === "name" && p.ty.name === "Self" && p.ty.args.length === 0
        )
      ) {
        fail(
          m.pos,
          "the function of an operator that a trait gives takes a `Self`",
        );
      }
      const takes = m.short.startsWith("[")
        ? resolveType(info, d.mod, mine, m.params[1].ty)
        : undefined;
      // What the trait asks for may be given as well: a default, for the
      // types that have none of their own. It has a name of its own, for the
      // one that is called is the one asked for.
      const asks = trait.methods.find((n) =>
        takes === undefined
          ? n === m.short
          : n.startsWith("[") && n.endsWith("=") === setter &&
            subscriptHead(info.fns.get(full + "::" + n)!.params[1]) ===
              subscriptHead(takes)
      );
      const whose = full + (asks === undefined ? "" : "%") + "::";
      const name = whose + m.short;
      if (info.fns.has(name)) {
        fail(
          m.pos,
          "`" + trait.short + "` already has a " +
            memberKind(m.short, info.fns.get(name)!.prop),
        );
      }
      if (takes !== undefined && !setter) {
        // The subscripts of a trait, asked for or given, are told apart
        // by what they take, as a type's are.
        for (const [other, f] of info.fns) {
          if (
            other.startsWith(whose + "[") && other.endsWith("]") &&
            subscriptHead(f.params[1]) === subscriptHead(takes)
          ) {
            fail(
              m.pos,
              "`" + trait.short + "` already has a subscript that takes " +
                taken(takes) + ": `" + other.slice(whose.length) + "`",
            );
          }
        }
      }
      const outer: TypeParam[] = mine.map((name) => ({
        name,
        pos: m.pos,
        bounds: [],
      }));
      const all = outer.concat(m.tparams);
      const names = mine.concat(typeParams(m.tparams, info, d.mod));
      for (const p of m.tparams) {
        if (names.indexOf(p.name) < outer.length) {
          fail(p.pos, "type parameter `" + p.name + "` is defined twice");
        }
      }
      const given = mine.slice(1).map((name): Type => ({ k: "param", name }));
      // `Self` has the traits this one refines too.
      const supers = refined(info, full);
      // A default is what a type has by the trait: it is there wherever the
      // trait is. Anything else is exported by itself.
      const settles = asks !== undefined ||
        supers.some((s) => info.fns.has(s + "::" + m.short));
      const home = settles
        ? info.local.get(full)
        : m.local && keeps(d.mod)
        ? d.mod.name
        : undefined;
      if (home !== undefined) info.local.set(name, home);
      info.fns.set(name, {
        tparams: names,
        bounds: [[full, ...supers], ...bounds].concat(
          boundsOf(m.tparams, info, d.mod),
        ),
        boundArgs: [
          [given, ...supers.map((s) => refinedArgs(info, full, given, s))],
          ...askedArgs,
        ].concat(boundArgsOf(m.tparams, info, d.mod, names)),
        params: m.params.map((p) => resolveType(info, d.mod, names, p.ty)),
        ret: m.ret ? resolveType(info, d.mod, names, m.ret) : UNIT,
        self: m.self === true,
        vars: varsOf(m.params, m.self === true),
        changes: changes(m.params, m.self === true),
        variadic: m.params.at(-1)?.variadic,
        defaults: defaultsOf(m.params),
        names: m.params.map((p) => p.name),
        prop: m.prop,
      });
      if (asks !== undefined) {
        const wanted = info.fns.get(full + "::" + asks)!;
        const got = info.fns.get(name)!;
        // Both are generic in `Self` and in the trait's parameters, which
        // the extension may name in its own way.
        const own = wanted.tparams.slice(0, mine.length);
        const same = own.map((name): Type => ({ k: "param", name }));
        const env = bind(own, same);
        if (
          !sameFn(
            got,
            mine.length,
            bind(mine, same),
            wanted,
            mine.length,
            env,
          ) ||
          (got.self === true) !== (wanted.self === true) ||
          (got.changes === true) !== (wanted.changes === true) ||
          (got.variadic === true) !== (wanted.variadic === true) ||
          (got.prop === true) !== (wanted.prop === true)
        ) {
          const want: Type = {
            k: "fn",
            params: wanted.params,
            ret: wanted.ret,
            vars: wanted.vars,
          };
          const its = generics(info, wanted, mine.length, env);
          fail(
            m.pos,
            "`" + m.short + "` must be `" + asked(asks, wanted, want, its) +
              "`, which `" + trait.short + "` asks for",
          );
        }
      }
      m.name = name;
      m.tparams = all;
      m.selfTy = self;
      trait.defaults.set(m.short, name);
      program.fns.push(m);
    }
    selfType = undefined;
  }
  const refines: {
    trait: string;
    head: string;
    shown: string;
    pos: Pos;
    d: ImplDecl;
    impl: ImplInfo;
    target: Type;
  }[] = [];
  let kept: Set<ImplDecl> | undefined = undefined;
  // `extend Type: A & B { ... }` is an extension for each of the traits, with
  // what that asks for. A function that several ask for is the first one's:
  // the others find it as one that the type has.
  const apart = (d: ImplDecl): ImplDecl[] => {
    if (d.also === undefined) return [d];
    const all = [d.trait!, ...d.also].map((trait, n): ImplDecl => ({
      ...d,
      trait,
      also: undefined,
      methods: [],
      globals: n === 0 ? d.globals : [],
    }));
    const names = all.map((one) => traitName(info, d.mod, one.trait!));
    for (const m of d.methods) {
      const asks = (t: string, name: string) =>
        info.fns.has(t + "::" + name) ||
        info.traits.get(t)!.defaults.has(name);
      let n = names.findIndex((t) => asks(t, m.short));
      if (n < 0 && m.short.endsWith("=")) {
        n = names.findIndex((t) => asks(t, m.short.slice(0, -1)));
      }
      if (n < 0 && m.short.startsWith("[")) {
        n = names.findIndex((t) =>
          info.traits.get(t)!.methods.some((name) => name.startsWith("["))
        );
      }
      if (n < 0) {
        const shown = all.map((one) => "`" + one.trait!.name + "`");
        const last = shown.pop()!;
        fail(
          m.pos,
          (shown.length === 1 ? "neither " : "none of ") + shown.join(", ") +
            (shown.length === 1 ? " nor " : " and ") + last + " has a " +
            (m.maker ? "constructor" : "function") + " `" + m.short + "`" +
            unasked(names, m.short),
        );
      }
      all[n].methods.push(m);
    }
    return all;
  };
  // What to say of a function `m` that none of `traits` has: that it is
  // called something else, or that one they refine has it.
  const unasked = (traits: string[], m: string): string => {
    const other = renamed(
      m,
      (n) => traits.some((t) => info.fns.has(t + "::" + n)),
    );
    if (other !== "") return other;
    const from = traits.flatMap((t) => refined(info, t))
      .find((t) => info.fns.has(t + "::" + m));
    if (from === undefined) return "";
    const short = info.traits.get(from)!.short;
    return "; it is `" + short + "`'s: extend the type with `" + short +
      " & " + traits.map((t) => info.traits.get(t)!.short).join(" & ") + "`";
  };
  for (const d of allOf(impls, apart)) {
    if (extended(d) !== undefined) continue;
    if (d.derived !== undefined) {
      kept ??= derivable(info, impls.filter((x) => x.derived !== undefined));
      if (!kept.has(d)) continue;
    }
    const tparams = typeParams(d.tparams, info, d.mod, true);
    const bounds = boundsOf(d.tparams, info, d.mod);
    const meant = d.trait !== undefined && d.target.k === "name"
      ? traitMeant(info, d.mod, d.target)
      : undefined;
    if (meant !== undefined) {
      const name = info.traitNames.get(meant)!.short;
      const to = d.trait!.name;
      fail(
        d.target.pos,
        "`" + name + "` is a trait: for every `" + name + "` to be of `" + to +
          "`, declare it so, `trait " + name + ": " + to + "`",
      );
    }
    targeted = d.target;
    const target = resolveType(info, d.mod, tparams, d.target);
    targeted = undefined;
    const head = typeHead(target);
    if (head === undefined || target.k === "param") {
      fail(d.target.pos, "this type cannot be extended");
    }
    if (heldBy(head) !== undefined) {
      const { name } = d.target as TypeExpr & { k: "name" };
      fail(
        d.target.pos,
        "`" + name + "` is another name for the type `" + showType(target) +
          "`: only a trait itself is extended",
      );
    }
    const shown = head.startsWith("core.") ? head.slice(5) : head;
    // The type's arguments are the extension's type parameters, in order.
    // Written out they always are; by another name they may not be.
    const given = target.k === "adt"
      ? target.args
      : target.k === "array" && head !== "Bytes"
      ? [target.elem]
      : [];
    if (
      given.length !== tparams.length ||
      given.some((a, n) => a.k !== "param" || a.name !== tparams[n])
    ) {
      fail(
        d.target.pos,
        "an extension is for every `" + shown + "`, and this is only for `" +
          showType(target) + "`",
      );
    }
    const args = tparams;
    let trait: string | undefined = undefined;
    let impl: ImplInfo | undefined = undefined;
    if (d.trait !== undefined) {
      trait = traitName(info, d.mod, d.trait);
      const key = implKey(trait, head);
      if (info.impls.has(key)) {
        fail(
          d.pos,
          "`" + d.trait.name + "` is already implemented for `" + shown + "`" +
            (info.adts.get(head!)?.isEnum && OF_ENUM.includes(trait)
              ? ", as for every `enum`: a `union` can be given its own"
              : ""),
        );
      }
      impl = {
        trait,
        head,
        tparams,
        bounds,
        boundArgs: boundArgsOf(d.tparams, info, d.mod, tparams),
        args,
        traitArgs: traitArgs(d.trait, info, d.mod, tparams),
        methods: new Map(),
      };
      info.impls.set(key, impl);
      // What a trait gives comes before what one that it refines does.
      const all = [...(info.conforms.get(head) ?? [])];
      const above = refined(info, trait);
      const n = all.findIndex((t) => above.includes(t));
      all.splice(n < 0 ? all.length : n, 0, trait);
      info.conforms.set(head, all);
    }
    selfType = target;
    for (const m of d.methods) {
      // Whether called on a value or on the type, a function of a type is
      // named after it: `Bytes::split`, `Point::origin`.
      const full = head + "::" + m.short;
      if (
        d.spare &&
        (info.fns.has(full) || program.globals.some((g) => g.name === full))
      ) continue;
      if (
        (head === "Bytes" || head === "Array") &&
        (BUILTIN_METHODS.includes(m.short) || m.short === COUNT)
      ) {
        fail(m.pos, "`" + m.short + "` is built into `" + shown + "`");
      }
      if (
        (head === "Bytes" || head === "Array") && m.operator &&
        m.short === "concat"
      ) fail(m.pos, "`++` is built into `" + shown + "`");
      if (
        m.short.startsWith("[") &&
        ["Bytes", "Array", "core.Dict", STRING].includes(head)
      ) {
        fail(
          m.pos,
          "`" + shown + "` has its own `[i]`: it is not given a subscript",
        );
      }
      if (info.fns.has(full)) {
        fail(
          m.pos,
          "`" + shown + "` already has a " +
            memberKind(m.short, info.fns.get(full)!.prop) +
            (info.adts.get(head)?.isEnum && OF_ENUMS.includes(m.short)
              ? ", as every `enum` has: a `union` can be given its own"
              : ""),
        );
      }
      // A property is not named as a field is: the field would hide it.
      const read = m.short.endsWith("=") ? m.short.slice(0, -1) : m.short;
      if (
        (m.prop || m.short.endsWith("=")) && m.self &&
        info.adts.get(head)?.fields?.some((f) => f.name === read)
      ) {
        fail(m.pos, "`" + shown + "` already has a field `" + read + "`");
      }
      const asked_ = d.trait !== undefined && m.short.startsWith("[");
      let wanted = trait === undefined || asked_
        ? undefined
        : info.fns.get(trait + "::" + m.short);
      // The name the trait knows it by.
      let known = m.short;
      if (d.trait !== undefined && !asked_) {
        // A property the trait only reads may still have a `set`.
        const extra = m.short.endsWith("=") &&
          info.fns.get(trait + "::" + m.short.slice(0, -1))?.prop === true;
        // A function the trait's extension gives may be the type's own.
        const given = info.traits.get(trait!)!.defaults.has(m.short);
        if (wanted === undefined && !extra && !given) {
          fail(
            m.pos,
            "`" + d.trait.name + "` has no " +
              (m.maker ? "constructor" : "function") + " `" + m.short + "`" +
              unasked([trait!], m.short),
          );
        }
      }
      // A function may add type parameters of its own to the type's.
      const all = d.tparams.concat(m.tparams);
      const names = typeParams(all, info, d.mod);
      const params = m.params.map((p) => resolveType(info, d.mod, names, p.ty));
      let ret = m.ret ? resolveType(info, d.mod, names, m.ret) : UNIT;
      if (m.short.startsWith("[") && !m.short.endsWith("=")) {
        // The subscripts of a type are told apart by what they take.
        for (const [other, f] of info.fns) {
          if (
            other.startsWith(head + "::[") && !other.endsWith("=") &&
            subscriptHead(f.params[1]) === subscriptHead(params[1])
          ) {
            fail(
              m.pos,
              "`" + shown + "` already has a subscript that takes " +
                taken(params[1]) + ": `" + other.slice(head.length + 2) + "`",
            );
          }
        }
      }
      if (asked_ && d.trait !== undefined) {
        // In an extension for a trait it is the subscript the trait asks
        // for that takes the same, whatever each is named.
        const asks = info.traits.get(trait!)!;
        const env = bind(["Self", ...asks.params], [
          target,
          ...impl!.traitArgs,
        ]);
        const found = asks.methods.find((n) =>
          n.startsWith("[") && !n.endsWith("=") &&
          subscriptHead(
              subst(info.fns.get(trait + "::" + n)!.params[1], env),
            ) ===
            subscriptHead(params[1])
        );
        if (found === undefined) {
          fail(
            m.pos,
            "`" + d.trait.name + "` asks for no subscript that takes " +
              taken(params[1]),
          );
        }
        // A subscript the trait only reads may still have a `set`.
        const sets = m.short.endsWith("=");
        wanted = info.fns.get(trait + "::" + found + (sets ? "=" : ""));
        if (wanted !== undefined) known = found + (sets ? "=" : "");
      }
      if (wanted !== undefined && d.trait !== undefined) {
        // It must be the trait's function with `Self` replaced by the
        // type, and with the type parameters of its own that it has.
        const outer = ["Self", ...info.traits.get(trait!)!.params];
        const env = bind(outer, [target, ...impl!.traitArgs]);
        const want: Type = {
          k: "fn",
          params: wanted.params.map((t) => subst(t, env)),
          ret: subst(wanted.ret, env),
          vars: wanted.vars,
        };
        if (m.ret === undefined && m.prop) ret = want.ret;
        const got: FnSig = {
          tparams: names,
          bounds: boundsOf(all, info, d.mod),
          boundArgs: boundArgsOf(all, info, d.mod, names),
          params,
          ret,
          vars: varsOf(m.params, m.self),
        };
        const mine = d.tparams.length;
        if (
          !sameFn(got, mine, new Map(), wanted, outer.length, env) ||
          (m.self === true) !== (wanted.self === true) ||
          changes(m.params, m.self) !== (wanted.changes === true) ||
          (m.params.at(-1)?.variadic === true) !==
            (wanted.variadic === true) ||
          (m.prop === true) !== (wanted.prop === true)
        ) {
          fail(
            m.pos,
            "`" + m.short + "` must be `" +
              asked(
                m.short,
                wanted,
                want,
                generics(info, wanted, outer.length, env),
              ) +
              "` to implement `" + d.trait.name + "`",
          );
        }
      }
      if (m.maker) {
        makerFits(m, params, ret, target, shown);
        info.makers.set(head, [...(info.makers.get(head) ?? []), full]);
      }
      m.name = full;
      m.tparams = all;
      m.selfTy = target;
      if (impl !== undefined) impl.methods.set(known, full);
      if (m.local && keeps(d.mod)) info.local.set(full, d.mod.name);
      // What a type has by a trait is there wherever the two are.
      const from = trait === undefined ? undefined : info.local.get(trait);
      if (from !== undefined) info.local.set(full, from);
      info.fns.set(full, {
        tparams: names,
        bounds: boundsOf(all, info, d.mod),
        boundArgs: boundArgsOf(all, info, d.mod, names),
        params,
        ret,
        self: m.self,
        vars: varsOf(m.params, m.self),
        changes: changes(m.params, m.self),
        variadic: m.params.at(-1)?.variadic,
        defaults: defaultsOf(m.params),
        names: m.params.map((p) => p.name),
        prop: m.prop,
        owner: target,
        place: placeOf(m),
      });
      program.fns.push(m);
    }
    // What a `set` is given is what its `get` gives.
    for (const m of d.methods) {
      const f = info.fns.get(m.name.slice(0, -1));
      if (!m.name.endsWith("=") || m.operator || f === undefined) continue;
      const p = m.params.at(-1)!;
      const ty = info.fns.get(m.name)!.params.at(-1)!;
      if (f.owner === undefined || unify(ty, f.ret)) continue;
      fail(
        p.pos,
        "`" + p.name + "` is " + showType(ty) + ", and the `get` of `" +
          m.short.slice(0, -1) + "` gives " + showType(f.ret),
      );
    }
    for (const g of d.globals) {
      if (tparams.length > 0) {
        fail(g.pos, "a generic type cannot have variables of its own");
      }
      g.name = head + "::" + g.short;
      g.selfTy = target;
    }
    selfType = undefined;
    if (impl !== undefined && trait !== undefined && d.trait !== undefined) {
      refines.push({ trait, head, shown, pos: d.pos, d, impl, target });
    }
  }
  makersApart(info, program.fns);
  // What a trait asks for and its extension does not give may be what the
  // type already has: what is built into it, a function of its own from
  // another extension, a field, for a property, or what an extension of
  // one of its traits gives. Every extension has been read by now.
  for (const r of refines) {
    const asks = info.traits.get(r.trait)!;
    const written = r.d.trait!.name;
    const mine = r.impl.tparams.map((name): Type => ({ k: "param", name }));
    for (const name of asks.methods) {
      if (r.impl.methods.has(name)) continue;
      let full = r.head + "::" + name;
      const wanted = info.fns.get(r.trait + "::" + name)!;
      const env = bind(["Self", ...asks.params], [
        r.target,
        ...r.impl.traitArgs,
      ]);
      const want: Type = {
        k: "fn",
        params: wanted.params.map((t) => subst(t, env)),
        ret: subst(wanted.ret, env),
        vars: wanted.vars,
      };
      if (want.k !== "fn") continue;
      // The trait's function has its own type parameters after these.
      const outer = 1 + asks.params.length;
      const sets = name.endsWith("=");
      const read = sets ? name.slice(0, -1) : name;
      // A subscript of the type's own is the one that takes the same,
      // whatever it is named.
      const subscript = name.startsWith("[");
      if (subscript) {
        for (const [other, f] of info.fns) {
          if (
            other.startsWith(r.head + "::[") && other.endsWith("]") &&
            subscriptHead(f.params[1]) === subscriptHead(want.params[1])
          ) {
            full = other + (sets ? "=" : "");
          }
        }
      }
      // The `[]` built into the type is no function of that name.
      const indexed = subscript && ownIndex(r.target);
      let has = indexed ? "[i]" : full.slice(r.head.length + 2);
      // Fails unless what the type has, `got`, is what the trait asks
      // for. Its own type parameters are those after its first `skip`,
      // and `from` says what the ones before them are.
      const fit = (got: FnSig, skip: number, from: Map<string, Type>) => {
        if (
          !sameFn(got, skip, from, wanted, outer, env) ||
          (got.self === true) !== (wanted.self === true) ||
          (got.changes === true) !== (wanted.changes === true) ||
          (got.variadic === true) !== (wanted.variadic === true) ||
          (got.prop === true) !== (wanted.prop === true)
        ) {
          fail(
            r.pos,
            "`" + r.shown + "` has a `" + has + "` that is not `" +
              asked(
                name,
                wanted,
                want,
                generics(info, wanted, outer, env),
              ) + "`, which `" + written + "` asks for",
          );
        }
      };
      // Fails unless it is there for every type the extension is for:
      // `bounds` are those of the extension it is from, whose type
      // parameters `renamed` gives in this one's.
      const everywhere = (
        bounds: string[][],
        boundArgs: Type[][][] | undefined,
        renamed: Map<string, Type>,
      ) => {
        for (let i = 0; i < mine.length; i++) {
          bounds[i].forEach((b, j) => {
            const k = r.impl.bounds[i].indexOf(b);
            const theirs = (boundArgs?.[i]?.[j] ?? []).map((t) =>
              subst(t, renamed)
            );
            const ours = k < 0 ? [] : r.impl.boundArgs[i]?.[k] ?? [];
            if (
              k < 0 || theirs.length !== ours.length ||
              theirs.some((t, n) => !unify(t, ours[n]))
            ) {
              fail(
                r.pos,
                "`" + r.shown + "` has `" + has + "` only where `" +
                  r.impl.tparams[i] + "` is `" + info.traits.get(b)!.short +
                  "`: this extension must ask for that too",
              );
            }
          });
        }
      };
      // A function of the trait's that does the same, for what is no
      // function of the type's own: it reads or sets `value.name`, or
      // calls `value.name(...)`. Its name is one no program writes. The
      // checker goes by the signature, not by the types written here.
      const forward = () => {
        const hidden = full + "%" + r.trait;
        const pos = r.pos;
        const self: TypeExpr = { k: "name", pos, name: "Self", args: [] };
        // The `set` of a subscript is a function of the type, given the
        // variable to change.
        const setter = subscript && sets;
        const ofValue = wanted.self === true;
        // The function of an operator is of the type.
        const operator: Expr | undefined = ofValue || setter
          ? undefined
          : { k: "static", pos, tyName: "Self", name, namePos: pos };
        const params: Param[] = want.params.map((_, i) => ({
          name: i === 0 && !operator ? "self" : "%a" + i,
          pos,
          ty: self,
          mut: i === 0
            ? wanted.changes === true || setter
            : wanted.vars?.[i] === true,
        }));
        const place: Expr = {
          k: "field",
          pos,
          e: { k: "var", pos, name: "self" },
          name: read,
          namePos: pos,
        };
        const given = operator ? params : params.slice(1);
        const passed = given.map((p, n): Expr => {
          const e: Expr = { k: "var", pos, name: p.name };
          // What a variadic one took is an array here.
          if (wanted.variadic && n === given.length - 1) {
            return { k: "unary", pos, op: SPREAD, e };
          }
          return p.mut ? { k: "inout", pos, e } : e;
        });
        // `self[i]`, of the `[]` built into the type.
        const at: Expr = {
          k: "index",
          pos,
          e: { k: "var", pos, name: "self" },
          i: passed[0],
        };
        const body: Expr = sets
          ? {
            k: "block",
            pos,
            stmts: [{
              k: "expr",
              pos,
              e: subscript
                ? { k: "assign", pos, target: at, value: passed[1] }
                : { k: "assign", pos, target: place, value: passed[0] },
              semi: true,
            }],
          }
          : subscript
          ? { k: "block", pos, stmts: [], tail: at }
          : {
            k: "block",
            pos,
            stmts: [],
            tail: wanted.prop
              ? place
              : { k: "call", pos, callee: operator ?? place, args: passed },
          };
        // It has the type parameters of its own that the trait's has,
        // each named by its place.
        const ours = placed(wanted, outer, env);
        const added = wanted.tparams.slice(outer).map((_, n) => "%" + n);
        info.fns.set(hidden, {
          tparams: r.impl.tparams.concat(added),
          bounds: r.impl.bounds.concat(wanted.bounds.slice(outer)),
          boundArgs: r.impl.boundArgs.concat(
            (wanted.boundArgs ?? []).slice(outer).map((traits) =>
              traits.map((args) => args.map((t) => subst(t, ours)))
            ),
          ),
          params: wanted.params.map((t) => subst(t, ours)),
          ret: subst(wanted.ret, ours),
          self: ofValue,
          vars: varsOf(params, ofValue),
          changes: wanted.changes === true,
          variadic: undefined,
          defaults: undefined,
          names: params.map((p) => p.name),
          prop: wanted.prop,
          owner: r.target,
        });
        const from = info.local.get(r.trait);
        if (from !== undefined) info.local.set(hidden, from);
        program.fns.push({
          name: hidden,
          short: name,
          mod: r.d.mod,
          pos,
          tparams: r.d.tparams.concat(
            added.map((name) => ({ name, pos, bounds: [] })),
          ),
          params,
          body,
          self: ofValue ? true : undefined,
          prop: wanted.prop,
          selfTy: r.target,
        });
        r.impl.methods.set(name, hidden);
      };
      if (indexed) {
        // The `[]` built into Bytes, arrays, maps and a Text.
        const index = builtInSubscript(r.target, want.params[1], sets);
        if (index === undefined) {
          fail(
            r.pos,
            "`" + r.shown + "` has a `[i]` that is not `" +
              asked(name, wanted, want) + "`, which `" + written +
              "` asks for",
          );
        }
        fit(index, 0, new Map());
        forward();
        continue;
      }
      // What is built into Bytes, arrays and floats.
      const built = wanted.self === true ? builtIn(r.target, name) : undefined;
      if (built !== undefined) {
        fit(built, 0, new Map());
        forward();
        continue;
      }
      const own = info.fns.get(full);
      const home = info.local.get(full);
      if (own !== undefined && (home === undefined || home === r.d.mod.name)) {
        // The type's own function, in the extension's type parameters:
        // any after those are the function's own.
        const renamed = bind(own.tparams.slice(0, mine.length), mine);
        fit(own, mine.length, renamed);
        everywhere(own.bounds, own.boundArgs, renamed);
        r.impl.methods.set(name, full);
        continue;
      }
      if (own === undefined && r.head === "Bytes") {
        // One that every array has.
        const all = info.fns.get("Array::" + name);
        const reach = info.local.get("Array::" + name);
        if (
          all !== undefined && !all.variadic &&
          (reach === undefined || reach === r.d.mod.name)
        ) {
          fit(all, 1, bind(all.tparams.slice(0, 1), [BYTE]));
          forward();
          continue;
        }
      }
      const adt = info.adts.get(r.head);
      if (own === undefined && isMaker(name) && filled(adt, wanted.names!)) {
        // The fields of a struct make one as a constructor would that has
        // their names. The checker goes by the signature, not by the types
        // written here.
        const env = bind(adt!.params, mine);
        for (const [n, short] of wanted.names!.entries()) {
          const ty = subst(
            adt!.fields!.find((f) => f.name === short)!.ty,
            env,
          );
          if (!unify(ty, want.params[n])) {
            fail(
              r.pos,
              "the field `" + short + "` of `" + r.shown + "` is " +
                showType(ty) + ", and `" + written + "` asks for " +
                showType(want.params[n]),
            );
          }
        }
        const pos = r.pos;
        const self: TypeExpr = { k: "name", pos, name: "Self", args: [] };
        const params = wanted.names!.map((name): Param => ({
          name,
          pos,
          ty: self,
          mut: false,
        }));
        const fields = params.map(({ name }): FieldInit => ({
          name,
          pos,
          value: { k: "var", pos, name },
        }));
        const value: Expr = { k: "record", pos, name: "Self", fields };
        // It may be missing or have failed, as far as the trait knows.
        const given = opened(want.ret);
        const choice = typeHead(given) === r.head
          ? undefined
          : given.k === "adt" && given.name === "core.Result"
          ? "ok"
          : "some";
        const tail: Expr = choice === undefined ? value : {
          k: "ctor",
          pos,
          name: choice,
          args: [value],
          std: true,
        };
        const hidden = r.head + "%" + r.trait + "::" + name;
        info.fns.set(hidden, {
          tparams: r.impl.tparams,
          bounds: r.impl.bounds,
          boundArgs: r.impl.boundArgs,
          params: want.params,
          ret: want.ret,
          self: false,
          names: wanted.names,
          owner: r.target,
        });
        const from = info.local.get(r.trait);
        if (from !== undefined) info.local.set(hidden, from);
        program.fns.push({
          name: hidden,
          short: name,
          mod: r.d.mod,
          pos,
          tparams: r.d.tparams,
          params,
          body: { k: "block", pos, stmts: [], tail },
          selfTy: r.target,
        });
        r.impl.methods.set(name, hidden);
        continue;
      }
      // A field is a property that is read, and one that is set.
      const field = adt?.fields?.find((f) => f.name === read);
      if (
        own === undefined && field !== undefined && adt !== undefined &&
        wanted.self === true && (sets || wanted.prop === true)
      ) {
        const ty = subst(field.ty, bind(adt.params, mine));
        const asksFor = sets ? want.params[1] : want.ret;
        if (!unify(ty, asksFor)) {
          fail(
            r.pos,
            "the field `" + read + "` of `" + r.shown + "` is " +
              showType(ty) + ", and `" + written + "` asks for " +
              showType(asksFor),
          );
        }
        const pos = r.pos;
        // The checker goes by the signature, not by what is written here.
        const self: TypeExpr = { k: "name", pos, name: "Self", args: [] };
        const place: Expr = {
          k: "field",
          pos,
          e: { k: "var", pos, name: "self" },
          name: read,
          namePos: pos,
        };
        const params: Param[] = [{ name: "self", pos, ty: self, mut: sets }];
        if (sets) params.push({ name: "newValue", pos, ty: self });
        const value: Expr = { k: "var", pos, name: "newValue" };
        const m: FnDecl = {
          name: full,
          short: name,
          mod: r.d.mod,
          pos,
          tparams: r.d.tparams,
          params,
          body: sets
            ? {
              k: "block",
              pos,
              stmts: [{
                k: "expr",
                pos,
                e: { k: "assign", pos, target: place, value },
                semi: true,
              }],
            }
            : { k: "block", pos, stmts: [], tail: place },
          self: true,
          prop: !sets,
          selfTy: r.target,
        };
        info.fns.set(full, {
          tparams: r.impl.tparams,
          bounds: r.impl.bounds,
          boundArgs: r.impl.boundArgs,
          params: sets ? [r.target, ty] : [r.target],
          ret: sets ? UNIT : ty,
          self: true,
          vars: varsOf(params, true),
          changes: sets,
          variadic: undefined,
          defaults: undefined,
          names: params.map((p) => p.name),
          prop: !sets,
          owner: r.target,
        });
        const from = info.local.get(r.trait);
        if (from !== undefined) info.local.set(full, from);
        program.fns.push(m);
        r.impl.methods.set(name, full);
        continue;
      }
      // What an extension of one of the type's traits gives every type
      // of that trait: `plusChecked` of an Integer. A subscript it gives
      // is the one that takes the same, whatever it is named there.
      let theirs = name;
      // `Self` and the trait's own parameters, by the names that `g`, a
      // function its extension gives, has for them, as the type's
      // extension for that trait settles them.
      const settle = (t: string, g: FnSig) => {
        const gives = info.traits.get(t)!;
        const from = implOf(info, t, r.head)!;
        // Of Bytes it may be the extension of every array.
        const renamed = bind(
          from.tparams,
          from.tparams.length > mine.length ? [BYTE] : mine,
        );
        const settled = bind(g.tparams.slice(0, 1 + gives.params.length), [
          r.target,
          ...from.traitArgs.map((t) => subst(t, renamed)),
        ]);
        return { gives, from, renamed, settled };
      };
      // The trait of the type's whose extension gives the subscript
      // that takes what this one does, read or set, and its name there.
      const gift = (set: boolean): [string, string] | undefined => {
        for (const t of traitsOf(info, r.head)) {
          for (const [short, given] of info.traits.get(t)!.defaults) {
            if (!short.startsWith("[") || short.endsWith("]") === set) {
              continue;
            }
            const g = info.fns.get(given)!;
            const takes = subst(g.params[1], settle(t, g).settled);
            if (subscriptHead(takes) === subscriptHead(want.params[1])) {
              return [t, short];
            }
          }
        }
        return undefined;
      };
      let giving: string | undefined = undefined;
      if (own === undefined && subscript) {
        [giving, theirs] = gift(sets) ?? [undefined, name];
      } else if (own === undefined) {
        giving = traitsOf(info, r.head).find((t) =>
          info.traits.get(t)!.defaults.has(name)
        );
      }
      if (giving !== undefined) {
        const two = rivals(info, traitsOf(info, r.head), theirs);
        if (two !== undefined) {
          fail(r.pos, rivalry(info, r.shown, theirs, two, ONE_OF_ITS_OWN));
        }
        const given = info.traits.get(giving)!.defaults.get(theirs)!;
        const g = info.fns.get(given)!;
        const { gives, from, renamed, settled } = settle(giving, g);
        const reach = info.local.get(given);
        if (reach === undefined || reach === r.d.mod.name) {
          // It is generic in `Self` and in the trait's own parameters:
          // any after those are the function's own.
          if (subscript) has = theirs;
          fit(g, 1 + gives.params.length, settled);
          everywhere(from.bounds, from.boundArgs, renamed);
          // And what it asks of the trait's parameters, where one is a
          // type parameter of this extension; of any other type, the
          // call in the function that passes it on is refused.
          for (let i = 1; i <= gives.params.length; i++) {
            const arg = settled.get(g.tparams[i])!;
            const k = arg.k === "param" ? r.impl.tparams.indexOf(arg.name) : -1;
            if (k < 0) continue;
            g.bounds[i].forEach((b, j) => {
              const n = r.impl.bounds[k].indexOf(b);
              const theirs = (g.boundArgs?.[i]?.[j] ?? []).map((t) =>
                subst(t, settled)
              );
              const ours = n < 0 ? [] : r.impl.boundArgs[k]?.[n] ?? [];
              if (
                n < 0 || theirs.length !== ours.length ||
                theirs.some((t, m) => !unify(t, ours[m]))
              ) {
                fail(
                  r.pos,
                  "`" + r.shown + "` has `" + has + "` only where `" +
                    r.impl.tparams[k] + "` is `" + info.traits.get(b)!.short +
                    "`: this extension must ask for that too",
                );
              }
            });
          }
          forward();
          continue;
        }
      }
      if (sets) {
        // The subscript that is read, as it is named where it is from:
        // the type's own, or else the one a trait's extension gives.
        const reads = !subscript
          ? read
          : info.fns.has(full.slice(0, -1))
          ? has.slice(0, -1)
          : gift(false)?.[1] ?? read;
        fail(
          r.pos,
          "`" + reads + "` must have a `set` to implement `" +
            written + "`",
        );
      }
      // What core has of its own comes with a trait that this one refines,
      // which the type has not: it is that which is said, below.
      if (name.startsWith("_") && r.trait.startsWith("core.")) continue;
      fail(
        r.pos,
        "this extension lacks `" +
          (subscript || isMaker(name) ? asked(name, wanted, want) : name) +
          "`, which `" +
          written + "` asks for",
      );
    }
  }
  // A type of a trait is of every trait that one refines.
  for (const r of refines) {
    const of = info.traits.get(r.trait)!;
    of.supers.forEach((s, n) => {
      const has = implOf(info, s, r.head);
      const short = info.traits.get(s)!.short;
      const want = of.superArgs[n].map((t) =>
        subst(t, bind(of.params, r.impl.traitArgs))
      );
      if (has === undefined) {
        fail(
          r.pos,
          "`" + r.shown + "` must implement `" + showTrait(short, want) +
            "` too, which `" + of.short + "` refines",
        );
      }
      const given = r.target.k === "adt"
        ? r.target.args
        : r.target.k === "array"
        ? [r.target.elem]
        : [];
      const have = has.traitArgs.map((t) => subst(t, bind(has.tparams, given)));
      if (!have.every((t, i) => unify(t, want[i]))) {
        fail(
          r.pos,
          "`" + r.shown + "` is a `" + showTrait(short, have) +
            "`, and `" + showTrait(of.short, r.impl.traitArgs) +
            "` refines `" + showTrait(short, want) + "`",
        );
      }
    });
  }
  // What each trait used as a type asks for is known, and what refines what.
  info.holds = true;
  for (const h of [...info.held]) holding(info, h.trait, h.pos);
  // What is exported is declared with nothing its file keeps.
  for (const d of program.types) {
    if (!d.exported) continue;
    const adt = info.adts.get(d.name)!;
    const types = [
      ...(adt.fields ?? []).map((f) => f.ty),
      ...adt.ctors.flatMap((c) => c.fields),
    ];
    exportable(info, d.short, d.pos, types);
  }
  for (const d of program.aliases) {
    if (!d.exported) continue;
    const trait = info.traitAliases.get(d.name);
    if (trait !== undefined) {
      if (info.local.has(trait)) {
        fail(
          d.pos,
          "`" + d.short + "` is exported, but the trait `" +
            shownName(trait) + "` it names is not",
        );
      }
      continue;
    }
    const names = d.tparams.map((p) => p.name);
    const target = resolveType(info, d.mod, names, d.target);
    exportable(info, d.short, d.pos, [target]);
  }
  const signed = (short: string, pos: Pos, full: string) => {
    const sig = info.fns.get(full)!;
    // And what its type parameters' traits are given: `T:Sequence<Rect>`.
    const given = (sig.boundArgs ?? []).flat(2);
    exportable(
      info,
      short,
      pos,
      [...sig.params, sig.ret, ...given],
      sig.bounds.flat(),
    );
  };
  for (const d of program.traits) {
    if (!d.exported) continue;
    const trait = info.traits.get(d.name)!;
    exportable(info, d.short, d.pos, trait.superArgs.flat(), trait.supers);
    for (const m of d.methods) signed(m.name, m.pos, d.name + "::" + m.name);
  }
  for (const f of program.fns) {
    if (f.exported) signed(f.short, f.pos, f.name);
  }
  for (const d of impls) {
    for (const m of d.methods) {
      if (m.exported) signed(m.short, m.pos, m.name);
    }
  }
  // Top-level variables. Each one's initializer is checked as the body of
  // a function of its own, `name%init`, which is also how it is compiled.
  for (const g of program.globals) {
    if (g.selfTy === undefined && BUILTIN_FNS.includes(g.short)) {
      fail(g.pos, "`" + g.short + "` is a built-in function");
    }
    if (info.fns.has(g.name) || info.globals.has(g.name)) {
      fail(g.pos, "`" + g.name + "` is defined twice");
    }
    selfType = g.selfTy;
    const ty = g.ann ? resolveType(info, g.mod, [], g.ann) : fresh();
    selfType = undefined;
    const takes = g.mut ? undefined : g.takes ?? takesOf(g.init);
    const from = g.mut ? integerText(g.init, g.ann) : undefined;
    info.globals.set(g.name, { ty, mut: g.mut, ready: false, takes, from });
    if (g.local && keeps(g.mod)) info.local.set(g.name, g.mod.name);
  }
  const inits: FnDecl[] = [];
  for (const g of program.globals) {
    const global = info.globals.get(g.name)!;
    // A closure that is the value of a top-level variable can call
    // itself by the variable's name.
    if (g.selfTy === undefined) naming(g.init, g.short);
    const init: FnDecl = {
      name: g.name + "%init",
      short: g.short,
      mod: g.mod,
      pos: g.pos,
      tparams: [],
      params: [],
      body: { k: "block", pos: g.init.pos, stmts: [], tail: g.init },
      selfTy: g.selfTy,
    };
    const sig: FnSig = { tparams: [], bounds: [], params: [], ret: global.ty };
    if (g.late && !g.stmt) {
      // Made by the statement that waits, which has been checked.
      global.ty = zonk(global.ty, g.pos);
      if (global.ty.k === "unit") {
        gives(info, g.init);
        fail(g.pos, "cannot bind a value of type ()");
      }
      g.ty = global.ty;
      if (g.exported) exportable(info, g.short, g.pos, [g.ty]);
      if (out(g)) {
        program.fns.push(givingValue(g, info, program.js === true));
      }
      continue;
    }
    info.fns.set(init.name, sig);
    if (g.callsMain) {
      // It ends by calling `main`, which must be one that can be.
      const main = info.fns.get("main")!;
      if (
        main.tparams.length !== 0 || main.params.length !== 0 ||
        !endsMain(main.ret)
      ) {
        const pos = program.fns.find((f) => f.name === "main")!.pos;
        fail(pos, MAIN_TAKES);
      }
    }
    if (g.stmt) {
      // A statement: a function of nothing that returns nothing.
      init.body = g.init;
      sig.ret = UNIT;
      atTop = true;
      try {
        checkFn(init, info);
      } finally {
        atTop = false;
      }
      g.ty = UNIT;
      global.ty = UNIT;
      global.ready = true;
      inits.push(init);
      continue;
    }
    checkFn(init, info, true);
    global.ty = zonk(global.ty, g.pos);
    if (global.ty.k === "unit") {
      gives(info, g.init);
      fail(g.pos, "cannot bind a value of type ()");
    }
    sig.ret = global.ty;
    g.ty = global.ty;
    if (g.exported) exportable(info, g.short, g.pos, [g.ty]);
    if (out(g)) program.fns.push(givingValue(g, info, program.js === true));
    global.ready = true;
    inits.push(init);
  }
  // A function of a JavaScript module has no body to look at.
  for (const f of program.fns) if (f.js === undefined) checkFn(f, info);
  // And of the traits used as types, some of them in these functions.
  for (let n = 0; n < info.held.length; n++) {
    const { trait } = info.held[n];
    for (const f of holder(info, trait)) {
      checkFn(f, info);
      program.fns.push(f);
    }
  }
  program.fns.push(...inits);

  // A file with statements at its top is its own program. One without
  // them runs its `main`, if it has one.
  const main = info.fns.get("main");
  if (
    main !== undefined &&
    !program.globals.some((g) => g.stmt && !g.callsMain) && (
      main.tparams.length !== 0 || main.params.length !== 0 ||
      !endsMain(main.ret)
    )
  ) {
    const pos = program.fns.find((f) => f.name === "main")!.pos;
    fail(pos, MAIN_TAKES);
  }
  return info;
}

const MAIN_TAKES = "`main` must take no parameters, and return nothing or a " +
  "`Result<(), E>`";
// Whether `t` is what a `main` may return: nothing, a `Result<(), E>`, or, of
// an `async` one, the Promise of either.
function endsMain(t: Type): boolean {
  t = opened(t);
  if (t.k !== "adt") return t.k === "unit";
  if (t.name === "core.Promise") return endsMain(t.args[0]);
  return t.name === "core.Result" && opened(t.args[0]).k === "unit";
}

// Set while a statement at the top of a file is checked.
let atTop = false;

// `isGlobal`: `f` is the initializer of a top-level variable.
function checkFn(f: FnDecl, info: Info, isGlobal = false) {
  const sig = info.fns.get(f.name)!;
  f.boxed = new Set();
  const mod = f.mod;
  selfType = f.selfTy;
  // Every "this type must implement that trait" that a use of a bounded
  // function gave rise to; settled once the types are known.
  type Duty = { trait: string; args: Type[]; ty: Type; pos: Pos };
  const duties: Duty[] = [];
  // Those whose trait has parameters and whose type is not yet known.
  // Once it is, the trait's arguments follow from it: the `Element` of a
  // `Sequence` that turns out to be `[I64]` is `I64`.
  const open: Duty[] = [];

  // Makes fresh type arguments for a use of `f`, noting what its bounds
  // demand of them.
  function instantiate(
    f: FnSig,
    pos: Pos,
    targs = f.tparams.map(fresh),
  ): Type[] {
    const env = bind(f.tparams, targs);
    for (let i = 0; i < targs.length; i++) {
      f.bounds[i].forEach((trait, j) => {
        const args = (f.boundArgs?.[i]?.[j] ?? []).map((a) => subst(a, env));
        const duty = { trait, args, ty: targs[i], pos };
        duties.push(duty);
        if (args.length > 0) open.push(duty);
      });
    }
    return targs;
  }

  // What `trait`'s parameters are for the type `t`, if it is one of the
  // trait: from this function's bounds, or from the type's extension.
  function traitArgsOf(trait: string, t: Type): Type[] | undefined {
    const all = joinedOf(trait).map((of) => traitArgsOf(of, t));
    if (all.length > 0) {
      return all.every((a) => a !== undefined) ? all.flat() : undefined;
    }
    if (t.k === "param") {
      const i = sig.tparams.indexOf(t.name);
      const j = i >= 0 ? sig.bounds[i].indexOf(trait) : -1;
      return j < 0 ? undefined : sig.boundArgs?.[i]?.[j] ?? [];
    }
    const head = typeHead(t);
    const impl = implOf(info, trait, head);
    if (impl === undefined) return undefined;
    return impl.traitArgs.map((a) => subst(a, implEnv(impl, t)));
  }
  // The extension's type parameters, as the type `t` gives them.
  function implEnv(impl: ImplInfo, t: Type): Map<string, Type> {
    const args = t.k === "adt" ? t.args : t.k === "array" ? [t.elem] : [];
    return bind(
      impl.tparams,
      impl.tparams.map((p) => args[impl.args.indexOf(p)]),
    );
  }
  // Settles what can be of `open`, as often as that settles more.
  function improve() {
    for (let again = true; again;) {
      again = false;
      for (let n = 0; n < open.length; n++) {
        const d = open[n];
        let t = opened(d.ty);
        if (t.k === "meta" && d.trait === VECTOR_OF) {
          const one = vectorOf(d);
          if (one !== undefined) unify(t, one);
          t = opened(t);
        }
        if (t.k === "meta") continue;
        open.splice(n--, 1);
        const have = traitArgsOf(d.trait, t);
        if (have === undefined) continue;
        d.args.forEach((a, k) => unify(a, have[k]));
        again = true;
      }
    }
  }

  // The vector whose lanes are what `d` asks of a type that is not known yet:
  // there is just one, once it is known what they are.
  function vectorOf(d: Duty): Type | undefined {
    const lane = opened(d.args[0]);
    if (lane.k === "meta" || lane.k === "param") return undefined;
    const one = Object.values(IN_MEMORY).find(({ ty }) =>
      ty.k === "vec" &&
      showType(traitArgsOf(VECTOR_OF, ty)![0]) === showType(lane)
    );
    if (one === undefined) {
      fail(d.pos, "no vector has lanes of " + showType(lane));
    }
    return one.ty;
  }

  // Fails unless type `t` implements `trait`, given this function's bounds.
  // A self-named alias does if what it stands for does, which may ask the
  // same of the alias again: that is taken to be so.
  function entail(trait: string, args: Type[], t: Type, pos: Pos) {
    const named = prune(t);
    if (isSelfNamed(named)) {
      const duty = trait + " " + showType(named);
      if (entailing.includes(duty)) return;
      entailing.push(duty);
      entail(trait, args, opened(named), pos);
      entailing.pop();
      return;
    }
    const shown = info.traits.get(trait)!.short;
    // The trait's arguments must be what the type makes them.
    const agree = (have: Type[]) => {
      if (have.every((h, k) => unify(args[k], h))) return;
      fail(
        pos,
        "`" + showType(t) + "` is a `" + showTrait(shown, have) +
          "`, not a `" + showTrait(shown, args) + "`",
      );
    };
    if (t.k === "param") {
      const i = sig.tparams.indexOf(t.name);
      const have = traitArgsOf(trait, t);
      if (i >= 0 && have !== undefined) return agree(have);
      fail(
        pos,
        "`" + t.name + "` is not known to implement `" + shown + "`; " +
          (f.empties === undefined
            ? "declare it `" + t.name + ":" + shown + "`"
            : "a constructor can give the field its value, in an extension " +
              "that declares it `" + t.name + ":" + shown + "`"),
      );
    }
    const head = typeHead(t);
    const impl = implOf(info, trait, head);
    if (impl === undefined) {
      // The trait of what is looked for in Bytes is core's own, and so is
      // that of what is looked for in a Text.
      const lacks = trait === "core.BytesPart"
        ? "is neither Bytes nor a Byte" +
          (isNamed(t, "core.RegExp")
            ? ": `re.exec(s)` and `re.test(s)` look for one"
            : "")
        : trait === "core.TextPart"
        ? "is neither a Text nor a RegExp"
        : trait === "core.Matchable"
        ? "is neither a Text nor Bytes"
        : trait === "core.Strideable" && (isNamed(t, GRAPHEME) || isFloat(t))
        ? "has no next one: a range of them is asked `has(x)`, and not walked"
        : "does not implement `" + shown + "`" +
          (isInteger(t) &&
              ["core.FloatingPoint", "core.ElementaryFunctions"].includes(trait)
            ? ": `F64(...)` makes a Float64 of it"
            : trait === "core.Joinable" &&
                implOf(info, "core.Textable", head) !== undefined
            ? ": `.map { $0.toText() }` makes Texts, which can be joined"
            : because(trait, t));
      fail(
        pos,
        "`" + showType(t) + "` " + lacks +
          unready(t, (u) => implOf(info, trait, typeHead(u)) !== undefined),
      );
    }
    const env = implEnv(impl, t);
    agree(impl.traitArgs.map((a) => subst(a, env)));
    // The impl may ask things of the type's arguments in turn.
    for (let i = 0; i < impl.tparams.length; i++) {
      const arg = env.get(impl.tparams[i])!;
      impl.bounds[i].forEach((b, j) => {
        entail(b, impl.boundArgs[i][j].map((a) => subst(a, env)), arg, pos);
      });
    }
  }
  // Whether `t` is not of `trait`, or something that it holds is not. Of a
  // type parameter that is not asked.
  function lacking(trait: string, t: Type): boolean {
    const u = opened(t);
    if (u.k === "param" || u.k === "meta") return false;
    const impl = implOf(info, trait, typeHead(u));
    if (impl === undefined) return true;
    const env = implEnv(impl, u);
    return impl.tparams.some((p, i) =>
      impl.bounds[i].some((b) => lacking(b, env.get(p)!))
    );
  }
  // Which field of the struct `t`, or choice of the union, is why it is not
  // of `trait`, one that a type is of if all it holds is.
  function because(trait: string, t: Type): string {
    const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
    if (
      adt === undefined || t.k !== "adt" || t.name.startsWith("core.") ||
      holds(t) !== undefined
    ) return "";
    if (
      !["core.Equatable", "core.Hashable", "core.Textable"].includes(trait)
    ) return "";
    const env = bind(adt.params, t.args);
    const held: [string, Type][] = [
      ...(adt.fields ?? []).map((
        f,
      ): [string, Type] => ["its field `" + f.name + "`", f.ty]),
      ...adt.ctors.flatMap((c) =>
        c.fields.map((
          f,
        ): [string, Type] => ["what its choice `." + c.short + "` holds", f])
      ),
    ];
    for (const [what, ty] of held) {
      const u = subst(ty, env);
      if (!lacking(trait, u)) continue;
      return ": " + what + " is of the type `" + showType(u) +
        "`, which does not";
    }
    return "";
  }
  // The blocks being checked, and the statement of each, outermost first.
  const blocks: { stmts: Stmt[]; at: number }[] = [];
  // What `entail` is asking of a self-named alias.
  const entailing: string[] = [];
  const scopes: Scope[] = [{ level: 0, vars: new Map() }];
  const used = new Map<string, number>();
  // The hidden variables made for `var` arguments so far.
  let copies = 0;
  // Every expression checked, so their types can be finalized at the end.
  const typed: Expr[] = [];
  // One entry per lambda being checked, innermost last: the outer bindings
  // its body has used so far, keyed by local name.
  const capturing: Map<string, Binding>[] = [];
  // The type of each of those lambdas, which is what `$` is inside it.
  const selves: Type[] = [];
  let lambdaCount = 0;
  // Innermost last, one entry per function being checked (this one, then
  // each enclosing lambda): its return type and how many loops deep we are.
  const rets: Type[] = [sig.ret];
  // Beside each, the body of one that says no result, and could.
  const silent: (Expr | undefined)[] = [
    !isGlobal && f.ret === undefined && f.short !== "main" &&
      !setsName(f.short) && !f.maker
      ? f.body
      : undefined,
  ];
  const loops: string[][] = [[]];
  // Beside each loop of `loops`, whether a `break` leaves it.
  const broken: boolean[][] = [[]];
  // Every binding, to reject the ones that turn out to hold no value.
  const bound: { ty: Type; pos: Pos }[] = [];

  // The values of the variables that the parser names in `x[i] += v`, until
  // each is checked where it is first used; and those that such a place
  // begins with, which are kept.
  let late = new Map<string, Expr>();
  const begun = new Map<string, Expr>();

  // Has the value of `name`, which is such a variable, checked by `check`.
  // None of the others is used in it.
  function ready<T>(name: string, check: (init: Expr) => T): T {
    const init = late.get(name)!;
    late.delete(name);
    const others = late;
    late = new Map();
    const t = check(init);
    late = others;
    return t;
  }

  // The same for those that are left, of which nothing more is known.
  function readyAll() {
    for (const name of [...late.keys()]) {
      unify(lookup(name)!.ty, ready(name, expr));
    }
  }

  function pushScope() {
    scopes.push({ level: capturing.length, vars: new Map() });
  }

  // Returns a wasm local name that no other binding in this function has,
  // lambdas included, so a captured variable keeps its name inside them.
  function declare(
    name: string,
    ty: Type,
    pos: Pos,
    mut = false,
    through = mut,
  ): string {
    bound.push({ ty, pos });
    const n = used.get(name) ?? 0;
    used.set(name, n + 1);
    const local = n === 0 ? name : name + "." + n;
    const scope = scopes[scopes.length - 1];
    scope.vars.set(name, { local, ty, level: scope.level, mut, through });
    return local;
  }

  // Finds a local variable, recording it as a capture of every lambda
  // between its binding and this use.
  function lookup(name: string): Binding | undefined {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const b = scopes[i].vars.get(name);
      if (b === undefined) continue;
      for (let k = b.level; k < capturing.length; k++) {
        capturing[k].set(b.local, b);
      }
      return b;
    }
    return undefined;
  }

  // Whether the bare `name` is something here already: a local, a
  // top-level variable or a function.
  function taken(name: string): boolean {
    return scopes.some((s) => s.vars.has(name)) ||
      info.globals.has(ownGlobal(name)) || BUILTIN_FNS.includes(name) ||
      info.fns.has(own(name));
  }

  // What to add of a value of the type `t`, which will not do as it is: that
  // it may be `nil`, or that it is a function which nobody called, where what
  // it holds or gives `would` do.
  function unready(t: Type, would: (t: Type) => boolean): string {
    const u = opened(t);
    if (u.k === "fn" && u.params.length === 0 && would(opened(u.ret))) {
      return "; it is a function: `()` calls it";
    }
    if (isNamed(u, LINK) && u.k === "adt" && would(opened(u.args[0]))) {
      return "; it is a link: `x^` is what it leads to";
    }
    return depth(u) > 0 && would(stripped(u))
      ? "; it may be `nil`: `?? x` says what to take then, and `!` that it " +
        "is not"
      : "";
  }

  // Whether a value of the type `t` has a field, a property or a function `m`,
  // or the operator that `m` is the function of.
  function hasMember(t: Type, m: string): boolean {
    if (t.k === "meta") return false;
    if (methodArity(t, m) >= 0 || t.k === "array" && m === COUNT) return true;
    if (isInteger(t) || isFloat(t) || t.k === "vec") {
      return [ARITH_OPS, SET_OPS, BIG_OPS, UNARY_OPS].some((ops) =>
        Object.values(ops).includes(m)
      );
    }
    return t.k === "adt" &&
      (info.adts.get(t.name)?.fields?.some((f) => f.name === m) ?? false);
  }

  function notOptional(t: Type): string {
    return "this must be a value that may be missing, a `T?`, but is " +
      showType(t) +
      (isNamed(opened(t), "core.Result") ? "; its `.value` is one" : "");
  }

  // Whether `p` is what the parser writes for `?.`: see `suffixed` there.
  function maybe(p: Pattern): boolean {
    return p.k === "ctor" && p.args[0]?.k === "bind" &&
      p.args[0].name === MAYBE;
  }

  // What `%maybe` stands for in `a?.b`, by the local that it is: each place
  // it is read at, and what changes it, if anything does, as `changed` says.
  const chains = new Map<
    string,
    { uses: Expr[]; how?: string; whole?: boolean }
  >();

  // `a?.b`, the `match` that `e` is, where something changes what `a` holds:
  // that is then changed where it is. `%maybe`, which is `local`, becomes
  // `a!` in each place, and what finding `a` takes is worked out once and
  // before: `xs[f()]?.n = 1` is `let %v = f()` and that of `xs[%v]`.
  function inPlace(e: Expr & { k: "match" }, local: string, ty: Type) {
    const chain = chains.get(local);
    if (chain?.how === undefined) return;
    const before = trips.length;
    changed(e.scrut, chain.how);
    if (chain.whole) notSelf(e.scrut);
    // What a property gave is put back only where there was a value.
    const back = backOf(trips.slice(before));
    if (back.length > 0) {
      const body = e.arms[0].body;
      replace(body, followed([], { ...body }, body.ty!, back));
    }
    const stmts: Stmt[] = [];
    fixed(e.scrut, stmts);
    for (const use of chain.uses) {
      const { pos, ty } = use;
      const at = again(e.scrut);
      replace(use, { k: "field", pos, e: at, name: SOME, namePos: e.pos, ty });
    }
    (e.arms[0].pat as Pattern & { k: "ctor" }).args = [
      { k: "wild", pos: e.pos },
    ];
    if (stmts.length === 0) return;
    const tail: Expr = { ...e, ty };
    typed.push(tail);
    replace(e, { k: "block", pos: e.pos, stmts, tail });
  }

  // Works out what finding the place `p` takes in `stmts`, under names.
  //
  // `taken` has what is put in each variable that holds what a property
  // gives, where that is not yet done: see `roundTrip`.
  function fixed(p: Expr, stmts: Stmt[], taken?: Map<string, Expr>) {
    if (p.k === "field" && p.global === undefined) {
      if (p.follow) p.e = steady(p.e, stmts);
      else fixed(p.e, stmts, taken);
    } else if (p.k === "index") {
      fixed(p.e, stmts, taken);
      const { i } = p;
      const at = i.k === "var" ? i.local : undefined;
      const was = { ...i };
      if (i.k === "int" || (at !== undefined && placed.has(at))) return;
      if (opened(p.e.ty!).k === "adt") {
        p.i = steady(i, stmts);
        if (p.i.k === "var") wasAt.set(p.i.local ?? "", was);
        return;
      }
      if (i.k === "unary" && i.e.k === "int") p.i = fromEnd(i, p.e, taken);
      else {
        // Most are not below zero, and are asked no more.
        const { pos } = i;
        const n = steady(i, stmts);
        const less: Expr = { k: "int", pos, text: "0", ty: INT };
        const cond: Expr = {
          k: "binary",
          pos,
          op: "<",
          l: n,
          r: less,
          ty: { k: "bool" },
        };
        const of = (tail: Expr): Expr => ({
          k: "block",
          pos,
          stmts: [],
          tail,
          ty: INT,
        });
        const then = of(fromEnd({ ...n }, p.e, taken));
        p.i = { k: "if", pos, cond, then, else: of({ ...n }), ty: INT };
      }
      p.i = held(p.i, stmts, false);
      const { local } = p.i as Expr & { k: "var" };
      placed.add(local!);
      wasAt.set(local!, was);
    }
  }

  // The indexes that the compiler has put in a variable and that are not
  // below zero, but where there is no such element.
  const placed = new Set<string>();

  // The index `i` of `xs`, counted from the start if it is below zero.
  function fromEnd(i: Expr, xs: Expr, taken?: Map<string, Expr>): Expr {
    const { pos } = i;
    // Another of `xs`, of what the property gives now.
    const now = (e: Expr): Expr => {
      const init = e.k === "var" ? taken?.get(e.local ?? "") : undefined;
      if (init === undefined && e.k !== "field" && e.k !== "index") {
        return again(e);
      }
      const made = { ...(init ?? e) };
      if (made.k === "field" || made.k === "index") made.e = now(made.e);
      if (made.k === "index") made.i = again(made.i);
      if (made.k === "call") made.args = made.args.map(now);
      typed.push(made);
      return made;
    };
    const count: Expr = {
      k: "call",
      pos,
      callee: { k: "var", pos, name: COUNT },
      args: [now(xs)],
      direct: "%len",
      ty: INT,
    };
    return {
      k: "call",
      pos,
      callee: { k: "var", pos, name: "placeFrom" },
      args: [i, count],
      direct: "core.placeFrom",
      targs: [],
      ty: INT,
    };
  }

  // Whether working `e`, which has been checked, out surely changes nothing.
  function harmless(e: Expr): boolean {
    const all = (es: Expr[]) => es.every(harmless);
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
        return harmless(e.e);
      case "index":
        return all([e.e, e.i]);
      case "binary":
        return all([e.l, e.r]);
      case "if":
        return all([e.cond, e.then]) &&
          (e.else === undefined || harmless(e.else));
      case "block":
        return e.stmts.length === 0 &&
          (e.tail === undefined || harmless(e.tail));
      case "ctor":
        return all(e.args);
      case "record":
        return e.fields.every((f) => harmless(f.value));
      case "array":
        return all(e.elems);
      case "call": {
        const d = e.direct ?? "";
        if (!all(e.args)) return false;
        if (d === "%len" || d === "core.mapSure") return true;
        const f = info.fns.get(d);
        if (f === undefined || f.changes) return false;
        // Core's own, which calls nothing of the program's; or a property
        // that is a field.
        return f.place !== undefined ||
          (d.startsWith("core.") && f.tparams.length === 0 &&
            f.params.every((t) => t.k !== "fn"));
      }
      default:
        return false;
    }
  }

  // Has the place that `e` changes, an assignment or a call, found before
  // what may change something else in it: `xs[k].push(f())` is `{ let %v =
  // k; xs[%v].push(f()) }`.
  function settle(e: Expr, ty: Type) {
    let place: Expr;
    let rest: Expr[];
    if (e.k === "assign") {
      place = e.target;
      rest = [e.value];
    } else if (
      e.k === "call" && e.direct !== undefined && e.args.length > 1 &&
      (e.direct === "%push" || info.fns.get(e.direct)?.changes)
    ) {
      place = e.args[0];
      rest = e.args.slice(1);
    } else return;
    if (place.k === "var" || rest.every(harmless)) return;
    const stmts: Stmt[] = [];
    fixed(place, stmts);
    if (stmts.length === 0) return;
    // `xs[k] ++= v` still begins with what is there.
    if (e.k === "assign") {
      let l = e.value;
      while (true) {
        if (l.k === "binary") l = l.l;
        else if (l.k === "call" && l.direct === "core.Text::concat") {
          l = l.args[0];
        } else break;
      }
      alike(
        l,
        place,
        new Set(stmts.map((s) => s.k === "let" ? s.local! : "")),
      );
    }
    const made = { ...e };
    replace(e, followed(stmts, made, ty, []));
  }

  // Gives `e` the indexes of `place`, which are variables of `made`, if it
  // was the same place.
  function alike(e: Expr, place: Expr, made: Set<string>) {
    const pairs: [Expr & { k: "index" }, Expr][] = [];
    let [a, b] = [e, place];
    while (a.k === b.k) {
      if (a.k === "var" && b.k === "var") {
        if (a.local !== b.local || a.global !== b.global) return;
        for (const [x, i] of pairs) x.i = again(i);
        return;
      }
      if (a.k === "field" && b.k === "field") {
        if (a.name !== b.name || a.follow || b.follow) return;
        [a, b] = [a.e, b.e];
      } else if (a.k === "index" && b.k === "index") {
        const was = b.i.k === "var" ? wasAt.get(b.i.local ?? "") : undefined;
        if (!sameIndex(a.i, was ?? b.i)) return;
        if (b.i.k === "var" && made.has(b.i.local!)) pairs.push([a, b.i]);
        [a, b] = [a.e, b.e];
      } else return;
    }
  }

  // Whether the two are one variable, or one number.
  function sameIndex(a: Expr, b: Expr): boolean {
    if (a.k === "int" && b.k === "int") return a.text === b.text;
    if (a.k === "str" && b.k === "str") return a.value === b.value;
    if (a.k === "unary" && b.k === "unary") {
      return a.op === b.op && sameIndex(a.e, b.e);
    }
    return a.k === "var" && b.k === "var" && a.local === b.local &&
      a.global === b.global && a.fn === undefined && b.fn === undefined;
  }

  // What each index was that `fixed` has put in a variable.
  const wasAt = new Map<string, Expr>();

  // `init`, or a name for it in `stmts` if it may not stay the same.
  function steady(init: Expr, stmts: Stmt[]): Expr {
    if (init.k === "int" || init.k === "str" || init.k === "bool") return init;
    if (init.k === "var" && init.global === undefined) {
      const b = lookup(init.name);
      if (b === undefined || !b.mut) return init;
    }
    return held(init, stmts, false);
  }

  // A variable of the compiler's own that holds `init`, made in `stmts`.
  function held(init: Expr, stmts: Stmt[], mut: boolean): Expr {
    const { pos, ty } = init;
    const name = "%v" + copies++;
    const local = declare(name, ty!, pos, mut);
    stmts.push({ k: "let", pos, name, init, mut, local });
    const made: Expr = { k: "var", pos, name, local, ty };
    typed.push(made);
    return made;
  }

  // Another of the place `p`, whose types are known.
  function again(p: Expr): Expr {
    const made = { ...p };
    if (made.k === "field" || made.k === "index") made.e = again(made.e);
    if (made.k === "index") made.i = again(made.i);
    if (made.k === "var") chains.get(made.local ?? "")?.uses.push(made);
    typed.push(made);
    return made;
  }

  // What the expression being checked changes in what a property or a
  // subscript with a `set` gives, `n` in `b.p.n = 1`: `find` is what finding
  // `b` takes, `take` puts `b.p` in a `var` of its own, which is then changed
  // in its place, and `back` gives that to the `set`.
  type Trip = { find: Stmt[]; take: Stmt[]; back: Stmt[] };
  const trips: Trip[] = [];

  // Each property whose place is being changed: one that is made of itself,
  // `get .p:T { .p }`, has none.
  const placing: string[] = [];

  // Makes `p`, the call that reads a property or a subscript, the place that
  // its `get` gives and its `set` assigns to, `b.a` for `b.p` of a `get
  // .p:T { .a }`: that is changed where it is, and nothing is copied. Says
  // whether there is one.
  function atPlace(p: Expr & { k: "call" }): boolean {
    const path = info.fns.get(p.direct!)?.place;
    const back = info.fns.get(p.direct + "=")?.place;
    if (path === undefined || back === undefined) return false;
    if (path.join(" ") !== back.join(" ")) return false;
    reach(info, mod, p.direct!, p.pos);
    reach(info, mod, p.direct + "=", p.pos);
    const { pos, ty } = p;
    let e = p.args[0];
    for (const step of path) {
      if (step[0] === "@") {
        const full = step.slice(1);
        const g = info.globals.get(full);
        if (g === undefined || !g.ready) return false;
        e = { k: "var", pos, name: full, global: full, ty: g.ty };
        continue;
      }
      e = step === "[]"
        ? { k: "index", pos, e, i: p.args[1] }
        : step[0] === "#"
        ? { k: "index", pos, e, i: indexOf(step, pos) }
        : step === "^"
        ? { k: "caret", pos, e }
        : { k: "field", pos, e, name: step, namePos: pos, ours: true };
    }
    // A `get` may give a `T?` of what is a `T`.
    if (showType(expr(e)) !== showType(ty!)) return false;
    unify(e.ty!, ty!);
    replace(p, e);
    return true;
  }

  // Whether `p` is `xs[a ..< b]`, of an array or Bytes.
  function isSlice(p: Expr & { k: "call" }): boolean {
    return p.direct === "core.arraySlice" || p.direct === "core.bytesSlice";
  }

  // Has `p`, the call that reads a property or a subscript, changed so. What
  // is changed in it is changed as `how` says.
  function trip(
    p: Expr & { k: "call" },
    how: string,
    instead: string,
  ): void {
    const find: Stmt[] = [];
    const take: Stmt[] = [];
    const pos = p.pos;
    const { name, pos: namePos } = p.callee as Expr & { k: "var" };
    const init = { ...p, args: [...p.args] };
    let target: Expr | undefined = undefined;
    // Changes the place that `p` gives, if it gives one.
    const inPlace = () => {
      const which = p.direct!;
      if (placing.includes(which) || !atPlace(p)) return false;
      placing.push(which);
      changed(p, how, false, instead);
      placing.pop();
      return true;
    };
    if (p.args.length === 0) {
      if (!info.fns.has(p.direct + "=")) noSet(namePos, name, instead);
      if (inPlace()) return;
    } else {
      const base = p.args[0];
      const sub = name.startsWith("[") || isSlice(p);
      // That a subscript has none is said as its element is put back.
      if (!sub && onValue(opened(base.ty!), name + "=") === undefined) {
        noSet(namePos, name, instead);
      }
      changed(
        base,
        sub
          ? "whose elements cannot be assigned to"
          : "whose `" + name + "` cannot be assigned to",
      );
      if (inPlace()) return;
      fixed(base, find);
      if (sub) init.args[1] = steady(p.args[1], find);
      target = sub
        ? { k: "index", pos, e: again(base), i: again(init.args[1]) }
        : { k: "field", pos, e: again(base), name, namePos };
    }
    typed.push(init);
    const { ty } = p;
    const own = held(init, take, true) as Expr & { k: "var" };
    replace(p, { ...own, ty });
    const value: Expr = { k: "var", pos, name: own.name };
    let put: Expr;
    if (target === undefined) {
      // That of a type, whose `set` is a function of it.
      expr(value);
      put = {
        k: "call",
        pos,
        callee: { k: "var", pos: namePos, name: name + "=" },
        args: [value],
        direct: init.direct + "=",
        targs: init.targs,
        reads: true,
        ty: UNIT,
      };
      typed.push(put);
    } else {
      put = { k: "assign", pos, target, value };
      expr(put, undefined, true);
    }
    trips.push({ find, take, back: [{ k: "expr", pos, e: put, semi: true }] });
  }

  function noSet(pos: Pos, name: string, instead: string): never {
    return fail(
      pos,
      "`" + name + "` has no `set`: what it gives cannot be changed" + instead,
    );
  }

  // What puts back all that `made` took, the last taken first.
  function backOf(made: Trip[]): Stmt[] {
    const back = made.flatMap((t) => t.back).reverse();
    for (const t of made) t.back = [];
    return back;
  }

  // `first`, then `e`, whose type is `ty`, and then `back`, all of them
  // checked: a block whose value is that of `e`.
  function followed(first: Stmt[], e: Expr, ty: Type, back: Stmt[]): Expr {
    const pos = e.pos;
    e.ty = ty;
    typed.push(e);
    const t = opened(ty);
    if (back.length === 0 || (t.k === "meta" && t.div === true)) {
      return { k: "block", pos, stmts: first, tail: e, ty };
    }
    if (t.k === "unit") {
      const stmts: Stmt[] = [...first, { k: "expr", pos, e, semi: true }];
      stmts.push(...back);
      return { k: "block", pos, stmts, tail: undefined, ty };
    }
    const stmts = [...first];
    const tail = held(e, stmts, false);
    stmts.push(...back);
    return { k: "block", pos, stmts, tail, ty };
  }

  // `e`, of type `ty`, with what it changes in what a property gives taken
  // before it and put back after it. What `e` gives to it is worked out
  // before it is taken.
  function roundTrip(e: Expr, ty: Type, mine: Trip[]) {
    const find = mine.flatMap((t) => t.find);
    const take = mine.flatMap((t) => t.take);
    const back = backOf(mine);
    const made = { ...e };
    const given = (x: Expr) =>
      x.k === "inout" || x.k === "lambda" ? x : steady(x, find);
    const [to, ...rest] = made.k === "assign"
      ? [made.target, made.value]
      : made.k === "call" && made.direct !== undefined
      ? made.args
      : [];
    if (to !== undefined && !rest.every(harmless)) {
      const taken = new Map(
        take.map((s) => {
          const l = s as Stmt & { k: "let" };
          return [l.local!, l.init];
        }),
      );
      fixed(to, find, taken);
    }
    if (made.k === "assign") made.value = given(made.value);
    else if (made.k === "call" && made.direct !== undefined) {
      made.args = made.args.map((x, n) => n === 0 ? x : given(x));
    }
    replace(e, followed([...find, ...take], made, ty, back));
  }

  // Refuses to assign to `self!`: `self` stays the optional that it is.
  function notSelf(e: Expr) {
    let root = e;
    while (root.k === "field" && root.name === SOME) root = root.e;
    if (root.k !== "var" || root.name !== "self" || !f.self) return;
    if (lookup("self")?.level === 0) {
      fail(e.pos, "`self` cannot be assigned to");
    }
  }

  // Whether `t` is a tuple whose member named `name` is a function, which
  // `x.name(y)` then calls.
  function holdsFunction(t: Type, name: string): boolean {
    if (t.k !== "adt" || !isTupleName(t.name)) return false;
    const at = t.labels?.indexOf(name) ?? -1;
    return at >= 0 && opened(t.args[at]).k === "fn";
  }

  // Whether `callee`, in `(x.f)(y)`, is a property, whose function is then
  // what is called.
  function ofProperty(callee: Expr & { k: "field" }): boolean {
    unknownBase(callee.e);
    const t = settled(expr(callee.e));
    const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
    return isProperty(t, callee.name) &&
      !adt?.fields?.some((f) => f.name === callee.name);
  }

  // Refuses to call `callee`, which is the property `f`.
  function isRead(callee: Expr & { k: "field" | "static" }, f: FnSig): never {
    const at = callee.k === "static" ? "T::" : "x.";
    return fail(
      callee.namePos,
      "`" + callee.name + "` is a property: read it without `()`" +
        (f.ret.k === "fn"
          ? ", and call the function it gives as `(" + at + callee.name +
            ")(...)`"
          : ""),
    );
  }

  // Whether the one argument of `s.mapped(...)` is a function: a closure,
  // or a name, a field or a call whose type is one.
  function givesFunction(e: Expr): boolean {
    if (e.k === "lambda") return true;
    if (!["var", "field", "call", "static"].includes(e.k)) return false;
    return opened(expr(e)).k === "fn";
  }

  // Refuses to change what `e` is, or holds, where that is in a field of a
  // struct of another file that has a constructor in place of its fields:
  // `n` in `p.n = v`, and `xs` in `p.xs[i].x = v`.
  function kept(e: Expr) {
    while (e.k === "index" || (e.k === "field" && !e.follow)) {
      if (e.k === "field" && !e.ours) {
        if (variable(e) !== undefined) return;
        const t = e.e.ty === undefined ? undefined : opened(e.e.ty);
        const adt = t?.k === "adt" ? info.adts.get(t.name) : undefined;
        if (
          adt?.instead !== undefined && adt.home !== mod.name &&
          adt.fields!.some((f) => f.name === (e as { name: string }).name)
        ) {
          fail(
            e.namePos,
            "`" + e.name + "` is changed only in the file that declares `" +
              shownName(adt.name) + "`, as it has a constructor for its fields",
          );
        }
      }
      e = e.e;
    }
  }

  // Refuses to change `self` of type `ty`, a value that was given to the
  // function and not where it is, unless it has elements or fields.
  // `instead` says what gives a new one.
  function solid(pos: Pos, ty: Type, instead = "") {
    const t = opened(ty);
    if (t.k === "array" || t.k === "param") return;
    if (t.k === "adt" && info.adts.get(t.name)?.fields !== undefined) return;
    fail(
      pos,
      "`self` is a `" + showType(t) + "`, which has nothing in it to change" +
        (instead === "" ? ": declare a `let` that gives a new one" : instead),
    );
  }

  // Refuses to change what `e` holds, which `how` says, when the variable
  // it is reached through is a `let`: `xs` in `xs[i] = v`, `p.at.x = v`
  // and `xs.push(v)`; and when it is a value that no variable holds, such
  // as what a call gives.
  // A function bound to a value, `made`, changes a `var` of its own.
  // `instead` is what else could be called, where there is something.
  function changed(
    e: Expr,
    how: string,
    made = false,
    instead = "",
  ): void {
    if (!made) kept(e);
    let root = e;
    while (
      root.k === "index" ||
      (root.k === "field" && !root.follow && variable(root) === undefined)
    ) {
      // Nor is a Buffer what its variable alone holds.
      if (root.k === "index" && root.e.ty !== undefined) {
        const on = opened(root.e.ty);
        if (on.k === "adt" && on.name === BUFFER) return;
      }
      root = root.e;
    }
    // What a place begins with, where the parser named it.
    if (root.k === "var") root = begun.get(root.name) ?? root;
    // What a link links to can always be changed.
    if (root.k === "field" && root.follow) return;
    const chain = root.k === "var" && root.name === MAYBE
      ? chains.get(root.local!)
      : undefined;
    if (chain !== undefined) {
      // What is asked of an optional changes what that holds: `inPlace`
      // sees to it.
      if (!made) chain.how ??= how;
      return;
    }
    let name: string;
    if (root.k === "var" && root.global === undefined) {
      // What the compiler names for itself, such as the iterator of a
      // `for`, is its own to change.
      if (root.fn !== undefined || root.name.startsWith("%")) return;
      const b = lookup(root.name);
      if (b === undefined || b.through) return;
      name = root.name;
    } else {
      const g = root.k === "var" ? root.global : variable(root);
      if (g === undefined) {
        // A value that a call or a literal gives is a new one, which
        // nothing else holds: changing it would change nothing.
        if (made) return;
        // What a property gives is changed, and given to its `set`; and so
        // is a slice, which is then put in its place.
        if (root.k === "call" && (root.reads || isSlice(root))) {
          return trip(root, how, instead);
        }
        fail(e.pos, "this is a value that nothing holds, " + how + instead);
      }
      if (info.globals.get(g)!.mut) return;
      name = root.k === "var" ? root.name : g;
    }
    if (name === "self") {
      const b = root.k === "var" ? lookup(name) : undefined;
      if (b !== undefined) solid(e.pos, b.ty, instead);
      fail(
        e.pos,
        f.prop || f.short.startsWith("[")
          ? "`self` is a `let` in a `get`, " + how + instead
          : "`self` is a `let` in a function declared `let`, " + how +
            ": declare it `var ." + f.short + "`" + instead,
      );
    }
    fail(
      e.pos,
      "`" + name + "` is a `let`, " + how + ": declare it with `var`" +
        instead,
    );
  }

  // `var e`, given to a parameter of type `want` declared `var`: `e` must
  // be a local `var`, which is shared with the call, or `r^`, whose `r` is
  // given.
  function inout(arg: Expr & { k: "inout" }, want: Type, which: string) {
    const place = arg.e;
    // What is given is a link to the variable.
    arg.ty = { k: "adt", name: LINK, args: [want] };
    typed.push(arg);
    if (place.k === "var") {
      const b = lookup(place.name);
      if (b === undefined) {
        fail(
          place.pos,
          which + " is a local `var` or `r^`, not the top-level `" +
            place.name + "`",
        );
      }
      if (!b.mut) {
        fail(
          place.pos,
          "`" + place.name + "` is a `let`, which " + which +
            " may change: declare it with `var`",
        );
      }
      expect(place, want, which);
      f.boxed!.add(b.local);
      arg.local = b.local;
      return;
    }
    if (place.k === "caret") {
      expect(place, want, which);
      if ((place as Expr).k === "field") return;
    }
    fail(
      place.pos,
      which + " is given a local `var`, `var x`, or what a link links " +
        "to, `var r^`",
    );
  }

  // Whether the variable `p`, given as `var p`, is given as a copy that
  // is written back: anything but a local `var` and `r^`. It is reached
  // from a variable, or from `r^`, through fields and elements.
  function copied(p: Expr): boolean {
    if (p.k === "var") {
      return lookup(p.name) === undefined || p.name === "self" ||
        p.name === MAYBE;
    }
    if (p.k !== "field" && p.k !== "index") return false;
    let root: Expr = p;
    while (root.k === "field" || root.k === "index") root = root.e;
    if (root.k !== "var" && root.k !== "caret") {
      fail(
        p.pos,
        "a parameter declared `var` is given a variable, `var x`, and not " +
          "a part of a value that a call makes",
      );
    }
    return true;
  }

  // `STD.name`: core's function `name`, whatever the program calls its own.
  function std(pos: Pos, name: string): Expr {
    return {
      k: "field",
      pos,
      e: { k: "var", pos, name: "STD" },
      name,
      namePos: pos,
    };
  }

  // The subscripts that types declare, by their names, `[Int64]` and the
  // like: the type of what is between the brackets, as it was written.
  let declared: string[] | undefined = undefined;
  function subscriptNames(): string[] {
    if (declared !== undefined) return declared;
    const names = new Set<string>();
    for (const full of info.fns.keys()) {
      const at = full.indexOf("::[");
      if (at >= 0 && full.endsWith("]")) names.add(full.slice(at + 2));
    }
    declared = [...names].sort();
    return declared;
  }

  // The subscript of a value of type `on` that `value[i]` is, by its
  // name, if the type has any: the only one, or the one that takes what
  // `i` is. A type parameter has those its traits give.
  function subscriptOf(on: Type, i: Expr, pos: Pos): string | undefined {
    // A `[T]`, a `[K:V]` and a Text have their own.
    if (on.k === "array" || on.k === "meta") return undefined;
    if (on.k === "adt" && (on.name === "core.Dict" || on.name === STRING)) {
      return undefined;
    }
    const found = subscriptNames().filter((n) => onValue(on, n)?.self);
    if (found.length === 0) return undefined;
    if (found.length === 1) {
      unrivalled(on, found[0], pos);
      return found[0];
    }
    const taken = (n: string) => onValue(on, n)!.params[1];
    const at = settled(expr(i));
    // What could be of any type is a place, as in an array.
    const place = found.find((n) => opened(taken(n)).k === INT.k);
    if (at.k === "meta" && place !== undefined) {
      unify(at, INT);
      return place;
    }
    if (at.k === "meta") {
      fail(
        i.pos,
        "`" + showType(on) + "` has more than one subscript, and what is " +
          "in `[]` could be of any type: give it a type",
      );
    }
    const fit = found.filter((n) =>
      subscriptHead(taken(n)) === subscriptHead(at)
    );
    const any = found.filter((n) => subscriptHead(taken(n)) === "");
    const one = fit.length > 0 ? fit : any;
    if (one.length === 1) return one[0];
    if (one.length > 1) {
      fail(
        pos,
        "`" + showType(on) + "` has more than one subscript that takes " +
          showType(at) + ": " + one.map((n) => "`" + n + "`").join(" and "),
      );
    }
    return fail(
      i.pos,
      "`" + showType(on) + "` has no subscript that takes " + showType(at) +
        ": it has " + found.map((n) => "`" + n + "`").join(" and "),
    );
  }

  // `value[i]` of a type of the program's or the library's, or of a type
  // parameter, that has no subscript.
  function noSubscript(on: Type, pos: Pos) {
    if (
      on.k === "param" ||
      (on.k === "adt" && on.name !== "core.Dict" && on.name !== STRING)
    ) {
      fail(
        pos,
        "`" + showType(on) + "` declares no subscript: a value of it has " +
          "no `[i]`",
      );
    }
  }

  // A copy of what `p` is written as, as far as it is a variable, its
  // fields and its elements: it can be looked at for its type while `p`
  // itself stays as written, to be given as a `var`.
  function place(p: Expr): Expr {
    if (p.ty !== undefined) return p;
    if (p.k === "var") return { ...p };
    if (p.k === "field" || p.k === "index" || p.k === "caret") {
      return { ...p, e: place(p.e) };
    }
    return p;
  }

  // Whether `name` is core.tsugi's `m` of an array or of any sequence, and
  // not what an optional or a type of a program has by that name.
  function ofSequences(name: string, m: string): boolean {
    return ["Array::", "core.Array::", "core.Sequence::"].some((of) =>
      name === of + m
    );
  }

  // What `joined()` of a `t` puts between each two parts: an empty one of
  // them, if they are Text, Bytes or arrays.
  function nothingOf(t: Type, pos: Pos): Expr | undefined {
    if (t.k === "param") return undefined;
    const of = traitArgsOf(SEQUENCES, t);
    if (of === undefined) return undefined;
    const part = opened(of[0]);
    const empty: Expr = { k: "str", pos, value: "" };
    if (isBytes(part)) return empty;
    if (part.k === "array") return { k: "array", pos, elems: [] };
    if (!isNamed(part, STRING)) return undefined;
    const callee: Expr = { k: "var", pos, name: "core.stringLiteral" };
    return { k: "call", pos, callee, args: [empty] };
  }

  // Has `e`, `xs.flatMap(f)` with its arguments checked, be core.tsugi's own
  // for what `f` makes: optionals, which are no sequence, or arrays and
  // ranges, which are walked quicker as such. It gives a `ret`.
  function flattened(e: Expr & { k: "call" }, targs: Type[], ret: Type) {
    const made = opened(targs[targs.length - 1]);
    const on = opened(expr(e.args[0]));
    const some = isNamed(made, "core.Option");
    if (
      !some && made.k !== "meta" && traitArgsOf(SEQUENCES, made) === undefined
    ) {
      fail(
        e.args[1].pos,
        "`flatMap` takes a function that gives a sequence or an optional, " +
          "and this gives " + showType(made),
      );
    }
    const ranges = isNamed(made, RANGE);
    if (!some && (made.k !== "array" && !ranges || on.k !== "array")) return;
    const name = ranges
      ? "flatMapRanges"
      : !some
      ? "flatMapArrays"
      : on.k === "array"
      ? "flatMapSome"
      : "flatMapSomeOf";
    const env = instead(e, targs[targs.length - 1], "core." + name);
    unify(subst(info.fns.get(e.direct!)!.ret, env), ret);
    improve();
  }

  // Has `e`, `xs.zip(ys)` with its argument checked, be core.tsugi's own for
  // two arrays. It gives a `ret`.
  function zipped(e: Expr & { k: "call" }, targs: Type[], ret: Type) {
    const both = e.args.every((a) => opened(expr(a)).k === "array");
    if (!both) return;
    const env = instead(e, targs[targs.length - 1], "core.zipArrays");
    unify(subst(info.fns.get(e.direct!)!.ret, env), ret);
    improve();
  }

  // `core.max` or `core.min`, or of what is no float core.tsugi's own.
  function ofOrder(name: string, ty: Type): string {
    const t = opened(ty);
    if (t.k === "meta" || traitArgsOf("core.FloatingPoint", t) !== undefined) {
      return name;
    }
    const of: Record<string, string> = {
      "core.max": "greater",
      "core.min": "lesser",
      "core.maxOf": "greatest",
      "core.minOf": "least",
    };
    return "core." + of[name];
  }

  // Has `e`, a call whose arguments are checked, be of core.tsugi's `name`,
  // which takes the same: what was asked of its type argument `was` no
  // longer is.
  function instead(
    e: Expr & { k: "call" },
    was: Type,
    name: string,
  ): Map<string, Type> {
    duties.splice(0, duties.length, ...duties.filter((d) => d.ty !== was));
    e.direct = name;
    const f = info.fns.get(name)!;
    e.targs = instantiate(f, e.pos);
    const env = bind(f.tparams, e.targs);
    f.params.forEach((t, i) => unify(subst(t, env), expr(e.args[i])));
    return env;
  }

  // Fails if `e`, the block of an `if` at `pos` that has no `else`, ends in
  // a value, where one is wanted of the `if`.
  function valued(pos: Pos, e: Expr) {
    if (IDLE.includes(last(e).k)) {
      fail(pos, NO_ELSE);
    }
  }

  // What `e` ends in, if it is a block, or else itself.
  function last(e: Expr): Expr {
    return e.k === "block" && e.tail !== undefined ? last(e.tail) : e;
  }

  // Looks at each number, array, map, closure and `nil` written out in the
  // tuple `value`, which is to be assigned to the `targets`, as what is of the
  // type of its target: `(bs[0], n) = (4, 5)`.
  function eachTo(targets: Expr[], value: Expr) {
    if (value.k !== "ctor" || !value.std || !value.name.startsWith("Tuple")) {
      return;
    }
    if (value.args.length !== targets.length) return;
    for (const [n, to] of targets.entries()) {
      const v = value.args[n];
      if (to.k === "ctor") {
        eachTo(to.args, v);
        continue;
      }
      const number = numeral(v);
      const none = bareNil(v);
      if (!number && !none && !["array", "map", "lambda"].includes(v.k)) {
        continue;
      }
      const of = targetType(to);
      if (of === undefined) continue;
      if (none) {
        // What takes a key out of a map is an optional too.
        const o = opened(of);
        const option = o.k === "adt" && o.name === "core.Option";
        if (option || to.k === "index") {
          expr(v, option ? o : { k: "adt", name: "core.Option", args: [o] });
        }
        continue;
      }
      const t = stripped(of);
      const fits = number
        ? ["int", "sized", "float", "float32"].includes(t.k)
        : v.k === "array"
        ? t.k === "array"
        : v.k === "map"
        ? t.k === "adt" && t.name === "core.Dict"
        : t.k === "fn";
      if (fits) expr(v, t);
    }
  }

  // The type of what `to` is, a variable, a field or an element, that is
  // assigned to, if that is easily told.
  function targetType(to: Expr): Type | undefined {
    if (to.k === "var" && to.name !== "_" || to.k === "field") {
      return expr(place(to));
    }
    if (to.k !== "index" || to.i.k === "binary") return undefined;
    if (!["var", "field", "index"].includes(to.e.k)) return undefined;
    const on = opened(expr(place(to.e)));
    if (on.k === "array") return on.elem;
    return on.k === "adt" && on.name === "core.Dict" ? on.args[1] : undefined;
  }

  // `Type::[K]=(var value, i, v)`: the `set` of a subscript, which is
  // given the variable to change as `mapSet` is. `head` is the type, or
  // the trait that gives the subscript to it.
  function subscriptSetCall(
    pos: Pos,
    ty: string,
    head: string,
    name: string,
    value: Expr,
    i: Expr,
    v: Expr,
  ): Expr {
    let root = value;
    while (root.k === "field" || root.k === "index") root = root.e;
    const call: Expr = {
      k: "call",
      pos,
      callee: { k: "static", pos, tyName: ty, name, namePos: pos, head },
      args: [{ k: "inout", pos: value.pos, e: value }, i, v],
    };
    if (root.k === "var" || root.k === "caret") return call;
    const hidden = "%v" + copies++;
    (call.args[0] as Expr & { k: "inout" }).e = {
      k: "var",
      pos: value.pos,
      name: hidden,
    };
    return {
      k: "block",
      pos,
      stmts: [
        { k: "let", pos: value.pos, name: hidden, init: value, mut: true },
        { k: "expr", pos, e: call, semi: true },
      ],
      tail: undefined,
    };
  }

  // `m[k] = v` that finds the entry of `k` once, as `m[k] = (m[k] ?? 0) +
  // 1` would have it found twice: `{ let %e = mapFind(m, k); mapPut(var m,
  // k, %e, v) }`, where each `m[k]` that `v` reads is `mapValueAt(m, %e)`,
  // and each `m[k] ?? d` whose `d` is a variable or written out, which is
  // then worked out to no harm, `mapValueOr(m, %e, d)`.
  // That is when `m` is a variable, `k` a variable or a number, Bytes or
  // `true` or `false` written out, a key that core hashes and compares,
  // and `v` reads `m[k]` and surely changes neither: it calls nothing.
  // Otherwise undefined.
  function mapUpdate(pos: Pos, m: Expr, k: Expr, v: Expr): Expr | undefined {
    if (m.k !== "var" || m.fn !== undefined || m.ty === undefined) {
      return undefined;
    }
    const map = prune(m.ty);
    if (map.k !== "adt" || !coreHashed(map.args[0])) return undefined;
    if (
      !(k.k === "var" && k.fn === undefined) && k.k !== "int" &&
      k.k !== "str" && k.k !== "bool"
    ) return undefined;
    const reads: Expr[] = [];
    const seen: Expr[] = [];
    if (!still(v, m, k, reads, seen) || reads.length === 0) return undefined;
    // What has been checked is not checked again, and so what `v` is
    // made of is checked anew, with the reads it now has.
    for (const x of seen) delete x.ty;
    const entry = "%e" + copies++;
    // A copy of a variable or a key, to be checked.
    const copy = (x: Expr): Expr => {
      const c = { ...x };
      delete c.ty;
      return c;
    };
    for (const read of reads) {
      const at: Expr = { k: "var", pos: read.pos, name: entry };
      replace(
        read,
        read.k === "match"
          ? {
            k: "call",
            pos: read.pos,
            callee: std(read.pos, "mapValueOr"),
            args: [copy(m), at, read.arms[1].body],
          }
          : {
            k: "call",
            pos: read.pos,
            callee: std(read.pos, "mapValueAt"),
            args: [copy(m), at],
          },
      );
    }
    const find: Expr = {
      k: "call",
      pos,
      callee: std(pos, "mapFind"),
      args: [copy(m), copy(k)],
    };
    const value = prune(map.args[1]);
    const given = ["int", "sized", "float", "float32"].includes(value.k)
      ? "%n" + copies++
      : undefined;
    const put: Expr = {
      k: "call",
      pos,
      callee: std(pos, "mapPut"),
      args: [
        { k: "inout", pos: m.pos, e: m },
        k,
        { k: "var", pos, name: entry },
        given === undefined ? v : { k: "var", pos, name: given },
      ],
    };
    const stmts: Stmt[] = [
      { k: "let", pos, name: entry, init: find, mut: false },
    ];
    if (given === undefined) {
      stmts.push({ k: "expr", pos, e: put, semi: true });
      return { k: "block", pos, stmts, tail: undefined };
    }
    // A number, which is worked out first: the entry that is there takes
    // it where it is, and `m` is given to `mapPut` only for a new one.
    stmts.push({
      k: "let",
      pos,
      name: given,
      ann: { k: "name", pos, name: showType(value), args: [] },
      init: v,
      mut: false,
    });
    const there: Expr = {
      k: "assign",
      pos,
      target: {
        k: "index",
        pos,
        e: {
          k: "field",
          pos,
          e: copy(m),
          name: "_allValues",
          namePos: pos,
        },
        i: { k: "var", pos, name: entry },
      },
      value: { k: "var", pos, name: given },
    };
    stmts.push({
      k: "expr",
      pos,
      e: {
        k: "if",
        pos,
        cond: {
          k: "binary",
          pos,
          op: ">=",
          l: { k: "var", pos, name: entry },
          r: { k: "int", pos, text: "0" },
        },
        then: there,
        else: put,
      },
      semi: true,
    });
    return { k: "block", pos, stmts, tail: undefined };
  }

  // Whether working out `e`, which has been checked, surely changes no
  // variable and calls no function of a program's, gathering in `reads`
  // each `m[k]` it reads and in `seen` all it is made of.
  function still(
    e: Expr,
    m: Expr,
    k: Expr,
    reads: Expr[],
    seen: Expr[],
  ): boolean {
    seen.push(e);
    const all = (es: Expr[]) => es.every((x) => still(x, m, k, reads, seen));
    const plain = (x: Expr) =>
      x.ty !== undefined &&
      (["int", "sized", "byte", "bool", "float", "float32"].includes(
        prune(x.ty).k,
      ) || isBytes(x.ty));
    switch (e.k) {
      case "int":
      case "float":
      case "bool":
      case "str":
        return true;
      case "var":
        return e.fn === undefined;
      case "unary":
        return plain(e) && plain(e.e) && all([e.e]);
      case "binary":
        return plain(e.l) && plain(e.r) && all([e.l, e.r]);
      case "if":
        return all(
          e.else === undefined ? [e.cond, e.then] : [
            e.cond,
            e.then,
            e.else,
          ],
        );
      case "match": {
        const scrut = e.scrut;
        const or = orElse(e.arms) ? e.arms[1].body : undefined;
        if (
          or !== undefined && scrut.k === "index" && sameVar(scrut.e, m) &&
          sameKey(scrut.i, k) &&
          (["int", "float", "bool", "str"].includes(or.k) ||
            (or.k === "var" && or.fn === undefined))
        ) {
          reads.push(e);
          return true;
        }
        return all([
          e.scrut,
          ...e.arms.flatMap((a) =>
            a.guard === undefined ? [a.body] : [a.guard, a.body]
          ),
        ]);
      }
      case "index": {
        if (sameVar(e.e, m) && sameKey(e.i, k)) {
          reads.push(e);
          return true;
        }
        // What core reads: an element, or a key it hashes and compares.
        const on = e.e.ty === undefined ? undefined : prune(e.e.ty);
        if (on === undefined) return false;
        const read = on.k === "array" ||
          (on.k === "adt" && isMap(on) && coreHashed(on.args[0]));
        return read && all([e.e, e.i]);
      }
      default:
        return false;
    }
  }

  // Whether `a` and `b` are the same variable, or the same key written
  // out.
  function sameVar(a: Expr, b: Expr): boolean {
    return a.k === "var" && b.k === "var" && a.fn === undefined &&
      b.fn === undefined &&
      (a.local !== undefined
        ? a.local === b.local
        : a.global !== undefined && a.global === b.global);
  }
  function sameKey(a: Expr, b: Expr): boolean {
    if (a.k === "int" && b.k === "int") return a.text === b.text;
    if (a.k === "str" && b.k === "str") return a.value === b.value;
    if (a.k === "bool" && b.k === "bool") return a.value === b.value;
    return sameVar(a, b);
  }

  // Whether `v`, assigned to `m[k]` where the values of `m` are of type
  // `want`, is not such a value but one that may be missing: "nil" as it is
  // written, or a "maybe", a `V?` where a `V` is wanted.
  function mayLack(v: Expr, want: Type): "nil" | "maybe" | undefined {
    const bare = v.k === "ctor" && bareNil(v);
    const [got, found] = toward(v, want);
    if (bare && !unify(got, want)) return "nil";
    const w = opened(want);
    if (
      w.k !== "meta" && depth(opened(got)) === depth(w) + 1 &&
      unify(got, { k: "adt", name: "core.Option", args: [want] })
    ) return "maybe";
    if (!unify(got, want)) {
      gives(info, v);
      fail(
        v.pos,
        "assigned value must be " + showType(want) + ", found " +
          showType(found),
      );
    }
    return undefined;
  }

  // `m[k] = v` of a `v` that may be missing: `match v { some(x) => m[k] = x,
  // _ => m.remove(k) }`, and with `nil` written `m.remove(k)`. What finding
  // `m[k]` takes is worked out once.
  function mapSetOrRemove(
    e: Expr & { k: "assign" },
    target: Expr & { k: "index" },
    bare: boolean,
  ) {
    const pos = e.pos;
    const stmts: Stmt[] = [];
    if (!bare) fixed(target, stmts);
    const remove: Expr = {
      k: "call",
      pos,
      callee: {
        k: "field",
        pos,
        e: target.e,
        name: "remove",
        namePos: pos,
      },
      args: [target.i],
    };
    const made: Expr = bare ? remove : {
      k: "match",
      pos,
      scrut: e.value,
      arms: [
        {
          pat: {
            k: "ctor",
            pos,
            name: "some",
            args: [{ k: "bind", pos, name: "%value" }],
            std: true,
          },
          body: {
            k: "assign",
            pos,
            target: {
              k: "index",
              pos: target.pos,
              e: again(target.e),
              i: again(target.i),
            },
            value: { k: "var", pos, name: "%value" },
          },
        },
        { pat: { k: "wild", pos }, body: remove },
      ],
    };
    expr(made, undefined, true);
    replace(e, { k: "block", pos, stmts, tail: made });
  }

  // `mapSet(var m, k, v)`. A map that is not a variable, as what a call
  // returns, is put in one first.
  // `sliceSet(var xs, r, ys)` is `xs[r] = ys` in the same way.
  function mapSetCall(
    pos: Pos,
    m: Expr,
    k: Expr,
    v: Expr,
    setter = "mapSet",
  ): Expr {
    let root = m;
    while (root.k === "field" || root.k === "index") root = root.e;
    const call: Expr = {
      k: "call",
      pos,
      callee: std(pos, setter),
      args: [{ k: "inout", pos: m.pos, e: m }, k, v],
    };
    if (root.k === "var" || root.k === "caret") return call;
    const name = "%v" + copies++;
    (call.args[0] as Expr & { k: "inout" }).e = { k: "var", pos: m.pos, name };
    return {
      k: "block",
      pos,
      stmts: [
        { k: "let", pos: m.pos, name, init: m, mut: true },
        { k: "expr", pos, e: call, semi: true },
      ],
      tail: undefined,
    };
  }

  // `f(var a[i])`, where `a[i]` is not a local `var`: the call is given a
  // hidden `var` that holds a copy of it, which is written back once the
  // call returns, `{ let %i = i; var %v = a[%i]; let %r = f(var %v);
  // a[%i] = %v; %r }`, or with no `%r` if what it returns is dropped.
  // Each index, and what each link on the way is, is worked out once,
  // before the call.
  function copyArgs(e: Expr & { k: "call" }, drop: boolean) {
    const pos = e.pos;
    const stmts: Stmt[] = [];
    const back: Stmt[] = [];
    const hide = (init: Expr, mut: boolean, at: Pos): string => {
      const name = "%v" + copies++;
      stmts.push({ k: "let", pos: at, name, init, mut });
      return name;
    };
    const args = e.args.map((arg): Expr => {
      if (arg.k !== "inout" || !copied(arg.e)) return arg;
      const parts = new Map<Expr, string>();
      // `r^`, checked or not, is kept as the link.
      const caret = (p: Expr) =>
        p.k === "caret" || (p.k === "field" && p.follow === true);
      const fix = (p: Expr) => {
        if (caret(p)) {
          const r = (p as Expr & { k: "caret" }).e;
          parts.set(p, hide(r, false, r.pos));
        } else if (p.k === "field") fix(p.e);
        else if (p.k === "index") {
          fix(p.e);
          if (p.i.k === "var" && p.i.name.startsWith("%to")) {
            parts.set(p, p.i.name);
            return;
          }
          // Counted from the start before the call: see `once` of parser.ts.
          const at = p.i.pos;
          const name = (p.i.k === "int" ? "%v" : "%tov") + copies++;
          const late = p.i.k !== "int";
          stmts.push({ k: "let", pos: at, name, init: p.i, mut: false, late });
          parts.set(p, name);
        }
      };
      fix(arg.e);
      const named = (at: Pos, name: string): Expr => ({
        k: "var",
        pos: at,
        name,
      });
      const build = (p: Expr): Expr => {
        if (caret(p)) {
          return { k: "caret", pos: p.pos, e: named(p.pos, parts.get(p)!) };
        }
        if (p.k === "field") {
          return {
            k: "field",
            pos: p.pos,
            e: build(p.e),
            name: p.name,
            namePos: p.namePos,
            ours: p.ours,
          };
        }
        if (p.k === "index") {
          return {
            k: "index",
            pos: p.pos,
            e: build(p.e),
            i: named(p.i.pos, parts.get(p)!),
          };
        }
        return named(p.pos, (p as Expr & { k: "var" }).name);
      };
      const v = hide(build(arg.e), true, arg.e.pos);
      (stmts[stmts.length - 1] as Stmt & { k: "let" }).unique = true;
      // `self` is not assigned to: what the copy holds is put in it.
      {
        back.push({
          k: "expr",
          pos: arg.pos,
          e: {
            k: "assign",
            pos: arg.pos,
            target: build(arg.e),
            value: named(arg.e.pos, v),
            moved: true,
          },
          semi: true,
        });
      }
      return { k: "inout", pos: arg.pos, e: named(arg.e.pos, v) };
    });
    const call: Expr = { ...e, args };
    if (drop) stmts.push({ k: "expr", pos, e: call, semi: true });
    const r = drop ? "" : hide(call, false, pos);
    const made: Expr = {
      k: "block",
      pos,
      stmts: [...stmts, ...back],
      tail: drop ? undefined : { k: "var", pos, name: r },
    };
    replace(e, made);
  }

  // Fails if the range `i`, an `at`, is not one of places in an array.
  function overSlice(i: Expr, at: Type & { k: "adt" }) {
    if (!unify(at.args[0], INT)) {
      fail(
        i.pos,
        "a range of places must be of Int64, found " + showType(at),
      );
    }
  }

  // Makes `e` the expression `made`, in place.
  function replace(e: Expr, made: Expr) {
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, made);
  }

  // Whether `e`, alone in `Set(e)` of elements of type `elem`, is an array of
  // the elements. If they are arrays themselves it is one of arrays.
  function ofElements(e: Expr, elem: Type): boolean {
    const want = opened(elem);
    if (want.k !== "array") return opened(expr(e, want)).k === "array";
    const within = opened(want.elem).k;
    if (within === "array" || within === "meta") return false;
    if (e.k === "array") return e.elems.some((x) => x.k === "array");
    const t = opened(expr(e, want));
    return t.k === "array" && opened(t.elem).k === "array";
  }

  // `Set(a, b)`, which `[a:, b:]` is too, is the set of those, and `Set(...xs)`
  // that of the elements of `xs`: the work of `setOf` in core.tsugi. And
  // `Dict((k, v))` and `Dict(...pairs)` are maps, that of `dictOf`.
  function setMade(
    e: Expr & { k: "ctor" },
    hint: Type | undefined,
    of: "Set" | "Dict" = "Set",
  ): Type {
    const maker = of === "Set" ? "setOf" : "dictOf";
    const f = info.fns.get("core." + maker)!;
    const targs = instantiate(f, e.pos);
    const env = bind(f.tparams, targs);
    const ret = subst(f.ret, env);
    if (e.written !== undefined) {
      unify(
        ret,
        resolveType(info, mod, sig.tparams, {
          k: "name",
          pos: e.pos,
          name: e.name,
          mod: e.mod,
          args: e.written,
        }),
      );
    } else if (!e.std) {
      const alias = info.aliases.get(typeMade(e));
      if (alias !== undefined) {
        const free = bind(alias.params, alias.params.map(fresh));
        unify(ret, subst(aliasType(info, alias), free));
      }
    }
    if (hint !== undefined) {
      const want = opened(hint);
      if (want.k === "adt" && want.name === "core." + of) unify(ret, want);
    }
    const elem = env.get(f.tparams[0])!;
    const only = e.args[0] ?? e;
    if (of === "Dict") {
      const pair = (subst(f.params[0], env) as Type & { k: "array" }).elem;
      const t = spreads(only) ? pair : opened(expr(only, pair));
      if (t.k !== "meta" && !(t.k === "adt" && t.name === "core.Tuple2")) {
        fail(
          e.pos,
          "`" + e.name + "` takes pairs, `(key, value)`: of those in `xs` it " +
            "is `" + e.name + "(...xs)`, and `[k: v]` makes one",
        );
      }
    } else if (
      !e.std && e.args.length === 1 && !spreads(only) && ofElements(only, elem)
    ) {
      // It was the set of the elements of `xs` before 0.2.0.
      fail(
        e.pos,
        "`Set(xs)` of an array is not the set of its elements: that " +
          "is `Set(...xs)`, and `[xs:]` is the set of the one array",
      );
    }
    e.args = [{
      k: "array",
      pos: only.pos,
      elems: e.args,
      rest: true,
    }];
    if (e.std) gathered = ["set element"];
    if (of === "Dict") gathered = ["what `" + e.name + "` takes"];
    args(e.pos, "`" + of + "`", e.args, f.params.map((t) => subst(t, env)));
    Object.assign(e, {
      k: "call",
      callee: { k: "var", pos: e.pos, name: maker },
      direct: "core." + maker,
      targs,
    });
    return ret;
  }

  // `[a, ...xs, b]`, whose elements are of type `elem`: the arrays `[a]`, `xs`
  // and `[b]` joined, and of `xs` alone `xs`. A sequence of another type is
  // its `toArray()`. Where nothing but maps is spread it is a map of theirs,
  // unless it is what a call or a set takes.
  function spreading(
    e: Expr & { k: "array" },
    elem: Type,
    hint: Type | undefined,
    drop: boolean,
    told: typeof gathered,
  ): Type {
    const whole: Type = { k: "array", elem };
    const first = opened(hint ?? whole);
    const map = (t: Type | undefined) =>
      t?.k === "adt" && t.name === "core.Dict";
    const only = !e.rest && e.elems.every(spreads);
    // The elements that are spread come first, as one written out takes
    // their type: `[0, ...bytes]`.
    for (const x of e.elems) {
      if (!spreads(x)) continue;
      const t = settled(expr(
        x.e,
        (allKnown(elem) && x.e.k !== "array"
          ? shaped(x.e, SEQUENCES, elem)
          : undefined) ?? (only && map(first) ? first : whole),
      ));
      if (map(t)) {
        if (only) {
          replace(e, {
            k: "map",
            pos: e.pos,
            entries: e.elems.map(spreadEntry),
          });
          return exprInner(e, hint, drop);
        }
        fail(
          x.pos,
          "`...` of a map is its entries, for a map: `...m.toArray()` is the " +
            "pairs of them",
        );
      }
      if (t.k === "meta") {
        fail(x.e.pos, "cannot infer a type here; add a type annotation");
      }
      if (t.k !== "array") {
        const head = typeHead(t);
        if (
          t.k !== "param" &&
          implOf(info, SEQUENCES, head) === undefined
        ) {
          fail(
            x.pos,
            "`...` spreads a sequence, not " + showType(t) +
              ": a range here is `(...x)`",
          );
        }
        x.e = {
          k: "call",
          pos: x.e.pos,
          callee: {
            k: "field",
            pos: x.e.pos,
            e: x.e,
            name: "toArray",
            namePos: x.e.pos,
          },
          args: [],
        };
      }
      expect(x.e, whole, "what is spread");
    }
    const parts: Expr[] = [];
    let run: Expr[] = [];
    const ended = (n: number) => {
      if (run.length === 0) return;
      const part: Expr = { k: "array", pos: run[0].pos, elems: run };
      const from = told?.[1];
      gathered = told &&
        [told[0], from === undefined ? from : from + n - run.length];
      expect(part, whole, "array");
      parts.push(part);
      run = [];
    };
    e.elems.forEach((x, n) => {
      if (spreads(x)) {
        ended(n);
        parts.push(x.e);
      } else run.push(x);
    });
    ended(e.elems.length);
    const pos = e.pos;
    const all = parts.reduce((l, r) => ({ k: "binary", pos, op: "++", l, r }));
    // In a block, so that what is done to it is not done to `xs`.
    replace(e, { k: "block", pos, stmts: [], tail: all });
    return exprInner(e, whole, drop);
  }

  // `r^`, where `r` is a link: the one field of its Link.
  function followLink(e: Expr) {
    Object.assign(e, {
      k: "field",
      name: "_target",
      namePos: e.pos,
      follow: true,
    });
  }

  // A `var` that a lambda captures is shared with it: it is kept in a box,
  // which the function and its lambdas all reach it through.
  function share(b: Binding) {
    if ((b.mut || b.ahead) && b.level < capturing.length) {
      f.boxed!.add(b.local);
    }
  }

  // Where a value of the type `name` is wanted at some type arguments,
  // those are the ones it is made at, so that what it is made of knows
  // what is wanted of it in turn.
  function wantedArgs(name: string, targs: Type[], hint: Type | undefined) {
    const want = hint === undefined ? undefined : opened(hint);
    if (want?.k !== "adt" || want.name !== name) return;
    for (let i = 0; i < targs.length; i++) unify(targs[i], want.args[i]);
  }

  // The same of a call of a function that gives a `ret`, whose arguments
  // `es` are to be of the types `params`: `make(3)` where a `[U8]` is wanted
  // is made at `U8`, if `make<T>(x:T)` gives a `[T]`. One that gives a `T`,
  // or a `T?`, may be given the `T` or the optional that is wanted, so there
  // what is wanted counts only if each argument that would say what `T` is has
  // been written out, and would be what it is alone.
  function wantedResult(
    e: Expr,
    ret: Type,
    params: Type[],
    es: Expr[],
    hint: Type | undefined,
  ) {
    if (hint === undefined) return;
    let want = opened(samePos(whole?.[0], e.pos) ? whole![1] : hint);
    const inner = stripped(want);
    // What has been looked at, as the value before the dot has, comes first.
    es.forEach((a, i) => a.ty !== undefined && unify(params[i], a.ty));
    improve();
    const gives = stripped(ret);
    if (gives.k !== "meta") {
      if (
        gives.k === inner.k &&
        !(gives.k === "adt" && inner.k === "adt" && gives.name !== inner.name)
      ) unify(gives, inner);
      return;
    }
    if (inner.k === "meta" || inner.k === "unit") return;
    // Less the optionals that the function itself makes.
    for (
      let n = depth(ret);
      n > 0 && want.k === "adt" && depth(want) > 0;
      n--
    ) {
      want = opened(want.args[0]);
    }
    let found = false;
    let deep = false;
    for (let i = 0; i < es.length; i++) {
      if (!occurs(gives, params[i])) continue;
      if (!writtenOut(es[i], want)) {
        // A closure after one is held to it.
        if (found && es[i].k === "lambda") continue;
        return;
      }
      found = true;
      deep = deep || asksWhole(es[i], want);
    }
    if (!found) return;
    unify(gives, deep ? want : inner);
  }

  // Whether what is written as `e` says nothing of a type that could not be
  // `want`, or be made of it: a literal, or a choice of it.
  function writtenOut(e: Expr, want: Type): boolean {
    if (e.ty !== undefined) return false;
    if (e.k === "array") {
      return e.elems.every((x) => !spreads(x) && writtenOut(x, want));
    }
    return numeral(e) || bigNumeral(e) || e.k === "bool" || e.k === "str" ||
      isText(e) || asksWhole(e, want) || choiceWritten(e, stripped(want)) ||
      (e.k === "call" || e.k === "field") && mayGive(e, want);
  }

  // Whether `e`, a call of what is written out, `[1, 2].first`, gives what
  // could be `want`, or an optional of it.
  function mayGive(e: Expr, want: Type): boolean {
    const t = allKnown(want) ? shape(e) : undefined;
    return t !== undefined && unify(stripped(t), stripped(want));
  }

  // Whether `e` is `nil` or a choice of `want` itself, which may be an
  // optional, or is an array that has one.
  function asksWhole(e: Expr, want: Type): boolean {
    if (e.k === "array") return e.elems.some((x) => asksWhole(x, want));
    return bareNil(e)
      ? choiceOf(want, "nil") !== undefined
      : choiceWritten(e, want);
  }

  // Whether `e` is made of float literals alone, so that its type is
  // whichever float is wanted.
  // Set while the literal after a `-` is looked at.
  let negated = false;
  function literal(e: Expr): boolean {
    if (e.k === "float" || e.k === "int") return true;
    if (e.k === "ctor" && e.std === true && e.name === "nil") return true;
    // `.name` may be a choice of the union on the other side.
    if (e.k === "field" && e.dot) return true;
    if (e.k === "call" && e.callee.k === "field" && e.callee.dot) return true;
    if (e.k === "unary") return (e.op === "-" || e.op === "+") && literal(e.e);
    return e.k === "binary" && ["+", "-", "*", "/"].includes(e.op) &&
      literal(e.l) && literal(e.r);
  }

  // `hint` if it is a float or a sized integer, which a number written
  // out may be.
  function numberHint(hint: Type | undefined): Type | undefined {
    return hint !== undefined &&
        (isFloat(opened(hint)) || opened(hint).k === "sized")
      ? hint
      : undefined;
  }

  // Whether `e` is a number written out: `1`, `-2.5`, `1 + 2`.
  function numeral(e: Expr): boolean {
    if (e.k === "float" || e.k === "int") return true;
    if (e.k === "unary") return (e.op === "-" || e.op === "+") && numeral(e.e);
    return e.k === "binary" && ["+", "-", "*", "/"].includes(e.op) &&
      numeral(e.l) && numeral(e.r);
  }

  // The same with the operators of bits in it: `1 << 3 | 1`.
  function bitNumeral(e: Expr): boolean {
    if (numeral(e)) return true;
    if (e.k === "unary") return e.op === "~" && bitNumeral(e.e);
    return e.k === "binary" &&
      (BITWISE.includes(e.op) || ["+", "-", "*", "/"].includes(e.op)) &&
      bitNumeral(e.l) && bitNumeral(e.r);
  }

  // Whether `e` is made of numbers written out, one of them shifted by what is
  // not: `1 << n`, `~(1 << n)`, `(1 << n) - 1`. It is of the integer type that
  // is wanted, as a number is.
  function shifted(e: Expr): boolean {
    if (e.k === "unary") return e.op === "~" && shifted(e.e);
    if (e.k !== "binary") return false;
    if (SHIFTS.includes(e.op)) return bitNumeral(e.l) && !bitNumeral(e.r);
    return (BITWISE.includes(e.op) || ["+", "-", "*"].includes(e.op)) &&
      (shifted(e.l) ? shifted(e.r) || bitNumeral(e.r) : bitNumeral(e.l) &&
        shifted(e.r));
  }

  // The type of `e`, an operand, of which `want` is told if it is `shifted`.
  function aimed(e: Expr, want: Type | undefined): Type {
    const to = want !== undefined && shifted(e) ? opened(want) : undefined;
    return opened(expr(e, to?.k === "sized" ? to : undefined));
  }

  // Whether `op`, an operator of bits, is that of the type parameter `t`: if
  // it is a `BinaryInteger`. Fails for another `Integer`.
  function ofBits(t: Type & { k: "param" }, op: string, pos: Pos): boolean {
    const bounds = sig.bounds[sig.tparams.indexOf(t.name)] ?? [];
    if (bounds.includes("core.BinaryInteger")) return true;
    if (bounds.includes("core.Integer")) {
      fail(
        pos,
        "`" + op + "` is not defined for every `Integer`: `" + t.name +
          ":BinaryInteger` has it",
      );
    }
    return false;
  }

  // Whether `e`, beside `other`, is a literal that takes its type from there.
  // A `.name` beside a number is no choice, but a field: `1 + .count`.
  function literalBeside(e: Expr, other: Expr): boolean {
    return literal(e) && (e.k === "ctor" || numeral(e) || !numeral(other));
  }

  // Whether `e` is a BigInt written out: `1n`, `-2n`, `1n + 2n`.
  function bigNumeral(e: Expr): boolean {
    if (e.k === "call") {
      return e.callee.k === "static" && e.callee.head === "core.BigInt" &&
        e.args.length === 1 &&
        (e.args[0].k === "int" || e.args[0].k === "str");
    }
    if (e.k === "unary") {
      return (e.op === "-" || e.op === "+") && bigNumeral(e.e);
    }
    return e.k === "binary" && ["+", "-", "*", "/"].includes(e.op) &&
      bigNumeral(e.l) && bigNumeral(e.r);
  }

  // The types of both sides of `l <| r` or `l |> r`. A map written out is
  // made of the type of the other side, or of the one that is wanted.
  function merging(l: Expr, r: Expr, hint: Type | undefined): [Type, Type] {
    const wanted = hint !== undefined && isMap(opened(hint)) ? hint : undefined;
    const empty = l.k === "map" && l.entries.length === 0;
    if (l.k === "map" && (r.k !== "map" || empty && wanted === undefined)) {
      const rt = opened(expr(r, wanted));
      return [opened(expr(l, isMap(rt) ? rt : wanted)), rt];
    }
    const lt = opened(expr(l, wanted));
    return [lt, opened(expr(r, isMap(lt) ? lt : wanted))];
  }

  // Whether a number written out has a point in it.
  function floating(e: Expr): boolean {
    if (e.k === "unary") return floating(e.e);
    if (e.k === "binary") return floating(e.l) || floating(e.r);
    return e.k === "float";
  }

  // `t`, the type of the arithmetic `e`, if its operator is defined for it:
  // the ones that wrap around are not for floats. `%` of floats is C's
  // `fmod`, the work of `floatRem` in core.tsugi.
  function integral(e: Expr & { k: "binary" }, t: Type): Type {
    if (!isFloat(t)) return t;
    if (e.op === "%") {
      const name = t.k === "float32" ? "core.floatRem32" : "core.floatRem";
      Object.assign(e, {
        k: "call",
        callee: { k: "var", pos: e.pos, name },
        args: [e.l, e.r],
      });
      return exprInner(e);
    }
    if (e.op.startsWith("&")) {
      fail(e.pos, "`" + e.op + "` is not defined for " + showType(t));
    }
    return t;
  }

  // `T::name`, the function of an operator applied to values of types
  // `ts`, where `T` is the first of them that has one: the first whose
  // parameters may be of those types, or failing that the first. A type
  // parameter has the one its traits ask for or give, and any other type
  // its own or the one an extension of one of its traits gives.
  // With `strict`, there is none unless the types fit one.
  function operatorFn(
    ts: Type[],
    name: string,
    pos: Pos,
    strict = false,
  ): Expr | undefined {
    // Each candidate: the type it is of, the function, and the trait that
    // gives it, if one does.
    const found: {
      ty: string;
      fn: string;
      param: boolean;
      trait?: string;
    }[] = [];
    for (const t of ts) {
      if (t.k === "param" && sig.tparams.includes(t.name)) {
        const bounds = sig.bounds[sig.tparams.indexOf(t.name)];
        const trait = asking(info, bounds, name)
          .find((b) => info.fns.has(b + "::" + name));
        if (trait !== undefined) unrivalled(t, name, pos);
        if (
          trait !== undefined && !found.some((c) => c.ty === t.name)
        ) found.push({ ty: t.name, fn: trait + "::" + name, param: true });
        continue;
      }
      const head = typeHead(t);
      if (head === undefined || found.some((c) => c.ty === head)) continue;
      const own = fnOf(info, head, name);
      if (own !== undefined) {
        found.push({ ty: head, fn: own, param: false });
        continue;
      }
      const given = inherited(info, head, name);
      if (given !== undefined) {
        unrivalled(t, name, pos);
        const trait = given.slice(0, given.length - name.length - 2);
        found.push({ ty: head, fn: given, param: false, trait });
      }
    }
    if (found.length === 0) return undefined;
    // The head of a type, a type parameter by its name.
    const headOf = (t: Type) =>
      t.k === "param" ? "<" + t.name + ">" : typeHead(t);
    const fits = (c: (typeof found)[0], p: Type, t: Type) => {
      p = opened(p);
      // A trait's `Self` is the type parameter; any other type parameter
      // of the function may be anything.
      const a = p.k === "param" && p.name === "Self" && c.param
        ? "<" + c.ty + ">"
        : p.k === "param" && p.name === "Self" && c.trait !== undefined
        ? c.ty
        : p.k === "param"
        ? undefined
        : typeHead(p);
      const b = headOf(t);
      return a === undefined || b === undefined || a === b;
    };
    const fit = found.find((c) =>
      info.fns.get(c.fn)!.params.every((p, k) => fits(c, p, ts[k]))
    );
    if (fit === undefined && strict) return undefined;
    const c = fit ?? found[0];
    if (c.param) {
      return { k: "static", pos, tyName: c.ty, name, namePos: pos };
    }
    // What a trait gives is a function of the trait, whose `Self` the
    // values make the type.
    const head = c.trait ?? c.ty;
    return { k: "static", pos, tyName: c.ty, name, namePos: pos, head };
  }

  // `T::fromReal(e)`: the number `e` made a value of `t`, a type of core's
  // or the program's, for arithmetic with one.
  // Whether `pow(...)`, the call `e`, is of integers: it names an
  // argument as the function of integers does, or its first is one.
  function integerPower(e: Expr & { k: "call" }): boolean {
    const names = ["base", "exponent", "mod"];
    if ((e.labels ?? []).some((l) => l !== undefined && names.includes(l))) {
      return true;
    }
    return e.args.length > 0 && ofIntegers(e.args[0]);
  }
  // Whether `e` is an integer: a number written without a point, or a
  // value of an integer type or of a type parameter that is `Integer`.
  function ofIntegers(e: Expr): boolean {
    if (e.k === "int") return true;
    if (e.k === "float") return false;
    if (e.k === "unary" && numeral(e)) return ofIntegers(e.e);
    if (e.k === "binary" && numeral(e)) return ofIntegers(e.l);
    const t = opened(expr(e));
    if (t.k !== "param") return isInteger(t);
    const i = sig.tparams.indexOf(t.name);
    return i >= 0 && sig.bounds[i].includes("core.Integer");
  }

  // `name(e)`, of one of core's number types.
  function made1(name: string, e: Expr): Expr {
    return { k: "ctor", pos: e.pos, name, args: [e] };
  }
  // `try e` where no function is there to return from, at the top of a file:
  // `match e { Ok(v) => v, Err(x) => die(x.toText()) }`.
  function tryAtTop(
    e: Expr & { k: "try" },
    hint: Type | undefined,
    drop: boolean,
  ): Type {
    const pos = e.pos;
    const t = opened(expr(e.e));
    if (t.k !== "adt" || t.name !== "core.Result") {
      fail(
        e.e.pos,
        "`try` outside of a function needs a Result, found " + showType(t) +
          (t.k === "adt" && t.name === "core.Option"
            ? "; `.ok(or: e)` makes one of it"
            : ""),
      );
    }
    const why = opened(t.args[1]);
    if (why.k !== "meta" && traitArgsOf("core.Textable", why) === undefined) {
      fail(
        e.e.pos,
        "`try` outside of a function ends the program with the error, and `" +
          showType(why) + "` does not implement `Textable`",
      );
    }
    const died: Expr = {
      k: "call",
      pos,
      callee: reading({ k: "var", pos, name: "STD" }, "die"),
      args: [said(pos)],
    };
    Object.assign(e, okOr(e.e, died, pos, drop));
    return exprInner(e, hint, drop);
  }

  // What the error that `okOr` has found says.
  function said(pos: Pos): Expr {
    const callee = reading({ k: "var", pos, name: "%error" }, "toText");
    return { k: "call", pos, callee, args: [] };
  }

  // The value of `e`, a Result, or `bad` if it is an error, which is `%error`
  // there. With `drop` nothing is kept of a success.
  function okOr(e: Expr, bad: Expr, pos: Pos, drop = false): Expr {
    const arm = (choice: string, to: Pattern, body: Expr): Arm => ({
      pat: { k: "ctor", pos, name: choice, args: [to], std: true },
      body,
    });
    const good = drop
      ? arm("ok", { k: "wild", pos }, { k: "block", pos, stmts: [] })
      : arm("ok", { k: "bind", pos, name: "%value" }, {
        k: "var",
        pos,
        name: "%value",
      });
    const arms = [good, arm("err", { k: "bind", pos, name: "%error" }, bad)];
    return { k: "match", pos, scrut: e, arms };
  }

  // `e.name`.
  function reading(e: Expr, name: string): Expr {
    return { k: "field", pos: e.pos, e, name, namePos: e.pos };
  }
  // The type of the property `name` of `e`, which is of type `t`; or
  // `()`, if it has none.
  function property(e: Expr, t: Type, name: string): Type {
    return isProperty(t, name) ? opened(expr(reading(e, name))) : UNIT;
  }
  // Whether `e`, of type `t`, is a number that has a `whole`, an integer:
  // itself without its fraction.
  function hasWhole(e: Expr, t: Type): boolean {
    if (t.k !== "adt" || isBig(t)) return false;
    const whole = property(e, t, "whole");
    return isInteger(whole) || isBig(whole);
  }

  // `Real(x)`, where `Real` is another name for a Float64, an integer or a
  // Byte, is `Float64(x)`: that name is put in its place.
  function plainly(e: Expr & { k: "ctor" }) {
    if (isSelf(e)) {
      // Of any type that has the trait, what the trait asks for makes one.
      if (
        selfType?.k === "param" && (makerOf(e) !== undefined || ofNumeric(e))
      ) return;
      const t = ownType(e.pos);
      if (t.k !== "adt") {
        e.name = t.k === "array" ? typeHead(t)! : showType(t);
      }
      return;
    }
    if (info.aliases.size === 0) return;
    const full = fullName(mod, e.mod, e.name, e.pos);
    const alias = info.aliases.get(full);
    if (alias === undefined || alias.params.length > 0) return;
    const t = aliasType(info, alias);
    if (!isInteger(t) && !isFloat(t) && t.k !== "byte" && t.k !== "bool") {
      return;
    }
    if (e.mod !== undefined) reach(info, mod, full, e.pos);
    e.name = showType(t);
    e.mod = undefined;
  }

  // The full name of the type that `e`, `T(x)` or `T { a: x }`, is written
  // to make one of: the module's own of that name, or else core's, or what
  // `Self` is.
  function typeMade(e: Expr & { k: "ctor" | "record" }): string {
    if (e.mod === undefined && e.name === "Self") {
      const t = ownType(e.pos);
      return t.k === "adt" ? t.name : "Self";
    }
    return standard(info, mod, e.mod, e.name, e.pos, (n) => isType(info, n));
  }

  // The trait that `e` makes a value of, if it names one and no type.
  function shapeOf(e: Expr & { k: "ctor" }): Type | undefined {
    if (e.std || e.of !== undefined || !/^[A-Z]/.test(e.name)) {
      return undefined;
    }
    const known = e.mod === undefined &&
      (sig.tparams.includes(e.name) || BUILTIN_TYPES.includes(e.name) ||
        e.name === "Self");
    if (known) return undefined;
    const full = typeMade(e);
    const alias = info.aliases.get(full);
    if (alias !== undefined) {
      const t = aliasType(info, alias);
      return holds(t)
        ? subst(t, bind(alias.params, alias.params.map(() => fresh())))
        : undefined;
    }
    if (isType(info, full)) return undefined;
    const trait = traitMeant(info, mod, e);
    if (trait === undefined) return undefined;
    const { params } = info.traits.get(trait)!;
    return heldType(info, trait, params.map(() => fresh()), e.pos);
  }

  // What `Self` is here, where a value of it is made.
  function ownType(pos: Pos): Type {
    const none = { k: "name", pos, name: "Self", args: [] } as TypeExpr;
    const t = resolveType(info, mod, sig.tparams, none);
    if (t.k === "param") {
      fail(
        pos,
        "`Self` is any type here that has the trait, and is not made by name",
      );
    }
    return t;
  }

  // Fails if `e`, a name with no parentheses after it, is that of a type:
  // `C(...)` calls what makes a `C`, but `C` is no function, nor any other
  // value. What is no type's name is told of where a value is made.
  function typeAlone(e: Expr & { k: "ctor" }) {
    if (typeWritten(e) === undefined) return;
    if (e.mod === undefined && UNSIZED[e.name] !== undefined) {
      fail(e.pos, UNSIZED[e.name]);
    }
    const name = (e.mod === undefined ? "" : e.mod + ".") + e.name;
    const how = howMade(e, name);
    fail(
      e.pos,
      "`" + name + "` is a type, not a value" +
        (how === undefined ? "" : ": " + how),
    );
  }

  // What to write for a value of the type that `e` names, as `name`: that with
  // what it is given for a struct, numbers and what has a constructor, and the
  // first choice of any other union, but not by an alias, which has none.
  // An array and some types of the library have ways of their own.
  function howMade(
    e: Expr & { k: "ctor" },
    name: string,
  ): string | undefined {
    const makes = (how: string) => "`" + how + "` makes one";
    const called = makes(name + "(...)");
    if (e.mod === undefined && sig.tparams.includes(e.name)) {
      const number = sig.bounds[sig.tparams.indexOf(e.name)]
        .includes("core.Numeric");
      return makersOf(e).length > 0 || number ? called : undefined;
    }
    const named = typeMade(e);
    const alias = info.aliases.get(named);
    const t = alias === undefined ? undefined : aliasType(info, alias);
    if (t !== undefined && t.k !== "adt") {
      if (t.k === "array") return makes("[a, b]");
      const plain = isInteger(t) || isFloat(t) || t.k === "byte" ||
        t.k === "bool";
      return plain ? called : undefined;
    }
    const full = t === undefined ? named : t.name;
    if (full === "core.Dict") return makes("[k: v]");
    if (full === "core.Range") return makes("a...b");
    if (full === "core.Link") return makes("x^");
    if (full === "core.Promise") return makes("async { ... }");
    if (full === "core.File") return makes("File::open(path)");
    if (full === GRAPHEME) return makes(name + '("a")');
    if (full === "core.CodePoints") return "`text.codePoints` is one";
    // By an alias, a choice is written with its dot alone.
    const head = alias === undefined ? name : "";
    // The first choice of these is an error.
    if (full === "core.JSON") return makes(head + ".number(...)");
    if (full === "core.SION") return makes(head + ".int(...)");
    const adt = info.adts.get(full);
    if (adt === undefined) {
      if (e.name === "Array") return makes("[a, b]");
      return e.name === "Unit" ? "`()` is one" : called;
    }
    if (adt.fields !== undefined || info.makers.has(full)) return called;
    const choice = head + "." + adt.ctors[0].short;
    return adt.ctors[0].fields.length > 0
      ? makes(choice + "(...)")
      : "`" + choice + "` is one";
  }

  // `e`, `Type(name: x)`, made the call of `Type::fromName(x)`, which `from`
  // is the name of.
  function fromNamed(e: Expr & { k: "ctor" }, from: string): Expr {
    const { pos, name, mod, written, args, labels } = e;
    const callee: Expr = {
      k: "static",
      pos,
      tyName: name,
      mod,
      name: from,
      namePos: pos,
      written,
    };
    return Object.assign(e as Expr, {
      k: "call",
      callee,
      args,
      labels: labels!.length > 1 ? ["", ...labels!.slice(1)] : undefined,
    });
  }

  // What else makes a `name`, `froms`: `(hex:)`.
  function alsoFrom(name: string, froms: string[]): string {
    return froms.length === 0 ? "" : "; `" + name + "` has " +
      froms.map((w) => "`" + w + "`").join(", ") + " too";
  }

  // What is said of a type `name` that is made of one value, and not of what
  // it is given.
  function noMaker(name: string): string {
    return "no constructor of `" + name + "` takes this: `" + name +
      "(x)` makes one";
  }

  // Fails if `e` would give a struct of the library, of fields `decl`, one
  // that is no program's to give, whose name begins with `_`: those are not
  // spoken of, but what does make one.
  function hidden(e: Expr & { k: "ctor" }, full: string, decl: FieldInfo[]) {
    if (mod.name === "core" || mod.library || !full.startsWith("core.")) return;
    if (e.std || e.labels?.some((l) => l.startsWith("_"))) return;
    const given = e.labels === undefined ? e.args.length : 0;
    // `Link(x)` is `x^`.
    if (full === "core.Link" && given === 1) return;
    const own = decl.filter((f) => f.name.startsWith("_"));
    const needed = own.some((f) => f.default === undefined);
    if (!needed && !own.some((f) => decl.indexOf(f) < given)) return;
    const plain = ["core.Text", "core.Any", "core.BigInt"].includes(full);
    if (plain || !needed) {
      fail(
        e.pos,
        "no constructor of `" + e.name + "` takes this: `" + e.name +
          (plain ? "(x)" : "()") + "` makes one",
      );
    }
    // What makes one of a value may be given another number of them.
    const takes = info.fns.get(full + "::from")?.names?.[0];
    if (takes !== undefined) {
      fail(
        e.pos,
        "no constructor of `" + e.name + "` takes this: `" + e.name + "(" +
          takes + ")` makes one",
      );
    }
    const how = howMade(e, e.name);
    fail(
      e.pos,
      "`" + e.name + "` has no constructor" +
        (how === undefined || how.includes("(...)") ? "" : ": " + how),
    );
  }

  // The full names of the constructors of the type that `e` is to make: of
  // a type parameter, those its traits ask for.
  function makersOf(e: Expr & { k: "ctor" }): string[] {
    if (e.std || e.of !== undefined || e.name === "") return [];
    const i = e.mod === undefined ? sig.tparams.indexOf(e.name) : -1;
    if (i >= 0) {
      return sig.bounds[i].flatMap((t) =>
        info.traits.get(t)!.methods.filter(isMaker).map((m) => t + "::" + m)
      );
    }
    const head = headMade(e);
    return head === undefined ? [] : info.makers.get(head) ?? [];
  }

  // In `T(name: x) { ... }` the closure is the last of what a `T` is made of,
  // as it is a function's last argument: gives it the name of that.
  function lastNamed(e: Expr & { k: "ctor" }) {
    const labels = e.labels;
    if (
      labels === undefined || labels.length !== e.args.length - 1 ||
      e.args[labels.length].k !== "lambda"
    ) return;
    const ways = makersOf(e).map((m) => info.fns.get(m)!.names ?? []);
    const head = headMade(e);
    const fields = head === undefined ? undefined : info.adts.get(head)?.fields;
    if (fields !== undefined && fields.at(-1)?.variadic !== true) {
      ways.push(fields.map((f) => f.name));
    }
    for (const names of ways) {
      const last = names.at(-1) ?? "";
      if (
        last !== "" && !labels.includes(last) &&
        labels.every((l) => l === "" || names.includes(l))
      ) {
        labels.push(last);
        return;
      }
    }
    // None has all of the names: what is said is said of the last. What a
    // function `from...` is given goes on to it.
    if (info.fns.has(head + "::" + fromOf(labels[0]))) return;
    const last = ways.at(-1)?.at(-1) ?? "";
    if (last !== "" && !labels.includes(last)) labels.push(last);
  }

  // The constructors of what `e` is to be, by the names they are given:
  // `(hex:)`.
  function makersNamed(e: Expr & { k: "ctor" }): string[] {
    return makersOf(e).map((m) => m.slice(m.lastIndexOf("::") + 2));
  }

  // The names that each call which makes what `e` is to be gives its values
  // by, `(hex:)`: those of its constructors, and for a type that is built in
  // those of its functions `from...` too, `Bytes::fromHex(hex:)`.
  function waysToMake(e: Expr & { k: "ctor" }): string[] {
    const ways = makersNamed(e);
    const head = headMade(e);
    if (head === undefined || info.adts.has(head)) return ways;
    return [...ways, ...fromsOf(head)];
  }

  // The names of what the functions `from...` of the type `head` are given.
  function fromsOf(head: string): string[] {
    const froms: string[] = [];
    for (const [full, sig] of info.fns) {
      const names = sig.names ?? [];
      if (sig.self || names.length === 0 || names[0] === "") continue;
      if (full !== head + "::" + fromOf(names[0])) continue;
      const home = info.local.get(full);
      if (home !== undefined && home !== mod.name) continue;
      froms.push("(" + names.map((n) => n + ":").join("") + ")");
    }
    return froms.sort();
  }

  // The type that `e`, `T(x)` or `T(x, name: y)`, makes of the value `x`:
  // that of a struct, unless `x` would be all of its fields.
  function madeOf(
    e: Expr & { k: "ctor" },
  ): Type & { k: "adt" } | undefined {
    if (
      e.of !== undefined || e.std || e.args.length === 0 ||
      (e.labels === undefined ? e.args.length > 1 : e.labels[0] !== "")
    ) return undefined;
    const named = typeMade(e);
    const alias = info.aliases.get(named);
    const meant = isSelf(e)
      ? selfType
      : alias === undefined
      ? undefined
      : subst(
        aliasType(info, alias),
        bind(alias.params, alias.params.map(fresh)),
      );
    const name = meant?.k === "adt" ? meant.name : named;
    const adt = info.adts.get(name);
    if (adt?.fields === undefined) return undefined;
    // What a constructor in place of the fields must have is what counts.
    const { instead, fields } = adt;
    const needed = instead !== undefined
      ? asksOf(info.fns.get(instead)!).must
      : fields.filter((f) => f.default === undefined && !f.variadic);
    const rest = instead === undefined && fields.some((f) => f.variadic);
    // A `JSValue` has no field that `x` could be.
    if (
      e.labels === undefined && (needed.length < 2 || rest) &&
      name !== "core.JSValue"
    ) return undefined;
    const t: Type = { k: "adt", name, args: adt.params.map(fresh) };
    if (e.written !== undefined) {
      unify(
        t,
        resolveType(info, mod, sig.tparams, {
          k: "name",
          pos: e.pos,
          name: e.name,
          mod: e.mod,
          args: e.written,
        }),
      );
    } else if (meant !== undefined) unify(t, meant);
    return t;
  }

  // The head of the type that `e` is to make, if it is one.
  function headMade(e: Expr & { k: "ctor" }): string | undefined {
    if (e.std || e.of !== undefined || e.name === "") return undefined;
    if (isSelf(e)) return selfType && typeHead(selfType);
    if (e.mod === undefined) {
      if (sig.tparams.includes(e.name)) return undefined;
      if (INT_NAMES.includes(e.name)) return showType(INT_TYPES[e.name]);
      if (FLOAT_NAMES.includes(e.name)) return "Float64";
      if (FLOAT32_NAMES.includes(e.name)) return "Float32";
      if (
        vecNamed(e.name) !== undefined ||
        ["Bool", "Byte", "Bytes", "Array"].includes(e.name)
      ) return e.name;
    }
    const name = typeMade(e);
    const alias = info.aliases.get(name);
    if (alias !== undefined) return typeHead(aliasType(info, alias));
    return name;
  }

  // The constructor that `e`, `T(x: 1, y: 2)`, calls: the one that takes
  // every value given, by its name, or by its place if it has none, and is
  // given every one it must have. If there is none, the one that tells best
  // what is wrong, if one does.
  function makerOf(e: Expr & { k: "ctor" }): string | undefined {
    const given = e.labels ?? e.args.map(() => "");
    const labels = given.filter((l) => l !== "");
    const bare = given.length - labels.length;
    if (given.length !== e.args.length || given.lastIndexOf("") >= bare) return;
    const all = makersOf(e);
    if (all.length === 0) return undefined;
    const head = headMade(e);
    const asks = all.map((name) => asksOf(info.fns.get(name)!));
    const fits = asks.findIndex((a) =>
      a.least <= bare && bare <= a.most && labels.every((l) =>
        a.all.includes(l)
      ) &&
      a.must.every((n) => labels.includes(n))
    );
    if (fits >= 0) return all[fits];
    if (labels.length === 0) return undefined;
    const adt = head === undefined ? undefined : info.adts.get(head);
    const field = adt?.fields?.some((f) => f.name === labels[0]) === true;
    if (field ? !adt!.instead : info.fns.has(head + "::" + fromOf(labels[0]))) {
      return undefined;
    }
    const near = asks.findIndex((a) =>
      bare <= a.most && labels.every((l) => a.all.includes(l))
    );
    if (near >= 0) return all[near];
    if (bare > 0) return undefined;
    if (field) return adt!.instead;
    const first = asks.findIndex((a) => a.all.includes(labels[0]));
    return first < 0 ? undefined : all[first];
  }

  // Whether `e` is `N(x)`, of a type parameter that is Numeric.
  function ofNumeric(e: Expr & { k: "ctor" }): boolean {
    if (
      e.std || e.of !== undefined || e.mod !== undefined ||
      e.labels !== undefined || e.args.length !== 1
    ) return false;
    const i = sig.tparams.indexOf(e.name);
    return i >= 0 && sig.bounds[i].includes("core.Numeric");
  }

  // Makes `e` a call of the constructor `maker`.
  function makes(
    e: Expr & { k: "ctor" },
    maker: string,
    hint: Type | undefined,
    drop: boolean,
  ): Type {
    const callee: Expr = {
      k: "static",
      pos: e.pos,
      tyName: e.name,
      mod: e.mod,
      name: maker.slice(maker.lastIndexOf("::") + 2),
      namePos: e.pos,
      written: e.written,
    };
    Object.assign(e, { k: "call", callee, args: e.args, labels: e.labels });
    return exprInner(e, hint, drop);
  }

  // What a function that returns a `ret` gives where it makes a `t`: a `t`,
  // or a `t` that may be missing or have failed. Nothing, if it makes none.
  function givenAs(ret: Type, t: Type & { k: "adt" }): Type | undefined {
    const r = opened(ret);
    if (r.k !== "adt") return undefined;
    if (r.name === t.name) return t;
    if (r.name !== "core.Option" && r.name !== "core.Result") return undefined;
    const of = opened(r.args[0]);
    if (of.k !== "adt" || of.name !== t.name) return undefined;
    return { ...r, args: r.args.map((_, i) => i === 0 ? t : fresh()) };
  }

  // What `T::from`, if there is one, takes where it makes a `t`: `[1, 2]` is
  // looked at as what is wanted of it.
  function fromWants(t: Type & { k: "adt" }): Type | undefined {
    const f = info.fns.get(t.name + "::from");
    if (f === undefined || f.params.length === 0) return undefined;
    const env = bind(f.tparams, f.tparams.map(fresh));
    const gives = givenAs(subst(f.ret, env), t);
    if (gives !== undefined) unify(subst(f.ret, env), gives);
    return subst(f.params[0], env);
  }

  // What makes a `t` of the value that `e`, `T(x)`, is given: `x` itself,
  // if it is one; what `x` is where a `t` is wanted, if it is written out;
  // or a call of `T::fromReal`, of `T::fromText`, or of `T::from`, which
  // alone takes more than `x`. Nothing, if the type has none of them.
  function converted(
    e: Expr & { k: "ctor" },
    t: Type & { k: "adt" },
    known?: Type,
  ): Expr | undefined {
    const x = e.args[0];
    const has = (name: string) => info.fns.has(t.name + "::" + name);
    const made = (name: string, args = e.args): Expr => ({
      k: "call",
      pos: e.pos,
      callee: {
        k: "static",
        pos: e.pos,
        tyName: t.name,
        name,
        namePos: e.pos,
        head: t.name,
      },
      args,
      labels: e.labels,
    });
    if (!CONVERSIONS.some(has)) return undefined;
    if (e.labels === undefined) {
      // One with a point is of what `from` makes of it, if there is one: that
      // may be of more types than can be written out.
      if (
        numeral(x) &&
        (floating(x)
          ? has("fromFloatLiteral") && !has("from")
          : has("fromIntegerLiteral"))
      ) {
        asLiteral(x, t);
        return x;
      }
      // What is written out is not looked at yet: it may be of another type.
      const of = known !== undefined
        ? opened(known)
        : !numeral(x)
        ? opened(expr(x, has("fromReal") ? undefined : fromWants(t)))
        : floating(x)
        ? FLOAT
        : INT;
      if (of.k === "adt" && of.name === t.name) {
        const open = t.args.some((a) => opened(a).k === "meta");
        if (open || showType(of) === showType(t)) {
          unify(t, of);
          return x;
        }
      }
      if (has("fromReal")) {
        const f = info.fns.get(t.name + "::fromReal")!;
        const env = bind(f.tparams, instantiate(f, e.pos));
        unify(subst(f.ret, env), t);
        const wants = opened(subst(f.params[0], env));
        if (t.name === "core.Complex" || t.name === "core.GaussianInt") {
          // The real part is made of any number, one of the type of the
          // parts; and that, if nothing says what it is, is the number's
          // own where it can be one, or else Float64 or Int64. Both parts of
          // a complex number are made so.
          const whole = t.name === "core.GaussianInt";
          const complex = of.k === "adt" &&
            (of.name === "core.Complex" || of.name === "core.GaussianInt");
          const own = complex ? opened(of.args[0]) : of;
          const part = wants.k !== "meta"
            ? wants
            : (whole ? isInteger(own) : isFloat(own)) ||
                traitArgsOf(
                    whole ? "core.FixedWidthInteger" : "core.FloatingPoint",
                    own,
                  ) !== undefined
            ? own
            : whole
            ? INT
            : FLOAT;
          unify(wants, part);
          return complex
            ? partsMade(x, t.name, own, part)
            : made("fromReal", [asPart(x, own, part)]);
        }
        if (wants.k === "meta" || showType(wants) === showType(of)) {
          return made("fromReal");
        }
      }
      if (isTextual(of) && has("fromText")) return made("fromText");
    } else if (has("fromText") && isTextual(opened(readable(x)))) {
      return made("fromText");
    }
    if (has("from")) return made("from");
    if (e.labels !== undefined || !has("fromReal")) return undefined;
    return numeral(x) ? fromReal(x, t) : made("fromReal");
  }
  // `x`, a number of type `of`, as one of type `part`.
  function asPart(x: Expr, of: Type, part: Type): Expr {
    if (showType(of) === showType(part)) return x;
    if (isInteger(part) || isFloat(part)) return made1(showType(part), x);
    if (part.k !== "adt") return x;
    const e: Expr = { k: "ctor", pos: x.pos, name: "", args: [x] };
    return converted(e as Expr & { k: "ctor" }, part, of) ?? x;
  }

  // `x`, a complex number of parts of type `of`, as the `name` of parts of
  // type `part`: `{ let z = x; Complex::_of(T(z.real), T(z.imag)) }`. Or `x`
  // is the texts of both parts, which the type itself reads.
  function partsMade(x: Expr, name: string, of: Type, part: Type): Expr {
    const pos = x.pos;
    const hidden = "%v" + copies++;
    const args = ["real", "imag"].map((name) => {
      const z: Expr = { k: "var", pos, name: hidden };
      const own: Expr = { k: "field", pos, e: z, name, namePos: pos };
      if (!isTextual(of) || part.k !== "adt") return asPart(own, of, part);
      const read = { pos, name: "fromText", namePos: pos, head: part.name };
      return {
        k: "call",
        pos,
        callee: { k: "static", tyName: part.name, ...read },
        args: [own],
      } as Expr;
    });
    return {
      k: "block",
      pos,
      stmts: [{ k: "let", pos, name: hidden, init: x, mut: false }],
      tail: {
        k: "call",
        pos,
        callee: {
          k: "static",
          pos,
          tyName: name,
          name: "_of",
          namePos: pos,
          head: name,
        },
        args,
      },
    };
  }

  // `t` if it is a number type, as a hint for a number written out.
  function numberOr(t: Type): Type | undefined {
    return isInteger(t) || isFloat(t) ? t : undefined;
  }

  function fromReal(e: Expr, t: Type & { k: "adt" }): Expr {
    let name = "fromReal";
    if (numeral(e)) {
      // A number written out is of the type `fromReal` wants for `t`:
      // `z + 1.0` of a Complex<F32> makes `1.0` a Float32.
      const f = info.fns.get(t.name + "::fromReal")!;
      const env = bind(f.tparams, instantiate(f, e.pos));
      unify(subst(f.ret, env), t);
      const wants = f.params.length > 0
        ? opened(subst(f.params[0], env))
        : undefined;
      // `x + 0.5` of a type whose `fromReal` takes integers is of what
      // `0.5` is where a value of the type is wanted.
      // And `j + 1` of one whose `fromReal` takes floats, of what `1` is
      // there, where the type says so with a `fromIntegerLiteral`.
      if (
        floating(e) && wants !== undefined &&
        (isInteger(wants) || isBig(wants)) &&
        info.fns.has(t.name + "::fromFloatLiteral")
      ) {
        name = "fromFloatLiteral";
      } else if (
        !floating(e) && wants !== undefined && isFloat(wants) &&
        info.fns.has(t.name + "::fromIntegerLiteral")
      ) {
        name = "fromIntegerLiteral";
      } else if (wants !== undefined) expr(e, wants);
    }
    const callee: Expr = {
      k: "static",
      pos: e.pos,
      tyName: t.name,
      name,
      namePos: e.pos,
      head: t.name,
    };
    return { k: "call", pos: e.pos, callee, args: [e] };
  }

  // Stops at the number `e` of type `of`, an operand beside a `t`, if it is
  // none that `T::fromReal` takes, before it is made a call of that.
  function fitsReal(
    e: Expr,
    of: Type | undefined,
    t: Type & { k: "adt" },
    what: string,
  ) {
    const f = info.fns.get(t.name + "::fromReal")!;
    if (f.params.length === 0) return;
    const env = bind(f.tparams, f.tparams.map(fresh));
    unify(subst(f.ret, env), t);
    const wants = opened(subst(f.params[0], env));
    if (wants.k === "meta") return;
    if (numeral(e)) {
      of = floating(e) ? FLOAT : INT;
      const whole = isInteger(wants) || isBig(wants);
      if (
        floating(e)
          ? !whole || info.fns.has(t.name + "::fromFloatLiteral")
          : !isFloat(wants) ||
            info.fns.has(t.name + "::fromIntegerLiteral")
      ) return;
    } else if (of === undefined || showType(of) === showType(wants)) return;
    fail(
      e.pos,
      what + " must be " + showType(t) + ", found " + showType(of),
    );
  }

  // Whether `t`'s `fromReal` takes a value of the type `of`, one that is no
  // number of core's: that of a `Complex<BigRat>` takes a `BigRat`.
  function realOf(t: Type, of: Type): boolean {
    if (t.k !== "adt" || (of.k !== "adt" && of.k !== "param")) return false;
    const f = info.fns.get(t.name + "::fromReal");
    if (f === undefined || f.params.length === 0) return false;
    const env = bind(f.tparams, f.tparams.map(fresh));
    unify(subst(f.ret, env), t);
    const wants = opened(subst(f.params[0], env));
    if (wants.k === "adt" ? of.k !== "adt" || wants.name !== of.name : false) {
      return false;
    }
    return wants.k === of.k && showType(wants) === showType(of) &&
      showType(of) !== showType(t);
  }

  // A number written out beside a value of a type that has `fromReal`
  // is made one of it: `x ** 2` of a BigInt is `x ** BigInt::fromReal(2)`.
  // With `big`, only beside a BigInt, which is so in a comparison too:
  // `x == 0`.
  function promote(e: Expr & { k: "binary" }, big = false) {
    const typed = (x: Expr) => !literal(x) || ofSelf(x);
    const left = numeral(e.l) && typed(e.r);
    if (!left && !(numeral(e.r) && typed(e.l))) return;
    const t = opened(expr(left ? e.r : e.l));
    if (t.k !== "adt" || !info.fns.has(t.name + "::fromReal")) return;
    if (big && !isBig(t)) return;
    if (left) e.l = fromReal(e.l, t);
    else e.r = fromReal(e.r, t);
  }

  // A real beside a value of a type that has `fromReal`, other than a
  // BigInt, is made one of it, written out or not: `z == r` of a
  // Complex<F64> `z` and a Float64 `r` is `z == Complex::fromReal(r)`.
  // With `named`, only where that operator is of two of the type and not
  // of the two as they are: `z ** r`. Whether one was.
  function lift(
    e: Expr & { k: "binary" },
    what: string,
    named?: string,
  ): boolean {
    const lifting = (t: Type | undefined): boolean =>
      t !== undefined && t.k === "adt" && !isBig(t) &&
      info.fns.has(t.name + "::fromReal");
    const real = (t: Type, ot: Type | undefined) =>
      ot !== undefined && (isFloat(ot) || isInteger(ot) || realOf(t, ot));
    // A side is looked at alone only if its type is its own.
    const alone = (x: Expr, other: Expr): Type | undefined => {
      if (!standalone(x)) {
        // One that may be a choice of the other's type is not.
        const of = standalone(other)
          ? expr(other)
          : ofSelf(other)
          ? ofSelfType(other)
          : undefined;
        if (!ofSelf(x) || of === undefined || mayChoose(x, of)) {
          return undefined;
        }
      }
      return opened(expr(x));
    };
    const lt = alone(e.l, e.r);
    let rt: Type | undefined = undefined;
    let left = false;
    if (lifting(lt)) {
      if (!numeral(e.r)) {
        rt = alone(e.r, e.l);
        if (!real(lt!, rt)) return false;
      }
      left = true;
    } else {
      if (
        lt === undefined ? !numeral(e.l) : !isFloat(lt) && !isInteger(lt) &&
          lt.k !== "adt"
      ) return false;
      rt = alone(e.r, e.l);
      if (!lifting(rt) || lt !== undefined && !real(rt!, lt)) return false;
    }
    const t = (left ? lt : rt) as Type & { k: "adt" };
    if (named !== undefined) {
      if (lt === undefined || rt === undefined) return false;
      if (
        operatorFn([lt, rt], named, e.pos, true) !== undefined ||
        operatorFn([t, t], named, e.pos, true) === undefined
      ) return false;
    }
    fitsReal(left ? e.r : e.l, left ? rt : lt, t, what);
    if (left) e.r = fromReal(e.r, t);
    else e.l = fromReal(e.l, t);
    return true;
  }

  // Whether `e` has a type of its own, whatever is wanted of it: a name,
  // a field, an element, a call or arithmetic on those, and nothing written
  // out, which may be of the type beside it.
  function standalone(e: Expr): boolean {
    if (literal(e)) return false;
    switch (e.k) {
      case "var":
      case "index":
      case "static":
      case "field":
        return true;
      case "call":
        // `"text"` is a call of `stringLiteral`, and may be a JSON.
        return e.callee.k !== "var" || e.callee.name !== "core.stringLiteral";
      case "unary":
        return standalone(e.e);
      case "binary":
        return (ARITH_OPS[e.op] !== undefined || e.op === "**") &&
          (standalone(e.l) || standalone(e.r));
    }
    return false;
  }

  // What each parameter of a closure that is called where it is written,
  // `{ x in x * x }(2.5)`, is where the closure does not say: what is written
  // out for it has the type that the closure wants of it, and only where that
  // asks what type it is, this one. By the parameter's type, which is open.
  const leanings: [Type, Type][] = [];
  // Whether what `reduce` begins with, a number written out, waits for the
  // function after it to say its type, in the call that is looked at next.
  let begins = false;

  // Whether `start`, which `reduce` begins with and the first of what is
  // given for `params` but for the value it is called on, is a number written
  // out that could be of the type of the elements, if that is not what it is
  // anyway: an integer for what is no float, and a float for one.
  function startsLate(start: Expr, params: Type[]): boolean {
    const f = opened(params[2]);
    if (!numeral(start) || f.k !== "fn" || f.params.length < 2) return false;
    const of = opened(f.params[1]);
    return floating(start)
      ? of.k === "float32" || of.k === "adt"
      : !isFloat(of);
  }

  // One of two operands that is open, and leans to a number written out, is
  // of the type of the other, `t`, if that is a number of core.tsugi's, as a
  // BigInt is; and what it leans to if not.
  function leaning(open: Type | undefined, t: Type | undefined) {
    if (open?.k !== "meta" || t === undefined || t.k === "meta") return open;
    if (!leanings.some(([lent]) => opened(lent) === open)) return open;
    if (t.k === "adt" && info.fns.has(t.name + "::fromIntegerLiteral")) {
      unify(open, t);
      return opened(open);
    }
    return t.k === "sized" || isFloat(t) ? open : settled(open);
  }

  // The type of a parameter that is given `e` in such a call: that of `e` if
  // it has one of its own, and otherwise an open one that leans to what `e`
  // is where nothing else is wanted of it.
  function lent(e: Expr): Type {
    if (e.k === "ctor" && e.std === true && e.name.startsWith("Tuple")) {
      const args = e.args.map(lent);
      return { k: "adt", name: "core." + e.name, args, labels: e.labels };
    }
    if (standalone(e) || e.k === "record" || (e.k === "ctor" && !e.std)) {
      return expr(e);
    }
    const t = fresh();
    const plain = plainType(e);
    if (plain !== undefined) leanings.push([t, plain]);
    return t;
  }

  // The type of `e`, which is written out, where nothing else is wanted.
  function plainType(e: Expr): Type | undefined {
    if (numeral(e)) return floating(e) ? FLOAT : INT;
    if (e.k === "bool") return BOOL;
    if (e.k === "str") return BYTES;
    if (isText(e)) return { k: "adt", name: STRING, args: [] };
    if (e.k === "binary" && (e.op === "..." || e.op === "..<")) {
      const end = numeral(e.l) ? e.r : e.l;
      return { k: "adt", name: RANGE, args: [lent(end)] };
    }
    // Of an array or a map each part has to say, and the first one does.
    const says = (x: Expr) =>
      standalone(x) || numeral(x) || isText(x) ||
      ["bool", "str", "record", "array", "map"].includes(x.k) ||
      (x.k === "ctor" && (!x.std || x.name.startsWith("Tuple")));
    if (e.k === "array" && e.elems.length > 0) {
      if (e.elems.some(spreads) || !e.elems.every(says)) return undefined;
      return { k: "array", elem: lent(e.elems[0]) };
    }
    if (e.k === "map" && e.entries.length > 0) {
      const all = e.entries.flatMap((x) => [x.key, x.value]);
      if (all.some(spreads) || !all.every(says)) return undefined;
      const { key, value } = e.entries[0];
      return { k: "adt", name: "core.Dict", args: [lent(key), lent(value)] };
    }
    return undefined;
  }

  // `t`, opened, where what it is is asked: what it leans to, if it is open
  // and does.
  function settled(t: Type): Type {
    const open = opened(t);
    if (open.k !== "meta") return open;
    const found = leanings.find(([lent]) => opened(lent) === open);
    if (found === undefined) return open;
    unify(open, found[1]);
    return opened(open);
  }

  // Whether `e` is a literal of one byte, `'a'`.
  function oneByte(e: Expr): boolean {
    return e.k === "str" && e.value.length === 1;
  }

  // Whether `e`, a `literal`, is `.name`, or some arithmetic of those and of
  // numbers, and `self` has each: it has a type then, if it is no choice.
  function ofSelf(e: Expr): boolean {
    placeDot(e);
    if (e.k === "field") return e.dot === true && selfHas(e.name);
    if (e.k === "call") {
      return e.callee.k === "field" && e.callee.dot === true &&
        selfHas(e.callee.name);
    }
    if (e.k === "unary") return literal(e) && ofSelf(e.e);
    return e.k === "binary" && literal(e) &&
      (numeral(e.l)
        ? ofSelf(e.r)
        : ofSelf(e.l) && (numeral(e.r) || ofSelf(e.r)));
  }

  // The type of `e`, which is `ofSelf`, if that can be told with no look at
  // `e` itself: that settles whether it is a choice.
  function ofSelfType(e: Expr): Type | undefined {
    const on = opened(lookup("self")!.ty);
    if (e.k === "call" && e.callee.k === "field") {
      return givesOf(on, e.callee.name, e.args, e.labels ?? []);
    }
    if (e.k !== "field") return undefined;
    const adt = on.k === "adt" ? info.adts.get(on.name) : undefined;
    const f = adt?.fields?.find((f) => f.name === e.name);
    if (f === undefined) return givesOf(on, e.name, [], []);
    return subst(f.ty, bind(adt!.params, (on as Type & { k: "adt" }).args));
  }

  // Whether `e`, written `.name`, is a choice of `t`, or of what a `t` may be
  // without.
  function mayChoose(e: Expr, t: Type | undefined): boolean {
    return t !== undefined &&
      (choiceWritten(e, t) || choiceWritten(e, stripped(t)));
  }

  // Whether `e` is written `Set(...)`, which is core's if no type of the
  // program is called so.
  function setWritten(e: Expr & { k: "ctor" }): boolean {
    return e.name === "Set" && e.mod === undefined && e.labels === undefined;
  }

  // Whether `e` is, or has in it, a number or a byte that is written out and
  // may be of the type of what is beside it: `1`, `[1]`, `(1, a)`.
  function numbered(e: Expr): boolean {
    if (bitNumeral(e) || oneByte(e)) return true;
    switch (e.k) {
      case "array":
        return !e.elems.some(spreads) && e.elems.some(numbered);
      case "map":
        return !e.entries.some((x) => spreads(x.key)) &&
          e.entries.some((x) => numbered(x.key) || numbered(x.value));
      case "ctor":
        return (listed(e) || setWritten(e)) && !e.args.some(spreads) &&
          e.args.some(numbered);
      case "binary":
        return e.op === "++" && numbered(e.l) && numbered(e.r);
      case "block":
        return e.tail !== undefined && numbered(e.tail);
    }
    const sides = sidesOf(e);
    return sides !== undefined && sides.some(numbered) &&
      sides.every((x) => bareNil(x) || numbered(x));
  }

  // Whether `e` is a `nil`, `[]` or `[:]`, which says nothing of what is in it.
  function blank(e: Expr): boolean {
    return bareNil(e) || e.k === "array" && e.elems.length === 0 ||
      e.k === "map" && e.entries.length === 0;
  }

  // Whether `e` says its type by itself, with what is written out in it.
  function says(e: Expr): boolean {
    if (standalone(e) || ofSelf(e)) return true;
    switch (e.k) {
      case "array":
        return e.elems.some((x) => says(spreads(x) ? x.e : x));
      case "map":
        return e.entries.some((x) => says(x.key) || says(x.value));
      case "ctor":
        return e.args.some(says) || e.std !== true && !numbered(e);
      case "binary":
        return e.op === "++" && (says(e.l) || says(e.r));
      case "block":
        return e.tail !== undefined && says(e.tail);
      case "try":
        return says(e.e);
    }
    if (e.k === "match" && orElse(e.arms)) return says(e.scrut);
    return sidesOf(e)?.some(says) ?? false;
  }

  // Whether what is written out in `e` may be of the type `t`, as far as its
  // numbers and its shape go.
  function couldBe(e: Expr, t: Type): boolean {
    const of = opened(stripped(opened(t)));
    if (of.k === "meta") return true;
    if (bitNumeral(e)) {
      const real = floating(e);
      return (real ? isFloat(of) : isInteger(of) || isBig(of)) ||
        of.k === "adt" && numeral(e) &&
          info.fns.has(
            of.name + "::from" + (real ? "Float" : "Integer") + "Literal",
          );
    }
    if (oneByte(e)) return of.k === "byte" || isBytes(of);
    if (!numbered(e)) return true;
    const args = of.k === "adt" ? of.args : [];
    switch (e.k) {
      case "array":
        return of.k === "array" && e.elems.every((x) => couldBe(x, of.elem));
      case "map":
        return isNamed(of, "core.Dict") &&
          e.entries.every((x) =>
            couldBe(x.key, args[0]) && couldBe(x.value, args[1])
          );
      case "ctor":
        return isNamed(of, "core." + e.name) &&
          e.args.every((x, n) => couldBe(x, args[e.name === "Set" ? 0 : n]));
      case "binary":
        return couldBe(e.l, of) && couldBe(e.r, of);
      case "block":
        return couldBe(e.tail!, t);
    }
    return sidesOf(e)!.every((x) => couldBe(x, t));
  }

  // Whether `e` is made of nothing but what is written out, a number or a byte
  // among it: `1`, `[1, 2]`, `(1, nil)`.
  function allWritten(e: Expr): boolean {
    if (bitNumeral(e) || oneByte(e)) return true;
    const whole = (es: Expr[]) =>
      es.some(allWritten) && es.every((x) => blank(x) || allWritten(x));
    switch (e.k) {
      case "array":
        return whole(e.elems);
      case "map":
        return whole(e.entries.flatMap((x) => [x.key, x.value]));
      case "ctor":
        return listed(e) && whole(e.args);
      case "block":
        return e.stmts.length === 0 && e.tail !== undefined &&
          allWritten(e.tail);
    }
    return false;
  }

  // Calls that give a hidden variable of awaits.ts, by its name, a number that
  // is written out, while nothing has said yet of what type it is: each is
  // looked at when every way that gives it a value has been, those that say
  // their type first. So `b ? 1 : await f()` is of what `f` gives. `seen` is
  // what was in scope, in `level` closures, where that closure ends if the
  // value `names` anything: see `saidHere`.
  type Waiting = {
    call: Expr;
    says: boolean;
    seen: Scope[];
    level: number;
    names: boolean;
  };
  const waitingSets = new Map<string, Waiting[]>();
  // The one that waits no more.
  let asked: Expr | undefined = undefined;

  // Whether the call `e` is one of those, which then waits.
  function unsaidYet(e: Expr & { k: "call" }): boolean {
    const c = e.callee;
    if (c.k !== "field" || c.e.k !== "var" || !c.e.name.startsWith("%a")) {
      return false;
    }
    if (c.name === "asyncOn") saidNow(c.e.name);
    if (c.name !== "asyncSet" && c.name !== "asyncReturn") return false;
    if (e === asked) return false;
    // `nil` beside another side is `.some(1)` or `nil` by now.
    const [v] = e.args;
    const value = v.k === "ctor" && v.soft === true && v.name === "some"
      ? v.args[0]
      : v;
    if (!numbered(value)) return false;
    const on = opened(expr(c.e));
    const of = on.k === "adt" ? opened(on.args[0]) : undefined;
    if (!unhinted(isNamed(of!, "core.Option") ? stripped(of!) : of)) {
      return false;
    }
    waitingSets.set(c.e.name, [...waitingSets.get(c.e.name) ?? [], {
      call: e,
      says: says(value),
      seen: [...scopes],
      level: capturing.length,
      names: !allWritten(value),
    }]);
    return true;
  }

  // Looks at the calls that wait for what the variable `name` is of: those
  // that are `ready`.
  function saidNow(name: string, ready = (_: Waiting) => true) {
    const all = waitingSets.get(name) ?? [];
    const calls = all.filter(ready);
    waitingSets.set(name, all.filter((w) => !ready(w)));
    calls.sort((a, b) => Number(b.says) - Number(a.says));
    for (const { call, seen } of calls) {
      asked = call;
      const here = scopes.splice(0, scopes.length, ...seen);
      exprInner(call, undefined, true);
      scopes.splice(0, scopes.length, ...here);
    }
  }

  // At the end of a closure, looks at the calls in it that wait and name
  // something, which is not there any more after it.
  function saidHere() {
    for (const name of waitingSets.keys()) {
      saidNow(name, (w) => w.names && w.level === capturing.length);
    }
  }

  // What the numbers written out in `e` are of, by what stands in their places
  // in `by`, which is to be of the same type: what nothing says is left open.
  function ledBy(e: Expr, by: Expr): Type | undefined {
    // Of parts that are all of one type, the first that is a number and the
    // first that says.
    const one = (es: Expr[], bys: Expr[]): Type | undefined => {
      const first = es.find(numbered);
      if (first === undefined) return undefined;
      for (const x of bys) {
        const t = ledBy(first, x);
        if (t !== undefined && es.every((e) => couldBe(e, t))) return t;
      }
      return undefined;
    };
    if (e.k === "array" && by.k === "array" && !by.elems.some(spreads)) {
      const elem = one(e.elems, by.elems);
      return elem && { k: "array", elem };
    }
    if (
      e.k === "map" && by.k === "map" && !by.entries.some((x) => spreads(x.key))
    ) {
      const key = one(
        e.entries.map((x) => x.key),
        by.entries.map((x) => x.key),
      );
      const value = one(
        e.entries.map((x) => x.value),
        by.entries.map((x) => x.value),
      );
      if (key === undefined && value === undefined) return undefined;
      return {
        k: "adt",
        name: "core.Dict",
        args: [key ?? fresh(), value ?? fresh()],
      };
    }
    if (
      e.k === "ctor" && by.k === "ctor" && e.name === by.name &&
      !by.args.some(spreads) &&
      (listed(e) && by.std === true ||
        setWritten(e) && setWritten(by) && typeMade(e) === "core.Set")
    ) {
      const args = e.name === "Set"
        ? [one(e.args, by.args)]
        : e.args.map((x, n) => numbered(x) ? ledBy(x, by.args[n]) : undefined);
      if (args.every((t) => t === undefined)) return undefined;
      return {
        k: "adt",
        name: "core." + e.name,
        args: args.map((t) => t ?? fresh()),
      };
    }
    if (!says(by)) return undefined;
    const t = opened(expr(by));
    return t.k !== "meta" && couldBe(e, t) ? t : undefined;
  }

  // What the numbers written out at the beginning of `es`, which are to be of
  // one type, are of: the type of the first after them that says it, if they
  // may be of it. So `[1, x]` is what `[x, 1]` is. `look`, if given, gives the
  // type of one, which is asked of one alone.
  function toldBy(
    es: Expr[],
    look?: (n: number) => Type,
  ): Type | undefined {
    const from = es.findIndex((e) => !blank(e));
    if (from < 0 || !numbered(es[from])) return undefined;
    for (let n = from + 1; n < es.length; n++) {
      if (blank(es[n])) continue;
      let t: Type | undefined;
      if (look === undefined) t = ledBy(es[from], es[n]);
      else if (says(es[n])) t = opened(look(n));
      if (
        t !== undefined && t.k !== "meta" &&
        es.slice(from, n).every((e) => blank(e) || couldBe(e, t!))
      ) return opened(stripped(t));
      if (look !== undefined && t !== undefined || !numbered(es[n])) break;
    }
    return undefined;
  }

  // Whether nothing is wanted, as far as `hint` says, or only a list of what
  // is not known, `deep` lists deep at most: a type may be a list of itself.
  function unhinted(hint: Type | undefined, deep = 8): boolean {
    const t = hint && opened(hint);
    if (t === undefined || t.k === "meta") return true;
    if (deep === 0) return false;
    return t.k === "array" && unhinted(t.elem, deep - 1) ||
      t.k === "adt" && /^core\.(Dict|Set|Tuple\d+)$/.test(t.name) &&
        t.args.every((a) => unhinted(a, deep - 1));
  }

  // What is wanted of `l` in `l ++ r` by the array that `r` is: what is written
  // out in `l` is of its elements' type.
  function joinedTo(l: Expr, r: Expr): Type | undefined {
    if (numbered(l)) {
      const t = ledBy(l, r);
      return t?.k === "array" ? t : undefined;
    }
    if (!listed(l) || listed(r) || !says(r)) return undefined;
    const t = opened(expr(r));
    const wide = t.k === "array" &&
      (depth(t.elem) > 0 || holds(opened(t.elem)) !== undefined);
    return wide ? t : undefined;
  }

  // Whether `e` is an array, a map, a set or a tuple that is written out, whose
  // parts may be of what those of the value beside it are.
  function listed(e: Expr): boolean {
    return e.k === "array" || e.k === "map" ||
      e.k === "binary" && e.op === "++" && listed(e.l) && listed(e.r) ||
      e.k === "ctor" && e.std === true &&
        (e.name === "Set" || e.name.startsWith("Tuple"));
  }

  // The type of the two operands of a comparison, which is one type.
  // Float literals on the left take theirs from the right.
  function sides(l: Expr, r: Expr, what: string): Type {
    // So do the parts of `[1] == xs`. And `.n == x` may be a choice of what is
    // on the right, or else is what `self` has, of a type of its own.
    const mine = ofSelf(l) && !literal(r);
    const plain = listed(r) || r.k === "str" || isText(r);
    if (listed(l) ? standalone(r) || ofSelf(r) : mine && !plain) {
      const t = expr(r);
      return beside(r, t, l, what);
    }
    if (mine) return beside(l, expr(l), r, what);
    // A literal of one byte may be a Byte, if the other side is one.
    if ((literal(l) || oneByte(l)) && !literalBeside(r, l) && !oneByte(r)) {
      const t = expr(r);
      settled(t);
      expect(l, t, what);
      return t;
    }
    const t = expr(l);
    if (numeral(r)) settled(t);
    return beside(l, t, r, what);
  }

  // A range of integers, of Bytes or of Graphemes, `e`, of one end or two: the work of
  // `name` in core.tsugi.
  function range(e: Expr, name: string, ends: Expr[], hint?: Type): Type {
    const f = info.fns.get("core." + name)!;
    const targs = f.tparams.map(fresh);
    const want = hint === undefined ? undefined : opened(hint);
    const whole = ends.length === 2;
    const end = name === "rangeFrom" ? "start" : "end";
    const stepped = (t: Type) =>
      isInteger(t) || isFloat(t) || t.k === "byte" || isNamed(t, GRAPHEME);
    const hinted = want !== undefined && want.k === "adt" &&
      want.name === RANGE;
    if (hinted) {
      unify(targs[0], want.args[0]);
      const wanted = opened(targs[0]);
      if (wanted.k !== "meta" && wanted.k !== "param" && !stepped(wanted)) {
        fail(e.pos, NO_RANGE + showType(wanted));
      }
    } else if (ends.some((x) => x.k === "str")) {
      // An end written as a literal is a Byte: there is no range of Bytes.
      unify(targs[0], BYTE);
    } else if (ends.some(isText)) {
      // And one written as a Text is a Grapheme.
      unify(targs[0], { k: "adt", name: GRAPHEME, args: [] });
    }
    if (hinted || opened(targs[0]).k !== "meta") {
      if (whole) {
        expect(ends[0], targs[0], "start of the range");
        expect(ends[1], targs[0], "end of the range");
      } else {
        expect(ends[0], targs[0], end + " of the range");
      }
    } else if (whole) {
      unify(targs[0], sides(ends[0], ends[1], "end of the range"));
    } else {
      unify(targs[0], expr(ends[0]));
    }
    const of = opened(targs[0]);
    if (of.k === "meta") unify(of, INT);
    else if (!stepped(of) && of.k !== "param") {
      fail(e.pos, NO_RANGE + showType(of));
    }
    if (!whole && isNamed(of, GRAPHEME)) {
      fail(
        e.pos,
        "a range of `Grapheme`s has a start and an end: there is no first " +
          "or last one",
      );
    }
    // Where a range of floats has no end of its own, it goes on for ever.
    if (!whole && isFloat(opened(of))) name += "Float";
    const made = info.fns.get("core." + name)!;
    unify(instantiate(made, e.pos)[0], targs[0]);
    Object.assign(e, {
      k: "call",
      callee: { k: "var", pos: e.pos, name },
      args: ends,
      direct: "core." + name,
      targs,
    });
    return { k: "adt", name: RANGE, args: [targs[0]] };
  }

  // How many optionals deep `t` is: 1 of a `T?`, 2 of a `T??`.
  function depth(t: Type): number {
    let n = 0;
    for (let u = opened(t); u.k === "adt" && u.name === "core.Option"; n++) {
      u = opened(u.args[0]);
    }
    return n;
  }

  // What `t` is an optional of, however deep: `T` of a `T??`.
  function stripped(t: Type): Type {
    let u = opened(t);
    while (u.k === "adt" && u.name === "core.Option") u = opened(u.args[0]);
    return u;
  }

  // What a message says if it is not is ended by `also`. `beside` is a
  // value of the type wanted, where it is what says that type.
  function expect(
    e: Expr,
    want: Type,
    what: string,
    also = "",
    beside?: Expr,
  ) {
    const [got, found] = toward(e, want);
    if (!unify(got, want)) {
      gives(info, e);
      if (beside !== undefined) also = otherFloat(beside, found, want);
      if (
        what === "assigned value" && filling !== undefined &&
        isInteger(opened(want)) && isFloat(stripped(found))
      ) also = beginFloat(filling.text, filling.name);
      if (also === "") also = otherwise(what, want, found);
      fail(
        e.pos,
        what + " must be " + showType(want) + ", found " + showType(found) +
          also + takingApart(e, want) +
          (also === "" ? hinted(e, want, found) : asFloat(e, want, found)),
      );
    }
  }

  // What a message says of a `found` given to a function of core that takes a
  // `want`, `what`, where what is meant is written another way.
  function otherwise(what: string, want: Type, found: Type): string {
    if (
      what === "argument 2 of `array`" && opened(want).k === "fn" &&
      opened(found).k !== "fn"
    ) return "; `array(n) { x }` makes `n` items, each an `x`";
    if (
      !isNamed(opened(want), STRING) || !isNamed(opened(found), "core.RegExp")
    ) return "";
    return what === "argument 1 of `indexOf`"
      ? "; `re.exec(s)?.index` is where it first matches"
      : /^argument 1 of `(includes|startsWith|endsWith)`$/.test(what)
      ? "; `re.test(s)` asks whether it matches"
      : "";
  }

  // The variable that is being assigned to, if it is a `var` that begins
  // with an integer written out, `text`.
  let filling: { name: string; text: string } | undefined = undefined;
  // Checks `value`, which is assigned to the variable `name`, a `ty`.
  function assigned(
    name: string,
    from: string | undefined,
    value: Expr,
    ty: Type,
  ) {
    const outer = filling;
    filling = from === undefined ? undefined : { name, text: from };
    expect(value, ty, "assigned value");
    filling = outer;
  }

  // What `reduce` is given to begin with, an integer written out, and where
  // the closure is that is given with it.
  let reducing: { pos: Pos; text: string } | undefined = undefined;

  // What a message says of a `g` where a `Shape` is wanted, a `w`: that it is
  // not of the trait, or of the trait with other types.
  function unlike(w: Type, g: Type): string {
    const trait = holds(stripped(w));
    if (trait === undefined || holds(stripped(g)) === trait) return "";
    const have = traitArgsOf(trait, stripped(g));
    const { short } = info.traits.get(trait)!;
    // Of several, the first that it is not of.
    const no = joinedOf(trait)
      .find((of) => traitArgsOf(of, stripped(g)) === undefined);
    return have === undefined
      ? "; it does not implement `" +
        (no === undefined ? short : info.traits.get(no)!.short) + "`"
      : have.length === 0
      ? ""
      : "; it is a `" + showTrait(short, have) + "`";
  }

  // `x as T`, if `g` is an `Any` or a value of a trait and may hold the `T`
  // that is wanted, or matched.
  function asHeld(want: Type, g: Type, x: string): string {
    const t = stripped(want);
    const trait = holds(g);
    if (trait === undefined && !isNamed(g, ANY)) return "";
    if (!allKnown(t) || t.k === "fn" || t.k === "unit") return "";
    if (holds(t) !== undefined || isNamed(t, ANY)) return "";
    if (isNamed(t, "core.Result")) return "";
    // `Text(a)` writes an `Any`.
    if (trait === undefined ? isNamed(t, STRING) : !traitArgsOf(trait, t)) {
      return "";
    }
    return x + " as " + showType(t);
  }

  // What makes an `Any`, or a value of a trait that `g` is of, of `e`, a `g`.
  function madeWide(e: Expr, want: Type, g: Type): string {
    const w = opened(stripped(opened(want)));
    const of = holds(w);
    if (of === undefined ? !isNamed(w, ANY) : !traitArgsOf(of, g)) return "";
    if (g.k === "fn" || g.k === "unit" || depth(g) > 0) return "";
    if (of !== undefined && joinedOf(of).length > 0) return "";
    const name = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "...";
    return "; `" + showType(w) + "(" + name + ")` makes one of it";
  }

  // What a message says of `e`, a `got`, where a `want` is wanted: what makes
  // one of it.
  function hinted(e: Expr, want: Type, got: Type): string {
    e = last(e);
    if (e.k === "ctor" && e.std && e.name === "some") e = last(e.args[0]);
    const float = asFloat(e, want, got);
    if (float !== "") return float;
    const w = opened(want);
    const g = opened(got);
    if (!allKnown(g)) return "";
    if (!allKnown(w)) return unlike(w, g);
    const would = (t: Type) => showType(t) === showType(w);
    const near = unready(g, would);
    if (near !== "") return near;
    if (w.k === "bool" && depth(g) > 0) {
      const of = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "x";
      return "; `" + of + " != nil` asks whether there is a value, and " +
        "`if let` takes it";
    }
    if (g.k === "adt" && g.name === "core.Promise" && would(g.args[0])) {
      return "; it is still to come: `await` waits for it";
    }
    const other = unlike(w, g);
    if (other !== "") return other;
    const by = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "x";
    const holding = asHeld(w, g, by);
    if (holding !== "") {
      return "; `" + holding + "` is what it holds, if it is one";
    }
    const wide = madeWide(e, w, g);
    if (wide !== "") return wide;
    // An array of what is of the trait is not made over by itself, and nor is
    // an optional.
    const inside = (t: Type) =>
      t.k === "array"
        ? opened(t.elem)
        : t.k === "adt" && t.name === "core.Option"
        ? opened(t.args[0])
        : undefined;
    const each = inside(w);
    const one = inside(g);
    if (each !== undefined && one !== undefined && w.k === g.k) {
      const of = holds(each);
      if (isNamed(each, ANY)) return "; `.map { Any($0) }` makes one of it";
      const have = of === undefined ? undefined : traitArgsOf(of, one);
      if (have !== undefined) {
        const { short } = info.traits.get(of!)!;
        const { args } = each as Type & { k: "adt" };
        return showTrait(short, have) === showTrait(short, args)
          ? "; `.map { " +
            (joinedOf(of!).length === 0
              ? short + "($0)"
              : "(x:" + showType(one) + "):" + showType(each) + " in x") +
            " }` makes one of it"
          : "; each is a `" + showTrait(short, have) + "`";
      }
    }
    const t = stripped(w);
    const whole = isInteger(g) || isBig(g);
    const name = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "...";
    if (w.k === "adt" && w.name === "core.Result") {
      const [ok, err] = w.args.map(showType);
      if (g.k === "unit" && ok === "()") {
        return "; `.ok(())` says that all went well";
      }
      if (ok === showType(g)) return "; `.ok(" + name + ")` makes one of it";
      if (err === showType(g)) return "; `.err(" + name + ")` makes one of it";
    }
    if (isNamed(t, STRING) && g.k !== "fn" && g.k !== "unit") {
      if (e.k === "str") return "; in double quotes it is a Text";
      return isBytes(g)
        ? "; `Text::fromUTF8(" + name + ")` reads it as one"
        : g.k === "adt" && ["core.Option", "core.Result"].includes(g.name)
        ? ""
        : "; `Text(" + name + ")` makes a Text of it";
    }
    if (isBytes(t) && isNamed(g, STRING)) {
      return "; `" + (name === "..." ? "" : name) + ".bytes` is its UTF-8";
    }
    if (t.k === "byte" && isInteger(g)) {
      const given = e.k === "int" ? e.text : name;
      return "; `Byte(" + given + ")` makes a Byte of it";
    }
    if (g.k === "byte" && isInteger(t)) {
      return "; `" + (name === "..." ? "" : name) + ".u8` is its number" +
        (showType(t) === "UInt8" ? "" : ", a UInt8");
    }
    if (e.k === "float" || !(whole || isFloat(g))) return "";
    if (!isInteger(t) && !isFloat(t) && !(isBig(t) && whole)) return "";
    const shown = showType(t);
    const given = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "...";
    const short = shown.replace(/^UInt/, "U").replace(/^Int/, "I")
      .replace(/^Float/, "F");
    return "; `" + short + "(" + given + ")` makes " +
      (shown.startsWith("I") ? "an " : "a ") + shown + " of it" +
      (isFloat(g) && isInteger(t) ? ", without its fraction" : "");
  }

  // What a message says where a float is wanted, a `want`, and `e` is an
  // integer, a `got`.
  function asFloat(e: Expr, want: Type, got: Type): string {
    const t = stripped(want);
    if (!["float", "float32"].includes(t.k) || !isInteger(opened(got))) {
      return "";
    }
    if (e.k === "int" && /^[0-9]+$/.test(e.text)) {
      return "; write `" + e.text + ".0`";
    }
    if (e.k === "var") {
      if (e.name === filling?.name) return beginFloat(filling.text, e.name);
      const start = lookup(e.name)?.start;
      if (start !== undefined) return beginFloat(start, "reduce");
    }
    const given = e.k === "var" && /^[a-z]/.test(e.name) ? e.name : "...";
    return "; `" + (t.k === "float" ? "F64" : "F32") + "(" + given +
      ")` makes a " + showType(t) + " of it";
  }

  // The same where `e` is on the other side of what the message is of.
  function otherFloat(e: Expr, want: Type, got: Type): string {
    return asFloat(e, want, got).replace(/ of it$/, " of the other");
  }

  // What a message says of a closure of several values where one of a tuple
  // of as many is wanted.
  function takingApart(e: Expr, want: Type): string {
    const f = opened(want);
    if (e.k !== "lambda" || f.k !== "fn" || f.params.length !== 1) return "";
    const n = e.params.length;
    const t = opened(f.params[0]);
    if (n < 2 || t.k !== "adt" || t.name !== "core.Tuple" + n) return "";
    const names = e.params.map((p) => p.name);
    if (names.some((name) => name.startsWith("%"))) return "";
    if (names[0].startsWith("$")) {
      return "; it is given one tuple, of `$0.0` and `$0." + (n - 1) + "`";
    }
    return "; `{ ((" + names.join(", ") + ")) in ... }` takes a tuple apart";
  }

  // Where what is looked at as the inside of an optional is, and the optional
  // that is wanted of it: that of `id(nil)` in `let n:I64? = id(nil)`, and
  // `I64?`.
  let whole: [Pos, Type] | undefined = undefined;

  // The type of `e`, where a `want` is wanted, and the type it was found
  // to be. A `T` where a `T?` is wanted is put in `.some(...)`, and where a
  // `T??` is, in two: `let n:I64? = 1` is `let n:I64? = .some(1)`. A `nil`,
  // a choice of the optional written out, and a value that is as deep an
  // optional already are left as they are.
  function toward(e: Expr, want: Type): [Type, Type] {
    if (e.k === "var" && late.has(e.name)) {
      const { name } = e;
      const [got, found] = ready(name, (init) => {
        const both = toward(init, want);
        if (!unify(both[0], want)) gives(info, init);
        return both;
      });
      unify(lookup(name)!.ty, got);
      expr(e);
      return [got, found];
    }
    const w = opened(want);
    const n = depth(w);
    if (holds(stripped(w)) && !choiceWritten(e, w)) return holdsOne(e, w);
    if (n === 0 || endsNil(e) || choiceWritten(e, w)) {
      let t = expr(e, want);
      if (isNamed(w, STRING) && isNamed(opened(t), GRAPHEME)) t = asText(e);
      return [t, t];
    }
    const was = whole;
    whole = [e.pos, w];
    let t = opened(expr(e, stripped(w)));
    whole = was;
    if (isNamed(stripped(w), STRING) && isNamed(t, GRAPHEME)) t = asText(e);
    // What has no value, or does not come back, is left as it is.
    if (t.k === "meta" || t.k === "unit") return [t, t];
    let got: Type = t;
    for (let i = depth(t); i < n; i++) got = inSome(e);
    return [got, t];
  }

  // The trait whose values a `t` holds, `Shape`, if it is such a type.
  function holds(t: Type): string | undefined {
    return t.k === "adt" ? heldBy(t.name) : undefined;
  }

  // `toward` where a `Shape` is wanted, `w`, or a `Shape?`: what is of the
  // trait is put in one. What each branch or arm gives is, by itself; and
  // nothing else is told that a `Shape` is wanted of it, for it is a value of
  // its own type that it may as well give.
  function holdsOne(e: Expr, w: Type): [Type, Type] {
    const base = stripped(w) as Type & { k: "adt" };
    const parts = ["if", "match", "block"].includes(e.k) || endsNil(e);
    const t = opened(expr(e, parts ? w : arrayMeant(e, base)));
    if (t.k === "meta" && !t.div) {
      unify(t, base);
      return [t, t];
    }
    let got = heldIn(e, t, base);
    if (got === undefined) return [t, t];
    if (t.k === "meta" || opened(got).k === "unit") return [t, t];
    for (let i = depth(got); i < depth(w); i++) got = inSome(e);
    return [got, t];
  }

  // What is wanted of `e` where a `base` is, if `e` is an array written out:
  // an array that is a `Sequence<U8>` is of `U8`s.
  function arrayMeant(e: Expr, base: Type & { k: "adt" }): Type | undefined {
    if (e.k !== "array" || base.args.length === 0) return undefined;
    const elem = fresh();
    const array: Type = { k: "array", elem };
    const have = traitArgsOf(heldBy(base.name)!, array);
    if (have === undefined) return undefined;
    const fits = have.every((a, i) => unify(a, base.args[i]));
    return fits && opened(elem).k !== "meta" ? array : undefined;
  }

  // The type of `e`, a `t`, once it is put in a `Shape`, `base`, or nothing
  // if it is not of the trait.
  function heldIn(
    e: Expr,
    t: Type,
    base: Type & { k: "adt" },
  ): Type | undefined {
    t = opened(t);
    if (t.k === "meta" || t.k === "unit") return t;
    if (isNamed(stripped(t), base.name)) return t;
    const trait = heldBy(base.name)!;
    const have = traitArgsOf(trait, t);
    if (have === undefined) return undefined;
    // Of a `Sequence<E>`, that `E` is what this one makes it.
    if (!have.every((a, i) => unify(a, base.args[i]))) return undefined;
    putIn(e, trait, t, base);
    return base;
  }
  function putIn(e: Expr, trait: string, t: Type, base: Type & { k: "adt" }) {
    if (e.k === "block" && e.tail !== undefined) {
      putIn(e.tail, trait, t, base);
      e.ty = base;
      return;
    }
    const inner = { ...e } as Expr;
    typed.push(inner);
    const { pos } = inner;
    const all = joinedOf(trait);
    let from = 0;
    for (const of of all.length === 0 ? [trait] : all) {
      const n = info.traits.get(of)!.params.length;
      const args = base.args.slice(from, from += n);
      duties.push({ trait: of, args, ty: t, pos });
    }
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    const name = trait + "%of";
    Object.assign(e, {
      k: "call",
      pos,
      callee: { k: "var", pos, name },
      args: [inner],
      direct: name,
      targs: [t, ...base.args],
      ty: base,
    });
    typed.push(e);
  }
  // `expr` of what a branch, an arm or a block gives: where a `Shape` is
  // wanted, that is made of it here.
  function yielded(e: Expr, hint: Type | undefined, drop = false): Type {
    return drop || hint === undefined || !holds(stripped(opened(hint)))
      ? expr(e, hint, drop)
      : toward(e, hint)[0];
  }

  // `b` beside `a`, which has been checked and is of type `ta`: the two
  // sides of an `if`, or of `==`. Where one is a `T` and the other a
  // `T?`, the `T` is put in `.some(...)`. Gives the type of both.
  // `hint` is what is wanted of both, and `first` names `a`.
  function beside(
    a: Expr,
    ta: Type,
    b: Expr,
    what: string,
    hint?: Type,
    first = "",
  ): Type {
    return besides([a], [ta], ta, b, what, hint, first)[0];
  }

  // Fails if `a`, the first side of an `if` or a `match`, is of type `ta`
  // where a Result is wanted, `hint`: one after it is a Result, and so what is
  // wrong is `a`.
  function noResult(a: Expr, ta: Type, hint: Type, what: string) {
    const w = opened(hint);
    const t = opened(ta);
    if (!isNamed(w, "core.Result") || isNamed(stripped(t), "core.Result")) {
      return;
    }
    if (!allKnown(w) || !allKnown(t)) return;
    fail(
      a.pos,
      what + " must be " + showType(w) + ", found " + showType(t) +
        hinted(a, w, t),
    );
  }

  // The same of `b` after the first of `prior`, the arms of a `match` before
  // it, which are of the type `sofar` and were found to be of `types`.
  // Gives the type of them all, and the type `b` was found to be.
  function besides(
    prior: Expr[],
    types: Type[],
    sofar: Type,
    b: Expr,
    what: string,
    hint?: Type,
    first = what,
  ): [Type, Type] {
    const t = opened(sofar);
    // After one that does not come back, `b` is as if it were the first.
    if (t.k === "meta" && t.div && hint !== undefined) {
      const tb = expr(b, hint);
      unify(tb, t);
      return [tb, tb];
    }
    if (t.k === "meta" || endsNil(b) || choiceWritten(b, t)) {
      const [got, found] = toward(b, t);
      if (!unify(got, t)) {
        fail(
          b.pos,
          what + " must be " + showType(t) + ", found " + showType(found),
        );
      }
      return [t, found];
    }
    if (hint !== undefined && choiceWritten(b, opened(hint))) {
      noResult(prior[0], t, hint, first);
    }
    const base = stripped(t);
    const parts = ["if", "match", "block"].includes(b.k);
    const lean = holds(base) && !parts
      ? arrayMeant(b, base as Type & { k: "adt" })
      : base;
    let tb = opened(expr(b, lean));
    const fits = holds(base)
      ? heldIn(b, tb, base as Type & { k: "adt" })
      : undefined;
    if (fits !== undefined) tb = opened(fits);
    else if (holds(tb) && depth(t) === 0) {
      // `[circle, shape]`: those before it are put in one too.
      const into = tb as Type & { k: "adt" };
      const all = types.every((_, n) => {
        const was = opened(prior[n].ty!);
        return was.k === "meta" && was.div === true ||
          heldIn(prior[n], was, into) !== undefined;
      });
      if (all) return [tb, tb];
    }
    if (hint !== undefined && isNamed(tb, "core.Result")) {
      noResult(prior[0], t, hint, first);
    }
    if (tb.k === "meta" || tb.k === "unit" || t.k === "unit") {
      if (!unify(tb, t)) {
        fail(
          b.pos,
          what + " must be " + showType(t) + ", found " + showType(tb) +
            (isNamed(t, "core.Result") ? hinted(b, t, tb) : ""),
        );
      }
      return [t, tb];
    }
    // A Grapheme beside a Text is the Text of it.
    if (isNamed(t, STRING) && isNamed(tb, GRAPHEME)) return [asText(b), t];
    if (isNamed(t, GRAPHEME) && isNamed(tb, STRING)) {
      types.forEach((_, n) => {
        if (isNamed(opened(prior[n].ty!), GRAPHEME)) asText(prior[n]);
      });
      return [tb, tb];
    }
    let got: Type = tb;
    for (let i = depth(tb); i < depth(t); i++) got = inSome(b);
    // Those before it are put in `.some(...)`, but for any that does not
    // come back.
    let whole: Type = t;
    if (depth(tb) > depth(t)) {
      whole = tb;
      types.forEach((t, n) => {
        const a = prior[n];
        const was = opened(t);
        if (was.k === "meta" && was.div === true) return;
        let made = opened(a.ty!);
        for (let i = depth(made); i < depth(tb); i++) made = inSome(a);
        if (!unify(made, tb)) {
          fail(
            a.pos,
            what + " must be " + showType(tb) + ", found " + showType(was),
          );
        }
      });
    }
    if (!unify(got, whole)) {
      // Of `n * 1.5` it is the `n` that a float could be made of.
      const a = prior[0];
      // There is no range of floats.
      const other = what === "end of the range" ? "" : otherFloat(a, tb, t);
      fail(
        b.pos,
        what + " must be " + showType(t) + ", found " + showType(tb) +
          (other === "" ? hinted(b, t, tb) : asFloat(b, t, tb) + other),
      );
    }
    return [whole, tb];
  }

  // Checks `es`, which are to be of one type `elem`: the elements of an array
  // or the values of a map, each of which `what` names. With nothing said of
  // `elem` they are as the sides of a `match` are: `[1, nil]` is of `I64?`,
  // and so is `[2, x]` of an `x` that is one.
  function together(es: Expr[], elem: Type, what: (n: number) => string) {
    if (es.length < 2 || opened(elem).k !== "meta") {
      es.forEach((x, n) => expect(x, elem, what(n)));
      return;
    }
    let sofar = optional(es, undefined, es.map((_, n) => what(n)));
    if (sofar === undefined) {
      const types: Type[] = [];
      es.forEach((x, n) => {
        if (sofar === undefined) {
          sofar = toldBy(es) ?? fresh();
          expect(x, sofar, what(n));
          types.push(sofar);
        } else if (x.k === "var" && late.has(x.name)) {
          expect(x, sofar, what(n));
          types.push(sofar);
        } else {
          const [t, found] = besides(es, types, sofar, x, what(n));
          sofar = t;
          types.push(found);
        }
      });
    }
    unify(elem, sofar!);
  }

  // `skip` is 1 when the first of `es` is the value a function was called
  // on, which is not counted among its arguments.
  // A call of the hidden function that makes a field's default value.
  // Its type parameters are those of the type the field belongs to.
  function defaultCall(name: string, targs: Type[], pos: Pos): Expr {
    const f = info.fns.get(name)!;
    instantiate(f, pos, targs);
    const ty = subst(f.ret, bind(f.tparams, targs));
    return {
      k: "call",
      pos,
      callee: { k: "var", pos, name },
      args: [],
      direct: name,
      targs,
      ty,
    };
  }

  // What `e` is, if it is an array, a range, a set or a map written out, or
  // what a function or a property of one gives, with its elements' types
  // still open: `[1, 2].reversed()`. Of an `if` or a `match` it is what the
  // first side that says so is. `e` itself is not looked at yet.
  function shape(e: Expr): Type | undefined {
    if (e.ty !== undefined) return undefined;
    switch (e.k) {
      case "array":
        return e.rest || !e.elems.every(spreads)
          ? { k: "array", elem: fresh() }
          : undefined;
      case "binary":
        if (e.op === "++") return shape(e.l) ?? shape(e.r);
        return (e.op === "..<" || e.op === "...") && numeral(e.l) &&
            numeral(e.r)
          ? { k: "adt", name: RANGE, args: [fresh()] }
          : undefined;
      case "map":
        return e.entries.length > 0 && !e.entries.some((x) => spreads(x.key))
          ? { k: "adt", name: "core.Dict", args: [fresh(), fresh()] }
          : undefined;
      case "ctor":
        return e.name === "Set" && e.mod === undefined &&
            (e.std || typeMade(e) === "core.Set")
          ? { k: "adt", name: "core.Set", args: [fresh()] }
          : e.args.length > 0 && e.labels === undefined && !e.std &&
              e.of === undefined && e.mod === undefined && e.name !== "Self" &&
              typeMade(e) === "core.Dict"
          ? { k: "adt", name: "core.Dict", args: [fresh(), fresh()] }
          : undefined;
      case "block":
        return e.tail === undefined ? undefined : shape(e.tail);
      case "if":
        return shape(e.then) ??
          (e.else === undefined ? undefined : shape(e.else));
      case "match":
        if (orElse(e.arms)) {
          const t = shape(e.scrut);
          if (t !== undefined) return stripped(t);
        }
        for (const arm of e.arms) {
          const t = shape(arm.body);
          if (t !== undefined) return t;
        }
        return undefined;
      case "field": {
        const on = shape(e.e);
        return on === undefined ? undefined : givesOf(on, e.name, [], []);
      }
      case "call": {
        if (e.callee.k !== "field") return undefined;
        const on = shape(e.callee.e);
        return on === undefined
          ? undefined
          : givesOf(on, e.callee.name, e.args, e.labels ?? []);
      }
    }
    return undefined;
  }

  // What the function or property `m` of a value of the type `on` gives,
  // called with `es`, if it has one. Where that says what is open in `on`,
  // the one is not known without the other.
  function givesOf(
    on: Type,
    m: string,
    es: Expr[],
    labels: string[],
  ): Type | undefined {
    return callOf(on, m, es, labels)?.[0];
  }
  // That, and what it takes after the value it is called on.
  function callOf(
    on: Type,
    m: string,
    es: Expr[],
    labels: string[],
  ): [Type, Type[]] | undefined {
    if (on.k === "array" && m === "sliced") return [on, []];
    const n = labels.findIndex((l) => l !== "");
    const long = n >= 0
      ? picked(on, m, labels, choosing(on, m, labels))
      : es.length === 1
      ? ordered(on, m)
      : undefined;
    const f = onValue(on, long ?? m);
    if (f === undefined || !f.self || f.params.length === 0) return undefined;
    const targs = f.tparams.map(fresh);
    const env = bind(f.tparams, targs);
    if (!unify(subst(f.params[0], env), on)) return undefined;
    targs.forEach((t, i) =>
      f.bounds[i].forEach((trait, j) => {
        const args = f.boundArgs?.[i]?.[j] ?? [];
        if (args.length === 0 || opened(t).k === "meta") return;
        const have = traitArgsOf(trait, opened(t)) ?? [];
        have.forEach((h, k) => unify(subst(args[k], env), h));
      })
    );
    return [subst(f.ret, env), f.params.slice(1).map((t) => subst(t, env))];
  }

  // Says of what a closure among `es` takes what is wanted of what it gives,
  // where the one is the other by its arithmetic: `{ $0 + 1 }` gives a `U8`
  // only of a `U8`. `params` are the types that `es` are to be of, and what
  // is open in them is what the numbers written out in `on` are to be.
  function through(es: Expr[], params: Type[], on: Expr[]) {
    for (let i = 0; i < es.length && i < params.length; i++) {
      const f = es[i];
      const want = opened(params[i]);
      if (f.k !== "lambda" || f.ty !== undefined || want.k !== "fn") continue;
      const names = new Map<string, Type>();
      const implicit = f.implicit === true;
      if (!implicit && f.params.length !== want.params.length) continue;
      want.params.forEach((t, n) => {
        if (opened(t).k !== "meta") return;
        if (implicit) names.set("$" + n, t);
        else if (f.params[n].ann === undefined) names.set(f.params[n].name, t);
      });
      if (names.size > 0) tied(f.body, stripped(want.ret), names, on);
    }
  }
  function tied(
    e: Expr,
    want: Type,
    names: Map<string, Type>,
    on: Expr[],
  ) {
    const both = (...es: (Expr | undefined)[]) =>
      es.forEach((x) => x !== undefined && tied(x, want, names, on));
    switch (e.k) {
      case "var": {
        const t = names.get(e.name);
        if (t === undefined || opened(t).k !== "meta") return;
        const pointed = on.some(hasPoint);
        if (pointed ? isFloat(want) : isInteger(want)) unify(t, want);
        return;
      }
      case "unary":
        if (e.op === "-" || e.op === "+" || e.op === "~") both(e.e);
        return;
      case "binary":
        if (["**", "<<", ">>", "&<<"].includes(e.op)) both(e.l);
        else if (
          ARITH_OPS[e.op] !== undefined || ["&", "|", "~"].includes(e.op)
        ) both(e.l, e.r);
        return;
      case "block":
        if (e.stmts.length === 0) both(e.tail);
        return;
      case "if":
        if (e.else !== undefined) both(e.then, e.else);
        return;
      case "match":
        for (const { pat, body } of e.arms) {
          if (
            ["wild", "int", "range", "float", "bool", "str"].includes(pat.k)
          ) {
            both(body);
          }
        }
    }
  }
  // Whether a number with a point in it is an element of `e`.
  function hasPoint(e: Expr): boolean {
    if (e.k === "array") return e.elems.some(hasPoint);
    if (e.k === "binary" && e.op === "++") {
      return hasPoint(e.l) || hasPoint(e.r);
    }
    return numeral(e) && floating(e);
  }
  // Whether every number that says what a `meta` in `t` is, is written out:
  // those of `es`, which are to be of the types `params`.
  function unsaid(es: Expr[], params: Type[]): boolean {
    return es.every((e, i) =>
      e.k === "lambda" || i >= params.length || allKnown(params[i]) ||
      numeral(e) || e.ty === undefined && shape(e) !== undefined
    );
  }

  // The type of `e`, if it has a `shape` that is a `trait` of `elem`.
  function shaped(e: Expr, trait: string, elem: Type): Type | undefined {
    const on = shape(e);
    if (on === undefined) return undefined;
    const have = traitArgsOf(trait, on);
    if (have === undefined || !unify(have[0], elem)) return undefined;
    // There is no range of anything else.
    const range = on.k === "adt" && on.name === RANGE;
    return range && !isInteger(opened(on.args[0])) ? undefined : on;
  }

  // Where `hint` is wanted of the function or property `m` of `on`, called
  // with `es`, and `on` is written out, looks at `on` as what that takes:
  // `let xs:[U8] = [1, 2].reversed()` is of a `[U8]`.
  function lead(
    e: Expr,
    on: Expr,
    m: string,
    es: Expr[],
    labels: string[],
    hint: Type | undefined,
  ) {
    if (hint === undefined) return;
    let want = opened(samePos(whole?.[0], e.pos) ? whole![1] : hint);
    if (!allKnown(want)) return;
    const t = shape(on);
    const call = t === undefined ? undefined : callOf(t, m, es, labels);
    if (t === undefined || call === undefined) return;
    const [ret, params] = call;
    for (let n = depth(want) - depth(ret); n > 0 && want.k === "adt"; n--) {
      want = opened(want.args[0]);
    }
    if (!unify(ret, want)) return;
    if (labels.every((l) => l === "")) through(es, params, [on]);
    const args = t.k === "array" ? [t.elem] : t.k === "adt" ? t.args : [];
    if (args.some((a) => opened(a).k !== "meta")) expr(on, t);
  }

  // The optional that `e` is to be where a `hint` is wanted of its value,
  // if it is made of what is written out: `[1, 2].first!`.
  function optionalOf(e: Expr, hint: Type | undefined): Type | undefined {
    return hint !== undefined && allKnown(hint) && shape(e) !== undefined
      ? { k: "adt", name: "core.Option", args: [hint] }
      : undefined;
  }

  // What is written out where any `Sequence<U32>` or `Collection<U32>` may
  // be given is one: so the numbers are of `U32` in `f([1, 2])`, in
  // `f(1 ..< 5)` and in `f([1:, 2:])`.
  function arrayFor(e: Expr, want: Type) {
    const ty = opened(want);
    if (ty.k !== "meta") return;
    const asked = open.find((d) =>
      opened(d.ty) === ty && ARRAY_LIKE.includes(d.trait) &&
      opened(d.args[0]).k !== "meta"
    );
    if (asked === undefined) return;
    const made = shaped(e, asked.trait, asked.args[0]);
    if (made !== undefined) unify(ty, made);
  }

  // A Grapheme given where any type of a trait may be, one that a Text is of
  // and a Grapheme is not, is the Text of it: `/a/.test(c)`.
  function textFor(e: Expr, want: Type) {
    const ty = opened(want);
    if (ty.k !== "meta" || !standalone(e)) return;
    if (!isNamed(opened(expr(e, ty)), GRAPHEME)) return;
    const asked = duties.some((d) =>
      opened(d.ty) === ty && implOf(info, d.trait, GRAPHEME) === undefined &&
      implOf(info, d.trait, STRING) !== undefined
    );
    if (asked) asText(e);
  }

  // What takes the array that is looked at next, if the compiler made it of
  // what a variadic parameter is given, and which argument of it is the
  // first in the array. With none said, it is what each of them is.
  let gathered: [string, number?] | undefined = undefined;
  // What the element `n` of an array is, as `told` of the array says.
  function element(told: typeof gathered, n: number): string {
    if (told === undefined) return "array element";
    const [what, from] = told;
    return from === undefined ? what : "argument " + (from + n) + " of " + what;
  }

  function written(e: Expr): boolean {
    return numeral(e) || oneByte(e) || isText(e);
  }

  // Has `elem`, what the arguments `es` of a variadic parameter are to be, be
  // of the first of them that is no literal, if the first of all is one:
  // `max(1, U8(3), 2)`.
  function sharing(es: Expr[], elem: Type) {
    if (es.length === 0 || !written(es[0])) return;
    const e = es.find((e) => !written(e));
    if (e === undefined) return;
    if (spreads(e)) {
      const of = traitArgsOf(SEQUENCES, opened(expr(e.e)));
      if (of !== undefined) unify(elem, of[0]);
    } else unify(elem, expr(e));
  }

  //
  // `names` are those of the parameters, for a default value that uses what
  // is given to the ones before it. Those are then worked out in the
  // statements it gives, which go before the call: see `leading`.
  function args(
    pos: Pos,
    what: string,
    es: Expr[],
    want: Type[],
    skip = 0,
    vars?: boolean[],
    names?: string[],
    changes = false,
  ): Stmt[] {
    const first: Stmt[] = [];
    if (es.length !== want.length) {
      fail(
        pos,
        what + " takes " + (want.length - skip) + " argument(s), found " +
          (es.length - skip),
      );
    }
    // A number written out, or a literal of one byte, takes the type of
    // its place at once if that is known. Where it is still open, and an
    // argument after it that is no such literal is of that same type, the
    // literal waits for it, as one beside an operator does:
    // `span(1, U8(5))`, `same('t', b)`.
    // So does a `nil`, for any argument that is none.
    const started = begins;
    begins = false;
    const leant = leanings.length;
    const waits = (i: number): boolean => {
      if (i < skip || vars?.[i] === true) return false;
      const nil = bareNil(es[i]);
      if (!nil && !written(es[i])) return false;
      const open = opened(want[i]);
      if (open.k !== "meta") return false;
      if (started && i === skip) {
        leanings.push([open, floating(es[i]) ? FLOAT : INT]);
        return true;
      }
      for (let j = i + 1; j < es.length; j++) {
        if (
          opened(want[j]) === open && !bareNil(es[j]) &&
          (nil || !written(es[j]))
        ) return true;
      }
      return false;
    };
    const late: number[] = [];
    // Which of them are of a type that only the arguments say.
    const asked = want.map((t) => opened(t).k === "meta");
    for (let turn = 0; turn < es.length + late.length; turn++) {
      const i = turn < es.length ? turn : late[turn - es.length];
      if (turn < es.length && waits(i)) {
        late.push(i);
        continue;
      }
      const arg = es[i];
      if (names !== undefined && usedBy(arg).length > 0) {
        // What it uses is of a known type before it is.
        for (let j = 0; j < i; j++) {
          if (es[j].ty !== undefined || es[j].k === "inout") continue;
          expect(es[j], want[j], "argument " + (j + 1 - skip) + " of " + what);
        }
        early(es, i, names, skip, first, changes);
      }
      const which = "argument " + (i + 1 - skip) + " of " + what;
      if (vars?.[i] === true || arg.k === "inout") {
        if (vars?.[i] !== true) {
          fail(
            arg.pos,
            which + " is not declared `var`: give it without `var`",
          );
        }
        if (arg.k !== "inout") {
          fail(
            arg.pos,
            which + " is declared `var`: give it a variable, `var x`",
          );
        }
        inout(arg, want[i], which);
        improve();
        continue;
      }
      const role = i < skip
        ? "the value before the dot"
        // A subscript: `[Int64]`, or `[Int64]=` with the value after.
        : what.includes("[") &&
            i === es.length - (what.endsWith("=`") ? 2 : 1)
        ? "what is in `[]`"
        : what.endsWith("=`") ||
            // `w[i] = v` of a Buffer.
            what.startsWith("`_bufferPut") && i === es.length - 1
        ? "assigned value"
        : what === "`asyncReturn`"
        // What an `async` function resolves its Promise with.
        ? "returned value"
        : what === "`asyncSet`"
        // What one way through an `if` or a `match` with an `await` gives.
        ? "this side of the choice"
        : what.startsWith("operand ")
        ? what
        : "argument " + (i + 1 - skip) + " of " + what;
      arrayFor(arg, want[i]);
      textFor(arg, want[i]);
      if (arg.k === "array" && arg.rest && arg.ty === undefined) {
        gathered ??= [what, i + 1 - skip];
      }
      // `max(1, 2.5)`: another argument of the same type said it.
      const beside = asked[i]
        ? es.find((x, j) =>
          j !== i && want[j] === want[i] && x.ty !== undefined
        )
        : undefined;
      expect(es[i], want[i], role, "", beside);
      gathered = undefined;
      // An `async` function may end in a command, as any other may.
      if (i >= skip && what !== "`asyncReturn`") gives(info, es[i]);
      // What this argument is may say what the next one takes.
      improve();
    }
    leanings.length = leant;
    return first;
  }

  // The names of the parameters or the fields that `e`, if it is a call of a
  // hidden function that makes a default value, is to be given and is not.
  function usedBy(e: Expr): string[] {
    if (
      e.k !== "call" || e.callee.k !== "var" || e.args.length > 0 ||
      !e.callee.name.includes("%default.")
    ) return [];
    const { name } = e.callee;
    return info.fns.get(name)?.names ?? lookup(name)?.takes?.names ?? [];
  }

  // Gives the default `es[i]` what it uses of the values before it, which are
  // those of `names`. Each of these is then worked out in `first`, in order,
  // and has a name. One declared `var` is the variable, as it is then; so
  // is the value that a function `changes`.
  function early(
    es: Expr[],
    i: number,
    names: string[],
    skip: number,
    first: Stmt[],
    changes: boolean,
  ) {
    // `$1` is the second of those that are not `self`.
    const uses = usedBy(es[i]).map((u) =>
      u[0] === "$" ? Number(u.slice(1)) + skip : names.indexOf(u)
    );
    for (let j = changes ? 1 : 0; j < i; j++) {
      const e = es[j];
      if (e.k === "inout" || (e.k === "lambda" && !uses.includes(j))) continue;
      es[j] = steady(e, first);
    }
    (es[i] as Expr & { k: "call" }).args = uses.map((j) => {
      const e = es[j];
      if (e.k !== "inout") return again(e);
      if (e.e.k === "field" && e.e.follow) e.e.e = steady(e.e.e, first);
      return again(e.e);
    });
  }

  // What goes before each expression that is being checked: what its defaults
  // use, under names.
  const leading = new Map<Expr, Stmt[]>();
  function leads(e: Expr, first: Stmt[]) {
    if (first.length > 0) leading.set(e, first);
  }

  // The full name of the function written as a bare `name`: this module's,
  // or failing that a function of one of the standard traits in `core`.
  function own(name: string): string {
    // A name with a dot in it is one the compiler made, and is full
    // already: the hidden function of a default value, or one of core's.
    if (name.includes(".")) return name;
    const full = bare(mod, name);
    if (!info.fns.has(full) && STANDARD_FNS.includes(name)) {
      return "core." + name;
    }
    return full;
  }

  // The full name of the top-level variable written as a bare `name`: this
  // module's, or failing that one of the standard ones in `core`.
  function ownGlobal(name: string): string {
    const full = bare(mod, name);
    if (
      !info.globals.has(full) && STANDARD_GLOBALS.includes(name) &&
      info.globals.has("core." + name)
    ) {
      return "core." + name;
    }
    return full;
  }

  // The full name of the top-level function that `e` names, if it is written
  // as one: a name that is not a local, or `module.name`. Locals shadow both.
  function global(e: Expr): string | undefined {
    if (variable(e) !== undefined) return undefined;
    if (e.k === "var" && lookup(e.name) === undefined) {
      return BUILTIN_FNS.includes(e.name) ? e.name : own(e.name);
    }
    if (
      e.k === "field" && e.e.k === "var" && lookup(e.e.name) === undefined &&
      moduleNamed(mod, e.e.name) !== undefined
    ) {
      const m = moduleNamed(mod, e.e.name);
      // `STD::array` is the one built in.
      if (m === "core" && BUILTIN_FNS.includes(e.name)) return e.name;
      return m + "." + e.name;
    }
    return undefined;
  }

  // The full name of the top-level variable that `e` names, if it is
  // written as one: `name` or `module.name`. Locals shadow both.
  function variable(e: Expr): string | undefined {
    // What a property names: a file's own may be out of reach here.
    if (e.k === "var" && e.global !== undefined) return e.global;
    let full: string | undefined = undefined;
    if (e.k === "var" && lookup(e.name) === undefined) {
      full = ownGlobal(e.name);
    } else if (
      e.k === "field" && e.e.k === "var" && lookup(e.e.name) === undefined &&
      moduleNamed(mod, e.e.name) !== undefined
    ) {
      full = moduleNamed(mod, e.e.name) + "." + e.name;
    }
    if (full === undefined || !info.globals.has(full)) return undefined;
    reach(info, mod, full, e.pos);
    return full;
  }

  // What a call may ask of what `callee`, a variable that has been
  // checked, holds, if it is a `let` of a closure.
  function takenBy(callee: Expr): Takes | undefined {
    if (callee.k !== "var" && callee.k !== "field") return undefined;
    return callee.global !== undefined
      ? info.globals.get(callee.global)!.takes
      : callee.k === "var" && callee.fn === undefined
      ? lookup(callee.name)?.takes
      : undefined;
  }

  // The top-level variable `full`, used at `pos`. One that is declared
  // further down has no value yet while this one's is being worked out.
  function useGlobal(full: string, name: string, pos: Pos): GlobalInfo {
    const g = info.globals.get(full)!;
    if (!g.ready) {
      fail(
        pos,
        full + "%init" === f.name
          ? "`" + name + "` cannot be used in its own initializer"
          : ["%stmt", "%eval", "%t"].some((s) => f.short.startsWith(s))
          ? "`" + name + "` is used before it is given a value"
          : "`" + name + "` is declared after `" + f.short +
            "`, which cannot use it",
      );
    }
    return g;
  }

  function fnType(f: FnSig, targs: Type[]): Type {
    const env = bind(f.tparams, targs);
    return {
      k: "fn",
      params: f.params.map((t) => subst(t, env)),
      ret: subst(f.ret, env),
      vars: f.vars,
    };
  }

  // The type of field `name` in a value of type `t`, which must be a record
  // type that is already known.
  // `also` is said after that there is no such field.
  function field(t: Type, name: string, pos: Pos, also = ""): Type {
    if (t.k === "meta") {
      fail(pos, "cannot infer the type of the value before `." + name + "`");
    }
    if (t.k === "vec") {
      // `v.0` is the first lane of a vector, as of a tuple.
      const lane = /^_(0|[1-9][0-9]?)$/.exec(name);
      if (lane === null || Number(lane[1]) >= vecCount(t.shape)) {
        const shown = name.startsWith("_") ? name.slice(1) : name;
        fail(pos, "`" + showType(t) + "` has no lane `" + shown + "`");
      }
      return vecLane(t.shape);
    }
    const adt = t.k === "adt" ? info.adts.get(t.name)! : undefined;
    if (adt === undefined || t.k !== "adt" || adt.fields === undefined) {
      // A function has none at all; of the others most have some that are
      // worked out, as `count` and `hashValue` are.
      fail(
        pos,
        t.k === "fn"
          ? "a value of type " + showType(t) + " has no fields" + also
          : "`" + showType(t) + "` has no field `" + asNumber(name) + "`" +
            (also || nearMember(t, name)),
      );
    }
    const f = adt.fields.find((d) => d.name === name);
    if (f === undefined && isTupleName(t.name)) {
      const shown = name.startsWith("_") ? name.slice(1) : name;
      fail(pos, "`" + showType(t) + "` has no member `" + shown + "`");
    }
    if (f === undefined) {
      fail(
        pos,
        "`" + showType(t) + "` has no field `" + asNumber(name) + "`" +
          (also || nearMember(t, name)),
      );
    }
    return subst(f.ty, bind(adt.params, t.args));
  }

  // Checks an expression that must be a `Bytes` or an `Array`. Which of the
  // two decides what the operation means, so it has to be known already.
  function sequence(e: Expr, what: string, hint?: Type): Type {
    const t = settled(expr(e, hint));
    if (t.k === "meta") {
      fail(e.pos, "cannot infer the type of this value; annotate it");
    }
    if (t.k !== "array") {
      fail(
        e.pos,
        what + " must be Text, Bytes, a `[T]` or of a type that defines " +
          "`++`, found " + showType(t) + unready(t, (u) => u.k === "array"),
      );
    }
    return t;
  }

  // The type of `e`, which has to be an array or a `[K:V]`.
  function container(e: Expr, what: string, hint?: Type): Type {
    const t = settled(expr(e, hint));
    if (t.k === "meta") {
      fail(e.pos, "cannot infer the type of this value; annotate it");
    }
    if (t.k !== "array" && !(t.k === "adt" && t.name === "core.Dict")) {
      fail(
        e.pos,
        what + " must be Bytes, a `[T]` or a `[K:V]`, found " + showType(t) +
          unready(
            t,
            (u) => u.k === "array" || u.k === "adt" && u.name === "core.Dict",
          ),
      );
    }
    return t;
  }

  function noSelf(pos: Pos): never {
    return fail(
      pos,
      "there is no `self` here: only a function whose first parameter is " +
        "`self` has one",
    );
  }

  // Fails if the name before a dot is nothing at all: where a module may
  // have been meant, the message says so.
  function unknownBase(base: Expr) {
    // A `Type::name` that was looked at before is known by what it names.
    if (base.k === "var" && base.global !== undefined) return;
    if (
      base.k === "var" && base.name === "self" &&
      lookup("self") === undefined
    ) {
      noSelf(base.pos);
    }
    if (
      base.k === "var" && lookup(base.name) === undefined &&
      !info.fns.has(bare(mod, base.name)) &&
      !info.globals.has(ownGlobal(base.name))
    ) {
      if (base.name === "_") fail(base.pos, NAMELESS);
      fail(
        base.pos,
        "unknown variable or module `" + base.name + "`" +
          nearValue(base.name),
      );
    }
  }

  // What a message says after that there is no variable or function `name`.
  function nearValue(name: string): string {
    if (f.among?.includes(name)) {
      return ": a default sees only the parameters before its own";
    }
    if (
      name !== "self" &&
      (f.among?.includes("." + name) || lookup("." + name) !== undefined ||
        (lookup("self") !== undefined && selfHas(name)))
    ) {
      return "; it is `." + name + "` here";
    }
    for (const { stmts, at } of blocks) {
      const s = stmts.slice(at + 1).find((s) =>
        s.k === "let" && s.name === name
      );
      if (s === undefined || s.k !== "let") continue;
      return "; it is declared further down" +
        (s.init.k === "lambda" && s.init.name === name
          ? ": functions that call each other are declared one after another"
          : "");
    }
    const all: string[] = [...STANDARD_FNS, ...STANDARD_GLOBALS];
    for (const s of scopes) all.push(...s.vars.keys());
    for (const full of [...info.fns.keys(), ...info.globals.keys()]) {
      const short = full.slice(full.lastIndexOf(".") + 1);
      if (full === bare(mod, short)) all.push(short);
    }
    return near(name, all);
  }
  // The same of a field or a function `m` of a value of type `t`.
  function nearMember(t: Type, m: string): string {
    const head = typeHead(t);
    const all = [...info.fns.keys()].map((full) =>
      full.slice(full.lastIndexOf(":") + 1)
    ).filter((n) => slip(m, n)).filter((n) => {
      const full = fnOf(info, head, n) ?? inherited(info, head, n);
      return full !== undefined && info.fns.get(full)!.self === true;
    });
    if (t.k === "array") all.push(COUNT, ...BUILTIN_METHODS);
    const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
    for (const f of adt?.fields ?? []) all.push(f.name);
    return near(m, all) || nearlyRenamed(m, (n) => hasMember(t, n));
  }
  // And of what the type of the head `head` itself has.
  function nearStatic(head: string | undefined, m: string): string {
    const all = [...info.fns.keys(), ...info.globals.keys()].map((full) =>
      full.slice(full.lastIndexOf(":") + 1)
    ).filter((n) => slip(m, n)).filter((n) => {
      const full = fnOf(info, head, n) ?? inherited(info, head, n);
      return info.globals.has(head + "::" + n) ||
        full !== undefined && !info.fns.get(full)!.self;
    });
    return near(m, all);
  }

  // Fails if `m` of a value of type `t` is given by two traits, and nothing
  // says which is meant: neither the type itself nor, of a type parameter, a
  // trait that asks for it.
  function unrivalled(t: Type, m: string, pos: Pos) {
    const i = t.k === "param" ? sig.tparams.indexOf(t.name) : -1;
    const head = typeHead(t);
    const traits = i >= 0
      ? sig.bounds[i]
      : head === undefined || fnOf(info, head, m) !== undefined
      ? []
      : traitsOf(info, head);
    if (
      i >= 0 &&
      traits.some((b) => info.fns.get(b + "::" + m)?.method !== undefined)
    ) return;
    const two = rivals(info, traits, m);
    if (two === undefined) return;
    const which = two.map((of) => "`" + info.traits.get(of)!.short + "(x)`");
    const ends = i >= 0
      ? ", and neither asks for it"
      : holds(t)
      ? ": " + which.join(" or ") + " says whose is meant"
      : ONE_OF_ITS_OWN;
    fail(pos, rivalry(info, showType(t), m, two, ends));
  }

  // The function meant by `.m` after a value of type `t`: one that the
  // type has, with `self` as its first parameter.
  function method(t: Type, m: string, pos: Pos): string {
    if (t.k === "meta") {
      fail(
        pos,
        "cannot infer the type of the value before `." + m + "`; annotate it",
      );
    }
    if (t.k === "param") {
      // Only its bounds say what a type parameter can do.
      const i = sig.tparams.indexOf(t.name);
      for (const trait of asking(info, i >= 0 ? sig.bounds[i] : [], m)) {
        if (info.fns.get(trait + "::" + m)?.self) {
          unrivalled(t, m, pos);
          return trait + "::" + m;
        }
      }
      fail(
        pos,
        "`" + t.name + "` is not known to have a function `" + m + "`" +
          (renamed(
            m,
            (n) =>
              (i >= 0 ? sig.bounds[i] : []).some((b) =>
                info.fns.get(b + "::" + n)?.self === true
              ),
          ) || "; give it a trait that does"),
      );
    }
    if (t.k === "array" && ofArrays(m)) return "%" + m;
    const head = typeHead(t);
    const full = fnOf(info, head, m);
    const f = full === undefined ? undefined : info.fns.get(full);
    const given = f === undefined ? inherited(info, head, m) : undefined;
    if (given !== undefined) {
      unrivalled(t, m, pos);
      return given;
    }
    if (f === undefined) {
      if (m === "await") {
        fail(pos, "`await` needs a Promise, found " + showType(t));
      }
      fail(
        pos,
        "`" + showType(t) + "` has no function `" + m + "`" +
          (m === "len" || m === COUNT
            ? "; the number of items is `." + COUNT + "`, without `()`"
            : m === "plus" && joins(t) !== ""
            ? joins(t)
            : head === STRING && OF_ARRAYS.includes(m)
            ? ": it is not an array, and `.toArray()` makes one of its " +
              "graphemes"
            : (head === STRING || isBytes(t)) && Object.hasOwn(OF_REGEXPS, m)
            ? "; it is `" + OF_REGEXPS[m] + "`, of a RegExp `re`"
            : renamed(m, (n) =>
              hasMember(t, n) || head !== undefined &&
                (fnOf(info, head, n) !== undefined ||
                  inherited(info, head, n) !== undefined)) ||
              unready(t, (u) => hasMember(u, m)) || nearMember(t, m)),
      );
    }
    if (!f.self) {
      const shown = head!.startsWith("core.") ? head!.slice(5) : head;
      fail(
        pos,
        "`" + m + "` belongs to the type, not to a value: write `" + shown +
          "::" + m + "`",
      );
    }
    return full!;
  }

  // The function that the first name given to an argument picks, the one at
  // `n`: `plusPrecision` of `x.plus(y, precision: p)`. After an argument
  // without a name it does so only where `m` has no parameter of it. The
  // names may begin `skip` places further on than `n` says.
  function picked(
    t: Type,
    m: string,
    labels: string[],
    n: number,
    skip = 0,
  ): string | undefined {
    const label = labels[n + skip];
    const long = m + label[0].toUpperCase() + label.slice(1);
    const f = onValue(t, long);
    if (f === undefined || f.prop) return undefined;
    if (n > 0 && onValue(t, m)?.names?.includes(label)) return undefined;
    return long;
  }

  // Which of `labels` says so: the first that does, or else the first that
  // is one, or -1.
  function choosing(t: Type, m: string, labels: string[] = []): number {
    const n = labels.findIndex((l, i) =>
      l !== "" && picked(t, m, labels, i) !== undefined
    );
    return n < 0 ? labels.findIndex((l) => l !== "") : n;
  }

  // `sortedBy` for `sorted` and the like, called with one argument that has
  // no name: `xs.sorted { $0.n < $1.n }` is `xs.sorted(by: { ... })`. Not
  // where the type has a function of that name that takes something else.
  function ordered(t: Type, m: string): string | undefined {
    if (!TAKES_ORDER.includes(m)) return undefined;
    const own = onValue(t, m);
    if (own !== undefined && !own.prop && own.names?.[1] !== "by") {
      return undefined;
    }
    return picked(t, m, ["by"], 0);
  }

  // The function `m` of a value of type `t`, if it has one.
  function onValue(t: Type, m: string): FnSig | undefined {
    if (t.k === "param") {
      const i = sig.tparams.indexOf(t.name);
      for (const trait of asking(info, i >= 0 ? sig.bounds[i] : [], m)) {
        const f = info.fns.get(trait + "::" + m);
        if (f?.self) return f;
      }
      return undefined;
    }
    const head = typeHead(t);
    if (head === undefined) return undefined;
    return info.fns.get(fnOf(info, head, m) ?? inherited(info, head, m) ?? "");
  }
  // Whether `m` of a value of type `t` is a property.
  function isProperty(t: Type, m: string): boolean {
    return onValue(t, m)?.prop === true;
  }

  // Whether the function `m` of a value of type `t` changes the value.
  function changesOn(t: Type, m: string): boolean {
    if (t.k === "array" && (CHANGING.includes(m) || ofArrays(m, true))) {
      return true;
    }
    if (t.k === "param") {
      const i = sig.tparams.indexOf(t.name);
      for (const trait of asking(info, i >= 0 ? sig.bounds[i] : [], m)) {
        const f = info.fns.get(trait + "::" + m);
        if (f?.self) return f.changes === true;
      }
      return false;
    }
    return onValue(t, m)?.changes === true;
  }

  // Whether `m` is built into arrays: `_front`, which puts one before the
  // first, is so for core alone.
  function ofArrays(m: string, hidden = false): boolean {
    return !hidden && BUILTIN_METHODS.includes(m) ||
      m === "_front" && mod.name === "core";
  }

  // How many arguments the function `m` of a value of type `t` takes after
  // the value itself, or -1 if the type has no such function.
  function methodArity(t: Type, m: string): number {
    if (t.k === "param") {
      const i = sig.tparams.indexOf(t.name);
      for (const trait of asking(info, i >= 0 ? sig.bounds[i] : [], m)) {
        const f = info.fns.get(trait + "::" + m);
        if (f?.self) return f.params.length - 1;
      }
      return -1;
    }
    if (
      t.k === "array" && ofArrays(m)
    ) {
      return m === "sliced" ? 2 : m === "push" || m === "_front" ? 1 : 0;
    }
    const f = onValue(t, m);
    return f?.self ? f.params.length - 1 : -1;
  }

  // `value.m` without a call is a function: the function `m` of the
  // value's type, already holding the value it will be called on. It is
  // rewritten as `{ let r = value; fn(a, b) { r.m(a, b) } }` and checked as
  // that. Names with `%` cannot clash with the program's.
  function boundFn(
    e: Expr,
    recv: Expr,
    m: string,
    namePos: Pos,
    n: number,
    hint?: Type,
  ): Type {
    const pos = e.pos;
    const r = "%" + m;
    const params: { name: string; pos: Pos }[] = [];
    const passed: Expr[] = [];
    for (let i = 0; i < n; i++) {
      params.push({ name: "%a" + i, pos });
      passed.push({ k: "var", pos, name: "%a" + i });
    }
    // One that changes the value changes the variable it is taken from,
    // which the function shares as a closure does, or else a `var` of its
    // own; any other is given the value as it is now.
    const changing = changesOn(opened(recv.ty!), m);
    const shared = changing && recv.k === "var";
    const call: Expr = {
      k: "call",
      pos,
      callee: {
        k: "field",
        pos,
        e: {
          k: "var",
          pos: recv.pos,
          name: shared ? (recv as Expr & { k: "var" }).name : r,
        },
        name: m,
        namePos,
      },
      args: passed,
    };
    const lambda: Expr = {
      k: "lambda",
      pos,
      params,
      body: { k: "block", pos, stmts: [], tail: call },
    };
    Object.assign(e, {
      k: "block",
      stmts: shared
        ? []
        : [{ k: "let", pos, name: r, init: recv, mut: changing }],
      tail: lambda,
    });
    const t = exprInner(e, hint);
    // The function a function that changes the value is bound to changes
    // it too, when it is called.
    const to = (call as { direct?: string }).direct ?? "";
    if (CHANGING.includes(to.slice(1)) || info.fns.get(to)?.changes) {
      changed(recv, "which `" + m + "` changes", true, anew(info, to));
    }
    return t;
  }

  // `Type<A>::name` settles the type parameters of `f`, of `Type`'s
  // extension, as `Type<A>` gives them.
  function owned(f: FnSig, targs: Type[], owner: Type | undefined, pos: Pos) {
    if (owner === undefined || f.owner === undefined) return;
    const mine = subst(f.owner, bind(f.tparams, targs));
    if (!unify(mine, owner)) {
      fail(pos, "this is of " + showType(mine) + ", not " + showType(owner));
    }
  }

  // `Type::name` is of the type, and `value.name` of its value: neither is
  // found by the other's way of writing it. `call` is what is after the
  // name where it is a function.
  function ofValue(e: Expr & { k: "static" }, call = ""): never {
    return fail(
      e.namePos,
      "`" + e.name + "` belongs to a value of `" + e.tyName +
        "`, not to the type: write `x." + e.name + call + "`",
    );
  }
  // And neither is of a trait: `Shape::area` is of a value, or of a type.
  function ofTrait(e: Expr & { k: "static" }) {
    const { mod: q, tyName: name, pos } = e;
    const trait = traitMeant(info, mod, { mod: q, name, pos });
    if (trait === undefined) return;
    const of = [trait, ...refined(info, trait)]
      .find((t) => info.fns.has(t + "::" + e.name));
    if (of !== undefined) ofType(e, of + "::" + e.name);
    fail(
      e.namePos,
      "`" + name + "` is a trait: write `x." + e.name + "` of a value of it, " +
        "or `T::" + e.name + "` of a type that has it",
    );
  }
  function ofType(e: Expr & { k: "static" }, fn: string) {
    const f = info.fns.get(fn)!;
    if (!f.self) return;
    ofValue(e, f.prop ? "" : f.params.length > 1 ? "(...)" : "()");
  }

  // What `Type::name` means: a function or a variable of that type. For a
  // type parameter it is a function of one of its traits, and `self` is the
  // parameter, which is then what `Self` is in the call. `Type::(infix +)`
  // is the function `plus` of a value, written as one of the type, which is
  // how it is declared: `operator` says that `e` was that.
  function typeMember(
    e: Expr,
    operator = false,
  ): { fn?: string; global?: string; self?: Type; owner?: Type } {
    if (e.k !== "static") return {};
    if (e.head !== undefined) return { fn: e.head + "::" + e.name };
    const method = operatorMethod(e.name);
    if (method !== undefined) return typeMember({ ...e, name: method }, true);
    if (e.written !== undefined) {
      // `Type<A>::name` is `Type::name` of that `Type<A>`.
      const owner = resolveType(info, mod, sig.tparams, {
        k: "name",
        pos: e.pos,
        name: e.tyName,
        mod: e.mod,
        args: e.written,
      });
      const s = typeMember({ ...e, written: undefined }, operator);
      const f = s.fn === undefined ? undefined : info.fns.get(s.fn);
      if (f?.owner === undefined) {
        fail(e.namePos, "`" + e.name + "` is not of `" + showType(owner) + "`");
      }
      return { ...s, owner };
    }
    let head: string | undefined = undefined;
    // The type itself, where it is known: what `Self` is in a function
    // that a trait gives it.
    let self: Type | undefined = undefined;
    // What an alias stands for, whose arguments are then the type's.
    let owner: Type | undefined = undefined;
    if (e.mod === undefined && sig.tparams.includes(e.tyName)) {
      const i = sig.tparams.indexOf(e.tyName);
      for (const trait of asking(info, sig.bounds[i], e.name)) {
        if (info.fns.has(trait + "::" + e.name)) {
          if (!operator) ofType(e, trait + "::" + e.name);
          return {
            fn: trait + "::" + e.name,
            self: { k: "param", name: e.tyName },
          };
        }
      }
      fail(
        e.namePos,
        "`" + e.tyName + "` is not known to have `" + e.name +
          "`; give it a trait that does",
      );
    }
    if (e.mod === undefined && e.tyName === "Self") {
      if (selfType === undefined) {
        fail(e.pos, "`Self` only means something inside an extension");
      }
      head = typeHead(selfType);
      self = selfType;
    } else if (e.mod === undefined && INT_NAMES.includes(e.tyName)) {
      head = showType(INT_TYPES[e.tyName]);
      self = INT_TYPES[e.tyName];
    } else if (e.mod === undefined && FLOAT_NAMES.includes(e.tyName)) {
      head = "Float64";
      self = FLOAT;
    } else if (e.mod === undefined && FLOAT32_NAMES.includes(e.tyName)) {
      head = "Float32";
      self = FLOAT32;
    } else if (e.mod === undefined && vecNamed(e.tyName) !== undefined) {
      head = e.tyName;
      self = vecNamed(e.tyName);
    } else if (
      e.mod === undefined &&
      ["Bool", "Byte", "Bytes", "Array"].includes(e.tyName)
    ) {
      head = e.tyName;
    } else {
      head = standard(
        info,
        mod,
        e.mod,
        e.tyName,
        e.pos,
        (n) => isType(info, n),
      );
      const alias = info.aliases.get(head);
      if (alias !== undefined) {
        // The functions of a type are found by any of its names.
        const meant = aliasType(info, alias);
        head = typeHead(meant) ??
          fail(e.namePos, "`" + e.tyName + "` has no `" + e.name + "`");
        owner = subst(meant, bind(alias.params, alias.params.map(fresh)));
      } else if (!info.adts.has(head)) {
        ofTrait(e);
        notTrait(info, mod, e.mod, e.tyName, e.pos);
        unknownType(info, mod, e.pos, e.tyName);
      } else {
        self = {
          k: "adt",
          name: head,
          args: info.adts.get(head)!.params.map(fresh),
        };
      }
    }
    const full = head + "::" + e.name;
    if (info.globals.has(full)) return { global: full };
    const named = fnOf(info, head, e.name);
    if (named !== undefined) {
      if (!operator) ofType(e, named);
      return { fn: named, owner };
    }
    // The function of an operator that an extension of a trait gives.
    const given = inherited(info, head, e.name);
    if (given !== undefined) {
      if (!operator) ofType(e, given);
      return { fn: given, self };
    }
    if (
      !operator &&
      info.adts.get(head!)?.fields?.some((f) => f.name === e.name)
    ) {
      ofValue(e);
    }
    return fail(
      e.namePos,
      "`" + e.tyName + "` has no `" + e.name + "`" +
        (choiceOf(self, e.name) !== undefined
          ? "; the choice is `" + e.tyName + "." + e.name + "`"
          : nearStatic(head, e.name)),
    );
  }

  // The type that `e` is, if it is one written where a value is expected:
  // the name of a type, `[T]` or `[K:V]`. A name with type arguments, a
  // `T?` and a function type cannot be written there; a `typealias` of one
  // can.
  function typeWritten(e: Expr): TypeExpr | undefined {
    const pos = e.pos;
    if (e.k === "type") return e.t;
    if (e.k === "optional") {
      const inner = typeWritten(e.e);
      if (inner === undefined) fail(e.pos, NOT_OPTIONAL);
      return { k: "name", pos, name: "Option", args: [inner], std: true };
    }
    if (e.k === "array" && e.elems.length === 1) {
      const elem = typeWritten(e.elems[0]);
      if (elem === undefined) return undefined;
      return { k: "name", pos, name: "Array", args: [elem] };
    }
    if (e.k === "map" && e.entries.length === 1) {
      const key = typeWritten(e.entries[0].key);
      const value = typeWritten(e.entries[0].value);
      if (key === undefined || value === undefined) return undefined;
      return { k: "name", pos, name: "Dict", args: [key, value], std: true };
    }
    if (e.k === "ctor" && e.std && e.name === "Set") {
      const elem = e.args.length === 1 ? typeWritten(e.args[0]) : undefined;
      if (elem === undefined) return undefined;
      return { k: "name", pos, name: "Set", args: [elem], std: true };
    }
    if (e.k === "ctor" && e.std && e.name.startsWith("Tuple")) {
      // `(I64, Bytes)` is read as a tuple of two values that are types.
      const args: TypeExpr[] = [];
      for (const a of e.args) {
        const t = typeWritten(a);
        if (t === undefined) return undefined;
        args.push(t);
      }
      return { k: "name", pos, name: e.name, args, std: true };
    }
    if (e.k !== "ctor" || !e.bare || e.std) return undefined;
    const known = e.mod === undefined &&
      (sig.tparams.includes(e.name) || BUILTIN_TYPES.includes(e.name) ||
        UNSIZED[e.name] !== undefined);
    if (
      !known && !(e.mod === undefined && e.name === "Self") &&
      !isType(
        info,
        standard(info, mod, e.mod, e.name, e.pos, (n) => isType(info, n)),
      ) && traitMeant(info, mod, e) === undefined
    ) {
      return undefined;
    }
    return { k: "name", pos, name: e.name, mod: e.mod, args: [] };
  }

  // What core's functions on maps ask of the key type.
  function keyDuties(key: Type, pos: Pos) {
    duties.push({ trait: "core.Hashable", args: [], ty: key, pos });
    duties.push({ trait: "core.Equatable", args: [], ty: key, pos });
  }

  // `hint` is the type the context wants, when it has one. It only guides
  // inference; the caller still unifies the result with what it needs.
  // `drop` says that nothing wants the value. An `if`, `match` or block
  // then produces none: what its branches or its last expression would
  // have left is thrown away, and they need not agree on a type.
  const IDLE = [
    "int",
    "bool",
    "float",
    "str",
    "var",
    "callee",
    "lambda",
    "ctor",
    "record",
    "field",
    "static",
    "array",
    "map",
    "index",
    "unary",
    "binary",
  ];
  // Whether `e` is `x!` of what a call gives, or of a part of that:
  // `f()!`, `f().value!`. What was waited for is in a variable, `%a1`.
  function forced(e: Expr): boolean {
    if (e.k !== "field" || e.name !== SOME) return false;
    let from: Expr = e;
    while (from.k === "field" && from.dot !== true) from = from.e;
    if (from.k === "var") return /^%a[0-9]/.test(from.name);
    return !IDLE.includes(from.k) && !isText(from);
  }

  function expr(e: Expr, hint?: Type, drop = false): Type {
    // The value a function is called on is looked at first, to find the
    // function, and then again as its first argument.
    if (e.ty !== undefined) return e.ty;
    if (e.k === "var" && late.has(e.name)) {
      const { name } = e;
      unify(lookup(name)!.ty, ready(name, (init) => expr(init, hint)));
    }
    if (drop && e.k === "var" && e.name.startsWith("%a")) {
      // What an `await` gave, as a statement: only a Result says anything.
      const ty = exprInner(e, undefined, false);
      if (isNamed(stripped(ty), "core.Result")) fail(e.pos, UNASKED);
      replace(e, { k: "block", pos: e.pos, stmts: [], ty: UNIT });
      typed.push(e);
      return UNIT;
    }
    // An expression that only computes a value, where no value is wanted,
    // does nothing. Most often it is the second line of an expression that
    // was meant to go on, which begins with `+`, `-`, `(`, `[` or `.`.
    // `f()!` calls, and stops the program where there is no value.
    if (drop && (IDLE.includes(e.k) || isText(e)) && !forced(e)) {
      if (endsAt(silent.at(-1), e.pos)) {
        const t = e.k === "lambda" ? undefined : expr(e);
        fail(e.pos, "this value is not used; to return it, " + sayResult(t));
      }
      fail(
        e.pos,
        "this value is not used; if the next line continues it, " +
          "end this one with the operator",
      );
    }
    const before = trips.length;
    const ty = exprInner(e, hint, drop);
    let called = e;
    while (called.k === "field" && called.name === SOME) called = called.e;
    if (drop && called.k === "call" && called.direct !== undefined) {
      const on = called.args[0]?.ty ?? UNIT;
      const why = unused(info, called.direct, opened(on));
      if (why !== undefined) fail(e.pos, why);
    }
    if (drop && isNamed(stripped(ty), "core.Result")) fail(e.pos, UNASKED);
    if (trips.length > before) roundTrip(e, ty, trips.splice(before));
    else settle(e, ty);
    const first = leading.get(e);
    if (first !== undefined) {
      leading.delete(e);
      const tail: Expr = { ...e, ty };
      typed.push(tail);
      replace(e, { k: "block", pos: e.pos, stmts: first, tail });
    }
    e.ty = ty;
    typed.push(e);
    return ty;
  }

  // The choice `name` of the union `t`, if `t` is one that has it.
  function choiceOf(t: Type | undefined, name: string): CtorInfo | undefined {
    if (t === undefined) return undefined;
    const u = opened(t);
    if (u.k !== "adt") return undefined;
    const adt = info.adts.get(u.name);
    const short = adt?.aliases?.get(name) ?? name;
    return adt?.ctors.find((c) => c.short === short);
  }

  // Fails as `t`, if it is known, has no choice `name`, and says what is
  // meant if it has something like it.
  function noChoice(t: Type, name: string, pos: Pos) {
    if (t.k === "meta" || t.k === "param") return;
    const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
    const head = typeHead(t);
    const full = head === undefined ? undefined : fnOf(info, head, name);
    const shown = showType(t).replace(/<.*/, "");
    fail(
      pos,
      "`" + shown + "` has no choice `." + name + "`" +
        (info.globals.has(head + "::" + name) ||
            full !== undefined && !info.fns.get(full)!.self
          ? "; it is `" + shown + "::" + name + "`"
          : near(name, adt?.ctors.map((c) => c.short) ?? [])
            .replace("`", "`.")),
    );
  }

  // The union that is written as `e`, with new type arguments if it has
  // parameters and none are given: the `Option` of `Option.some(1)`.
  function unionWritten(e: Expr): Type | undefined {
    const written = typeWritten(e);
    if (written === undefined || written.k !== "name") return undefined;
    let t: Type;
    if (
      written.args.length === 0 && !written.std &&
      !(written.mod === undefined &&
        (written.name === "Self" || sig.tparams.includes(written.name)))
    ) {
      const full = standard(
        info,
        mod,
        written.mod,
        written.name,
        written.pos,
        (n) => isType(info, n),
      );
      const adt = info.adts.get(full);
      if (adt === undefined) return undefined;
      t = { k: "adt", name: full, args: adt.params.map(fresh) };
    } else t = opened(resolveType(info, mod, sig.tparams, written));
    if (t.k !== "adt" || info.adts.get(t.name)?.fields !== undefined) {
      return undefined;
    }
    return t;
  }

  // `Type.name(...)` makes the choice `name` of a union, and so does
  // `.name(...)` where a union that has that choice is wanted. Either
  // becomes a constructor here.
  function asChoice(e: Expr, hint: Type | undefined) {
    let target: Expr;
    let args: Expr[] = [];
    let labels: string[] | undefined = undefined;
    if (e.k === "field") target = e;
    else if (e.k === "call" && e.callee.k === "field" && !e.reads) {
      target = e.callee;
      args = e.args;
      // The fields of a choice are all named or none is.
      labels = e.labels?.filter((l) => l !== "");
    } else return;
    if (target.k !== "field") return;
    const name = target.name;
    let of: Type | undefined = undefined;
    if (target.dot) {
      if (choiceOf(hint, name) !== undefined) of = opened(hint!);
      else if (lookup("." + name) !== undefined) {
        // In the default of a field, one that is declared before it.
        replace(target, { k: "var", pos: target.pos, name: "." + name });
      } else if (lookup("self") === undefined) {
        if (f.among?.includes("." + name)) {
          fail(
            target.pos,
            "a default sees only the fields before its own, and `." + name +
              "` is not one",
          );
        }
        if (hint !== undefined && !target.below) {
          noChoice(stripped(hint), name, target.pos);
        }
        fail(
          target.pos,
          "cannot tell which type `." + name + "` is of here: " +
            (target.below
              ? "to go on with the line before, end that one with the dot; " +
                "or "
              : "") +
            "write `Type." + name + "`" +
            (name === "some"
              ? ", as in `Option.some`"
              : name === "ok" || name === "err"
              ? ", as in `Result." + name + "`"
              : ""),
        );
      }
    } else if (name !== "name") {
      of = unionWritten(target.e);
      if (of !== undefined && choiceOf(of, name) === undefined) {
        noChoice(of, name, target.namePos);
      }
    }
    if (of === undefined) return;
    const made: Expr = {
      k: "ctor",
      pos: e.pos,
      name: choiceOf(of, name)!.short,
      args,
      labels,
      of,
    };
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, made);
  }

  // What is written out where a type that can be made of it is wanted
  // becomes a call of the function of the type that makes one: `1` where
  // a `T` with `::fromIntegerLiteral` is wanted is
  // `T::fromIntegerLiteral(1)`. A number may have a sign, or be
  // arithmetic of numbers written out.
  function asLiteral(e: Expr, hint: Type | undefined) {
    if (hint === undefined) return;
    const t = opened(hint);
    if (t.k !== "adt") return;
    let name: string;
    if (numeral(e)) {
      name = floating(e) ? "fromFloatLiteral" : "fromIntegerLiteral";
    } else if (bigNumeral(e)) name = "fromBigIntLiteral";
    else if (e.k === "bool") name = "fromBoolLiteral";
    else if (e.k === "str") name = "fromBytesLiteral";
    else if (e.k === "array") name = "fromArrayLiteral";
    else if (e.k === "map") name = "fromMapLiteral";
    else if (
      e.k === "call" && e.callee.k === "var" &&
      e.callee.name === "core.stringLiteral"
    ) name = "fromTextLiteral";
    else return;
    const f = info.fns.get(t.name + "::" + name);
    if (f === undefined) return;
    const written = { ...e } as Expr;
    if (f.tparams.length > 0 && f.params.length > 0) {
      // It is of the type the function wants for `t`: `1.5` where a
      // Complex<F32> is wanted is a Float32.
      const env = bind(f.tparams, instantiate(f, e.pos));
      unify(subst(f.ret, env), t);
      expr(written, opened(subst(f.params[0], env)));
    }
    const callee: Expr = {
      k: "static",
      pos: e.pos,
      tyName: t.name,
      name,
      namePos: e.pos,
      head: t.name,
    };
    const made: Expr = { k: "call", pos: e.pos, callee, args: [written] };
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, made);
  }

  // Whether `e` is written `.name` or `.name(...)`, a choice of `whole`:
  // `e`, what a block ends in, or one way through an `if` or a `match`.
  function choiceWritten(e: Expr, whole: Type | undefined): boolean {
    placeDot(e);
    if (e.k === "block") {
      return e.tail !== undefined && choiceWritten(e.tail, whole);
    }
    if (e.k === "field" && e.dot) return choiceOf(whole, e.name) !== undefined;
    if (e.k === "call" && e.callee.k === "field" && e.callee.dot) {
      return choiceOf(whole, e.callee.name) !== undefined;
    }
    return sidesOf(e)?.some((s) => choiceWritten(s, whole)) ?? false;
  }

  // Puts what `e` comes to in `.some(...)`: `e`, which has been checked,
  // or the last expression of a block. Gives its type then.
  function inSome(e: Expr): Type {
    if (e.k === "block" && e.tail !== undefined) {
      e.ty = inSome(e.tail);
      return e.ty;
    }
    const inner = { ...e } as Expr;
    typed.push(inner);
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, {
      k: "ctor",
      pos: inner.pos,
      name: "some",
      args: [inner],
      std: true,
    });
    return expr(e);
  }

  // The Text of the Grapheme `e`, which has been looked at, in its place.
  function asText(e: Expr): Type {
    if (e.k === "block" && e.tail !== undefined) {
      e.ty = asText(e.tail);
      return e.ty;
    }
    const inner = { ...e } as Expr;
    typed.push(inner);
    const { pos } = inner;
    replace(e, { k: "field", pos, e: inner, name: "string", namePos: pos });
    return opened(expr(e));
  }

  // The type of `e`, which a number is made of: a Grapheme is its Text.
  function readable(e: Expr): Type {
    const t = expr(e);
    return isNamed(opened(t), GRAPHEME) ? asText(e) : t;
  }

  // `c ? 1 : nil`, `if c { 1 } else { nil }` and
  // `match x { 1 => 5, _ => nil }`: where one side of an `if` or a
  // `match` is `nil` as it is written, the whole is an optional, and a
  // side that is none yet is put in `.some(...)`. A side that is itself
  // such an `if` or `match` counts as a `nil`, so `a ? 1 : b ? 2 : nil`
  // is one too. Nothing else is made an optional: `c ? 1 : o` is still
  // an error. `whats` says what each side is, and `arms` has the arms of
  // a `match` on a `scrut`, each pattern of which is looked at before
  // its side. Gives the type, or nothing, with nothing looked at, if
  // this is no such `if` or `match`.
  function optional(
    sides: Expr[],
    hint: Type | undefined,
    whats: string[],
    arms?: Arm[],
    scrut?: Type,
    lean?: Type,
    seen?: Set<Expr>,
  ): Type | undefined {
    const nils = sides.map(bareNil);
    const ends = sides.map(endsNil);
    if (!ends.includes(true) || !nils.includes(false)) return undefined;
    const option = (t: Type): Type | undefined =>
      t.k === "adt" && t.name === "core.Option" ? t.args[0] : undefined;
    // The type of side `i`, of which `h` is wanted.
    const side = (i: number, h: Type | undefined): Type => {
      if (arms === undefined) return yielded(sides[i], h);
      if (seen!.has(sides[i])) return yielded(sides[i], h);
      pushScope();
      pattern(arms[i].pat, scrut!, new Set());
      guarded(arms[i]);
      const t = yielded(sides[i], h);
      scopes.pop();
      return t;
    };
    // `a?.b` is an optional even where `b` has a `nil` of its own, and is
    // nothing at all if `b` is.
    const asked = arms !== undefined && maybe(arms[0].pat);
    const want = hint === undefined ? undefined : opened(hint);
    // What is wanted of a side that is not an optional yet, and of one
    // that is.
    let base = want === undefined ? undefined : stripped(want);
    if (unhinted(want)) base = (arms ? lean : toldBy(sides)) ?? base;
    let whole = want;
    let result: Type | undefined = undefined;
    const left: Type[] = [];
    for (let i = 0; i < sides.length; i++) {
      if (nils[i]) continue;
      const b = sides[i];
      // `.some(1)`, a choice of the optional itself, is wanted as one.
      const given = ends[i] || choiceWritten(b, whole);
      const t = opened(side(i, given ? whole : base));
      // A side that does not come back is whatever the others are.
      if (t.k === "meta" && t.div === true) {
        left.push(t);
        continue;
      }
      if (result === undefined) {
        // An optional if one is wanted; or else the type of this side
        // if it has a `nil` of its own or no value, and an optional of
        // it if not.
        result = want !== undefined && option(want) !== undefined
          ? want
          : t.k === "unit" || option(t) !== undefined ||
              !asked && choiceOf(t, "nil") !== undefined
          ? t
          : { k: "adt", name: "core.Option", args: [t] };
        whole = whole ?? result;
        base = base ?? stripped(result);
      }
      // In as many `.some(...)` as it is short of.
      const deep = depth(result);
      const short = depth(t) < deep;
      let got: Type = t;
      for (let n = depth(t); n < deep; n++) got = inSome(b);
      if (!unify(got, result)) {
        fail(
          b.pos,
          whats[i] + " must be " +
            showType(short ? stripped(result) : result) + ", found " +
            showType(t),
        );
      }
    }
    for (let i = 0; i < sides.length; i++) {
      if (!nils[i]) continue;
      if (asked && result?.k === "unit") {
        arms![i].body = sides[i] = {
          k: "block",
          pos: sides[i].pos,
          stmts: [],
        };
      }
      // Beside sides that do not come back, `nil` is what is wanted.
      const t = side(i, result ?? hint);
      if (result === undefined) result = t;
      else if (!unify(t, result)) {
        fail(
          sides[i].pos,
          whats[i] + " must be " + showType(result) + ", found " +
            showType(t),
        );
      }
    }
    for (const t of left) unify(t, result!);
    return result;
  }

  // What `awaits` left of `c ? a : nil` where a side waits: each side
  // goes its own way to what follows, `a` as a `.some(a)` and `nil`
  // as itself, both marked. `a` is an optional as `optional` would have
  // it: left as it is if it is one already, where one is wanted, or
  // has a `nil` of its own, where none is. Gives the type of `a` if the
  // `.some` is taken off, and nothing if `e` is still to be checked.
  function softened(e: Expr, hint: Type | undefined): Type | undefined {
    if (e.k === "ctor" && e.declared === true) {
      // `var x? = v`: `.some(v)`, or `v` if it is an optional already, or
      // has no value or does not come back.
      e.declared = undefined;
      const arg = e.args[0];
      if (bareNil(arg)) {
        fail(
          arg.pos,
          "`nil` says nothing of what it is an optional of: declare its " +
            "type, `x:T? = nil`",
        );
      }
      const t = opened(expr(arg));
      if (depth(t) === 0 && t.k !== "meta" && t.k !== "unit") return undefined;
      replace(e, arg);
      return t;
    }
    if (e.k !== "ctor" || e.soft !== true) return undefined;
    e.soft = undefined;
    const want = hint === undefined ? undefined : opened(hint);
    if (e.name === "nil") {
      // That of `a?.f()`, which has a `()` in it, is that where `f` gives
      // nothing.
      const given = e.args;
      e.args = [];
      if (given.length > 0 && want?.k === "unit") {
        replace(e, given[0]);
        return expr(e);
      }
      // With nothing known of what is wanted, an optional's.
      if (want === undefined || want.k === "meta") {
        e.of = { k: "adt", name: "core.Option", args: [fresh()] };
      }
      return undefined;
    }
    const arg = e.args[0];
    const deep = want === undefined ? 0 : depth(want);
    const given = choiceWritten(arg, want);
    const base = want === undefined ? undefined : stripped(want);
    const t = opened(expr(arg, given ? want : base));
    // Where a `T??` is wanted, the `.some` kept puts `a` in the others.
    const keep = t.k !== "unit" && !(t.k === "meta" && t.div === true) &&
      (deep > 0 ? depth(t) < deep : choiceOf(t, "nil") === undefined);
    if (keep) return undefined;
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, arg);
    return t;
  }

  // What an `await` was written after, in a function of a type, and is to be
  // put where it stood, by the names that awaits.ts gave it: a choice
  // `.name(x)`, or what is given to a function of the type.
  const dots = new Map<string, Expr>();

  // Whether `.m(...)` is a call of something that `self` has.
  function selfHas(m: string): boolean {
    const t = lookup("self")?.ty;
    if (t === undefined) return false;
    const of = opened(t);
    if (of.k === "param") {
      const i = sig.tparams.indexOf(of.name);
      return i >= 0 &&
        sig.bounds[i].some((b) => info.fns.has(b + "::" + m));
    }
    if (of.k === "array" && ofArrays(m)) return true;
    const head = typeHead(of);
    if (head === undefined) return true;
    return fnOf(info, head, m) !== undefined ||
      inherited(info, head, m) !== undefined ||
      (of.k === "adt" &&
        (info.adts.get(of.name)?.fields?.some((f) => f.name === m) ?? false));
  }

  // `let %a1? = .name(x)`, which awaits.ts wrote: a call if `self` has a
  // `name`, and otherwise a choice, which is put where `%a1?` stands. What
  // is given to such a call, `let %a2?name = x`, is put there too.
  function settleDot(name: string, init: Expr) {
    const [, ...within] = name.split("?");
    if (within.length === 0) return;
    dots.delete(name);
    if (
      !within.some((m) => m !== "" && selfHas(m)) &&
      (init.k !== "call" || init.callee.k !== "field" ||
        init.callee.dot !== true || selfHas(init.callee.name))
    ) return;
    dots.set(name, structuredClone(init));
    become(init, { k: "block", pos: init.pos, stmts: [] });
  }

  // Puts it there if `e` is such a `%a1?` or `%a2?name`.
  function placeDot(e: Expr) {
    if (e.k !== "var" || !e.name.includes("?")) return;
    const dot = dots.get(e.name);
    if (dot !== undefined) become(e, structuredClone(dot));
  }

  // Makes `e` what `by` is.
  function become(e: Expr, by: Expr) {
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, by);
  }

  // Puts what `e`, a call of the built-in `shown`, gives by name in the order
  // of `names`, those of its parameters.
  function byName(e: Expr & { k: "call" }, shown: string, names: string[]) {
    if (e.labels === undefined) return;
    const n = names.length;
    const { pos, args: es, labels } = e;
    e.args = arranged(info, undefined, pos, shown, { names }, n, es, labels, 0);
    e.labels = undefined;
  }

  function exprInner(e: Expr, hint?: Type, drop = false): Type {
    placeDot(e);
    const plain = softened(e, hint);
    if (plain !== undefined) return plain;
    if (e.k === "ctor" && e.std && e.name === "nil" && e.of === undefined) {
      // `nil` is the choice `nil` of the union that is wanted, an optional
      // most often, and the one value of `Nil` anywhere else.
      e.of = choiceOf(hint, "nil") !== undefined
        ? opened(hint!)
        : { k: "adt", name: "core.Nil", args: [] };
    }
    asChoice(e, hint);
    asLiteral(e, hint);
    switch (e.k) {
      case "int": {
        // An integer literal is the integer that is wanted of it, and an
        // Int64 when nothing says.
        const minus = negated;
        negated = false;
        const want = hint === undefined ? INT : opened(hint);
        if (want.k === "bool") {
          // A Bool is an integer of one bit: 0 is `false` and 1 is `true`,
          // and no other integer is one.
          if ((e.text !== "0" && e.text !== "1") || (minus && e.text === "1")) {
            fail(e.pos, "integer literal is out of range for Bool");
          }
          replace(e, { k: "bool", pos: e.pos, value: e.text === "1" });
          return BOOL;
        }
        if (want.k === "sized") {
          const [low, high] = intRange(want);
          const n = minus ? -BigInt(e.text) : BigInt(e.text);
          if (n < low || n > high) {
            fail(
              e.pos,
              "integer literal is out of range for " + showType(want),
            );
          }
          return want;
        }
        if (BigInt(e.text) > INT_MAX) {
          const other = !minus && BigInt(e.text) < 2n ** 64n;
          fail(
            e.pos,
            "integer literal is out of range for Int64: " +
              (other
                ? "a UInt64 holds it, or a BigInt,"
                : "a BigInt holds it,") +
              " written with an `n` after it",
          );
        }
        return INT;
      }
      case "bool":
        return BOOL;
      case "float":
        // A float literal is the float that is wanted of it, and a
        // Float64 when nothing says.
        if (hint !== undefined && opened(hint).k === "float32") {
          if (e.bits32 === "2139095040" || e.bits32 === "-8388608") {
            fail(e.pos, "float literal is out of range for Float32");
          }
          return FLOAT32;
        }
        return FLOAT;
      case "str":
        // Where a Byte is wanted, a literal of one byte is that Byte: it
        // is kept as its number, as a Byte is.
        if (hint !== undefined && opened(hint).k === "byte") {
          if (e.value.length !== 1) {
            fail(
              e.pos,
              "this literal has " + e.value.length +
                " bytes: a `Byte` is written with one",
            );
          }
          const text = String(e.value.charCodeAt(0));
          replace(e, { k: "int", pos: e.pos, text });
          return BYTE;
        }
        return BYTES;
      case "typename":
        return BYTES;
      case "optional":
        if (typeWritten(e) === undefined) fail(e.pos, NOT_OPTIONAL);
        return fail(e.pos, NOT_VALUE);
      case "inout":
        return fail(
          e.pos,
          "`var` is given only to a parameter declared `var`",
        );
      case "caret": {
        const want = hint === undefined ? undefined : opened(hint);
        const t = opened(
          expr(
            e.e,
            want?.k === "adt" && want.name === LINK ? want.args[0] : undefined,
          ),
        );
        if (t.k === "adt" && t.name === LINK) {
          followLink(e);
          return t.args[0];
        }
        // A link to a local `var` shares it; to anything else, a new
        // `var` that holds a copy of it.
        if (e.e.k === "var" && e.e.global !== undefined) {
          const g = info.globals.get(e.e.global)!;
          if (g.mut) {
            fail(
              e.pos,
              "`" + e.e.name + "` is a top-level `var`: only a local one " +
                "has a link made to it",
            );
          }
        }
        if (e.e.k === "var" && e.e.local !== undefined) {
          const b = lookup(e.e.name);
          if (b !== undefined && b.mut) {
            f.boxed!.add(b.local);
            e.local = b.local;
          }
        }
        return { k: "adt", name: LINK, args: [t] };
      }
      case "type":
        return fail(e.pos, NOT_VALUE);
      case "var": {
        if (e.name === "_") fail(e.pos, NAMELESS);
        const b = lookup(e.name);
        if (b !== undefined) {
          share(b);
          e.local = b.local;
          if (e.name === MAYBE) {
            const chain = chains.get(b.local);
            if (chain === undefined) chains.set(b.local, { uses: [e] });
            else chain.uses.push(e);
          }
          return b.ty;
        }
        const g = variable(e);
        if (g !== undefined) {
          e.global = g;
          return useGlobal(g, e.name, e.pos).ty;
        }
        // Not a variable: a top-level function used as a value.
        let full = own(e.name);
        if (full === "core.max" || full === "core.min") {
          const want = hint === undefined ? undefined : opened(hint);
          if (want?.k === "fn" && want.params.length === 2) {
            full = ofOrder(full, want.params[1]);
          }
        }
        const f = info.fns.get(full);
        if (f === undefined && e.name === "self") noSelf(e.pos);
        if (f === undefined) {
          fail(
            e.pos,
            "unknown variable `" + e.name + "`" +
              (knownAs(e.name) || nearValue(e.name)),
          );
        }
        const targs = instantiate(f, e.pos);
        e.fn = full;
        e.targs = targs;
        return fnType(f, targs);
      }
      case "field": {
        if (e.name === SOME) {
          // `e!`, the value of an optional.
          const t = settled(expr(e.e, optionalOf(e.e, hint)));
          if (t.k === "adt" && t.name === "core.Option") {
            // `r.value!` of a Result stops with what went wrong.
            const from = e.e;
            if (from.k === "call" && from.direct === "core.Result::value") {
              const [, why] = (opened(from.args[0].ty!) as Type & { k: "adt" })
                .args.map(opened);
              if (
                why.k !== "meta" &&
                traitArgsOf("core.Textable", why) !== undefined
              ) {
                const { pos } = e;
                const reason: Expr = {
                  k: "call",
                  pos,
                  callee: { k: "var", pos, name: "core._noValue" },
                  args: [said(pos)],
                };
                const bad: Expr = {
                  k: "call",
                  pos,
                  callee: { k: "var", pos, name: "core.trap" },
                  args: [reason],
                };
                replace(e, okOr(from.args[0], bad, pos, drop));
                return exprInner(e, hint, drop);
              }
            }
            return t.args[0];
          }
          const held = fresh();
          if (!unify(t, { k: "adt", name: "core.Option", args: [held] })) {
            fail(e.namePos, notOptional(t));
          }
          return held;
        }
        // `Type.name` is the name of the type.
        if (e.name === "name") {
          const written = typeWritten(e.e);
          if (written !== undefined) {
            const of = resolveType(info, mod, sig.tparams, written);
            if (mod.name === "core") {
              Object.assign(e, { k: "typename", of, kind: true });
              return BYTES;
            }
            // Outside core it is a Text, `textOf(T.name)` of core's.
            const { pos } = e;
            const name: Expr = { k: "typename", pos, of, ty: BYTES };
            const callee: Expr = { k: "var", pos, name: "core.textOf" };
            Object.assign(e, { k: "call", callee, args: [name] });
            return exprInner(e, hint, drop);
          }
        }
        const g = variable(e);
        if (g !== undefined) {
          e.global = g;
          return useGlobal(g, e.name, e.namePos).ty;
        }
        const full = global(e);
        if (full !== undefined) {
          const f = info.fns.get(full);
          if (f === undefined) {
            fail(e.namePos, "unknown function `" + shownName(full) + "`");
          }
          const targs = instantiate(f, e.pos);
          e.fn = full;
          e.targs = targs;
          return fnType(f, targs);
        }
        unknownBase(e.e);
        lead(e, e.e, e.name, [], [], hint);
        const t = settled(expr(e.e));
        if (t.k === "adt" && isTupleName(t.name)) {
          // A member of a tuple by its name is the member at its place.
          const at = t.labels?.indexOf(e.name) ?? -1;
          if (at >= 0) e.name = "_" + at;
        }
        if (t.k === "array" && e.name === COUNT) {
          const callee: Expr = { k: "var", pos: e.namePos, name: COUNT };
          Object.assign(e, {
            k: "call",
            callee,
            args: [e.e],
            direct: "%len",
          });
          return INT;
        }
        if (isFloat(t) && FLOAT_PARTS.includes(e.name)) {
          // What a float is made of is worked out by core.tsugi.
          const callee: Expr = { k: "var", pos: e.namePos, name: e.name };
          Object.assign(e, {
            k: "call",
            callee,
            args: [e.e],
            direct: "core.float" + (t.k === "float32" ? "32" : "") +
              e.name[0].toUpperCase() + e.name.slice(1),
            targs: [],
          });
          return INT;
        }
        const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
        const n = methodArity(t, e.name);
        if (
          isProperty(t, e.name) &&
          !adt?.fields?.some((f) => f.name === e.name)
        ) {
          // A property is its function, called on the value.
          const callee: Expr = { ...e };
          Object.assign(e, { k: "call", callee, args: [], reads: true });
          return exprInner(e, hint, drop);
        }
        if (n >= 0 && !adt?.fields?.some((f) => f.name === e.name)) {
          return boundFn(e, e.e, e.name, e.namePos, n, hint);
        }
        // `x.text` was its function before 0.4.0, as `x.toText` is: "; it
        // is `toText` since 0.4.0" says "`text` is" instead of "it is".
        const now = t.k === "meta"
          ? ""
          : renamed(e.name, (m) => hasMember(t, m));
        return field(
          t,
          e.name,
          e.namePos,
          now === ""
            ? unready(t, (u) => hasMember(u, e.name))
            : "; `" + e.name + "`" + now.slice("; it".length),
        );
      }
      case "static": {
        const s = typeMember(e);
        if (s.global !== undefined) {
          const g = useGlobal(s.global, e.name, e.namePos);
          Object.assign(e, { k: "var", global: s.global });
          return g.ty;
        }
        const f = info.fns.get(s.fn!)!;
        const targs = instantiate(f, e.pos);
        if (s.self !== undefined) unify(targs[0], s.self);
        owned(f, targs, s.owner, e.namePos);
        improve();
        if (f.prop) {
          // A property of the type is its function, called.
          const callee: Expr = { k: "var", pos: e.namePos, name: e.name };
          Object.assign(e, {
            k: "call",
            callee,
            args: [],
            direct: s.fn,
            targs,
            reads: true,
          });
          return subst(f.ret, bind(f.tparams, targs));
        }
        Object.assign(e, { k: "var", fn: s.fn, targs });
        return fnType(f, targs);
      }
      case "record": {
        const named = e.std ? "core." + e.name : typeMade(e);
        // By another name, the struct is the one that name stands for, at
        // the types it gives it.
        const alias = info.aliases.get(named);
        const meant = e.written !== undefined
          // With its type arguments written, it is that type.
          ? resolveType(info, mod, sig.tparams, {
            k: "name",
            pos: e.pos,
            name: e.name,
            mod: e.mod,
            args: e.written,
          })
          : isSelf(e)
          ? selfType
          : alias === undefined
          ? undefined
          : subst(
            aliasType(info, alias),
            bind(alias.params, alias.params.map(fresh)),
          );
        const full = meant?.k === "adt" ? meant.name : named;
        const adt = info.adts.get(full);
        if (adt === undefined) {
          if (!e.std) notTrait(info, mod, e.mod, e.name, e.pos);
          unknownType(info, mod, e.pos, e.name);
        }
        const decl = adt.fields;
        if (decl === undefined) {
          fail(e.pos, "`" + e.name + "` is not a record type");
        }
        if (adt.instead !== undefined && adt.home !== mod.name) {
          fail(
            e.pos,
            "only the file that declares `" + e.name + "` gives it its " +
              "fields so, as it has a constructor for them: `" + e.name +
              "(...)`",
          );
        }
        const targs = adt.params.map(fresh);
        if (meant !== undefined) {
          unify({ k: "adt", name: full, args: targs }, meant);
        }
        wantedArgs(full, targs, hint);
        const env = bind(adt.params, targs);
        const seen: string[] = [];
        for (const [n, init] of e.fields.entries()) {
          const f = decl.find((d) => d.name === init.name);
          if (f === undefined) {
            fail(
              init.pos,
              "`" + e.name + "` has no field `" + init.name + "`" +
                near(init.name, decl.map((d) => d.name)),
            );
          }
          if (seen.includes(init.name)) {
            fail(init.pos, "field `" + init.name + "` is given twice");
          }
          seen.push(init.name);
          const what = e.std && isTupleName(full)
            ? "member `" + init.name.slice(1) + "`"
            : "field `" + init.name + "`";
          const open = opened(subst(f.ty, env));
          const empty = bareNil(init.value);
          if (open.k === "meta" && (empty || numbered(init.value))) {
            // `P(1, x)` of fields of one type is what `P(x, 1)` is, and a
            // `nil` is of what is beside it too.
            const same = e.fields.slice(n).filter((i) => {
              const d = decl.find((d) => d.name === i.name);
              return d !== undefined && opened(subst(d.ty, env)) === open;
            }).map((i) => i.value);
            const other = same.find((x) => !bareNil(x));
            const t = !empty
              ? toldBy(same)
              : other !== undefined && says(other)
              ? expr(other)
              : undefined;
            if (t !== undefined) unify(open, t);
          }
          if (init.value.k === "array" && init.value.rest) gathered = [what];
          expect(init.value, subst(f.ty, env), what, e.ways);
          gathered = undefined;
        }
        for (const f of decl) {
          if (seen.includes(f.name)) continue;
          if (f.variadic) {
            // No values were given for it.
            const value: Expr = { k: "array", pos: e.pos, elems: [] };
            expect(value, subst(f.ty, env), "field `" + f.name + "`");
            e.fields.push({ name: f.name, pos: e.pos, value });
            continue;
          }
          if (f.default === undefined) {
            fail(
              e.pos,
              "missing field `" + f.name + "` of `" + e.name + "`" +
                (e.ways ?? ""),
            );
          }
          e.fields.push({
            name: f.name,
            pos: e.pos,
            value: defaultCall(f.default, targs, e.pos),
          });
        }
        // The values are worked out in the order the fields are declared,
        // however they were written.
        const at = (i: FieldInit) => decl.findIndex((d) => d.name === i.name);
        e.fields.sort((a, b) => at(a) - at(b));
        const first: Stmt[] = [];
        const values = e.fields.map((i) => i.value);
        const names = decl.map((d) => "." + d.name);
        for (const [n, value] of values.entries()) {
          if (usedBy(value).length > 0) {
            early(values, n, names, 0, first, false);
          }
        }
        e.fields.forEach((i, n) => i.value = values[n]);
        leads(e, first);
        e.adt = full;
        return { k: "adt", name: full, args: targs };
      }
      case "call": {
        if (unsaidYet(e)) return UNIT;
        if (e.callee.k === "var" && e.callee.name === "%as") {
          // `a as T`: what the `Any` `a` holds, if it is a `T`.
          let t = opened(expr(e.args[0]));
          const trait = holds(t);
          if (trait !== undefined) {
            const [on] = e.args;
            const name = trait + "%any";
            e.args[0] = {
              k: "call",
              pos: on.pos,
              callee: { k: "var", pos: on.pos, name },
              args: [on],
            };
            t = opened(expr(e.args[0]));
          }
          const written = typeWritten(e.args[1])!;
          const of = resolveType(info, mod, sig.tparams, written);
          if (t.k !== "adt" || t.name !== ANY) {
            fail(
              e.pos,
              "`as` is asked of an `Any` or of a value of a trait, and this " +
                "is " + showType(t) + madeWide(e.args[0], of, t),
            );
          }
          const o = opened(of);
          if (o.k === "adt" && o.name === ANY) {
            fail(e.args[1].pos, "an `Any` never holds an `Any`");
          }
          if (holds(o)) {
            fail(
              e.args[1].pos,
              "`as` asks for the type of what is held, and `" + showType(o) +
                "` is a trait",
            );
          }
          Object.assign(e, { args: [e.args[0]], direct: "%as", targs: [of] });
          return { k: "adt", name: "core.Option", args: [of] };
        }
        if (e.callee.k === "var" && HOLDING.includes(e.callee.name)) {
          // What `holder` writes: see there.
          const { name } = e.callee;
          const holds = name !== "%unhold" && name !== "%table";
          const t = holds ? expr(e.args[0]) : opened(hint!);
          if (name === "%unhold") expr(e.args[0]);
          e.direct = name;
          if (name === "%equal") {
            expr(e.args[1]);
            e.targs = [t];
            return BOOL;
          }
          e.targs = name === "%table"
            ? sig.tparams.map((name) => ({ k: "param", name }))
            : [t];
          return holds ? HELD_ANY : t;
        }
        if (e.args.some((a) => a.k === "inout" && copied(a.e))) {
          copyArgs(e, drop);
          return exprInner(e, hint, drop);
        }
        if (
          e.callee.k === "field" && e.callee.name === "flip" &&
          e.args.length === 0 && opened(expr(place(e.callee.e))).k === "bool"
        ) {
          // `b.flip()` turns a Bool over where it is: `flipBit(var b)` of
          // core.tsugi, which is given the variable, element or field.
          const at = e.callee.e;
          changed(at, "which `flip` cannot turn over");
          Object.assign(e, {
            k: "call",
            callee: { k: "var", pos: e.pos, name: "core.flipBit" },
            args: [{ k: "inout", pos: at.pos, e: at }],
          });
          return exprInner(e, hint, drop);
        }
        let name = global(e.callee);
        if (name === "sequence") {
          // `sequence(first: x, next: f)` and `sequence(state: s, next: f)`
          // are two functions of core.tsugi, told apart by the name of
          // the first argument.
          const given = e.labels ?? [];
          if (
            e.args.length !== 2 ||
            (given[0] !== "first" && given[0] !== "state") ||
            (given.length > 1 && given[1] !== "next")
          ) {
            fail(e.pos, SEQUENCE);
          }
          name = given[0] === "first"
            ? "core.sequenceFirst"
            : "core.sequenceState";
          e.labels = undefined;
        }
        // `sqrt(x, precision: n)`, of a name that `sqrt` has no parameter
        // of, is `x.sqrt(precision: n)`, if the type of `x` has that.
        const at = (e.labels ?? []).findIndex((l) => l !== "");
        if (name !== undefined && at > 0) {
          const f = info.fns.get(name);
          const first = e.args[0];
          const short = name.slice(name.lastIndexOf(".") + 1);
          if (
            f !== undefined && !f.variadic &&
            !f.names?.includes(e.labels![at]) &&
            first.k !== "inout" && !literal(first) &&
            picked(opened(expr(first)), short, e.labels!, at - 1, 1)
          ) {
            const pos = e.callee.pos;
            Object.assign(e, {
              callee: { k: "field", pos, e: first, name: short, namePos: pos },
              args: e.args.slice(1),
              labels: e.labels!.slice(1),
            });
            return exprInner(e, hint, drop);
          }
        }
        // `pow` is two functions of core.tsugi as well, told apart by the
        // first argument: the one of integers, which may have a
        // `mod`, and the one of floats and complex numbers.
        // And a third, of BigInts.
        if (name === "core.pow") {
          const big = e.args.some((a) => !literal(a) && isBig(opened(expr(a))));
          if (big) name = "core.powBigInt";
          else if (integerPower(e)) name = "core.powInteger";
        }
        // `warn(x)` begins with where it is called, as `die` does:
        // `warn('door.tsugi line 42: ', x)`.
        if (
          name === "core.warn" && e.args.length > 0 &&
          !(e.labels ?? []).some((l) => l !== "")
        ) {
          e.args.unshift(located(e.pos));
        }
        // They take any number of values, and none by a name.
        const named = e.labels?.find((l) => l !== "" && l !== "x");
        if (name !== undefined && WRITERS.includes(name) && named) {
          const short = name.slice(5);
          const plain = short === "say" ? "print" : "eprint";
          fail(
            e.pos,
            "`" + short + "` has no parameter `" + named + "`: it writes " +
              "what it is given, one after another" +
              (named === "end" && (short === "say" || short === "warn")
                ? "; `" + plain + "` ends no line"
                : ""),
          );
        }
        if (
          name !== undefined && WRITERS.includes(name) && e.args.length === 0
        ) {
          fail(
            e.pos,
            "`" + name.slice(5) + "` takes 1 or more argument(s), found 0",
          );
        }
        // `say(a, b, c)` writes the texts of its values one after
        // another: it is `say(_texts(_texts(a, b), c))` of core.tsugi,
        // and so it is with `print`, `warn` and `eprint`.
        if (
          name !== undefined && WRITERS.includes(name) &&
          (e.args.length > 1 || e.args.some(spreads)) &&
          !(e.labels ?? []).some((l) => l !== "")
        ) {
          // `...xs` among them is the texts of its elements.
          e.args = e.args.map((a) =>
            !spreads(a) ? a : {
              k: "call",
              pos: a.pos,
              callee: { k: "var", pos: a.pos, name: "core._textsOf" },
              args: [{ k: "array", pos: a.pos, elems: [a], rest: true }],
            }
          );
          let all = e.args[0];
          for (const next of e.args.slice(1)) {
            all = {
              k: "call",
              pos: next.pos,
              callee: { k: "var", pos: next.pos, name: "core._texts" },
              args: [all, next],
            };
          }
          e.args = [all];
          e.labels = undefined;
        }
        // Set when the call is `Type::name(...)` on a type parameter.
        let self: Type | undefined = undefined;
        // Set when it is `Type<A>::name(...)`.
        let owner: Type | undefined = undefined;
        // 1 when the call is `value.name(...)`.
        let skip = 0;
        // The name as written, when that of the first argument was added
        // to it: `sort` of `xs.sort(by: f)`.
        let spelled: string | undefined = undefined;
        const callee = e.callee;
        if (name === undefined && callee.k === "static") {
          const s = typeMember(callee);
          name = s.fn;
          self = s.self;
          owner = s.owner;
          if (name !== undefined && info.fns.get(name)?.prop) {
            // `(T::f)(x)` calls the function that the property gives.
            if (e.grouped) name = undefined;
            else isRead(callee, info.fns.get(name)!);
          }
          // `I64::parse(s, radix: 16)` is the function `parseRadix` of the
          // type, as `x.toText(radix: 16)` is `toTextRadix` of a value.
          const n = (e.labels ?? []).findIndex((l) => l !== "");
          if (name !== undefined && n >= 0) {
            const label = e.labels![n];
            const long = name + label[0].toUpperCase() + label.slice(1);
            const f = info.fns.get(long);
            if (
              f !== undefined && !f.self && !f.prop &&
              !(n > 0 && info.fns.get(name)!.names?.includes(label))
            ) {
              spelled = name.startsWith("core.") ? name.slice(5) : name;
              name = long;
              e.labels = e.labels!.map((l, i) => i === n ? "" : l);
            }
          }
          // `Text::fromCodePoints(xs)` of a sequence is of its elements, as
          // `Text::fromCodePoints(...xs)` is.
          if (
            name === FROM_CODE_POINTS && e.args.length === 1 &&
            !spreads(e.args[0]) && !numeral(e.args[0])
          ) {
            const xs = e.args[0];
            let many = shaped(xs, SEQUENCES, INT_TYPES.U32) !== undefined;
            if (!many) {
              const t = opened(expr(xs, INT_TYPES.U32));
              const of = traitArgsOf(SEQUENCES, t);
              many = of !== undefined;
              if (many && !unify(of![0], INT_TYPES.U32)) {
                fail(
                  xs.pos,
                  "argument 1 of `Text::fromCodePoints` must be UInt32, or " +
                    "a sequence of them, found " + showType(t),
                );
              }
            }
            if (many) {
              e.args[0] = { k: "unary", pos: xs.pos, op: "spread", e: xs };
            }
          }
          // The `parse` of an integer type reads Bytes, and of a Text its
          // UTF-8.
          if (
            name !== undefined && PARSES.test(name) && e.args.length > 0 &&
            !spreads(e.args[0])
          ) {
            const of = e.args[0];
            const t = opened(expr(of));
            if (isNamed(t, STRING) || isNamed(t, GRAPHEME)) {
              e.args[0] = {
                k: "field",
                pos: of.pos,
                e: of,
                name: "bytes",
                namePos: of.pos,
              };
            }
          }
        } else if (
          name === undefined && callee.k === "field" &&
          callee.name !== SOME && variable(callee) === undefined &&
          !(e.grouped && ofProperty(callee))
        ) {
          // Unless it is a record's field holding a function, the name
          // after the dot is a function of the value's type, and the value
          // its first argument.
          // The value of a property has been looked at already.
          if (!e.reads) unknownBase(callee.e);
          lead(e, callee.e, callee.name, e.args, e.labels ?? [], hint);
          const t = settled(expr(callee.e));
          const adt = t.k === "adt" ? info.adts.get(t.name) : undefined;
          if (
            !adt?.fields?.some((f) => f.name === callee.name) &&
            !holdsFunction(t, callee.name)
          ) {
            // `xs.prefix(while: f)` is the function `prefixWhile`, if
            // the type has one: the first name given to an argument tells
            // functions of one name apart.
            const n = choosing(t, callee.name, e.labels);
            const long = n < 0
              ? e.args.length === 1 ? ordered(t, callee.name) : undefined
              : picked(t, callee.name, e.labels!, n);
            if (long !== undefined) {
              // The name has done its work, and is not a parameter's.
              spelled = callee.name;
              callee.name = long;
              e.labels = e.labels?.map((l, i) => i === n ? "" : l);
            }
            if (
              callee.name === "mapped" && t.k === "adt" &&
              t.name === "core.Set" && e.args.length === 1 &&
              givesFunction(e.args[0])
            ) {
              // `s.mapped { f }` and `s.mapped(f)` are core.tsugi's
              // `_mappedBy`; `s.mapped(v)` gives each element the value `v`.
              callee.name = "_mappedBy";
            }
            if (
              /^replaced?(All)?$/.test(callee.name) && e.args.length === 2 &&
              onValue(t, callee.name + "With") !== undefined &&
              givesFunction(e.args[1])
            ) {
              // `s.replacedAll(re) { f }`, or with `with: { f }`, is the
              // function `replacedAllWith`.
              spelled = callee.name;
              callee.name += "With";
              e.labels = undefined;
            }
            if (
              callee.name === "reduce" && e.args.length === 1 &&
              onValue(t, "reduce")?.params.length === 3 &&
              onValue(t, "_reduceFirst") !== undefined &&
              !literal(e.args[0])
            ) {
              // `xs.reduce { f }`, with nothing to start from, begins with
              // the first element: core.tsugi's `_reduceFirst`.
              spelled = "reduce";
              callee.name = "_reduceFirst";
            }
            if (callee.name === "joined" && t.k !== "param") {
              const of = traitArgsOf(SEQUENCES, t);
              if (of !== undefined && isNamed(opened(of[0]), GRAPHEME)) {
                // Graphemes joined are a Text, and none of them.
                const pos = callee.namePos;
                Object.assign(e, {
                  callee: { k: "var", pos, name: "core.graphemesJoined" },
                  args: [callee.e, ...e.args],
                  labels: e.labels && ["", ...e.labels],
                });
                return exprInner(e, hint, drop);
              }
            }
            name = method(t, callee.name, callee.namePos);
            if (ofSequences(name, "joined") && e.args.length === 0) {
              const none = nothingOf(t, callee.namePos);
              if (none !== undefined) e.args = [none];
            }
            if (isProperty(t, callee.name) && !e.reads) {
              isRead(callee, info.fns.get(name)!);
            }
            if (
              name === "Array::find" && e.args.length === 1 &&
              ["str", "int", "var", "field", "call", "index", "static"]
                .includes(e.args[0].k) &&
              !["fn", "meta"].includes(opened(expr(e.args[0])).k)
            ) {
              fail(
                e.args[0].pos,
                "`find` takes a function, as `{ $0 == x }`: what looks for " +
                  "a value is `indexOf`",
              );
            }
            skip = 1;
            e.args = [callee.e, ...e.args];
            e.callee = { k: "var", pos: callee.namePos, name: callee.name };
          }
        }
        if (
          name === "%push" && (e.args.length !== 2 || spreads(e.args[1]))
        ) {
          // `xs.push(a, b)` and `xs.push(...ys)` are core.tsugi's.
          const t = opened(expr(e.args[0]));
          changed(
            e.args[0],
            "which `push` changes",
            false,
            anew(info, "%push"),
          );
          name = method(t, "_pushAll", e.callee.pos);
          spelled = "push";
          e.callee = { k: "var", pos: e.callee.pos, name: "_pushAll" };
        }
        // core, and the eval library, may call the runtime by a bare name; and
        // `r.value!` stops by `trap` in any.
        const home = name === "core.trap" ? "core." : mod.name + ".";
        if (
          name !== undefined && name.startsWith(home) &&
          (home === "core." || mod.library) && !info.fns.has(name)
        ) {
          const short = name.slice(home.length);
          const intrinsic = INTRINSICS[short];
          if (intrinsic !== undefined) {
            args(e.pos, "`" + short + "`", e.args, intrinsic.params);
            e.direct = "%" + short;
            return short === "trap" ? diverge() : intrinsic.ret;
          }
        }
        if (name !== undefined && name.startsWith("%")) {
          // Built into Bytes and arrays; `method` has checked which.
          const short = name.slice(1);
          const n = short === "sliced"
            ? 2
            : short === "push" || short === "_front"
            ? 1
            : 0;
          if (e.args.length !== n + 1) {
            fail(
              e.pos,
              "`" + short + "` takes " + n + " argument(s), found " +
                (e.args.length - 1) +
                (short === "shift"
                  ? "; what is left without the first `n` is `[n...]`"
                  : ""),
            );
          }
          if (e.labels !== undefined) {
            const names = ["self", ...(n === 2 ? ["from", "to"] : ["x"])];
            const takes = { names: names.slice(0, n + 1) };
            e.args = arranged(
              info,
              undefined,
              e.pos,
              short,
              takes,
              n + 1,
              e.args,
              e.labels,
              1,
            );
            e.labels = undefined;
          }
          const t = opened(expr(e.args[0]));
          e.direct = name;
          if (short === "sliced") {
            expect(e.args[1], INT, "argument 1 of `sliced`");
            expect(e.args[2], INT, "argument 2 of `sliced`");
            return t;
          }
          if (t.k !== "array") {
            return fail(e.pos, "`" + short + "` needs a `[T]`");
          }
          changed(
            e.args[0],
            "which `" + short + "` changes",
            false,
            anew(info, name),
          );
          if (short === "shift") info.shifted.push(t);
          if (n === 0) return t.elem;
          expect(e.args[1], t.elem, "argument 1 of `push`");
          return UNIT;
        }
        if (name === "array") {
          const want = hint === undefined ? undefined : opened(hint);
          const elem = want?.k === "array" ? want.elem : fresh();
          const f: Type = { k: "fn", params: [INT], ret: elem };
          byName(e, "array", ["n", "f"]);
          args(e.pos, "`array`", e.args, [INT, f]);
          e.direct = name;
          return { k: "array", elem };
        }
        if (name === "die") {
          // `die(status: s, message: m)` writes where it is called, `m`
          // and a newline to standard error, and ends the program with
          // status `s`: it is
          // `exit(_die('door.tsugi line 42: ', status: s, message: m))`
          // of core.tsugi, or `_dieBytes` if `m` is Bytes or left out.
          // Either may be left out, and one value alone is the message.
          const given = e.labels ?? [];
          const n = e.args.length;
          if (n > 2) {
            fail(e.pos, "`die` takes 0 to 2 argument(s), found " + n);
          }
          const names = n === 2
            ? ["status", "message"]
            : n === 1 && given[0] === "status"
            ? ["status"]
            : n === 1
            ? ["message"]
            : [];
          if (given.some((l, i) => l !== "" && l !== names[i])) {
            fail(e.pos, DIE);
          }
          let callee = "core._dieBytes";
          names.forEach((what, i) => {
            const arg = e.args[i];
            if (what === "status") {
              expect(arg, INT_TYPES.I32, "the status of `die`");
              return;
            }
            if (oneByte(arg)) expect(arg, BYTES, "the message of `die`");
            const t = opened(expr(arg));
            if (t.k === "adt" && t.name === STRING) {
              callee = "core._die";
            } else if (!unify(t, BYTES)) {
              fail(
                arg.pos,
                "the message of `die` must be Text or Bytes, found " +
                  showType(t),
              );
            }
          });
          e.args = [{
            k: "call",
            pos: e.pos,
            callee: { k: "var", pos: e.pos, name: callee },
            args: [located(e.pos), ...e.args],
            labels: ["", ...names],
          }];
          e.labels = undefined;
          name = "exit";
        }
        if (name === "exit") {
          // Like `return`, it never comes back, so it fits anywhere.
          byName(e, "exit", ["n"]);
          args(e.pos, "`exit`", e.args, [INT]);
          e.direct = "%exit";
          return diverge();
        }
        if (name !== undefined) {
          if (name === "core.graphemesJoined") {
            // `cs.joined(separator: s)`, made this above.
            spelled = "joined";
            skip = 1;
          }
          if (
            (name === "core.max" || name === "core.min") &&
            (e.args.length > 2 || e.args.some(spreads))
          ) {
            // `max(1, 2, 3)` and `max(...xs)`.
            spelled = name.slice(5);
            name += "Of";
          }
          const f = info.fns.get(name);
          if (f === undefined) {
            const shown = shownName(name);
            fail(
              e.pos,
              "unknown function `" + shown + "`" +
                (knownAs(shown) || nearValue(shown)),
            );
          }
          const targs = instantiate(f, e.pos);
          if (self !== undefined) unify(targs[0], self);
          if (callee.k === "static") owned(f, targs, owner, callee.namePos);
          improve();
          const env = bind(f.tparams, targs);
          const params = f.params.map((t) => subst(t, env));
          // A function of a type is shown as written: `split`, `Point::origin`.
          if (name === "core.maxOf" || name === "core.minOf") {
            sharing(e.args, targs[0]);
          }
          const at = name.indexOf("::");
          const shown = spelled !== undefined
            ? spelled
            : skip === 1
            ? name.slice(at + 2)
            : name.startsWith("core.")
            ? name.slice(5)
            : name;
          e.args = arranged(
            info,
            name,
            e.pos,
            shown,
            f,
            params.length,
            e.args,
            e.labels ?? [],
            skip,
          );
          if (f.names !== undefined) e.labels = undefined;
          if (f.tparams.length > 0) {
            wantedResult(e, subst(f.ret, env), params, e.args, hint);
            if (hint !== undefined && unsaid(e.args, params)) {
              through(e.args, params, e.args);
            }
          }
          // One that an operator stands for is spoken of as the operator.
          if (ofSequences(name, "joined")) {
            // What cannot be joined is spoken of before what is put between.
            const of = f.bounds.findIndex((b) => b.includes("core.Joinable"));
            const t = of < 0 ? undefined : opened(targs[of]);
            if (t !== undefined && allKnown(t)) {
              entail("core.Joinable", [], t, e.pos);
            }
          }
          const op = callee.k === "field" && callee.namePos === callee.pos
            ? operatorOf(callee.name)
            : callee.k === "static" && callee.namePos === callee.pos &&
                callee.name.startsWith("infix")
            ? callee.name.slice("infix".length)
            : undefined;
          const text = REDUCES.test(name) && e.args.length === 3
            ? integerText(e.args[1], undefined)
            : undefined;
          if (text !== undefined && e.args[2].k === "lambda") {
            reducing = { pos: e.args[2].pos, text };
          }
          begins = REDUCES.test(name) && e.args.length === 3 &&
            startsLate(e.args[1], params);
          const first = args(
            e.pos,
            op === undefined ? "`" + shown + "`" : "operand of `" + op + "`",
            e.args,
            params,
            skip,
            f.vars,
            f.defaults && f.names,
            f.changes,
          );
          leads(e, first);
          reducing = undefined;
          if (f.changes) {
            // The `set` of a property is called by assigning to it.
            changed(
              e.args[0],
              shown.endsWith("=")
                ? "whose `" + shown.slice(0, -1) + "` cannot be assigned to"
                : "which `" + shown + "` changes",
              false,
              anew(info, name),
            );
          }
          if (name === "Array::unshift") {
            info.shifted.push({ k: "array", elem: targs[0] });
          }
          e.direct = name;
          e.targs = targs;
          const ret = subst(f.ret, env);
          if (ofSequences(name, "flatMap")) flattened(e, targs, ret);
          if (ofSequences(name, "zip")) zipped(e, targs, ret);
          if (/^core\.(max|min)(Of)?$/.test(name)) {
            const made = ofOrder(name, targs[0]);
            if (made !== name) instead(e, targs[0], made);
          }
          return ret;
        }
        // Anything else is a call through a function value.
        // A closure called where it is written has the types of what it is
        // given, but for the parameters that say theirs.
        const leant = leanings.length;
        let given: Type | undefined = undefined;
        if (
          callee.k === "lambda" && e.args.length > 0 &&
          callee.params.length === e.args.length &&
          !e.labels?.some((l) => l !== "") &&
          e.args.every((a) => a.k !== "inout" && !spreads(a))
        ) {
          const params = callee.params.map((p, i) =>
            p.ann !== undefined || p.mut ? fresh() : lent(e.args[i])
          );
          given = { k: "fn", params, ret: fresh() };
        }
        const t = opened(expr(e.callee, given));
        leanings.length = leant;
        const takes = takenBy(e.callee);
        if (e.labels?.some((l) => l !== "") && takes === undefined) {
          fail(
            e.pos,
            "only a declared function, or a closure that a `let` names, " +
              "takes arguments by name",
          );
        }
        if (takes !== undefined && t.k === "fn") {
          const shown = (e.callee as Expr & { k: "var" }).name;
          e.args = arranged(
            info,
            undefined,
            e.pos,
            shown,
            takes,
            t.params.length,
            e.args,
            e.labels ?? [],
            0,
          );
          e.labels = undefined;
        }
        if (t.k === "fn") {
          const names = takes?.defaults && takes.names;
          const what = "this function";
          leads(e, args(e.pos, what, e.args, t.params, 0, t.vars, names));
          return t.ret;
        }
        if (t.k === "meta") {
          const params = e.args.map((a) => expr(a));
          const ret = fresh();
          unify(t, { k: "fn", params, ret });
          return ret;
        }
        return fail(e.pos, "cannot call a value of type " + showType(t));
      }
      case "callee": {
        // `$` is the function it is written in: the closure, or else the
        // declared function, at the types it was itself called with.
        if (selves.length > 0) return selves[selves.length - 1];
        const targs = sig.tparams.map((name): Type => ({ k: "param", name }));
        Object.assign(e, { k: "var", name: f.short, fn: f.name, targs });
        return fnType(sig, targs);
      }
      case "lambda": {
        readyAll();
        // Start from the expected type, if any, so that the body can already
        // rely on parameter types that only the context knows.
        const want = hint === undefined ? undefined : opened(hint);
        // A closure that names no parameters has `$0`, `$1`... for as many
        // as its body uses, and as many more as are wanted of it here.
        if (
          e.implicit && e.params.length === 0 && want !== undefined &&
          want.k !== "fn" && want.k !== "meta"
        ) {
          fail(
            e.pos,
            "braces make a function, and " + showType(want) + " is wanted " +
              "here: call it, `{ ... }()`, to have what it returns",
          );
        }
        if (e.implicit && want !== undefined && want.k === "fn") {
          for (let n = e.params.length; n < want.params.length; n++) {
            e.params.push({ name: "$" + n, pos: e.pos });
          }
        }
        const known = want !== undefined && want.k === "fn" &&
            want.params.length === e.params.length
          ? want
          : undefined;
        // One of several values where one of a tuple of as many is wanted is
        // refused where it is given. Until then they are the tuple's, so that
        // it is that which is said, and not that the body is of no type.
        const only = want?.k === "fn" && want.params.length === 1
          ? opened(want.params[0])
          : undefined;
        const n = e.params.length;
        const parts = n > 1 && only?.k === "adt" &&
            only.name === "core.Tuple" + n
          ? only.args
          : undefined;
        const params = e.params.map((p, i) => {
          if (p.ann !== undefined) {
            return resolveType(info, mod, sig.tparams, p.ann);
          }
          if (parts !== undefined) return parts[i];
          // An unwritten parameter is `var` where one is wanted.
          if (known?.vars?.[i] === true) p.mut = true;
          return known === undefined ? fresh() : known.params[i];
        });
        const ret = e.ret !== undefined
          ? resolveType(info, mod, sig.tparams, e.ret)
          : known === undefined
          ? fresh()
          : known.ret;
        const made: Type = { k: "fn", params, ret, vars: varsOf(e.params) };
        capturing.push(new Map());
        selves.push(made);
        rets.push(ret);
        // One declared in a body with no result is given `()` where its
        // name is.
        const says = e.name === undefined || e.ret === undefined ||
          e.ret.pos !== e.pos;
        silent.push(says ? undefined : e.body);
        loops.push([]);
        broken.push([]);
        pushScope();
        // A function declared in a body knows its own name.
        if (e.name !== undefined) {
          e.nameLocal = declare(e.name, made, e.pos);
          const b = scopes[scopes.length - 1].vars.get(e.name)!;
          b.own = true;
          b.takes = takesOf(e);
        }
        const seen: string[] = [];
        for (let i = 0; i < e.params.length; i++) {
          const p = e.params[i];
          if (p.name !== "_" && seen.includes(p.name)) {
            fail(p.pos, "parameter `" + p.name + "` is defined twice");
          }
          seen.push(p.name);
          p.local = declare(p.place ?? p.name, params[i], p.pos, p.mut);
          if (i === 0 && reducing !== undefined && reducing.pos === e.pos) {
            const b = scopes[scopes.length - 1].vars.get(p.name)!;
            b.start = reducing.text;
          }
          // A `var` parameter is the caller's variable, in its box.
          if (p.mut) f.boxed!.add(p.local);
        }
        // A function that returns nothing may end in any expression.
        expr(e.body, ret, opened(ret).k === "unit");
        const of = e.name?.split("%default.")[1];
        expect(
          e.body,
          ret,
          of === undefined ? "function body" : "the default of `" + of + "`",
        );
        saidHere();
        scopes.pop();
        rets.pop();
        silent.pop();
        loops.pop();
        broken.pop();
        e.captures = [...capturing.pop()!.values()];
        if (
          f.self && f.params[0].mut &&
          e.captures.some((c) => c.local === f.params[0].local)
        ) f.lendsSelf = true;
        selves.pop();
        e.id = lambdaCount++;
        return made;
      }
      case "ctor": {
        if (e.bare && e.of === undefined && !e.std) typeAlone(e);
        lastNamed(e);
        if (e.of === undefined && !e.std) plainly(e);
        // `Self(x)` is wanted to be a `Self`, type arguments and all.
        if (isSelf(e)) hint = selfType;
        // The type arguments that are written are as many as it has.
        const given = e.written === undefined || e.std || e.of !== undefined
          ? undefined
          : resolveType(info, mod, sig.tparams, {
            k: "name",
            pos: e.pos,
            name: e.name,
            mod: e.mod,
            args: e.written,
          });
        // A constructor of the type makes one: `Complex(arg: t, abs: r)`.
        const maker = makerOf(e);
        if (maker !== undefined) return makes(e, maker, hint, drop);
        const shape = shapeOf(e);
        if (shape !== undefined) {
          // `Shape(x)`: `x`, of whatever type of the trait, as a `Shape`.
          const t = given ?? shape;
          if (e.args.length !== 1 || e.labels !== undefined || e.bare) {
            fail(
              e.pos,
              "`" + e.name + "` is a trait: `" + e.name +
                "(x)` makes a value " +
                "of it of any `x` that has it",
            );
          }
          expect(e.args[0], t, "argument 1 of `" + e.name + "`");
          // What is said of it is said of where `Shape` is written.
          const { pos } = e;
          replace(e, e.args[0]);
          e.pos = pos;
          return t;
        }
        if (ofNumeric(e)) {
          // And of any number, `N(n)`: the work of `numberOf` in core.tsugi.
          // A float is made of an `F64` too.
          const want: Type = { k: "param", name: e.name };
          const [n] = e.args;
          const t = expr(n, INT);
          const float = opened(t).k === FLOAT.k &&
            sig.bounds[sig.tparams.indexOf(e.name)]
              .includes("core.FloatingPoint");
          const callee: Expr = float
            ? {
              k: "static",
              pos: e.pos,
              tyName: e.name,
              name: "fromF64",
              namePos: e.pos,
            }
            : { k: "var", pos: e.pos, name: "core.numberOf" };
          Object.assign(e, { k: "call", callee, args: e.args });
          if (!float && !unify(t, INT)) {
            fail(
              n.pos,
              "`" + want.name + "(n)` is of an Int64, found " + showType(t) +
                (opened(t).k === "sized" ? "; `I64(...)` makes one" : ""),
            );
          }
          unify(exprInner(e, want, drop), want);
          return want;
        }
        // Only a type that is made of one value takes one with no name
        // before others that have theirs: `BigFloat(x, precision: 64)`.
        const number = e.mod !== undefined || e.std || e.of !== undefined
          ? undefined
          : e.name === "Byte"
          ? BYTE
          : INT_TYPES[e.name] ??
            (FLOAT_NAMES.includes(e.name)
              ? FLOAT
              : FLOAT32_NAMES.includes(e.name)
              ? FLOAT32
              : vecNamed(e.name));
        if (e.labels !== undefined && number !== undefined) {
          // `I64(hex: s)` is `I64::fromHex(s)` where there is one, as it is
          // of any type. An integer has no names otherwise.
          const head = showType(number);
          const from = e.labels[0] === "" ? "" : fromOf(e.labels[0]);
          if (from !== "" && info.fns.has(head + "::" + from)) {
            return exprInner(fromNamed(e, from), hint, drop);
          }
          if (!isFloat(number) && number.k !== "vec") {
            fail(
              e.pos,
              noMaker(e.name) +
                (e.labels.includes("radix")
                  ? "; `" + e.name + "::parse(s, radix: r)` reads a Text in " +
                    "base `r`"
                  : ""),
            );
          }
        }
        if (
          e.labels?.[0] === "" &&
          (e.labels[1] === "" || madeOf(e) === undefined)
        ) {
          fail(
            e.pos,
            "name every field of `" + e.name + "` or none" +
              alsoFrom(e.name, makersNamed(e)),
          );
        }
        const vec = e.mod === undefined ? vecNamed(e.name) : undefined;
        if (vec?.k === "vec") {
          // `VI32x4(a, b, c, d)` is a vector of its lanes, as a tuple is of
          // its members, and `VI32x4(repeating: x)` one of `x` in each.
          const lane = vecLane(vec.shape);
          const what = "`" + e.name + "`";
          if (e.labels !== undefined) {
            if (
              e.labels.length !== 1 || e.labels[0] !== "repeating" ||
              e.args.length !== 1
            ) {
              fail(
                e.pos,
                what + " takes its lanes, or `repeating:` and the one " +
                  "that is in every lane",
              );
            }
            e.labels = undefined;
            expect(e.args[0], lane, "argument 1 of " + what);
          } else {
            args(
              e.pos,
              what,
              e.args,
              Array(vecCount(vec.shape)).fill(lane),
            );
          }
          e.conv = e.name;
          return vec;
        }
        // F64(n) converts an integer and F64(text) reads a number, the way
        // C's strtod does; I64(x) drops the fraction of a float.
        const single = FLOAT32_NAMES.includes(e.name);
        if (e.mod === undefined && (single || FLOAT_NAMES.includes(e.name))) {
          const made = single ? FLOAT32 : FLOAT;
          // F64(sign: s, exponent: e, significand: m) is s * m * 2^e,
          // the work of `compose` in core.tsugi; by position too.
          const labels = e.labels;
          if (labels !== undefined || e.args.length === 3) {
            if (labels !== undefined && labels.length < e.args.length) {
              fail(e.pos, "name every part of `" + e.name + "` or none");
            }
            if (e.args.length !== 3) {
              fail(
                e.pos,
                "`" + e.name +
                  "` takes `sign`, `exponent` and `significand`",
              );
            }
            if (labels !== undefined) {
              for (let i = 0; i < 3; i++) {
                if (!FLOAT_PARTS.includes(labels[i])) {
                  fail(
                    e.pos,
                    "`" + e.name + "` has no `" + labels[i] + "`",
                  );
                }
                if (labels.indexOf(labels[i]) < i) {
                  fail(e.pos, "`" + labels[i] + "` is given twice");
                }
              }
              // They are worked out in the order declared.
              e.args = FLOAT_PARTS.map((p) => e.args[labels.indexOf(p)]);
              e.labels = undefined;
            }
            args(e.pos, "`" + e.name + "`", e.args, [INT, INT, INT]);
            e.conv = showType(made);
            return made;
          }
          if (e.args.length !== 1) {
            fail(e.pos, "`" + e.name + "` takes 1 or 3 arguments");
          }
          let t = settled(readable(e.args[0]));
          if (t.k === "meta") {
            fail(e.args[0].pos, "cannot infer the type of this argument");
          }
          if (t.k === "adt" && t.name === STRING) {
            // A Text is read as its bytes are: `F64(x.toText())`.
            const of = e.args[0];
            e.args[0] = {
              k: "field",
              pos: of.pos,
              e: of,
              name: "bytes",
              namePos: of.pos,
            };
            t = opened(expr(e.args[0]));
          }
          // The other float converts as well: to the nearest Float32, or
          // to the same number as a Float64. One of the type is itself.
          if (t.k === made.k) {
            replace(e, { ...e.args[0], pos: e.pos });
            return made;
          }
          if (!isInteger(t) && !isBytes(t) && !isFloat(t)) {
            // Any other number says what it is as a float: `F64(x)` is
            // `x.f64`, and `F32(x)` is `x.f32`, or that of its `f64`.
            const read = [single ? "f32" : "f64", "f64"].find((p) =>
              isFloat(property(e.args[0], t, p))
            );
            if (read !== undefined) {
              e.args[0] = reading(e.args[0], read);
              return exprInner(e, hint, drop);
            }
            fail(
              e.args[0].pos,
              "argument 1 of `" + e.name + "` must be a number, Bytes or " +
                "Text, found " + showType(t),
            );
          }
          e.conv = showType(made);
          return made;
        }
        if (
          e.mod === undefined &&
          (INT_NAMES.includes(e.name) || e.name === "Byte")
        ) {
          // An integer of any type, or a byte, or a float without its
          // fraction; a Byte only of an integer.
          const made = e.name === "Byte" ? BYTE : INT_TYPES[e.name];
          if (e.args.length !== 1) {
            args(e.pos, "`" + e.name + "`", e.args, [INT]);
          }
          if (made.k === "byte" && e.args[0].k === "str") {
            // `Byte('a')`: the Byte that a literal of one byte is.
            expect(e.args[0], BYTE, "argument 1 of `Byte`");
            replace(e, { ...e.args[0], pos: e.pos });
            return BYTE;
          }
          const t = settled(
            made.k === "byte" ? expr(e.args[0]) : readable(e.args[0]),
          );
          if (t.k === "meta") {
            fail(e.args[0].pos, "cannot infer the type of this argument");
          }
          if (t.k === "byte" && made.k === "byte") {
            replace(e, { ...e.args[0], pos: e.pos });
            return BYTE;
          }
          if (isBig(t) && made.k === "byte") {
            e.args[0] = made1("I64", e.args[0]);
            return exprInner(e, hint, drop);
          }
          if (isBig(t)) {
            // `I64(x)` of a BigInt is the work of `integerOfBig` in
            // core.tsugi.
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name: "core.integerOfBig" },
              args: e.args,
            });
            unify(exprInner(e, made, drop), made);
            return made;
          }
          if ((isTextual(t) || t.k === "bool") && made.k !== "byte") {
            // `I64(text)` is the integer that the text is, the work of
            // `integerOfText` in core.tsugi; `I64(b)` of a Bool is 0 or 1,
            // the work of `integerOfBit`.
            const name = t.k === "bool"
              ? "core.integerOfBit"
              : "core.integerOfText";
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name },
              args: e.args,
            });
            unify(exprInner(e, made, drop), made);
            return made;
          }
          const fits = made.k === "byte"
            ? isInteger(t)
            : isInteger(t) || isFloat(t) || t.k === "byte";
          if (!fits && made.k !== "byte" && hasWhole(e.args[0], t)) {
            // Any other number is its `whole`, without its fraction.
            e.args[0] = reading(e.args[0], "whole");
            return exprInner(e, hint, drop);
          }
          if (!fits) {
            fail(
              e.args[0].pos,
              "argument 1 of `" + e.name + "` must be " +
                (made.k === "byte"
                  ? "an integer"
                  : "a number, a Byte, a Bool, Bytes or Text") +
                ", found " + showType(t),
            );
          }
          e.conv = showType(made);
          return made;
        }
        if (
          e.mod === undefined && e.labels === undefined &&
          e.args.length === 1 && e.of === undefined && !e.std &&
          (e.name === "Bool" ||
            (e.name === "Bit" && !isType(info, bare(mod, "Bit"))))
        ) {
          // `Bool(n)` is `false` of 0 and `true` of 1, and no other
          // integer is one: the work of `bitOf` in core.tsugi. `Bit` is
          // the same type by its other name.
          // One written out is known here: `Bool(2)` does not compile.
          const t = opened(
            expr(e.args[0], e.args[0].k === "int" ? BOOL : undefined),
          );
          if (t.k === "bool") {
            // It is where `Bool(...)` was written.
            replace(e, { ...e.args[0], pos: e.pos });
            return BOOL;
          }
          if (isBig(t)) {
            e.args[0] = made1("I64", e.args[0]);
            return exprInner(e, hint, drop);
          }
          if (!isInteger(t)) {
            fail(
              e.args[0].pos,
              "argument 1 of `" + e.name + "` must be an integer, found " +
                showType(t),
            );
          }
          Object.assign(e, {
            k: "call",
            callee: { k: "var", pos: e.pos, name: "core.bitOf" },
            args: e.args,
          });
          return exprInner(e, hint, drop);
        }
        if (e.std && e.name.startsWith("Tuple")) {
          // A tuple is a struct of core's, its members the fields `_0`,
          // `_1` and so on. The names it was written with stay with its
          // type, for `.name` to find.
          const labels = e.labels;
          const fields = e.args.map((a, n): FieldInit => ({
            name: "_" + n,
            pos: a.pos,
            value: a,
          }));
          Object.assign(e, { k: "record", fields, labels: undefined });
          const t = exprInner(e, hint, drop);
          return t.k === "adt" && labels !== undefined ? { ...t, labels } : t;
        }
        if (e.std && e.name === "Set") return setMade(e, hint);
        // A choice is of the union it was written with or wanted as; the
        // ones `try` and `if let` make are the standard ones.
        if (e.std && e.of === undefined) {
          const adt = info.adts.get(STD_CHOICES[e.name])!;
          e.of = { k: "adt", name: adt.name, args: adt.params.map(fresh) };
        }
        const c = choiceOf(e.of, e.name);
        if (c === undefined) {
          // The name of a struct makes one: `Point(1, 2)` gives its fields
          // in the order declared, `Point(y: 2, x: 1)` by name in any
          // order, and a field left out takes its default.
          // The module's own type of that name, or else core's.
          const named = typeMade(e);
          const alias = info.aliases.get(named);
          const meant = alias === undefined
            ? undefined
            : aliasType(info, alias);
          const made = meant?.k === "adt" ? meant.name : named;
          const decl = info.adts.get(made)?.fields;
          // `Type(name: x)` is `Type::fromName(x)` when the type has that
          // function and no field `name`: `Bytes(base64: s)` is
          // `Bytes::fromBase64(s)`. The arguments after the first keep
          // their names: `Complex(abs: r, arg: t)` is
          // `Complex::fromAbs(r, arg: t)`.
          const label = e.args.length >= 1 ? e.labels?.[0] ?? "" : "";
          if (label !== "" && !decl?.some((f) => f.name === label)) {
            const builtin = e.mod === undefined &&
              ["Bool", "Byte", "Bytes", "Array"].includes(e.name);
            const head = builtin ? e.name : made;
            const from = fromOf(label);
            if (info.fns.has(head + "::" + from)) {
              return exprInner(fromNamed(e, from), hint, drop);
            }
            if (builtin) {
              const filled = e.name === "Array" ||
                e.name === "Bytes" && label === "repeating";
              fail(
                e.pos,
                filled
                  ? "no constructor of `" + e.name + "` takes this: " +
                    "`array(n) { i in ... }` makes one of `n` elements"
                  : noMaker(e.name) + alsoFrom(e.name, fromsOf(head)),
              );
            }
          }
          if (
            made === ANY && e.labels === undefined && e.args.length === 1
          ) {
            // `Any(x)` holds `x` with its type; of an `Any`, it is that.
            const t = expr(e.args[0]);
            const o = opened(t);
            if (o.k === "adt" && o.name === ANY) {
              replace(e, e.args[0]);
              return t;
            }
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name: "%any" },
              args: e.args,
              direct: "%any",
              targs: [t],
            });
            return { k: "adt", name: ANY, args: [] };
          }
          if (
            made === "core.Text" && e.labels === undefined &&
            e.args.length === 1
          ) {
            // `String(x)` is the text of `x`, the work of `stringOf` in
            // core.tsugi; or, of a sequence of graphemes, all of them
            // joined, the work of `stringFrom`.
            const of = traitArgsOf("core.Sequence", opened(expr(e.args[0])));
            const element = of === undefined ? undefined : opened(of[0]);
            const joins = element?.k === "adt" &&
              element.name === "core.Grapheme";
            const name = joins ? "core.stringFrom" : "core.stringOf";
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name },
              args: e.args,
            });
            return exprInner(e, hint, drop);
          }
          if (
            made === GRAPHEME && e.labels === undefined &&
            e.args.length === 1
          ) {
            // `Grapheme("a")`: the one that a literal is.
            const t: Type = { k: "adt", name: GRAPHEME, args: [] };
            expect(e.args[0], t, "argument 1 of `Grapheme`");
            replace(e, e.args[0]);
            return t;
          }
          if (
            made === "core.BigInt" && e.labels === undefined &&
            e.args.length === 1
          ) {
            // `BigInt(x)` is an integer of any type as a BigInt, or a
            // float without its fraction: the work of `bigIntOf` and of
            // `bigIntOfFloat` in core.tsugi.
            const t = opened(readable(e.args[0]));
            const read = t.k === "float32"
              ? made1("F64", e.args[0])
              : hasWhole(e.args[0], t)
              ? reading(e.args[0], "whole")
              : undefined;
            if (read !== undefined) {
              e.args[0] = read;
              return exprInner(e, hint, drop);
            }
            const name = isBig(t)
              ? "core.bigIntOfBig"
              : isTextual(t)
              ? OF_TEXT[made]
              : t.k === FLOAT.k
              ? "core.bigIntOfFloat"
              : ofIntegers(e.args[0])
              ? "core.bigIntOf"
              : undefined;
            if (name === undefined) {
              fail(
                e.args[0].pos,
                "argument 1 of `BigInt` must be a number, Bytes or Text, " +
                  "found " + showType(t),
              );
            }
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name },
              args: e.args,
            });
            return exprInner(e, hint, drop);
          }
          if (
            (made === "core.Complex" || made === "core.GaussianInt") &&
            e.labels === undefined && e.args.length === 1 &&
            !numeral(e.args[0]) && isTextual(opened(readable(e.args[0])))
          ) {
            // `Complex(text)` is the number that `(1.0+2.0.i)` is, and
            // `GaussianInt(text)` the one that `(1+2.i)` is: the work of
            // `complexOfText`, `complex32OfText` and `gaussianOfText` in
            // core.tsugi. The parts are of the type that is wanted, or
            // else Float64 and Int64, as a number written out is.
            const want = madeOf(e)!;
            if (e.written === undefined) wantedArgs(made, want.args, hint);
            const of = opened(want.args[0]);
            const part = of.k === "meta" ? undefined : of;
            if (
              made === "core.Complex" && part?.k === "adt" &&
              info.fns.has(part.name + "::fromText")
            ) {
              // Parts of any other type, which reads each from its text.
              const texts: Expr = {
                k: "call",
                pos: e.pos,
                callee: { k: "var", pos: e.pos, name: "core.complexTexts" },
                args: e.args,
              };
              const parts = partsMade(texts, made, BYTES, part);
              replace(e, { ...parts, pos: e.pos });
              const t = exprInner(e, want, drop);
              unify(t, want);
              return want;
            }
            const name = part?.k === "float32"
              ? "core.complex32OfText"
              : OF_TEXT[made];
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name },
              args: e.args,
            });
            const pos = e.pos;
            const t = exprInner(e, hint, drop);
            if (t.k === "adt" && part === undefined) {
              if (opened(t.args[0]).k === "meta") unify(t.args[0], INT);
            } else if (!unify(t, want)) {
              fail(pos, "no `" + showType(want) + "` is read from text");
            }
            return t;
          }
          if (made === "core.BigInt" && decl?.length === 0) {
            // One of a JavaScript engine's has no fields to give: it is
            // the host's to make.
            fail(e.pos, "a `BigInt` is made of a number: `BigInt(x)`");
          }
          if (made === "core.JSValue" && e.args.length === 0) {
            fail(e.pos, "a `JSValue` is made of a value: `JSValue(x)`");
          }
          if (made === "core.JSPromise") {
            fail(e.pos, "a `JSPromise` is the engine's to make");
          }
          if (made === "core.RegExp") {
            // `RegExp(source, switches)` is `source` compiled, or why it
            // cannot be: the work of `regexpOf` in core.tsugi.
            if (
              e.labels !== undefined ||
              (e.args.length !== 1 && e.args.length !== 2)
            ) {
              fail(e.pos, "`RegExp` takes a source, and switches if any");
            }
            const switches: Expr = { k: "str", pos: e.pos, value: "" };
            Object.assign(e, {
              k: "call",
              callee: { k: "var", pos: e.pos, name: "core.regexpOf" },
              args: e.args.length === 2 ? e.args : [e.args[0], switches],
            });
            return exprInner(e, hint, drop);
          }
          if (
            (made === "core.Set" || made === "core.Dict") &&
            e.labels === undefined && e.args.length > 0
          ) return setMade(e, hint, made === "core.Set" ? "Set" : "Dict");
          const type = madeOf(e);
          if (type !== undefined) {
            if (e.written === undefined) {
              wantedArgs(type.name, type.args, hint);
            }
            const value = converted(e, type);
            if (value !== undefined) {
              // The value itself has been looked at, and is not again.
              const known = value.ty;
              replace(e, { ...value, pos: e.pos });
              if (known !== undefined) {
                unify(known, type);
                return type;
              }
              // What a function gives is what it returns, a `T?` as often
              // as a `T`.
              const f = value.k === "call" && value.callee.k === "static"
                ? info.fns.get(type.name + "::" + value.callee.name)
                : undefined;
              const gives = f === undefined ? type : givenAs(f.ret, type);
              const got = exprInner(e, gives ?? hint, drop);
              if (gives !== undefined && !unify(got, gives)) {
                fail(
                  e.pos,
                  "this is of " + showType(got) + ", not " + showType(gives),
                );
              }
              return got;
            }
            if (e.labels !== undefined) {
              fail(
                e.pos,
                "name every field of `" + e.name + "` or none" +
                  alsoFrom(e.name, makersNamed(e)),
              );
            }
          }
          const instead = info.adts.get(made)?.instead;
          if (decl !== undefined && instead !== undefined) {
            // It takes the place of the fields, in the order declared too.
            if ((e.labels?.length ?? e.args.length) < e.args.length) {
              fail(e.pos, "name every field of `" + e.name + "` or none");
            }
            return makes(e, instead, hint, drop);
          }
          if (decl !== undefined) {
            hidden(e, made, decl);
            // A variadic field, the last, takes the values with no name
            // that are left when the others have theirs.
            const last = decl[decl.length - 1];
            const rest = last?.variadic === true;
            const labels = e.labels;
            const own = labels?.length ??
              (rest ? decl.length - 1 : decl.length);
            // Its constructors are named where the fields do not fit.
            const froms = [...makersNamed(e), ...fromsOf(made)];
            const ways = alsoFrom(e.name, froms);
            if (e.args.length > own && !rest) {
              fail(
                e.pos,
                labels !== undefined
                  ? "name every field of `" + e.name + "` or none"
                  : "`" + e.name + "` has " + decl.length +
                    " field(s), found " + e.args.length + ways,
              );
            }
            const fields = e.args.slice(0, own).map((a, n): FieldInit => ({
              name: labels === undefined ? decl[n].name : labels[n],
              pos: a.pos,
              value: a,
            }));
            const tail = e.args.slice(own);
            if (tail.length > 0) {
              const pos = tail[0].pos;
              fields.push({
                name: last.name,
                pos,
                value: { k: "array", pos, elems: tail, rest: true },
              });
            }
            Object.assign(e, { k: "record", fields, ways });
            return exprInner(e, hint, drop);
          }
          if (e.written !== undefined) {
            fail(
              e.pos,
              "only a struct is made by the name of its type, and `" + e.name +
                "` is not one",
            );
          }
          notTrait(info, mod, e.mod, e.name, e.pos);
          const ways = waysToMake(e);
          if (ways.length > 0) {
            fail(
              e.pos,
              "no constructor of `" + e.name + "` takes this: it has " +
                ways.map((w) => "`" + w + "`").join(", "),
            );
          }
          const head = headMade(e);
          if (
            typeWritten({ ...e, bare: true }) !== undefined &&
            (head === undefined || !info.adts.has(head))
          ) {
            // A type that no call makes: `Array`, `Unit`, a `T`.
            const how = howMade(e, e.name);
            fail(
              e.pos,
              "`" + e.name + "` has no constructor" +
                (how === undefined || how.includes("(...)") ? "" : ": " + how),
            );
          }
          if (typeWritten({ ...e, bare: true }) !== undefined) {
            // A union, which one of its choices makes.
            const reads = ["core.JSON", "core.SION"].includes(head ?? "") &&
              e.labels === undefined && e.args.length === 1 &&
              isTextual(opened(expr(e.args[0])));
            const how = reads
              ? "`" + e.name + "::parse(...)` reads one"
              : howMade(e, e.name);
            if (how !== undefined) {
              fail(e.pos, "`" + e.name + "` has no constructor: " + how);
            }
          }
          if (Object.hasOwn(TYPES_KNOWN_AS, e.name)) {
            unknownType(info, mod, e.pos, e.name);
          }
          fail(
            e.pos,
            "unknown constructor `" + e.name + "`" +
              (nearType(info, mod, e.name) ||
                ": a choice of a union is written with a dot"),
          );
        }
        const shown = "." + e.name;
        if (e.labels !== undefined && e.labels.length < e.args.length) {
          fail(e.pos, "name every field of `" + shown + "` or none");
        }
        const adt = info.adts.get(c.adt)!;
        const of = opened(e.of!);
        const targs = of.k === "adt" ? of.args : [];
        // Not for what `try` makes, which is no one's to get wrong.
        if (!e.std) wantedArgs(c.adt, targs, hint);
        const env = bind(adt.params, targs);
        const fields = c.fields.map((t) => subst(t, env));
        if (c.names !== undefined) {
          // Named fields are put in the order declared, and those left out
          // take their defaults.
          // Without names they are given in that order, from the first.
          if (e.labels === undefined && e.args.length > c.names.length) {
            fail(
              e.pos,
              "`" + shown + "` has " + c.names.length + " field(s), found " +
                e.args.length,
            );
          }
          const given = e.labels ?? c.names.slice(0, e.args.length);
          for (const name of given) {
            if (!c.names.includes(name)) {
              fail(
                e.pos,
                "`" + shown + "` has no field `" + name + "`" +
                  near(name, c.names),
              );
            }
          }
          const ordered: Expr[] = [];
          for (const [n, name] of c.names.entries()) {
            const at = given.indexOf(name);
            if (at !== given.lastIndexOf(name)) {
              fail(e.pos, "field `" + name + "` is given twice");
            }
            if (at >= 0) ordered.push(e.args[at]);
            else if (c.defaults![n] !== undefined) {
              ordered.push(defaultCall(c.defaults![n]!, targs, e.pos));
            } else {
              fail(e.pos, "missing field `" + name + "` of `" + shown + "`");
            }
          }
          e.args = ordered;
          e.labels = undefined;
        } else if (e.labels !== undefined) {
          fail(e.pos, "the fields of `" + shown + "` have no names");
        }
        leads(
          e,
          args(
            e.pos,
            "`" + shown + "`",
            e.args,
            fields,
            0,
            undefined,
            c.defaults && c.names,
          ),
        );
        e.adt = c.adt;
        e.ctor = c.name;
        return { k: "adt", name: c.adt, args: targs };
      }
      case "array": {
        const want = hint === undefined ? undefined : opened(hint);
        const elem = want !== undefined && want.k === "array"
          ? want.elem
          : fresh();
        const told = gathered;
        gathered = undefined;
        if (e.elems.some(spreads)) return spreading(e, elem, hint, drop, told);
        together(e.elems, elem, (n) => element(told, n));
        return { k: "array", elem };
      }
      case "map": {
        const want = hint === undefined ? undefined : opened(hint);
        if (
          e.entries.length === 0 && want?.k === "adt" &&
          want.name === "core.Set"
        ) {
          // `[:]` where a set is wanted is the empty one.
          replace(e, {
            k: "ctor",
            pos: e.pos,
            name: "Set",
            args: [],
            std: true,
          });
          return exprInner(e, hint, drop);
        }
        const known = want !== undefined && want.k === "adt" &&
          want.name === "core.Dict";
        const key = known ? want.args[0] : fresh();
        const value = known ? want.args[1] : fresh();
        const whole: Type = { k: "adt", name: "core.Dict", args: [key, value] };
        // Keys that are written out, which do nothing when made: the map
        // is made of its keys and its values at once, which come in the
        // order written.
        const written = e.entries.length > 0 &&
          e.entries.every((entry) => writtenKey(entry.key));
        // Where nothing says what the values are, they say it together.
        const apart = opened(value).k === "meta" &&
          !e.entries.some((x) => spreads(x.key));
        if (apart && opened(key).k === "meta") {
          const t = toldBy(e.entries.map((x) => x.key));
          if (t !== undefined) unify(key, t);
        }
        for (const entry of e.entries) {
          if (spreads(entry.key)) {
            expect(entry.key.e, whole, "what is spread into a map");
            continue;
          }
          expect(entry.key, key, "map key");
          if (!apart) expect(entry.value, value, "map value");
        }
        if (apart) {
          together(e.entries.map((x) => x.value), value, () => "map value");
        }
        keyDuties(key, e.pos);
        const pos = e.pos;
        if (written) {
          const keys: Expr = {
            k: "array",
            pos,
            elems: e.entries.map((entry) => entry.key),
          };
          const values: Expr = {
            k: "array",
            pos,
            elems: e.entries.map((entry) => entry.value),
          };
          replace(e, {
            k: "call",
            pos,
            callee: std(pos, "mapOf"),
            args: [keys, values],
          });
          return exprInner(e, whole);
        }
        // An empty map, given each entry: `{ var %v = mapNew(); mapSet(var
        // %v, k, v); ... %v }`.
        const m = "%v" + copies++;
        const stmts: Stmt[] = [{
          k: "let",
          pos,
          name: m,
          init: {
            k: "call",
            pos,
            callee: std(pos, "mapNew"),
            args: [],
          },
          mut: true,
        }];
        for (const entry of e.entries) {
          if (spreads(entry.key)) {
            stmts.push({
              k: "expr",
              pos: entry.key.pos,
              e: {
                k: "call",
                pos: entry.key.pos,
                callee: std(pos, "mapSetAll"),
                args: [
                  { k: "inout", pos, e: { k: "var", pos, name: m } },
                  entry.key.e,
                ],
              },
              semi: true,
            });
            continue;
          }
          stmts.push({
            k: "expr",
            pos: entry.key.pos,
            e: mapSetCall(
              entry.key.pos,
              { k: "var", pos, name: m },
              entry.key,
              entry.value,
            ),
            semi: true,
          });
        }
        const made: Expr = {
          k: "block",
          pos,
          stmts,
          tail: { k: "var", pos, name: m },
        };
        replace(e, made);
        const t = exprInner(e, whole);
        // What is said of an empty one later is said of its keys too.
        unify(t, whole);
        return t;
      }
      case "index": {
        const on = settled(expr(e.e));
        if (on.k === "adt" && on.name === STRING) {
          // `s[n]` is a grapheme and `s[a ..< b]` a Text: the work of
          // `stringAt` and `stringSlice` in core.tsugi.
          const at = opened(expr(e.i, INT));
          const ranged = at.k === "adt" && at.name === RANGE;
          if (!unify(ranged ? at.args[0] : at, INT)) {
            fail(
              e.i.pos,
              "the place in a Text must be Int64 or a Range of it, " +
                "found " + showType(at),
            );
          }
          const name = ranged ? "stringSlice" : "stringAt";
          const args = [e.e, e.i];
          Object.assign(e, {
            k: "call",
            callee: { k: "var", pos: e.pos, name },
            args,
            direct: "core." + name,
            targs: [],
          });
          return ranged ? on : { k: "adt", name: "core.Grapheme", args: [] };
        }
        const sub = subscriptOf(on, e.i, e.pos);
        if (sub !== undefined) {
          // A subscript is its function, called on the value.
          const callee: Expr = {
            k: "field",
            pos: e.pos,
            e: e.e,
            name: sub,
            namePos: e.pos,
          };
          Object.assign(e, { k: "call", callee, args: [e.i], reads: true });
          return exprInner(e, hint, drop);
        }
        noSubscript(on, e.e.pos);
        const t = container(e.e, "indexed value");
        if (t.k === "adt") {
          // A map may not have the key, so what comes back is a `V?`.
          expect(e.i, t.args[0], "map key");
          keyDuties(t.args[0], e.pos);
          return { k: "adt", name: "core.Option", args: [t.args[1]] };
        }
        const at = opened(expr(e.i, INT));
        if (at.k === "adt" && at.name === RANGE) {
          // `xs[a ..< b]` is the elements at those places: the work of
          // `arraySlice` and `bytesSlice` in core.tsugi.
          overSlice(e.i, at);
          const name = t.k === "array" ? "arraySlice" : "bytesSlice";
          const f = info.fns.get("core." + name)!;
          const targs = instantiate(f, e.pos);
          if (t.k === "array") unify(targs[0], t.elem);
          const args = [e.e, e.i];
          Object.assign(e, {
            k: "call",
            callee: { k: "var", pos: e.pos, name },
            args,
            direct: "core." + name,
            targs,
          });
          return t;
        }
        if (!unify(at, INT)) {
          fail(
            e.i.pos,
            "index must be Int64 or a Range of it, found " + showType(at),
          );
        }
        if (e.i.k === "var" && e.i.name.startsWith("%to")) {
          // The first use of it counts it from the start.
          const { name, local } = e.i;
          if (!placed.has(local!)) {
            placed.add(local!);
            const init = begun.get(name)!;
            const made = { ...init };
            typed.push(made);
            replace(init, fromEnd(made, e.e));
          }
        }
        return t.k === "array" ? t.elem : BYTE;
      }
      case "unary":
        if (e.op === SPREAD) {
          fail(
            e.pos,
            "`...` spreads into an array, a map, a set or a parameter " +
              "declared `xs: T...`: a range here is `(...x)`",
          );
        }
        if (ONE_SIDED[e.op] !== undefined) {
          return range(e, ONE_SIDED[e.op], [e.e], hint);
        }
        if (e.op === "-" || e.op === "+") {
          if (
            e.op === "-" && e.e.k === "int" && BigInt(e.e.text) === 1n << 63n &&
            (hint === undefined || opened(hint).k !== "sized")
          ) {
            // The least Int64 is one more than any has before its `-`:
            // it is `-9223372036854775807 - 1`.
            const most: Expr = { k: "int", pos: e.pos, text: String(INT_MAX) };
            replace(e, {
              k: "binary",
              pos: e.pos,
              op: "-",
              l: { k: "unary", pos: e.pos, op: "-", e: most },
              r: { k: "int", pos: e.pos, text: "1" },
            });
            return exprInner(e, hint, drop);
          }
          // `-128` fits an Int8 though `128` does not.
          negated = e.op === "-" && e.e.k === "int";
          const t = settled(expr(e.e, hint));
          negated = false;
          // `-v` of a vector of integers traps as `-x` of its lanes does.
          const own = t.k === "vec" && t.shape[0] === "i" && e.op === "-";
          if (t.k === "adt" || t.k === "param" || own) {
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: e.e,
              name: UNARY_OPS[e.op],
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [] });
            return exprInner(e, hint, drop);
          }
          // With nothing else to go on, a number is an Int.
          if (t.k === "meta") unify(t, INT);
          else if (!isInteger(t) && !isFloat(t) && t.k !== "vec") {
            fail(
              e.e.pos,
              "operand of `" + e.op + "` must be a number, found " +
                showType(t),
            );
          }
          if (e.op === "-" && t.k === "sized" && !t.signed) {
            fail(e.pos, "there is no negative " + showType(t));
          }
          return opened(t);
        }
        if (e.op === "~") {
          const t = opened(expr(e.e, hint));
          if (t.k === "sized") return t;
          if (t.k === "vec") {
            if (t.shape[0] === "f") {
              fail(e.pos, "`~` is not defined for " + showType(t));
            }
            return t;
          }
          if (
            isBig(t) || t.k === "bool" ||
            t.k === "param" && ofBits(t, e.op, e.pos)
          ) {
            // `~x` of a BigInt is `x.bitNot()`, and so it is of a Bool and
            // of a type parameter that has bits.
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: e.e,
              name: "bitNot",
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [] });
            return exprInner(e, hint, drop);
          }
          if (!unify(t, INT)) {
            fail(
              e.e.pos,
              "operand of `~` must be an integer, found " + showType(t),
            );
          }
          return INT;
        }
        if (e.op !== "!") {
          // A declared operator: `√x` is `T::prefix√(x)`, and `x°` is
          // `T::postfix°(x)`, of `x`'s type `T`.
          const after = e.op.startsWith("x");
          const name = after ? "postfix" + e.op.slice(1) : "prefix" + e.op;
          const t = opened(expr(e.e));
          const callee = operatorFn([t], name, e.pos);
          if (callee === undefined) {
            fail(
              e.pos,
              "`" + (after ? e.op.slice(1) : e.op) + "` is not defined for " +
                showType(t),
            );
          }
          Object.assign(e, { k: "call", callee, args: [e.e] });
          return exprInner(e, hint, drop);
        }
        expect(e.e, BOOL, "operand of `!`");
        return BOOL;
      case "binary": {
        const what = "operand of `" + e.op + "`";
        if (!BUILTIN_INFIX.includes(e.op)) {
          // A declared operator: `a ± b` is `T::infix±(a, b)`, of the type
          // `T` of `a` if it has that, and otherwise of `b`'s.
          // A number written out beside a number takes its type, as
          // with `+`: `a ** 2` of a UInt8 `a`. Beside a value of a type
          // that has `fromReal` it is made one of that type, if the
          // operator is of two of them and not of the number as it is:
          // `x ** 2` of a BigInt.
          if (numeral(e.l) !== numeral(e.r)) {
            const left = numeral(e.l);
            const t = settled(expr(left ? e.r : e.l));
            const plain = floating(left ? e.l : e.r) ? FLOAT : INT;
            const name = "infix" + e.op;
            if (
              t.k === "adt" && info.fns.has(t.name + "::fromReal") &&
              operatorFn(left ? [plain, t] : [t, plain], name, e.pos, true) ===
                undefined &&
              operatorFn([t, t], name, e.pos, true) !== undefined
            ) {
              fitsReal(left ? e.l : e.r, undefined, t, what);
              promote(e);
            }
          } else if (!numeral(e.l)) lift(e, what, "infix" + e.op);
          const [lt, rt] = e.op === "<|" || e.op === "|>"
            ? merging(e.l, e.r, hint)
            : numeral(e.l) && !numeral(e.r)
            ? ((r) => [opened(expr(e.l, numberOr(r))), r])(opened(expr(e.r)))
            : ((l) => [
              l,
              settled(expr(e.r, numeral(e.r) ? numberOr(l) : undefined)),
            ])(settled(expr(e.l)));
          const callee = operatorFn([lt, rt], "infix" + e.op, e.pos);
          if (callee === undefined) {
            fail(
              e.pos,
              "`" + e.op + "` is not defined for " + showType(lt) + " and " +
                showType(rt),
            );
          }
          Object.assign(e, { k: "call", callee, args: [e.l, e.r] });
          return exprInner(e, hint, drop);
        }
        if (e.op === "&&" || e.op === "||") {
          expect(e.l, BOOL, what);
          expect(e.r, BOOL, what);
          return BOOL;
        }
        if (e.op === "..<" || e.op === "...") {
          const name = e.op === "..." ? "rangeThrough" : "rangeUpTo";
          return range(e, name, [e.l, e.r], hint);
        }
        if (e.op === "==" || e.op === "!=") {
          promote(e, true);
          lift(e, what);
          const nil = bareNil(e.l) || bareNil(e.r);
          const l = sides(e.l, e.r, what);
          if (nil && isNamed(opened(l), "core.Option")) {
            // Whether there is a value, which asks nothing of its type.
            e.op = e.op === "==" ? "===" : "!==";
            return BOOL;
          }
          duties.push({
            trait: "core.Equatable",
            args: [],
            ty: l,
            pos: e.pos,
          });
          return BOOL;
        }
        if (e.op === "===" || e.op === "!==") {
          // Identical: the same number, bit for bit, or the same object.
          // It asks nothing of the type.
          sides(e.l, e.r, what);
          return BOOL;
        }
        if (["<", "<=", ">", ">="].includes(e.op)) {
          // Any type with an `Comparable` impl. If neither operand says which type
          // that is, they are Ints.
          promote(e, true);
          const l = sides(e.l, e.r, what);
          if (settled(l).k === "meta") unify(l, INT);
          duties.push({
            trait: "core.Comparable",
            args: [],
            ty: l,
            pos: e.pos,
          });
          return BOOL;
        }
        if (BIG_OPS[e.op] !== undefined) {
          // Of a BigInt, `a & b` is `a.bitAnd(b)` and so on, a number
          // written beside it made a BigInt first; `a << n` is
          // `a.shiftLeft(n)`, with `n` an Int64.
          const shift = e.op === "<<" || e.op === ">>";
          // A `.name` may be a field, if nothing beside it says otherwise.
          const alone = !bitNumeral(e.l) &&
            (!literal(e.l) || shift || literal(e.r));
          let lt = alone ? aimed(e.l, hint) : undefined;
          if (lt?.k === "vec") {
            // Of a vector of integers, `v << n` is `v.shiftLeft(n)`: each
            // lane shifted as its number is, by `n` of the lanes' type.
            if (lt.shape[0] === "f") {
              fail(e.pos, "`" + e.op + "` is not defined for " + showType(lt));
            }
            if (shift) {
              const callee: Expr = {
                k: "field",
                pos: e.pos,
                e: e.l,
                name: BIG_OPS[e.op],
                namePos: e.pos,
              };
              Object.assign(e, { k: "call", callee, args: [e.r] });
              return exprInner(e, hint, drop);
            }
          }
          // And of a type parameter that has bits, a `T:BinaryInteger`.
          const bounded = lt?.k === "param" && ofBits(lt, e.op, e.pos);
          const rt = shift || isBig(lt) || literalBeside(e.r, e.l) ||
              bitNumeral(e.r)
            ? undefined
            : aimed(e.r, lt ?? hint);
          if (isBig(rt)) lt = leaning(lt, rt);
          // And of a Bool, the integer of one bit, with a 0 or a 1
          // written beside it the bit that it is. It has no shifts.
          const bit = !shift && (lt?.k === "bool" || rt?.k === "bool");
          if (isBig(lt) || isBig(rt) || bit || bounded) {
            const made = (x: Expr) => {
              if (bit) {
                if (literal(x)) expect(x, BOOL, what);
                return x;
              }
              return !shift && !bounded && numeral(x) ? fromReal(x, BIG) : x;
            };
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: made(e.l),
              name: BIG_OPS[e.op],
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [made(e.r)] });
            return exprInner(e, hint, drop);
          }
        }
        if (BITWISE.includes(e.op)) {
          const named = SET_OPS[e.op];
          const t = named === undefined || bitNumeral(e.l)
            ? undefined
            : opened(expr(e.l));
          if (t !== undefined && (t.k === "adt" || t.k === "param")) {
            if (isMap(t) && e.op === "|" && !onValue(t, named)?.self) {
              fail(
                e.pos,
                "`|` is not defined for " + showType(t) +
                  ": `a <| b` merges two maps, and `a |> b` keeps the " +
                  "values of `a`",
              );
            }
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: e.l,
              name: named,
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [e.r] });
            return exprInner(e, hint, drop);
          }
          // The bits of an integer; a shift is by the amount modulo the
          // number of them.
          const wanted = hint !== undefined && opened(hint).k === "sized"
            ? hint
            : undefined;
          const beside = literal(e.l) && !literalBeside(e.r, e.l) &&
              !bitNumeral(e.r) || bitNumeral(e.l) && !bitNumeral(e.r);
          let left = opened(expr(beside ? e.r : e.l, wanted));
          if (left.k === "meta" && !beside && !bitNumeral(e.r)) {
            // One that leans to a number written out: `$0 | $1`.
            const right = opened(expr(e.r));
            if (right.k === "sized" && !SHIFTS.includes(e.op)) {
              unify(left, right);
              left = right;
            }
          }
          // Any integer is shifted by an Int64, as by one of its own type:
          // `1 << n` is then of the type it is to be of.
          const counted = SHIFTS.includes(e.op);
          if (counted && beside && wanted !== undefined && left.k === "int") {
            left = opened(wanted);
          }
          if (left.k === "sized") {
            expect(e.l, left, what);
            if (!counted || opened(expr(e.r, left)).k !== "int") {
              expect(e.r, left, what);
            }
            return left;
          }
          if (left.k === "vec") {
            // Each lane of a vector of integers is shifted by the same
            // count, of the lanes' type.
            if (left.shape[0] === "f") {
              fail(
                e.pos,
                "`" + e.op + "` is not defined for " + showType(left),
              );
            }
            const shifts = e.op === "&<<" || e.op === "&>>";
            expect(e.l, left, what);
            expect(e.r, shifts ? vecLane(left.shape) : left, what);
            return left;
          }
          expect(e.l, INT, what);
          expect(e.r, INT, what);
          return INT;
        }
        if (e.op === "++") {
          // On a type that has `concat`, a Text, `a ++ b` is
          // `a.concat(b)`.
          const lean = unhinted(hint) ? joinedTo(e.l, e.r) : undefined;
          const on = settled(expr(e.l, lean ?? hint));
          if (
            on.k !== "array" && on.k !== "meta" &&
            onValue(on, "concat")?.self
          ) {
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: e.l,
              name: "concat",
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [e.r] });
            return exprInner(e, hint, drop);
          }
          const t = sequence(e.l, what, hint);
          expect(e.r, t, what);
          return t;
        }
        const arith = ARITH_OPS[e.op];
        if (arith !== undefined) {
          // On a struct, a union or a type parameter, `a + b` is
          // `a.plus(b)`. A number on the other side of a type that has
          // `fromReal` is made one of it first: `1.0 + z` is
          // `Complex::fromReal(1.0).plus(z)`. So is a value of any other
          // type that `fromReal` takes, as a BigRat beside a
          // `Complex<BigRat>`.
          // If neither side says its type, as in `.re * .re`, the left one
          // is worked out first, as it would be for numbers.
          let lt = !literal(e.l)
            ? aimed(e.l, hint)
            : literal(e.r) && !numeral(e.l)
            ? opened(expr(e.l, numberHint(hint)))
            : undefined;
          // And on a Bool, which is an integer of one bit with its
          // arithmetic in core.tsugi.
          const own = (t: Type | undefined) =>
            t !== undefined &&
            (t.k === "adt" || t.k === "param" || t.k === "bool" ||
              (t.k === "vec" && !vecNative(e.op, t.shape)));
          if (lt?.k === "vec" && lt.shape[0] === "f" && e.op.startsWith("&")) {
            fail(e.pos, "`" + e.op + "` is not defined for " + showType(lt));
          }
          let rt: Type | undefined = undefined;
          if (!literalBeside(e.r, e.l)) rt = aimed(e.r, lt ?? hint);
          // A `.name` that is what `self` has, and no choice of the other's,
          // is of its type: `.z + r`, `r * .z`.
          const mine = (x: Expr, other: Type | undefined) => {
            if (!ofSelf(x) || mayChoose(x, other)) return undefined;
            const t = opened(expr(x));
            return own(t) || own(other) ? t : undefined;
          };
          lt ??= mine(e.l, rt);
          rt ??= mine(e.r, lt);
          lt = leaning(lt, rt);
          rt = leaning(rt, lt);
          if (
            lt?.k === "meta" && rt?.k === "meta" &&
            hint !== undefined && isBig(opened(hint)) &&
            settled(lt).k === "meta" && settled(rt).k === "meta"
          ) {
            // Nothing is known of either but that a BigInt is wanted:
            // `$(n - 1n) + $(n - 2n)`.
            unify(lt, hint);
            unify(rt, hint);
            lt = opened(lt);
            rt = lt;
          }
          const big = lt !== undefined && isBig(lt);
          // A BigInt before a value of another such type is the number, and
          // so is what the `fromReal` of the one on the right takes.
          const left = own(lt) &&
            !(big && rt?.k === "adt" && !isBig(rt) &&
              info.fns.has(rt.name + "::fromReal")) &&
            !(rt !== undefined && realOf(rt, lt!));
          if (left || own(rt)) {
            const t = left ? lt! : rt!;
            const other = left ? e.r : e.l;
            const ot = left ? rt : lt;
            // Beside a BigInt only a number written out is: one in a
            // variable takes `BigInt(n)`.
            const number = ot === undefined || isBig(t)
              ? numeral(other)
              : isInteger(opened(ot)) || isFloat(opened(ot)) ||
                isBig(opened(ot)) || realOf(t, opened(ot));
            let promoted = other;
            if (
              number && t.k === "adt" && info.fns.has(t.name + "::fromReal")
            ) {
              fitsReal(other, ot, t, what);
              promoted = fromReal(other, t);
            }
            // A number written out before a Bool is the bit that it is.
            if (t.k === "bool" && !left && literal(e.l)) {
              expect(e.l, BOOL, what);
            }
            const [l, r] = left ? [e.l, promoted] : [promoted, e.r];
            const callee: Expr = {
              k: "field",
              pos: e.pos,
              e: l,
              name: arith,
              namePos: e.pos,
            };
            Object.assign(e, { k: "call", callee, args: [r] });
            return exprInner(e, hint, drop);
          }
        }
        // Arithmetic works on two Ints or two Floats; the two are
        // never mixed, and never converted behind the programmer's back.
        // A float literal takes its type from what is wanted, and failing
        // that from the other operand.
        const wanted = numberHint(hint);
        let l: Type;
        if (
          wanted === undefined && literal(e.l) && !literalBeside(e.r, e.l)
        ) {
          l = settled(expr(e.r));
          if (isFloat(l) || l.k === "sized") {
            expect(e.l, l, what);
            return integral(e, l);
          }
          const r = l;
          l = opened(expr(e.l));
          if (!unify(r, l)) {
            fail(
              e.r.pos,
              what + " must be " + showType(l) + ", found " + showType(r) +
                hinted(e.r, l, r),
            );
          }
          return l;
        }
        l = opened(expr(e.l, wanted));
        if (numeral(e.r)) l = settled(l);
        if (l.k === "meta") {
          // The left operand does not say which: the right one decides, and
          // if it cannot either, they are Ints.
          let r = opened(expr(e.r));
          if (r.k === "meta") {
            // One that leans to a type makes the other of it.
            settled(l);
            r = settled(r);
            if (r.k === "meta") {
              unify(r, l);
              r = opened(r);
            }
          }
          if (!isFloat(r) && r.k !== "sized" && !unify(r, INT)) {
            fail(e.r.pos, what + " must be a number, found " + showType(r));
          }
          unify(l, r);
          l = opened(l);
        } else {
          if (!isInteger(l) && !isFloat(l) && l.k !== "vec") {
            fail(
              e.l.pos,
              what + " must be a number, found " + showType(l) +
                (e.op === "+" ? joins(l) : ""),
            );
          }
          expect(e.r, l, what, otherFloat(e.l, expr(e.r, l), l));
        }
        return integral(e, l);
      }
      case "if": {
        // One written `cond ? a : b` is where its `?` is, after the
        // condition, and its errors say so.
        const ternary = e.pos.line > e.cond.pos.line ||
          (e.pos.line === e.cond.pos.line && e.pos.col > e.cond.pos.col);
        expect(e.cond, BOOL, ternary ? "what is before `?`" : "`if` condition");
        // Without an `else` there is no value to give when the condition
        // fails, so there is none at all.
        if (drop || e.else === undefined) {
          if (!drop && hint?.k !== "unit") valued(e.pos, e.then);
          expr(e.then, undefined, true);
          if (e.else !== undefined) expr(e.else, undefined, true);
          return UNIT;
        }
        const made = optional(
          [e.then, e.else],
          hint,
          ternary
            ? ["what is before `:`", "what is after `:`"]
            : ["`if` branch", "`else` branch"],
        );
        if (made !== undefined) return made;
        const lean = unhinted(hint) ? toldBy([e.then, e.else]) : undefined;
        const then = yielded(e.then, lean ?? hint);
        return beside(
          e.then,
          then,
          e.else,
          ternary ? "what is after `:`" : "`else` branch",
          hint,
          ternary ? "what is before `:`" : "`if` branch",
        );
      }
      case "match": {
        const lean = orElse(e.arms) ? optionalOf(e.scrut, hint) : undefined;
        const holds = e.arms[0]?.pat;
        if (
          holds?.k === "bool" && holds.pos.line === e.scrut.pos.line &&
          holds.pos.col === e.scrut.pos.col
        ) {
          // What comes before the first `let` of `if c, let x = y { }`.
          expect(e.scrut, BOOL, "a condition");
        }
        const scrut = expr(e.scrut, lean);
        if (e.arms.length === 0) fail(e.pos, "`match` has no arms");
        if (drop && maybe(e.arms[0].pat) && bareNil(e.arms[1].body)) {
          // `a?.f()` as a statement: without a value there is nothing to do.
          const pos = e.pos;
          e.arms[1].body = { k: "block", pos, stmts: [] };
        }
        // Beside a `nil` that is written out, the other arms are put in
        // `.some(...)`.
        const sides = drop ? undefined : sidesOf(e);
        const what = orElse(e.arms) ? "what is after `??`" : "`match` arm";
        // An arm that says what the numbers before it are is looked at first.
        const seen = new Set<Expr>();
        const told = drop || e.quiet || !unhinted(hint)
          ? undefined
          : toldBy(e.arms.map((arm) => arm.body), (n) => {
            const { pat, body } = e.arms[n];
            pushScope();
            pattern(pat, scrut, new Set());
            guarded(e.arms[n]);
            const t = expr(body);
            scopes.pop();
            seen.add(body);
            return t;
          });
        let result: Type | undefined = sides === undefined
          ? undefined
          : optional(
            sides,
            hint,
            sides.map(() => what),
            e.arms,
            scrut,
            told,
            seen,
          );
        const done: Expr[] = [];
        const dones: Type[] = [];
        for (const arm of result === undefined ? e.arms : []) {
          pushScope();
          if (!seen.has(arm.body)) {
            always = e.arms.length === 1 && !arm.own;
            pattern(arm.pat, scrut, new Set());
            always = false;
            guarded(arm);
          }
          if (drop || e.quiet) {
            if (!drop && hint?.k !== "unit") valued(e.pos, arm.body);
            // An arm that is a bare expression is put in a block, which
            // can throw its value away.
            if (opened(expr(arm.body, undefined, true)).k !== "unit") {
              const body = arm.body;
              arm.body = {
                k: "block",
                pos: body.pos,
                stmts: [{ k: "expr", pos: body.pos, e: body, semi: true }],
                ty: UNIT,
              };
            }
            result = UNIT;
          } else {
            const [t, found] = result === undefined
              ? [yielded(arm.body, told ?? hint), undefined]
              : besides(done, dones, result, arm.body, what, hint);
            done.push(arm.body);
            dones.push(found ?? t);
            result = t;
          }
          scopes.pop();
        }
        const t = opened(scrut);
        if (t.k === "unit") {
          fail(e.scrut.pos, "cannot match on a value of type " + showType(t));
        }
        exhaustive(e.pos, e.arms, t);
        const p = e.arms[0].pat;
        if (e.arms.length === 2 && !e.arms[0].own) asks(p, t);
        if (maybe(p)) {
          const bound = (p as Pattern & { k: "ctor" }).args[0];
          const local = (bound as Pattern & { k: "bind" }).local!;
          inPlace(e, local, result!);
        }
        return result!;
      }
      case "fits": {
        const t = expr(e.e);
        pattern(e.pat, t, new Set());
        if (opened(t).k === "unit") {
          fail(e.e.pos, "cannot match on a value of type ()");
        }
        asks(e.pat, t);
        return BOOL;
      }
      case "block": {
        pushScope();
        const here = { stmts: e.stmts, at: 0 };
        blocks.push(here);
        for (const [n, s] of e.stmts.entries()) {
          here.at = n;
          if (s.k === "let" && s.ahead) {
            // A function that one before it calls.
            const t = expr(s.init);
            s.local = declare(s.name, t, s.pos);
            const b = scopes[scopes.length - 1].vars.get(s.name)!;
            b.takes = takesOf(s.init);
            b.ahead = true;
            f.boxed!.add(s.local);
          } else if (s.k === "let" && s.fills) {
            const { pos, name } = s;
            const { local, ty } = scopes[scopes.length - 1].vars.get(name)!;
            naming(s.init, name);
            unify(expr(s.init), ty);
            const target: Expr = { k: "var", pos, name, local, ty };
            const value = s.init;
            const put: Expr = { k: "assign", pos, target, value, ty: UNIT };
            typed.push(target, put);
            e.stmts[n] = { k: "expr", pos, e: put, semi: true };
          } else if (s.k === "let" && s.global !== undefined) {
            // A top-level variable made after an `await`: its value is
            // checked as an initializer is, and is ready from here on.
            const g = info.globals.get(s.global)!;
            naming(s.init, s.name);
            const [t, found] = toward(s.init, g.ty);
            if (!unify(t, g.ty)) {
              fail(
                s.init.pos,
                "`" + s.name + "` is declared " + showType(g.ty) +
                  " but initialized with " + showType(found) +
                  hinted(s.init, g.ty, found),
              );
            }
            g.ready = true;
          } else if (s.k === "let" && s.late) {
            s.local = declare(s.name, fresh(), s.pos);
            late.set(s.name, s.init);
            if (!s.name.startsWith("%at")) begun.set(s.name, s.init);
          } else if (s.k === "let") {
            // A closure that is the value of a variable can call itself
            // by the variable's name, where that names nothing else: it
            // is given the name, as a function declared in a body has
            // its own.
            if (s.arity === undefined && !taken(s.name)) {
              naming(s.init, s.name);
            }
            settleDot(s.name, s.init);
            if (s.to !== undefined) eachTo(s.to, s.init);
            const takes = s.mut ? undefined : takesOf(s.init);
            // What it is declared to be is what is wanted of its value.
            const [t, found] = s.ann === undefined
              ? [expr(s.init), undefined]
              : toward(s.init, resolveType(info, mod, sig.tparams, s.ann));
            if (s.ann === undefined && s.name !== "_") gives(info, s.init);
            if (s.arity !== undefined) {
              const want: Type = {
                k: "adt",
                name: "core.Tuple" + s.arity,
                args: Array.from({ length: s.arity }, fresh),
              };
              if (!unify(t, want)) {
                fail(
                  s.init.pos,
                  "expected a tuple of " + s.arity + " members, found " +
                    showType(t),
                );
              }
            }
            // The declared type is the variable's, with the names it
            // gives the members of a tuple.
            let declared = t;
            if (s.ann !== undefined) {
              const want = resolveType(info, mod, sig.tparams, s.ann);
              declared = want;
              if (!unify(t, want)) {
                fail(
                  s.init.pos,
                  (s.arity !== undefined
                    ? "the tuple"
                    : s.name[0] === "%"
                    ? "the struct"
                    : "`" + s.name + "`") +
                    " is declared " + showType(want) +
                    " but initialized with " + showType(found ?? t) +
                    hinted(s.init, want, found ?? t),
                );
              }
            }
            s.local = declare(s.name, declared, s.pos, s.mut);
            const b = scopes[scopes.length - 1].vars.get(s.name)!;
            b.takes = takes;
            if (s.mut) b.from = integerText(s.init, s.ann);
          } else {
            // A statement that only computes a value does nothing. Most
            // often it is the second line of an expression that was meant
            // to go on, which begins with `+`, `-`, `(`, `[` or `.`.
            const t = expr(s.e, undefined, true);
            if (!s.semi && !unify(t, UNIT)) {
              fail(s.pos, "unused value of type " + showType(t) + "; add `;`");
            }
          }
        }
        here.at = e.stmts.length;
        if (e.tail?.k === "var") saidNow(e.tail.name);
        let t = e.tail === undefined ? UNIT : yielded(e.tail, hint, drop);
        blocks.pop();
        readyAll();
        if (drop && e.tail !== undefined) {
          // The last expression becomes one more statement.
          const tail = e.tail;
          e.stmts.push({ k: "expr", pos: tail.pos, e: tail, semi: true });
          e.tail = undefined;
          t = UNIT;
        }
        // A block that ends by jumping away fits wherever a value is wanted.
        const last = e.stmts[e.stmts.length - 1];
        if (
          e.tail === undefined && last !== undefined && last.k === "expr" &&
          (last.e.k === "return" || last.e.k === "break" ||
            last.e.k === "continue")
        ) {
          t = last.e.ty!;
        }
        scopes.pop();
        return t;
      }
      case "while": {
        expect(e.cond, BOOL, "`while` condition");
        const around = loops[loops.length - 1];
        if (e.label !== undefined && around.includes(e.label)) {
          fail(e.pos, "a loop named `" + e.label + "` is already around this");
        }
        around.push(e.label ?? "");
        const left = broken[broken.length - 1];
        left.push(false);
        const t = expr(e.body, undefined, true);
        around.pop();
        if (!unify(t, UNIT)) {
          fail(
            e.body.pos,
            "loop body leaves an unused value of type " + showType(t) +
              "; add `;`",
          );
        }
        // `while true` that no `break` leaves never goes on to the next
        // thing, as `return` does not.
        if (!left.pop()! && e.cond.k === "bool" && e.cond.value) {
          return diverge();
        }
        return UNIT;
      }
      case "break":
      case "continue":
        if (loops[loops.length - 1].length === 0) {
          fail(e.pos, "`" + e.k + "` outside of a loop");
        }
        if (
          e.label !== undefined && !loops[loops.length - 1].includes(e.label)
        ) {
          fail(e.pos, "no loop named `" + e.label + "` is around this");
        }
        if (e.k === "break") {
          const around = loops[loops.length - 1];
          const left = broken[broken.length - 1];
          left[
            e.label === undefined ? around.length - 1 : around.indexOf(e.label)
          ] = true;
        }
        return diverge();
      case "for": {
        // Rewritten into a `while` over a hidden counter, which is moved on
        // before the body runs so that `continue` cannot skip it.
        const pos = e.pos;
        const name = (n: string): Expr => ({ k: "var", pos, name: n });
        const one: Expr = { k: "int", pos, text: "1" };
        const stmts: Stmt[] = [];
        let item: Expr;
        let limit: Expr;
        let moved: Expr | undefined;
        let more = false;
        if (e.to !== undefined) {
          // A range of Int64 is counted through. Of another integer it
          // is made, and walked as any sequence is; and so is one with an
          // end written as a literal, which is of Bytes.
          const lettered = e.iter.k === "str" || e.to.k === "str";
          const of = lettered
            ? BYTE
            : opened(sides(e.iter, e.to, "end of the range"));
          if (of.k === "meta") unify(of, INT);
          if (opened(of).k !== "int") {
            e.iter = {
              k: "binary",
              pos: e.iter.pos,
              op: e.through ? "..." : "..<",
              l: e.iter,
              r: e.to,
            };
            e.to = undefined;
          }
        }
        if (e.to !== undefined) {
          stmts.push({ k: "let", pos, name: "%i", init: e.iter, mut: true });
          stmts.push({ k: "let", pos, name: "%n", init: e.to, mut: false });
          item = name("%i");
          limit = name("%n");
          // The last of `a ... b` may be the greatest Int64, past which the
          // counter would wrap: whether there is more is then asked before it
          // is moved on. An end that is written out is less, unless it is as
          // long as that one.
          more = e.through === true &&
            !(e.to.k === "int" && e.to.text.length < 18);
        } else {
          const t = settled(expr(e.iter));
          if (t.k === "meta") {
            fail(e.iter.pos, "cannot infer the type of what `for` loops over");
          }
          // A stride of Int64 is counted through too, as an array is, and so
          // is a range of them that is not written here, by 1.
          const range = t.k === "adt" && t.name === "core.Range" &&
            opened(t.args[0]).k === "int";
          const stride = range || t.k === "adt" && t.name === "core.Stride" &&
              opened(t.args[0]).k === "int";
          const set = t.k === "adt" && t.name === "core.Set";
          if (isMap(t) || set) {
            // A map is walked through its entries by number, past those
            // removed. `for (k, v) in m` names `k` and `v` from its keys
            // and values where they are, and makes no tuple of them. A set
            // is walked so through the keys of its map.
            const field = (f: string): Expr => ({
              k: "field",
              pos,
              e: name("%s"),
              name: f,
              namePos: pos,
            });
            const at = (f: string): Expr => ({
              k: "index",
              pos,
              e: field(f),
              i: name("%j"),
            });
            const run = e.body.k === "block" ? e.body.stmts : [];
            const whole = run[0];
            const first: Stmt[] = [];
            if (set) {
              first.push({
                k: "let",
                pos: e.namePos,
                name: e.name,
                init: at("_allKeys"),
                mut: e.mut ?? false,
              });
            } else if (
              e.name.startsWith("%t") && whole?.k === "let" &&
              whole.arity === 2 && whole.init.k === "var" &&
              whole.init.name === e.name
            ) {
              run.shift();
              for (const s of run) {
                if (
                  s.k === "let" && s.init.k === "field" &&
                  s.init.e.k === "var" && s.init.e.name === whole.name
                ) {
                  s.init = at(s.init.name === "_0" ? "_allKeys" : "_allValues");
                }
              }
            } else {
              first.push({
                k: "let",
                pos: e.namePos,
                name: e.name,
                init: {
                  k: "ctor",
                  pos,
                  name: "Tuple2",
                  args: [at("_allKeys"), at("_allValues")],
                  labels: ["key", "value"],
                  std: true,
                },
                mut: e.mut ?? false,
              });
            }
            first.push({ k: "expr", pos: e.body.pos, e: e.body, semi: true });
            const turn: Expr = {
              k: "block",
              pos,
              stmts: [
                { k: "let", pos, name: "%j", init: name("%i"), mut: false },
                {
                  k: "expr",
                  pos,
                  semi: true,
                  e: {
                    k: "assign",
                    pos,
                    target: name("%i"),
                    value: {
                      k: "binary",
                      pos,
                      op: "&+",
                      l: name("%i"),
                      r: one,
                    },
                  },
                },
                {
                  k: "expr",
                  pos,
                  semi: true,
                  e: {
                    k: "if",
                    pos,
                    cond: at("_live"),
                    then: { k: "block", pos, stmts: first },
                  },
                },
              ],
            };
            const size: Expr = {
              k: "field",
              pos,
              e: field("_allKeys"),
              name: COUNT,
              namePos: pos,
            };
            Object.assign(e, {
              k: "block",
              stmts: [
                {
                  k: "let",
                  pos,
                  name: "%s",
                  init: set
                    ? {
                      k: "field",
                      pos,
                      e: e.iter,
                      name: "index",
                      namePos: pos,
                    }
                    : e.iter,
                  mut: false,
                },
                {
                  k: "let",
                  pos,
                  name: "%i",
                  init: { k: "int", pos, text: "0" },
                  mut: true,
                },
                { k: "let", pos, name: "%n", init: size, mut: false },
                {
                  k: "expr",
                  pos,
                  semi: true,
                  e: {
                    k: "while",
                    pos,
                    cond: {
                      k: "binary",
                      pos,
                      op: "<",
                      l: name("%i"),
                      r: name("%n"),
                    },
                    body: turn,
                    label: e.label,
                  },
                },
              ],
              tail: undefined,
            });
            return exprInner(e, undefined, true);
          }
          const buffer = t.k === "adt" && t.name === BUFFER;
          if (t.k !== "array" && !stride && !buffer) {
            if (traitArgsOf("core.Sequence", t) === undefined) {
              fail(
                e.iter.pos,
                "`for` loops over a `[T]`, Bytes, a range or a " +
                  "Sequence, not " + showType(t) +
                  (isInteger(t) ? "; `0 ..< n` counts up to `n`" : unready(
                    t,
                    (u) => traitArgsOf(SEQUENCES, u) !== undefined,
                  )),
              );
            }
            // Any other sequence is walked with its iterator:
            // `let w = s.iterator()`, then `match w.next()` until `nil`.
            const call = (on: Expr, m: string): Expr => ({
              k: "call",
              pos,
              callee: { k: "field", pos, e: on, name: m, namePos: pos },
              args: [],
            });
            const turn: Expr = {
              k: "match",
              pos,
              scrut: call(name("%w"), "next"),
              arms: [
                {
                  pat: {
                    k: "ctor",
                    pos,
                    name: "some",
                    args: [{
                      k: "bind",
                      pos: e.namePos,
                      name: e.name,
                      mut: e.mut,
                    }],
                    std: true,
                  },
                  body: {
                    k: "block",
                    pos,
                    stmts: [
                      { k: "expr", pos: e.body.pos, e: e.body, semi: true },
                    ],
                  },
                },
                {
                  pat: { k: "ctor", pos, name: "nil", args: [], std: true },
                  body: { k: "break", pos },
                },
              ],
            };
            Object.assign(e, {
              k: "block",
              stmts: [
                {
                  k: "let",
                  pos,
                  name: "%w",
                  init: call(e.iter, "iterator"),
                  mut: false,
                },
                {
                  k: "expr",
                  pos,
                  semi: true,
                  e: {
                    k: "while",
                    pos,
                    cond: { k: "bool", pos, value: true },
                    body: {
                      k: "block",
                      pos,
                      stmts: [{ k: "expr", pos, e: turn, semi: true }],
                    },
                    label: e.label,
                  },
                },
              ],
              tail: undefined,
            });
            return exprInner(e, undefined, true);
          }
          stmts.push({ k: "let", pos, name: "%s", init: e.iter, mut: false });
          stmts.push({
            k: "let",
            pos,
            name: "%i",
            init: { k: "int", pos, text: "0" },
            mut: true,
          });
          const count: Expr = {
            k: "field",
            pos,
            e: name("%s"),
            name: COUNT,
            namePos: pos,
          };
          if (stride) {
            // `%v` is the integer it is at, from its first on by its step
            // each time: the step past the last wraps, and is not used.
            const of = (f: string): Expr => ({
              k: "field",
              pos,
              e: name("%s"),
              name: f,
              namePos: pos,
            });
            stmts.push({ k: "let", pos, name: "%n", init: count, mut: false });
            stmts.push({
              k: "let",
              pos,
              name: "%d",
              init: range ? one : of("step"),
              mut: false,
            });
            stmts.push({
              k: "let",
              pos,
              name: "%v",
              init: of(range ? "lowerBound" : "_first"),
              mut: true,
            });
            item = name("%v");
            limit = name("%n");
            moved = {
              k: "assign",
              pos,
              target: name("%v"),
              value: {
                k: "binary",
                pos,
                op: "&+",
                l: name("%v"),
                r: name("%d"),
              },
            };
          } else {
            item = { k: "index", pos, e: name("%s"), i: name("%i") };
            limit = count;
          }
        }
        const within = (op: string): Expr => ({
          k: "binary",
          pos,
          op,
          l: name("%i"),
          r: limit,
        });
        const asked: Stmt[] = more
          ? [{
            k: "expr",
            pos,
            semi: true,
            e: { k: "assign", pos, target: name("%m"), value: within("<") },
          }]
          : [];
        if (more) {
          const init = within("<=");
          stmts.push({ k: "let", pos, name: "%m", init, mut: true });
        }
        const body: Expr = {
          k: "block",
          pos,
          stmts: [
            {
              k: "let",
              pos: e.namePos,
              name: e.name,
              init: item,
              mut: e.mut ?? false,
            },
            ...asked,
            {
              k: "expr",
              pos,
              semi: true,
              e: {
                k: "assign",
                pos,
                target: name("%i"),
                value: { k: "binary", pos, op: "&+", l: name("%i"), r: one },
              },
            },
            ...(moved === undefined
              ? []
              : [{ k: "expr", pos, semi: true, e: moved } as Stmt]),
            { k: "expr", pos: e.body.pos, e: e.body, semi: true },
          ],
        };
        stmts.push({
          k: "expr",
          pos,
          semi: true,
          e: {
            k: "while",
            pos,
            cond: more ? name("%m") : within(e.through ? "<=" : "<"),
            body,
            label: e.label,
          },
        });
        Object.assign(e, { k: "block", stmts, tail: undefined });
        return exprInner(e, undefined, true);
      }
      case "try": {
        // `try e` is `match e { Ok(v) => v, Err(x) => return Err(x) }`, or
        // for a `T?` `match e { Some(v) => v, None => return None }`.
        const pos = e.pos;
        if (e.to === TOP || (atTop || isGlobal) && rets.length === 1) {
          return tryAtTop(e, hint, drop);
        }
        const standardOf = (t: Type) =>
          t.k === "adt" && (t.name === "core.Result" ||
              t.name === "core.Option")
            ? t.name
            : undefined;
        // In an `async` function a failure is what its Promise is
        // resolved with, and so that is the type it is to be.
        const to: Expr | undefined = e.to === undefined
          ? undefined
          : { k: "var", pos, name: e.to };
        const promised = to === undefined ? undefined : opened(expr(to));
        const ret = promised?.k === "adt"
          ? opened(promised.args[0])
          : opened(rets[rets.length - 1]);
        // What it fails with is what the function does: `.ok(or: .no)`.
        const asked: Type | undefined = ret.k === "adt" &&
            ret.name === "core.Result"
          ? { ...ret, args: [fresh(), ret.args[1]] }
          : undefined;
        const t = opened(expr(e.e, asked));
        // If the operand does not say which it is, the function does.
        const which = standardOf(t) ??
          (t.k === "meta" ? standardOf(ret) : undefined);
        if (which === undefined) {
          fail(
            e.e.pos,
            "`try` needs a Result or a `T?`, found " + showType(t),
          );
        }
        const result = which === "core.Result";
        if (ret.k !== "meta" && standardOf(ret) !== which) {
          fail(
            pos,
            "`try` on " + (result ? "a Result" : "a `T?`") +
              " needs a function that returns one, but this one returns " +
              showType(ret) +
              (asked !== undefined
                ? "; `.ok(or: e)` makes a Result of it"
                : result && f.name === "main"
                ? "; `let main():" + showType({
                  k: "adt",
                  name: "core.Result",
                  args: [UNIT, (t as Type & { k: "adt" }).args[1]],
                }) + "` does"
                : ""),
          );
        }
        const ctor = (name: string, args: Pattern[]): Pattern => ({
          k: "ctor",
          pos,
          name,
          args,
          std: true,
        });
        const v: Expr = { k: "var", pos, name: "%value" };
        const failure: Expr = result
          ? {
            k: "ctor",
            pos,
            name: "err",
            args: [{ k: "var", pos, name: "%error" }],
            std: true,
          }
          : {
            k: "ctor",
            pos,
            name: "nil",
            args: [],
            std: true,
            of: { k: "adt", name: "core.Option", args: [fresh()] },
          };
        const arms: Arm[] = [
          // As a statement, `try` keeps nothing of a success.
          drop
            ? {
              pat: ctor(result ? "ok" : "some", [{ k: "wild", pos }]),
              body: { k: "block", pos, stmts: [] },
            }
            : {
              pat: ctor(result ? "ok" : "some", [
                { k: "bind", pos, name: "%value" },
              ]),
              body: v,
            },
          {
            pat: result
              ? ctor("err", [{ k: "bind", pos, name: "%error" }])
              : ctor("nil", []),
            body: to === undefined ? { k: "return", pos, value: failure } : {
              k: "block",
              pos,
              stmts: [{
                k: "expr",
                pos,
                semi: true,
                e: {
                  k: "call",
                  pos,
                  callee: {
                    k: "field",
                    pos,
                    e: { k: "var", pos, name: e.to! },
                    name: "resolve",
                    namePos: pos,
                  },
                  args: [failure],
                },
              }],
              tail: { k: "return", pos },
            },
          },
        ];
        Object.assign(e, { k: "match", scrut: e.e, arms });
        return exprInner(e, hint, drop);
      }
      case "return": {
        if ((atTop || isGlobal) && rets.length === 1) {
          fail(e.pos, "`return` outside of a function");
        }
        const ret = rets[rets.length - 1];
        if (e.value !== undefined) {
          const [t, found] = toward(e.value, ret);
          if (!unify(t, ret)) {
            gives(info, e.value);
            fail(
              e.value.pos,
              "returned value must be " + showType(ret) + ", found " +
                showType(found) +
                (silent.at(-1) !== undefined
                  ? "; to return it, " + sayResult(found)
                  : takingApart(e.value, ret) + hinted(e.value, ret, found)),
            );
          }
        } else if (!unify(ret, UNIT)) {
          fail(e.pos, "`return` needs a value of type " + showType(ret));
        }
        return diverge();
      }
      case "assign": {
        const target = e.target;
        const s = target.k === "static" ? typeMember(target) : undefined;
        const g = s === undefined ? variable(target) : s.global;
        if (target.k === "static" && s?.fn !== undefined) {
          const f = info.fns.get(s.fn);
          if (!f?.prop) fail(target.pos, "only a variable can be assigned to");
          if (!info.fns.has(s.fn + "=")) {
            fail(
              target.namePos,
              "`" + target.name + "` cannot be assigned to: it has no `set`",
            );
          }
          // Assigning to a property calls its `set`.
          const callee: Expr = { ...target, name: target.name + "=" };
          Object.assign(e, {
            k: "call",
            callee,
            args: [e.value],
            reads: true,
          });
          return exprInner(e, hint, drop);
        }
        if (
          g !== undefined &&
          (target.k === "var" || target.k === "field" || target.k === "static")
        ) {
          const global = useGlobal(g, target.name, target.pos);
          if (!global.mut) {
            fail(
              target.pos,
              "cannot assign to `" + target.name + "`: declare it with `var`",
            );
          }
          Object.assign(target, { k: "var", global: g });
          assigned(target.name, global.from, e.value, global.ty);
        } else if (target.k === "var" && target.name === MAYBE) {
          // What an optional holds is given back what a call changed.
          expect(e.value, expr(target), "assigned value");
          const chain = chains.get(target.local!)!;
          chain.how ??= "whose value cannot be assigned to";
          chain.whole = true;
        } else if (target.k === "var") {
          if (target.name === "_") fail(target.pos, NAMELESS);
          const b = lookup(target.name);
          if (b === undefined) {
            fail(
              target.pos,
              "unknown variable `" + target.name + "`" +
                nearValue(target.name),
            );
          }
          if (
            target.name === "self" && b.level === 0 && f.self && !e.moved
          ) {
            fail(target.pos, "`self` cannot be assigned to");
          }
          // `self` of a function declared `var` is given back what a call
          // changed, `moved`.
          if (!b.mut && !(e.moved && target.name === "self")) {
            fail(
              target.pos,
              b.own
                ? "`" + target.name + "` is the function it is written in " +
                  "here, and is not assigned to"
                : "cannot assign to `" + target.name +
                  "`: declare it with `var`",
            );
          }
          if (!b.mut) solid(target.pos, b.ty);
          share(b);
          target.local = b.local;
          assigned(target.name, b.from, e.value, b.ty);
        } else if (target.k === "caret") {
          const t = opened(expr(target.e));
          if (t.k !== "adt" || t.name !== LINK) {
            fail(
              target.pos,
              "`^` makes a link here, which cannot be assigned to: " +
                "the value before it is a `" + showType(t) + "`",
            );
          }
          followLink(target);
          expect(e.value, t.args[0], "assigned value");
        } else if (target.k === "index") {
          // What is assigned into stays as it is written: the `set` of a
          // subscript is given it as a `var`.
          const on = opened(expr(place(target.e)));
          const sub = subscriptOf(on, target.i, target.pos);
          if (
            sub !== undefined && on.k === "adt" && on.name === BUFFER
          ) {
            // A Buffer is the one block that all its copies are, so that it
            // is changed as what a link links to is, a `let` too.
            replace(e, {
              k: "call",
              pos: e.pos,
              callee: {
                k: "field",
                pos: e.pos,
                e: target.e,
                name: sub === "[I64]" ? "_bufferPut" : "_bufferPutAll",
                namePos: e.pos,
              },
              args: [target.i, e.value],
            });
            return exprInner(e, undefined, true);
          }
          if (sub !== undefined) {
            const head = typeHead(on);
            const own = head !== undefined &&
              info.fns.has(head + "::" + sub + "=");
            const given = head === undefined || own
              ? undefined
              : inherited(info, head, sub + "=");
            // A type parameter has the `set` that one of its traits
            // asks for.
            const n = on.k === "param" ? sig.tparams.indexOf(on.name) : -1;
            const setter = sub + "=";
            const asks = asking(info, n >= 0 ? sig.bounds[n] : [], setter)
              .find((t) => info.fns.has(t + "::" + setter));
            if (
              asks === undefined &&
              (head === undefined || (!own && given === undefined))
            ) {
              fail(
                target.pos,
                "this subscript of `" + showType(on) + "` has no `set`: " +
                  "it cannot be assigned to",
              );
            }
            changed(target.e, "whose elements cannot be assigned to");
            const from = asks !== undefined
              ? asks
              : given === undefined
              ? head!
              : given.slice(0, given.length - sub.length - 3);
            replace(
              e,
              subscriptSetCall(
                e.pos,
                head ?? showType(on),
                from,
                sub + "=",
                target.e,
                target.i,
                e.value,
              ),
            );
            // An assignment leaves nothing, wherever it is written.
            return exprInner(e, undefined, true);
          }
          if (on.k === "adt" && on.name === STRING) {
            fail(
              target.pos,
              "a Text is not changed: `s[n]` cannot be assigned to",
            );
          }
          noSubscript(on, target.e.pos);
          const t = container(target.e, "indexed value");
          changed(target.e, "whose elements cannot be assigned to");
          if (t.k === "adt") {
            expect(target.i, t.args[0], "map key");
            const maybe = mayLack(e.value, t.args[1]);
            keyDuties(t.args[0], e.pos);
            if (maybe !== undefined) {
              mapSetOrRemove(e, target, maybe === "nil");
              return UNIT;
            }
            // `m[k] = v` is `mapSet(var m, k, v)` of core.tsugi, which is
            // given the map to change.
            replace(
              e,
              mapUpdate(e.pos, target.e, target.i, e.value) ??
                mapSetCall(e.pos, target.e, target.i, e.value),
            );
            return exprInner(e, hint, drop);
          } else {
            const at = opened(expr(target.i, INT));
            if (at.k === "adt" && at.name === RANGE) {
              // `xs[a ..< b] = ys` puts `ys` in the place of those.
              overSlice(target.i, at);
              expect(e.value, t, "assigned value");
              replace(
                e,
                mapSetCall(e.pos, target.e, target.i, e.value, "sliceSet"),
              );
              return exprInner(e, hint, drop);
            }
            expect(target.i, INT, "index");
            expect(e.value, t.k === "array" ? t.elem : BYTE, "assigned value");
          }
        } else if (target.k === "field" && target.name === SOME) {
          const t = expr(target);
          changed(target.e, "whose value cannot be assigned to");
          notSelf(target);
          expect(e.value, t, "assigned value");
        } else if (target.k === "field") {
          const base = opened(expr(target.e));
          if (
            base.k === "array" && target.name === COUNT
          ) {
            fail(
              target.namePos,
              "`" + COUNT + "` cannot be assigned to; use `push` and `pop`",
            );
          }
          if (
            target.name === "bits" &&
            (isInteger(base) || isBig(base))
          ) {
            // The bits of a number are the number: what is assigned to
            // `n.bits`, as `n.bits[i] = true` does once it has changed
            // its copy of them, is put in `n`.
            const bits: Type = { k: "adt", name: "core.Bits", args: [base] };
            expect(e.value, bits, "assigned value");
            const value: Expr = {
              k: "field",
              pos: e.value.pos,
              e: e.value,
              name: "of",
              namePos: e.value.pos,
            };
            replace(e, { k: "assign", pos: e.pos, target: target.e, value });
            return exprInner(e, undefined, true);
          }
          if (base.k === "adt" && isTupleName(base.name)) {
            const at = base.labels?.indexOf(target.name) ?? -1;
            if (at >= 0) target.name = "_" + at;
          }
          const stored = base.k === "adt" &&
            info.adts.get(base.name)?.fields?.some((f) =>
              f.name === target.name
            );
          if (
            !stored && isProperty(base, target.name) &&
            onValue(base, target.name + "=") !== undefined
          ) {
            // Assigning to a property calls its `set`.
            const callee: Expr = { ...target, name: target.name + "=" };
            Object.assign(e, {
              k: "call",
              callee,
              args: [e.value],
              reads: true,
            });
            return exprInner(e, hint, drop);
          }
          if (isFloat(base) && FLOAT_PARTS.includes(target.name)) {
            fail(target.namePos, "`" + target.name + "` cannot be assigned to");
          }
          if (!stored && isProperty(base, target.name)) {
            fail(
              target.namePos,
              "`" + target.name + "` cannot be assigned to: it has no `set`",
            );
          }
          if (base.k === "vec") {
            fail(target.namePos, "a lane of a vector cannot be assigned to");
          }
          const t = field(
            base,
            target.name,
            target.namePos,
            unready(base, (u) => hasMember(u, target.name)),
          );
          if (base.k !== "adt") {
            fail(target.namePos, "`" + target.name + "` cannot be assigned to");
          }
          kept(target);
          changed(
            target.e,
            base.k === "adt" && isTupleName(base.name)
              ? "whose members cannot be assigned to"
              : "whose fields cannot be assigned to",
          );
          expect(e.value, t, "assigned value");
        }
        return UNIT;
      }
    }
  }

  // Whether `p`, of a `ty` that is an optional, is a pattern for the value
  // there may be. That of `let Point(x, y) = p` is not: it always fits.
  let always = false;
  function valued_(p: Pattern, ty: Type): boolean {
    const t = opened(ty);
    if (always || t.k !== "adt" || t.name !== "core.Option") return false;
    if (["wild", "bind", "or"].includes(p.k)) return false;
    if (p.k !== "ctor") return true;
    return !p.std && choiceOf(t, p.name) === undefined &&
      choiceOf(stripped(t), p.name) !== undefined;
  }

  // `seen`: the names the whole pattern has bound so far. `again`: what the
  // first of several patterns has bound, which this one, after it, binds
  // too, in the same variables.
  function pattern(
    p: Pattern,
    ty: Type,
    seen: Set<string>,
    again?: Map<string, Binding>,
  ) {
    if (valued_(p, ty)) {
      // `(a, b)` of an optional is `.some((a, b))`, and so is a literal, a
      // struct, and a choice that the value has and the optional has not.
      const pos = p.pos;
      const inner = { ...p };
      for (const key of Object.keys(p)) {
        delete (p as Record<string, unknown>)[key];
      }
      Object.assign(
        p,
        { k: "ctor", pos, name: "some", args: [inner], std: true },
      );
    }
    switch (p.k) {
      case "wild":
        return;
      case "bind":
        if (seen.has(p.name)) {
          fail(p.pos, "`" + p.name + "` is bound twice in one pattern");
        }
        seen.add(p.name);
        if (again !== undefined) {
          const first = again.get(p.name);
          if (first === undefined) {
            return fail(
              p.pos,
              "`" + p.name + "` is not bound by the first of these patterns",
            );
          }
          if (!unify(first.ty, ty)) {
            fail(
              p.pos,
              "`" + p.name + "` is " + showType(first.ty) +
                " in the first of these patterns, and " + showType(ty) +
                " here",
            );
          }
          if (first.mut !== (p.mut ?? false)) {
            fail(
              p.pos,
              "`" + p.name + "` is a `var` in one of these patterns and not " +
                "in another",
            );
          }
          p.local = first.local;
          return;
        }
        p.local = declare(p.name, ty, p.pos, p.mut ?? false);
        return;
      case "or": {
        // Each binds what the first does.
        const before = new Set(seen);
        pattern(p.args[0], ty, seen, again);
        const names = [...seen].filter((n) => !before.has(n));
        const vars = scopes[scopes.length - 1].vars;
        const firsts = again ?? new Map(names.map((n) => [n, vars.get(n)!]));
        for (const a of p.args.slice(1)) {
          const mine = new Set(before);
          pattern(a, ty, mine, firsts);
          for (const n of names) {
            if (!mine.has(n)) {
              fail(
                a.pos,
                "`" + n + "` is bound by the first of these patterns, and " +
                  "not by this one",
              );
            }
          }
        }
        return;
      }
      case "str": {
        // Where a Byte is matched, a literal of one byte is that Byte,
        // kept as its number. Anywhere else it is Bytes, which those
        // equal to it match.
        if (opened(ty).k === "byte") {
          if (p.value.length !== 1) {
            fail(
              p.pos,
              "this literal has " + p.value.length +
                " bytes: a `Byte` is written with one",
            );
          }
          const text = String(p.value.charCodeAt(0));
          delete (p as Record<string, unknown>).value;
          Object.assign(p, { k: "int", text, byte: true });
          return;
        }
        if (!unify(ty, BYTES)) {
          fail(p.pos, "Bytes pattern cannot match " + showType(ty));
        }
        return;
      }
      case "big":
        if (!unify(ty, BIG)) {
          fail(p.pos, "BigInt pattern cannot match " + showType(ty));
        }
        expr(p.value);
        return;
      case "int":
        if (!p.byte && isBig(opened(ty))) {
          // Where a BigInt is matched, `3` is `3n`.
          Object.assign(p, bigPattern(p.pos, p.text));
          pattern(p, ty, seen, again);
          return;
        }
        if (p.byte) {
          if (!unify(ty, BYTE)) {
            fail(p.pos, "Byte pattern cannot match " + showType(ty));
          }
          return;
        }
        if (opened(ty).k !== "sized" && !unify(ty, INT)) {
          fail(
            p.pos,
            "integer pattern cannot match " + showType(ty) +
              (isFloat(opened(ty))
                ? "; write `" + p.text + ".0`"
                : opened(ty).k === "byte" && byteOf(p.text) !== undefined
                ? "; write `" + byteOf(p.text) + "`"
                : ""),
          );
        }
        patternEnd(p.pos, p.text, opened(ty));
        return;
      case "float": {
        const t = opened(ty);
        if (!isFloat(t) && !unify(ty, FLOAT)) {
          fail(p.pos, "float pattern cannot match " + showType(ty));
        }
        for (const end of [p.lo, p.hi]) if (end !== undefined) expr(end, ty);
        if (p.lo === undefined || p.hi === undefined) return;
        const lo = floatOf(p.lo, t);
        const hi = floatOf(p.hi, t);
        if (p.closed ? lo > hi : lo >= hi) {
          fail(p.pos, "the range `" + p.text + "` matches nothing");
        }
        return;
      }
      case "range": {
        if (p.byte) {
          if (!unify(ty, BYTE)) {
            fail(p.pos, "Byte range pattern cannot match " + showType(ty));
          }
          // An end that is not written is the first or the last Byte.
          const hi = Number(p.hi ?? 255);
          if (Number(p.lo ?? 0) > (p.closed ? hi : hi - 1)) {
            fail(p.pos, "the range `" + rangeText(p) + "` matches nothing");
          }
          return;
        }
        const t = opened(ty);
        if (t.k !== "sized" && !unify(ty, INT)) {
          fail(p.pos, "range pattern cannot match " + showType(ty));
        }
        // The ends must be of the type, and have an integer between them.
        const [least, most] = intRange(t);
        const lo = patternEnd(p.pos, p.lo, t) ?? least;
        const hi = patternEnd(p.pos, p.hi, t) ?? most;
        if (lo > (p.closed ? hi : hi - 1n)) {
          fail(p.pos, "the range `" + rangeText(p) + "` matches nothing");
        }
        return;
      }
      case "bool":
        if (!unify(ty, BOOL)) {
          fail(p.pos, "boolean pattern cannot match " + showType(ty));
        }
        return;
      case "tuple": {
        const args = p.args.map(fresh);
        const want: Type = {
          k: "adt",
          name: "core.Tuple" + args.length,
          args,
        };
        if (!unify(ty, want)) {
          fail(
            p.pos,
            "a pattern of " + args.length + " members cannot match " +
              showType(ty),
          );
        }
        for (const [n, a] of p.args.entries()) pattern(a, args[n], seen, again);
        return;
      }
      case "record": {
        const shown = (p.mod === undefined ? "" : p.mod + ".") + p.name;
        const made = structNamed(p);
        const fields = made && info.adts.get(made.name)!.fields;
        if (made === undefined || fields === undefined) {
          const bare = bareNumber(p);
          if (bare !== undefined) {
            fail(
              p.pos,
              "a " + (p.name === "Byte" ? "byte" : "number") +
                " in a pattern is written without its type: write `" + bare +
                "`",
            );
          }
          const t = opened(ty);
          const union = t.k === "adt" &&
            info.adts.get(t.name)?.fields === undefined;
          fail(p.pos, union ? NO_DOT : "`" + shown + "` is not a struct");
        }
        if (made.name.startsWith("core.") && mod.name !== "core") {
          fail(
            p.pos,
            "`" + shown + "` is the standard library's, which no pattern " +
              "takes apart",
          );
        }
        if (!unify(ty, made)) {
          const as = asHeld(made, opened(ty), "x");
          fail(
            p.pos,
            "`" + shown + "` cannot match " + showType(ty) +
              (as === ""
                ? ""
                : "; `if let y = " + as + "` asks whether it is one"),
          );
        }
        inOrder(
          p,
          shown,
          fields.map((f) => f.name),
          fields.map((f) => f.default),
        );
        // The emitter tells a struct from a tuple by its type.
        const args = p.args;
        for (const key of ["name", "mod", "labels"]) {
          delete (p as Record<string, unknown>)[key];
        }
        Object.assign(p, { k: "tuple", args });
        const env = bind(info.adts.get(made.name)!.params, made.args);
        for (const [n, a] of args.entries()) {
          pattern(a, subst(fields[n].ty, env), seen, again);
        }
        return;
      }
      case "ctor": {
        // A choice is one of the type that is matched, which must be
        // known by now. `if let`, `try` and `nil` mean an optional's
        // unless the type has such a choice of its own.
        const shown = p.name === "nil" ? "nil" : "." + p.name;
        let c = choiceOf(ty, p.name);
        if (c === undefined && p.std) {
          c = info.adts.get(STD_CHOICES[p.name])!.ctors.find((c) =>
            c.short === p.name
          );
        }
        if (c === undefined) {
          const t = opened(ty);
          if (t.k === "meta") {
            fail(
              p.pos,
              "cannot tell which type `" + shown + "` is of here: say what " +
                "is matched",
            );
          }
          fail(
            p.pos,
            t.k === "adt" && info.adts.get(t.name)?.fields === undefined &&
              !isTupleName(t.name)
              ? "`" + showType(t) + "` has no choice `" + shown + "`" +
                near(p.name, info.adts.get(t.name)!.ctors.map((c) => c.short))
                  .replace("`", "`.")
              : "`" + shown + "` cannot match " + showType(t),
          );
        }
        p.ctor = c.name;
        const adt = info.adts.get(c.adt)!;
        const targs = adt.params.map(fresh);
        if (!unify(ty, { k: "adt", name: c.adt, args: targs })) {
          fail(
            p.pos,
            p.std
              ? notOptional(ty)
              : "`" + shown + "` cannot match " + showType(ty),
          );
        }
        if (p.args.length === 0) {
          // Its name alone looks at none of its fields.
          p.args = c.fields.map(() => ({ k: "wild", pos: p.pos }));
        } else if (c.names === undefined && p.labels !== undefined) {
          fail(p.pos, "the fields of `" + shown + "` have no names");
        }
        inOrder(
          p,
          shown,
          c.names ?? [],
          c.fields.map((_, n) => c.defaults?.[n]),
        );
        p.adt = c.adt;
        const env = bind(adt.params, targs);
        for (let i = 0; i < p.args.length; i++) {
          pattern(p.args[i], subst(c.fields[i], env), seen, again);
        }
        return;
      }
    }
  }

  // The struct that a pattern names, or that `Self` or a `typealias` stands
  // for, its type parameters to be found out; or undefined if it is none.
  function structNamed(
    p: Pattern & { k: "record" },
  ): Type & { k: "adt" } | undefined {
    if (p.mod === undefined && p.name === "Self") {
      return selfType?.k === "adt" ? selfType : undefined;
    }
    const has = (n: string) => isType(info, n);
    const named = standard(info, mod, p.mod, p.name, p.pos, has);
    const alias = info.aliases.get(named);
    if (alias !== undefined) {
      const env = bind(alias.params, alias.params.map(fresh));
      const t = opened(subst(aliasType(info, alias), env));
      return t.k === "adt" ? t : undefined;
    }
    const adt = info.adts.get(named);
    return adt && { k: "adt", name: named, args: adt.params.map(fresh) };
  }

  // Puts the patterns that `p` has for the fields of `shown` in the order
  // of the fields, `names`, with `_` for those it does not name.
  function inOrder(
    p: Pattern & { k: "ctor" | "record" },
    shown: string,
    names: string[],
    defaults: (string | undefined)[],
  ) {
    const wild = (): Pattern => ({ k: "wild", pos: p.pos });
    if (p.labels !== undefined) {
      const ordered = names.map(wild);
      for (const [n, name] of p.labels.entries()) {
        const at = names.indexOf(name);
        if (at < 0) {
          fail(p.pos, "`" + shown + "` has no field `" + name + "`");
        }
        if (p.labels.indexOf(name) !== n) {
          fail(p.pos, "field `" + name + "` is matched twice");
        }
        ordered[at] = p.args[n];
      }
      p.args = ordered;
      p.labels = undefined;
    }
    // The fields left out at the end, if each has a default, match
    // anything: a field added with one keeps the patterns written.
    const given = p.args.length;
    if (given > 0 && defaults.slice(given).every((d) => d !== undefined)) {
      while (p.args.length < defaults.length) p.args.push(wild());
    }
    if (p.args.length !== defaults.length) {
      fail(
        p.pos,
        "`" + shown + "` has " + defaults.length + " field(s), found " +
          p.args.length,
      );
    }
  }

  // The guard of `arm`, if it has one, once its pattern has been checked.
  function guarded(arm: Arm) {
    if (arm.guard === undefined) return;
    const what = arm.own ? "the guard of an arm" : "a condition";
    expect(arm.guard, BOOL, what);
  }

  // Fails if `p`, the pattern of an `if let` or a `while let`, fits every
  // value of `ty`: there is nothing to ask then.
  function asks(p: Pattern, ty: Type) {
    const steps = { left: MATCH_STEPS };
    const any: Pattern = { k: "wild", pos: p.pos };
    if (missing([[p]], [ty], [any], p.pos, steps) !== undefined) return;
    fail(
      p.pos,
      "this pattern fits every " + showType(ty) + ", so there is nothing to " +
        "ask: a `let` with no `if` or `while` takes it apart",
    );
  }

  // Fails unless the arms fit every value of `ty`, and names a value that
  // none of them fits; or if an arm fits only what those before it do.
  function exhaustive(pos: Pos, arms: Arm[], ty: Type) {
    const steps = { left: MATCH_STEPS };
    // An arm with a guard may not be taken, whatever its pattern fits.
    const sure = arms.filter((a) => a.guard === undefined);
    const any: Pattern = { k: "wild", pos };
    const lacking = missing(sure.map((a) => [a.pat]), [ty], [any], pos, steps);
    if (lacking !== undefined) {
      const but = sure.length < arms.length
        ? ": an arm with an `if` covers nothing"
        : "";
      if (steps.left < 0 || lacking[0] === "_") {
        fail(
          pos,
          "`match` on " + showType(ty) + " needs a catch-all arm" + but,
        );
      }
      fail(pos, "`match` does not cover `" + lacking[0] + "`" + but);
    }
    const before: Pattern[][] = [];
    for (const a of arms) {
      if (a.own && before.length > 0) {
        const steps = { left: MATCH_STEPS };
        if (missing(before, [ty], [a.pat], pos, steps) === undefined) {
          fail(
            a.pat.pos,
            "this arm is never reached: those before it take all it fits",
          );
        }
      }
      if (a.own && a.pat.k === "or") {
        const taken = [...before];
        for (const p of a.pat.args) {
          const steps = { left: MATCH_STEPS };
          if (missing(taken, [ty], [p], pos, steps) === undefined) {
            fail(
              p.pos,
              "this pattern is never reached: those before it take all it " +
                "fits",
            );
          }
          taken.push([p]);
        }
      }
      if (a.guard === undefined) before.push([a.pat]);
    }
  }

  // Values of the types `tys`, one of each and as patterns, that `of`, a
  // row of patterns, fits and none of `rows` does, or undefined if there
  // are none. The first column is split by what its patterns ask, and the
  // rows that are left for each part are looked at without it. This can
  // take time that grows as a power of the rows: when no `steps` are left,
  // any value will do.
  function missing(
    rows: Pattern[][],
    tys: Type[],
    of: Pattern[],
    pos: Pos,
    steps: { left: number },
  ): string[] | undefined {
    // Of several patterns, any will do.
    const first = of[0];
    if (first?.k === "or") {
      for (const p of first.args) {
        const found = missing(rows, tys, [p, ...of.slice(1)], pos, steps);
        if (found !== undefined) return found;
      }
      return undefined;
    }
    rows = rows.flatMap((r) => {
      const p = r[0];
      return p?.k === "or" ? p.args.map((a) => [a, ...r.slice(1)]) : [r];
    });
    steps.left -= rows.length + 1;
    if (steps.left < 0 || rows.length === 0) return tys.map(() => "_");
    // A row that fits anything leaves nothing out.
    if (rows.some((r) => r.every(fitsAll))) return undefined;
    const ty = opened(tys[0]);
    const rest = tys.slice(1);
    const head = [of, ...rows].find((r) => !nameOnly(r[0]))?.[0];
    // What is missing of the first values that have `parts`, patterns of
    // the types `types`: the rows look at those in place of the first value,
    // and one that does not fit has none.
    const within = (
      types: Type[],
      parts: (p: Pattern) => Pattern[] | undefined,
    ) => {
      const inside = (r: Pattern[]) => {
        const args = nameOnly(r[0])
          ? types.map((): Pattern => ({ k: "wild", pos }))
          : parts(r[0]);
        return args === undefined ? [] : [[...args, ...r.slice(1)]];
      };
      const [mine] = inside(of);
      if (mine === undefined) return undefined;
      const all = [...types, ...rest];
      return missing(rows.flatMap(inside), all, mine, pos, steps);
    };
    if (
      head === undefined || head.k === "str" || head.k === "big" ||
      head.k === "float"
    ) {
      // No list of literals has every Text, all Bytes or every BigInt in
      // it: one that is none of them is looked for, unless `of` is one.
      const same = (p: Pattern) =>
        p.k === "str"
          ? of[0].k === "str" && p.value === of[0].value
          : p.k === "float"
          ? of[0].k === "float" && floatsWithin(of[0], p)
          : p.k === "big" && of[0].k === "big" && p.text === of[0].text;
      const found = within([], (p) => same(p) ? [] : undefined);
      return found && ["_", ...found];
    }
    if (head.k === "tuple") {
      // A tuple, or a struct.
      const n = head.args.length;
      const { name, args } = ty as Type & { k: "adt" };
      const adt = info.adts.get(name)!;
      const env = bind(adt.params, args);
      const found = within(
        adt.fields!.map((f) => subst(f.ty, env)),
        (p) => p.k === "tuple" ? p.args : undefined,
      );
      return found && [
        isTupleName(name)
          ? tupleShown(found.slice(0, n))
          : structShown(name, adt.fields!, found.slice(0, n)),
        ...found.slice(n),
      ];
    }
    if (head.k === "ctor") {
      const { name, args } = ty as Type & { k: "adt" };
      const adt = info.adts.get(name)!;
      const env = bind(adt.params, args);
      for (const c of adt.ctors) {
        const n = c.fields.length;
        const found = within(
          c.fields.map((f) => subst(f, env)),
          (p) => p.k === "ctor" && p.ctor === c.name ? p.args : undefined,
        );
        if (found !== undefined) {
          return [choiceShown(c, found.slice(0, n)), ...found.slice(n)];
        }
      }
      return undefined;
    }
    if (head.k === "bool") {
      for (const v of [true, false]) {
        const found = within(
          [],
          (p) => p.k === "bool" && p.value === v ? [] : undefined,
        );
        if (found !== undefined) return [String(v), ...found];
      }
      return undefined;
    }
    // Integers, from the least of the type up, and of a Byte its number.
    // Between one start of a span and the next all are alike.
    const byte = ty.k === "byte";
    const [least, most] = byte ? [0n, 255n] : intRange(ty);
    const spanOf = (p: Pattern): [bigint, bigint] => {
      if (p.k === "int") return [BigInt(p.text), BigInt(p.text)];
      if (p.k !== "range") return [least, most];
      const hi = p.hi === undefined ? most : BigInt(p.hi);
      return [
        p.lo === undefined ? least : BigInt(p.lo),
        p.closed ? hi : hi - 1n,
      ];
    };
    const starts = [least];
    for (const r of [of, ...rows]) {
      const [lo, hi] = spanOf(r[0]);
      if (lo > least && lo <= most) starts.push(lo);
      if (hi >= least && hi < most) starts.push(hi + 1n);
    }
    starts.sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    const ranged = rows.some((r) => r[0].k === "range");
    for (const [i, n] of starts.entries()) {
      if (i > 0 && n === starts[i - 1]) continue;
      const [from, to] = spanOf(of[0]);
      if (n < from || n > to) continue;
      const at = (p: Pattern) => {
        const [lo, hi] = spanOf(p);
        return lo <= n && n <= hi;
      };
      const bare = !rows.some((r) => !nameOnly(r[0]) && at(r[0]));
      const found = within([], (p) => at(p) ? [] : undefined);
      if (found !== undefined) {
        const shown = byte ? byteText(Number(n)) : String(n);
        return [bare && !ranged ? "_" : shown, ...found];
      }
      // The rows that fit any integer do for the rest of them too.
      if (bare) return undefined;
    }
    return undefined;
  }

  for (let i = 0; i < f.params.length; i++) {
    const p = f.params[i];
    if (p.name !== "_" && scopes[0].vars.has(p.name)) {
      fail(p.pos, "parameter `" + p.name + "` is defined twice");
    }
    // `self` is never assigned to, but in a function declared `var` what it
    // holds can be changed through it.
    p.local = i === 0 && f.self
      ? declare(p.name, sig.params[i], p.pos, false, p.mut ?? false)
      : declare(p.place ?? p.name, sig.params[i], p.pos, p.mut);
    // A `var` parameter is the caller's variable, in its box.
    if (p.mut && !(i === 0 && f.self)) f.boxed!.add(p.local);
  }
  const [got, found] = isGlobal || sig.ret.k !== "unit"
    ? toward(f.body, sig.ret)
    : [expr(f.body, undefined, true), undefined];
  if (!unify(got, sig.ret)) {
    if (isGlobal) {
      fail(
        f.body.pos,
        "`" + f.short + "` is declared " + showType(sig.ret) +
          " but initialized with " + showType(found ?? got) +
          hinted(f.body, sig.ret, found ?? got),
      );
    }
    const end = last(f.body);
    const hint = hinted(end, sig.ret, found ?? got);
    if (
      opened(found ?? got).k === "unit" && hint === "" &&
      (end.k === "if" && end.else === undefined || end.k === "match" &&
          end.quiet)
    ) {
      fail(end.pos, NO_ELSE);
    }
    fail(
      f.pos,
      (f.short.includes("%default.")
        ? "the default of `" + f.short.split("%default.")[1] + "` must be "
        : "`" + f.name + "` must return ") +
        showType(sig.ret) + ", found " +
        showType(found ?? got) + hint,
    );
  }

  // Inference is per function: everything must be solved by now. What may
  // be a Text or Bytes, and nothing says which, is Bytes: `fetch(url)`
  // leaves open what its `body` would have been.
  improve();
  for (const d of duties) {
    if (d.trait === "core.Matchable" && opened(d.ty).k === "meta") {
      unify(d.ty, BYTES);
    }
  }
  improve();
  // Makes `p`, the call that reads a property or a subscript, the field of
  // `b` that its `get` gives, `b.a` for `b.p` of a `get .p:T { .a }`: what a
  // function gives counts as held by something else, and is copied when it is
  // changed next.
  function atField(p: Expr & { k: "call" }) {
    const path = info.fns.get(p.direct!)?.place;
    if (path === undefined) return;
    const { pos, ty } = p;
    const steps = [...path];
    let e = p.args[0];
    if (steps[0][0] === "@") {
      const full = steps.shift()!.slice(1);
      const g = info.globals.get(full);
      if (g === undefined || !g.ready) return;
      e = { k: "var", pos, name: full, global: full, ty: g.ty };
    } else e.ty = zonk(e.ty!, e.pos);
    // More steps than this has only a property that is made of itself.
    for (let n = 0; steps.length > 0; n++) {
      const step = steps.shift()!;
      const t = opened(e.ty!);
      if (n > 99) return;
      if (step === "[]" || step[0] === "#") {
        if (t.k !== "array") return;
        const i = step === "[]" ? p.args[1] : indexOf(step, pos);
        e = { k: "index", pos, e, i, ty: t.elem };
        continue;
      }
      if (t.k !== "adt") return;
      const follow = step === "^";
      if (follow && t.name !== LINK) return;
      const name = follow ? "_target" : step;
      const adt = info.adts.get(t.name)!;
      const of = adt.fields?.find((d) => d.name === name);
      if (of !== undefined) {
        const ty = subst(of.ty, bind(adt.params, t.args));
        e = { k: "field", pos, e, name, namePos: pos, ty };
        if (follow) e.follow = true;
        continue;
      }
      // One property may be another.
      const more = info.fns.get(t.name + "::" + name)?.place;
      if (more === undefined) return;
      steps.unshift(...more);
    }
    // A `get` may give a `T?` of what is a `T`.
    if (showType(e.ty!) === showType(ty!)) replace(p, e);
  }

  for (const e of typed) {
    e.ty = zonk(e.ty!, e.pos);
    // Whatever it was found by, a function or a variable of another
    // module is one that module exports.
    const named = e.k === "call"
      ? e.direct
      : e.k === "var" || e.k === "field"
      ? e.fn ?? e.global
      : undefined;
    // One that a property names is the property's to reach.
    const ours = e.k === "var" && e.name === e.global;
    if (named !== undefined && !ours) reach(info, mod, named, e.pos);
    if (
      (e.k === "call" || e.k === "var" || e.k === "field") &&
      e.targs !== undefined
    ) {
      e.targs = e.targs.map((t) => zonk(t, e.pos));
    }
    if (e.k === "lambda") {
      e.captures = e.captures!.map((c) => ({
        local: c.local,
        ty: zonk(c.ty, e.pos),
      }));
    }
    if (e.k === "call" && e.reads) atField(e);
  }
  for (const b of bound) zonk(b.ty, b.pos);
  for (const d of duties) entail(d.trait, d.args, zonk(d.ty, d.pos), d.pos);
  selfType = undefined;
}
