// Checked AST -> WAT text. No optimization.
//
// Representation:
//   Int     i64
//   Bool    i32
//   String  (ref $String), a GC array of UTF-8 bytes
//   ADT T   (ref $T); each constructor C is a final subtype $T.C whose
//           fields are the constructor's arguments. Matching is ref.test.
//   fn      (ref $F), a closure: a struct whose field 0 is the code. The
//           code takes the closure itself as an extra first parameter. A
//           lambda that captures variables allocates a subtype of $F with
//           one more field per captured value; its code casts the closure
//           back to that subtype and copies the fields into locals.
//   Unit    no value at all
//
// Generics are monomorphized: starting from `main`, every distinct
// instantiation of a generic function or type that is reached gets its own
// copy, named like `$length<Int>` or `$Pair<Int|String>`. Nothing that is
// unreachable from `main` is emitted.
//
// Reference-typed locals are declared nullable (wasm needs a default value)
// and read back through ref.as_non_null.

import {
  bind,
  type Capture,
  type Expr,
  fail,
  type Pattern,
  type Pos,
  type Program,
  subst,
  type Type,
} from "./ast.ts";
import type { Info } from "./check.ts";
import { RUNTIME_FUNCS, RUNTIME_TYPES } from "./runtime.ts";

type Env = Map<string, Type>;

// One wasm function still to be emitted: an instance of a top-level
// function, or a lambda lifted out of one.
type Work = {
  name: string;
  // The top-level instance this code belongs to; prefixes lambda names.
  root: string;
  env: Env;
  params: { local: string; ty: Type }[];
  ret: Type;
  body: Expr;
  closure?: Closure;
};

// Present on lambdas. `fnType` is the wasm closure type the lambda is used
// as; `struct` is what it allocates, which differs when it captures.
type Closure = { fnType: string; struct: string; captures: Capture[] };

// Instantiations nested deeper than this are taken to be runaway
// polymorphic recursion, which monomorphization cannot compile.
const MAX_TYPE_DEPTH = 32;

function depth(t: Type): number {
  let d = 0;
  if (t.k === "adt") {
    for (const a of t.args) d = Math.max(d, depth(a));
  } else if (t.k === "fn") {
    for (const p of t.params) d = Math.max(d, depth(p));
    d = Math.max(d, depth(t.ret));
  } else {
    return 0;
  }
  return d + 1;
}

// The name of a concrete type, usable inside a WAT identifier.
function mangle(t: Type): string {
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
      return t.name + mangleArgs(t.args);
    case "fn":
      return "fn<" + t.params.map(mangle).join("|") + ":" + mangle(t.ret) +
        ">";
    default:
      throw new Error("type is not concrete: " + t.k);
  }
}

function mangleArgs(args: Type[]): string {
  return args.length === 0 ? "" : "<" + args.map(mangle).join("|") + ">";
}

function isRef(t: Type): boolean {
  return t.k === "string" || t.k === "adt" || t.k === "fn";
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
  // Work lists: entries are appended as they are first referred to.
  const work: Work[] = [];
  const fnSeen = new Set<string>();
  const typeInstances: Type[] = [];
  const typeSeen = new Set<string>();
  // Closure structs of capturing lambdas, already rendered.
  const envTypes: string[] = [];
  // Functions that adapt a top-level function to the closure convention.
  const wrappers = new Map<string, string>();
  // Every function named by a ref.func; wasm wants them declared.
  const funcRefs: string[] = [];

  // The wasm name of function `name` at type arguments `targs`.
  function fnRef(name: string, targs: Type[], pos: Pos): string {
    const wasmName = "$" + name + mangleArgs(targs);
    if (!fnSeen.has(wasmName)) {
      if (targs.some((t) => depth(t) > MAX_TYPE_DEPTH)) {
        fail(pos, "`" + name + "` is instantiated at ever-growing types");
      }
      fnSeen.add(wasmName);
      const decl = program.fns.find((f) => f.name === name)!;
      const sig = info.fns.get(name)!;
      const env = bind(sig.tparams, targs);
      work.push({
        name: wasmName,
        root: wasmName,
        env,
        params: decl.params.map((p, i) => ({
          local: p.local!,
          ty: subst(sig.params[i], env),
        })),
        ret: subst(sig.ret, env),
        body: decl.body,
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
    const fnType = heapType({ k: "fn", params, ret });
    const wrapper = target + ".clo";
    if (!wrappers.has(wrapper)) {
      let header = "(func " + wrapper + " (type " + fnType + ".code)" +
        " (param $%clo (ref " + fnType + "))";
      let call = "(call " + target;
      for (let i = 0; i < params.length; i++) {
        header += " (param $%" + i + " " + valType(params[i]) + ")";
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
    if (t.k !== "adt" && t.k !== "fn") return "$String";
    const name = "$" + mangle(t);
    if (!typeSeen.has(name)) {
      // Twice the function limit, so that a runaway function is reported as
      // such rather than through the types its instances mention.
      if (t.k === "adt" && depth(t) > 2 * MAX_TYPE_DEPTH) {
        const adt = info.adts.get(t.name)!;
        fail(adt.pos, "`" + t.name + "` contains itself at ever-growing types");
      }
      typeSeen.add(name);
      typeInstances.push(t);
    }
    return name;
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

  // The field types of constructor `ctor` in the concrete ADT type `t`.
  function fieldTypes(t: Type, ctor: string): Type[] {
    if (t.k !== "adt") throw new Error("not an ADT");
    const env = bind(info.adts.get(t.name)!.params, t.args);
    return info.ctors.get(ctor)!.fields.map((f) => subst(f, env));
  }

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

  function emitCode(w: Work): string {
    const locals: string[] = [];
    let fresh = 0;

    // The concrete type of `e` in this instance.
    function typeOf(e: Expr): Type {
      return subst(e.ty!, w.env);
    }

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
      const ty = typeOf(e);
      switch (e.k) {
        case "int":
          return "(i64.const " + e.text + ")";
        case "bool":
          return "(i32.const " + (e.value ? 1 : 0) + ")";
        case "str":
          return stringLit(e.value);
        case "var": {
          if (e.fn === undefined) return get("$" + e.local!, ty);
          const targs = e.targs!.map((t) => subst(t, w.env));
          return fnValue(e.fn, targs, e.pos);
        }
        case "call": {
          const args = e.args.map((a) => " " + expr(a)).join("");
          if (e.direct === undefined) {
            // Evaluate the closure once: it is both an argument and the
            // place the code pointer comes from.
            const fnTy = typeOf(e.callee);
            const fnType = heapType(fnTy);
            const clo = temp(fnTy);
            return "(call_ref " + fnType +
              ".code (ref.as_non_null (local.tee " +
              clo + " " + expr(e.callee) + "))" + args + " (struct.get " +
              fnType + " 0 " + get(clo, fnTy) + "))";
          }
          if (e.direct !== "print") {
            const targs = e.targs!.map((t) => subst(t, w.env));
            return "(call " + fnRef(e.direct, targs, e.pos) + args + ")";
          }
          const t = typeOf(e.args[0]);
          if (t.k === "int") return "(call $rt.print_int" + args + ")";
          if (t.k === "string") return "(call $rt.print_str" + args + ")";
          return "(call $rt.print_str (if (result (ref $String))" + args +
            " (then " + stringLit("true") + ") (else " + stringLit("false") +
            ")))";
        }
        case "lambda": {
          if (ty.k !== "fn") throw new Error("lambda is not a function");
          const fnType = heapType(ty);
          const name = w.root + ".fn" + e.id!;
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
              fields += " (field " + valType(c.ty) + ")";
              alloc += " " + get("$" + c.local, c.ty);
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
            })),
            ret: ty.ret,
            body: e.body,
            closure: { fnType, struct, captures },
          });
          return "(struct.new " + struct + " " + alloc + ")";
        }
        case "ctor":
          return "(struct.new " + heapType(ty) + "." + e.name + " " +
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
          if (typeOf(e.l).k === "bool") {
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
          const scrutTy = typeOf(e.scrut);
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
          const t = typeOf(s.init);
          locals.push("(local $" + s.local! + " " + localType(t) + ")");
          out.push("(local.set $" + s.local! + " " + expr(s.init) + ")");
        } else if (typeOf(s.e).k === "unit") {
          out.push(expr(s.e));
        } else {
          out.push("(drop " + expr(s.e) + ")");
        }
      }
      if (e.tail !== undefined) out.push(expr(e.tail));
      return out.join(" ");
    }

    // Instructions that fall through with `p`'s variables bound if the value
    // in local `v` (of concrete type `t`) matches, and branch to `next`
    // otherwise.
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
          const fields = fieldTypes(t, p.name);
          const struct = heapType(t) + "." + p.name;
          const out = [
            "(br_if " + next + " (i32.eqz (ref.test (ref " + struct + ") " +
            get(v, t) + ")))",
          ];
          for (let i = 0; i < p.args.length; i++) {
            const sub = p.args[i];
            if (sub.k === "wild") continue;
            const field = "(struct.get " + struct + " " + i +
              " (ref.cast (ref " + struct + ") " + get(v, t) + "))";
            if (sub.k === "bind") {
              locals.push(
                "(local $" + sub.local! + " " + localType(fields[i]) + ")",
              );
              out.push("(local.set $" + sub.local! + " " + field + ")");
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
        locals.push("(local $" + cap.local + " " + localType(cap.ty) + ")");
        prologue.push(
          "(local.set $" + cap.local + " (struct.get " + c.struct + " " +
            (i + 1) + " (ref.cast (ref " + c.struct +
            ") (local.get $%clo))))",
        );
      }
    }
    for (const p of w.params) {
      header += " (param $" + p.local + " " + valType(p.ty) + ")";
    }
    header += result(w.ret);
    const code = body(w.body);
    return "  " + header + "\n    " +
      [...locals, ...prologue, code].join("\n    ") + ")";
  }

  // Emitting code may append to any of the work lists.
  fnRef("main", [], { line: 1, col: 1 });
  const fns: string[] = [];
  for (let i = 0; i < work.length; i++) fns.push(emitCode(work[i]));

  const types: string[] = [];
  for (let i = 0; i < typeInstances.length; i++) {
    const t = typeInstances[i];
    const name = heapType(t);
    if (t.k === "adt") {
      types.push("(type " + name + " (sub (struct)))");
      for (const c of info.adts.get(t.name)!.ctors) {
        const fields = fieldTypes(t, c.name)
          .map((f) => " (field " + valType(f) + ")").join("");
        types.push(
          "(type " + name + "." + c.name + " (sub final " + name + " (struct" +
            fields + ")))",
        );
      }
    } else if (t.k === "fn") {
      const params = t.params.map((p) => " (param " + valType(p) + ")").join(
        "",
      );
      types.push(
        "(type " + name + ".code (func (param (ref " + name + "))" + params +
          result(t.ret) + "))",
      );
      types.push(
        "(type " + name + " (sub (struct (field (ref " + name + ".code)))))",
      );
    }
  }
  types.push(...envTypes);

  const data = [...strings.values()].map((s) =>
    "  (data " + s.id + ' "' + s.data + '")'
  );
  const elem = funcRefs.length === 0
    ? []
    : ["  (elem declare func " + funcRefs.join(" ") + ")"];

  // All types share one recursion group so they can refer to each other.
  const rec = types.length === 0
    ? ""
    : "\n  (rec\n    " + types.join("\n    ") + ")";
  return "(module" + RUNTIME_TYPES + rec + RUNTIME_FUNCS + "\n" +
    [...data, ...elem, ...fns, ...wrappers.values()].join("\n") +
    '\n  (func (export "_start") (call $main)))\n';
}
