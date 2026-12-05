// A syntax tree as text, one node to a line and children indented under
// their parent. It is what `tsugi tree FILE` prints, in ../compiler/dump.tsugi,
// and exists so that the two parsers can be compared.

import type {
  Expr,
  FnDecl,
  Param,
  Pattern,
  Pos,
  Program,
  Stmt,
  TraitRef,
  TypeExpr,
  TypeParam,
} from "./ast.ts";

export function dump(program: Program): string {
  const lines: string[] = [];

  function line(depth: number, text: string) {
    lines.push("  ".repeat(depth) + text);
  }
  function at(pos: Pos): string {
    return pos.line + ":" + pos.col;
  }
  // A name with the module written before it, if one was.
  function path(mod: string | undefined, name: string): string {
    return mod === undefined ? name : mod + "." + name;
  }
  function hex(text: string): string {
    return [...text].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("");
  }
  function traitRef(r: TraitRef): string {
    return path(r.mod, r.name) + " " + at(r.pos);
  }

  function type(t: TypeExpr, depth: number, label: string) {
    if (t.k === "name") {
      const std = t.std ? " std" : "";
      line(
        depth,
        label + "name " + at(t.pos) + " " + path(t.mod, t.name) + std,
      );
      for (const a of t.args) type(a, depth + 1, "");
    } else {
      line(depth, label + "fn " + at(t.pos));
      for (const p of t.params) type(p, depth + 1, "param: ");
      if (t.ret !== undefined) type(t.ret, depth + 1, "ret: ");
    }
  }

  function typeParams(ps: TypeParam[], depth: number) {
    for (const p of ps) {
      line(depth, "tparam " + p.name + " " + at(p.pos));
      for (const b of p.bounds) line(depth + 1, "bound " + traitRef(b));
    }
  }

  function params(ps: Param[], depth: number) {
    for (const p of ps) {
      line(depth, "param " + p.name + " " + at(p.pos));
      type(p.ty, depth + 1, "");
    }
  }

  function pattern(p: Pattern, depth: number, label: string) {
    const head = label + p.k + " " + at(p.pos);
    switch (p.k) {
      case "wild":
        return line(depth, head);
      case "bind":
        return line(depth, head + " " + p.name);
      case "int":
        return line(depth, head + " " + p.text);
      case "bool":
        return line(depth, head + " " + p.value);
      case "ctor": {
        const std = p.std ? " std" : "";
        const labels = p.labels ? " labels=" + p.labels.join(",") : "";
        line(depth, head + " " + path(p.mod, p.name) + std + labels);
        for (const a of p.args) pattern(a, depth + 1, "");
      }
    }
  }

  function stmt(s: Stmt, depth: number) {
    if (s.k === "let") {
      const word = s.mut ? " var" : " let";
      line(depth, "let " + at(s.pos) + " " + s.name + word);
      if (s.ann !== undefined) type(s.ann, depth + 1, "ann: ");
      expr(s.init, depth + 1, "init: ");
    } else {
      line(depth, "expr " + at(s.pos) + (s.semi ? " semi" : " block"));
      expr(s.e, depth + 1, "");
    }
  }

  function expr(e: Expr, depth: number, label: string) {
    const head = label + e.k + " " + at(e.pos);
    const d = depth + 1;
    switch (e.k) {
      case "int":
        return line(depth, head + " " + e.text);
      case "bool":
        return line(depth, head + " " + e.value);
      case "float":
        return line(depth, head + " " + e.bits);
      case "str":
        return line(depth, head + " " + hex(e.value));
      case "var":
        return line(depth, head + " " + e.name);
      case "call":
        line(depth, head);
        expr(e.callee, d, "callee: ");
        for (const a of e.args) expr(a, d, "");
        return;
      case "lambda":
        line(depth, head);
        for (const p of e.params) {
          line(d, "param " + p.name + " " + at(p.pos));
          if (p.ann !== undefined) type(p.ann, d + 1, "");
        }
        if (e.ret !== undefined) type(e.ret, d, "ret: ");
        return expr(e.body, d, "body: ");
      case "ctor": {
        const labels = e.labels ? " labels=" + e.labels.join(",") : "";
        line(depth, head + " " + path(e.mod, e.name) + labels);
        for (const a of e.args) expr(a, d, "");
        return;
      }
      case "record":
        line(depth, head + " " + path(e.mod, e.name));
        for (const f of e.fields) {
          line(d, "field " + f.name + " " + at(f.pos));
          expr(f.value, d + 1, "");
        }
        return;
      case "field":
        line(depth, head + " " + e.name + " " + at(e.namePos));
        return expr(e.e, d, "");
      case "static":
        return line(
          depth,
          head + " " + path(e.mod, e.tyName) + " " + e.name + " " +
            at(e.namePos),
        );
      case "array":
        line(depth, head);
        for (const x of e.elems) expr(x, d, "");
        return;
      case "map":
        line(depth, head);
        for (const entry of e.entries) {
          expr(entry.key, d, "key: ");
          expr(entry.value, d, "value: ");
        }
        return;
      case "index":
        line(depth, head);
        expr(e.e, d, "");
        return expr(e.i, d, "index: ");
      case "unary":
        line(depth, head + " " + e.op);
        return expr(e.e, d, "");
      case "binary":
        line(depth, head + " " + e.op);
        expr(e.l, d, "");
        return expr(e.r, d, "");
      case "if":
        line(depth, head);
        expr(e.cond, d, "cond: ");
        expr(e.then, d, "then: ");
        if (e.else !== undefined) expr(e.else, d, "else: ");
        return;
      case "match":
        line(depth, head + (e.quiet ? " quiet" : ""));
        expr(e.scrut, d, "");
        for (const arm of e.arms) {
          pattern(arm.pat, d, "arm: ");
          expr(arm.body, d + 1, "");
        }
        return;
      case "block":
        line(depth, head);
        for (const s of e.stmts) stmt(s, d);
        if (e.tail !== undefined) expr(e.tail, d, "tail: ");
        return;
      case "while":
        line(depth, head + (e.label !== undefined ? " " + e.label : ""));
        expr(e.cond, d, "cond: ");
        return expr(e.body, d, "body: ");
      case "for":
        line(
          depth,
          head + " " + e.name + " " + at(e.namePos) +
            (e.through ? " through" : "") +
            (e.label !== undefined ? " label=" + e.label : ""),
        );
        expr(e.iter, d, "iter: ");
        if (e.to !== undefined) expr(e.to, d, "to: ");
        return expr(e.body, d, "body: ");
      case "assign":
        line(depth, head);
        expr(e.target, d, "");
        return expr(e.value, d, "");
      case "return":
        line(depth, head);
        if (e.value !== undefined) expr(e.value, d, "");
        return;
      case "break":
      case "continue":
        return line(depth, head + (e.label !== undefined ? " " + e.label : ""));
    }
  }

  function fn(f: FnDecl, depth: number) {
    line(
      depth,
      "fn " + f.name + " " + f.short + " " + at(f.pos) +
        (f.self ? " self" : ""),
    );
    typeParams(f.tparams, depth + 1);
    params(f.params, depth + 1);
    if (f.ret !== undefined) type(f.ret, depth + 1, "ret: ");
    expr(f.body, depth + 1, "body: ");
  }

  for (const i of program.imports) {
    line(0, "import " + i.name + " " + at(i.pos));
  }
  for (const t of program.types) {
    const kind = t.fields !== undefined ? " struct" : " union";
    line(0, "type " + t.name + " " + t.short + " " + at(t.pos) + kind);
    typeParams(t.tparams, 1);
    for (const f of t.fields ?? []) {
      const made = f.default !== undefined ? " default=" + f.default : "";
      line(1, "field " + f.name + " " + at(f.pos) + made);
      type(f.ty, 2, "");
    }
    for (const c of t.ctors) {
      line(1, "ctor " + c.name + " " + at(c.pos));
      c.fields.forEach((f, n) => {
        const name = c.names ? " " + c.names[n] : "";
        const made = c.defaults?.[n];
        line(
          2,
          "field" + name + (made !== undefined ? " default=" + made : ""),
        );
        type(f, 3, "");
      });
    }
  }
  for (const f of program.fns) fn(f, 0);
  for (const g of program.globals) {
    const word = g.mut ? " var" : " let";
    line(0, "global " + g.name + " " + g.short + " " + at(g.pos) + word);
    if (g.ann !== undefined) type(g.ann, 1, "ann: ");
    expr(g.init, 1, "init: ");
  }
  for (const t of program.traits) {
    line(0, "trait " + t.name + " " + t.short + " " + at(t.pos));
    for (const m of t.methods) {
      line(1, "method " + m.name + " " + at(m.pos) + (m.self ? " self" : ""));
      params(m.params, 2);
      if (m.ret !== undefined) type(m.ret, 2, "ret: ");
    }
  }
  for (const i of program.impls) {
    line(0, "extend " + at(i.pos));
    typeParams(i.tparams, 1);
    if (i.trait !== undefined) line(1, "trait: " + traitRef(i.trait));
    type(i.target, 1, "target: ");
    for (const m of i.methods) fn(m, 1);
    for (const g of i.globals) line(1, "global " + g.name);
  }
  return lines.map((l) => l + "\n").join("");
}
