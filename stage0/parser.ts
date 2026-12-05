import {
  type Arm,
  type CtorDecl,
  type Expr,
  fail,
  type FnDecl,
  type LambdaParam,
  type Param,
  type Pattern,
  type Program,
  type Stmt,
  type TypeDecl,
  type TypeExpr,
  type TypeParam,
} from "./ast.ts";
import type { Tok, TokKind } from "./lexer.ts";

// Binary operators, loosest first. Comparisons do not chain.
const LEVELS = [
  ["||"],
  ["&&"],
  ["==", "!=", "<", "<=", ">", ">="],
  ["+", "-", "++"],
  ["*", "/", "%"],
];
const COMPARISON = 2;

// Expressions that end in `}` and can stand as a statement without `;`.
function blockLike(e: Expr): boolean {
  return e.k === "if" || e.k === "match" || e.k === "block" ||
    e.k === "while";
}

export function parse(toks: Tok[]): Program {
  let i = 0;

  function at(k: TokKind, text?: string): boolean {
    return toks[i].k === k && (text === undefined || toks[i].text === text);
  }
  function describe(t: Tok): string {
    return t.k === "eof" ? "end of file" : "`" + t.text + "`";
  }
  function expect(k: TokKind, text: string | undefined, what: string): Tok {
    if (!at(k, text)) {
      fail(toks[i].pos, "expected " + what + ", found " + describe(toks[i]));
    }
    return toks[i++];
  }
  function op(text: string): Tok {
    return expect("op", text, "`" + text + "`");
  }
  function accept(text: string): boolean {
    if (at("op", text)) {
      i++;
      return true;
    }
    return false;
  }

  // Parses `open item, item, close` with an optional trailing comma.
  function list<T>(open: string, close: string, item: () => T): T[] {
    const items: T[] = [];
    op(open);
    while (!at("op", close)) {
      items.push(item());
      if (!accept(",")) break;
    }
    op(close);
    return items;
  }

  function typeExpr(): TypeExpr {
    if (at("kw", "fn")) {
      const pos = toks[i++].pos;
      const params = list("(", ")", typeExpr);
      const ret = accept(":") ? typeExpr() : undefined;
      return { k: "fn", pos, params, ret };
    }
    const t = expect("upper", undefined, "a type name");
    const args = at("op", "<") ? list("<", ">", typeExpr) : [];
    return { k: "name", pos: t.pos, name: t.text, args };
  }

  // Optional `<A, B>` after the name of a generic type or function.
  function typeParams(): TypeParam[] {
    if (!at("op", "<")) return [];
    return list("<", ">", (): TypeParam => {
      const t = expect("upper", undefined, "a type parameter name");
      return { name: t.text, pos: t.pos };
    });
  }

  function typeDecl(): TypeDecl {
    const pos = expect("kw", "type", "`type`").pos;
    const name = expect("upper", undefined, "a type name").text;
    const tparams = typeParams();
    const ctors = list("{", "}", (): CtorDecl => {
      const c = expect("upper", undefined, "a constructor name");
      const fields = at("op", "(") ? list("(", ")", typeExpr) : [];
      return { name: c.text, pos: c.pos, fields };
    });
    return { name, pos, tparams, ctors };
  }

  function fnDecl(): FnDecl {
    expect("kw", "fn", "`fn`");
    const name = expect("lower", undefined, "a function name");
    const tparams = typeParams();
    const params = list("(", ")", (): Param => {
      const p = expect("lower", undefined, "a parameter name");
      op(":");
      return { name: p.text, pos: p.pos, ty: typeExpr() };
    });
    const ret = accept(":") ? typeExpr() : undefined;
    return {
      name: name.text,
      pos: name.pos,
      tparams,
      params,
      ret,
      body: block(),
    };
  }

  function block(): Expr {
    const pos = op("{").pos;
    const stmts: Stmt[] = [];
    let tail: Expr | undefined = undefined;
    while (!at("op", "}")) {
      if (at("kw", "let") || at("kw", "var")) {
        const mut = toks[i].text === "var";
        const letPos = toks[i++].pos;
        const name = expect("lower", undefined, "a variable name").text;
        const ann = accept(":") ? typeExpr() : undefined;
        op("=");
        const init = expr();
        op(";");
        stmts.push({ k: "let", pos: letPos, name, ann, init, mut });
        continue;
      }
      let e = expr();
      if (at("op", "=")) {
        const eq = toks[i++];
        if (e.k !== "var" && e.k !== "index") {
          fail(eq.pos, "only a variable or an element can be assigned to");
        }
        e = { k: "assign", pos: e.pos, target: e, value: expr() };
      }
      if (accept(";")) {
        stmts.push({ k: "expr", pos: e.pos, e, semi: true });
      } else if (at("op", "}")) {
        tail = e;
      } else if (blockLike(e)) {
        stmts.push({ k: "expr", pos: e.pos, e, semi: false });
      } else {
        fail(toks[i].pos, "expected `;` or `}`, found " + describe(toks[i]));
      }
    }
    op("}");
    return { k: "block", pos, stmts, tail };
  }

  function expr(): Expr {
    return binary(0);
  }

  function binary(level: number): Expr {
    if (level === LEVELS.length) return unary();
    let l = binary(level + 1);
    while (toks[i].k === "op" && LEVELS[level].includes(toks[i].text)) {
      const t = toks[i++];
      const r = binary(level + 1);
      l = { k: "binary", pos: t.pos, op: t.text, l, r };
      if (level === COMPARISON) break;
    }
    return l;
  }

  function unary(): Expr {
    if (at("op", "-") || at("op", "!")) {
      const t = toks[i++];
      return { k: "unary", pos: t.pos, op: t.text, e: unary() };
    }
    return postfix();
  }

  // Calls and indexing: any expression followed by `(args)` or `[index]`,
  // repeatedly. Block-like
  // expressions are excluded so that a statement such as `if c { .. }` is
  // not glued to a parenthesized expression on the next line.
  function postfix(): Expr {
    let e = primary();
    if (blockLike(e)) return e;
    while (at("op", "(") || at("op", "[")) {
      if (at("op", "(")) {
        e = { k: "call", pos: e.pos, callee: e, args: list("(", ")", expr) };
      } else {
        i++;
        const index = expr();
        op("]");
        e = { k: "index", pos: e.pos, e, i: index };
      }
    }
    return e;
  }

  function primary(): Expr {
    const t = toks[i];
    const pos = t.pos;
    if (t.k === "int") {
      i++;
      return { k: "int", pos, text: t.text };
    }
    if (t.k === "str") {
      i++;
      return { k: "str", pos, value: t.text };
    }
    if (at("kw", "true") || at("kw", "false")) {
      i++;
      return { k: "bool", pos, value: t.text === "true" };
    }
    if (t.k === "lower") {
      i++;
      return { k: "var", pos, name: t.text };
    }
    if (at("kw", "fn")) {
      i++;
      const params = list("(", ")", (): LambdaParam => {
        const p = expect("lower", undefined, "a parameter name");
        const ann = accept(":") ? typeExpr() : undefined;
        return { name: p.text, pos: p.pos, ann };
      });
      const ret = accept(":") ? typeExpr() : undefined;
      return { k: "lambda", pos, params, ret, body: block() };
    }
    if (t.k === "upper") {
      i++;
      const args = at("op", "(") ? list("(", ")", expr) : [];
      return { k: "ctor", pos, name: t.text, args };
    }
    if (at("op", "(")) {
      i++;
      const e = expr();
      op(")");
      return e;
    }
    if (at("op", "[")) return { k: "array", pos, elems: list("[", "]", expr) };
    if (at("op", "{")) return block();
    if (at("kw", "if")) {
      i++;
      const cond = expr();
      const then = block();
      let els: Expr | undefined = undefined;
      if (at("kw", "else")) {
        i++;
        els = at("kw", "if") ? primary() : block();
      }
      return { k: "if", pos, cond, then, else: els };
    }
    if (at("kw", "while")) {
      i++;
      const cond = expr();
      return { k: "while", pos, cond, body: block() };
    }
    if (at("kw", "break") || at("kw", "continue")) {
      i++;
      return { k: t.text === "break" ? "break" : "continue", pos };
    }
    if (at("kw", "return")) {
      i++;
      const bare = at("op", ";") || at("op", "}") || at("op", ",");
      return { k: "return", pos, value: bare ? undefined : expr() };
    }
    if (at("kw", "match")) {
      i++;
      const scrut = expr();
      const arms: Arm[] = [];
      op("{");
      while (!at("op", "}")) {
        const pat = pattern();
        op("=>");
        const body = expr();
        arms.push({ pat, body });
        // A block-bodied arm may omit its comma.
        if (!accept(",") && body.k !== "block") break;
      }
      op("}");
      return { k: "match", pos, scrut, arms };
    }
    return fail(pos, "expected an expression, found " + describe(t));
  }

  function pattern(): Pattern {
    const t = toks[i];
    const pos = t.pos;
    if (t.k === "lower") {
      i++;
      if (t.text === "_") return { k: "wild", pos };
      return { k: "bind", pos, name: t.text };
    }
    if (t.k === "upper") {
      i++;
      const args = at("op", "(") ? list("(", ")", pattern) : [];
      return { k: "ctor", pos, name: t.text, args };
    }
    if (t.k === "int") {
      i++;
      return { k: "int", pos, text: t.text };
    }
    if (at("op", "-") && toks[i + 1].k === "int") {
      i += 2;
      return { k: "int", pos, text: "-" + toks[i - 1].text };
    }
    if (at("kw", "true") || at("kw", "false")) {
      i++;
      return { k: "bool", pos, value: t.text === "true" };
    }
    return fail(pos, "expected a pattern, found " + describe(t));
  }

  const program: Program = { types: [], fns: [] };
  while (!at("eof")) {
    if (at("kw", "type")) program.types.push(typeDecl());
    else if (at("kw", "fn")) program.fns.push(fnDecl());
    else {fail(
        toks[i].pos,
        "expected `fn` or `type`, found " + describe(toks[i]),
      );}
  }
  return program;
}
