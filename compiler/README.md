# compiler

The compiler written in tsugi. It is a
translation of [stage0](../stage0/README.md), file by file, with an assembler of its own where
stage0 uses a JavaScript library, and each part is tested against the part it
stands for. It compiles every program stage0 does into the same wasm module,
byte for byte. One of those programs is the compiler: built by itself, it is
the module it was run from.

It is used as [`bin/tsugi`](../bin/tsugi), which runs the module kept in
`bootstrap/` under wasmtime. stage0 runs it too, from its source:

```bash
cd stage0
deno task tsugi0 run ../compiler/main.tsugi tokens tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi tree tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi typed tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi wat tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi build tests/expr.tsugi
```

| File            | Role                                    | State                              |
| --------------- | --------------------------------------- | ---------------------------------- |
| `ast.tsugi`     | the syntax tree, types, error reporting | as `ast.ts`                        |
| `lexer.tsugi`   | source text to tokens, floats included  | same tokens as `lexer.ts`          |
| `parser.tsugi`  | tokens to the syntax tree               | same tree as `parser.ts`           |
| `awaits.tsugi`  | `async` functions without `await`       | same tree as `awaits.ts`           |
| `keeps.tsugi`   | closures left when a function has ended | as `keeps.ts`                      |
| `compile.tsugi` | a main file to its whole program        | loads modules as `compile.ts` does |
| `remote.tsugi`  | modules by URL: which are missing, and `tsugi.lock` | as `compile.ts` has it; a World's too |
| `sha256.tsugi`  | SHA-256, for `tsugi.lock`               | same hash as `sha256.ts`           |
| `check.tsugi`   | names and types                         | same checked program as `check.ts` |
| `dump.tsugi`    | a tree as text, for comparing           | same text as `dump.ts`             |
| `emit.tsugi`    | the checked tree to WAT                 | same WAT as `emit.ts`              |
| `runtime.tsugi` | the WAT prelude                         | made from `runtime.ts`             |
| `corelib.tsugi` | the source of `core`                    | made from `core.tsugi`, the two of `BigInt` and the two of `Promise`, and `core/` |
| `core/`         | more of `core`: [`Sys`](../documents/Sys.md) and `typenameOf` | its own; stage0 has none of it |
| `assemble.tsugi` | WAT to a wasm module                   | same bytes as stage0's assembler   |
| `main.tsugi`    | command line: `build`, `check`, `wat`, `needs`, and for comparing with stage0 `tokens`, `tree` and `typed` |           |

`deno task test` compares the two lexers, the two parsers, the two checkers,
the two emitters and the two assemblers on every tsugi source in the
repository, and on the samples in `compiler/tests`, and has the compiler
build itself twice over. The compiler carries the runtime prelude and the
source of `core` inside itself: `runtime.tsugi` and `corelib.tsugi` are
written by `deno task embed`, which is to be run after changing `runtime.ts`,
`core.tsugi` or one of the other files of core in `stage0` or in
`compiler/core`, and a test fails if it was not. Those of `compiler/core`
are more of core that only this compiler has, in Text literals, which
stage0 does not read: a program has them when it names `Sys` or
`typenameOf`, so any other is the same module from either compiler.

`bootstrap/tsugi.wasm` is a compiler built earlier, kept so that the
compiler can be built without stage0. It need not be the newest, only able
to build today's source; `deno task bootstrap` writes it anew. Apart from
the tests under Deno, `bootstrap/test.sh` uses wasmtime and nothing of
stage0 but its test programs: the kept module builds the compiler, the
result builds itself until it no longer changes, and that compiler compiles
and runs every golden test in `stage0/tests`.
