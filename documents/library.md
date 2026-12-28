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

Such a module takes numbers and `Bool`s. With `--js` more crosses, `Text` for
one, and a JavaScript file is written that opens the module:

```ts
// greet.tsugi
export let greet(name:Text):Text { `hello, ${name}` }
```

```bash
bin/tsugi build --lib --js greet.tsugi # greet.wasm, greet.js and greet.d.ts
```

```js
import { greet } from "./greet.js";
greet("Dan"); // "hello, Dan"
```

The first half of this page is of both. What only `--js` has is
[further down](#with---js).

## What is given out

- Each function that the main file declares with `export let`, by its name,
  which may be in [any script](names.md).
- A function that a variable holds, `export let half = { (x:F64):F64 in x / 2.0
  }`, just as one that is declared. With `--js` a variable that holds something
  else is given out too, as [its value](#values).
- Not a type, nor the functions of one, which other files of tsugi can still use
  of it; and nothing that another file exports.
- A `var` is an error, as JavaScript would not see it change: export a function
  that gives what it holds.
- A library has at least one of them to give out, or it is an error.
- `memory`, `_error`, `_initialize`, `_start` and `asyncCall` are names of the
  module's own, and nothing of a library's is called so. Nor is it called
  `then`: JavaScript takes whatever has one for a Promise, and `import()` would
  wait for it without end.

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

Without `--js`:

| tsugi                          | JavaScript                                 |
| ------------------------------ | ------------------------------------------ |
| `F64`, `F32`                   | a number                                   |
| `I8` to `I32`, `U8` to `U32`   | a number, which is a whole one             |
| `I64`                          | a BigInt                                   |
| `U64`                          | a BigInt, which WebAssembly gives a sign   |
| `Bool`                         | `true` or `false` given, 1 or 0 given back |
| `()`, given back               | `undefined`                                |

Anything else is an error where the function is declared, and is not left out in
silence: an array, a struct, an Optional, a closure; type parameters; and a
variadic or a `var` parameter. So are a `Text`, a `Bytes`, a `BigInt`, a
`JSValue` and a `Promise`, which [cross with `--js`](#what-crosses-with---js).

- An `I64` is `42n` and not `42`. Where the numbers are small, `I32` is easier
  on JavaScript.
- A `U64` above `I64::max` comes out below zero. `BigInt.asUintN(64, x)` is the
  number it was.
- A number that is not of its type, `256` or `1.5` where a `U8` is taken, or
  nothing at all, is a mistake like those below. An `F64` that is not given is
  `NaN`.
- Of a BigInt too large for 64 bits WebAssembly takes the lowest 64, before the
  library sees it: `2n ** 64n` is 0. With `--js` it is a mistake.
- JavaScript gives every argument, in order: [default values](Function.md) are
  only [for `--js`](#default-values).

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

What goes wrong at the top of a file, before there is a library to ask, is the
`RuntimeError` alone; with `--js` its message is told as well.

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

It takes a library that prints nothing as well. With `--js` none of this is
needed.

## With `--js`

`tsugi build --lib --js shapes.tsugi` writes three files, which stay together:

| File          | Is                                                       |
| ------------- | -------------------------------------------------------- |
| `shapes.wasm` | the module                                               |
| `shapes.js`   | what JavaScript imports: it opens `shapes.wasm` beside it |
| `shapes.d.ts` | the types of its functions, for TypeScript and editors   |

- A page, Deno, Node and Bun import `shapes.js` as it is, with nothing of
  tsugi's installed. Deno has to be allowed to read or to fetch the module. Node
  takes a `.js` file as a module where `package.json` has `"type": "module"`.
- `import` waits until the module is open and the top of the files has run, also
  when that `await`s. If it goes wrong, the `import` is rejected with an `Error`
  that says [what and where](#mistakes-with---js).
- `shapes.js` has only what the library asks for: under a kilobyte for `area`
  alone, and three or four with `Text`s.
- Each function is given out by its name, `delete` and `名前` as well:
  `import { delete as remove } from "./shapes.js"`.
- A `shapes.js` or `shapes.d.ts` that is there already and was not made by tsugi
  is left alone, and the build is an error.
- A name after the file is that of all three, with an ending or without: `tsugi
  build --lib --js shapes.tsugi out/area.js` writes `out/area.wasm`,
  `out/area.js` and `out/area.d.ts`.

### What crosses with `--js`

| tsugi                          | JavaScript                   | In `shapes.d.ts` |
| ------------------------------ | ---------------------------- | ---------------- |
| `F64`, `F32`                   | a number                     | `number`         |
| `I8` to `I32`, `U8` to `U32`   | a number, a whole one        | `number`         |
| `I64`, `U64`                   | a BigInt                     | `bigint`         |
| `BigInt`                       | a BigInt                     | `bigint`         |
| `Bool`                         | `true` or `false`            | `boolean`        |
| `Text`                         | a string                     | `string`         |
| `Bytes`                        | a `Uint8Array`               | `Uint8Array`     |
| [`JSValue`](JavaScript.md#jsvalue) | any value                | `unknown`        |
| `()`, given back               | `undefined`                  | `void`           |
| `Promise<T>`, given back       | a Promise of any of these    | `Promise<...>`   |

It is what crosses [to a JavaScript module](JavaScript.md#what-crosses), the
other way round. A `U64` above `I64::max` is itself here, and a `Bool` is one.

- A `Text` and a `Bytes` are copied each way, and a lone surrogate in a string
  is U+FFFD.
- What is given is held to its type: `greet(5)` is a `TypeError`, "JavaScript
  gave 5 where a Text was declared", and so are `256` for a `U8`, `42` for an
  `I64`, `2n ** 64n` for a `U64`, and `"2"` or `2n` for an `F64`.
- What JavaScript has for the rest, an object or an Array, goes in as a
  `JSValue`.

### Default values

A parameter with a default value may be left out, or be `undefined`, as in
JavaScript, and `shapes.d.ts` says so:

```ts
export let pow(x:F64, by:F64 = 2.0):F64 { x ** by }
```

```js
pow(3); // 9
pow(3, 3); // 27
pow(3, undefined); // 9
```

```ts
export function pow(x: number, by?: number): number;
```

It may use the parameters before it, as anywhere: `h:F64 = w`.

### Values

`export let` of a value gives out that value, of any of the types above:

```ts
export let pi = 3.14
export let name = "shapes"
```

```js
import { name, pi } from "./shapes.js";
pi; // 3.14
```

It is worked out once, when the library is opened. A `Promise` is one there too,
and what the top of the file `await`s for has come by then.

### Waiting

An `async` function gives a Promise, and so does any that gives a `Promise<T>`:

```ts
export async let slowly(name:Text):Text {
  await sleep(0.5)
  name.uppercased()
}
```

```js
await slowly("dan"); // "DAN"
```

Several may be under way at once. One that goes wrong, at once or after an
`await`, rejects the Promise that it gave, and the others go on.

### Mistakes with `--js`

What stops a function is an `Error` whose message says what and where, and the
library can be called again:

```js
try {
  prime(9);
} catch (e) {
  e.message; // primes.tsugi line 2: index out of range
}
```

- A `TypeError` is JavaScript's own, of an argument that is not of its type.
- Calls nested too deeply are the engine's `RangeError`.
- What a JavaScript module that the library uses throws comes out as it was
  thrown.
- `exit(3)` ends the call and not the page: `the library ended with the status
  3`.

### What it sees of the world

- `say` writes to `console.log` and `eprint` to `console.error`, a line at a
  time.
- The time, `Random`, `sleep` and
  [`fetch`](Promise.md#in-a-javascript-engine---js-and-fetch) are the engine's.
- There are no files, no arguments and no standard input: `readFile` and
  `File::open` give an `.err`, and `args()` is empty. Give a function the
  `Bytes` instead.
- A [`Buffer`](Buffer.md) works, in the memory of the library, and lasts from
  one call to the next. It does not cross to JavaScript.
- It may use [JavaScript modules](JavaScript.md), which `shapes.js` then imports
  from where they are, also if it was built into another directory: built as
  `out/shapes.js`, it imports `../clock.js` where `shapes.tsugi` uses
  `./clock.js`.

[`examples/mandelbrot`](../examples/README.md) is a library with a page that
calls it.

## The engine

A library uses the garbage collector of WebAssembly where the program would, so
the engine has to know it, as that of a program has: see
[the host](../host/README.md).
