# Libraries for JavaScript

`tsugi build --lib` makes a library of a file: a WebAssembly module whose
functions JavaScript calls, where `tsugi build` makes a program that runs.

```ts
// shapes.tsugi
export let area(w:F64, h:F64):F64 { w * h }
export let isSquare(w:F64, h:F64):Bool { w == h }
```

```bash
bin/tsugi build --lib shapes.tsugi     # writes shapes.wasm
```

```js
const wasm = await Deno.readFile("shapes.wasm");
const { instance } = await WebAssembly.instantiate(wasm);
instance.exports.area(3, 4); // 12
```

In a page it is `WebAssembly.instantiateStreaming(fetch("shapes.wasm"))`. There
is no JavaScript of tsugi's in between, and nothing to import: the module has
what its functions lead to and no more, and one of a single function like
`area` is some 55 bytes.

## What is given out

- Each function that the main file declares with `export let`, by its name,
  which may be in [any script](names.md).
- Not a type, nor the functions of one, nor a variable, which other files of
  tsugi can still use of it; and nothing that another file exports.
- A library has at least one function to give out, or it is an error.
- `memory`, `_error`, `_initialize`, `_start` and `asyncCall` are names of the
  module's own, and no function of a library's is called so.

`main` is not run. The variables and the statements at the top of the files are,
once, before the first call. A variable keeps its value from one call to the
next:

```ts
var calls = 0
export let count():I32 {
  calls += 1
  I32(calls)
}
```

## What crosses

| tsugi                          | JavaScript                                 |
| ------------------------------ | ------------------------------------------ |
| `F64`, `F32`                   | a number                                   |
| `I8` to `I32`, `U8` to `U32`   | a number, which is a whole one             |
| `I64`                          | a BigInt                                   |
| `U64`                          | a BigInt, which WebAssembly gives a sign   |
| `Bool`                         | `true` or `false` given, 1 or 0 given back |
| `()`, given back               | `undefined`                                |

Anything else is an error where the function is declared, and is not left out in
silence: a `Text`, an array, a struct, an Optional, a closure, a `Promise`; type
parameters; and a variadic or a `var` parameter.

- An `I64` is `42n` and not `42`. Where the numbers are small, `I32` is easier
  on JavaScript.
- A `U64` above `I64::max` comes out below zero. `BigInt.asUintN(64, x)` is the
  number it was.
- A number that is not of its type, `256` or `1.5` where a `U8` is taken, or
  nothing at all, is a mistake like those below. An `F64` that is not given is
  `NaN`.
- JavaScript gives every argument, in order: it does not see
  [default values](Function.md).

## Mistakes

What [stops a program](reference.md#traps), an index out of range or an integer
overflow, ends the call and not the library, which can be called again. What
JavaScript catches is a `WebAssembly.RuntimeError`. What was wrong is in the
memory, from byte 64 on, and `_error` is how many bytes it is:

```js
const { memory, _error, prime } = instance.exports;
try {
  prime(9);
} catch (e) {
  const said = new Uint8Array(memory.buffer, 64, _error.value);
  new TextDecoder().decode(said); // primes.tsugi line 2: index out of range
}
```

A library that cannot go wrong so has no `_error`, and one that writes nothing
in it has no `memory`.

## One that prints

`say`, a file, the time or `Random` take a host. A library that uses one of
them imports what it needs of WASI, and has its variables set by a function
`_initialize`, which is called once before any other. `library` of
[the host](../host/README.md) does both, and makes an `Error` that says what
was wrong of each mistake:

```js
import { library, memoryHost } from "./host/tsugi.js";

const write = (bytes) => console.log(new TextDecoder().decode(bytes));
const { area } = await library(wasm, memoryHost({ write }));
```

It takes a library that prints nothing as well.

## The engine

A library uses the garbage collector of WebAssembly where the program would, so
the engine has to know it, as that of a program has: see
[the host](../host/README.md).
