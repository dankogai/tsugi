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
| `parser.ts`  | tokens to AST (`ast.ts`), recursive descent            |
| `check.ts`   | name resolution, type checking, match exhaustiveness   |
| `emit.ts`    | checked AST to WAT                                     |
| `runtime.ts` | hand-written WAT prelude: strings and `print` via WASI |
| `compile.ts` | the pipeline, plus a minimal WASI host for running     |

### What the language has so far

- `Int` (64-bit), `Bool`, `String` (UTF-8 bytes)
- functions with typed parameters; `let` with inferred or annotated type
- blocks, `if`/`else` and `match` as expressions
- ADTs with positional fields; nested, literal and wildcard patterns
- arithmetic, comparison and short-circuit boolean operators
- `print` for `Int`, `Bool` and `String`

### Not yet

- generics, and inference beyond `let`
- loops, mutation, early `return`
- string operations (concatenation, indexing, comparison), arrays
- records with named fields, modules
- full exhaustiveness checking: nested patterns currently need a catch-all arm
