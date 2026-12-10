# JavaScript modules and `JSValue`

A program built for a JavaScript engine, with `--js`, can call the
functions of JavaScript modules. JavaScript says nothing of types, so the
file that uses a function says what type it has:

```js
// clock.js
export const now = () => Date.now() / 1000;
export const label = (seconds) => new Date(seconds * 1000).toISOString();
export const later = (seconds) =>
  new Promise((done) => setTimeout(() => done("done"), seconds * 1000));
```

```
use {
  now():Float64,
  label(seconds:Float64):String as stamp,
  later(seconds:Float64):Promise<String>,
} from './clock.js'

async let main() {
  say(stamp(0.0))
  say(stamp(seconds: now()).count)
  say(await later(0.01))
}
```

```bash
bin/tsugi run --js main.tsugi
```

```text
1970-01-01T00:00:00.000Z
24
done
```

It is the [`use` with braces](module.md#names-used-bare) of a tsugi module, with
each name followed by its parameters and what it gives, as a function is
declared. The examples here are not run when the documents are checked,
since they need a JavaScript engine and a file of JavaScript.

## Using a function

- `use { name(param:Type, ...):Type } from './file.js'` makes the function
  that the module exports as `name` the file's own, to call by that name.
  Without `:Type` it gives nothing, and what JavaScript returns is dropped.
- `name(...) as other` uses it under another name. One function may be used
  under several, each with a type of its own: `describe(x:Float64):String`
  and `describe(s:String):String as ofString`.
- It is a function like any other: called with arguments in order or by
  name, `stamp(seconds: 0.0)`, and a value, `xs.map(twice)`.
- It is the file's own and not exported. Another file that wants it uses
  it too, or calls a tsugi function that the first one exports.
- A name that is used so cannot also be declared in the file, and is not a
  built-in function's.
- A function has no type parameters, no default values, no variadic
  parameter and no `var` parameter, and its name begins in lower case.
- The path is written as a module's is: it begins with `./` or `../`, from
  the file that says `use`, and names the file whole. It ends in `.js` or
  `.mjs`, which is what says that the module is JavaScript. A URL is not
  taken yet.
- `use name from './file.js'`, the module whole, is an error: there is
  nothing to know it by.
- Without `--js` it is an error to use one: `a program that uses a
  JavaScript module is built with --js`. So is using one in what a
  [World](World.md) evaluates, which the program runs itself.

## What crosses

A parameter is one of these, and so is what a function gives.

| tsugi                              | JavaScript                         |
| ---------------------------------- | ---------------------------------- |
| `Float64`, `Float32`               | a number                           |
| `Int64`, `UInt64`                  | a BigInt, as WebAssembly has it    |
| `Int8` to `Int32`, `UInt8` to `UInt32` | a number, which is a whole one |
| `BigInt`                           | a BigInt                           |
| `Bool`                             | `true` or `false`                  |
| `String`                           | a string                           |
| `Bytes`                            | a `Uint8Array`                     |
| `JSValue`                          | any value                          |

A function may also give a `Promise<T>` of any of them, or a
`Promise<Unit>`, or nothing. Nothing else crosses: not an array, an
Optional, a tuple, a struct, nor a function.

- An `Int64` is a BigInt on the other side, `42n` and not `42`. A count or
  an index that JavaScript has as a number is declared `Int32`, or
  `Float64`, and converted in tsugi: `I64(count(s))`.
- A `String` and a `Bytes` are copied each way. A string of JavaScript's is
  UTF-16 and a `String` is UTF-8, of the same characters; a lone surrogate
  comes back as U+FFFD.
- What comes back is held to its type. A number where a `String` was
  declared, a fraction or a number out of range where an `Int32` was, a
  number where an `Int64` was: each is a `TypeError` of the engine's,
  which ends the program. A `Float64` alone is whatever JavaScript makes a
  number of what it was given.

## `JSValue`

A `JSValue` is a value of JavaScript's, whatever it is: an object, a
function, a number, `null`, `undefined`. tsugi does not look inside it.
It is held, in a variable, a field or an array, and handed back.

```js
// dates.js
export const epoch = () => new Date(0);
export const year = (date) => date.getUTCFullYear();
export const same = (x) => x;
```

```
use {
  epoch():JSValue,
  year(date:JSValue):Int32,
  same(x:JSValue):Float64 as number,
} from './dates.js'

let main() {
  let d = epoch()
  say(year(d))      // 1970
  say(d.kind)       // object
  say(d === d)      // true
  say(d === epoch()) // false
}
```

- `say(v)` and `v.text()` are what JavaScript's `String(v)` is.
- `v.kind` is what `typeof v` is, a `String`, but `null` for null.
- `a === b` is what `Object.is(a, b)` is. There is no `==`.
- What a value is made of is JavaScript's to say, so a function of
  JavaScript's is how to ask: `same` above, the function that gives what it
  was given, is under the type `(JSValue):Float64` the number that a value
  is, and a `TypeError` if it is none.

## A Promise

A function declared to give a `Promise<T>` gives [a Promise](Promise.md) of
tsugi's, to `await` or to keep. JavaScript's function may give a Promise of
its own, as an `async` one does, or a value that is none, which is what the
Promise comes to at once.

- What it comes to is held to `T`, as what a function gives is.
- A Promise that is rejected ends the program with what it was rejected
  with, as a function that throws does: tsugi's Promise has no rejection.

## Where the module is

A JavaScript module is not part of the program's `.wasm`. The program
names it by its path from the main file, `./lib/clock.js`, and the host
loads it when the program starts, before any of it runs: `host.load` of
[the host](../host/README.md).

- `bin/tsugi run --js main.tsugi` and `bin/tsugi-js main.wasm` look from
  where that file is. So a module built with `bin/tsugi build --js` runs
  from beside its source, or from wherever its JavaScript files are at the
  same paths from it.
- A tsugi module in another directory writes the path from its own file,
  and the program knows the JavaScript module by its path from the main
  one, as it knows a tsugi module.
- A module that is not there, or has no function of the name used, is an
  error before the program starts: ``main.wasm: `./clock.js` has no
  function `now` ``.
- The page of [`host/index.html`](../host/index.html) loads one by its path
  from the page.
- Under wasmtime there is no JavaScript, and such a program does not
  start.
