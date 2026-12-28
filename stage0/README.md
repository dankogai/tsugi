# stage0

The bootstrap compiler: TypeScript that runs on [Deno](https://deno.com) and
emits WAT, assembled by [watr](https://github.com/dy/watr). It is written as
plain functions over tagged unions so that it can be translated into tsugi
almost line for line.

```bash
cd stage0
deno task tsugi0 run tests/expr.tsugi     # compile and run
deno task tsugi0 wat tests/expr.tsugi     # show the generated WAT
deno task tsugi0 build tests/expr.tsugi   # write tests/expr.wasm
deno task test                            # golden tests in tests/
deno task tsugi0 --version                # tsugi0, the version and the commit
```

tsugi builds itself, and `bootstrap/test.sh` tests that. These take some
minutes, the more the fewer processors there are: the `stage0` workflow runs
them, with the format, the types and the files made from core, for each push
that changes a file here, and when asked: `gh workflow run stage0.yml`. Eight
machines share the tests there, each taking every eighth, and any runs can share
them so:

```bash
TSUGI_SHARD=1/4 deno task test            # the first of four parts of them
```

| File                                | Role                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `lexer.ts`                          | source text to tokens                                                           |
| `float.ts`                          | float literals to their exact bit patterns                                      |
| `parser.ts`                         | tokens to AST (`ast.ts`), recursive descent                                     |
| `awaits.ts`                         | `async` functions rewritten to have no `await`                                  |
| `keeps.ts`                          | which closures may be left when a function has ended                            |
| `check.ts`                          | name resolution, type inference, traits, exhaustiveness                         |
| `emit.ts`                           | checked AST to WAT: monomorphization, closure lifting                           |
| `runtime.ts`                        | hand-written WAT prelude: `print`, hex floats                                   |
| `core.tsugi`                        | runtime in tsugi: standard traits, floats and text                              |
| `bigint.tsugi`, `bigint_js.tsugi`   | more of `core`: `BigInt` by tsugi itself, or with `--js` by a JavaScript engine |
| `promise.tsugi`, `promise_js.tsugi` | more of `core`: `Promise` likewise                                              |
| `assemble.ts`                       | WAT to wasm by watr, with one mistake of its put right                          |
| `compile.ts`                        | module loading, the pipeline                                                    |
| `compiler_test.ts`                  | compares the compiler in `../compiler` with stage0, on every source here        |
| `agree.ts`                          | how it compares one; `agree_child.ts` is a process that compares some           |
| `shard.ts`                          | which of the tests a run takes, when several share them                         |

`tsugi0 run` runs what it compiled with the host in
[`../host`](../host/README.md). The standard library and the golden tests are
here too: `core.tsugi` and `tests/`, which the compiler in
[`../compiler`](../compiler/README.md) is given and held to as well.
[stage0.md](../documents/stage0.md) is the whole account of the inside.
