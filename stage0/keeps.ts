// Which closures may still be there once the function they are written in has
// ended.
//
// A closure shares the `self` of a function declared `var .name`, and a
// parameter declared `var`, with the function while that runs. After it the
// two are apart: what the function was called on is its caller's, and what
// a closure still changes is its own. So the function parts them as it ends,
// which takes a copy, and it does so only if a closure may be left. One that
// is only called, or given to what only calls it, as `xs.map { .n += $0 }`
// gives its closure to `map`, is not.
//
// What cannot be told is taken to be left: a closure in a field, an array or
// a value given back, one given to a function value, to a function of a trait
// that each type has its own of, or to one of JavaScript's.

import { kids } from "./awaits.ts";
import type { Expr, FnDecl } from "./ast.ts";

export type Keeps = {
  // Whether a closure in `body` that captures the variable `local` may be
  // left when `body` has ended.
  leaves(body: Expr, local: string): boolean;
};

// `find` gives the function of a full name, its body checked, if it has one.
export function keeping(find: (name: string) => FnDecl | undefined): Keeps {
  // For the parameter `i` of a function, what `kept` has found.
  const known = new Map<string, boolean>();
  const busy = new Set<string>();

  // Whether the function `name` may keep what it is given for its parameter
  // `i`: a closure, or if `shared` a variable, of which a closure would be
  // left. One asked about while it is being looked at says no: if it does
  // keep it, that is found where it does.
  function kept(name: string, i: number, shared: boolean): boolean {
    if (name === "array") return false;
    const key = name + " " + i;
    const before = known.get(key);
    if (before !== undefined) return before;
    if (busy.has(key)) return false;
    const decl = find(name);
    const local = decl?.params[i]?.local;
    if (decl === undefined || decl.js !== undefined || local === undefined) {
      return true;
    }
    busy.add(key);
    const out = shared
      ? leaves(decl.body, new Set([local]), new Set())
      : leaves(decl.body, new Set(), new Set([local]));
    busy.delete(key);
    // A `no` that another still being looked at has part in may change.
    if (out || busy.size === 0) known.set(key, out);
    return out;
  }

  // Whether what `body` gives, or anything in it, may leave a closure that
  // captures one of `vars`, or one of `fns`, the locals that are such a
  // closure themselves.
  function leaves(body: Expr, vars: Set<string>, fns: Set<string>): boolean {
    // Whether `e` is such a closure: `self.name` as a value is a block that
    // ends in one.
    const held = (e: Expr): boolean =>
      e.k === "lambda"
        ? e.captures!.some((c) => vars.has(c.local) || fns.has(c.local))
        : e.k === "block"
        ? e.tail !== undefined && held(e.tail)
        : e.k === "var" && e.local !== undefined && fns.has(e.local);
    // What is in the closure `e`.
    const inside = (e: Expr): boolean => {
      if (e.k === "block") return steps(e) || inside(e.tail!);
      if (e.k !== "lambda") return false;
      if (e.nameLocal !== undefined) fns.add(e.nameLocal);
      return given(e.body);
    };
    // Whether a statement of the block `e` leaves one.
    const steps = (e: Expr & { k: "block" }): boolean =>
      e.stmts.some((s) => {
        const x = s.k === "let" ? s.init : s.e;
        if (!held(x)) return walk(x);
        if (s.k === "let" && s.local !== undefined) fns.add(s.local);
        return inside(x);
      });
    // Whether `e` leaves one where its value goes on to who knows where.
    const given = (e: Expr): boolean => held(e) || walk(e);
    const walk = (e: Expr): boolean => {
      switch (e.k) {
        case "lambda":
          return false;
        // `$`, the closure itself, and a link to the variable.
        case "callee":
          return true;
        case "caret":
          return e.local !== undefined && vars.has(e.local) || given(e.e);
        case "call":
          if (
            e.callee.k !== "callee" &&
            (held(e.callee) ? inside(e.callee) : walk(e.callee))
          ) return true;
          return e.args.some((a, i) => {
            const keep = (shared: boolean) =>
              e.direct === undefined || kept(e.direct, i, shared);
            if (held(a)) return keep(false) || inside(a);
            if (a.k === "inout" && a.local !== undefined) {
              return vars.has(a.local) && keep(true);
            }
            return walk(a);
          });
        case "block":
          return steps(e) || (e.tail !== undefined && given(e.tail));
        default:
          return kids(e).some(given);
      }
    };
    return given(body);
  }

  return {
    leaves: (body, local) => leaves(body, new Set([local]), new Set()),
  };
}
