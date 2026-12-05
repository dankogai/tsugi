// Name resolution and type checking. Annotates the AST in place: every
// expression gets `ty`, and every binding gets a `local` name that is unique
// within its function, so the emitter never has to think about scopes.

import {
  type Arm,
  BOOL,
  type Expr,
  fail,
  type FnDecl,
  INT,
  type Pattern,
  type Pos,
  type Program,
  showType,
  STRING,
  type Type,
  typeEq,
  type TypeExpr,
  UNIT,
} from "./ast.ts";

export type CtorInfo = { name: string; adt: string; fields: Type[] };
export type AdtInfo = { name: string; ctors: CtorInfo[] };
export type FnSig = { params: Type[]; ret: Type };
export type Info = {
  adts: Map<string, AdtInfo>;
  ctors: Map<string, CtorInfo>;
  fns: Map<string, FnSig>;
};

type Binding = { local: string; ty: Type };
type Scope = Map<string, Binding>;

const BUILTIN_TYPES = ["Int", "Bool", "String"];
const BUILTIN_FNS = ["print"];
const INT_MAX = 9223372036854775807n;

function resolveType(info: Info, t: TypeExpr): Type {
  if (t.name === "Int") return INT;
  if (t.name === "Bool") return BOOL;
  if (t.name === "String") return STRING;
  if (info.adts.has(t.name)) return { k: "adt", name: t.name };
  return fail(t.pos, "unknown type `" + t.name + "`");
}

export function check(program: Program): Info {
  const info: Info = { adts: new Map(), ctors: new Map(), fns: new Map() };

  const resolve = (t: TypeExpr) => resolveType(info, t);

  // Declare every type name first so constructors can refer to any of them.
  for (const d of program.types) {
    if (BUILTIN_TYPES.includes(d.name)) {
      fail(d.pos, "`" + d.name + "` is a built-in type");
    }
    if (info.adts.has(d.name)) {
      fail(d.pos, "type `" + d.name + "` is defined twice");
    }
    info.adts.set(d.name, { name: d.name, ctors: [] });
  }
  for (const d of program.types) {
    const adt = info.adts.get(d.name)!;
    if (d.ctors.length === 0) {
      fail(d.pos, "type `" + d.name + "` has no constructors");
    }
    for (const c of d.ctors) {
      if (info.ctors.has(c.name)) {
        fail(c.pos, "constructor `" + c.name + "` is defined twice");
      }
      const ctor = { name: c.name, adt: d.name, fields: c.fields.map(resolve) };
      info.ctors.set(c.name, ctor);
      adt.ctors.push(ctor);
    }
  }
  for (const f of program.fns) {
    if (BUILTIN_FNS.includes(f.name)) {
      fail(f.pos, "`" + f.name + "` is a built-in function");
    }
    if (info.fns.has(f.name)) {
      fail(f.pos, "function `" + f.name + "` is defined twice");
    }
    info.fns.set(f.name, {
      params: f.params.map((p) => resolve(p.ty)),
      ret: f.ret ? resolve(f.ret) : UNIT,
    });
  }
  for (const f of program.fns) checkFn(f, info);

  const main = info.fns.get("main");
  if (main === undefined) fail({ line: 1, col: 1 }, "no `main` function");
  if (main.params.length !== 0 || main.ret.k !== "unit") {
    const pos = program.fns.find((f) => f.name === "main")!.pos;
    fail(pos, "`main` must take no parameters and return nothing");
  }
  return info;
}

function checkFn(f: FnDecl, info: Info) {
  const sig = info.fns.get(f.name)!;
  const scopes: Scope[] = [new Map()];
  const used = new Map<string, number>();

  // Returns a wasm local name that no other binding in this function has.
  function declare(name: string, ty: Type, pos: Pos): string {
    if (ty.k === "unit") fail(pos, "cannot bind a value of type Unit");
    const n = used.get(name) ?? 0;
    used.set(name, n + 1);
    const local = n === 0 ? name : name + "." + n;
    scopes[scopes.length - 1].set(name, { local, ty });
    return local;
  }

  function lookup(name: string, pos: Pos): Binding {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const b = scopes[i].get(name);
      if (b !== undefined) return b;
    }
    return fail(pos, "unknown variable `" + name + "`");
  }

  function expect(e: Expr, want: Type, what: string) {
    const got = expr(e);
    if (!typeEq(got, want)) {
      fail(
        e.pos,
        what + " must be " + showType(want) + ", found " + showType(got),
      );
    }
  }

  function args(pos: Pos, what: string, es: Expr[], want: Type[]) {
    if (es.length !== want.length) {
      fail(
        pos,
        what + " takes " + want.length + " argument(s), found " + es.length,
      );
    }
    for (let i = 0; i < es.length; i++) {
      expect(es[i], want[i], "argument " + (i + 1) + " of " + what);
    }
  }

  function expr(e: Expr): Type {
    const ty = exprInner(e);
    e.ty = ty;
    return ty;
  }

  function exprInner(e: Expr): Type {
    switch (e.k) {
      case "int":
        if (BigInt(e.text) > INT_MAX) fail(e.pos, "integer literal too large");
        return INT;
      case "bool":
        return BOOL;
      case "str":
        return STRING;
      case "var": {
        const b = lookup(e.name, e.pos);
        e.local = b.local;
        return b.ty;
      }
      case "call": {
        if (e.name === "print") {
          if (e.args.length !== 1) fail(e.pos, "`print` takes 1 argument");
          const t = expr(e.args[0]);
          if (t.k !== "int" && t.k !== "bool" && t.k !== "string") {
            fail(e.args[0].pos, "cannot print a value of type " + showType(t));
          }
          return UNIT;
        }
        const sig = info.fns.get(e.name);
        if (sig === undefined) fail(e.pos, "unknown function `" + e.name + "`");
        args(e.pos, "`" + e.name + "`", e.args, sig.params);
        return sig.ret;
      }
      case "ctor": {
        const c = info.ctors.get(e.name);
        if (c === undefined) {
          fail(e.pos, "unknown constructor `" + e.name + "`");
        }
        args(e.pos, "`" + e.name + "`", e.args, c.fields);
        e.adt = c.adt;
        return { k: "adt", name: c.adt };
      }
      case "unary":
        if (e.op === "-") {
          expect(e.e, INT, "operand of `-`");
          return INT;
        }
        expect(e.e, BOOL, "operand of `!`");
        return BOOL;
      case "binary": {
        const what = "operand of `" + e.op + "`";
        if (e.op === "&&" || e.op === "||") {
          expect(e.l, BOOL, what);
          expect(e.r, BOOL, what);
          return BOOL;
        }
        if (e.op === "==" || e.op === "!=") {
          const l = expr(e.l);
          if (l.k !== "int" && l.k !== "bool") {
            fail(e.pos, "`" + e.op + "` is not defined for " + showType(l));
          }
          expect(e.r, l, what);
          return BOOL;
        }
        expect(e.l, INT, what);
        expect(e.r, INT, what);
        return ["<", "<=", ">", ">="].includes(e.op) ? BOOL : INT;
      }
      case "if": {
        expect(e.cond, BOOL, "`if` condition");
        const then = expr(e.then);
        if (e.else === undefined) {
          if (then.k !== "unit") {
            fail(e.pos, "`if` without `else` cannot produce a value");
          }
          return UNIT;
        }
        expect(e.else, then, "`else` branch");
        return then;
      }
      case "match": {
        const scrut = expr(e.scrut);
        if (scrut.k === "unit" || scrut.k === "string") {
          fail(
            e.scrut.pos,
            "cannot match on a value of type " + showType(scrut),
          );
        }
        if (e.arms.length === 0) fail(e.pos, "`match` has no arms");
        let result: Type | undefined = undefined;
        for (const arm of e.arms) {
          scopes.push(new Map());
          pattern(arm.pat, scrut, new Set());
          if (result === undefined) result = expr(arm.body);
          else expect(arm.body, result, "`match` arm");
          scopes.pop();
        }
        exhaustive(e.pos, e.arms, scrut);
        return result!;
      }
      case "block": {
        scopes.push(new Map());
        for (const s of e.stmts) {
          if (s.k === "let") {
            const t = expr(s.init);
            if (s.ann !== undefined) {
              const want = resolveType(info, s.ann);
              if (!typeEq(t, want)) {
                fail(
                  s.init.pos,
                  "`" + s.name + "` is declared " + showType(want) +
                    " but initialized with " + showType(t),
                );
              }
            }
            s.local = declare(s.name, t, s.pos);
          } else {
            const t = expr(s.e);
            if (!s.semi && t.k !== "unit") {
              fail(s.pos, "unused value of type " + showType(t) + "; add `;`");
            }
          }
        }
        const t = e.tail === undefined ? UNIT : expr(e.tail);
        scopes.pop();
        return t;
      }
    }
  }

  function pattern(p: Pattern, ty: Type, seen: Set<string>) {
    switch (p.k) {
      case "wild":
        return;
      case "bind":
        if (seen.has(p.name)) {
          fail(p.pos, "`" + p.name + "` is bound twice in one pattern");
        }
        seen.add(p.name);
        p.local = declare(p.name, ty, p.pos);
        return;
      case "int":
        if (ty.k !== "int") {
          fail(p.pos, "integer pattern cannot match " + showType(ty));
        }
        return;
      case "bool":
        if (ty.k !== "bool") {
          fail(p.pos, "boolean pattern cannot match " + showType(ty));
        }
        return;
      case "ctor": {
        const c = info.ctors.get(p.name);
        if (c === undefined) {
          fail(p.pos, "unknown constructor `" + p.name + "`");
        }
        if (ty.k !== "adt" || ty.name !== c.adt) {
          fail(p.pos, "`" + p.name + "` cannot match " + showType(ty));
        }
        if (p.args.length !== c.fields.length) {
          fail(
            p.pos,
            "`" + p.name + "` has " + c.fields.length + " field(s), found " +
              p.args.length,
          );
        }
        p.adt = c.adt;
        for (let i = 0; i < p.args.length; i++) {
          pattern(p.args[i], c.fields[i], seen);
        }
        return;
      }
    }
  }

  // Deliberately shallow: an arm counts toward coverage only if everything
  // below its top-level constructor is a binding or wildcard. Nested matches
  // that are exhaustive in a cleverer way need a catch-all arm for now.
  function exhaustive(pos: Pos, arms: Arm[], ty: Type) {
    const open = (p: Pattern) => p.k === "wild" || p.k === "bind";
    if (arms.some((a) => open(a.pat))) return;
    if (ty.k === "adt") {
      for (const c of info.adts.get(ty.name)!.ctors) {
        const covered = arms.some((a) =>
          a.pat.k === "ctor" && a.pat.name === c.name && a.pat.args.every(open)
        );
        if (!covered) {
          fail(pos, "`match` does not cover `" + c.name + "`");
        }
      }
      return;
    }
    if (ty.k === "bool") {
      for (const v of [true, false]) {
        if (!arms.some((a) => a.pat.k === "bool" && a.pat.value === v)) {
          fail(pos, "`match` does not cover `" + v + "`");
        }
      }
      return;
    }
    fail(pos, "`match` on " + showType(ty) + " needs a catch-all arm");
  }

  for (let i = 0; i < f.params.length; i++) {
    const p = f.params[i];
    if (scopes[0].has(p.name)) {
      fail(p.pos, "parameter `" + p.name + "` is defined twice");
    }
    p.local = declare(p.name, sig.params[i], p.pos);
  }
  const got = expr(f.body);
  if (!typeEq(got, sig.ret)) {
    fail(
      f.pos,
      "`" + f.name + "` must return " + showType(sig.ret) + ", found " +
        showType(got),
    );
  }
}
