// Checked AST -> WAT text. No optimization.
//
// Representation:
//   Int     i64
//   Bool    i32
//   String  (ref $String), a GC array of UTF-8 bytes
//   ADT T   (ref $T); each constructor C is a final subtype $T.C whose
//           fields are the constructor's arguments. Matching is ref.test.
//   Unit    no value at all
//
// Reference-typed locals are declared nullable (wasm needs a default value)
// and read back through ref.as_non_null.

import type { Expr, FnDecl, Pattern, Program, Type } from "./ast.ts";
import type { Info } from "./check.ts";
import { RUNTIME_FUNCS, RUNTIME_TYPES } from "./runtime.ts";

function isRef(t: Type): boolean {
  return t.k === "string" || t.k === "adt";
}

function heapType(t: Type): string {
  return t.k === "adt" ? "$" + t.name : "$String";
}

function valType(t: Type): string {
  if (t.k === "int") return "i64";
  if (t.k === "bool") return "i32";
  return "(ref " + heapType(t) + ")";
}

function localType(t: Type): string {
  return isRef(t) ? "(ref null " + heapType(t) + ")" : valType(t);
}

function result(t: Type): string {
  return t.k === "unit" ? "" : " (result " + valType(t) + ")";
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
};

export function emit(program: Program, info: Info): string {
  // String literals become passive data segments, one per distinct value.
  const strings = new Map<string, { id: string; len: number; data: string }>();

  function stringLit(value: string): string {
    let s = strings.get(value);
    if (s === undefined) {
      const bytes = new TextEncoder().encode(value);
      let data = "";
      for (const b of bytes) data += "\\" + b.toString(16).padStart(2, "0");
      s = { id: "$str." + strings.size, len: bytes.length, data };
      strings.set(value, s);
    }
    return "(array.new_data $String " + s.id + " (i32.const 0) (i32.const " +
      s.len + "))";
  }

  function emitFn(f: FnDecl): string {
    const sig = info.fns.get(f.name)!;
    const locals: string[] = [];
    let fresh = 0;

    // `%` cannot appear in a tsugi identifier, so these never collide.
    function temp(t: Type): string {
      const name = "$%" + fresh++;
      locals.push("(local " + name + " " + localType(t) + ")");
      return name;
    }
    function label(base: string): string {
      return "$" + base + "%" + fresh++;
    }
    function get(local: string, t: Type): string {
      const g = "(local.get " + local + ")";
      return isRef(t) ? "(ref.as_non_null " + g + ")" : g;
    }

    // One folded instruction that leaves the value of `e` (nothing for Unit).
    function expr(e: Expr): string {
      const ty = e.ty!;
      switch (e.k) {
        case "int":
          return "(i64.const " + e.text + ")";
        case "bool":
          return "(i32.const " + (e.value ? 1 : 0) + ")";
        case "str":
          return stringLit(e.value);
        case "var":
          return get("$" + e.local!, ty);
        case "call": {
          const args = e.args.map(expr).join(" ");
          if (e.name !== "print") return "(call $" + e.name + " " + args + ")";
          const t = e.args[0].ty!;
          if (t.k === "int") return "(call $rt.print_int " + args + ")";
          if (t.k === "string") return "(call $rt.print_str " + args + ")";
          return "(call $rt.print_str (if (result (ref $String)) " + args +
            " (then " + stringLit("true") + ") (else " + stringLit("false") +
            ")))";
        }
        case "ctor":
          return "(struct.new $" + e.adt! + "." + e.name + " " +
            e.args.map(expr).join(" ") + ")";
        case "unary":
          if (e.op === "-") return "(i64.sub (i64.const 0) " + expr(e.e) + ")";
          return "(i32.eqz " + expr(e.e) + ")";
        case "binary": {
          const l = expr(e.l);
          const r = expr(e.r);
          if (e.op === "&&") {
            return "(if (result i32) " + l + " (then " + r +
              ") (else (i32.const 0)))";
          }
          if (e.op === "||") {
            return "(if (result i32) " + l + " (then (i32.const 1)) (else " +
              r + "))";
          }
          if (e.l.ty!.k === "bool") {
            return "(" + (e.op === "==" ? "i32.eq" : "i32.ne") + " " + l +
              " " + r + ")";
          }
          return "(" + INT_OPS[e.op] + " " + l + " " + r + ")";
        }
        case "if": {
          const els = e.else === undefined
            ? ""
            : " (else " + body(e.else) + ")";
          return "(if" + result(ty) + " " + expr(e.cond) + " (then " +
            body(e.then) + ")" + els + ")";
        }
        case "match": {
          const scrutTy = e.scrut.ty!;
          const scrut = temp(scrutTy);
          const end = label("end");
          const out: string[] = [
            "(local.set " + scrut + " " + expr(e.scrut) + ")",
          ];
          for (const arm of e.arms) {
            const next = label("next");
            const test = pattern(arm.pat, scrut, scrutTy, next).join(" ");
            const value = ty.k === "unit"
              ? body(arm.body) + " (br " + end + ")"
              : "(br " + end + " " + expr(arm.body) + ")";
            out.push("(block " + next + " " + test + " " + value + ")");
          }
          // The checker proved the arms exhaustive.
          out.push("(unreachable)");
          return "(block " + end + result(ty) + " " + out.join(" ") + ")";
        }
        case "block": {
          if (e.stmts.length === 0 && e.tail !== undefined) return expr(e.tail);
          return "(block" + result(ty) + " " + body(e) + ")";
        }
      }
    }

    // A sequence of instructions for `e`, for places that allow a sequence.
    function body(e: Expr): string {
      if (e.k !== "block") return expr(e);
      const out: string[] = [];
      for (const s of e.stmts) {
        if (s.k === "let") {
          const t = s.init.ty!;
          locals.push("(local $" + s.local! + " " + localType(t) + ")");
          out.push("(local.set $" + s.local! + " " + expr(s.init) + ")");
        } else if (s.e.ty!.k === "unit") {
          out.push(expr(s.e));
        } else {
          out.push("(drop " + expr(s.e) + ")");
        }
      }
      if (e.tail !== undefined) out.push(expr(e.tail));
      return out.join(" ");
    }

    // Instructions that fall through with `p`'s variables bound if the value
    // in local `v` matches, and branch to `next` otherwise.
    function pattern(p: Pattern, v: string, t: Type, next: string): string[] {
      switch (p.k) {
        case "wild":
          return [];
        case "bind":
          locals.push("(local $" + p.local! + " " + localType(t) + ")");
          return ["(local.set $" + p.local! + " " + get(v, t) + ")"];
        case "int":
          return [
            "(br_if " + next + " (i64.ne " + get(v, t) + " (i64.const " +
            p.text + ")))",
          ];
        case "bool":
          return [
            "(br_if " + next + " (i32.ne " + get(v, t) + " (i32.const " +
            (p.value ? 1 : 0) + ")))",
          ];
        case "ctor": {
          const ctor = info.ctors.get(p.name)!;
          const struct = "$" + ctor.adt + "." + ctor.name;
          const out = [
            "(br_if " + next + " (i32.eqz (ref.test (ref " + struct + ") " +
            get(v, t) + ")))",
          ];
          for (let i = 0; i < p.args.length; i++) {
            const sub = p.args[i];
            if (sub.k === "wild") continue;
            const fieldTy = ctor.fields[i];
            const field = "(struct.get " + struct + " " + i +
              " (ref.cast (ref " +
              struct + ") " + get(v, t) + "))";
            if (sub.k === "bind") {
              locals.push(
                "(local $" + sub.local! + " " + localType(fieldTy) + ")",
              );
              out.push("(local.set $" + sub.local! + " " + field + ")");
            } else {
              const tmp = temp(fieldTy);
              out.push("(local.set " + tmp + " " + field + ")");
              out.push(...pattern(sub, tmp, fieldTy, next));
            }
          }
          return out;
        }
      }
    }

    const params = f.params.map((p, i) =>
      "(param $" + p.local! + " " + valType(sig.params[i]) + ")"
    );
    const code = body(f.body);
    const header = ["(func $" + f.name, ...params].join(" ") + result(sig.ret);
    return "  " + header + "\n    " + [...locals, code].join("\n    ") + ")";
  }

  const types: string[] = [];
  for (const adt of info.adts.values()) {
    types.push("(type $" + adt.name + " (sub (struct)))");
    for (const c of adt.ctors) {
      const fields = c.fields.map((t) => " (field " + valType(t) + ")").join(
        "",
      );
      types.push(
        "(type $" + adt.name + "." + c.name + " (sub final $" + adt.name +
          " (struct" + fields + ")))",
      );
    }
  }
  const fns = program.fns.map(emitFn);
  const data = [...strings.values()].map((s) =>
    "  (data " + s.id + ' "' + s.data + '")'
  );

  // All ADTs share one recursion group so they can refer to each other.
  const rec = types.length === 0
    ? ""
    : "\n  (rec\n    " + types.join("\n    ") + ")";
  return "(module" + RUNTIME_TYPES + rec + RUNTIME_FUNCS + "\n" +
    [...data, ...fns].join("\n") +
    '\n  (func (export "_start") (call $main)))\n';
}
