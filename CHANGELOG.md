# Changelog

What changed in each release of tsugi, the newest first. Versions are as
[Semantic Versioning](https://semver.org) has them. Before 1.0.0 a release
that raises the middle number, as 0.2.0 would, may change the language so
that a program has to be changed too; this file will say how.

## 0.1.2, not released yet

No program has to be changed.

### Added

- What an optional holds is changed where it is, by `!` and by `?.`:
  `a!.push(3)`, `a?.n = 1`, `a! = v`, `m[k]! += 1`, `f(var a!)`. Each was an
  error.
- `modules/rational.tsugi`: `Rational<I>`, a fraction of any integer type,
  which `n.over(d)` makes, and `BigRat`, that of `BigInt`, which is a
  `FloatingPoint`.
- `modules/bignum.tsugi`: `BigFloat`, floating-point numbers of any precision,
  with every function that a `Float64` has.
- `modules/prime.tsugi`: `n.isPrime`, `n.nextPrime` and `n.prevPrime` of every
  integer type, and its primes in order, `I64::primes`.
- A page for each module in `modules/`: `rational.md`, `bignum.md`, `prime.md`,
  `csv.md` and `semanticVersion.md`.
- A `BigInt` beside a value of a type whose `fromReal` takes one is made one
  of it in arithmetic, `x + n`; and so is `0.5` beside a type whose `fromReal`
  takes integers, by its `fromFloatLiteral`.

### Fixed

- A property of a generic type is reached by an alias that has its arguments:
  `Z::origin` after `typealias Z = Complex<F64>`. It was an error that asked
  for a type annotation.
- `.n << .k` in an `extend` is a shift of a `BigInt` where the field `n` is
  one, and so are `.n & .m` and the others. It was taken for one of `Int64`s.
- `for x in Type::name` walks a variable of a type that is a `Lazy`, or any
  other sequence but an array. It was an error, an unknown variable `name`.
- In an `async` function nothing after `a?.f(await b)` was run if `a` was
  `nil`, where that is a statement of its own.

## 0.1.1, 2026-12-16

No program has to be changed, unless it relied on the first that is fixed.

### Added

- `a?.b`, which asks for more of an optional if it holds a value and is `nil`
  if not, for a whole row of them: `a?.b.c()?.d`, `a?[i]`, `f?(x)`.
- `a!`, the value that an optional holds. A `nil` there stops the program, and
  says at which line.
- `fetch` takes a `Text` as well as `Bytes`, for its URL and for all else that
  it is given: `fetch("https://...", method: "POST", body: JSON::stringify(v))`.

### Fixed

- **What was kept of a value could change after.** A function that changes
  `self` and first keeps it, or hands it to a function that does, kept the very
  array, map or struct that it went on to change, and not what it was then.
  `xs.addAll(xs)` could add what it had just added, and `f(xs, xs.pop())` gave
  `f` an `xs` with the last element gone. The same was so in `eval`.
- **Filling a map or a set took time by the square of its size**, as every new
  key copied all of it. So did changing an array, a map or a struct at the top
  level, or in a closure's variable, after giving it to a function. A map of
  20,000 keys that took three seconds now takes a few thousandths of one.
- **A first `eval` takes a fifth of a second and not two.** `tsugi run` begins a
  program with a heap of 256 MiB, which helps any that makes much; one that
  makes little takes no more memory than before.
- Calls that nest too deeply end in those words, and not only in a list of
  addresses.
- A file that begins with a byte order mark is read like any other.

### Clearer errors

- The words of other languages are answered with tsugi's: `func`, `class`,
  `interface`, `const`, `elif`, `switch`, `foreach`, `and`, `or`, `not`
  and some more, and `/* ... */`.
- `"x is " ++ 3` speaks of `++`, and no longer of a function `concat` that the
  program does not name; and so do the other operators that are functions.

## 0.1.0, 2026-12-16

The first release. tsugi is a statically typed, garbage-collected language
with unions and pattern matching, compiled to WebAssembly. Its compiler is
written in tsugi and builds itself.

To try it with nothing installed, go to <https://tsugi-lang.github.io>: the
tour there, and the notebook, run in the browser. To install it, see
[the README](README.md#using-it).

### The language

- **Types are stated or inferred**: `struct`, `union`, `enum`, tuples,
  `T?` for what may be missing, and `Result` with `try` for what may fail.
  Nothing can be `nil` unless its type says so.
- **Arrays, maps, sets and structs are values**, copied only when one is
  changed. What is meant to be shared is held through a link, `T^`.
- **Generics and traits**, compiled for each type they are used at.
  Extensions give functions, operators, properties and subscripts to any
  type, the built-in ones too.
- **Integer arithmetic that does not fit traps**, and says the file and the
  line. `&+` and the like wrap around instead.
- **`async` and `await`**, at the top of a file too.
- **Modules** by name, by path, or by URL, which `tsugi.lock` pins.
- **`eval`**, in a `World` that checks what it is given and hands back an
  error rather than ending the program.

[features](documents/features.md) has all of it, a line or a few each.

### The standard library

- **Numbers**: integers of 8 to 64 bits, `Float64` and `Float32`, `BigInt`,
  `Complex`, and vectors of 128 bits.
- **`Text`**, whose characters are grapheme clusters, with the Unicode
  Character Database; and `Bytes`.
- **`RegExp`**, in the syntax of PCRE.
- **Data**: `JSON`, and `SION`, which reads and writes YAML, TOML, property
  lists, MessagePack and CBOR too.
- **The rest**: `Array`, `Map`, `Set`, `Range`, `Date`, `Duration`,
  `Random`, `Promise` and `Sys`.

Two modules come beside it, to `use` by path or by URL:
[`CSV` and `SemanticVersion`](modules/README.md).

### Where it runs

- **[wasmtime](https://wasmtime.dev) 47 or later**, with nothing else
  installed. The tests run with 51.0.0, on macOS and on Linux.
- **Deno, Node, Bun or a browser**, by the [host](host/README.md) for them.
  A program built with `--js` has the engine's own `BigInt` and `Promise`,
  has `fetch`, and can call the functions of JavaScript modules.

`bin/tsugi` is a shell script, and tsugi has not been tried on Windows.
[An extension](editors/vscode/README.md) colors tsugi in Visual Studio Code.

### Known limits

- The compiler stops at the first error.
- A `match` with nested patterns needs a catch-all arm, even where its
  arms cover every case.
- Evaluated code runs several hundred times slower than compiled.
- Under wasmtime, `sleep` is all that a program can wait for without
  holding everything else up, and there is no `fetch`.
- There is no formatter and no language server.

[TODO.md](TODO.md) has what tsugi does not have yet, in full.
