# Examples

Whole programs in tsugi, each with what it prints beside it in `NAME.out`.

| Program                      | Is                                                    |
| ---------------------------- | ----------------------------------------------------- |
| [quine.tsugi](quine.tsugi)   | a program that prints its own source                  |
| [lambda.tsugi](lambda.tsugi) | the untyped lambda calculus: a reader, normal-order reduction, Church numerals and a factorial by way of the Y combinator |
| [ski.tsugi](ski.tsugi)       | the SKI combinator calculus: a reducer, and lambda terms compiled to combinators by bracket abstraction |
| [bfi.tsugi](bfi.tsugi)       | a Brainf*ck interpreter: `bfi FILE` runs a program, and with no file it runs Hello World |
| [bfc.tsugi](bfc.tsugi)       | a Brainf*ck compiler to WebAssembly: `bfc FILE` writes a WASI module as text, which `wasmtime` runs |
| [vonNeumannInt.tsugi](vonNeumannInt.tsugi) | von Neumann's natural numbers, each the collection of those before it: as a set and as an array, with `recursive typealias` |
| [memoized.tsugi](memoized.tsugi) | functions that remember what they have worked out: Fibonacci's numbers without `var` and with it, and the ways through a grid |
| [return.tsugi](return.tsugi) | functions written twice, with `return` and without it: both are fine |

And one that is no program but a [library](../documents/library.md), with the
page that calls it:

| Library                      | Is                                                    |
| ---------------------------- | ----------------------------------------------------- |
| [mandelbrot](mandelbrot/)    | the Mandelbrot set: [mandelbrot.tsugi](mandelbrot/mandelbrot.tsugi) works out the pixels, and [index.html](mandelbrot/index.html) shows them and goes in at a click |

```sh
bin/tsugi build --lib --js examples/mandelbrot/mandelbrot.tsugi
```

writes `mandelbrot.wasm`, `mandelbrot.js` and `mandelbrot.d.ts` beside it. A
page opened as a file may not import, so serve the repository, with
`python3 -m http.server 8000` for one, and open
`http://localhost:8000/examples/mandelbrot/`.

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

The two Brainf*ck programs take the file to run or compile as an argument,
and a built program sees only the directories its host opens:

```sh
bin/tsugi build examples/bfi.tsugi bfi.wasm
wasmtime run --dir . bfi.wasm program.bf

bin/tsugi build examples/bfc.tsugi bfc.wasm
wasmtime run --dir . bfc.wasm program.bf > program.wat
wasmtime run program.wat
```

## Tests

Every program here is also a test. `deno task test` in `stage0` and
`sh bootstrap/test.sh` at the root compile and run each `NAME.tsugi` here
and compare what it prints with `NAME.out`, so an example that stops
working stops the build. To add one, write `NAME.tsugi` and save its output:

```sh
deno task tsugi0 run ../examples/NAME.tsugi > ../examples/NAME.out
```
