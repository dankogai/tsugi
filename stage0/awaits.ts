// An `async` function, rewritten as one that is not: the parser calls this
// with the body of each, so nothing after it knows of `async` or `await`.
//
//   async let twice(n:I64):I64 { await sleep(0.1); n * 2 }
//
// becomes a function that makes a Promise, runs its body as far as the
// first `await`, and returns the Promise. What follows an `await` is a
// closure handed to the Promise awaited, `p.await(f)`, which runs it with
// the value when there is one; the end of the body resolves the function's
// own Promise. So the body is cut at each `await`, and what is cut off is
// nested in what goes before it:
//
//   let twice(n:I64):Promise<I64> {
//     let %a0:Promise<I64> = STD::asyncPromise()
//     let %a1 = {
//       sleep(0.1).await({ %a2 in
//         %a0.resolve(n * 2)
//       })
//     }
//     %a1()
//     %a0
//   }
//
// Where the ways through an `if` or a `match` come together again, and
// one of them has an `await`, what follows waits at a join of core's,
// `STD::asyncJoin()`: each way ends by setting it, and what follows is
// the function it runs. A loop with an `await` in it is `STD::asyncLoop`,
// whose function is one turn of the loop, and `break`, `continue` and
// `return` leave the closure they are in, having said where to go on.
// Core's part of this is in promise.tsugi.

import {
  type Arm,
  bareNil,
  endsNil,
  type Expr,
  fail,
  type FnDecl,
  type GlobalDecl,
  type Pattern,
  type Pos,
  qualify,
  sidesOf,
  type Stmt,
  takesOf,
  type TypeExpr,
} from "./ast.ts";
import { spreads } from "./parser.ts";

// What is done with the value of an expression once it is there: `gen`
// writes the statements, given the value, or nothing for a value that is
// `()`. A `light` one is a call or two and may be written at the end of
// each way through a branch; any other is written once. One that drops
// the value takes values of any type.
// `v` as a side of an `if` whose other side is a `nil`: see `softened` in
// check.ts.
function soft(v: Expr): Expr {
  if (v.k === "ctor" && bareNil(v)) return { ...v, soft: true };
  return {
    k: "ctor",
    pos: v.pos,
    name: "some",
    args: [v],
    std: true,
    soft: true,
  };
}

// What follows `side`, one of the `sides` of an `if` or a `match`, which
// `inner` follows. Beside a `nil` that is written out the other sides are
// to be optionals. Each side goes its own way to what follows, so each is
// marked for the checker, which knows the types: see `softened` there.
function lifted(side: Expr, sides: Expr[] | undefined, inner: Then): Then {
  const lifts = sides !== undefined && sides.some(endsNil) &&
    !sides.every(bareNil);
  if (!lifts || inner.drop || (endsNil(side) && !bareNil(side))) return inner;
  return {
    ...inner,
    gen: (v) => inner.gen(v === undefined ? v : soft(v)),
  };
}

type Then = {
  gen: (v: Expr | undefined) => Stmt[];
  light: boolean;
  drop: boolean;
  // The type the value is declared to have, if it is.
  ann?: TypeExpr;
};

// A loop the function is in: its label, and if it has an `await` in it,
// the variable that holds the function for its next turn and the join
// that what follows it waits at.
type Loop = { label?: string; next?: string; gate?: string };

// The expressions right inside `e`, but for the closures.
export function kids(e: Expr): Expr[] {
  switch (e.k) {
    case "optional":
    case "caret":
    case "inout":
    case "unary":
    case "try":
    case "fits":
    case "field":
      return [e.e];
    case "call":
      return [e.callee, ...e.args];
    case "ctor":
      return e.args;
    case "record":
      return e.fields.map((f) => f.value);
    case "array":
      return e.elems;
    case "map":
      return e.entries.flatMap((m) => [m.key, m.value]);
    case "index":
      return [e.e, e.i];
    case "binary":
      return [e.l, e.r];
    case "if":
      return e.else === undefined ? [e.cond, e.then] : [e.cond, e.then, e.else];
    case "match":
      return [
        e.scrut,
        ...e.arms.flatMap((a) =>
          a.guard === undefined ? [a.body] : [a.guard, a.body]
        ),
      ];
    case "block":
      return [
        ...e.stmts.map((s) => s.k === "let" ? s.init : s.e),
        ...(e.tail === undefined ? [] : [e.tail]),
      ];
    case "while":
      return [e.cond, e.body];
    case "for":
      return e.to === undefined ? [e.iter, e.body] : [e.iter, e.to, e.body];
    case "assign":
      return [e.target, e.value];
    case "return":
      return e.value === undefined ? [] : [e.value];
    default:
      return [];
  }
}

// Whether there is an `await` in `e`. One in a closure is not in `e`:
// an `async` closure has been rewritten already, and any other has none.
export function waits(e: Expr): boolean {
  return (e.k === "unary" && e.op === "await") || kids(e).some(waits);
}

// Whether `e` is `a?.b`: see `suffixed` in parser.ts.
function chained(e: Expr & { k: "match" }): boolean {
  const p = e.arms[0].pat;
  return p.k === "ctor" && p.args[0]?.k === "bind" &&
    p.args[0].name === "%maybe";
}

function maybe(pos: Pos): Pattern {
  const bound: Pattern = { k: "bind", pos, name: "%maybe" };
  return { k: "ctor", pos, name: "some", args: [bound], std: true };
}

// The `to` of a `try` at the top of a file, where a failure ends the program.
export const TOP = "%top";

// The body of an `async` function, as the body of one that returns a
// Promise. `ret` is the type the function is declared to give, which an
// `async` closure need not say, and `params` the names of what it takes,
// `self` among them if it has one. `count` numbers the names made here,
// which begin with `%a`. With `quiet` the Promise is not returned: that is
// `main`, which returns nothing. With `top` the body is what a file has at
// its top from its first `await` on, where there is nothing to return
// from.
export function rewriteAsync(
  whole: Expr,
  ret: TypeExpr | undefined,
  params: string[],
  count: { n: number },
  quiet: boolean,
  top = false,
): Expr {
  if (whole.k !== "block") throw new Error("the body of a function");
  const fresh = () => "%a" + count.n++;
  const promise = fresh();
  const loops: Loop[] = [];
  // The names this function has given a value for good, with `let` or as
  // a parameter, and those it has declared `var`. Only the first are sure
  // to be the same after an `await` as before it: any other name may be a
  // `var` of the file's, or of the function this one is written in.
  const lets = new Set<string>(params);
  const vars = new Set<string>();
  const inMethod = params.includes("self");
  function binds(p: Pattern) {
    if (p.k === "bind") (p.mut ? vars : lets).add(p.name);
    else if ("args" in p) p.args.forEach(binds);
  }
  // The names that `e` itself gives to what is inside it.
  function declares(e: Expr) {
    if (e.k === "match") { for (const a of e.arms) binds(a.pat); }
    else if (e.k === "fits") binds(e.pat);
    else if (e.k === "for") (e.mut ? vars : lets).add(e.name);
    else if (e.k === "block") {
      for (const s of e.stmts) {
        if (s.k === "let") (s.mut ? vars : lets).add(s.name);
      }
    }
  }

  const name = (n: string, pos: Pos): Expr => ({ k: "var", pos, name: n });
  const unit = (pos: Pos): Expr => ({ k: "block", pos, stmts: [] });
  const stmt = (e: Expr): Stmt => ({ k: "expr", pos: e.pos, e, semi: true });
  const bind = (n: string, init: Expr, ann?: TypeExpr): Stmt => ({
    k: "let",
    pos: init.pos,
    name: n,
    ann,
    init,
    mut: false,
  });
  const call = (callee: Expr, args: Expr[]): Expr => ({
    k: "call",
    pos: callee.pos,
    callee,
    args,
  });
  const method = (on: Expr, m: string, args: Expr[]): Expr =>
    call({ k: "field", pos: on.pos, e: on, name: m, namePos: on.pos }, args);
  const std = (m: string, pos: Pos): Expr => method(name("STD", pos), m, []);
  const lambda = (params: string[], stmts: Stmt[], pos: Pos): Expr => ({
    k: "lambda",
    pos,
    params: params.map((n) => ({ name: n, pos })),
    body: { k: "block", pos, stmts },
  });
  const blockOf = (pos: Pos, stmts: Stmt[]): Expr => ({
    k: "block",
    pos,
    stmts,
  });
  const standard = (n: string, args: TypeExpr[], pos: Pos): TypeExpr => ({
    k: "name",
    pos,
    name: n,
    args,
    std: true,
  });
  const set = (join: string, v: Expr | undefined, pos: Pos): Expr =>
    method(name(join, pos), "asyncSet", [v ?? unit(pos)]);
  const resolve = (v: Expr | undefined, pos: Pos): Expr =>
    method(name(promise, pos), "asyncReturn", [v ?? unit(pos)]);
  // Statements, then leaving the closure they are in.
  const leave = (pos: Pos, stmts: Stmt[]): Expr => ({
    k: "block",
    pos,
    stmts,
    tail: { k: "return", pos },
  });
  const heavy = (gen: Then["gen"]): Then => ({
    gen,
    light: false,
    drop: false,
  });
  // A value made here, which costs nothing to name again.
  const made = (v: Expr) =>
    (v.k === "var" && v.name.startsWith("%a")) ||
    (v.k === "block" && v.stmts.length === 0 && v.tail === undefined);
  // One that is dropped is there for the checker all the same, which says so
  // of a Result: see `expr` there.
  const discard = (v: Expr | undefined): Stmt[] =>
    v === undefined || (made(v) && v.k === "block") ? [] : [stmt(v)];

  // `e` with `f` of each of those in its place.
  function mapped(e: Expr, f: (x: Expr) => Expr): Expr {
    switch (e.k) {
      case "optional":
      case "caret":
      case "inout":
      case "unary":
      case "try":
      case "fits":
      case "field":
        return { ...e, e: f(e.e) };
      case "call":
        return { ...e, callee: f(e.callee), args: e.args.map(f) };
      case "ctor":
        return { ...e, args: e.args.map(f) };
      case "record":
        return {
          ...e,
          fields: e.fields.map((x) => ({ ...x, value: f(x.value) })),
        };
      case "array":
        return { ...e, elems: e.elems.map(f) };
      case "map":
        return {
          ...e,
          entries: e.entries.map((m) => ({ key: f(m.key), value: f(m.value) })),
        };
      case "index":
        return { ...e, e: f(e.e), i: f(e.i) };
      case "binary":
        return { ...e, l: f(e.l), r: f(e.r) };
      case "if":
        return {
          ...e,
          cond: f(e.cond),
          then: f(e.then),
          else: e.else === undefined ? undefined : f(e.else),
        };
      case "match":
        return {
          ...e,
          scrut: f(e.scrut),
          arms: e.arms.map((a): Arm => ({
            pat: a.pat,
            guard: a.guard === undefined ? undefined : f(a.guard),
            body: f(a.body),
            own: a.own,
          })),
        };
      case "block":
        return {
          ...e,
          stmts: e.stmts.map((s): Stmt =>
            s.k === "let" ? { ...s, init: f(s.init) } : { ...s, e: f(s.e) }
          ),
          tail: e.tail === undefined ? undefined : f(e.tail),
        };
      case "while":
        return { ...e, cond: f(e.cond), body: f(e.body) };
      case "for":
        return {
          ...e,
          iter: f(e.iter),
          to: e.to === undefined ? undefined : f(e.to),
          body: f(e.body),
        };
      case "assign":
        return { ...e, target: f(e.target), value: f(e.value) };
      case "return":
        return { ...e, value: e.value === undefined ? undefined : f(e.value) };
      default:
        return e;
    }
  }

  // The loop that a `break` or a `continue` with that label means.
  function target(label: string | undefined): Loop | undefined {
    for (let i = loops.length - 1; i >= 0; i--) {
      if (label === undefined || loops[i].label === label) return loops[i];
    }
    return undefined;
  }

  // `e`, which has no `await` in it, as it stands in the rewritten
  // function: its `return` resolves the Promise and leaves the closure it
  // is in, its `try` passes a failure to the Promise, and a `break` or
  // `continue` of a loop that has been rewritten goes where that goes.
  function plain(e: Expr): Expr {
    declares(e);
    switch (e.k) {
      case "lambda":
        return e;
      case "return":
        if (top) fail(e.pos, "`return` outside of a function");
        return leave(e.pos, [
          stmt(resolve(
            e.value === undefined ? undefined : plain(e.value),
            e.pos,
          )),
        ]);
      case "try":
        return { ...e, e: plain(e.e), to: top ? TOP : promise };
      case "break":
      case "continue": {
        const loop = target(e.label);
        if (loop?.next === undefined) return e;
        return leave(e.pos, [
          stmt(
            e.k === "break"
              ? set(loop.gate!, undefined, e.pos)
              : call(name(loop.next, e.pos), []),
          ),
        ]);
      }
      case "while":
      case "for": {
        loops.push({ label: e.label });
        const out = mapped(e, plain);
        loops.pop();
        return out;
      }
      default:
        return mapped(e, plain);
    }
  }

  // Whether `e` is a variable, or a field or an element of one, or of what is
  // linked to: what a function is called on, or is given as `var`, and may
  // change. So it is left where it is, but for what finds it: see `settled`.
  function place(e: Expr): boolean {
    switch (e.k) {
      case "var":
      case "static":
      case "caret":
        return true;
      case "field":
      case "index":
      case "inout":
        return place(e.e);
      default:
        return false;
    }
  }

  // Whether `e` is the same whenever it is worked out, and working it out
  // does nothing else, so that it may be left until after an `await` that
  // is written after it.
  function pure(e: Expr): boolean {
    switch (e.k) {
      case "int":
      case "bool":
      case "float":
      case "str":
      case "type":
      case "typename":
      case "lambda":
      case "callee":
        return true;
      case "var":
        return /^(%a|%to|\$)/.test(e.name) ||
          (lets.has(e.name) && !vars.has(e.name) && e.name !== "%maybe");
      case "call":
        // `.name(x)` is a choice of a union, which is known for one only
        // where it stands; but in a function of a type it may be a call
        // of one of the type's own.
        return !inMethod && e.callee.k === "field" && e.callee.dot === true &&
          e.args.every(pure);
      case "field":
        // `.name` alone is a choice too, where there is no `self`.
        return (e.dot === true && !inMethod) || pure(e.e);
      case "optional":
      case "unary":
      case "index":
      case "binary":
      case "array":
      case "map":
      case "ctor":
      case "record":
        return kids(e).every(pure);
      default:
        return false;
    }
  }

  // Whether `e` is `.name` or `.name(x)`, which may be a choice of a union,
  // or has one among its members: that is known for one only where it
  // stands.
  function dotted(e: Expr): boolean {
    if (e.k === "field") return e.dot === true;
    if (e.k === "call") return dotted(e.callee);
    return (e.k === "array" || e.k === "map" || e.k === "ctor" ||
      e.k === "record") && kids(e).some(dotted);
  }

  // What stands for `e` after an `await`, once the statements put in
  // `before` are done, which work out what is in it. What has a type of its
  // own is given a name. What may want to know what it is given to,
  // `.name(x)` or an array, stays, with names in it. `ready` says that `e`
  // is as it stands in the rewritten function already.
  //
  // In a function of a type `.name(x)` may be a call of one of the type's
  // own, to be made at once and to be given `x` where it stands, or a
  // choice. The checker can tell, by the names here, for `settleDot` there:
  // `%a1?` is such a call, and `%a2?name` is what is given to `.name`,
  // within which it is. Within more than one it has the names of all.
  function part(
    e: Expr,
    within: string[],
    before: Stmt[],
    ready: boolean,
  ): Expr {
    const own = (x: Expr) => ready ? x : plain(x);
    if (pure(e)) return own(e);
    if (spreads(e)) return { ...e, e: part(e.e, within, before, ready) };
    let v: Expr | undefined;
    let dot = false;
    if (
      e.k === "array" || e.k === "map" ||
      ((e.k === "ctor" || e.k === "record") && dotted(e))
    ) return mapped(e, (x) => part(x, within, before, ready));
    if (
      e.k === "call" && e.callee.k === "field" && e.callee.dot === true &&
      !e.args.some((a) => a.k === "inout")
    ) {
      const inside = [...within, e.callee.name];
      v = {
        ...e,
        args: e.args.map((a) => part(a, inside, before, ready)),
      };
      if (!inMethod) return v;
      dot = true;
    }
    const h = fresh() +
      (inMethod && (dot || within.length > 0) ? "?" + within.join("?") : "");
    before.push(bind(h, v ?? own(e)));
    return name(h, e.pos);
  }

  // The statements that work out `e` and go on with `then`, whether or
  // not `e` has an `await`.
  function sub(e: Expr, then: Then): Stmt[] {
    return waits(e) ? later(e, then) : then.gen(plain(e));
  }

  // The same for several expressions, worked out in the order they are
  // written, and `done` with their values. One that comes before an
  // `await` is given a name, unless it is the same afterwards; `keep`
  // marks those that are left where they are if they are places.
  function seq(
    es: Expr[],
    keep: boolean[],
    done: (vs: Expr[]) => Stmt[],
  ): Stmt[] {
    if (es.some(spreads)) {
      // What is spread is worked out, and spread where it was.
      const whole = es;
      return seq(
        es.map((e) => spreads(e) ? e.e : e),
        keep,
        (vs) =>
          done(vs.map((v, i) => {
            const e = whole[i];
            return spreads(e) ? { ...e, e: v } : v;
          })),
      );
    }
    let last = -1;
    es.forEach((e, i) => {
      if (waits(e)) last = i;
    });
    const vs: Expr[] = [];
    const named = (e: Expr, i: number, ready: boolean): Stmt[] => {
      const before: Stmt[] = [];
      const keeps = keep[i] && place(e);
      vs.push(keeps ? settled(e, before, ready) : part(e, [], before, ready));
      return [...before, ...step(i + 1)];
    };
    const step = (i: number): Stmt[] => {
      if (i === es.length) return done(vs);
      const e = es[i];
      if (i > last) {
        vs.push(plain(e));
        return step(i + 1);
      }
      if (waits(e)) {
        return later(
          e,
          heavy((v) => {
            const got = v ?? unit(e.pos);
            if (i < last && !made(got)) return named(got, i, true);
            vs.push(got);
            return step(i + 1);
          }),
        );
      }
      if (pure(e) && !(keep[i] && place(e))) {
        vs.push(plain(e));
        return step(i + 1);
      }
      return named(e, i, false);
    };
    return step(0);
  }

  // What follows a branch: at the end of each way through it if `then` is
  // light, and otherwise once, at a join that each way sets.
  function branch(
    pos: Pos,
    then: Then,
    build: (inner: Then) => Stmt[],
  ): Stmt[] {
    if (then.light) return build(then);
    const join = fresh();
    const inner: Then = {
      gen: (v) =>
        then.drop
          ? [...discard(v), stmt(set(join, undefined, pos))]
          : [stmt(set(join, v, pos))],
      light: true,
      drop: then.drop,
    };
    const of = then.drop
      ? { k: "name", pos, name: "Unit", args: [] } as TypeExpr
      : then.ann;
    const x = fresh();
    return [
      bind(
        join,
        std("asyncJoin", pos),
        of === undefined ? undefined : standard("AsyncJoin", [of], pos),
      ),
      ...build(inner),
      stmt(method(name(join, pos), "asyncOn", [
        lambda([x], then.gen(then.drop ? undefined : name(x, pos)), pos),
      ])),
    ];
  }

  // One way through a branch, as a block that ends by going on with
  // `then`.
  function arm(e: Expr, then: Then): Expr {
    if (e.k === "block") return blockOf(e.pos, body(e.stmts, e.tail, then));
    return blockOf(e.pos, sub(e, then));
  }

  // A loop with an `await` in it. `turn` writes one turn, given what ends
  // the loop.
  function loop(
    pos: Pos,
    label: string | undefined,
    then: Then,
    turn: (again: Then, over: () => Stmt[]) => Stmt[],
  ): Stmt[] {
    const gate = fresh();
    const next = fresh();
    loops.push({ label, next, gate });
    const again: Then = {
      gen: (v) => [...discard(v), stmt(call(name(next, pos), []))],
      light: true,
      drop: true,
    };
    const step = turn(again, () => [stmt(set(gate, undefined, pos))]);
    loops.pop();
    const u = fresh();
    return [
      bind(
        gate,
        std("asyncJoin", pos),
        standard(
          "AsyncJoin",
          [{ k: "name", pos, name: "Unit", args: [] }],
          pos,
        ),
      ),
      stmt(
        call(
          {
            k: "field",
            pos,
            e: name("STD", pos),
            name: "asyncLoop",
            namePos: pos,
          },
          [lambda([next], step, pos)],
        ),
      ),
      stmt(method(name(gate, pos), "asyncOn", [
        lambda([u], then.gen(undefined), pos),
      ])),
    ];
  }

  // Another of `e`, which has no closure in it: the checker changes what
  // it is given.
  function copy(e: Expr): Expr {
    const made = mapped(e, copy);
    return made === e ? { ...e } : made;
  }

  // The place `e`, with a name for each index in it and for each link on the
  // way, and for `e` itself if it is no place. An index is named as `once` of
  // parser.ts names it, so that the checker counts one below zero from the end
  // as it is now. `ready` is as in `part`.
  function settled(e: Expr, named: Stmt[], ready = false): Expr {
    const own = (x: Expr) => ready ? x : plain(x);
    const keep = (v: Expr): Expr => {
      if (pure(v)) return own(v);
      const h = fresh();
      named.push(bind(h, own(v)));
      return name(h, v.pos);
    };
    const index = (i: Expr): Expr => {
      if (i.k === "int" || i.k === "str") return i;
      if (i.k === "var" && i.name.startsWith("%to")) return i;
      if (dotted(i)) return part(i, [], named, ready);
      const h = "%to" + fresh().slice(1);
      const made = bind(h, own(i)) as Stmt & { k: "let" };
      made.late = true;
      named.push(made);
      return name(h, i.pos);
    };
    const fix = (p: Expr): Expr => {
      if (p.k === "field" || p.k === "inout") return { ...p, e: fix(p.e) };
      if (p.k === "caret") return { ...p, e: keep(p.e) };
      if (p.k === "index") return { ...p, e: fix(p.e), i: index(p.i) };
      return p.k === "var" || p.k === "static" ? p : keep(p);
    };
    return fix(e);
  }

  // `e` with `by` in the place of each `%maybe` that is its own.
  function instead(e: Expr, by: () => Expr): Expr {
    if (e.k === "var" && e.name === "%maybe") return by();
    if (e.k === "match" && chained(e)) {
      return { ...e, scrut: instead(e.scrut, by) };
    }
    return e.k === "lambda" ? e : mapped(e, (x) => instead(x, by));
  }

  // `a?.f(await b)`, where the closure that what follows the `await` is in
  // may find `a` changed. If there is an `a` then what is awaited is, and
  // `a?.f(v)` is asked of it once that is there. If it is not the last of
  // what is asked of `a` that has the `await`, the rest is asked of `a!`.
  function chain(e: Expr & { k: "match" }, then: Then): Stmt[] {
    if (waits(e.scrut)) {
      return sub(
        e.scrut,
        heavy((s) => chain({ ...e, scrut: s ?? unit(e.scrut.pos) }, then)),
      );
    }
    const pos = e.pos;
    // The `()` in it is for `softened` in check.ts.
    const nil = (): Expr => ({
      k: "ctor",
      pos,
      name: "nil",
      args: [unit(pos)],
      std: true,
      soft: true,
    });
    return branch(pos, then, (inner) => {
      // `m`, where `whole` asks again of what is around it, and `outer` is
      // the value that the one around it has.
      const ask = (
        m: Expr & { k: "match" },
        whole: (v: Expr) => Expr,
        outer?: () => Expr,
      ): Stmt[] => {
        const named: Stmt[] = [];
        const scrut = settled(m.scrut, named);
        const by = (): Expr => ({
          k: "field",
          pos: m.pos,
          e: outer === undefined ? copy(scrut) : instead(copy(scrut), outer),
          name: "%some",
          namePos: m.pos,
        });
        const again = (body: Expr): Expr =>
          whole({
            ...m,
            scrut: copy(scrut),
            arms: [
              { pat: maybe(m.pos), body },
              { pat: m.arms[1].pat, body: copy(m.arms[1].body) },
            ],
          });
        const body = m.arms[0].body;
        const go = (
          vs: Expr[],
          build: (vs: Expr[]) => Expr,
          marks: boolean[],
        ) => seq(vs, marks, (got) => inner.gen(again(build(got))));
        let asked: Stmt[];
        if (body.k === "match" && chained(body) && !waits(body.scrut)) {
          asked = ask(body, again, by);
        } else if (body.k === "assign" && !waits(body.target)) {
          asked = go([body.value], ([value]) => ({ ...body, value }), []);
        } else if (body.k === "index" && !waits(body.e)) {
          asked = go([body.i], ([i]) => ({ ...body, i }), []);
        } else if (body.k === "call" && !waits(body.callee)) {
          const marks = body.args.map((a) => a.k === "inout");
          asked = go(body.args, (args) => ({ ...body, args }), marks);
        } else {
          const rest = instead(body, by);
          asked = sub(rest, lifted(rest, [rest, m.arms[1].body], inner));
        }
        return [
          ...named,
          stmt({
            ...m,
            scrut,
            arms: [
              { pat: maybe(m.pos), body: blockOf(m.pos, asked) },
              {
                pat: m.arms[1].pat,
                body: blockOf(m.pos, inner.gen(inner.drop ? undefined : nil())),
              },
            ],
          }),
        ];
      };
      return ask(e, (v) => v);
    });
  }

  // The statements that work out `e`, which has an `await` in it, and go
  // on with `then`.
  function later(e: Expr, then: Then): Stmt[] {
    declares(e);
    const pos = e.pos;
    const one = (build: (v: Expr) => Expr, keep = false) =>
      seq(kids(e), [keep], (vs) => then.gen(build(vs[0])));
    switch (e.k) {
      case "unary":
        if (e.op !== "await") return one((v) => ({ ...e, e: v }));
        return sub(
          e.e,
          heavy((v) => {
            const got = fresh();
            return [
              stmt(method(v ?? unit(pos), "await", [
                lambda([got], then.gen(name(got, pos)), pos),
              ])),
            ];
          }),
        );
      case "optional":
        return one((v) => ({ ...e, e: v }));
      case "caret":
      case "inout":
      case "field":
        return one((v) => ({ ...e, e: v }), true);
      case "try":
        return one((v) => ({ ...e, e: v, to: top ? TOP : promise }));
      case "call": {
        const c = e.callee;
        const marks = e.args.map((a) => a.k === "inout");
        if (c.k === "field") {
          return seq(
            [c.e, ...e.args],
            [true, ...marks],
            (vs) =>
              then.gen({ ...e, callee: { ...c, e: vs[0] }, args: vs.slice(1) }),
          );
        }
        if (c.k === "var" || c.k === "static" || c.k === "callee") {
          return seq(e.args, marks, (vs) => then.gen({ ...e, args: vs }));
        }
        return seq(
          [c, ...e.args],
          [false, ...marks],
          (vs) => then.gen({ ...e, callee: vs[0], args: vs.slice(1) }),
        );
      }
      case "ctor":
        return seq(e.args, [], (vs) => then.gen({ ...e, args: vs }));
      case "record":
        return seq(
          e.fields.map((f) => f.value),
          [],
          (vs) =>
            then.gen({
              ...e,
              fields: e.fields.map((f, i) => ({ ...f, value: vs[i] })),
            }),
        );
      case "array":
        return seq(e.elems, [], (vs) => then.gen({ ...e, elems: vs }));
      case "map":
        return seq(
          e.entries.flatMap((m) => [m.key, m.value]),
          [],
          (vs) =>
            then.gen({
              ...e,
              entries: e.entries.map((_, i) => ({
                key: vs[2 * i],
                value: vs[2 * i + 1],
              })),
            }),
        );
      case "index":
        return seq(
          [e.e, e.i],
          [true, false],
          (vs) => then.gen({ ...e, e: vs[0], i: vs[1] }),
        );
      case "binary": {
        // What is on the right of these is worked out only if it is
        // needed, so they are the branches they stand for.
        const tail = (x: Expr): Expr => ({
          k: "block",
          pos: x.pos,
          stmts: [],
          tail: x,
        });
        const bool = (value: boolean): Expr => ({ k: "bool", pos, value });
        if (waits(e.r) && (e.op === "&&" || e.op === "||")) {
          const and = e.op === "&&";
          return later({
            k: "if",
            pos,
            cond: e.l,
            then: tail(and ? e.r : bool(true)),
            else: tail(and ? bool(false) : e.r),
          }, then);
        }
        if (waits(e.r) && e.op === "??") {
          const got = fresh();
          const some: Pattern = {
            k: "ctor",
            pos,
            name: "some",
            args: [{ k: "bind", pos, name: got }],
            std: true,
          };
          return later({
            k: "match",
            pos,
            scrut: e.l,
            arms: [
              { pat: some, body: tail(name(got, pos)) },
              { pat: { k: "wild", pos }, body: tail(e.r) },
            ],
          }, then);
        }
        return seq(
          [e.l, e.r],
          [],
          (vs) => then.gen({ ...e, l: vs[0], r: vs[1] }),
        );
      }
      case "assign":
        if (waits(e.target)) {
          fail(
            e.target.pos,
            "`await` is not taken in what is assigned to: give what is " +
              "awaited a name first, with `let`",
          );
        }
        return sub(
          e.value,
          heavy((v) =>
            then.gen({
              ...e,
              target: plain(e.target),
              value: v ?? unit(e.value.pos),
            })
          ),
        );
      case "return":
        if (top) fail(pos, "`return` outside of a function");
        return sub(
          e.value!,
          heavy((v) => [stmt(resolve(v, pos)), stmt({ k: "return", pos })]),
        );
      case "if": {
        // Without an `else` there is no value to speak of.
        const each: (inner: Then) => Then = (inner) =>
          e.else !== undefined ? inner : {
            gen: (v) => [...discard(v), ...inner.gen(undefined)],
            light: true,
            drop: true,
          };
        const other = e.else;
        const sides = sidesOf(e);
        return sub(
          e.cond,
          heavy((c) =>
            branch(pos, then, (inner) => [
              stmt({
                k: "if",
                pos,
                cond: c ?? unit(e.cond.pos),
                then: arm(e.then, each(lifted(e.then, sides, inner))),
                else: other === undefined
                  ? blockOf(pos, inner.gen(undefined))
                  : arm(other, lifted(other, sides, inner)),
              }),
            ])
          ),
        );
      }
      case "match":
        if (chained(e)) return chain(e, then);
        for (const a of e.arms) {
          if (a.guard !== undefined && waits(a.guard)) {
            fail(
              a.guard.pos,
              a.own
                ? "the guard of an arm cannot `await`: give what is " +
                  "awaited a name before the `match`"
                : "only what comes first in a condition can `await`: give " +
                  "what is awaited here a name before it",
            );
          }
        }
        return sub(
          e.scrut,
          heavy((s) =>
            branch(pos, then, (inner) => [
              stmt({
                ...e,
                scrut: s ?? unit(e.scrut.pos),
                arms: e.arms.map((a): Arm => ({
                  pat: a.pat,
                  guard: a.guard === undefined ? undefined : plain(a.guard),
                  body: arm(a.body, lifted(a.body, sidesOf(e), inner)),
                  own: a.own,
                })),
              }),
            ])
          ),
        );
      case "block":
        return branch(
          pos,
          then,
          (inner) => [stmt(blockOf(pos, body(e.stmts, e.tail, inner)))],
        );
      case "while":
        return loop(pos, e.label, then, (again, over) =>
          sub(
            e.cond,
            heavy((c) => [
              stmt({
                k: "if",
                pos,
                cond: c ?? unit(e.cond.pos),
                then: arm(e.body, again),
                else: blockOf(pos, over()),
              }),
            ]),
          ));
      case "for": {
        // `for x in xs` is a `match` on what the sequence's iterator
        // gives next, turn after turn.
        const it = fresh();
        const seen: Pattern = {
          k: "ctor",
          pos,
          name: "some",
          args: [{ k: "bind", pos: e.namePos, name: e.name, mut: e.mut }],
          std: true,
        };
        return seq(
          e.to === undefined ? [e.iter] : [e.iter, e.to],
          [],
          (vs) => [
            bind(
              it,
              method(
                e.to === undefined ? vs[0] : {
                  k: "binary",
                  pos,
                  op: e.through ? "..." : "..<",
                  l: vs[0],
                  r: vs[1],
                },
                "iterator",
                [],
              ),
            ),
            ...loop(pos, e.label, then, (again, over) => [
              stmt({
                k: "match",
                pos,
                scrut: method(name(it, pos), "next", []),
                arms: [
                  { pat: seen, body: arm(e.body, again) },
                  { pat: { k: "wild", pos }, body: blockOf(pos, over()) },
                ],
              }),
            ]),
          ],
        );
      }
      default:
        return fail(pos, "`await` is not taken here");
    }
  }

  // The statements of a block, then its value, going on with `then`. What
  // follows a statement with an `await` in it is nested in that statement.
  function body(stmts: Stmt[], tail: Expr | undefined, then: Then): Stmt[] {
    const out: Stmt[] = [];
    for (const [i, s] of stmts.entries()) {
      const e = s.k === "let" ? s.init : s.e;
      if (!waits(e)) {
        out.push(
          s.k === "let" ? { ...s, init: plain(e) } : { ...s, e: plain(e) },
        );
        if (s.k === "let") (s.mut ? vars : lets).add(s.name);
        continue;
      }
      const rest = () => body(stmts.slice(i + 1), tail, then);
      if (s.k !== "let") {
        return out.concat(later(e, {
          gen: (v) => [...discard(v), ...rest()],
          light: false,
          drop: true,
        }));
      }
      return out.concat(later(e, {
        gen: (v) => {
          (s.mut ? vars : lets).add(s.name);
          return [{ ...s, init: v ?? unit(e.pos) }, ...rest()];
        },
        light: false,
        drop: false,
        ann: s.ann,
      }));
    }
    if (tail === undefined) return out.concat(then.gen(undefined));
    return out.concat(sub(tail, then));
  }

  const pos = whole.pos;
  const end: Then = {
    gen: (v) => [stmt(resolve(v, pos))],
    light: true,
    drop: false,
  };
  const run = fresh();
  const stmts = body(whole.stmts, whole.tail, end);
  return {
    k: "block",
    pos,
    stmts: [
      bind(
        promise,
        std("asyncPromise", pos),
        ret === undefined ? undefined : standard("Promise", [ret], pos),
      ),
      bind(run, lambda([], stmts, pos)),
      stmt(call(name(run, pos), [])),
    ],
    tail: quiet ? undefined : name(promise, pos),
  };
}

// An `await` at the top of a file. `globals` are the top-level variables
// and statements of a program in the order they are made, a module's
// after those of the modules it uses. From the first of them that has an
// `await` in it, what each file has left is gathered into one statement
// and rewritten as the body of an `async` function is: what follows an
// `await` runs when its value is there. The statement hands that to
// core's `asyncTop`, which runs the files one after another, and it ends
// by calling `asyncTopNext`, for the next file to begin.
//
// A variable among them is still a top-level one, there for every
// function, but it is `late`: it is that statement that gives it its
// value, with a `let` that names it. A file without statements runs its
// `main` when its variables are made, so here the last statement calls
// it: `main` is that function, if the program has one.
//
// A `main` that says what it returns gives a Result, or an `async` one the
// Promise of it. It is run by a statement, `try main()`.
export function gatherTop(
  globals: GlobalDecl[],
  main: FnDecl | undefined,
): GlobalDecl[] {
  if (main?.ret !== undefined && !globals.some((g) => g.stmt)) {
    // Where in the file it failed is not known: a line of 0 says so.
    const pos = { ...main.pos, line: 0 };
    let run: Expr = {
      k: "call",
      pos,
      callee: { k: "var", pos, name: "main" },
      args: [],
    };
    if (main.ret.k === "name" && main.ret.name === "Promise") {
      run = { k: "unary", pos, op: "await", e: run };
    }
    const e: Expr = { k: "try", pos, e: run };
    const name = "%main";
    globals = [...globals, {
      name,
      short: name,
      mod: main.mod,
      pos,
      init: { k: "block", pos, stmts: [{ k: "expr", pos, e, semi: true }] },
      mut: false,
      stmt: true,
      callsMain: true,
    }];
    main = undefined;
  }
  const first = globals.findIndex((g) => waits(g.init));
  if (first < 0) return globals;
  const callsMain = main !== undefined && !globals.some((g) => g.stmt);
  const tries = globals.some((g) => g.callsMain);
  // What each file has from there on: those of one file are together.
  const runs: GlobalDecl[][] = [];
  for (const g of globals.slice(first)) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last[0].mod.name === g.mod.name) last.push(g);
    else runs.push([g]);
  }
  // The file being compiled comes last, with or without variables.
  if (callsMain && runs[runs.length - 1][0].mod.name !== "") runs.push([]);
  const out = globals.slice(0, first);
  const call = (callee: Expr): Stmt => ({
    k: "expr",
    pos: callee.pos,
    e: { k: "call", pos: callee.pos, callee, args: [] },
    semi: true,
  });
  const std = (name: string, pos: Pos): Expr => ({
    k: "field",
    pos,
    e: { k: "var", pos, name: "STD" },
    name,
    namePos: pos,
  });
  for (const [at, run] of runs.entries()) {
    const mod = run.length > 0 ? run[0].mod : main!.mod;
    const pos = run.length > 0 ? run[0].pos : main!.pos;
    const stmts: Stmt[] = [];
    for (const g of run) {
      if (g.stmt) {
        stmts.push(...(g.init as Expr & { k: "block" }).stmts);
      } else {
        stmts.push({
          k: "let",
          pos: g.pos,
          name: g.short,
          ann: g.ann,
          init: g.init,
          mut: g.mut,
          global: g.name,
        });
      }
    }
    if (callsMain && at === runs.length - 1) {
      stmts.push(call({ k: "var", pos: main!.pos, name: "main" }));
    }
    stmts.push(call(std("asyncTopNext", pos)));
    const body = rewriteAsync(
      { k: "block", pos, stmts },
      undefined,
      [],
      { n: 0 },
      true,
      true,
    );
    const started: Expr = {
      k: "call",
      pos,
      callee: std("asyncTop", pos),
      args: [{ k: "lambda", pos, params: [], body }],
    };
    out.push({
      name: qualify(mod.name, "%top"),
      short: "%top",
      mod,
      pos,
      init: {
        k: "block",
        pos,
        stmts: [{ k: "expr", pos, e: started, semi: true }],
      },
      mut: false,
      stmt: true,
      late: true,
      callsMain: callsMain || tries,
    });
    for (const g of run) {
      if (g.stmt) continue;
      out.push({
        ...g,
        init: { k: "block", pos: g.pos, stmts: [] },
        late: true,
        takes: takesOf(g.init),
      });
    }
  }
  return out;
}
