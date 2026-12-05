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
export type Type =
  | { k: "int" }
  | { k: "bool" }
  | { k: "string" }
  | { k: "unit" }
  | { k: "adt"; name: string };

export const INT: Type = { k: "int" };
export const BOOL: Type = { k: "bool" };
export const STRING: Type = { k: "string" };
export const UNIT: Type = { k: "unit" };

export function typeEq(a: Type, b: Type): boolean {
  if (a.k === "adt" && b.k === "adt") return a.name === b.name;
  return a.k === b.k;
}

export function showType(t: Type): string {
  switch (t.k) {
    case "int":
      return "Int";
    case "bool":
      return "Bool";
    case "string":
      return "String";
    case "unit":
      return "Unit";
    case "adt":
      return t.name;
  }
}

// A type as written in source; only bare names exist so far.
export type TypeExpr = { name: string; pos: Pos };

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
    | { k: "var"; name: string; local?: string }
    | { k: "call"; name: string; args: Expr[] }
    | { k: "ctor"; name: string; args: Expr[]; adt?: string }
    | { k: "unary"; op: string; e: Expr }
    | { k: "binary"; op: string; l: Expr; r: Expr }
    | { k: "if"; cond: Expr; then: Expr; else?: Expr }
    | { k: "match"; scrut: Expr; arms: Arm[] }
    | { k: "block"; stmts: Stmt[]; tail?: Expr }
  );

export type CtorDecl = { name: string; pos: Pos; fields: TypeExpr[] };
export type TypeDecl = { name: string; pos: Pos; ctors: CtorDecl[] };

export type Param = { name: string; pos: Pos; ty: TypeExpr; local?: string };
export type FnDecl = {
  name: string;
  pos: Pos;
  params: Param[];
  ret?: TypeExpr;
  body: Expr; // always a block
};

export type Program = { types: TypeDecl[]; fns: FnDecl[] };
