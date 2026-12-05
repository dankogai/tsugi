# tsugi

The tsugi programming language: statically typed, garbage-collected, with
algebraic data types and pattern matching, compiled to WebAssembly.

```
type Expr {
  Num(Int),
  Add(Expr, Expr),
  Neg(Expr),
}

fn eval(e: Expr): Int {
  match e {
    Num(n)    => n,
    Add(a, b) => eval(a) + eval(b),
    Neg(a)    => 0 - eval(a),
  }
}

fn main() {
  let e = Add(Num(1), Neg(Num(2)));
  print(eval(e));
}
```

## Design

- **One backend: wasm + WASI.** Native code comes from running the wasm
  through an AOT runtime, not from hand-written arm64/amd64 backends.
- **WasmGC for memory.** ADT values are GC structs; there is no collector or
  shadow stack in the runtime.
- **Generics by monomorphization.** Each instantiation of a generic function
  or type that is reachable from `main` is compiled as its own copy, so no
  value is ever boxed. The price is that polymorphic recursion is rejected.
- **Closures capture by value.** A function value is a GC struct holding its
  code and a copy of each variable it uses. Only immutable `let` bindings can
  be captured, so a copy is indistinguishable from the original.
- **No C FFI.** The outside world is reached through WASI and host imports.
- **Self-hosting early.** `stage0/` is a throwaway bootstrap compiler. Once
  tsugi can compile itself, the self-compiled `.wasm` becomes the bootstrap
  and stage0 is deleted.

## stage0

A TypeScript compiler that runs on [Deno](https://deno.com) and emits WAT,
assembled by [watr](https://github.com/dy/watr). It is written as plain
functions over tagged unions so that it can be translated into tsugi almost
line for line.

```bash
cd stage0
deno task tsugi0 run tests/expr.tsugi     # compile and run
deno task tsugi0 wat tests/expr.tsugi     # show the generated WAT
deno task tsugi0 build tests/expr.tsugi   # write tests/expr.wasm
deno task test                            # golden tests in tests/
```

| File         | Role                                                   |
| ------------ | ------------------------------------------------------ |
| `lexer.ts`   | source text to tokens                                  |
| `float.ts`   | float literals to their exact bit patterns             |
| `parser.ts`  | tokens to AST (`ast.ts`), recursive descent            |
| `check.ts`   | name resolution, type inference, match exhaustiveness  |
| `emit.ts`    | checked AST to WAT: monomorphization, closure lifting  |
| `runtime.ts` | hand-written WAT prelude: `print`, hex float text      |
| `compile.ts` | module loading, the pipeline, a minimal WASI host      |

### What the language has so far

- `Int` (64-bit), `Bool`; integer literals may be hex (`0xff`)
- `Float` (64-bit IEEE 754), with `+ - * /` and comparisons. `Int` and
  `Float` never mix: convert with `float(n)` and `int(x)` (which drops the
  fraction and traps on NaN or a value out of range)
- float literals in decimal (`1.5`, `6.02e23`) or as C hex floats
  (`0x1.8p1`, hex digits then a power of two), rounded to nearest, ties to even
- floats as text use the format of C's `printf("%a")`, such as `0x1.8p+1`,
  `-0x1p-3`, `0x0.0000000000001p-1022`, `inf`, `nan`: `print(x)` and `hex(x)`
  write it and `float(text)` reads it back, bit for bit. Text that is not a
  hex float reads as `nan`
- `Bytes`, a sequence of bytes. A literal such as `"次"` is the UTF-8
  encoding of its text (three bytes here), and `\xNN` writes any byte. There
  is deliberately no `String` yet: the name is reserved for a Unicode-aware
  type, and until that exists text is just bytes
- `Array<T>`, written `[1, 2, 3]`
- on both `Bytes` and arrays: `len(x)`, `x[i]` (an `Int` in 0..255 for
  `Bytes`), `slice(x, from, to)` and `a ++ b`. A bad index or range traps
- `array(n, fn(i) { ... })` builds an array from its indices, and
  `bytes(xs)` turns an `Array<Int>` of byte values into `Bytes`
- `==` and `!=` on `Int`, `Bool`, `Float` and `Bytes`
- mutation: `var x = 0;` declares a variable that `x = x + 1;` can assign
  to (`let` stays immutable), and `xs[i] = v;` stores into an `Array` or
  `Bytes`. Those two are references: assigning through one name is seen
  through every other, and `++` and `slice` always make a new one
- records: `type Point { x: Int, y: Int }` declares one, `Point { x: 1, y: 2 }`
  builds one (fields in any order, all required), `p.x` reads a field and
  `p.x = 3;` assigns one. Records can be generic, as in
  `type Pair<A, B> { first: A, second: B }`, and like arrays are references
- modules: every file is one. `import geometry;` loads `geometry.tsugi` from
  the directory of the file being compiled, and its functions, types and
  constructors are then written `geometry.area(s)`, `geometry.Point`,
  `geometry.Rect(a, b)`. Unqualified names always mean the current file's
  own. Only the main file's `main` runs
- `while cond { ... }` with `break` and `continue`
- `return` and `return value`, which leave the innermost function or lambda
- functions with typed parameters; `let` with inferred or annotated type
- generic types and functions (`type List<T> { Nil, Cons(T, List<T>) }`,
  `fn length<T>(l: List<T>): Int`); type arguments are always inferred, and
  an annotation such as `let xs: List<Int> = Nil;` settles the rare case
  where nothing else does
- first-class functions: types are written `fn(Int, Int): Bool`, lambdas
  `fn(x) { x + 1 }` with parameter and return types inferred or annotated,
  and top-level functions (generic ones too) can be passed by name
- blocks, `if`/`else` and `match` as expressions
- ADTs with positional fields; nested, literal and wildcard patterns
- arithmetic, comparison and short-circuit boolean operators
- `print` for `Int`, `Bool`, `Float` and `Bytes` (written out as they are)

### Not yet

- `Unit` as a type argument, so a lambda that returns nothing cannot be
  passed where `fn(A): B` is expected; take `fn(A)` instead
- recursive lambdas (a `let` cannot refer to itself)
- constraints on type parameters (traits / type classes)
- `for` loops, ranges and iterators
- a `var` inside a function value: closures capture by value, so a `var`
  has to be copied into a `let` before a lambda can use it
- noticing that `while true { ... }` never falls through: a function that
  ends in one still needs a final value or `return`
- a Unicode `String` (code points, validation, conversion to and from
  `Bytes`); ordering (`<`) on `Bytes`, and equality on arrays, records and ADTs
- record patterns in `match`, and constructors with named fields
- private declarations (everything in a module is visible to its importers),
  nested module paths, and importing names so they can be used unqualified
- decimal text for floats at run time (printing `0.1` as `0.1`, or reading
  it); `%` and math functions such as `sqrt` on `Float`
- full exhaustiveness checking: nested patterns currently need a catch-all arm
