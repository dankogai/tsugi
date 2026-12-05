// AST for the stage0 subset of tsugi.
//
// Style rule for all of stage0: plain functions over tagged unions, no
// classes or clever TypeScript, so each file translates near-verbatim into
// tsugi once the language can compile itself.

export type Pos = { line: number; col: number };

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
//   bytes  a sequence of bytes; what a string literal is. There is no
//          Unicode-aware String type yet
//   param  a type parameter of the enclosing generic function or type
//   meta   an inference variable; `sol` is filled in by unification. `div`
//          marks the type of `return`, `break` and `continue`, which never
//          produce a value and so fit anywhere
export type Type =
  | { k: "int" }
  | { k: "bool" }
  | { k: "bytes" }
  | { k: "unit" }
  | { k: "array"; elem: Type }
  | { k: "adt"; name: string; args: Type[] }
  | { k: "fn"; params: Type[]; ret: Type }
  | { k: "param"; name: string }
  | { k: "meta"; id: number; sol?: Type; div?: boolean };

export const INT: Type = { k: "int" };
export const BOOL: Type = { k: "bool" };
export const BYTES: Type = { k: "bytes" };
export const UNIT: Type = { k: "unit" };

// Follows solved inference variables to the type they stand for.
export function prune(t: Type): Type {
  while (t.k === "meta" && t.sol !== undefined) t = t.sol;
  return t;
}

// Replaces type parameters by their bindings in `env`.
export function subst(t: Type, env: Map<string, Type>): Type {
  t = prune(t);
  if (t.k === "param") return env.get(t.name) ?? t;
  if (t.k === "array") return { k: "array", elem: subst(t.elem, env) };
  if (t.k === "adt") {
    return { k: "adt", name: t.name, args: t.args.map((a) => subst(a, env)) };
  }
  if (t.k === "fn") {
    return {
      k: "fn",
      params: t.params.map((p) => subst(p, env)),
      ret: subst(t.ret, env),
    };
  }
  return t;
}

export function bind(params: string[], args: Type[]): Map<string, Type> {
  const env = new Map<string, Type>();
  for (let i = 0; i < params.length; i++) env.set(params[i], args[i]);
  return env;
}

export function showType(t: Type): string {
  t = prune(t);
  switch (t.k) {
    case "int":
      return "Int";
    case "bool":
      return "Bool";
    case "bytes":
      return "Bytes";
    case "array":
      return "Array<" + showType(t.elem) + ">";
    case "unit":
      return "Unit";
    case "adt":
      if (t.args.length === 0) return t.name;
      return t.name + "<" + t.args.map(showType).join(", ") + ">";
    case "fn": {
      const ret = prune(t.ret).k === "unit" ? "" : ": " + showType(t.ret);
      return "fn(" + t.params.map(showType).join(", ") + ")" + ret;
    }
    case "param":
      return t.name;
    case "meta":
      return "_";
  }
}

// A type as written in source: `List<Int>` or `fn(Int, Int): Bool`.
export type TypeExpr =
  | { k: "name"; pos: Pos; name: string; args: TypeExpr[] }
  | { k: "fn"; pos: Pos; params: TypeExpr[]; ret?: TypeExpr };

// Fields marked "set by the checker" are absent after parsing.
export type Pattern =
  | { k: "wild"; pos: Pos }
  | { k: "bind"; pos: Pos; name: string; local?: string }
  | { k: "int"; pos: Pos; text: string }
  | { k: "bool"; pos: Pos; value: boolean }
  | { k: "ctor"; pos: Pos; name: string; args: Pattern[]; adt?: string };

export type Arm = { pat: Pattern; body: Expr };

export type Stmt =
  | {
    k: "let";
    pos: Pos;
    name: string;
    ann?: TypeExpr;
    init: Expr;
    mut: boolean; // `var` rather than `let`
    local?: string; // set by the checker
  }
  // `semi` is false for a block-like expression used as a statement.
  | { k: "expr"; pos: Pos; e: Expr; semi: boolean };

export type Expr =
  & { pos: Pos; ty?: Type } // ty is set by the checker
  & (
    | { k: "int"; text: string }
    | { k: "bool"; value: boolean }
    | { k: "str"; value: string }
    // A variable is either a local or, when `fn` is set by the checker, a
    // top-level function used as a value at type arguments `targs`.
    | { k: "var"; name: string; local?: string; fn?: string; targs?: Type[] }
    // The checker sets `direct` when the callee is a top-level function (or
    // the built-in `print`) called by name, with its type arguments in
    // `targs`; any other call goes through a closure value.
    | {
      k: "call";
      callee: Expr;
      args: Expr[];
      direct?: string;
      targs?: Type[];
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
    }
    | { k: "ctor"; name: string; args: Expr[]; adt?: string }
    | { k: "array"; elems: Expr[] } // `[a, b, c]`
    | { k: "index"; e: Expr; i: Expr } // `e[i]`
    | { k: "unary"; op: string; e: Expr }
    | { k: "binary"; op: string; l: Expr; r: Expr }
    | { k: "if"; cond: Expr; then: Expr; else?: Expr }
    | { k: "match"; scrut: Expr; arms: Arm[] }
    | { k: "block"; stmts: Stmt[]; tail?: Expr }
    | { k: "while"; cond: Expr; body: Expr }
    // target is a `var` or an `index` expression
    | { k: "assign"; target: Expr; value: Expr }
    | { k: "return"; value?: Expr }
    | { k: "break" }
    | { k: "continue" }
  );

export type LambdaParam = {
  name: string;
  pos: Pos;
  ann?: TypeExpr;
  local?: string;
};
export type Capture = { local: string; ty: Type };

export type CtorDecl = { name: string; pos: Pos; fields: TypeExpr[] };
export type TypeDecl = {
  name: string;
  pos: Pos;
  tparams: TypeParam[];
  ctors: CtorDecl[];
};
export type TypeParam = { name: string; pos: Pos };

export type Param = { name: string; pos: Pos; ty: TypeExpr; local?: string };
export type FnDecl = {
  name: string;
  pos: Pos;
  tparams: TypeParam[];
  params: Param[];
  ret?: TypeExpr;
  body: Expr; // always a block
};

export type Program = { types: TypeDecl[]; fns: FnDecl[] };
