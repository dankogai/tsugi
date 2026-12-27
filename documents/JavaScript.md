# JavaScript modules, `JSValue` and `JSWorld`

A program built for a JavaScript engine, with `--js`, can call the
functions of JavaScript modules, and [evaluate
JavaScript](#evaluating-javascript) as it runs. JavaScript says nothing of
types, so the file that uses a function says what type it has:

```js
// clock.js
export const now = () => Date.now() / 1000;
export const label = (seconds) => new Date(seconds * 1000).toISOString();
export const later = (seconds) =>
  new Promise((done) => setTimeout(() => done("done"), seconds * 1000));
```

```ts
use {
  now():Float64,
  label(seconds:Float64):Text as stamp,
  later(seconds:Float64):Promise<Text>,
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

The other way round, functions of tsugi's that JavaScript calls, is a
[library](library.md).

## Using a function

- `use { name(param:Type, ...):Type } from './file.js'` makes the function
  that the module exports as `name` the file's own, to call by that name.
  Without `:Type` it gives nothing, and what JavaScript returns is dropped.
- `name(...) as other` uses it under another name. One function may be used
  under several, each with a type of its own: `describe(x:Float64):Text`
  and `describe(s:Text):Text as ofString`.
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
| `Int64`, `UInt64`                  | a BigInt                           |
| `Int8` to `Int32`, `UInt8` to `UInt32` | a number, which is a whole one |
| `BigInt`                           | a BigInt                           |
| `Bool`                             | `true` or `false`                  |
| `Text`                             | a string                           |
| `Bytes`                            | a `Uint8Array`                     |
| `JSValue`                          | any value                          |

A function may also give a `Promise<T>` of any of them, or a
`Promise<()>`, or nothing. Nothing else crosses: not an array, an
Optional, a tuple, a struct, nor a function.

- An `Int64` is a BigInt on the other side, `42n` and not `42`. A count or
  an index that JavaScript has as a number is declared `Int32`, or
  `Float64`, and converted in tsugi: `I64(count(s))`.
- A `Text` and a `Bytes` are copied each way. A string of JavaScript's is
  UTF-16 and a `Text` is UTF-8, of the same code points; a lone surrogate
  comes back as U+FFFD.
- What comes back is held to its type. A number where a `Text` was declared, a
  fraction or a number out of range where an `Int32` was, a number or a BigInt
  out of range, `2n ** 64n`, where an `Int64` was: each is a `TypeError`, which
  ends the program. A `Float64` alone is whatever JavaScript makes a number of
  what it was given.

## `JSValue`

A `JSValue` is a value of JavaScript's, whatever it is: an object, a
function, a number, `null`, `undefined`. It is held, in a variable, a field
or an array, and handed back.

```js
// dates.js
export const epoch = () => new Date(0);
export const year = (date) => date.getUTCFullYear();
export const same = (x) => x;
```

```ts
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

| Written               | Type                    | Is                                          |
| --------------------- | ----------------------- | ------------------------------------------- |
| `JSValue(x)`          | `JSValue`               | `x`, a `F64`, `Bool`, `Text`, `Bytes` or `BigInt`, as it [crosses](#what-crosses) |
| `v.number`            | `F64?`                  | the number that `v` is, if it is one        |
| `v.bool`              | `Bool?`                 | the truth that it is                        |
| `v.text`              | `Text?`                 | the string that it is                       |
| `v.bigInt`            | `BigInt?`               | the BigInt that it is                       |
| `v.bytes`             | `Bytes?`                | the bytes of the `Uint8Array` that it is    |
| `v.call([x, y])`      | `Result<JSValue, Text>` | what the function that `v` is gives of `x` and `y`; `v.call()` gives it nothing |
| `v.promise()`         | `Promise<Result<JSValue, Text>>` | what the Promise that `v` is comes to, [to `await`](#awaiting-one) |
| `v.kind`              | `Text`                  | what `typeof v` is, but `null` for null     |
| `v.toText()`, `say(v)` | `Text`                 | what `String(v)` is                         |
| `a === b`             | `Bool`                  | what `Object.is(a, b)` is; there is no `==` |
| `JSValue::eval(code)` | `Result<JSValue, Text>` | what `code` is, [evaluated by itself](#evaluating-javascript) |

- What is written out where a `JSValue` is wanted is one: `f.call([1, "a"])`
  gives `f` the number `1` and the string `a`, and `3n` is a BigInt. A
  variable is named, `f.call([JSValue(x)])`.
- `JSValue(n)` of an `I64` is an error. It would be a BigInt, as it is
  wherever it crosses, and a number is more often what is meant. So say
  which: `JSValue(F64(n))` or `JSValue(BigInt(n))`. A `1` that is written
  out is a number.
- `v.call` is `.err` with what was thrown, as text, if the function throws
  or `v` is no function. The function has no `this`: for a method, evaluate
  `(o, x) => o.method(x)` and call that.
- What else a value is made of is JavaScript's to say, so a function of
  JavaScript's is how to ask: `year` above, or one that was evaluated.
- An object that `String` cannot make text of, such as
  `Object.create(null)`, is written `an object`.

## Evaluating JavaScript

A `JSWorld` evaluates JavaScript a piece at a time, as a
[`World`](World.md) does tsugi. What one piece declares is there for the
next:

```ts
let main() {
  var js = JSWorld()
  js.eval("let n = 40; const add = (x) => n += x")
  say(js.eval("add(2)"))                  // ok(42)
  say(js.eval("n").map { $0.number })     // ok(some(42.0))
  say(js.eval("nope"))   // err("ReferenceError: nope is not defined")
  if let .ok(add) = js.eval("add") {
    say(add.call([8]))                    // ok(50)
  }
  say(js.eval("n"))                       // ok(50)
}
```

For a piece alone there is `JSValue::eval`, which keeps nothing of it:

```ts
say(JSValue::eval("Math.hypot(3, 4)"))    // ok(5)
```

- Either is a `Result<JSValue, Text>`: `.ok` with the value of the last
  statement, as JavaScript's own `eval` has it, or `.err` with what was
  thrown, as text. A piece that does not parse is an `.err` too. The words
  are the engine's, and differ from one to another.
- A declaration has no value, in JavaScript: `js.eval("var x = 1")` is
  `ok(undefined)`, and `js.eval("var x = 1; x")` is `ok(1)`.
- `var`, `let`, `const`, functions and classes all stay. A name may be
  declared again, also a `let`, and what was made before has the one it had.
- What a piece that throws has declared is gone. What it did before it threw
  is done, such as giving another value to an `n` that was there.
- `eval` changes the `JSWorld`, so that is kept in a `var`. A copy of one is
  the same one: `var other = js` has all that `js` declares later.
- Each piece that declares something is a scope inside that of the one
  before, which the engine looks names up through. A thousand of them in one
  `JSWorld` are not noticed; four thousand take some two seconds, and it
  grows as their square. Pieces that declare nothing, `n += 1`, are free of
  this.
- A piece is not strict, and a `"use strict"` at its beginning does nothing.
  A function that begins with one is strict.
- There is no `await` outside a function. A piece that gives a Promise is
  [waited for in tsugi](#awaiting-one).

**It is no sandbox.** Code that is evaluated can do whatever the engine
lets the program do: `import("node:fs")`, `fetch`, or change `Array.prototype`
for everyone. The globals are the engine's and every `JSWorld` has the same,
so `y = 7` without a `let` is seen in all of them. Evaluate only what you
trust, and hand it values by `call`, not by writing them into the source.

An engine may forbid evaluating, as a page does whose
`Content-Security-Policy` has no `'unsafe-eval'`. Every `eval` is an `.err`
there, and the rest of the program runs. Without `--js` a program that names
`JSWorld` or `JSValue` is an error: `` `JSWorld` needs a JavaScript engine:
build with `--js` ``. What a [`World`](World.md) evaluates has neither,
however the program was built.

### Awaiting one

What is evaluated or called may give a Promise, which is a `JSValue` like any
other. `v.promise()` is a [Promise](Promise.md) of tsugi's for it, of a
`Result<JSValue, Text>`: `.ok` with what it comes to, or `.err` with what it
was rejected with, as text. With `try` a function goes on only while all is
well:

```ts
async let read(url:Text):Result<Text?, Text> {
  let ask = try JSValue::eval("async (url) => (await fetch(url)).text()")
  let asked = try ask.call([JSValue(url)])
  let answer = try await asked.promise()
  .ok(answer.text)
}

async let main() {
  say(await read("data:,hello"))   // ok(some("hello"))
  say(await read("nowhere"))       // err("TypeError: ...")
}
```

- A `v` that is no Promise is what it comes to, as `await` has it in
  JavaScript.
- A Promise that is rejected while nobody has asked for its `promise()` is
  the engine's to deal with: `eval` was `.ok`, and then Deno and Node end
  the program, with status 1, and Bun writes the error and goes on. So ask at
  once, before the program waits for anything else.
- A program that waits for a Promise which never settles does not end as it
  should: Deno and Node stop it with an error, and Bun and a page go on
  waiting.

## A Promise

A function declared to give a `Promise<T>` gives [a Promise](Promise.md) of
tsugi's, to `await` or to keep. JavaScript's function may give a Promise of
its own, as an `async` one does, or a value that is none, which is what the
Promise comes to at once.

- What it comes to is held to `T`, as what a function gives is.
- A Promise that is rejected ends the program with what it was rejected
  with, as a function that throws does: tsugi's Promise has no rejection.
  To have an `.err` instead, declare the function to give a `JSValue`, and
  await [its `promise()`](#awaiting-one).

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
