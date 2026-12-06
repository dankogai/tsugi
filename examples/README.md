# Examples

Whole programs in tsugi, each with what it prints beside it in `NAME.out`.

| Program                      | Is                                                    |
| ---------------------------- | ----------------------------------------------------- |
| [quine.tsugi](quine.tsugi)   | a program that prints its own source                  |
| [lambda.tsugi](lambda.tsugi) | the untyped lambda calculus: a reader, normal-order reduction, Church numerals and a factorial by way of the Y combinator |
| [ski.tsugi](ski.tsugi)       | the SKI combinator calculus: a reducer, and lambda terms compiled to combinators by bracket abstraction |

## Running one

With stage0, from the [`stage0`](../stage0) folder:

```sh
deno task tsugi0 run ../examples/lambda.tsugi
```

With the compiler written in tsugi, from the root of the repository:

```sh
bin/tsugi build examples/lambda.tsugi lambda.wasm
wasmtime run lambda.wasm
```

The quine can be checked against itself:

```sh
bin/tsugi build examples/quine.tsugi quine.wasm
wasmtime run quine.wasm | cmp - examples/quine.tsugi
```

## Tests

Every example is also a test. `deno task test` in `stage0` and
`sh bootstrap/test.sh` at the root compile and run each `NAME.tsugi` here
and compare what it prints with `NAME.out`, so an example that stops
working stops the build. To add one, write `NAME.tsugi` and save its output:

```sh
deno task tsugi0 run ../examples/NAME.tsugi > ../examples/NAME.out
```
