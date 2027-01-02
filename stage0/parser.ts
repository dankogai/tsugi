import {
  type AliasDecl,
  type Arm,
  bigLiteral,
  bigPattern,
  type CtorAlias,
  type CtorDecl,
  type Expr,
  fail,
  type FieldDecl,
  type FieldInit,
  type FloatEnd,
  type FnDecl,
  type GlobalDecl,
  type ImplDecl,
  INT_TYPES,
  isJS,
  isURL,
  type LambdaParam,
  type MapEntry,
  MAX_TUPLE,
  type MethodSig,
  type Module,
  moduleAt,
  modulePath,
  type Param,
  type Pattern,
  type Pos,
  type Program,
  qualify,
  setsName,
  type Stmt,
  type TraitDecl,
  type TraitRef,
  type TypeDecl,
  type TypeExpr,
  type TypeParam,
  type UseName,
  wrongJS,
} from "./ast.ts";
import { rewriteAsync, waits } from "./awaits.ts";
import { lex, NO_BLOCK_COMMENT } from "./lexer.ts";
import { checkRegExp } from "./regexp.ts";
import type { Fix, Tok, TokKind } from "./lexer.ts";

// What a pattern says that names something with a capital and is no struct's.
export const NO_DOT = "a choice is written with a dot in a pattern: `.name`";

// A precedence group, as Swift declares one: the groups it binds tighter
// and looser than, and which way a run of its operators groups.
export type Group = {
  name: string;
  pos: Pos;
  higher: string[];
  lower: string[];
  assoc: string;
};
// `infix operator ±: Group`, `prefix operator √` or `postfix operator °`.
export type OpDecl = { text: string; pos: Pos; fix: Fix; group: string };
export type Operators = { groups: Group[]; ops: OpDecl[] };

// Swift's precedence groups, each above the one before it but for
// `DefaultPrecedence`, which is above `TernaryPrecedence` alone: how each
// groups, and the operators in it that are built in.
const SWIFT_GROUPS: [string, string, string, string[]][] = [
  ["AssignmentPrecedence", "", "right", []],
  ["TernaryPrecedence", "AssignmentPrecedence", "right", []],
  ["DefaultPrecedence", "TernaryPrecedence", "none", []],
  ["LogicalDisjunctionPrecedence", "TernaryPrecedence", "left", ["||"]],
  ["LogicalConjunctionPrecedence", "LogicalDisjunctionPrecedence", "left", [
    "&&",
  ]],
  ["ComparisonPrecedence", "LogicalConjunctionPrecedence", "none", [
    "==",
    "!=",
    "===",
    "!==",
    "<",
    "<=",
    ">",
    ">=",
  ]],
  ["NilCoalescingPrecedence", "ComparisonPrecedence", "right", ["??"]],
  ["CastingPrecedence", "NilCoalescingPrecedence", "none", []],
  ["RangeFormationPrecedence", "CastingPrecedence", "none", ["...", "..<"]],
  ["AdditionPrecedence", "RangeFormationPrecedence", "left", [
    "+",
    "-",
    "&+",
    "&-",
    "++",
    "|",
    "~",
    // Not Swift's either: a map merged with another.
    "<|",
    "|>",
  ]],
  ["MultiplicationPrecedence", "AdditionPrecedence", "left", [
    "*",
    "/",
    "%",
    "&",
    "&*",
    "&/",
  ]],
  ["BitwiseShiftPrecedence", "MultiplicationPrecedence", "none", [
    "<<",
    ">>",
    "&<<",
    "&>>",
  ]],
  // Not Swift's: `**` and `&**`, which core gives functions to, as a
  // program gives its own operators.
  ["ExponentiationPrecedence", "MultiplicationPrecedence", "right", [
    "**",
    "&**",
  ]],
];
const RANGE_GROUP = "RangeFormationPrecedence";
// The group of `a as T`.
const CASTING_GROUP = "CastingPrecedence";
// The group of `cond ? a : b`, below every operator but assignment.
const TERNARY_GROUP = "TernaryPrecedence";
// The operators that are declared from the start, and have functions as
// declared ones do: those of core.
export const DECLARED_INFIX = ["**", "&**", "<|", "|>"];
// The operators between two values that are built in.
export const BUILTIN_INFIX = SWIFT_GROUPS.flatMap((g) => g[3]).filter((o) =>
  !DECLARED_INFIX.includes(o)
);
// The operators before a value that are built in.
// The operator of `...xs` where it is the elements of `xs`, and not a range.
export const SPREAD = "spread";

export function spreads(e: Expr): e is Expr & { k: "unary" } {
  return e.k === "unary" && e.op === SPREAD;
}

// `...m` among the entries of a map, which has no value of its own.
export function spreadEntry(e: Expr): MapEntry {
  return { key: e, value: { k: "bool", pos: e.pos, value: true } };
}

const PREFIX = ["-", "+", "!", "~", "...", "..<"];
// What a declared operator becomes the method of, if it is one of these.
export const INFIX_METHODS: Record<string, string> = {
  "+": "plus",
  "-": "minus",
  "*": "times",
  "/": "div",
  "%": "rem",
  "&+": "plusNocheck",
  "&-": "minusNocheck",
  "&*": "timesNocheck",
  "&/": "divNocheck",
  "++": "concat",
};
// The method that `name`, `infix+` or `prefix-`, is the function of.
export function operatorMethod(name: string): string | undefined {
  if (name.startsWith("infix")) return INFIX_METHODS[name.slice(5)];
  if (name.startsWith("prefix")) return PREFIX_METHODS[name.slice(6)];
  return undefined;
}
export const PREFIX_METHODS: Record<string, string> = {
  "-": "unaryMinus",
  "+": "unaryPlus",
};

// How a message shows the token `t`: a number as it is written, and what a
// `Bytes` literal holds as the text that its bytes are.
function shownTok(t: Tok): string {
  if (t.k === "eof") return "end of file";
  if (t.k === "regexp") {
    const cut = t.text.indexOf("/");
    return "`" + t.text.slice(cut) + "/" + t.text.slice(0, cut) + "`";
  }
  if (t.k !== "str") return "`" + (t.raw ?? t.text) + "`";
  const bytes = Uint8Array.from(t.text, (c) => c.charCodeAt(0));
  return "`" + (new TextDecoder().decode(bytes) || "''") + "`";
}

// Words that other languages have where tsugi has something else, and what
// that is. Each is a name like any other, so it is spoken of only where the
// program cannot be read.
const NO_FN = "a function is declared with `let`, " +
  "`let name(x:T):R { ... }`, and written as a value in braces, " +
  "`{ x in ... }`";
const NO_TRAIT = "what types have in common is declared with `trait`, " +
  "`trait Name { ... }`";
const NO_THROW = "what may fail gives a `Result`, and `.err(e)` where it does";
// What is declared at the top of a file and nowhere else.
const AT_TOP = [
  "struct",
  "union",
  "enum",
  "trait",
  "extend",
  "typealias",
  "use",
  "import",
  "export",
];
const ELSE_IF = "it is written `else if`";
const FOREIGN: Record<string, string> = {
  func: NO_FN,
  function: NO_FN,
  fun: NO_FN,
  def: NO_FN,
  class: "a type with fields is declared with `struct`, " +
    "`struct Name { .field:T }`",
  interface: NO_TRAIT,
  protocol: NO_TRAIT,
  guard: "`if let x = y { ... }` goes on where there is a value, and " +
    "`if !cond { return }` leaves",
  where: "a `for` over some of `xs` is `for x in xs.filter { ... }`, or " +
    "has an `if` in it",
  const: "`let name = value` declares what does not change, and `var` " +
    "what does",
  mut: "`var name = value` declares what changes",
  elif: ELSE_IF,
  elsif: ELSE_IF,
  elseif: ELSE_IF,
  switch: "it is written `match x { ... }`",
  foreach: "it is written `for x in xs { ... }`",
  and: "it is written `&&`",
  or: "it is written `||`",
  not: "it is written `!`",
  throw: NO_THROW,
  raise: NO_THROW,
  catch: "`match` takes a `Result` apart, `.ok(x) => ...` and " +
    "`.err(e) => ...`",
  impl: "`extend Type:Trait { ... }` gives a type what a trait asks for",
};
const NO_WHERE = "there is no `where`: what a type parameter must be is " +
  "said where it is named, as in `<T:Comparable>`";
const NO_ARROW = "there is no `->`: what a function gives is written after " +
  "`:`, `let name(x:T):R { ... }`";
const NO_DO = "there is no `do { ... } while c`: it is written " +
  "`while true { ...; if !c { break } }`";

// The declaration of a precedence group or an operator that begins at
// token `j`, at the start of a line, if one does: what it declares, and
// the token after it.
export function operatorDecl(
  toks: Tok[],
  j: number,
): { end: number; group?: Group; op?: OpDecl } | undefined {
  const t = toks[j];
  if (t.k !== "lower" || (j > 0 && toks[j - 1].pos.line === t.pos.line)) {
    return undefined;
  }
  const isOp = (k: number, text: string) =>
    toks[k].k === "op" && toks[k].text === text;
  if (
    t.text === "precedencegroup" && toks[j + 1].k === "upper" &&
    isOp(j + 2, "{")
  ) {
    const group: Group = {
      name: toks[j + 1].text,
      pos: toks[j + 1].pos,
      higher: [],
      lower: [],
      assoc: "none",
    };
    let k = j + 3;
    const said: string[] = [];
    while (!isOp(k, "}")) {
      const key = toks[k];
      const keys = ["higherThan", "lowerThan", "associativity", "assignment"];
      if (key.k !== "lower" || !keys.includes(key.text) || !isOp(k + 1, ":")) {
        fail(
          key.pos,
          "a precedence group says `higherThan:`, `lowerThan:`, " +
            "`associativity:` or `assignment:`, found " + shownTok(key),
        );
      }
      if (said.includes(key.text)) {
        fail(key.pos, "`" + key.text + "` is said twice");
      }
      said.push(key.text);
      k += 2;
      const v = toks[k];
      if (key.text === "associativity") {
        if (v.k !== "lower" || !["left", "right", "none"].includes(v.text)) {
          fail(v.pos, "`associativity:` is `left`, `right` or `none`");
        }
        group.assoc = v.text;
        k++;
      } else if (key.text === "assignment") {
        if (v.k !== "kw" || (v.text !== "true" && v.text !== "false")) {
          fail(v.pos, "`assignment:` is `true` or `false`");
        }
        k++;
      } else {
        const names = key.text === "higherThan" ? group.higher : group.lower;
        while (true) {
          if (toks[k].k !== "upper") {
            fail(
              toks[k].pos,
              "expected the name of a precedence group, found " +
                shownTok(toks[k]),
            );
          }
          names.push(toks[k++].text);
          if (!isOp(k, ",")) break;
          k++;
        }
      }
    }
    return { end: k + 1, group };
  }
  const fixes = ["infix", "prefix", "postfix"];
  if (
    fixes.includes(t.text) && toks[j + 1].k === "lower" &&
    toks[j + 1].text === "operator"
  ) {
    const o = toks[j + 2];
    if (o.k !== "op" || o.fix === undefined) {
      fail(o.pos, "expected an operator, found " + shownTok(o));
    }
    const op: OpDecl = {
      text: o.text,
      pos: o.pos,
      fix: t.text as Fix,
      group: "",
    };
    let k = j + 3;
    if (t.text === "infix") {
      op.group = "DefaultPrecedence";
      if (isOp(k, ":")) {
        if (toks[k + 1].k !== "upper") {
          fail(
            toks[k + 1].pos,
            "expected the name of a precedence group, found " +
              shownTok(toks[k + 1]),
          );
        }
        op.group = toks[k + 1].text;
        k += 2;
      }
    }
    return { end: k, op };
  }
  return undefined;
}

// The precedence groups and operators a file declares.
export function declarations(toks: Tok[]): Operators {
  const out: Operators = { groups: [], ops: [] };
  for (let j = 0; j < toks.length; j++) {
    const d = operatorDecl(toks, j);
    if (d === undefined) continue;
    if (d.group) out.groups.push(d.group);
    if (d.op) out.ops.push(d.op);
    j = d.end - 1;
  }
  return out;
}

// What the parser knows of operators: the group of each binary one, those
// before and after a value, and for each group those it binds tighter
// than, all the way down.
type Table = {
  assoc: Map<string, string>;
  infix: Map<string, string>;
  prefix: string[];
  postfix: string[];
  below: Map<string, string[]>;
};

// Swift's groups and the built-in operators, with what `decls` adds.
function operatorTable(decls: Operators[]): Table {
  const groups: Group[] = [];
  const infix = new Map<string, string>();
  const pos: Pos = { line: 0, col: 0 };
  for (const [name, above, assoc, ops] of SWIFT_GROUPS) {
    groups.push({ name, pos, higher: above ? [above] : [], lower: [], assoc });
    for (const op of ops) infix.set(op, name);
  }
  const builtin = (text: string) =>
    infix.has(text) || PREFIX.includes(text) || text === "=" ||
    text === "=>" || COMPOUND.includes(text);
  const table: Table = {
    assoc: new Map(),
    infix,
    prefix: [],
    postfix: [],
    below: new Map(),
  };
  const ops: OpDecl[] = [];
  for (const d of decls) {
    for (const g of d.groups) {
      if (groups.some((h) => h.name === g.name)) {
        fail(g.pos, "there is already a precedence group `" + g.name + "`");
      }
      groups.push(g);
    }
    for (const op of d.ops) {
      if (builtin(op.text)) {
        fail(op.pos, "`" + op.text + "` is built in");
      }
      const same = ops.find((o) => o.text === op.text && o.fix === op.fix);
      if (same !== undefined && same.group !== op.group) {
        fail(op.pos, "`" + op.text + "` is already declared");
      }
      ops.push(op);
    }
  }
  const named = (name: string, at: Pos) => {
    if (!groups.some((g) => g.name === name)) {
      fail(at, "there is no precedence group `" + name + "`");
    }
  };
  // Each group's edges down: those it names above, and those that name
  // it below them.
  const down = new Map<string, string[]>();
  for (const g of groups) down.set(g.name, []);
  for (const g of groups) {
    table.assoc.set(g.name, g.assoc);
    for (const h of g.higher) {
      named(h, g.pos);
      down.get(g.name)!.push(h);
    }
    for (const h of g.lower) {
      named(h, g.pos);
      down.get(h)!.push(g.name);
    }
  }
  for (const g of groups) {
    const seen: string[] = [];
    const visit = (name: string) => {
      for (const h of down.get(name)!) {
        if (seen.includes(h)) continue;
        seen.push(h);
        visit(h);
      }
    };
    visit(g.name);
    if (seen.includes(g.name)) {
      fail(g.pos, "precedence group `" + g.name + "` is above itself");
    }
    table.below.set(g.name, seen);
  }
  for (const op of ops) {
    if (op.fix === "infix") {
      named(op.group, op.pos);
      infix.set(op.text, op.group);
    } else if (op.fix === "prefix") table.prefix.push(op.text);
    else table.postfix.push(op.text);
  }
  return table;
}

const COMPOUND = [
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "++=",
  "&=",
  "|=",
  "~=",
  "<<=",
  ">>=",
  "&+=",
  "&-=",
  "&*=",
  "&/=",
  "&<<=",
  "&>>=",
  "**=",
  "&**=",
  "<|=",
  "|>=",
  "??=",
];

// The types the compiler itself has, which core does not declare: `STD::`
// before one adds nothing, and `STD::F64` is `F64`.
const BUILT_IN_TYPES = [
  ...Object.keys(INT_TYPES),
  "Bool",
  "Byte",
  "Bytes",
  "Array",
  "Float64",
  "F64",
  "Float32",
  "F32",
  "Unit",
];

// Expressions that end in `}` and can stand as a statement without `;`.
function blockLike(e: Expr): boolean {
  return e.k === "if" || e.k === "match" || e.k === "block" ||
    e.k === "while" || e.k === "for";
}

// `modName` is "" for the file being compiled and the import name for any
// other; it prefixes the full name of everything the file declares.
export function parse(
  toks: Tok[],
  modName: string,
  library = false,
  imported: Operators[] = [],
): Program {
  let i = 0;
  // The operators of the modules this one uses, and its own.
  const table = operatorTable([...imported, declarations(toks)]);
  const mod: Module = { name: modName, imports: [], ids: [] };
  if (library) mod.library = true;

  // At `module.Name`: a lower-case name, a dot, an upper-case name; or at
  // `STD::Name`, a name of the standard library.
  function atQualified(j = i): boolean {
    if (atStd(j) && toks[j + 2].k === "upper") return true;
    return toks[j].k === "lower" && toks[j + 1].k === "op" &&
      toks[j + 1].text === "." && toks[j + 2].k === "upper";
  }
  function atStd(j = i): boolean {
    return toks[j].k === "upper" && toks[j].text === "STD" &&
      toks[j + 1].k === "op" && toks[j + 1].text === "::";
  }
  // Consumes the `module.` or `STD::` of a qualified name, if there is one.
  // `STD` is no module: it stands for core, and is a namespace alone.
  function qualifier(): string | undefined {
    if (!atQualified()) {
      if (at("upper", "STD")) noStd();
      return undefined;
    }
    i += 2;
    const q = toks[i - 2].text;
    return q === "STD" && BUILT_IN_TYPES.includes(toks[i].text) ? undefined : q;
  }
  function noStd(): never {
    fail(
      toks[i].pos,
      "`STD` is the namespace of the standard library: `STD::name`",
    );
  }
  // The name a declaration gives, which may not be `STD`.
  function declared(what: string): Tok {
    if (at("upper", "STD")) noStd();
    return expect("upper", undefined, what);
  }

  function at(k: TokKind, text?: string): boolean {
    return toks[i].k === k && (text === undefined || toks[i].text === text);
  }
  // How a message shows the token `t`, and of the end of the file which
  // bracket is still open there: the one opened last.
  function describe(t: Tok): string {
    if (t.k !== "eof") return shownTok(t);
    const open: Tok[] = [];
    for (const one of toks) {
      if (one.k !== "op") continue;
      if (["{", "(", "["].includes(one.text)) open.push(one);
      else if (["}", ")", "]"].includes(one.text)) open.pop();
    }
    const last = open.pop();
    return shownTok(t) +
      (last === undefined
        ? ""
        : ": the `" + last.text + "` of line " + last.pos.line +
          " is not closed");
  }
  // Fails if `t` is a word of another language.
  function foreign(t: Tok) {
    if (t.k === "lower" && Object.hasOwn(FOREIGN, t.text)) {
      fail(t.pos, "there is no `" + t.text + "`: " + FOREIGN[t.text]);
    }
  }
  // Fails if what cannot be read here is a word of another language, or
  // comes after one, or begins a comment of one.
  function stray() {
    const t = toks[i];
    if (t.k === "op" && t.text.startsWith("/*")) {
      fail(t.pos, NO_BLOCK_COMMENT);
    }
    if (t.text === "where" && toks[i + 1].k === "upper") {
      fail(t.pos, NO_WHERE);
    }
    if (["and", "or", "catch", "where"].includes(t.text)) foreign(t);
    if (t.k === "op" && t.text === "->") fail(t.pos, NO_ARROW);
    if (t.k === "kw" && t.text === "while" && i > 0 && closed()) {
      fail(t.pos, NO_DO);
    }
    // `a` and then `as T` on a line of its own: a line that begins with
    // `as` is a statement, for `as` may be a name.
    if (
      t.k !== "op" && t.k !== "eof" && i > 1 && !newline() &&
      toks[i - 1].k === "lower" && toks[i - 1].text === "as" &&
      toks[i - 1].pos.line > toks[i - 2].pos.line
    ) {
      fail(toks[i - 1].pos, "`as` goes on the line of the value it asks");
    }
    if (t.k !== "op" && t.k !== "eof" && i > 0 && !newline()) {
      foreign(toks[i - 1]);
    }
  }
  function expect(k: TokKind, text: string | undefined, what: string): Tok {
    if (!at(k, text)) {
      stray();
      const small = k === "upper" && at("lower");
      fail(
        toks[i].pos,
        "expected " + what + ", found " + describe(toks[i]) +
          (small ? ": such a name begins with a capital" : ""),
      );
    }
    return toks[i++];
  }
  function op(text: string): Tok {
    return expect("op", text, "`" + text + "`");
  }
  // Whether what was read last ended at a `}`: an `if` written with
  // braces does, and one written `cond ? a : b` need not.
  function closed(): boolean {
    return toks[i - 1].k === "op" && toks[i - 1].text === "}";
  }
  function accept(text: string): boolean {
    if (at("op", text)) {
      i++;
      return true;
    }
    return false;
  }

  // `<<`, `>>`, `<<=`, `>>=` and `??=` are each two tokens with nothing
  // between them: whether the next token and the one after make one of those.
  function shifted(): boolean {
    const t = toks[i];
    if (t.k !== "op" || !["<", ">", "??"].includes(t.text)) return false;
    const u = toks[i + 1];
    return u.k === "op" &&
      (t.text === "??"
        ? u.text === "="
        : u.text === t.text || u.text === t.text + "=") &&
      u.pos.line === t.pos.line && u.pos.col === t.pos.col + t.text.length;
  }
  // The operator that is next, if the next token is an operator at all.
  function operator(): string {
    return shifted() ? toks[i].text + toks[i + 1].text : toks[i].text;
  }

  // The end of a line ends a statement, so a line that could begin a new
  // one is not read as more of the expression before it. Inside parentheses
  // and brackets there are no statements and line ends mean nothing:
  // `quiet` counts how many of those we are inside, within the nearest block.
  let quiet = 0;
  // How many times `[:]` has been read.
  let empties = 0;
  // `bare`: we are in the condition of an `if` or `while`, the value a
  // `match` or `for` goes over, where a `{` begins the body and not a
  // closure handed to a call. Parentheses, brackets and braces end that.
  let bare = false;
  function plain(): Expr {
    const outer = bare;
    bare = true;
    const e = expr();
    bare = outer;
    return e;
  }
  // Runs `f` between brackets of some kind, where line ends mean nothing.
  function within<T>(f: () => T): T {
    const outer = bare;
    bare = false;
    quiet++;
    const made = f();
    quiet--;
    bare = outer;
    return made;
  }
  function newline(): boolean {
    return i > 0 && toks[i].pos.line > toks[i - 1].pos.line;
  }
  function fresh(): boolean {
    return quiet === 0 && newline();
  }
  // What ends a declaration or statement: `;`, or the line, or the block.
  function end() {
    if (accept(";")) return;
    if (at("op", "}") || at("eof") || newline()) return;
    stray();
    fail(
      toks[i].pos,
      "expected `;` or a new line, found " + describe(toks[i]),
    );
  }

  // Parses `open item, item, close` with an optional trailing comma.
  function list<T>(open: string, close: string, item: () => T): T[] {
    const items: T[] = [];
    op(open);
    within(() => {
      while (!at("op", close)) {
        items.push(item());
        if (accept(",")) continue;
        noComma(close);
        break;
      }
    });
    op(close);
    return items;
  }

  // After an item of a list that no comma follows: fails if another one is
  // on the next line, where `close` could be.
  function noComma(close: string) {
    const next = toks[i];
    if (
      !at("op", close) && next.k !== "eof" &&
      next.pos.line > toks[i - 1].pos.line
    ) {
      fail(
        next.pos,
        "expected `,` or `" + close + "`, found " + describe(next) +
          ": a comma goes between two, on lines of their own too",
      );
    }
  }

  // The `:` after `name`, which is what `what` is called and needs its type.
  function typed(what: string, name: string, close: string) {
    if (at("op", ",") || at("op", close) || at("op", "=")) {
      fail(toks[i].pos, what + " has its type after it: `" + name + ":T`");
    }
    op(":");
  }

  // Where the type that starts at token `j` ends, or -1 if none starts
  // there. It looks without reading: an expression may begin as a type
  // does, `Pair<Bytes, I64>.name`, or as a comparison does, `a < b`.
  function typeEnd(j: number, key = false): number {
    j = oneEnd(j, key);
    while (
      j >= 0 && toks[j].k === "op" && toks[j].text === "&" && joinsAt(j + 1)
    ) j = oneEnd(j + 1, key);
    return j;
  }

  // Whether a type begins at token `j` after an `&`: a trait, or several in
  // parentheses.
  function joinsAt(j: number): boolean {
    return toks[j].k === "upper" || toks[j].text === "(" ||
      toks[j].k === "lower" && toks[j + 1].text === ".";
  }

  function oneEnd(j: number, key: boolean): number {
    const isOp = (j: number, text: string) =>
      toks[j].k === "op" && toks[j].text === text;
    // After a list of types from the bracket at `j` to its `close`.
    const listEnd = (j: number, close: string): number => {
      j++;
      while (!isOp(j, close)) {
        j = typeEnd(j);
        if (j < 0) return -1;
        if (!isOp(j, ",")) break;
        j++;
      }
      return isOp(j, close) ? j + 1 : -1;
    };
    if (isOp(j, "[")) {
      j = typeEnd(j + 1, true);
      if (j >= 0 && isOp(j, ":")) {
        j = isOp(j + 1, "]") ? j + 1 : typeEnd(j + 1);
      }
      if (j < 0 || !isOp(j, "]")) return -1;
      j++;
    } else if (isOp(j, "(")) {
      // One type in parentheses, or the members of a tuple.
      j++;
      while (!isOp(j, ")")) {
        if (toks[j].k === "lower" && isOp(j + 1, ":")) j += 2;
        j = typeEnd(j);
        if (j < 0) return -1;
        if (!isOp(j, ",")) break;
        j++;
      }
      if (!isOp(j, ")")) return -1;
      j++;
      // `(A, B):R` is a function.
      if (!key && isOp(j, ":")) {
        j = typeEnd(j + 1);
        if (j < 0) return -1;
      }
    } else {
      if (
        toks[j].k === "lower" && isOp(j + 1, ".") && toks[j + 2].k === "upper"
      ) {
        j += 2;
      }
      if (toks[j].k !== "upper") return -1;
      j++;
      if (isOp(j, "<")) {
        j = listEnd(j, ">");
        if (j < 0) return -1;
      }
    }
    while (isOp(j, "?") || isOp(j, "??")) j++;
    return j;
  }

  // Whether `Shape & Named` is here, in `[Shape & Named]()`: nothing else that
  // is of two bare names of types joins them, and is all that is in brackets.
  function atJoined(): boolean {
    const isOp = (j: number, all: string[]) =>
      toks[j].k === "op" && all.includes(toks[j].text);
    if (toks[i].k !== "upper" && !atQualified()) return false;
    const one = oneEnd(i, false);
    if (one < 0 || !isOp(one, ["&"])) return false;
    const end = typeEnd(i);
    return end > one && isOp(end, ["]", ":", ")", ","]);
  }

  // Whether token `j` is the `{` of `{ field: ...`.
  function recordAt(j: number): boolean {
    return toks[j].k === "op" && toks[j].text === "{" &&
      toks[j + 1].k === "lower" && toks[j + 2].k === "op" &&
      toks[j + 2].text === ":";
  }

  // Whether the `<` here opens the arguments of a type: they must be
  // types, and what follows their `>` must be something that cannot
  // follow a comparison.
  function atTypeArgs(): boolean {
    if (!at("op", "<")) return false;
    if (toks[i + 1].k === "op" && toks[i + 1].text === ">") return false;
    const end = oneEnd(i - 1, false);
    if (end < 0 || toks[end].k !== "op") return false;
    // `Name<A> { field: ...` is a record, as `Name { field: ...` is, and any
    // other `{` begins a closure that is given to it.
    if (toks[end].text === "{") return recordAt(end) || !bare;
    return [".", "]", ":", ",", ")", "(", "::"].includes(toks[end].text);
  }

  // A type, and after it any number of `?`: `T?` is `Option<T>`.
  // `key` is set for the key of `[K:V]`, whose colon is the map's: there
  // `(A, B):R` is not read as a function, but a tuple and what it is the
  // key of. One type in parentheses, or none, is no key that is written,
  // so `[(A):R]` and `[():R]` are arrays of functions.
  // `cast` is set for the type of `a as T`, where a `?` with space on both
  // sides is not the type's: `a as I64 ?? 0`.
  function typeExpr(key = false, cast = false): TypeExpr {
    const { pos } = toks[i];
    const first = oneType(key, cast);
    if (cast || !at("op", "&")) return first;
    // `A & B`, what is of all of these traits.
    const args = [first];
    while (accept("&")) args.push(oneType(key, cast));
    const all = args.flatMap((t) => {
      if (t.k === "name" && t.name === "&") return t.args;
      if (t.k === "name" && !t.std && !["Array", "Unit"].includes(t.name)) {
        return [t];
      }
      return fail(
        t.pos,
        t.k === "name" && t.name === "Option"
          ? "`&` joins traits: an optional of them is `(A & B)?`"
          : "`&` joins traits, as in `A & B`",
      );
    });
    const t = { k: "name" as const, pos, name: "&", args: all };
    program.joins.push({ mod, t });
    return t;
  }

  function oneType(key: boolean, cast: boolean): TypeExpr {
    let t = typeAtom(key);
    while (
      (at("op", "?") || at("op", "??") || at("op", "^")) &&
      !(cast && toks[i].fix === "infix")
    ) {
      const twice = toks[i].text === "??";
      const pos = toks[i++].pos;
      if (toks[i - 1].text === "^") {
        t = { k: "name", pos, name: "Link", args: [t], std: true };
        continue;
      }
      t = { k: "name", pos, name: "Option", args: [t], std: true };
      if (twice) t = { k: "name", pos, name: "Option", args: [t], std: true };
    }
    return t;
  }

  function typeAtom(key: boolean): TypeExpr {
    // `[T]` is `Array<T>`, `[K:V]` is `Dict<K, V>` and `[T:]` is `Set<T>`.
    if (at("op", "[")) {
      const pos = toks[i++].pos;
      const first = typeExpr(true);
      if (accept(":")) {
        if (accept("]")) {
          return { k: "name", pos, name: "Set", args: [first], std: true };
        }
        const value = typeExpr();
        op("]");
        return {
          k: "name",
          pos,
          name: "Dict",
          args: [first, value],
          std: true,
        };
      }
      op("]");
      return { k: "name", pos, name: "Array", args: [first] };
    }
    // Parentheses group, `((I64):I64)?`, and with two types or more
    // they make a tuple: `(I64, Bytes)`, `(name:Bytes, value:I64)`.
    // Followed by `:` and a type they are the parameters of a function:
    // `(I64, I64):Bool`.
    if (at("kw", "fn")) noFn();
    if (at("op", "(")) {
      const pos = toks[i++].pos;
      const labels: string[] = [];
      const args: TypeExpr[] = [];
      const vars: boolean[] = [];
      while (!at("op", ")")) {
        const l = fieldLabel();
        if (l !== undefined) labels.push(l);
        vars.push(at("kw", "var"));
        if (at("kw", "var")) i++;
        args.push(typeExpr());
        if (accept(",")) continue;
        noComma(")");
        break;
      }
      op(")");
      const tuple = args.length > 1 || labels.length > 0;
      if (!(key && tuple) && at("op", ":")) {
        if (labels.length > 0) {
          fail(pos, "the parameters of a function type have no names");
        }
        i++;
        return {
          k: "fn",
          pos,
          params: args,
          ret: typeExpr(),
          vars: vars.includes(true) ? vars : undefined,
        };
      }
      if (vars.includes(true)) {
        fail(pos, "only a parameter of a function type is declared `var`");
      }
      if (args.length === 0) return { k: "name", pos, name: "Unit", args };
      if (args.length === 1 && labels.length === 0) return args[0];
      tupleShape(pos, args.length, labels);
      return {
        k: "name",
        pos,
        name: "Tuple" + args.length,
        args,
        std: true,
        labels: labels.length > 0 ? labels : undefined,
      };
    }
    const pos = toks[i].pos;
    const q = qualifier();
    const t = expect("upper", undefined, "a type name");
    const args = at("op", "<") ? list("<", ">", () => typeExpr()) : [];
    return { k: "name", pos, name: t.text, mod: q, args };
  }

  // Optional `<A, B>` after the name of a generic type or function.
  function typeParams(): TypeParam[] {
    if (!at("op", "<")) return [];
    return list("<", ">", (): TypeParam => {
      const t = declared("a type parameter name");
      const bounds = accept(":") ? traitRefs() : [];
      return { name: t.text, pos: t.pos, bounds };
    });
  }

  // `A & B`, the traits that a type must have, all of them.
  function traitRefs(): TraitRef[] {
    const all = [traitRef()];
    while (accept("&")) all.push(traitRef());
    if (at("op", "+")) {
      fail(toks[i].pos, "traits are joined with `&`, as in `A & B`");
    }
    return all;
  }

  function traitRef(): TraitRef {
    const pos = toks[i].pos;
    const q = qualifier();
    const t = expect("upper", undefined, "a trait name");
    const args = at("op", "<") ? list("<", ">", () => typeExpr()) : [];
    return { name: t.text, mod: q, pos, args };
  }

  // A parameter may begin with `var`, which lets the body assign to it,
  // or with `let`, which says what it is anyway.
  function paramWord(): boolean {
    if (at("kw", "var")) {
      i++;
      return true;
    }
    if (at("kw", "let")) i++;
    return false;
  }

  // Whether the type `t` is written with the name `name` in it.
  function mentions(t: TypeExpr, name: string): boolean {
    if (t.k === "fn") {
      return t.params.some((p) => mentions(p, name)) ||
        (t.ret !== undefined && mentions(t.ret, name));
    }
    return (t.mod === undefined && t.name === name) ||
      t.args.some((a) => mentions(a, name));
  }

  // The type parameters of the extension we are in.
  let extending: TypeParam[] = [];

  // Whose parameters are read. Its function may give them default values,
  // `name:T = value`, and a variadic last one, `name:T...`. A default is a
  // hidden function that takes nothing. That of a declared function, or of
  // a closure at the top of a file, is a function there, and sees what the
  // top of the file sees. In a body it is a closure that a hidden `let` in
  // `into`, before the function, names, and sees what is there. The
  // parameters before its own that it names are its own parameters, by the
  // same names, which a call is given the values of.
  // Or else why it gives neither, or, as a string, no default value.
  type Taker =
    | { name: string; tparams: TypeParam[]; into?: Stmt[] }
    | string
    | ((what: string) => string);

  // The names of variables, and of fields with their dots, that have been
  // read since each of these was begun, innermost last.
  const noted: Set<string>[] = [];
  function note(name: string) {
    for (const s of noted) s.add(name);
  }
  // Runs `f`, and says which names it read.
  function noting<T>(f: () => T): { made: T; names: Set<string> } {
    const names = new Set<string>();
    noted.push(names);
    const made = f();
    noted.pop();
    return { made, names };
  }

  // What a default value may use of what is declared before it.
  type Before = {
    name: string;
    pos: Pos;
    ty?: TypeExpr;
    mut?: boolean;
    place?: string;
  };

  // Tells the hidden functions `defaults` the `names` of the parameters or
  // the fields they belong to: each sees those before its own.
  function among(names: string[], defaults: (string | undefined)[]) {
    for (const d of defaults) {
      const made = d === undefined
        ? undefined
        : program.fns.findLast((f) => f.name === d);
      if (made !== undefined) made.among = names;
    }
  }

  // What follows the name `p` of a parameter and its type `of`: a default
  // value, or the mark of a variadic one. `before` are those before it.
  function paramRest(
    owner: Taker,
    p: Tok,
    mut: boolean,
    of: TypeExpr,
    before: Before[],
  ): { ty: TypeExpr; default?: string; variadic?: boolean } {
    if (at("op", "=")) {
      const pos = toks[i++].pos;
      if (typeof owner === "string") fail(pos, owner);
      if (typeof owner === "function") {
        fail(pos, owner("has default values"));
      }
      if (mut) {
        fail(
          pos,
          "a parameter declared `var` is the caller's variable, and has " +
            "no default",
        );
      }
      const wasAsync = inAsync;
      if (owner.into !== undefined) inAsync = false;
      placed(before);
      const outer = given;
      given = before;
      const counted = before.some((b) => b.place !== undefined);
      if (counted) closures.push(-2);
      const { made: value, names } = noting(expr);
      if (counted) closures.pop();
      given = outer;
      inAsync = wasAsync;
      const uses = before.map((b) => ({ ...b, name: b.place ?? b.name }))
        .filter((b) => names.has(b.name));
      // The place keeps apart the functions of one name that types have.
      const short = owner.name + "%" + p.pos.line + "." + p.pos.col +
        "%default." + p.text;
      const body: Expr = { k: "block", pos, stmts: [], tail: value };
      if (owner.into !== undefined) {
        const params = uses.map((b) => ({
          name: b.name,
          pos: b.pos,
          ann: b.ty,
        }));
        const init: Expr = { k: "lambda", pos, params, ret: of, body };
        owner.into.push({ k: "let", pos, name: short, init, mut: false });
        return { ty: of, default: short };
      }
      program.fns.push({
        name: qualify(modName, short),
        short,
        mod,
        pos,
        tparams: [...extending, ...owner.tparams].filter((t) =>
          [of, ...uses.map((b) => b.ty!)].some((ty) => mentions(ty, t.name))
        ),
        params: uses.map((b) => ({ name: b.name, pos: b.pos, ty: b.ty! })),
        ret: of,
        body,
      });
      return { ty: of, default: qualify(modName, short) };
    }
    if (!accept("...")) return { ty: of };
    if (typeof owner === "function") fail(p.pos, owner("is variadic"));
    if (mut) {
      fail(
        toks[i - 1].pos,
        "a variadic parameter is an array the call makes, and is not " +
          "declared `var`",
      );
    }
    if (at("op", "=")) {
      fail(toks[i].pos, "a variadic parameter has no default: it is empty");
    }
    // `zs: T...` is a `[T]` of the arguments that follow the others.
    const ty: TypeExpr = { k: "name", pos: p.pos, name: "Array", args: [of] };
    return { ty, variadic: true };
  }

  // The parameters of a declared function, or of one that is a value.
  function params(owner: Taker): Param[] {
    const before: Param[] = [];
    const ps = list("(", ")", (): Param => {
      if (at("kw", "self")) {
        fail(
          toks[i].pos,
          "`self` is not written as a parameter: a function called on a " +
            "value is declared with a dot, `let .name(...)`",
        );
      }
      const mut = paramWord();
      const p = expect("lower", undefined, "a parameter name");
      typed("a parameter", p.text, ")");
      const of = typeExpr();
      const rest = paramRest(owner, p, mut, of, before);
      const made = { name: p.text, pos: p.pos, mut, ...rest };
      before.push(made);
      return made;
    });
    lastOnes(ps);
    placed(ps);
    among(ps.map((p) => p.name), ps.map((p) => p.default));
    return ps;
  }

  // What is given to a parameter written `_` is known by its place alone:
  // the body says `$0`, `$1` and so on.
  function placed(ps: Before[]) {
    for (const [n, p] of ps.entries()) if (p.name === "_") p.place = "$" + n;
  }

  // The body of a function that is declared, whose parameters are `ps`.
  function bodyOf(ps: Param[]): Expr {
    const outer = given;
    given = ps;
    if (at("op", "{") && closureHead(i + 1) >= 0) {
      const none = ps.find((p) => p.place !== undefined);
      fail(
        toks[i + 1].pos,
        "only a closure names its parameters before an `in`: " +
          (none === undefined
            ? "those of a function that is declared are named in its `()`"
            : "a parameter written `_` is `" + none.place + "` here"),
      );
    }
    const body = block();
    given = outer;
    return body;
  }

  // A variadic parameter is the last one, and so are those with a default.
  function lastOnes(
    ps: { name: string; pos: Pos; default?: string; variadic?: boolean }[],
  ) {
    for (const p of ps.slice(0, -1)) {
      if (p.variadic) fail(p.pos, "a variadic parameter must be the last one");
    }
    // An argument left out is one at the end, so the parameters with a
    // default are the last ones.
    const first = ps.findIndex((p) => p.default !== undefined);
    for (const p of first < 0 ? [] : ps.slice(first)) {
      if (p.variadic) {
        fail(
          p.pos,
          "a variadic parameter cannot follow one with a default value",
        );
      }
      if (p.default === undefined) {
        fail(
          p.pos,
          "`" + p.name + "` follows a parameter with a default value, " +
            "and needs one too",
        );
      }
    }
  }

  function noFn(): never {
    return fail(
      toks[i].pos,
      "there is no `fn`: " + NO_FN,
    );
  }
  const NO_TYPE_SET = "a trait asks for no `set` of the type's own: `get " +
    "::name:Type` is what it can ask for";
  const MAKER_LET = "a constructor is declared with `let`: there is no " +
    "value yet that it could change";
  const FN_LET = "a function of a type is declared with `let`: only " +
    "`var .name(...)`, which changes the value it is called on, is " +
    "declared with `var`";

  // What `$` and `$0` mean where we are. `owner` is the declared function
  // whose body this is. `closures` has one entry per closure we are
  // inside, innermost last: the highest `$n` its body has used so far, -1
  // for none, or -2 if it names its parameters.
  type Owner = { kind: "fn" | "method" | "static"; name: string };
  let owner: Owner | undefined = undefined;
  let closures: number[] = [];
  // The parameters of the declared function whose body this is, and none in
  // a closure that names its own.
  let given: Before[] = [];
  // Where `async` was written, until the function it is for is read, and
  // whether what is being read is the body of such a function: only there
  // is there an `await`. `made` numbers the names awaits.ts makes, from 0
  // in each declared function.
  let asyncAt: Pos | undefined = undefined;
  let inAsync = false;
  const made = { n: 0 };
  const ASYNC = "`async` is for a function with a body: " +
    "`async let name() { ... }`, or a closure, `async { ... }`";
  const promised = (t: TypeExpr, pos: Pos): TypeExpr => ({
    k: "name",
    pos,
    name: "Promise",
    args: [t],
    std: true,
  });
  // `self`, where a closure is in a function that has one.
  const selfName = () => owner?.kind === "method" ? ["self"] : [];
  // `async`, if it is here, which is to be before `let` and a function.
  function asyncWord() {
    if (!at("kw", "async")) return;
    asyncAt = toks[i++].pos;
    const { text } = toks[i];
    const own = toks[i + 1]?.k === "op" && toks[i + 1].text === ".";
    if (own && text === "var") {
      fail(
        asyncAt,
        "an `async` function is no `var .name()`: what it is called on is " +
          "not there to change once the call has returned",
      );
    }
    if (own && (text === "get" || text === "set")) {
      fail(
        asyncAt,
        "a property is not `async`: it is a function that waits, " +
          "`async let .name():T { ... }`",
      );
    }
    if (!at("kw", "let")) fail(asyncAt, ASYNC);
  }
  // An `async` function takes nothing declared `var`.
  function asyncParams(ps: { mut?: boolean; pos: Pos }[]) {
    const changed = ps.find((p) => p.mut);
    if (changed !== undefined) {
      fail(
        changed.pos,
        "an `async` function has no `var` parameter: the caller's " +
          "variable is not there to change once the call has returned",
      );
    }
  }
  // What followed `async` was to be a function, which takes it.
  function asyncTaken() {
    if (asyncAt !== undefined) fail(asyncAt, ASYNC);
  }

  // The rest of `let name<T>(params):Ret { body }`, from the name on.
  // `kind` says whose function it is: nobody's, every value's of a type
  // (`let .name`), which gives it `self`, or the type's own (`let ::name`).
  // `changes` for `var .name`, whose `self` is a `var`.
  function fnRest(
    kind: Owner["kind"],
    changes = false,
    named?: Tok,
  ): FnDecl {
    const name = named !== undefined
      ? named
      : kind === "fn"
      ? expect("lower", undefined, "a function name")
      : memberName("a function name");
    const isAsync = asyncAt !== undefined;
    asyncAt = undefined;
    const tparams = typeParams();
    const ps = params({ name: name.text || "constructor", tparams });
    if (isAsync) asyncParams(ps);
    // A constructor is known by what its parameters are called.
    const text = name.text === ""
      ? "(" + ps.map((p) => p.name + ":").join("") + ")"
      : name.text;
    if (kind === "method") ps.unshift(selfParam(name.pos, changes));
    let ret = accept(":") ? typeExpr() : undefined;
    const outer = owner;
    const inside = closures;
    const wasAsync = inAsync;
    const wasMade = made.n;
    owner = { kind, name: text };
    closures = [];
    inAsync = isAsync;
    made.n = 0;
    let body = bodyOf(kind === "method" ? ps.slice(1) : ps);
    owner = outer;
    closures = inside;
    inAsync = wasAsync;
    if (isAsync) {
      // `main` returns nothing, so an `async` one keeps its Promise.
      const main = kind === "fn" && qualify(modName, name.text) === "main" &&
        ps.length === 0 && ret === undefined;
      const given: TypeExpr = ret ??
        { k: "name", pos: name.pos, name: "Unit", args: [] };
      const names = ps.map((p) => p.place ?? p.name);
      body = rewriteAsync(body, given, names, made, main);
      if (!main) ret = promised(given, name.pos);
    }
    made.n = wasMade;
    return {
      name: qualify(modName, text),
      short: text,
      mod,
      pos: name.pos,
      tparams,
      params: ps,
      ret,
      body,
      self: kind === "method",
    };
  }

  // `(params):Ret { body }` after `let name` in a block, or after
  // `var name` anywhere: a function value that the variable holds.
  function fnValue(pos: Pos, name?: string, into?: Stmt[]): Expr {
    if (at("op", "<")) {
      fail(
        toks[i].pos,
        "a function with type parameters is declared with `let` at the " +
          "top of a file",
      );
    }
    const ps = params(
      name !== undefined && into !== undefined
        ? { name, tparams: [], into }
        : (what) => "only a function declared with `let` " + what,
    );
    const isAsync = asyncAt !== undefined;
    asyncAt = undefined;
    if (isAsync) asyncParams(ps);
    let ret: TypeExpr = accept(":")
      ? typeExpr()
      : { k: "name", pos, name: "Unit", args: [] };
    const wasAsync = inAsync;
    inAsync = isAsync;
    closures.push(-2);
    let body = bodyOf(ps);
    closures.pop();
    inAsync = wasAsync;
    if (isAsync) {
      const names = [...ps.map((p) => p.place ?? p.name), ...selfName()];
      body = rewriteAsync(body, ret, names, made, false);
      ret = promised(ret, pos);
    }
    const params_ = ps.map((p): LambdaParam => ({
      name: p.name,
      pos: p.pos,
      ann: p.ty,
      mut: p.mut,
      default: p.default,
      variadic: p.variadic,
      place: p.place,
    }));
    return { k: "lambda", pos, params: params_, ret, body, name };
  }

  // Where the `in` of a closure's parameters is, if the closure whose
  // first token is `j` names them: `x, y in` or `(x:T, y:U):R in`.
  function closureHead(j: number): number {
    const isOp = (j: number, text: string) =>
      toks[j].k === "op" && toks[j].text === text;
    const isIn = (j: number) => toks[j].k === "kw" && toks[j].text === "in";
    // A name may have `var` or `let` before it.
    const named = (j: number) =>
      toks[j].k === "kw" && (toks[j].text === "var" || toks[j].text === "let")
        ? j + 1
        : j;
    let k = named(j);
    if (toks[k].k === "lower") {
      while (toks[k].k === "lower" && isOp(k + 1, ",")) k = named(k + 2);
      return toks[k].k === "lower" && isIn(k + 1) ? k + 1 : -1;
    }
    if (!isOp(j, "(")) return -1;
    let depth = 0;
    for (;; j++) {
      if (toks[j].k === "eof") return -1;
      if (isOp(j, "(")) depth++;
      else if (isOp(j, ")") && --depth === 0) break;
    }
    j++;
    if (isOp(j, ":")) j = typeEnd(j + 1);
    return j >= 0 && isIn(j) ? j : -1;
  }

  // The `let` whose value begins at the token `at`: a closure that is there
  // may have what `owner` allows, and `given` is the first of it.
  type Named = {
    at: number;
    owner: Taker;
    given?: { pos: Pos; what: string };
  };
  let named: Named | undefined = undefined as Named | undefined;
  const ONLY_LET = (what: string) =>
    "only a closure that a `let` names " + what;

  // `{ x, y in body }`, `{ (x:T, y:U):R in body }`, or `{ body }` whose
  // parameters are `$0`, `$1` and so on, as many as the body uses.
  function closure(isAsync = false): Expr {
    const pos = toks[i].pos;
    const mine = named?.at === (isAsync ? i - 1 : i) ? named : undefined;
    const head = closureHead(i + 1);
    i++;
    const wasAsync = inAsync;
    inAsync = isAsync;
    if (head < 0) {
      closures.push(-1);
      let body = block(pos);
      const top = closures.pop()!;
      inAsync = wasAsync;
      if (isAsync) {
        body = rewriteAsync(body, undefined, selfName(), made, false);
      }
      const params: LambdaParam[] = [];
      for (let n = 0; n <= top; n++) params.push({ name: "$" + n, pos });
      return { k: "lambda", pos, params, body, implicit: true };
    }
    const params: LambdaParam[] = [];
    const before: Before[] = [];
    // The parameters that are taken apart, by the names they are given.
    const apart: { to: Names; name: string }[] = [];
    let ret: TypeExpr | undefined = undefined;
    if (at("op", "(")) {
      params.push(...list("(", ")", (): LambdaParam => {
        const word = toks[i].pos;
        const mut = paramWord();
        if (atParts(i)) {
          // `{ ((a, b), c) in ... }` names the members of a tuple, and
          // `{ (Point(x, y)) in ... }` the fields of a struct.
          if (mut) {
            fail(word, "a parameter that is taken apart is not a `var`");
          }
          const to = names();
          const name = "%t" + temps++;
          apart.push({ to, name });
          const ann = accept(":") ? typeExpr() : undefined;
          if (at("op", "=") || at("op", "...")) {
            fail(
              toks[i].pos,
              "a parameter that is taken apart has no default value and is " +
                "not variadic",
            );
          }
          return { name, pos: to.pos, ann, mut };
        }
        const p = expect("lower", undefined, "a parameter name");
        const ann = accept(":") ? typeExpr() : undefined;
        const known = [...before];
        before.push({ name: p.text, pos: p.pos, ty: ann, mut });
        if (ann === undefined) {
          if (at("op", "=")) {
            fail(
              toks[i].pos,
              "a parameter with a default value is given its type: `" +
                p.text + ":T = value`",
            );
          }
          return { name: p.text, pos: p.pos, ann, mut };
        }
        const { ty, ...rest } = paramRest(
          mine?.owner ?? ONLY_LET,
          p,
          mut,
          ann,
          known,
        );
        if (mine !== undefined && mine.given === undefined) {
          if (rest.default !== undefined) {
            mine.given = { pos: p.pos, what: "has default values" };
          } else if (rest.variadic) {
            mine.given = { pos: p.pos, what: "is variadic" };
          }
        }
        return { name: p.text, pos: p.pos, ann: ty, mut, ...rest };
      }));
      lastOnes(params);
      if (accept(":")) ret = typeExpr();
    } else {
      do {
        const mut = paramWord();
        const p = expect("lower", undefined, "a parameter name");
        params.push({ name: p.text, pos: p.pos, ann: undefined, mut });
      } while (accept(","));
    }
    if (isAsync) asyncParams(params);
    expect("kw", "in", "`in`");
    // Each name is of one parameter, whether that is taken apart or not.
    const seen = new Set<string>();
    const once = (n: Names) => {
      if (n.parts !== undefined) return n.parts.forEach(once);
      if (n.name === "_") return;
      if (seen.has(n.name!)) {
        fail(n.pos, "parameter `" + n.name + "` is defined twice");
      }
      seen.add(n.name!);
    };
    for (const p of apart.length === 0 ? [] : params) {
      once(apart.find((a) => a.name === p.name)?.to ?? p);
    }
    closures.push(-2);
    const outer = given;
    given = [];
    let body = block(pos);
    given = outer;
    closures.pop();
    if (apart.length > 0) {
      const stmts: Stmt[] = [];
      for (const { to, name } of apart) {
        const from: Expr = { k: "var", pos: to.pos, name };
        letTuple(to, from, undefined, false, stmts);
      }
      body = { k: "block", pos, stmts, tail: body };
    }
    inAsync = wasAsync;
    if (isAsync) {
      const names = [...params.map((p) => p.name), ...selfName()];
      body = rewriteAsync(body, ret, names, made, false);
      if (ret !== undefined) ret = promised(ret, pos);
    }
    return { k: "lambda", pos, params, ret, body };
  }

  // `self`, which is a `var` in a function that changes it: what it holds
  // can be changed through it, though it is never assigned to.
  function selfParam(pos: Pos, changes = false): Param {
    return {
      name: "self",
      pos,
      ty: { k: "name", pos, name: "Self", args: [] },
      mut: changes,
    };
  }

  // Refuses the name at `j` that a type is given with nothing before it, if
  // there is one: `.name` is of a value and `::name` of the type. `only` is
  // the one of the two that it can be.
  function unmarked(kw: Tok, j: number, only?: "." | "::") {
    const t = toks[j];
    if (t.k !== "lower" && !wordAt(j)) return;
    const of = (mark: string) => "`" + kw.text + " " + mark + t.text + "`";
    fail(
      t.pos,
      only === "::"
        ? "expected `::` before `" + t.text + "`: a variable is of the type, " +
          of("::")
        : only === "."
        ? "expected `.` before `" + t.text + "`: what changes a value is " +
          "called on it, " + of(".")
        : "expected `.` or `::` before `" + t.text + "`: " + of(".") +
          " is of a value of the type, and " + of("::") +
          " of the type itself",
    );
  }

  // What a property or a subscript is declared with, after its `get` or
  // `set`: where it is, what it is named, whether it is of the type and
  // not of a value, and of a subscript, what is in its `[]`.
  //   get .name:Type            set .name=value:Type
  //   get ::name:Type           set ::name=value:Type
  //   get ([i:Int64]):Type      set ([i:Int64])=value:Type
  // `ret` is the type, which a property of the type may leave out where
  // `bare`: it is what the trait says. `value` is what `set` names what is
  // assigned.
  type Accessor = {
    pos: Pos;
    name: string;
    typed: boolean;
    key?: Param;
    ret?: TypeExpr;
    value?: Param;
  };
  function accessorHead(kw: Tok, bare: boolean): Accessor {
    const sets = kw.text === "set";
    let pos = toks[i].pos;
    let name: string;
    let typed = false;
    let key: Param | undefined = undefined;
    let shown: string;
    if (atSubscript()) {
      const from = i;
      const s = subscriptKey();
      key = { name: s.key.text, pos: s.key.pos, ty: s.ty };
      name = s.text;
      shown = written(from, i);
    } else {
      if (!at("op", ".") && !at("op", "::")) unmarked(kw, i);
      typed = !accept(".");
      if (typed) accept("::");
      const m = memberName("a property name");
      pos = m.pos;
      name = m.text;
      shown = (typed ? "::" : ".") + name;
      if (at("op", "(") || at("op", "<")) {
        fail(
          kw.pos,
          "`" + kw.text + "` is of a property, which is read without `()`: " +
            "a function is declared with `let`, or with `var` if it changes " +
            "its value",
        );
      }
    }
    if (!sets) {
      if (bare && typed && at("op", "{")) return { pos, name, typed, key };
      if (!at("op", ":")) {
        fail(
          toks[i].pos,
          "expected `:` and a type, as in `get " + shown + ":T`, found " +
            describe(toks[i]),
        );
      }
      op(":");
      return { pos, name, typed, key, ret: typeExpr() };
    }
    if (!at("op", "=")) {
      fail(
        toks[i].pos,
        "expected `=` and a name for what is assigned, as in `set " + shown +
          "=value:T`, found " + describe(toks[i]),
      );
    }
    op("=");
    const v = expect("lower", undefined, "a name for what is assigned");
    op(":");
    const ret = typeExpr();
    const value: Param = { name: v.text, pos: v.pos, ty: ret };
    if (key?.name === v.text && v.text !== "_") {
      fail(v.pos, "parameter `" + v.text + "` is defined twice");
    }
    return { pos, name, typed, key, ret, value };
  }

  // `get .name:Type { ... }`: a property of every value of the type,
  // worked out each time it is read. It is a function of `self` that is
  // called without being written as a call. `get ::name:Type { ... }` is
  // one of the type itself, a function of the type.
  //
  // `set .name=value:Type { ... }` is what `x.name = v` runs, with `v` as
  // `value`: a second function, named `name=`.
  //
  // `get ([i:Int64]):Type { ... }` is what `x[i]` is. It is a function of
  // the value and of what is between the brackets, by the name `[Int64]`:
  // the type as it is written. A type may have several, of different
  // types, and `x[i]` is the one of the type that `i` has. Its `set`,
  // `[Int64]=`, is of the type and not of a value: its first parameter is
  // the variable that holds the value, by the name `self`, as if declared
  // `var`, so that `set` may give it another.
  function accessorDecl(kw: Tok, forTrait: boolean): FnDecl {
    const { pos, name, typed, key, ret, value } = accessorHead(kw, forTrait);
    const sets = value !== undefined;
    const params: Param[] = typed ? [] : [selfParam(kw.pos, sets)];
    if (key !== undefined) params.push(key);
    if (sets) params.push(value);
    const ps = typed ? params : params.slice(1);
    placed(ps);
    const short = sets ? name + "=" : name;
    const f: FnDecl = {
      name: qualify(modName, short),
      short,
      mod,
      pos,
      tparams: [],
      params,
      body: bodyOf(ps),
    };
    if (!sets) f.ret = ret;
    if (!typed && !(sets && key !== undefined)) f.self = true;
    if (!sets && key === undefined) f.prop = true;
    return f;
  }

  // A `set` goes with a `get` of the same name in the same extension or
  // trait: `x.name += 1` needs both.
  function paired(made: { name: string; pos: Pos }[], where: string) {
    for (const m of made) {
      if (!setsName(m.name)) continue;
      const name = m.name.slice(0, -1);
      if (made.some((o) => o.name === name)) continue;
      fail(
        m.pos,
        "a `set` goes with a `get` of the same name: " + where +
          " has no `get` of `" + name + "`",
      );
    }
  }
  // Whether what is next is a subscript, `([i:Int64])`.
  function atSubscript(): boolean {
    return at("op", "(") && toks[i + 1].k === "op" && toks[i + 1].text === "[";
  }

  // Whether what is next is the type that a `let` at the top of a file
  // gives something to: `Type.name`, `module.Type::name`, `[T].name`.
  function atMember(): boolean {
    return (toks[i].k === "upper" || atQualified() ||
      (at("op", "[") && toks[i + 1].k === "upper")) && !atParts(i);
  }
  // Whether a declaration by `get` or `set` is here, at the top of a file.
  // They are names too, `get(x)` and `set[i]`.
  function atAccessor(): boolean {
    if (!at("lower", "get") && !at("lower", "set")) return false;
    i++;
    const here = !newline() && atMember();
    i--;
    return here;
  }

  // The tokens from `from` up to `to`, as they are written on one line.
  function written(from: number, to: number): string {
    return toks.slice(from, to).map((t) => t.text === "," ? ", " : t.text)
      .join("");
  }

  // `let .name:Type { ... }` and `var .name:Type { get { ... } set { ... }
  // }`, as tsugi was once written, or `= value` for the braces: `get` and
  // `set` are what declares these. The name begins at `from`, or the type
  // before it at `start`.
  function notLet(kw: Tok, start: number, from: number, asks = false): never {
    i = from;
    const sub = atSubscript();
    const what = sub ? "a subscript" : "a property";
    const marked = sub || at("op", ".") || at("op", "::");
    if (sub) subscriptKey();
    else {
      if (!accept(".")) accept("::");
      memberName("a property name");
    }
    const head = (marked ? "" : ".") + written(start, i);
    let ty = ":T";
    if (at("op", ":")) {
      const colon = i++;
      typeExpr();
      ty = written(colon, i);
    }
    const body = asks ? "" : " { ... }";
    const get = "`get " + head + ty + body + "`";
    return fail(
      kw.pos,
      what + " is declared with `get`" +
        (kw.text === "let"
          ? ": " + get
          : ", and with `set` if it is assigned to: " + get + " and `set " +
            head + "=value" + ty + body + "`"),
    );
  }

  // `([name:Type])`, what a subscript is declared with, and asked for by a
  // trait: the name and the type of what is in `[]`, and the name of the
  // subscript.
  function subscriptKey(): { key: Tok; ty: TypeExpr; text: string } {
    op("(");
    op("[");
    const key = expect("lower", undefined, "the name of what is in `[]`");
    op(":");
    const from = i;
    const ty = typeExpr();
    // The name is what the assembler takes too: of a tuple or a function,
    // `<` and `>` stand for the parentheses and `|` for the commas.
    const safe: Record<string, string> = { "(": "<", ")": ">", ",": "|" };
    const text = "[" +
      toks.slice(from, i).map((t) => safe[t.text] ?? t.text).join("") + "]";
    if (at("op", ",")) fail(toks[i].pos, "a subscript takes one value");
    op("]");
    op(")");
    return { key, ty, text };
  }

  // Whether token `j` is a name with parameters after it: a function.
  // After a `.` or `::` the name may be a word of the language.
  function called(j: number, member = false): boolean {
    return (toks[j].k === "lower" || (member && wordAt(j))) &&
      toks[j + 1].k === "op" &&
      (toks[j + 1].text === "(" || toks[j + 1].text === "<");
  }

  // A word of the language can be the name of a function or property of
  // a type, since there it follows a `.` or `::`: `a.union(b)`.
  function wordAt(j: number): boolean {
    return toks[j].k === "kw" && toks[j].text !== "nil";
  }
  function memberName(what: string): Tok {
    return wordAt(i) ? toks[i++] : expect("lower", undefined, what);
  }

  // The name after `::`: a word, or `(infix ±)`, the function of an
  // operator, as `infix±`. That of `+` is `infix+` here, for the checker
  // to find the method of.
  function staticName(): Tok {
    if (!atOperatorName()) return memberName("a name after `::`");
    const { name, fix, op: o } = operatorName();
    return { ...name, text: fix + o.text };
  }
  function atOperatorName(j = i): boolean {
    return toks[j].k === "op" && toks[j].text === "(" &&
      toks[j + 1].k === "lower" &&
      ["infix", "prefix", "postfix"].includes(toks[j + 1].text);
  }
  // `(infix ±)`: the operator, and the name its function has, which is
  // `infix±`, `prefix√` or `postfix°`, or of `+` and the rest, the method
  // that the operator is.
  function operatorName(): {
    name: Tok;
    fix: string;
    op: Tok;
    method?: string;
  } {
    op("(");
    const fix = toks[i++].text;
    const o = toks[i];
    if (o.k !== "op" || o.fix === undefined) {
      fail(o.pos, "expected an operator, found " + describe(o));
    }
    i++;
    op(")");
    const method = fix === "infix"
      ? INFIX_METHODS[o.text]
      : fix === "prefix"
      ? PREFIX_METHODS[o.text]
      : undefined;
    const name: Tok = { k: "lower", text: method ?? fix + o.text, pos: o.pos };
    return { name, fix, op: o, method };
  }

  // `let`, `var`, `get` or `set`, which begins everything a trait or an
  // extension holds.
  function letOrVar(): Tok {
    asyncWord();
    if (at("kw", "fn")) noFn();
    if (
      !at("kw", "let") && !at("kw", "var") && !at("lower", "get") &&
      !at("lower", "set")
    ) {
      foreign(toks[i]);
      fail(
        toks[i].pos,
        "expected `let`, `var`, `get` or `set`, found " + describe(toks[i]),
      );
    }
    return toks[i++];
  }

  // What the trait `name` asks for ends without a body.
  function bodiless(name: string) {
    if (at("op", "{")) {
      fail(
        toks[i].pos,
        "a trait only asks for it: what it does by itself goes in `extend " +
          name + " { ... }`",
      );
    }
    end();
  }

  // trait Name { let .method(x:Self, ...):Type; get .prop:Type; ... }
  function traitDecl(): TraitDecl {
    const pos = expect("kw", "trait", "`trait`").pos;
    const name = declared("a trait name").text;
    const trait = name;
    const tparams = typeParams();
    // `: A & B`, the traits that every type of this one has too.
    const supers = accept(":") ? traitRefs() : [];
    const methods: MethodSig[] = [];
    op("{");
    while (!at("op", "}")) {
      const kw = letOrVar();
      // What a trait asks for has no body: it asks for a function that
      // returns a Promise, which an `async` one is.
      asyncTaken();
      if (kw.k === "lower") {
        // `get .name:Type` asks for a property of that name, and `set
        // .name=value:Type` for one that can be assigned to as well.
        const { pos, name, typed, key, ret, value } = accessorHead(kw, false);
        const sets = value !== undefined;
        if (typed && sets) fail(kw.pos, NO_TYPE_SET);
        bodiless(trait);
        const params: Param[] = typed ? [] : [selfParam(kw.pos, sets)];
        if (key !== undefined) params.push(key);
        if (sets) params.push(value);
        const m: MethodSig = {
          name: sets ? name + "=" : name,
          pos,
          params,
          self: !typed && !(sets && key !== undefined),
        };
        if (!sets) m.ret = ret;
        if (!sets && key === undefined) m.prop = true;
        methods.push(m);
        continue;
      }
      const from = i;
      const settable = kw.text === "var";
      if (atSubscript()) notLet(kw, from, from, true);
      const dotted = accept(".");
      const typed = !dotted && accept("::");
      if (typed && atOperatorName()) {
        // `let ::(infix ±)(lhs:Self, rhs:Self):Self` asks for the function
        // of an operator, or of `+` and the rest for the method it is.
        if (settable) fail(kw.pos, FN_LET);
        const { name, fix, op: o, method } = operatorNamed();
        const ps = params(
          "a trait asks for no default values: the function that keeps " +
            "the promise may give them",
        );
        const first = operatorParams(o, fix, method, ps);
        if (first !== undefined) ps[0] = selfParam(first.pos);
        const ret = accept(":") ? typeExpr() : undefined;
        bodiless(trait);
        methods.push({
          name: name.text,
          pos: name.pos,
          params: ps,
          ret,
          self: first !== undefined,
        });
        continue;
      }
      if (typed && (at("op", "(") || at("op", "<"))) {
        // `let ::(n:I64):Self` asks for a constructor, which is known by
        // what its parameters are called.
        if (settable) fail(kw.pos, MAKER_LET);
        const pos = toks[i].pos;
        const own = typeParams();
        const ps = params(
          "a trait asks for no default values: the function that keeps " +
            "the promise may give them",
        );
        const ret = accept(":") ? typeExpr() : undefined;
        bodiless(trait);
        methods.push({
          name: "(" + ps.map((p) => p.name + ":").join("") + ")",
          pos,
          params: ps,
          ret,
          self: false,
          tparams: own,
        });
        continue;
      }
      const nameAt = i;
      const m = memberName("a name");
      // `let .name<U>(...)`: a function may have type parameters of its
      // own, as one in an extension may.
      const own = typeParams();
      if (own.length > 0 || at("op", "(")) {
        // `let .name(...)` is called on a value and `let ::name(...)` on
        // the type; `var .name(...)` changes the value.
        if (!dotted && !typed) unmarked(kw, nameAt, settable ? "." : undefined);
        if (settable && !dotted) fail(kw.pos, FN_LET);
        const ps = params(
          "a trait asks for no default values: the function that keeps " +
            "the promise may give them",
        );
        if (dotted) ps.unshift(selfParam(m.pos, settable));
        const ret = accept(":") ? typeExpr() : undefined;
        bodiless(trait);
        methods.push({
          name: m.text,
          pos: m.pos,
          params: ps,
          ret,
          self: dotted,
          tparams: own,
        });
        continue;
      }
      if (!dotted && !typed) {
        fail(
          m.pos,
          "a trait asks for functions and properties: `get ." + m.text +
            ":Type`",
        );
      }
      notLet(kw, from, from, true);
    }
    paired(methods, "`" + name + "`");
    op("}");
    return {
      name: qualify(modName, name),
      short: name,
      mod,
      pos,
      tparams,
      supers,
      methods,
    };
  }

  // One thing a type is given, after its `let` or `var`:
  //   let .name(...) { }     a function called on a value
  //   let ::name(...) { }    a function of the type
  //   let ::(...) { }        a constructor
  //   let ::name = value     a variable of the type
  //   get .name:Type { }     a property, and `set .name=value:Type { }`
  //   get ::name:Type { }    a property of the type
  //   get ([i:Type]):R { }   a subscript
  // A generic type has no variables of its own, and what a trait asks of a
  // type is not one: in an extension of either, it is a `get`. `start` is
  // where the type begins, at the top of a file.
  function typeMember(
    kw: Tok,
    forTrait: boolean,
    methods: FnDecl[],
    globals: GlobalDecl[],
    generic = false,
    start = i,
  ) {
    if (kw.k === "lower") {
      methods.push(accessorDecl(kw, forTrait));
      return;
    }
    const settable = kw.text === "var";
    if (atSubscript()) notLet(kw, start, i);
    if (at("op", ".")) {
      if (!called(i + 1, true)) notLet(kw, start, i);
      i++;
      methods.push(fnRest("method", settable));
      return;
    }
    if (at("op", "::") && atOperatorName(i + 1)) {
      if (settable) fail(kw.pos, FN_LET);
      methods.push(operatorFn());
      return;
    }
    if (
      at("op", "::") && (toks[i + 1].text === "(" || toks[i + 1].text === "<")
    ) {
      if (settable) fail(kw.pos, MAKER_LET);
      i++;
      const none: Tok = { k: "lower", text: "", pos: toks[i].pos };
      methods.push({ ...fnRest("static", false, none), maker: true });
      return;
    }
    if (!at("op", "::") && called(i, true)) {
      unmarked(kw, i, settable ? "." : undefined);
    }
    if (at("op", "::") && called(i + 1, true)) {
      if (settable) fail(kw.pos, FN_LET);
      op("::");
      methods.push(fnRest("static"));
      return;
    }
    const from = i;
    if (forTrait || generic) notLet(kw, start, from);
    const typed = accept("::");
    if (!at("eof") && toks[i + 1].k === "op" && toks[i + 1].text === ":") {
      // `let ::name:Type { ... }`, whose braces are no value.
      const name = i;
      i += 2;
      typeExpr();
      if (at("op", "{")) notLet(kw, start, from);
      i = name;
    }
    if (!typed) unmarked(kw, i, "::");
    const g = letDecl(kw);
    g.member = true;
    globals.push(g);
    program.globals.push(g);
  }

  // `::(infix ±)(lhs:Self, rhs:Self):Self { ... }`, the function of an
  // operator, which the type has as `infix±`, or `prefix√` or `postfix°`.
  // Of `+`, `-`, `*`, `/`, `%`, `&+`, `&-`, `&*`, `&/` and `++`, and of `-`
  // and `+` before a value, it is the method that operator is: `plus` and
  // the rest, called on the first value.
  function operatorFn(): FnDecl {
    op("::");
    const { name, fix, op: o, method } = operatorNamed();
    const f = fnRest("static", false, name);
    const first = operatorParams(o, fix, method, f.params);
    if (first === undefined) return { ...f, operator: true };
    // The method: its first value is `self`, by the name given it.
    const self: Expr = { k: "var", pos: first.pos, name: "self" };
    const bound: Stmt = {
      k: "let",
      pos: first.pos,
      name: first.place ?? first.name,
      init: self,
      mut: first.mut === true,
    };
    const body = f.body.k === "block"
      ? { ...f.body, stmts: [bound, ...f.body.stmts] }
      : f.body;
    return {
      ...f,
      params: [selfParam(first.pos), ...f.params.slice(1)],
      body,
      self: true,
      operator: true,
    };
  }

  // `(infix ±)` after `::`, of an operator that is declared, or of one of
  // the built-in operators that are methods.
  function operatorNamed(): ReturnType<typeof operatorName> {
    const named = operatorName();
    const { fix, op: o, method } = named;
    const declared = fix === "infix"
      ? table.infix.has(o.text)
      : fix === "prefix"
      ? table.prefix.includes(o.text)
      : table.postfix.includes(o.text);
    const builtin = BUILTIN_INFIX.includes(o.text) ||
      PREFIX.includes(o.text);
    if (method === undefined && builtin) {
      fail(
        o.pos,
        "`" + o.text + "` is built in: of those, only `+` `-` `*` `/` `%` " +
          "`&+` `&-` `&*` `&/` `++`, and `-` and `+` before a value, are " +
          "given functions" + (["<", "<=", ">", ">="].includes(o.text)
            ? "; a type that is `Comparable`, by `let .less(b:Self):Bool`, " +
              "has `" + o.text + "`"
            : ["==", "!="].includes(o.text)
            ? "; a type that is `Equatable`, by `let .equals(b:Self):Bool`, " +
              "has `" + o.text + "`"
            : ""),
      );
    }
    if (method === undefined && !declared) {
      fail(
        o.pos,
        "`" + o.text + "` is not declared: `" + fix + " operator " + o.text +
          "`",
      );
    }
    return named;
  }

  // Checks the values of the function of `o`, and of a method gives the
  // first, which stands for `self`.
  function operatorParams(
    o: Tok,
    fix: string,
    method: string | undefined,
    ps: Param[],
  ): Param | undefined {
    const count = fix === "infix" ? 2 : 1;
    if (ps.length !== count) {
      fail(
        o.pos,
        "the function of `" + o.text + "` " +
          (count === 2 ? "takes two values" : "takes one value"),
      );
    }
    if (method === undefined) return undefined;
    const first = ps[0];
    if (
      first.ty.k !== "name" || first.ty.name !== "Self" ||
      first.ty.args.length > 0
    ) {
      fail(
        first.pos,
        "the first value of `" + o.text + "` is a `Self`, as it is the " +
          "method `" + method + "`",
      );
    }
    return first;
  }

  // The type an extension is of, `Type<T: Bound>`. Its arguments are the
  // extension's own type parameters, so that it covers the type whatever
  // its arguments are. `[T]` is `Array<T>` and `[T:]` is `Set<T>`; but
  // `[Byte]`, as `Array<Byte>`, is the one type `Bytes`.
  function extended(): { tparams: TypeParam[]; target: TypeExpr } {
    const targetPos = toks[i].pos;
    const listed = accept("[");
    const q = listed ? undefined : qualifier();
    let name = listed
      ? "Array"
      : expect("upper", undefined, "a type name").text;
    let tparams: TypeParam[];
    if (listed) {
      const t = declared("a type parameter name");
      tparams = [{ name: t.text, pos: t.pos, bounds: [] }];
      if (accept(":")) {
        name = "Set";
        if (at("upper")) {
          fail(
            toks[i].pos,
            "a map or a bound is written with the name of the type here: " +
              "`Dict<K, V>`, `Array<T:Bound>`",
          );
        }
      }
      op("]");
    } else tparams = typeParams();
    if (
      name === "Array" && q === undefined && tparams.length === 1 &&
      tparams[0].name === "Byte" && tparams[0].bounds.length === 0
    ) {
      name = "Bytes";
      tparams = [];
    }
    const target: TypeExpr = {
      k: "name",
      pos: targetPos,
      name,
      mod: q,
      std: listed && name === "Set" ? true : undefined,
      args: tparams.map((p): TypeExpr => ({
        k: "name",
        pos: p.pos,
        name: p.name,
        args: [],
      })),
    };
    return { tparams, target };
  }

  // What `export` before a declaration makes of it, and the lack of one.
  function access<T extends { exported?: boolean; local?: boolean }>(
    d: T,
    exported: boolean,
  ): T {
    if (exported) d.exported = true;
    else d.local = true;
    return d;
  }

  // What a type has by a trait goes where the type and the trait do.
  // `use { area, Point as P } from './geometry.tsugi'`: some of what a
  // module exports, each under a bare name, its own or another.
  function useNames() {
    const names = list("{", "}", (): UseName => {
      const t = toks[i];
      if (t.k !== "lower" && t.k !== "upper") {
        fail(
          t.pos,
          "expected a name that the module exports, found " + describe(t),
        );
      }
      i++;
      // A function of a JavaScript module has its type here.
      let sig: UseName["sig"] = undefined;
      if (at("op", "(")) {
        if (t.k !== "lower") {
          fail(t.pos, "a function has a name that begins in lower case");
        }
        const ps = params("a function of a JavaScript module has no defaults");
        for (const p of ps) {
          if (p.variadic || p.mut) {
            fail(
              p.pos,
              "a function of a JavaScript module has no " +
                (p.variadic ? "variadic" : "`var`") + " parameter",
            );
          }
        }
        sig = { params: ps, ret: accept(":") ? typeExpr() : undefined };
      }
      if (!at("lower", "as")) {
        return { name: t.text, local: t.text, pos: t.pos, at: t.pos, sig };
      }
      i++;
      const local = toks[i];
      if (local.k !== "lower" && local.k !== "upper") {
        fail(
          local.pos,
          "expected another name for `" + t.text + "`, found " +
            describe(local),
        );
      }
      // A name says what it is by its first letter.
      if (local.k !== t.k) {
        fail(
          local.pos,
          "another name for `" + t.text + "` begins " +
            (t.k === "lower" ? "in lower case" : "with a capital") +
            ", as it does",
        );
      }
      i++;
      return {
        name: t.text,
        local: local.text,
        pos: t.pos,
        at: local.pos,
        sig,
      };
    });
    const wanted = "expected `from` and the path of a module, as in " +
      "`from './name.tsugi'`, found ";
    if (!at("lower", "from")) fail(toks[i].pos, wanted + describe(toks[i]));
    i++;
    const p = toks[i];
    if (p.k !== "str") fail(p.pos, wanted + describe(p));
    i++;
    if (isJS(p.text)) {
      useJS(names, p);
      return;
    }
    const typed = names.find((n) => n.sig !== undefined);
    if (typed !== undefined) {
      fail(
        typed.pos,
        "`" + typed.name + "` has its type where it is declared: only a " +
          "function of a JavaScript module is given one here",
      );
    }
    const found = modulePath(p.text);
    if (found.path === undefined) fail(p.pos, found.wrong!);
    const id = moduleAt(mod.name, found.path);
    end();
    mod.names ??= [];
    mod.fulls ??= [];
    for (const n of names) {
      if (n.local === "STD") {
        fail(n.at, "`STD` is the namespace of the standard library");
      }
      const full = qualify(id, n.name);
      const known = mod.names.indexOf(n.local);
      if (known < 0) {
        mod.names.push(n.local);
        mod.fulls.push(full);
      } else if (mod.fulls[known] !== full) {
        fail(n.at, "`" + n.local + "` is `" + mod.fulls[known] + "` already");
      }
    }
    const name = id.slice(id.lastIndexOf("/") + 1);
    program.imports.push({ name, pos: p.pos, id, names, by: mod });
  }

  // `use { now():Float64, label(n:Int64):Text as tag } from './clock.js'`:
  // functions of a JavaScript module, each with the type the file gives
  // it, since JavaScript says nothing of types. Each is a function of
  // the file's own, which the checker and the emitter know by its `js`.
  function useJS(names: UseName[], p: Tok) {
    const wrong = wrongJS(p.text);
    if (wrong !== undefined) fail(p.pos, wrong);
    if (isURL(mod.name)) {
      fail(
        p.pos,
        "a module that is used by its URL uses no JavaScript module",
      );
    }
    const id = moduleAt(mod.name, p.text);
    end();
    for (const n of names) {
      if (n.sig === undefined) {
        fail(
          n.pos,
          "`" + n.name + "` is JavaScript's, which says nothing of types: " +
            "write the type it has here, as in `" + n.name + "():Float64`",
        );
      }
      program.fns.push({
        name: qualify(modName, n.local),
        short: n.local,
        mod,
        local: true,
        pos: n.at,
        tparams: [],
        params: n.sig.params,
        ret: n.sig.ret,
        body: { k: "block", pos: n.at, stmts: [] },
        js: { module: id, name: n.name, pos: n.pos },
      });
    }
  }

  function noExport(pos: Pos): never {
    return fail(
      pos,
      "there is no `export` of what a type has by a trait: it is there " +
        "wherever the type and the trait are",
    );
  }

  // extend Type<T: Bound>: Trait & Other { let .method(...) { ... } ... }
  // `exported`: where `export` is before it, which every function in it
  // then has; one of them may have its own instead.
  function implDecl(exported?: Pos): ImplDecl {
    const pos = expect("kw", "extend", "`extend`").pos;
    const derived = deriving.shift();
    const spare = sparing;
    sparing = false;
    const { tparams, target } = extended();
    const [trait, ...also] = accept(":") ? traitRefs() : [];
    if (trait !== undefined && exported !== undefined) noExport(exported);
    const methods: FnDecl[] = [];
    const globals: GlobalDecl[] = [];
    op("{");
    extending = tparams;
    while (!at("op", "}")) {
      const own = at("kw", "export") ? toks[i++].pos : exported;
      if (trait !== undefined && own !== undefined) noExport(own);
      const m = methods.length;
      const g = globals.length;
      typeMember(
        letOrVar(),
        trait !== undefined,
        methods,
        globals,
        tparams.length > 0 || spare,
      );
      // It ends in `}`, or at the end of its line.
      accept(";");
      asyncTaken();
      if (trait !== undefined || spare) continue;
      for (let k = m; k < methods.length; k++) {
        access(methods[k], own !== undefined);
      }
      for (let k = g; k < globals.length; k++) {
        access(globals[k], own !== undefined);
      }
    }
    extending = [];
    op("}");
    paired(
      methods.map((m) => ({ name: m.short, pos: m.pos })),
      "this extension",
    );
    return {
      mod,
      pos,
      tparams,
      trait,
      also: also.length > 0 ? also : undefined,
      target,
      methods,
      globals,
      derived,
      spare,
    };
  }

  // `let Type.name(...) { }`, `let Type::name = value`, `get Type.name:T {
  // }` and the like, at the top of a file: an extension of `Type` that
  // holds that one thing.
  function memberDecl(kw: Tok, exported: boolean): ImplDecl {
    const from = i;
    const { tparams, target } = extended();
    const on = written(from, i);
    // `get Type([i:Int64]):T { }` is a subscript.
    if (!at("op", ".") && !at("op", "::") && !atSubscript()) {
      fail(
        toks[i].pos,
        "expected `.` or `::` and a name after the type, found " +
          describe(toks[i]),
      );
    }
    const methods: FnDecl[] = [];
    const globals: GlobalDecl[] = [];
    extending = tparams;
    typeMember(kw, false, methods, globals, tparams.length > 0, from);
    extending = [];
    for (const m of methods) access(m, exported);
    for (const g of globals) access(g, exported);
    const d: ImplDecl = {
      mod,
      pos: kw.pos,
      tparams,
      trait: undefined,
      target,
      methods,
      globals,
    };
    if (kw.k === "lower") outside.push({ on, d });
    return d;
  }
  // Each `get` and `set` that is written so, with the type as it is
  // written. A `set` goes with the `get` of the same type and name.
  let outside: { on: string; d: ImplDecl }[] = [];
  function pairOutside() {
    for (const { on, d } of outside) {
      const m = d.methods[0];
      if (!setsName(m.short)) continue;
      const name = m.short.slice(0, -1);
      const own = outside.find((o) =>
        o.on === on && o.d.methods[0]?.short === name
      );
      if (own === undefined) {
        paired([{ name: m.short, pos: m.pos }], "this file");
      }
      own!.d.methods.push(m);
      program.impls = program.impls.filter((x) => x !== d);
    }
    outside = [];
  }

  // `typealias Name = Type` gives a type that exists another name, and
  // `typealias Name<T> = Type` one to each type that `Type` is for some `T`.
  // `recursive` before it lets it name itself in what it holds.
  function aliasDecl(recursive = false): AliasDecl {
    const pos = toks[i++].pos;
    const name = declared("a name for the type");
    const tparams = typeParams();
    op("=");
    const target = typeExpr();
    end();
    return {
      name: qualify(modName, name.text),
      short: name.text,
      mod,
      pos,
      tparams,
      target,
      recursive,
    };
  }

  // `struct Name { field: Type, ... }` has all of its fields at once;
  // `union Name { A, B(Type), ... }` is one of its alternatives; and
  // `enum Name { A, B, ... }` is a union whose alternatives hold nothing,
  // which is given the standard traits.
  // `recursive` before `struct` or `union` lets the type hold values of its
  // own type.
  function typeDecl(recursive = false): TypeDecl {
    const kind = toks[i].text;
    // Functions and properties are declared outside the braces.
    const noFunction = (name: string) => {
      const from = at("op", ";") ? i + 1 : i;
      const word = toks[from];
      if (["let", "var"].includes(word.text)) {
        // `var .x:T`, or `var x:T`, is a field.
        const n = toks[from + 1].text === "." ? from + 2 : from + 1;
        if (toks[n].k === "lower" && toks[n + 1].text === ":") {
          fail(
            word.pos,
            "a field is written with no `" + word.text + "`: `." +
              toks[n].text + ":T`; in a `var` of `" + name + "` it can change",
          );
        }
      }
      if (["let", "var", "get", "set"].includes(word.text)) {
        fail(
          word.pos,
          "a function or a property of `" + name + "` is declared outside " +
            "it: `extend " + name + " { ... }`",
        );
      }
    };
    if (recursive && kind === "enum") {
      fail(toks[i].pos, "only a `struct` or a `union` is declared `recursive`");
    }
    const pos = toks[i++].pos;
    const name = declared("a type name").text;
    const full = qualify(modName, name);
    if (kind === "struct") {
      const tparams = typeParams();
      const before: Before[] = [];
      const fields = list("{", "}", (): FieldDecl => {
        noFunction(name);
        // A field is declared as it is read inside the type: `.x: I64`.
        if (toks[i].k === "lower") {
          fail(
            toks[i].pos,
            "a field is declared with a dot: `." + toks[i].text + "`",
          );
        }
        op(".");
        const f = memberName("a field name");
        typed("a field", "." + f.text, "}");
        const of = typeExpr();
        if (!at("op", "...")) {
          const made = defaultOf(name, f.text, tparams, of, before);
          before.push({ name: "." + f.text, pos: f.pos, ty: of });
          noFunction(name);
          return { name: f.text, pos: f.pos, ty: of, default: made };
        }
        // `zs: T...` is a `[T]` of the values that follow the others.
        i++;
        if (at("op", "=")) {
          fail(toks[i].pos, "a variadic field has no default: it is empty");
        }
        const ty: TypeExpr = {
          k: "name",
          pos: f.pos,
          name: "Array",
          args: [of],
        };
        return { name: f.text, pos: f.pos, ty, variadic: true };
      });
      for (const f of fields.slice(0, -1)) {
        if (f.variadic) fail(f.pos, "a variadic field must be the last one");
      }
      among(fields.map((f) => "." + f.name), fields.map((f) => f.default));
      deriveAll(name, full, tparams, fields, [], pos);
      return {
        name: full,
        short: name,
        mod,
        pos,
        tparams,
        ctors: [],
        fields,
        recursive,
      };
    }
    if (kind === "enum" && at("op", "<")) {
      fail(toks[i].pos, "an `enum` has no type parameters; use `union`");
    }
    const tparams = kind === "enum" ? [] : typeParams();
    const aliases: CtorAlias[] = [];
    const all = list("{", "}", (): CtorDecl | undefined => {
      noFunction(name);
      // A choice is declared as it is matched: `.some(T)`, or `nil`.
      if (toks[i].k === "upper" || toks[i].k === "lower") {
        const first = toks[i].text[0].toLowerCase() + toks[i].text.slice(1);
        fail(toks[i].pos, "a choice is declared with a dot: `." + first + "`");
      }
      let c: Tok;
      if (at("kw", "nil")) c = toks[i++];
      else {
        op(".");
        c = expect("lower", undefined, "the name of a choice");
      }
      if (c.text === "name") {
        fail(c.pos, "a choice cannot be called `name`, which every type has");
      }
      if (c.k === "lower" && at("op", "=")) {
        i++;
        op(".");
        const of = expect("lower", undefined, "the name of a choice");
        aliases.push({ name: c.text, pos: c.pos, of: of.text });
        return undefined;
      }
      if (kind === "enum" && at("op", "(")) {
        fail(
          toks[i].pos,
          "a value of an `enum` holds nothing; use `union` for `." + c.text +
            "(...)`",
        );
      }
      // Fields are all named, `Box(w: I64, h: I64)`, or all not.
      const names: string[] = [];
      const defaults: (string | undefined)[] = [];
      const before: Before[] = [];
      const fields = at("op", "(")
        ? list("(", ")", () => {
          const l = fieldLabel();
          const { pos } = toks[i];
          const ty = typeExpr();
          if (l !== undefined) {
            names.push(l);
            defaults.push(defaultOf(c.text, l, tparams, ty, before));
            before.push({ name: l, pos, ty });
          }
          return ty;
        })
        : [];
      noFunction(name);
      if (names.length > 0 && names.length < fields.length) {
        fail(c.pos, "name every field of `." + c.text + "` or none");
      }
      among(names, defaults);
      return names.length > 0
        ? { name: c.text, pos: c.pos, fields, names, defaults }
        : { name: c.text, pos: c.pos, fields };
    });
    const ctors = all.filter((c) => c !== undefined);
    if (kind === "enum") {
      if (ctors.length === 0) fail(pos, "an `enum` needs at least one value");
      derive(name, ctors, aliases, pos);
      return {
        name: full,
        short: name,
        mod,
        pos,
        tparams,
        ctors,
        aliases,
        isEnum: true,
      };
    }
    deriveAll(name, full, tparams, undefined, ctors, pos);
    return {
      name: full,
      short: name,
      mod,
      pos,
      tparams,
      ctors,
      aliases,
      recursive,
    };
  }

  // After a field's type, `= value` gives the field a default. It becomes a
  // hidden function that makes the value, called wherever the field is left
  // out, so every use gets a value of its own. Those of the fields `before`
  // it that it names are its parameters, by the same names.
  function defaultOf(
    owner: string,
    field: string,
    tparams: TypeParam[],
    ty: TypeExpr,
    before: Before[],
  ): string | undefined {
    if (!at("op", "=")) return undefined;
    const pos = toks[i++].pos;
    const was = empties;
    const { made: value, names } = noting(expr);
    // `.x:I64 = 1` and then `.y:I64` on the next line, which goes on with it.
    const dot = toks[i - 2];
    if (
      at("op", ":") && dot.k === "op" && dot.text === "." &&
      dot.pos.line > toks[i - 3].pos.line
    ) {
      i -= 2;
      noComma("}");
    }
    const short = owner + "%default." + field;
    program.fns.push({
      name: qualify(modName, short),
      short,
      mod,
      pos,
      tparams,
      params: before.filter((b) => names.has(b.name))
        .map((b) => ({ name: b.name, pos: b.pos, ty: b.ty! })),
      ret: ty,
      body: { k: "block", pos, stmts: [], tail: value },
      empties: empties > was,
    });
    return qualify(modName, short);
  }

  // A name in a Bytes literal: each byte past ASCII as `\xce`.
  function ascii(s: string): string {
    return [...new TextEncoder().encode(s)].map((b) =>
      b < 0x80 ? String.fromCharCode(b) : "\\x" + b.toString(16)
    ).join("");
  }

  // An enum is equal to itself, ordered as declared, hashed, and printed
  // as its name. The extensions that say so are written here as source text
  // and parsed next, as if they followed the declaration. Its text is a
  // `String` there, the other name of `Text`, which a program is likelier
  // to give to a type of its own. `all` and `parse` come first, where the
  // program gives the type none itself: `parse` reads what `toText` writes,
  // and the choice's other names.
  function derive(
    name: string,
    ctors: CtorDecl[],
    aliases: CtorAlias[],
    pos: Tok["pos"],
  ) {
    const names = ctors.map((c) => c.name);
    const pat = (c: string) => c === "nil" ? c : "." + c;
    const order = (v: string) =>
      "(match " + v + " { " +
      names.map((c, n) => pat(c) + " => " + n).join(", ") +
      " })";
    const read = names.map((c) => [c, c]).concat(
      aliases.map((a) => [a.name, a.of]),
    );
    const src = "extend " + name + " { get ::all:[" + name + "] { [" +
      names.map(pat).join(", ") +
      "] } let ::parse<Text__:STD::Matchable>(text:Text__):" +
      name + "? { match STD::enumText(text) { " +
      read.map(([c, of]) => "'" + ascii(c) + "' => .some(" + pat(of) + "), ")
        .join("") +
      "_ => nil } } } " +
      "extend " + name + ":Equatable { let .equals(b:" + name +
      "):Bool { " + order("self") + " == " + order("b") + " } } " +
      "extend " + name + ":Comparable { let .less(b:" + name +
      "):Bool { " + order("self") + " < " + order("b") + " } } " +
      "extend " + name + ":Hashable { get .hashValue:I64 { " +
      order("self") + ".hashValue } } " +
      "extend " + name +
      ":Textable { let .toText():String { STD::textOf(match " +
      "self { " + names.map((c) => pat(c) + " => '" + ascii(c) + "'")
      .join(", ") +
      " }) } }";
    const made = lex(src).slice(0, -1).map((t): Tok => ({ ...t, pos }));
    toks.splice(i, 0, ...made);
    sparing = true;
  }

  // A struct or a union of a program's is equal, hashed and printed as
  // its fields are, written as it is made: `P(x: 1, y: 2)`, `some(41)`.
  // The extensions that say so are written as for an enum, and the
  // checker keeps those that the fields allow and the program has not
  // written itself. `fields` is a struct's.
  function deriveAll(
    name: string,
    full: string,
    tparams: TypeParam[],
    fields: FieldDecl[] | undefined,
    ctors: CtorDecl[],
    pos: Tok["pos"],
  ) {
    if (mod.name === "core" || library) return;
    const ty = name +
      (tparams.length > 0
        ? "<" + tparams.map((p) => p.name).join(", ") + ">"
        : "");
    const mix = (h: string, x: string) =>
      "((" + h + " &+ " + x + ".hashValue) &* 0x100000001b3)";
    // What a value with these fields is printed as.
    const shown = (head: string, labels: string[], xs: string[]) =>
      "'" + ascii(head) + "(" + xs.map((x, n) =>
        (n > 0 ? ", " : "") +
        (labels[n] !== undefined ? ascii(labels[n]) + ": " : "") +
        "' ++ STD::quotedText(" + x + ") ++ '"
      ).join("") + ")'";
    let equal: string, hash: string, text: string;
    if (fields !== undefined) {
      const xs = fields.map((f) => "." + f.name);
      equal = fields.length === 0
        ? "true"
        : fields.map((f) => "." + f.name + " == b." + f.name).join(" && ");
      hash = xs.reduce(mix, String(fields.length));
      text = shown(name, fields.map((f) => f.name), xs);
    } else {
      const pat = (c: CtorDecl, v: string) =>
        c.name === "nil"
          ? "nil"
          : "." + c.name + (c.fields.length > 0
            ? "(" + c.fields.map((_, k) => v + k).join(", ") + ")"
            : "");
      const xs = (c: CtorDecl, v: string) => c.fields.map((_, k) => v + k);
      const arms = (f: (c: CtorDecl, n: number) => string) =>
        "match self { " +
        ctors.map((c, n) => pat(c, "x") + " => " + f(c, n)).join(", ") + " }";
      equal = arms((c) =>
        "match b { " + pat(c, "y") + " => " + (c.fields.length === 0
          ? "true"
          : c.fields.map((_, k) =>
            "x" + k + " == y" + k
          ).join(" && ")) +
        (ctors.length > 1 ? ", _ => false }" : " }")
      );
      hash = arms((c, n) => xs(c, "x").reduce(mix, String(n)));
      text = arms((c) =>
        c.fields.length === 0
          ? "'" + ascii(c.name) + "'"
          : shown(c.name, c.names ?? [], xs(c, "x"))
      );
    }
    const src = "extend " + ty + ":STD::Equatable { let .equals(b:Self):Bool " +
      "{ " + equal + " } } extend " + ty + ":STD::Hashable { " +
      "get .hashValue:I64 { " + hash + " } } extend " + ty +
      ":STD::Textable { let .toText():STD::Text { STD::textOf(" + text +
      ") } }";
    const made = lex(src).slice(0, -1).map((t): Tok => ({ ...t, pos }));
    toks.splice(i, 0, ...made);
    deriving.push(full, full, full);
  }
  // The types whose derived extensions are read next, one for each.
  const deriving: string[] = [];
  // Whether the extension read next is an enum's that gives way.
  let sparing = false;

  // The rest of `let name = value` or `var name:Type = value`, in a
  // block, whose statements so far are `into`, or at the top of a file.
  function letDecl(kw: Tok, into?: Stmt[]): GlobalDecl {
    const mut = kw.text === "var";
    const pos = kw.pos;
    const name = expect("lower", undefined, "a variable name").text;
    // `var x? = v` is an optional of what `v` is: `.some(v)`, or `v` if it
    // is an optional already.
    const optional = optionalMark();
    if (optional) {
      i++;
      if (at("op", ":")) {
        fail(
          toks[i].pos,
          "`" + name + "?` is of the type of its value: declare it `" + name +
            ":T? = v` instead",
        );
      }
    }
    const ann = accept(":") ? typeExpr() : undefined;
    op("=");
    const mine: Named = { at: i, owner: { name, tparams: [], into } };
    if (!mut && !optional) named = mine;
    const value = expr();
    // `let n = { (x:I64 = 1) in x }()` names what the closure returns.
    if (mine.given !== undefined && value.k !== "lambda") {
      fail(mine.given.pos, ONLY_LET(mine.given.what));
    }
    const init: Expr = optional
      ? {
        k: "ctor",
        pos: value.pos,
        name: "some",
        args: [value],
        std: true,
        declared: true,
      }
      : value;
    end();
    return {
      name: qualify(modName, name),
      short: name,
      mod,
      pos,
      ann,
      init,
      mut,
    };
  }

  // Where in `e` what is assigned to is: in `a?.b`, which is assigned to
  // only if `a` has a value, the `b` of it; or else `e` itself.
  function asked(e: Expr): Expr {
    if (e.k !== "match") return e;
    const p = e.arms[0].pat;
    return p.k === "ctor" && p.args[0]?.k === "bind" &&
        p.args[0].name === "%maybe"
      ? asked(e.arms[0].body)
      : e;
  }

  // `e` with `value` assigned to it, or to what it asks for: `l` is
  // `asked(e)`.
  function assigned(e: Expr, l: Expr, value: Expr): Expr {
    return instead(e, l, { k: "assign", pos: l.pos, target: l, value });
  }

  // `e` with `made` in the place of `l`, which is `asked(e)`.
  function instead(e: Expr, l: Expr, made: Expr): Expr {
    if (e === l) return made;
    const arm = (e as Expr & { k: "match" }).arms[0];
    arm.body = instead(arm.body, l, made);
    return e;
  }

  // What the place `e` is found by, from its root on: each index, and what
  // it begins with where that is no name but a call or the like.
  function parts(e: Expr): Expr[] {
    if (e.k === "field" && !e.dot) return parts(e.e);
    if (e.k === "caret") return parts(e.e);
    if (e.k === "index") return [...parts(e.e), e.i];
    const named = ["var", "static", "type", "optional", "field"];
    return named.includes(e.k) || e.k === "ctor" && e.bare ? [] : [e];
  }

  // Whether `e` is written out, and so the same each time.
  function constant(e: Expr): boolean {
    if (e.k === "unary") return (e.op === "-" || e.op === "+") && constant(e.e);
    return ["int", "float", "str", "bool"].includes(e.k);
  }

  // Whether working `e` out surely changes no variable: it calls nothing.
  function calm(e: Expr): boolean {
    if (e.k === "field") return e.dot === true || calm(e.e);
    if (e.k === "index") return calm(e.e) && calm(e.i);
    if (e.k === "binary") return calm(e.l) && calm(e.r);
    if (e.k === "unary") return e.op !== "await" && calm(e.e);
    return ["int", "float", "str", "bool", "var", "static"].includes(e.k);
  }

  // `made`, an assignment to `to` of what is made of `from`, which is read
  // from the same source, and of `rest`. What finding them takes is worked
  // out once and before, `xs[f()] += 1` as `{ let %at = f(); xs[%at] =
  // xs[%at] + 1 }`; not an index that is written out, nor one that is a
  // variable, unless something else here may change that. An index is `%to`
  // where `rest` may change how many elements there are: the checker counts
  // one below zero from the end as it was before.
  function once(to: Expr, from: Expr, rest: Expr, made: Expr): Expr {
    const pos = made.pos;
    const places = parts(to);
    const again = parts(from);
    const same = calm(rest);
    const still = same && places.every(calm);
    // What a place begins with is told from an index by its name.
    const begins = parts(rootOf(to)).length > 0;
    const stmts: Stmt[] = [];
    for (const [n, e] of places.entries()) {
      const fromEnd = !same && e.k === "unary";
      if (constant(e) && !fromEnd || e.k === "var" && still) continue;
      const kind = begins && n === 0 ? "%on" : same ? "%at" : "%to";
      const name = kind + temps++;
      const { pos } = e;
      const init = { ...e };
      stmts.push({ k: "let", pos, name, init, mut: false, late: true });
      become(e, { k: "var", pos, name });
      become(again[n], { k: "var", pos, name });
    }
    if (stmts.length === 0) return made;
    return { k: "block", pos, stmts, tail: made };
  }

  // What the place `e` begins with.
  function rootOf(e: Expr): Expr {
    return e.k === "field" || e.k === "caret" || e.k === "index"
      ? rootOf(e.e)
      : e;
  }

  // Makes `e`, where it stands, what `made` is.
  function become(e: Expr, made: Expr) {
    for (const key of Object.keys(e)) {
      delete (e as Record<string, unknown>)[key];
    }
    Object.assign(e, made);
  }

  // An expression, or an assignment to one: what a statement is when it
  // declares nothing.
  function exprStmt(): Expr {
    const start = i;
    let e = expr();
    if (toks[i].k === "op" && COMPOUND.includes(operator())) {
      // `x += y` is `x = x + y`. The target is read again from the
      // source, so that the two uses are separate expressions.
      const t = toks[i];
      const text = operator();
      const to = asked(e);
      if (!["var", "index", "field", "static", "caret"].includes(to.k)) {
        fail(t.pos, "only a variable, element or field can be assigned to");
      }
      const after = i + (shifted() ? 2 : 1);
      i = start;
      const l = asked(expr());
      i = after;
      if (text === "??=") {
        // `x ??= y` is `x = y` where `x` is `nil`, and nothing where it is
        // not: `y` is then not worked out.
        const pos = t.pos;
        const put: Expr = {
          k: "assign",
          pos: to.pos,
          target: to,
          value: expr(),
        };
        const made: Expr = {
          k: "match",
          pos,
          scrut: l,
          arms: [
            {
              pat: some({ k: "wild", pos }),
              body: { k: "block", pos, stmts: [] },
            },
            { pat: { k: "wild", pos }, body: put },
          ],
        };
        return instead(e, to, once(to, l, put.value, made));
      }
      const value: Expr = {
        k: "binary",
        pos: t.pos,
        op: text.slice(0, -1),
        l,
        r: expr(),
      };
      const put: Expr = { k: "assign", pos: to.pos, target: to, value };
      e = instead(e, to, once(to, l, value.r, put));
    } else if (at("op", "=")) {
      const eq = toks[i++];
      if (isTupleExpr(e)) e = assignTuple(e, expr());
      else {
        const to = asked(e);
        if (!["var", "index", "field", "static", "caret"].includes(to.k)) {
          fail(
            eq.pos,
            "only a variable, element or field can be assigned to",
          );
        }
        const value = expr();
        const put: Expr = { k: "assign", pos: to.pos, target: to, value };
        // What finds the place is worked out before what is waited for.
        const made = waits(to) || waits(value) ? once(to, to, value, put) : put;
        e = instead(e, to, made);
      }
    }
    return e;
  }

  // A block, from its `{`; or from what follows the `{` of a closure,
  // which is at `from`.
  function block(from?: Pos): Expr {
    const pos = from ?? op("{").pos;
    const outer = quiet;
    const outerBare = bare;
    quiet = 0;
    bare = false;
    const stmts: Stmt[] = [];
    let tail: Expr | undefined = undefined;
    let run: Declared[] = [];
    while (!at("op", "}")) {
      if (run.length > 0 && !atFunction()) {
        ahead(stmts, run);
        run = [];
      }
      if ((at("kw", "let") || at("kw", "var")) && atParts(i + 1)) {
        // `let (a, b) = pair` names the members of a tuple, and
        // `let Point(x, y) = p` the fields of a struct.
        tupleDecl(toks[i++], stmts);
        continue;
      }
      if (at("kw", "async") && toks[i + 1].k === "kw") {
        asyncWord();
        if (!called(i + 1)) fail(asyncAt!, ASYNC);
      }
      if ((at("kw", "let") || at("kw", "var")) && called(i + 1)) {
        // `let name(x:T):R { ... }` is `let name = { (x:T):R in ... }`.
        const kw = toks[i++];
        const name = toks[i++];
        const mut = kw.text === "var";
        const from = stmts.length;
        // A `let` one can call itself by its name.
        const { made: init, names } = noting(() =>
          fnValue(name.pos, mut ? undefined : name.text, stmts)
        );
        if (!mut) run.push({ name: name.text, names, from, at: stmts.length });
        stmts.push({
          k: "let",
          pos: kw.pos,
          name: name.text,
          ann: undefined,
          init,
          mut,
        });
        // A `;` may end it too.
        accept(";");
        continue;
      }
      if (at("kw", "let") || at("kw", "var")) {
        const d = letDecl(toks[i++], stmts);
        stmts.push({
          k: "let",
          pos: d.pos,
          name: d.short,
          ann: d.ann,
          init: d.init,
          mut: d.mut,
        });
        continue;
      }
      const e = exprStmt();
      // The last expression of a block, with nothing after it, is the
      // block's value. Any other is a statement, ended by `;` or its line.
      if (accept(";")) {
        stmts.push({ k: "expr", pos: e.pos, e, semi: true });
      } else if (at("op", "}")) {
        tail = e;
      } else if (newline()) {
        stmts.push({ k: "expr", pos: e.pos, e, semi: true });
      } else if (blockLike(e) && closed()) {
        stmts.push({ k: "expr", pos: e.pos, e, semi: false });
      } else {
        stray();
        fail(
          toks[i].pos,
          "expected `;`, a new line or `}`, found " + describe(toks[i]),
        );
      }
    }
    op("}");
    ahead(stmts, run);
    quiet = outer;
    bare = outerBare;
    return { k: "block", pos, stmts, tail };
  }

  // A function declared in a body, the statement `at` of its block: the
  // `names` it reads, and where the defaults of its parameters begin.
  type Declared = {
    name: string;
    names: Set<string>;
    from: number;
    at: number;
  };

  // Whether a function declared with `let` is next.
  function atFunction(): boolean {
    const j = at("kw", "async") ? i + 1 : i;
    return toks[j].k === "kw" && toks[j].text === "let" && called(j + 1);
  }

  // Functions that are declared one after another, the `run` in `stmts`, can
  // call each other. One that is called by one before it is declared `ahead`
  // of them all, as a function of its type that nothing calls, and gets its
  // own where it is written.
  function ahead(stmts: Stmt[], run: Declared[]) {
    const first: Stmt[] = [];
    for (const [n, f] of run.entries()) {
      const before = run.slice(0, n);
      if (
        before.some((b) => b.name === f.name) ||
        !before.some((b) => b.names.has(f.name))
      ) continue;
      for (let j = f.from; j <= f.at; j++) {
        const s = stmts[j];
        if (s.k !== "let" || s.init.k !== "lambda") continue;
        const { pos } = s;
        const cond: Expr = { k: "bool", pos, value: true };
        const body: Expr = { k: "block", pos, stmts: [] };
        const never: Expr = { k: "while", pos, cond, body };
        const init: Expr = {
          k: "lambda",
          pos,
          params: s.init.params.map((p) => ({ ...p })),
          ret: s.init.ret,
          body: { k: "block", pos, stmts: [], tail: never },
        };
        const { name } = s;
        first.push({ k: "let", pos, name, init, mut: false, ahead: true });
        s.fills = true;
      }
    }
    if (first.length > 0) stmts.splice(run[0].from, 0, ...first);
  }

  function expr(): Expr {
    return chain(operand(), undefined);
  }

  // At `name:`, consumes it and returns the name.
  // Counts the hidden variables made for tuples.
  let temps = 0;

  // What a tuple of `n` members, of which `labels` are named, must be.
  function tupleShape(pos: Pos, n: number, labels: string[]) {
    if (labels.length > 0 && labels.length < n) {
      fail(pos, "name every member of a tuple or none");
    }
    if (n < 2) fail(pos, "a tuple has two or more members");
    if (n > MAX_TUPLE) {
      fail(pos, "a tuple has at most " + MAX_TUPLE + " members");
    }
    for (const [k, l] of labels.entries()) {
      if (labels.indexOf(l) !== k) {
        fail(pos, "member `" + l + "` is named twice");
      }
    }
  }
  function isTupleExpr(e: Expr): boolean {
    return e.k === "ctor" && e.std === true && e.name.startsWith("Tuple");
  }
  function member(of: string, n: number, pos: Pos): Expr {
    const e: Expr = { k: "var", pos, name: of };
    return { k: "field", pos, e, name: "_" + n, namePos: pos };
  }

  // `(a, b) = value`: the value is made first, and then each of its
  // members is assigned, so `(x, y) = (y, x)` swaps the two.
  function assignTuple(target: Expr, value: Expr): Expr {
    if (target.k !== "ctor") throw new Error("not a tuple");
    const pos = target.pos;
    if (target.labels !== undefined) {
      fail(pos, "the tuple that is assigned to has no names");
    }
    const tmp = "%t" + temps++;
    const stmts: Stmt[] = [
      {
        k: "let",
        pos,
        name: tmp,
        init: value,
        mut: false,
        arity: target.args.length,
        to: target.args,
      },
    ];
    for (const [n, a] of target.args.entries()) {
      const from = member(tmp, n, a.pos);
      if (a.k === "var" && a.name === "_") continue;
      const to = asked(a);
      if (
        !isTupleExpr(a) && !["var", "index", "field", "static"].includes(to.k)
      ) {
        fail(a.pos, "only a variable, element or field can be assigned to");
      }
      const e = isTupleExpr(a) ? assignTuple(a, from) : assigned(a, to, from);
      stmts.push({ k: "expr", pos: a.pos, e, semi: true });
    }
    return { k: "block", pos, stmts };
  }

  // `let (a, (b, _)) = value`: the names in the parentheses. Before them
  // may be a struct, `of`: `let Point(x, y) = value`.
  type Names = {
    pos: Pos;
    name?: string;
    parts?: Names[];
    of?: { name: string; mod?: string; labels?: string[] };
  };
  // Whether what is at `j` is such parentheses, and not one name. With a
  // `[` in them, `get Type([i:I64]):T { ... }`, they are a subscript's.
  function atParts(j: number): boolean {
    const is = (k: number, c: string) =>
      toks[k].k === "op" && toks[k].text === c;
    if (is(j, "(")) return true;
    const k = atQualified(j) ? j + 2 : j;
    return toks[k].k === "upper" && is(k + 1, "(") && !is(k + 2, "[");
  }
  function names(): Names {
    if (atParts(i) && !at("op", "(")) {
      const pos = toks[i].pos;
      const mod = qualifier();
      const name = toks[i++].text;
      const { args, labels } = fieldsOf(name, pos, () => {
        // `let Point(x:I64) ...`, written as a function is.
        if (at("upper") && !atParts(i)) {
          fail(
            toks[i].pos,
            "expected a variable name, found " + describe(toks[i]) +
              ": `let " + name + "(x, y) = value` takes a `" + name +
              "` apart",
          );
        }
        return names();
      });
      return { pos, parts: args, of: { name, mod, labels } };
    }
    if (at("op", "(")) {
      const pos = toks[i].pos;
      const parts = list("(", ")", names);
      if (parts.length < 2) fail(pos, "a tuple has two or more members");
      return { pos, parts };
    }
    const t = expect("lower", undefined, "a variable name");
    return { pos: t.pos, name: t.text };
  }
  // The rest of `let (a, b) = value` or `var (a, b):Type = value`, in a
  // block or at the top of a file, as the variables that it makes.
  function tupleDecl(kw: Tok, out: Stmt[]) {
    const to = names();
    const ann = accept(":") ? typeExpr() : undefined;
    op("=");
    const init = expr();
    end();
    letTuple(to, init, ann, kw.text === "var", out);
  }
  // Those at the top of a file. The tuple is a hidden one, whose value is
  // that of a block, where it is made sure to have as many members.
  function topTuple(kw: Tok): GlobalDecl[] {
    const made: Stmt[] = [];
    tupleDecl(kw, made);
    return made.map((s) => {
      if (s.k !== "let") throw new Error("not a variable");
      const pos = s.pos;
      return {
        name: qualify(modName, s.name),
        short: s.name,
        mod,
        pos,
        init: s.arity === undefined && s.ann === undefined ? s.init : {
          k: "block",
          pos,
          stmts: [s],
          tail: { k: "var", pos, name: s.name },
        },
        mut: s.mut,
      };
    });
  }
  // A struct's fields are read by a `match` for each name, with a pattern
  // that binds it alone. If there is no name, one `match` still says
  // whether the pattern is right.
  function letStruct(to: Names, tmp: string, mut: boolean, out: Stmt[]) {
    const found: Names[] = [];
    const find = (n: Names) => {
      if (n.parts !== undefined) n.parts.forEach(find);
      else if (n.name !== "_") found.push(n);
    };
    find(to);
    const only = (n: Names, one: Names | undefined): Pattern => {
      const pos = n.pos;
      if (n.parts === undefined) {
        return n === one ? { k: "bind", pos, name: "%p" } : { k: "wild", pos };
      }
      const args = n.parts.map((p) => only(p, one));
      return n.of === undefined
        ? { k: "tuple", pos, args }
        : { k: "record", pos, ...n.of, args };
    };
    const read = (one: Names | undefined, name: string) => {
      const pos = (one ?? to).pos;
      const from: Expr = { k: "var", pos: to.pos, name: tmp };
      const body: Expr = one === undefined
        ? { ...from }
        : { k: "var", pos, name: "%p" };
      const arms = [{ pat: only(to, one), body }];
      const init: Expr = { k: "match", pos: to.pos, scrut: from, arms };
      out.push({ k: "let", pos, name, init, mut });
    };
    for (const n of found) read(n, n.name!);
    if (found.length === 0) read(undefined, "%t" + temps++);
  }
  function letTuple(
    to: Names,
    init: Expr,
    ann: TypeExpr | undefined,
    mut: boolean,
    out: Stmt[],
  ) {
    const tmp = "%t" + temps++;
    if (to.of !== undefined) {
      out.push({ k: "let", pos: to.pos, name: tmp, ann, init, mut: false });
      letStruct(to, tmp, mut, out);
      return;
    }
    const arity = to.parts!.length;
    out.push({
      k: "let",
      pos: to.pos,
      name: tmp,
      ann,
      init,
      mut: false,
      arity,
    });
    for (const [n, part] of to.parts!.entries()) {
      const from = member(tmp, n, part.pos);
      if (part.parts !== undefined) letTuple(part, from, undefined, mut, out);
      else if (part.name !== "_") {
        out.push({
          k: "let",
          pos: part.pos,
          name: part.name!,
          init: from,
          mut,
        });
      }
    }
  }

  // A word of the language can be a label: `xs.prefix(while: f)`.
  function fieldLabel(): string | undefined {
    if (
      (toks[i].k !== "lower" && !wordAt(i)) || toks[i + 1].k !== "op" ||
      toks[i + 1].text !== ":"
    ) return undefined;
    if (toks[i].text === "_") {
      fail(toks[i].pos, "`_` names nothing: what has no name is written alone");
    }
    i += 2;
    return toks[i - 2].text;
  }

  // What an `if` or a `while` asks: conditions with commas between them,
  // each of which must hold, and is asked if those before it do. One is a
  // Bool, or `let pattern = value`, whose names the rest may use.
  type Asked = { comma: Pos; pat?: Pattern; e: Expr };
  function conditions(): Asked[] {
    const all: Asked[] = [];
    do all.push(condition()); while (accept(","));
    return all;
  }
  // One of them. In `let pattern = value` a bare name stands for
  // `.some(name)`, as in Swift, and so does a bare `_`, which asks only
  // whether a value is there; and `let x` alone is `let x = x`. With `var` for `let`, each name the pattern
  // binds is a `var`.
  function condition(): Asked {
    const comma = toks[i - 1].pos;
    if (toks[i - 1].text === "," && at("op", "{")) {
      fail(toks[i].pos, "expected a condition after `,`, found `{`");
    }
    if (!at("kw", "let") && !at("kw", "var")) {
      const e = plain();
      if (at("op", "=")) {
        fail(
          toks[i].pos,
          "`=` gives a variable its value: `==` asks whether two are equal",
        );
      }
      return { comma, e };
    }
    const mut = toks[i++].text === "var";
    const pat = pattern();
    if (mut) varPattern(pat);
    const { pos } = pat;
    if (pat.k === "bind" && (at("op", "{") || at("op", ","))) {
      return { comma, pat: some(pat), e: { k: "var", pos, name: pat.name } };
    }
    op("=");
    const whole = pat.k === "bind" || pat.k === "wild" ? some(pat) : pat;
    return { comma, pat: whole, e: plain() };
  }
  // All of `asked`, as one expression.
  function every(asked: Asked[]): Expr | undefined {
    let all: Expr | undefined = undefined;
    for (const { comma, pat, e } of asked) {
      const r: Expr = pat === undefined
        ? e
        : { k: "fits", pos: pat.pos, pat, e };
      all = all === undefined
        ? r
        : { k: "binary", pos: comma, op: "&&", l: all, r };
    }
    return all;
  }
  // The `match` of what `asked`, which has a `let`, asks, with `body` for
  // when all of it holds and `other` for when not.
  function matchOf(
    pos: Pos,
    asked: Asked[],
    body: Expr,
    other: Expr,
    quiet: boolean,
  ): Expr {
    // A Bool before the first `let` is matched with `true`.
    const first = asked.findIndex((a) => a.pat !== undefined);
    const from = first === 0 ? 1 : first;
    const scrut = first === 0 ? asked[0].e : every(asked.slice(0, first))!;
    const pat: Pattern = first === 0
      ? asked[0].pat!
      : { k: "bool", pos: scrut.pos, value: true };
    const guard = every(asked.slice(from));
    return {
      k: "match",
      pos,
      scrut,
      arms: [{ pat, guard, body }, { pat: { k: "wild", pos }, body: other }],
      quiet,
    };
  }

  function some(p: Pattern): Pattern {
    return { k: "ctor", pos: p.pos, name: "some", args: [p], std: true };
  }

  // What a `for` loops over. A range written there is taken apart, so
  // that the loop can count without making one.
  function ranged(e: Expr): { iter: Expr; to?: Expr; through: boolean } {
    if (e.k === "binary" && (e.op === "..<" || e.op === "...")) {
      return { iter: e.l, to: e.r, through: e.op === "..." };
    }
    return { iter: e, to: undefined, through: false };
  }

  // Whether what comes next ends an expression instead of going on with
  // it: a closing bracket, a comma, a `{`, or a new line.
  function closing(): boolean {
    return at("eof") || fresh() ||
      [")", "]", "}", ",", ";", "{"].some((c) => at("op", c));
  }

  // How group `a` stands to group `b`: it binds tighter, looser, the same,
  // or neither, if nothing orders the two.
  function order(a: string, b: string): string {
    if (a === b) return "same";
    if (table.below.get(a)!.includes(b)) return "higher";
    if (table.below.get(b)!.includes(a)) return "lower";
    return "none";
  }

  // The group of the binary operator that is next, if one is.
  function infixAhead(): string | undefined {
    const t = toks[i];
    if (t.k !== "op") return undefined;
    // `+`, `-`, `~`, `...` and `..<` can also begin an expression, so at
    // the start of a line they do, as does any operator against what
    // follows it.
    if (
      fresh() &&
      (["+", "-", "~", "...", "..<"].includes(t.text) || t.fix === "prefix")
    ) return undefined;
    // The `?` of `cond ? a : b`, which has space before it.
    if (t.text === "?" && t.fix === "infix") return TERNARY_GROUP;
    const text = operator();
    const g = table.infix.get(text);
    if (g !== undefined) return g;
    // An operator that is no other kind, after a value: one that wants
    // declaring.
    const known = text === "=" || text === "=>" || COMPOUND.includes(text) ||
      PREFIX.includes(text) || table.prefix.includes(text) ||
      table.postfix.includes(text);
    if (t.fix !== undefined && !known) {
      if (text.startsWith("/*")) fail(t.pos, NO_BLOCK_COMMENT);
      noSignedRange(t);
      noStep(t);
      fail(
        t.pos,
        "`" + text + "` is not an operator between two values: declare " +
          "it, as in `infix operator " + text + "`",
      );
    }
    return undefined;
  }

  // `x++` and `--x`, which other languages have.
  function noStep({ k, pos, text, fix }: Tok) {
    if (k !== "op" || (text !== "++" && text !== "--")) return;
    if (fix !== "prefix" && fix !== "postfix") return;
    fail(
      pos,
      "there is no `" + (fix === "prefix" ? text + "x" : "x" + text) +
        "`: it is written `x " + text[0] + "= 1`",
    );
  }

  // `2...-2`: `...-` is one operator, and not the range that is meant.
  function noSignedRange({ k, pos, text }: Tok) {
    if (k !== "op" || !/^\.\.[.<][-+]$/.test(text)) return;
    const dots = text.slice(0, 3);
    fail(
      pos,
      "`" + text + "` is one operator: write `" + dots + " " + text[3] +
        "`, with a space, or `" + dots + "(" + text[3] + "x)`",
    );
  }

  // The binary operators after `l` that bind tighter than group `outer`,
  // with what they join: or, with no `outer`, all of them. A group that
  // groups to the right goes on with operators of its own group too.
  function chain(l: Expr, outer: string | undefined): Expr {
    let last: string | undefined = undefined;
    let lastText = "";
    while (true) {
      // `a as T`, unless `as` begins a line of its own.
      const g = at("lower", "as") && !fresh() ? CASTING_GROUP : infixAhead();
      if (g === undefined) return l;
      const text = operator();
      const t = toks[i];
      if (outer !== undefined) {
        const o = order(g, outer);
        if (o === "lower") return l;
        if (o === "same" && table.assoc.get(g) !== "right") return l;
        if (o === "none") unordered(t, text, outer);
      }
      if (last !== undefined && order(g, last) === "none") {
        unordered(t, text, last);
      }
      if (last === g && table.assoc.get(g) === "none") {
        fail(
          t.pos,
          "`" + lastText + "` and `" + text + "` do not chain: " +
            (lastText === "<" && text === ">" && toks[i + 1].text === "("
              ? "a call is given no types: `let x:T = f(y)` says what it " +
                "is to give"
              : "put one in parentheses"),
        );
      }
      last = g;
      lastText = text;
      if (g === CASTING_GROUP) {
        // `a as T` is a call of `%as`, which the checker makes the value
        // `a` holds as a `T?`. Nothing written can be named `%as`.
        i++;
        const pos = toks[i].pos;
        const written: Expr = { k: "type", pos, t: typeExpr(false, true) };
        l = {
          k: "call",
          pos: t.pos,
          callee: { k: "var", pos: t.pos, name: "%as" },
          args: [l, written],
        };
        continue;
      }
      if (g === TERNARY_GROUP) {
        // `cond ? a : b` is `if cond { a } else { b }`. Between `?` and
        // `:` is any expression, and after `:` what binds tighter, or
        // another of these: `a ? b : c ? d : e` is `a ? b : (c ? d : e)`.
        i++;
        const then = expr();
        if (!at("op", ":")) {
          fail(
            toks[i].pos,
            "expected `:`, as in `cond ? a : b`, found " + describe(toks[i]),
          );
        }
        i++;
        const otherwise = chain(operand(), g);
        const branch = (e: Expr): Expr => ({
          k: "block",
          pos: e.pos,
          stmts: [],
          tail: e,
        });
        l = {
          k: "if",
          pos: t.pos,
          cond: l,
          then: branch(then),
          else: branch(otherwise),
        };
        continue;
      }
      if (text === "..." && t.fix === "postfix") {
        // `a...`: a range with no end of its own.
        i++;
        l = { k: "unary", pos: t.pos, op: "x...", e: l };
        continue;
      }
      // Swift's rule: an operator between two values has space on both
      // sides of it or on neither. Before a closing bracket it is missing
      // its value, which the next step says. In `a/.b` it has none, though
      // the dot makes `/` one after a value, if there were such a one.
      const next = toks[i + (shifted() ? 2 : 1)];
      const dotted = t.fix === "postfix" && next.k === "op" &&
        next.text === "." && next.pos.line === t.pos.line &&
        next.pos.col === t.pos.col + text.length;
      const ends = next.k === "eof" ||
        next.k === "op" && [")", "]", "}", ",", ";"].includes(next.text);
      if (t.fix !== undefined && t.fix !== "infix" && !ends && !dotted) {
        // `x++` alone on its line, or before an operator, and no `a++ b`.
        if (next.pos.line !== t.pos.line || next.fix === "infix") noStep(t);
        fail(
          t.pos,
          "`" + text + "` between two values has a space on both sides or " +
            "on neither: `a " + text + " b` or `a" + text + "b`",
        );
      }
      i += shifted() ? 2 : 1;
      if (text === "..." && closing()) {
        l = { k: "unary", pos: t.pos, op: "x...", e: l };
        continue;
      }
      l = joined(t.pos, text, l, chain(operand(), g));
    }
  }

  // `l op r`.
  function joined(pos: Pos, op: string, l: Expr, r: Expr): Expr {
    if (op !== "??") return { k: "binary", pos, op, l, r };
    // `a ?? b` is `a`'s value if it has one, and otherwise `b`, which is
    // only then worked out.
    const v: Expr = { k: "var", pos, name: "%value" };
    return {
      k: "match",
      pos,
      scrut: l,
      arms: [
        { pat: some({ k: "bind", pos, name: "%value" }), body: v },
        { pat: { k: "wild", pos }, body: r },
      ],
    };
  }

  // An operator alone between brackets or commas, as the `+` of
  // `xs.reduce(0, +)`, or after a `=`, as in `let add:(I64, I64):I64 = +`:
  // the closure `{ $0 + $1 }`. `...` alone is a range.
  function operatorAlone(): Expr | undefined {
    const t = toks[i];
    const before = toks[i - 1];
    if (t.k !== "op" || before?.k !== "op") return undefined;
    if (!["(", ",", "[", ":", "="].includes(before.text)) return undefined;
    const text = operator();
    const end = i + (shifted() ? 2 : 1);
    const next = toks[end];
    const ends = before.text === "=" &&
      (next.k === "eof" || next.pos.line > t.pos.line ||
        next.k === "op" && [";", "}"].includes(next.text));
    if (!ends && (next.k !== "op" || ![")", ",", "]"].includes(next.text))) {
      return undefined;
    }
    if (!table.infix.has(text) || text === "..." || text === "..<") {
      return undefined;
    }
    i = end;
    const pos = t.pos;
    const params = ["$0", "$1"].map((name) => ({ name, pos }));
    const [l, r] = params.map((p): Expr => ({ k: "var", ...p }));
    const tail = joined(pos, text, l, r);
    const body: Expr = { k: "block", pos, stmts: [], tail };
    return { k: "lambda", pos, params, body, implicit: true };
  }

  function unordered(t: Tok, text: string, group: string): never {
    fail(
      t.pos,
      "nothing orders `" + text + "`, of " +
        (text === "?" ? TERNARY_GROUP : table.infix.get(text)) +
        ", and the operator before it, of " + group +
        ": put one in parentheses",
    );
  }

  // What a binary operator joins: a unary expression, or `...b` or `..<b`,
  // a range with no start of its own, whose end is what binds tighter
  // than a range.
  function operand(): Expr {
    if (at("op", "...") || at("op", "..<")) {
      const t = toks[i++];
      // A sign is kept apart from the dots: `... -2`.
      if (!at("op", "-") && !at("op", "+")) prefixed(t);
      const e = chain(operand(), RANGE_GROUP);
      return { k: "unary", pos: t.pos, op: t.text + "x", e };
    }
    return unary();
  }

  // `^` makes or follows a link; written between two values, or as
  // `^=`, it is taken for the exclusive or of C.
  function noXor() {
    const next = toks[i + 1];
    const glued = next.k === "op" && next.text === "=" &&
      next.pos.line === toks[i].pos.line &&
      next.pos.col === toks[i].pos.col + 1;
    const operand = ["int", "big", "float", "lower", "upper", "str"]
      .includes(next.k);
    if ((glued || operand) && next.pos.line === toks[i].pos.line) {
      fail(
        toks[i].pos,
        "there is no `^`: the exclusive or of two integers is `a ~ b`",
      );
    }
  }

  // An argument, or what is between the commas of a literal: `...xs` there
  // is each of the elements of `xs`, and a range with no start of its own
  // has parentheses, `(...3)`.
  function spreadable(): Expr {
    if (at("op", "....")) {
      // `....xs` is `...` and `.xs`, a field of `self`.
      const t = toks[i];
      const pos = { ...t.pos, col: t.pos.col + 3 };
      toks[i] = { ...t, text: "...", fix: "prefix" };
      toks.splice(i + 1, 0, { ...t, text: ".", pos, fix: undefined });
    }
    const next = toks[i + 1];
    const alone = next?.k === "op" && [")", "]", ","].includes(next.text);
    if (!at("op", "...") || alone) return expr();
    const t = toks[i++];
    prefixed(t);
    return { k: "unary", pos: t.pos, op: SPREAD, e: expr() };
  }

  function unary(): Expr {
    const alone = operatorAlone();
    if (alone !== undefined) return alone;
    if (at("kw", "try")) {
      const t = toks[i++];
      return { k: "try", pos: t.pos, e: unary() };
    }
    if (at("kw", "await")) {
      const t = toks[i++];
      if (!inAsync) {
        fail(
          t.pos,
          "`await` is for an `async` function: `async let name() { ... }`, " +
            "or a closure, `async { ... }`",
        );
      }
      return { k: "unary", pos: t.pos, op: "await", e: unary() };
    }
    if (at("op", "-") || at("op", "+") || at("op", "!") || at("op", "~")) {
      const t = toks[i++];
      prefixed(t);
      return { k: "unary", pos: t.pos, op: t.text, e: unary() };
    }
    const t = toks[i];
    if (t.k === "op" && t.fix === "prefix" && !PREFIX.includes(t.text)) {
      // An operator declared to go before a value, as `√x`.
      if (!table.prefix.includes(t.text)) {
        noSignedRange(t);
        noStep(t);
        fail(
          t.pos,
          "`" + t.text + "` is not an operator before a value: declare " +
            "it, as in `prefix operator " + t.text + "`",
        );
      }
      i++;
      return { k: "unary", pos: t.pos, op: t.text, e: unary() };
    }
    return postfix();
  }

  // Fails unless `t`, an operator before a value, is written against it,
  // as Swift has it: `-x`, not `- x`.
  function prefixed(t: Tok) {
    if (t.fix === undefined || t.fix === "prefix") return;
    fail(
      t.pos,
      "`" + t.text + "` before a value is written against it, as in `" +
        t.text + "x`",
    );
  }

  // Calls, indexing and field access: any expression followed by `(args)`,
  // `[index]` or `.name`, repeatedly. Block-like
  // expressions are excluded so that a statement such as `if c { .. }` is
  // not glued to a parenthesized expression on the next line.
  // Whether a `?` that marks an optional is next: one that touches what
  // is before it. With space before it, it is the `?` of `cond ? a : b`.
  function optionalMark(): boolean {
    return at("op", "?") && toks[i].fix === undefined;
  }

  // `x > 3? a : b`: a `?` that touches what is before it, with a value
  // after a space, is taken for the one of `cond ? a : b`.
  function spacedChoice() {
    const here = toks[i].pos;
    const next = toks[i + 1];
    const operand = ["int", "big", "float", "lower", "upper", "str"]
      .includes(next.k);
    if (
      operand && next.pos.line === here.line && next.pos.col > here.col + 1
    ) {
      fail(
        here,
        "the `?` of `cond ? a : b` has a space before it: one that " +
          "touches what is before it marks an optional",
      );
    }
  }

  // Whether `e`, as it is written, can be a type with a `?` after it, as
  // in `I64?.name`, and not a value.
  function typeLike(e: Expr): boolean {
    switch (e.k) {
      case "type":
      case "optional":
        return true;
      case "ctor":
        return e.std
          ? e.name !== "nil" && e.args.every(typeLike)
          : e.bare === true;
      case "array":
        return e.elems.length === 1 && typeLike(e.elems[0]);
      case "map":
        return e.entries.length === 1 && typeLike(e.entries[0].key) &&
          typeLike(e.entries[0].value);
      case "caret":
        return typeLike(e.e);
    }
    return false;
  }

  // Whether the `?` that is next asks for something of the value `e`, if
  // there is one: `e?.name`, `e?[i]`, `e?(x)` or `e?^`, with no space.
  function asks(e: Expr): boolean {
    const here = toks[i].pos;
    const next = toks[i + 1];
    return next.k === "op" && [".", "[", "(", "^"].includes(next.text) &&
      next.pos.line === here.line && next.pos.col === here.col + 1 &&
      !typeLike(e);
  }

  function postfix(): Expr {
    // An `if`, `match` or block ends where its braces do, unless it was
    // put in parentheses.
    const wrapped = at("op", "(");
    const e = primary();
    return blockLike(e) && !wrapped ? e : suffixed(e, false);
  }

  // Whether `e`, which has just been read, is `(x.f)`: a member's name ends one
  // that is not in parentheses.
  function parted(e: Expr): boolean {
    return (e.k === "field" || e.k === "static") &&
      toks[i - 1].k === "op" && toks[i - 1].text === ")";
  }

  // Fails if the `{` that is next, which begins the body of a `for`, an `if`
  // or the like, was meant for a closure: it has the parameters of one, and
  // the body or more of the value comes after it.
  function noTrailing() {
    const names = closureHead(i + 1) >= 0;
    let asks = names;
    let depth = 0;
    let j = i;
    for (;; j++) {
      const t = toks[j];
      if (t.k === "eof") return;
      if (t.k === "lower" && /^\$\d/.test(t.text)) asks = true;
      if (t.k !== "op") continue;
      if (t.text === "{") depth++;
      else if (t.text === "=>" && depth === 1) return;
      else if (t.text === "}" && --depth === 0) break;
    }
    const next = toks[j + 1];
    // A comma may also end an arm of a `match` in a closure, whose `$0` is
    // that one's.
    const outer = closures.at(-1) ?? -2;
    const goesOn = names || outer === -2
      ? ["{", ".", "&&", "||", ","]
      : ["{", ".", "&&", "||"];
    if (
      !asks || next.k !== "op" || next.pos.line !== toks[j].pos.line ||
      !goesOn.includes(next.text)
    ) return;
    fail(
      toks[i].pos,
      "this `{` begins the body: a call that ends in a closure goes in " +
        "parentheses here, as in `(xs.map { ... })`",
    );
  }

  // `e` and what follows it. After a `?.`, `chained`, that is all that is
  // asked of the value there may be, up to an operator declared to go after
  // a value.
  function suffixed(e: Expr, chained: boolean): Expr {
    // At the start of a line each of these begins something new: a
    // parenthesized expression, an array, or `.name` for `self.name`.
    let trailed = false;
    while (true) {
      // A closure after a call, on its line, is the call's last argument:
      // `array(5) { i in i * i }`, and `xs.map { $0 * 2 }` with no others.
      // Only one is.
      if (at("op", "{") && !bare && !newline()) {
        if (trailed) break;
        if (e.k === "call") e.args.push(closure());
        else if (
          e.k === "var" || e.k === "field" || e.k === "static" ||
          e.k === "callee"
        ) {
          const grouped = parted(e);
          e = { k: "call", pos: e.pos, callee: e, args: [closure()] };
          if (grouped) e.grouped = true;
        } else break;
        trailed = true;
        continue;
      }
      if (at("op", "{") && bare && !newline()) noTrailing();
      const t = toks[i];
      if (
        t.k === "op" && t.fix === "postfix" && table.postfix.includes(t.text)
      ) {
        // An operator declared to go after a value, as `x°`.
        if (chained) break;
        i++;
        e = { k: "unary", pos: t.pos, op: "x" + t.text, e };
        continue;
      }
      if (at("op", "!") && t.fix === "postfix" && !fresh()) {
        // `e!` is the value of `e`, which must have one: the field `%some`
        // of it.
        i++;
        trailed = false;
        e = { k: "field", pos: e.pos, e, name: "%some", namePos: t.pos };
        continue;
      }
      if (
        !(at("op", "(") || at("op", "[") || at("op", ".") || optionalMark() ||
          at("op", "^")) ||
        fresh()
      ) break;
      trailed = false;
      // `T?` is a type: the Option of the type before it.
      if (optionalMark() && asks(e)) {
        // `e?.name` is `.some` of what that gives of the value of `e`, or
        // `nil`, and so for all that follows: see `One or nil`.
        const pos = toks[i++].pos;
        const body = suffixed({ k: "var", pos, name: "%maybe" }, true);
        const none: Expr = { k: "ctor", pos, name: "nil", args: [], std: true };
        e = {
          k: "match",
          pos,
          scrut: e,
          arms: [
            { pat: some({ k: "bind", pos, name: "%maybe" }), body },
            { pat: { k: "wild", pos }, body: none },
          ],
        };
      } else if (optionalMark()) {
        spacedChoice();
        i++;
        e = { k: "optional", pos: e.pos, e };
      } else if (at("op", "^")) {
        noXor();
        i++;
        e = { k: "caret", pos: e.pos, e };
      } else if (accept(".")) {
        // `t.0` is the first member of a tuple, its field `_0`.
        // `Type.nil` is the choice `nil` of a union.
        const f = at("int") || at("kw", "nil")
          ? toks[i++]
          : memberName("a field name");
        const name = f.k === "int" ? "_" + f.text : f.text;
        e = { k: "field", pos: e.pos, e, name, namePos: f.pos };
      } else if (at("op", "(")) {
        // An argument may be given the name of its parameter, and a
        // choice the names of its fields: `.rect(w: 1, h: 2)`. `labels`
        // has one for each argument up to the last named one, "" where
        // none is written.
        const labels: string[] = [];
        const callee = e;
        const grouped = parted(e);
        const args = list("(", ")", (): Expr => {
          labels.push(fieldLabel() ?? "");
          // `var x` gives a parameter declared `var` the variable itself.
          if (at("kw", "var")) {
            const pos = toks[i++].pos;
            return { k: "inout", pos, e: expr() };
          }
          return labels.at(-1) === "" ? spreadable() : expr();
        });
        while (labels.length > 0 && labels.at(-1) === "") labels.pop();
        e = { k: "call", pos: e.pos, callee, args };
        if (labels.length > 0) e.labels = labels;
        if (grouped) e.grouped = true;
      } else {
        i++;
        const index = within(subscript);
        op("]");
        e = { k: "index", pos: e.pos, e, i: index };
      }
    }
    return e;
  }

  // What is between the brackets of `xs[i]`. `...` alone there is all of
  // it, `0...`.
  function subscript(): Expr {
    const next = toks[i + 1];
    if (!at("op", "...") || next.k !== "op" || next.text !== "]") {
      return expr();
    }
    const { pos } = toks[i++];
    return { k: "unary", pos, op: "x...", e: { k: "int", pos, text: "0" } };
  }

  function primary(): Expr {
    const pos = toks[i].pos;
    // `name: while ...` and `name: for ...` name a loop, for `break name`
    // and `continue name` inside it.
    let label: string | undefined = undefined;
    if (
      toks[i].k === "lower" && toks[i + 1].k === "op" &&
      toks[i + 1].text === ":" &&
      toks[i + 2].k === "kw" &&
      (toks[i + 2].text === "while" || toks[i + 2].text === "for")
    ) {
      label = toks[i].text;
      i += 2;
    }
    const t = toks[i];
    if (t.k === "int") {
      i++;
      return { k: "int", pos, text: t.text };
    }
    if (t.k === "big") {
      i++;
      return bigLiteral(pos, t.text);
    }
    if (t.k === "float") {
      i++;
      const [bits, bits32] = t.text.split(" ");
      return { k: "float", pos, bits, bits32 };
    }
    if (t.k === "str") {
      i++;
      return { k: "str", pos, value: t.text };
    }
    if (t.k === "regexp") {
      // `/source/switches`, checked now and compiled by `regexpLiteral`
      // in core.tsugi.
      i++;
      const cut = t.text.indexOf("/");
      const switches = t.text.slice(0, cut);
      const source = t.text.slice(cut + 1);
      const why = checkRegExp(source, switches);
      if (why !== undefined) fail(pos, why);
      return {
        k: "call",
        pos,
        callee: { k: "var", pos, name: "core.regexpLiteral" },
        args: [
          { k: "str", pos, value: source },
          { k: "str", pos, value: switches },
        ],
      };
    }
    if (at("kw", "true") || at("kw", "false")) {
      i++;
      return { k: "bool", pos, value: t.text === "true" };
    }
    if (at("kw", "nil")) {
      // The checker says whose `nil` it is, as the place wants.
      i++;
      return { k: "ctor", pos, name: "nil", args: [], std: true };
    }
    // `STD::name` is the top-level function or variable `name` of core,
    // whatever this file calls by that name: written as `module.name` is.
    if (atStd() && toks[i + 2].k === "lower") {
      i += 2;
      const member = toks[i++];
      return {
        k: "field",
        pos,
        e: { k: "var", pos, name: "STD" },
        name: member.text,
        namePos: member.pos,
      };
    }
    if (atJoined()) return { k: "type", pos, t: typeExpr() };
    if (t.k === "upper" || atQualified()) {
      const q = qualifier();
      const name = toks[i++].text;
      // `Name<A, B>` is a type, with its arguments; called, or given its
      // fields, it makes a value of that type.
      let written: TypeExpr[] | undefined = undefined;
      // `Name^(args)` makes a value and a link to it.
      const caret = () =>
        at("op", "^") && toks[i + 1].k === "op" && toks[i + 1].text === "(" &&
        !newline();
      if (atTypeArgs()) {
        written = list("<", ">", () => typeExpr());
        if (
          !at("op", "(") && !at("op", "::") && !recordAt(i) && !caret() &&
          (!at("op", "{") || bare || newline())
        ) {
          const t: TypeExpr = { k: "name", pos, name, mod: q, args: written };
          return { k: "type", pos, t };
        }
      }
      if (accept("::")) {
        const member = staticName();
        return {
          k: "static",
          pos,
          tyName: name,
          mod: q,
          name: member.text,
          namePos: member.pos,
          written,
        };
      }
      // `Name { field: ...` is a record; nothing else starts that way.
      if (recordAt(i)) {
        const fields = list("{", "}", (): FieldInit => {
          const f = expect("lower", undefined, "a field name");
          op(":");
          return { name: f.text, pos: f.pos, value: expr() };
        });
        return { k: "record", pos, name, mod: q, fields, written };
      }
      const boxed = caret();
      if (boxed) i++;
      // Values with no name may follow the named ones, for a variadic
      // field; or the first ones have none, as in
      // `BigFloat(x, precision: 64)`.
      const labels: string[] = [];
      let plain = 0;
      const called = at("op", "(");
      const args = called
        ? list("(", ")", () => {
          const l = fieldLabel();
          if (l !== undefined && labels.length === 0) {
            for (let n = 0; n < plain; n++) labels.push("");
          }
          if (
            l === undefined ? labels[0] === "" : plain > 0 && labels[0] !== ""
          ) {
            fail(pos, "name every field of `" + name + "` or none");
          }
          if (l === undefined) plain++;
          else labels.push(l);
          return l === undefined ? spreadable() : expr();
        })
        : [];
      // `Iterator { ... }` is `Iterator({ ... })`, as of a function.
      const trailed = at("op", "{") && !bare && !newline();
      if (trailed) args.push(closure());
      const made: Expr = {
        k: "ctor",
        pos,
        name,
        mod: q,
        args,
        labels: labels.length > 0 ? labels : undefined,
        written,
        bare: !called && !trailed,
      };
      return boxed ? { k: "caret", pos, e: made } : made;
    }
    if (t.k === "lower" && t.text[0] === "$") {
      i++;
      if (t.text === "$") {
        // `$` is the function it is written in, so `$(n - 1)` calls it.
        if (closures.length > 0) return { k: "callee", pos };
        if (owner === undefined) {
          fail(pos, "`$` is the function it is written in: there is none here");
        }
        if (owner.kind === "fn") return { k: "callee", pos };
        if (owner.kind === "static") {
          return {
            k: "static",
            pos,
            tyName: "Self",
            name: owner.name,
            namePos: pos,
          };
        }
        return {
          k: "field",
          pos,
          e: { k: "var", pos, name: "self" },
          name: owner.name,
          namePos: pos,
        };
      }
      // `$0` is the first parameter of a closure that names none, or of a
      // function that is declared, if it is written `_` there.
      const top = closures.length - 1;
      if (top < 0 || closures[top] === -2) {
        const p = given[Number(t.text.slice(1))];
        if (p !== undefined && p.place === t.text) {
          note(t.text);
          return { k: "var", pos, name: t.text };
        }
        if (given.some((p) => p.place !== undefined)) {
          fail(
            pos,
            p !== undefined
              ? "`" + t.text + "` has a name here: `" + p.name + "`"
              : "there is no `" + t.text + "` here: the function takes " +
                given.length + " argument(s)",
          );
        }
        fail(
          pos,
          "`" + t.text + "` is a parameter of a closure that names none: `{ " +
            t.text + " }`",
        );
      }
      closures[top] = Math.max(closures[top], Number(t.text.slice(1)));
      return { k: "var", pos, name: t.text };
    }
    if (t.k === "lower" || at("kw", "self")) {
      i++;
      note(t.text);
      return { k: "var", pos, name: t.text };
    }
    // `::name` is `Self::name`.
    if (at("op", "::")) {
      i++;
      const member = staticName();
      return {
        k: "static",
        pos,
        tyName: "Self",
        name: member.text,
        namePos: member.pos,
      };
    }
    // `.name` is `self.name`, or the choice `name` of the union that is
    // wanted here; the checker tells which.
    if (at("op", ".")) {
      // Where a value could end before it, on the line above, it may be meant
      // to go on with that.
      const before = toks[i - 1];
      const below = before !== undefined && before.pos.line < pos.line &&
        (!["op", "kw"].includes(before.k) ||
          [")", "]", "}"].includes(before.text));
      i++;
      const f = memberName("a name after `.`");
      note("." + f.text);
      return {
        k: "field",
        pos,
        e: { k: "var", pos, name: "self" },
        name: f.text,
        namePos: f.pos,
        dot: true,
        below,
      };
    }
    if (at("kw", "fn")) noFn();
    if (at("op", "(")) {
      const pos = toks[i++].pos;
      // `()` is the value of the type `()`: a block with nothing in it.
      if (accept(")")) return { k: "block", pos, stmts: [] };
      // With two values or more it is a tuple: `(1, "one")`,
      // `(name: "tsugi", value: 42)`.
      const labels: string[] = [];
      const args: Expr[] = [];
      within(() => {
        while (!at("op", ")")) {
          const l = fieldLabel();
          if (l !== undefined) labels.push(l);
          args.push(expr());
          if (accept(",")) continue;
          noComma(")");
          break;
        }
      });
      op(")");
      if (args.length === 1 && labels.length === 0) return args[0];
      tupleShape(pos, args.length, labels);
      return {
        k: "ctor",
        pos,
        name: "Tuple" + args.length,
        args,
        labels: labels.length > 0 ? labels : undefined,
        std: true,
      };
    }
    if (at("op", "[")) {
      // `[a, b]` is an array; `[k: v, k: v]` and the empty `[:]` are maps;
      // and `[a:, b:]` is a set. `...x` is in each what `x` holds.
      op("[");
      if (accept(":")) {
        op("]");
        empties++;
        return { k: "map", pos, entries: [] };
      }
      const items: { e: Expr; colon: boolean; value?: Expr }[] = [];
      within(() => {
        while (!at("op", "]")) {
          const e = spreadable();
          const colon = accept(":");
          const set = !colon || at("op", "]") || at("op", ",");
          if (!set && spreads(e)) {
            fail(e.pos, "what is spread into a map has no value: `...m`");
          }
          items.push({ e, colon, value: set ? undefined : expr() });
          if (accept(",")) continue;
          noComma("]");
          break;
        }
      });
      op("]");
      if (items.some((x) => x.value !== undefined)) {
        const entries = items.map((x): MapEntry => {
          if (x.value !== undefined) return { key: x.e, value: x.value };
          if (x.colon || !spreads(x.e)) {
            fail(x.e.pos, "an entry of a map is a key and a value: `k: v`");
          }
          return spreadEntry(x.e);
        });
        return { k: "map", pos, entries };
      }
      const args = items.map((x) => x.e);
      if (!items.some((x) => x.colon)) return { k: "array", pos, elems: args };
      for (const x of items) {
        if (x.colon) continue;
        fail(
          x.e.pos,
          spreads(x.e)
            ? "what is spread into a set has a colon too: `...xs:`"
            : "an element of a set has a colon: `x:`",
        );
      }
      return { k: "ctor", pos, name: "Set", args, std: true };
    }
    if (at("op", "{")) return closure();
    if (at("kw", "async")) {
      i++;
      if (!at("op", "{")) fail(pos, ASYNC);
      return closure(true);
    }
    if (at("kw", "if")) {
      i++;
      // `if let pattern = value { } else { }` is a `match` with two arms.
      const asked = conditions();
      const then = block();
      let els: Expr | undefined = undefined;
      if (at("kw", "else")) {
        i++;
        els = at("kw", "if") ? primary() : block();
      }
      if (asked.some((a) => a.pat !== undefined)) {
        const none: Expr = { k: "block", pos, stmts: [] };
        return matchOf(pos, asked, then, els ?? none, els === undefined);
      }
      return { k: "if", pos, cond: every(asked)!, then, else: els };
    }
    if (at("kw", "while")) {
      i++;
      // `while let pattern = value { }` goes round for as long as the
      // value fits, as
      // `while true { match value { pattern => { }, _ => break } }` does.
      const asked = conditions();
      const body = block();
      if (!asked.some((a) => a.pat !== undefined)) {
        return { k: "while", pos, cond: every(asked)!, body, label };
      }
      const over: Expr = { k: "break", pos, label };
      const each = matchOf(pos, asked, body, over, true);
      return {
        k: "while",
        pos,
        cond: { k: "bool", pos, value: true },
        body: {
          k: "block",
          pos,
          stmts: [{ k: "expr", pos, e: each, semi: true }],
        },
        label,
      };
    }
    if (at("kw", "for")) {
      i++;
      // `for var x in xs` makes `x` a `var`.
      const mut = at("kw", "var");
      if (mut) i++;
      if (atParts(i)) {
        // `for (a, b) in pairs` names the members of each element: a
        // hidden variable is the element, and the body begins by naming
        // them.
        const members = names();
        const name = "%t" + temps++;
        expect("kw", "in", "`in`");
        const { iter, to, through } = ranged(plain());
        const body = block();
        const first: Stmt[] = [];
        const each: Expr = { k: "var", pos: members.pos, name };
        letTuple(members, each, undefined, mut, first);
        if (body.k === "block") body.stmts.unshift(...first);
        const namePos = members.pos;
        return { k: "for", pos, name, namePos, iter, to, through, body, label };
      }
      const name = expect("lower", undefined, "a variable name");
      expect("kw", "in", "`in`");
      const { iter, to, through } = ranged(plain());
      return {
        k: "for",
        pos,
        name: name.text,
        namePos: name.pos,
        mut,
        iter,
        to,
        through,
        body: block(),
        label,
      };
    }
    if (at("kw", "break") || at("kw", "continue")) {
      i++;
      // A name on the same line says which loop.
      const to = toks[i].k === "lower" && !newline()
        ? toks[i++].text
        : undefined;
      return { k: t.text === "break" ? "break" : "continue", pos, label: to };
    }
    if (at("kw", "return")) {
      i++;
      const bare = at("op", ";") || at("op", "}") || at("op", ",") ||
        at("eof") || fresh();
      return { k: "return", pos, value: bare ? undefined : expr() };
    }
    if (at("kw", "match")) {
      i++;
      const scrut = plain();
      const arms: Arm[] = [];
      op("{");
      const outer = quiet;
      const outerBare = bare;
      quiet = 0;
      bare = false;
      while (!at("op", "}")) {
        const pat = pattern();
        const guard = at("kw", "if") ? (i++, expr()) : undefined;
        if (at("op", ",")) {
          fail(
            toks[i].pos,
            "expected `=>`, found `,`: the patterns of one arm have `|` " +
              "between them",
          );
        }
        op("=>");
        // After `=>` braces are a block, unless they name parameters; and an
        // assignment needs none.
        const body = at("op", "{") && closureHead(i + 1) < 0
          ? block()
          : exprStmt();
        arms.push({ pat, guard, body, own: true });
        // An arm ends at a comma, at the end of its line, or with its block.
        if (!accept(",") && !newline() && body.k !== "block") break;
      }
      op("}");
      quiet = outer;
      bare = outerBare;
      return { k: "match", pos, scrut, arms };
    }
    if (i > 0) noStep(toks[i - 1]);
    if (t.k === "kw" && AT_TOP.includes(t.text)) {
      fail(
        pos,
        "`" + t.text + "` is written at the top of a file, and not inside " +
          "a function",
      );
    }
    return fail(pos, "expected an expression, found " + describe(t));
  }

  // An integer literal of a pattern, `-` before it or not, if one is next.
  function patternInt(): string | undefined {
    if (at("int")) return toks[i++].text;
    if (at("op", "-") && toks[i + 1].k === "int") {
      i += 2;
      return "-" + toks[i - 1].text;
    }
    return undefined;
  }

  // The same of a float literal, with how it is written.
  function patternFloat(): { end: FloatEnd; text: string } | undefined {
    const minus = at("op", "-");
    const t = toks[i + (minus ? 1 : 0)];
    if (t.k !== "float") return undefined;
    const pos = toks[i].pos;
    i += minus ? 2 : 1;
    let [bits, bits32] = t.text.split(" ");
    if (minus) {
      bits = BigInt.asIntN(64, BigInt(bits) + (1n << 63n)).toString();
      bits32 = BigInt.asIntN(32, BigInt(bits32) + (1n << 31n)).toString();
    }
    return {
      end: { k: "float", pos, bits, bits32 },
      text: (minus ? "-" : "") + t.raw,
    };
  }

  // `'a'` in a pattern: the number of the one Byte that a literal of one
  // byte is.
  function patternByte(): string | undefined {
    if (!at("str")) return undefined;
    const t = toks[i++];
    if (t.text.length !== 1) {
      fail(
        t.pos,
        "this literal has " + t.text.length +
          " bytes: a `Byte` is written with one",
      );
    }
    return String(t.text.charCodeAt(0));
  }

  // Makes each name that `p` binds a `var`, as `if var` does.
  function varPattern(p: Pattern) {
    if (p.k === "bind") p.mut = true;
    else if ("args" in p) p.args.forEach(varPattern);
  }

  // What is written for the fields of `name`, in parentheses, each as `one`
  // reads it, and the names they are given with, if they are.
  function fieldsOf<T>(name: string, pos: Pos, one: () => T) {
    const labels: string[] = [];
    const args = list("(", ")", () => {
      const l = fieldLabel();
      if (l !== undefined) labels.push(l);
      return one();
    });
    if (labels.length > 0 && labels.length < args.length) {
      fail(pos, "name every field of `" + name + "` or none");
    }
    return { args, labels: labels.length > 0 ? labels : undefined };
  }

  // A pattern, or several with `|` between them, any of which will do.
  function pattern(): Pattern {
    const pos = toks[i].pos;
    const first = onePattern();
    if (!at("op", "|")) return first;
    const args = first.k === "or" ? first.args : [first];
    while (at("op", "|")) {
      i++;
      const p = onePattern();
      if (p.k === "or") args.push(...p.args);
      else args.push(p);
    }
    return { k: "or", pos, args };
  }

  // Whether a range in a pattern has no end of its own: what is next goes
  // on after the pattern.
  function endless(): boolean {
    return ["=>", "=", ",", ")", "|"].some((c) => at("op", c)) ||
      at("kw", "if");
  }

  function onePattern(): Pattern {
    const t = toks[i];
    const pos = t.pos;
    const fields = (name: string) => fieldsOf(name, pos, pattern);
    if (t.k === "upper" || atQualified()) {
      // `Point(x: p)`, or `shapes.Point(x: p)`.
      const mod = qualifier();
      const name = toks[i++].text;
      if (at("op", "{")) {
        fail(
          pos,
          "a struct is taken apart by parentheses in a pattern: `" + name +
            "(x: p)`",
        );
      }
      if (!at("op", "(")) fail(pos, NO_DOT);
      return { k: "record", pos, name, mod, ...fields(name) };
    }
    if (at("op", ".")) {
      i++;
      const name = expect("lower", undefined, "the name of a choice").text;
      const given = at("op", "(")
        ? fields(name)
        : { args: [], labels: undefined };
      return { k: "ctor", pos, name, ...given };
    }
    if (t.k === "lower") {
      i++;
      if (t.text === "_") return { k: "wild", pos };
      return { k: "bind", pos, name: t.text };
    }
    // `var name` binds a `var`.
    if (at("kw", "var") && toks[i + 1].k === "lower") {
      i++;
      const name = toks[i++].text;
      if (name === "_") fail(pos, "`_` binds nothing to be a `var`");
      return { k: "bind", pos, name, mut: true };
    }
    noSignedRange(t);
    if (at("op", "...") || at("op", "..<")) {
      // `...hi` and `..<hi`: a range with no start of its own.
      const closed = toks[i++].text === "...";
      const hi = patternInt();
      if (hi === undefined) {
        const byte = patternByte();
        if (byte !== undefined) {
          return { k: "range", pos, hi: byte, closed, byte: true };
        }
        const { end, text } = patternFloat() ?? {};
        if (end !== undefined) {
          const dots = closed ? "..." : "..<";
          return { k: "float", pos, hi: end, closed, text: dots + text };
        }
        return fail(
          toks[i].pos,
          "expected an integer, found " + describe(toks[i]),
        );
      }
      return { k: "range", pos, hi, closed };
    }
    // `3n` or `-3n`.
    const minus = at("op", "-") ? 1 : 0;
    if (toks[i + minus].k === "big") {
      i += minus + 1;
      if (at("op", "...") || at("op", "..<")) {
        fail(
          toks[i].pos,
          "a range in a pattern is of integers, `Byte`s or `Grapheme`s, " +
            "not of `BigInt`s",
        );
      }
      return bigPattern(pos, (minus ? "-" : "") + toks[i - 1].text);
    }
    const lo = patternInt();
    if (lo !== undefined) {
      noSignedRange(toks[i]);
      if (!at("op", "...") && !at("op", "..<")) {
        return { k: "int", pos, text: lo };
      }
      // `lo...hi`, `lo..<hi`, or `lo...` with no end of its own.
      const closed = toks[i++].text === "...";
      const hi = patternInt();
      const open = closed && endless();
      if (hi === undefined && !open) {
        return fail(
          toks[i].pos,
          "expected an integer, found " + describe(toks[i]),
        );
      }
      return { k: "range", pos, lo, hi, closed };
    }
    const low = patternFloat();
    if (low !== undefined) {
      const { end: lo, text } = low;
      noSignedRange(toks[i]);
      if (!at("op", "...") && !at("op", "..<")) {
        return { k: "float", pos, lo, hi: lo, closed: true, text };
      }
      // `lo...hi`, `lo..<hi`, or `lo...` with no end of its own.
      const dots = toks[i++].text;
      const closed = dots === "...";
      const high = patternFloat();
      if (high === undefined && !(closed && endless())) {
        fail(
          toks[i].pos,
          "expected a number with a point in it, found " + describe(toks[i]),
        );
      }
      const all = text + dots + (high?.text ?? "");
      return { k: "float", pos, lo, hi: high?.end, closed, text: all };
    }
    if (at("kw", "true") || at("kw", "false")) {
      i++;
      return { k: "bool", pos, value: t.text === "true" };
    }
    if (t.k === "str") {
      // `'yes'`: Bytes, or the one Byte, which the type matched says.
      const next = toks[i + 1];
      if (next.k !== "op" || (next.text !== "..." && next.text !== "..<")) {
        i++;
        return { k: "str", pos, value: t.text };
      }
      // `'a'...'z'`, `'a'..<'z'`, or `'a'...` with no end of its own.
      const byte = patternByte()!;
      const closed = toks[i++].text === "...";
      const hi = patternByte();
      const open = closed && endless();
      if (hi === undefined && !open) {
        return fail(
          toks[i].pos,
          "expected a `Byte`, found " + describe(toks[i]),
        );
      }
      return { k: "range", pos, lo: byte, hi, closed, byte: true };
    }
    if (at("kw", "nil")) {
      i++;
      return { k: "ctor", pos, name: "nil", args: [], std: true };
    }
    if (at("op", "(")) {
      // One pattern in parentheses, or those of a tuple's members.
      const args = list("(", ")", pattern);
      if (args.length === 1) return args[0];
      tupleShape(pos, args.length, []);
      return { k: "tuple", pos, args };
    }
    return fail(pos, "expected a pattern, found " + describe(t));
  }

  const program: Program = {
    types: [],
    aliases: [],
    fns: [],
    globals: [],
    traits: [],
    impls: [],
    imports: [],
    joins: [],
  };
  let statements = 0;
  // Where `export` is, before the declaration being read.
  let exportAt: Pos | undefined = undefined;
  while (!at("eof")) {
    if (at("kw", "export")) {
      exportAt = toks[i++].pos;
      const declares = toks[i].k === "kw"
        ? [
          "struct",
          "union",
          "enum",
          "typealias",
          "trait",
          "extend",
          "let",
          "var",
          "async",
        ].includes(toks[i].text)
        : at("lower", "recursive") || atAccessor();
      if (!declares) {
        fail(
          toks[i].pos,
          "expected `struct`, `union`, `enum`, `typealias`, `trait`, " +
            "`extend`, `let`, `var`, `get` or `set` after `export`, found " +
            describe(toks[i]),
        );
      }
    }
    const exported = exportAt !== undefined;
    if (at("kw", "import")) {
      fail(toks[i].pos, "a module is used by `use`, not `import`");
    }
    if (at("kw", "use") && toks[i + 1].k === "op" && toks[i + 1].text === "{") {
      i++;
      useNames();
    } else if (at("kw", "use")) {
      i++;
      if (at("upper", "STD")) {
        fail(
          toks[i].pos,
          "`STD` is the namespace of the standard library, there without " +
            "`use`",
        );
      }
      const m = expect("lower", undefined, "a module name");
      // `use name` is the file of that name beside this one, and `from`
      // says where another is from here.
      let id = moduleAt(mod.name, m.text);
      if (at("lower", "from") && !newline()) {
        i++;
        const p = toks[i];
        if (p.k !== "str" || newline()) {
          fail(
            p.pos,
            "expected the path of a module, as in `'./" + m.text +
              ".tsugi'`, found " + describe(p),
          );
        }
        i++;
        if (isJS(p.text)) {
          const wrong = wrongJS(p.text);
          if (wrong !== undefined) fail(p.pos, wrong);
          fail(
            p.pos,
            "a JavaScript module is used by its functions, each with its " +
              "type: `use { name():Type } from '" + p.text + "'`",
          );
        }
        const found = modulePath(p.text);
        if (found.path === undefined) fail(p.pos, found.wrong!);
        id = moduleAt(mod.name, found.path);
      }
      end();
      const known = mod.imports.indexOf(m.text);
      if (known < 0) {
        mod.imports.push(m.text);
        mod.ids.push(id);
        program.imports.push({ name: m.text, pos: m.pos, id });
      } else if (mod.ids[known] !== id) {
        fail(m.pos, "`" + m.text + "` is another module already");
      }
    } else if (operatorDecl(toks, i) !== undefined) {
      // Precedence groups and operators, which `declarations` has read.
      i = operatorDecl(toks, i)!.end;
      end();
    } else if (at("kw", "struct") || at("kw", "union") || at("kw", "enum")) {
      program.types.push({ ...typeDecl(), exported });
    } else if (
      at("lower", "recursive") && toks[i + 1].k === "kw" &&
      ["struct", "union", "enum"].includes(toks[i + 1].text)
    ) {
      i++;
      program.types.push({ ...typeDecl(true), exported });
    } else if (
      at("lower", "recursive") && toks[i + 1].k === "kw" &&
      toks[i + 1].text === "typealias"
    ) {
      i++;
      program.aliases.push({ ...aliasDecl(true), exported });
    } else if (at("kw", "typealias")) {
      program.aliases.push({ ...aliasDecl(), exported });
    } else if (at("kw", "type")) {
      fail(
        toks[i].pos,
        "there is no `type`: name an existing type with `typealias`, or " +
          "declare a new one with `struct`, `union` or `enum`",
      );
    } else if (at("kw", "trait")) {
      program.traits.push({ ...traitDecl(), exported });
    } else if (at("kw", "extend")) {
      program.impls.push(implDecl(exportAt));
    } else if (at("kw", "fn")) noFn();
    else if (at("kw", "async") && toks[i + 1].k !== "op") {
      // The `let` after it is the declaration, and `export` is its.
      asyncWord();
      continue;
    } else if (atAccessor()) {
      program.impls.push(memberDecl(toks[i++], exported));
    } else if (at("kw", "let") || at("kw", "var")) {
      const kw = toks[i++];
      if (atMember()) {
        program.impls.push(memberDecl(kw, exported));
      } else if (called(i) && kw.text === "let") {
        program.fns.push(access(fnRest("fn"), exported));
      } else if (called(i)) {
        // `var name(x:T):R { ... }` is a variable that holds a function.
        const name = toks[i++];
        program.globals.push(access<GlobalDecl>({
          name: qualify(modName, name.text),
          short: name.text,
          mod,
          pos: kw.pos,
          ann: undefined,
          init: fnValue(name.pos),
          mut: true,
        }, exported));
      } else {
        // A file may wait here: `gatherTop` of awaits.ts does the rest,
        // when the whole program is there.
        inAsync = true;
        if (atParts(i)) {
          for (const g of topTuple(kw)) {
            program.globals.push(access(g, exported && g.short[0] !== "%"));
          }
        } else {
          const g = letDecl(kw);
          // `_` names nothing, so there may be more than one.
          if (
            program.globals.some((o) => g.short === "_" && o.name === g.name)
          ) {
            g.short = "%_" + temps++;
            g.name = qualify(modName, g.short);
          }
          program.globals.push(access(g, exported));
        }
        inAsync = false;
      }
      asyncTaken();
    } else {
      // Anything else is a statement, which the file being compiled may
      // have at its top: they run in order, among its variables.
      if (modName !== "") {
        fail(
          toks[i].pos,
          "expected `struct`, `union`, `enum`, `typealias`, `trait`, " +
            "`extend`, `let`, `var`, `get`, `set` or `use`, found " +
            describe(toks[i]) +
            ": only the file being compiled has statements at its top",
        );
      }
      inAsync = true;
      const e = exprStmt();
      inAsync = false;
      if (
        !accept(";") && !at("eof") && !newline() && !(blockLike(e) && closed())
      ) {
        stray();
        fail(
          toks[i].pos,
          "expected `;` or a new line, found " + describe(toks[i]),
        );
      }
      const short = "%stmt" + statements++;
      program.globals.push({
        name: short,
        short,
        mod,
        pos: e.pos,
        init: {
          k: "block",
          pos: e.pos,
          stmts: [{ k: "expr", pos: e.pos, e, semi: true }],
        },
        mut: false,
        stmt: true,
      });
    }
    // A `;` may end a declaration that ends in `}` too.
    if (toks[i - 1].k === "op" && toks[i - 1].text === "}") accept(";");
    exportAt = undefined;
  }
  pairOutside();
  return program;
}
