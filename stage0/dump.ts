// A syntax tree as text, one node to a line and children indented under
// their parent. It is what `tsugi tree FILE` prints, in ../compiler/dump.tsugi,
// and exists so that the two parsers can be compared.

import {
  type Expr,
  type FnDecl,
  type Param,
  type Pattern,
  type Pos,
  type Program,
  rangeText,
  showType,
  type Stmt,
  type TraitRef,
  type Type,
  type TypeExpr,
  type TypeParam,
} from "./ast.ts";
import type { FnSig, Info } from "./check.ts";

// What the checker adds is printed where it is there: the type of an
// expression after ` : `, and the names it resolved as `key=value`.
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
  // Type arguments, `<A, B>`, if there are any.
  function targs(ts: Type[] | undefined): string {
    if (ts === undefined || ts.length === 0) return "";
    return "<" + ts.map(showType).join(", ") + ">";
  }
  // ` key=value`, if there is a value.
  function note(key: string, value: string | undefined): string {
    return value === undefined ? "" : " " + key + "=" + value;
  }
  function traitRef(r: TraitRef, depth: number, label: string) {
    line(depth, label + path(r.mod, r.name) + " " + at(r.pos));
    for (const a of r.args) type(a, depth + 1, "");
  }

  function type(t: TypeExpr, depth: number, label: string) {
    if (t.k === "name") {
      const std = t.std ? " std" : "";
      const labels = t.labels ? " labels=" + t.labels.join(",") : "";
      line(
        depth,
        label + "name " + at(t.pos) + " " + path(t.mod, t.name) + std + labels,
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
      for (const b of p.bounds) traitRef(b, depth + 1, "bound ");
    }
  }

  function params(ps: Param[], depth: number) {
    for (const p of ps) {
      const rest = (p.variadic ? " variadic" : "") + (p.mut ? " var" : "");
      line(
        depth,
        "param " + p.name + " " + at(p.pos) + note("local", p.local) + rest,
      );
      type(p.ty, depth + 1, "");
    }
  }

  function pattern(p: Pattern, depth: number, label: string) {
    const head = label + p.k + " " + at(p.pos);
    switch (p.k) {
      case "wild":
        return line(depth, head);
      case "bind":
        return line(
          depth,
          head + " " + p.name + note("local", p.local) + (p.mut ? " var" : ""),
        );
      case "int":
        return line(depth, head + " " + p.text + (p.byte ? " byte" : ""));
      case "big":
        return line(depth, head + " " + p.text);
      case "str":
        return line(depth, head + " " + hex(p.value));
      case "float":
        return line(depth, head + " " + p.text);
      case "range":
        return line(depth, head + " " + rangeText(p));
      case "bool":
        return line(depth, head + " " + p.value);
      case "tuple":
      case "or":
        line(depth, head);
        for (const a of p.args) pattern(a, depth + 1, "");
        return;
      case "record": {
        const labels = p.labels ? " labels=" + p.labels.join(",") : "";
        line(depth, head + " " + path(p.mod, p.name) + labels);
        for (const a of p.args) pattern(a, depth + 1, "");
        return;
      }
      case "ctor": {
        const std = p.std ? " std" : "";
        const labels = p.labels ? " labels=" + p.labels.join(",") : "";
        line(
          depth,
          head + " " + path(p.mod, p.name) + std + labels + note("adt", p.adt) +
            note("ctor", p.ctor),
        );
        for (const a of p.args) pattern(a, depth + 1, "");
      }
    }
  }

  function stmt(s: Stmt, depth: number) {
    if (s.k === "let") {
      const word = s.mut ? " var" : " let";
      line(
        depth,
        "let " + at(s.pos) + " " + s.name + word + note("local", s.local) +
          note("global", s.global) +
          (s.arity !== undefined ? " arity=" + s.arity : "") +
          (s.unique ? " unique" : "") + (s.ahead ? " ahead" : "") +
          (s.fills ? " fills" : ""),
      );
      if (s.ann !== undefined) type(s.ann, depth + 1, "ann: ");
      expr(s.init, depth + 1, "init: ");
    } else {
      line(depth, "expr " + at(s.pos) + (s.semi ? " semi" : " block"));
      expr(s.e, depth + 1, "");
    }
  }

  function expr(e: Expr, depth: number, label: string) {
    const d = depth + 1;
    // The rest of the node's own line, and then its children.
    const head = (text: string) => {
      const ty = e.ty === undefined ? "" : " : " + showType(e.ty);
      line(depth, label + e.k + " " + at(e.pos) + text + ty);
    };
    switch (e.k) {
      case "int":
        return head(" " + e.text);
      case "bool":
        return head(" " + e.value);
      case "float":
        return head(" " + e.bits);
      case "str":
        return head(" " + hex(e.value));
      case "typename":
        return head(" " + showType(e.of));
      case "var":
        return head(
          " " + e.name + note("local", e.local) + note("fn", e.fn) +
            targs(e.targs) + note("global", e.global),
        );
      case "call":
        head(note("direct", e.direct) + targs(e.targs));
        if (e.direct === undefined) expr(e.callee, d, "callee: ");
        for (const a of e.args) expr(a, d, "");
        return;
      case "callee":
        return head("");
      case "lambda": {
        const captures = (e.captures ?? []).map((c) =>
          c.local + ":" + showType(c.ty)
        );
        head(
          e.id === undefined
            ? ""
            : " id=" + e.id + " captures=" + captures.join(",") +
              note("self", e.nameLocal),
        );
        for (const p of e.params) {
          line(
            d,
            "param " + p.name + " " + at(p.pos) + note("local", p.local) +
              (p.variadic ? " variadic" : "") + (p.mut ? " var" : ""),
          );
          if (p.ann !== undefined) type(p.ann, d + 1, "");
        }
        if (e.ret !== undefined) type(e.ret, d, "ret: ");
        return expr(e.body, d, "body: ");
      }
      case "ctor": {
        const labels = e.labels ? " labels=" + e.labels.join(",") : "";
        head(
          " " + path(e.mod, e.name) + (e.bare ? " bare" : "") + labels +
            note("adt", e.adt) + note("ctor", e.ctor) + note("conv", e.conv),
        );
        for (const t of e.written ?? []) type(t, d, "of: ");
        for (const a of e.args) expr(a, d, "");
        return;
      }
      case "record":
        head(" " + path(e.mod, e.name) + note("adt", e.adt));
        for (const t of e.written ?? []) type(t, d, "of: ");
        for (const f of e.fields) {
          line(d, "field " + f.name + " " + at(f.pos));
          expr(f.value, d + 1, "");
        }
        return;
      case "field":
        head(
          " " + e.name + " " + at(e.namePos) + note("fn", e.fn) +
            targs(e.targs) + note("global", e.global) +
            (e.follow ? " follow" : ""),
        );
        return expr(e.e, d, "");
      case "caret":
      case "inout":
        head(note("local", e.local));
        return expr(e.e, d, "");
      case "static":
        head(
          " " + path(e.mod, e.tyName) + " " + e.name + " " + at(e.namePos),
        );
        for (const t of e.written ?? []) type(t, d, "of: ");
        return;
      case "array":
        head("");
        for (const x of e.elems) expr(x, d, "");
        return;
      case "map":
        head("");
        for (const entry of e.entries) {
          expr(entry.key, d, "key: ");
          expr(entry.value, d, "value: ");
        }
        return;
      case "index":
        head("");
        expr(e.e, d, "");
        return expr(e.i, d, "index: ");
      case "unary":
        head(" " + e.op);
        return expr(e.e, d, "");
      case "try":
        head(e.to === undefined ? "" : " " + e.to);
        return expr(e.e, d, "");
      case "optional":
        head("");
        return expr(e.e, d, "");
      case "type":
        head("");
        return type(e.t, d, "");
      case "binary":
        head(" " + e.op);
        expr(e.l, d, "");
        return expr(e.r, d, "");
      case "if":
        head("");
        expr(e.cond, d, "cond: ");
        expr(e.then, d, "then: ");
        if (e.else !== undefined) expr(e.else, d, "else: ");
        return;
      case "match":
        head(e.quiet ? " quiet" : "");
        expr(e.scrut, d, "");
        for (const arm of e.arms) {
          pattern(arm.pat, d, "arm: ");
          if (arm.guard !== undefined) expr(arm.guard, d + 1, "if: ");
          expr(arm.body, d + 1, "");
        }
        return;
      case "fits":
        head("");
        pattern(e.pat, d, "");
        return expr(e.e, d, "");
      case "block":
        head("");
        for (const s of e.stmts) stmt(s, d);
        if (e.tail !== undefined) expr(e.tail, d, "tail: ");
        return;
      case "while":
        head(e.label !== undefined ? " " + e.label : "");
        expr(e.cond, d, "cond: ");
        return expr(e.body, d, "body: ");
      case "for":
        head(
          " " + e.name + " " + at(e.namePos) + (e.mut ? " var" : "") +
            (e.through ? " through" : "") +
            (e.label !== undefined ? " label=" + e.label : ""),
        );
        expr(e.iter, d, "iter: ");
        if (e.to !== undefined) expr(e.to, d, "to: ");
        return expr(e.body, d, "body: ");
      case "assign":
        head(e.moved ? " moved" : "");
        expr(e.target, d, "");
        return expr(e.value, d, "");
      case "return":
        head("");
        if (e.value !== undefined) expr(e.value, d, "");
        return;
      case "break":
      case "continue":
        return head(e.label !== undefined ? " " + e.label : "");
    }
  }

  function selfTy(t: Type | undefined): string {
    return note("selfTy", t === undefined ? undefined : showType(t));
  }

  function fn(f: FnDecl, depth: number) {
    line(
      depth,
      "fn " + f.name + " " + f.short + " " + at(f.pos) +
        (f.self ? " self" : "") + selfTy(f.selfTy) +
        (f.exported ? " export" : "") +
        (f.js === undefined
          ? ""
          : " js " + f.js.module + " " + f.js.name + " " + at(f.js.pos)),
    );
    typeParams(f.tparams, depth + 1);
    params(f.params, depth + 1);
    if (f.ret !== undefined) type(f.ret, depth + 1, "ret: ");
    expr(f.body, depth + 1, "body: ");
  }

  for (const i of program.imports) {
    if (i.names !== undefined) {
      line(0, "use {} " + at(i.pos) + " " + i.id);
      for (const n of i.names) {
        line(
          1,
          "name " + n.name + " " + at(n.pos) +
            (n.local === n.name ? "" : " as " + n.local + " " + at(n.at)),
        );
      }
      continue;
    }
    line(
      0,
      "use " + i.name + " " + at(i.pos) + (i.id === i.name ? "" : " " + i.id),
    );
  }
  for (const t of program.types) {
    const kind = t.fields !== undefined ? " struct" : " union";
    line(
      0,
      "type " + t.name + " " + t.short + " " + at(t.pos) + kind +
        (t.exported ? " export" : ""),
    );
    typeParams(t.tparams, 1);
    for (const f of t.fields ?? []) {
      const made = f.default !== undefined ? " default=" + f.default : "";
      const rest = f.variadic ? " variadic" : "";
      line(1, "field " + f.name + " " + at(f.pos) + made + rest);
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
  for (const a of program.aliases) {
    line(
      0,
      "typealias " + a.name + " " + a.short + " " + at(a.pos) +
        (a.exported ? " export" : ""),
    );
    typeParams(a.tparams, 1);
    type(a.target, 1, "");
  }
  for (const f of program.fns) fn(f, 0);
  for (const g of program.globals) {
    const word = g.mut ? " var" : " let";
    line(
      0,
      "global " + g.name + " " + g.short + " " + at(g.pos) + word +
        note("ty", g.ty === undefined ? undefined : showType(g.ty)) +
        selfTy(g.selfTy) + (g.late ? " late" : "") +
        (g.callsMain ? " main" : "") + (g.exported ? " export" : ""),
    );
    if (g.ann !== undefined) type(g.ann, 1, "ann: ");
    expr(g.init, 1, "init: ");
  }
  for (const t of program.traits) {
    line(
      0,
      "trait " + t.name + " " + t.short + " " + at(t.pos) +
        (t.exported ? " export" : ""),
    );
    typeParams(t.tparams, 1);
    for (const r of t.supers) traitRef(r, 1, "refines: ");
    for (const m of t.methods) {
      line(1, "method " + m.name + " " + at(m.pos) + (m.self ? " self" : ""));
      typeParams(m.tparams ?? [], 2);
      params(m.params, 2);
      if (m.ret !== undefined) type(m.ret, 2, "ret: ");
    }
  }
  for (const i of program.impls) {
    line(0, "extend " + at(i.pos));
    typeParams(i.tparams, 1);
    if (i.trait !== undefined) traitRef(i.trait, 1, "trait: ");
    for (const r of i.also ?? []) traitRef(r, 1, "trait: ");
    type(i.target, 1, "target: ");
    for (const m of i.methods) fn(m, 1);
    for (const g of i.globals) line(1, "global " + g.name);
  }
  return lines.map((l) => l + "\n").join("");
}

// Whether a type or a function is one of those that a trait has as a type.
function ofHeld(name: string): boolean {
  return /%(held(::.*)?|table|of|any|twice|equal)$/.test(name);
}

// What the checker learned of a program's declarations, in the order it
// learned it.
//
// Of a trait that is used as a type only that is said: the rest is made of what
// the trait asks for.
export function dumpInfo(info: Info): string {
  const lines: string[] = [];
  const made = (name: string | undefined) =>
    name === undefined ? "" : " default=" + name;
  const given = (args: Type[] | undefined) =>
    args === undefined || args.length === 0
      ? ""
      : "<" + args.map(showType).join(",") + ">";
  const generic = (
    tparams: string[],
    bounds: string[][],
    boundArgs: Type[][][] | undefined,
  ) =>
    "<" +
    tparams.map((p, i) =>
      p +
      (bounds[i].length > 0
        ? ":" +
          bounds[i].map((b, j) => b + given(boundArgs?.[i]?.[j])).join("+")
        : "")
    ).join(",") + ">";
  const sig = (f: FnSig): string =>
    generic(f.tparams, f.bounds, f.boundArgs) + " (" +
    f.params.map(showType).join(", ") +
    ") : " + showType(f.ret) +
    (f.method ? " method=" + f.method.trait + "::" + f.method.short : "") +
    (f.self ? " self" : "") + (f.variadic ? " variadic" : "");
  for (const { trait } of info.held) lines.push("held " + trait);
  for (const a of info.adts.values()) {
    if (ofHeld(a.name)) continue;
    lines.push(
      "adt " + a.name + " <" + a.params.join(",") + ">" +
        (a.fields !== undefined ? " struct" : " union"),
    );
    for (const f of a.fields ?? []) {
      lines.push(
        "  field " + f.name + " : " + showType(f.ty) + made(f.default) +
          (f.variadic ? " variadic" : ""),
      );
    }
    for (const c of a.ctors) {
      lines.push("  ctor " + c.name + " " + c.short + " of " + c.adt);
      c.fields.forEach((f, n) => {
        const name = c.names ? " " + c.names[n] : "";
        lines.push(
          "    field" + name + " : " + showType(f) + made(c.defaults?.[n]),
        );
      });
    }
  }
  for (const name of info.ctors.keys()) lines.push("ctor " + name);
  for (const [name, f] of info.fns) {
    if (!ofHeld(name)) lines.push("sig " + name + " " + sig(f));
  }
  for (const [name, g] of info.globals) {
    lines.push(
      "var " + name + " : " + showType(g.ty) + (g.mut ? " var" : " let") +
        (g.ready ? " ready" : ""),
    );
  }
  for (const t of info.traits.values()) {
    lines.push(
      "trait " + t.name + " " + t.short + " " + t.methods.join(",") +
        (t.params.length > 0 ? " <" + t.params.join(",") + ">" : "") +
        (t.defaults.size > 0
          ? " gives " + [...t.defaults.keys()].join(",")
          : "") +
        (t.supers.length > 0
          ? " refines " +
            t.supers.map((s, n) => s + given(t.superArgs[n])).join(",")
          : ""),
    );
  }
  for (const [key, i] of info.impls) {
    if (ofHeld(i.head)) continue;
    const methods = [...i.methods].map(([short, full]) => short + "=" + full);
    lines.push(
      "impl " + key + given(i.traitArgs) + " " +
        generic(i.tparams, i.bounds, i.boundArgs) + " args=" +
        i.args.join(",") + " " + methods.join(","),
    );
  }
  return lines.map((l) => l + "\n").join("");
}
