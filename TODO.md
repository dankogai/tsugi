# TODO

What tsugi does not have yet: the future, as [Dialogue.md](Dialogue.md) is
the past. Nothing here is scheduled; the order within each section is rough
priority.

## The compiler in tsugi

Self-hosting is the first real milestone, and the compiler in `compiler/`
is whole: the lexer, the parser, the loading of modules, the checker, the
emitter, the runtime prelude and an assembler. It makes the same wasm module
as stage0 of every program, and of its own source the module it runs from.

It runs under wasmtime, from a module kept in `bootstrap/`, and passes the
golden tests there. What is left before stage0 can go:

- **Moving house.** `core.tsugi`, the runtime prelude and the golden tests
  live in `stage0/`, and the files made from them are made by a Deno
  script. They move to the compiler, and the comparisons with stage0 end.

## Language

- The compiler itself still stops at the first error with `exit`, where it
  could hand a `Result` up to `main`.
- More of sequences: a lazy `flatMap`.
- More of `Range`: ends that are not integers, and assigning to a slice.
- More of `JSON` and `SION`: several items one after another in
  MessagePack and CBOR, and CBOR's keys in its fixed order; and
  several documents in one text of YAML, and its comments kept.
- More of `Date`: the machine's own time zone, which WASI does not
  tell; text other than ISO 8601, by a pattern; and a date made from,
  and written as, a week or a day of the year.
- More of subscripts: more than one value between the brackets,
  `grid[x, y]`; two that take the same type with different arguments,
  `[I64]` and `[Bytes]`; a type's own beside one its trait gives for
  the same type, when the two are written differently, `[I64]` and
  `[Int64]`; and one for a range of a type's own, to assign to a slice.
- `Type.name` on a function type and on `T??`, which can now be asked
  only by way of a `typealias` or a type parameter; and more to ask of a
  type than its name.
- `Hashable` for structs and unions without writing it out.
- `FloatingPoint` asking for `isNaN`, `isInfinite`, `isFinite` and
  `isZero`, so that generic code has them: a type of a program's own
  that implements it would have to add them, so not before 0.4.0.
- More of [`Any`](documents/Any.md): `==` and a hash of two that hold
  `Equatable` and `Hashable` values, so that one can be compared and be a
  key, which wants trait values.
- A `recursive typealias` with type parameters, `[L<T>]`, and one that is
  an optional, a link or a function where it names itself.
- A default for a parameter whose type has a trait's own parameter in
  it, and arguments by name for a variadic function.
- Deriving `Equatable`, `Comparable` and `Printable` for structs and
  unions.
- More of traits: a trait that refines a trait with type parameters,
  bounds on a trait's parameters, functions of the type in an extension
  of a trait, one `extend` for several traits, and two traits that ask
  one type for the same name in different ways.
- More of extensions: `array(n, f)` and `bytes(xs)` as functions of their
  types, an extension for one instance of a generic
  type (`Array<Bytes>`).
- Trait values, where the extension is chosen at run time.
- More of `Text`: a literal for a `Character`, and a way of keeping where a
  character is, so that `s[n]` need not walk.
- Struct patterns in `match`.
- Full exhaustiveness checking. Nested patterns currently need a catch-all
  arm.
- Knowing that `while true { ... }` never falls through, so a function ending
  in one needs no dummy result.
- More of [JavaScript modules](documents/JavaScript.md): `T?` for what
  may be `null` or `undefined`; a `Result` for a function that throws or
  a Promise that is rejected, which now end the program; a function of
  tsugi's handed to JavaScript to call back; an array, as an Array or a
  typed one; a value that a module exports and is no function; a module
  by its URL or by a name such as `node:fs`; and a way to keep the
  JavaScript with the `.wasm`.
- For modules by URL: a way to take a module anew without editing
  `tsugi.lock` by hand, fetching in the browser's host, a URL with `?` or
  `%` in it, and a `fetch` for the Worlds of evaluated code.
- More for files beside `makeDirectory`: listing a directory, removing a
  file, and asking what a path is.
- A path from `/` in `use`, and a path with other characters in it.

## Promise

- More of [`fetch`](documents/Promise.md): the headers of the answer,
  and a body that comes in parts.
- `fetch`, and more that waits, without a JavaScript engine: under
  wasmtime only `sleep` does, by WASI's `poll_oneoff`. Reading standard
  input and files without holding everything else up.
- A Promise that can be given up, and a time limit that does more than
  race a `sleep`.
- In a function of a type, a choice written `.name(x)` before an `await`
  in the same expression is taken for a function of the type, and wants
  its union's name.
- A `var` parameter of an `async` function, as far as its first `await`.

## eval

- Speed: evaluated code runs several hundred times slower than compiled,
  and a first `eval` takes about a fifth of a second, to read and check
  the standard library. Run by `wasmtime run` alone, without the larger heap
  that `bin/tsugi run` gives it, it takes over three times as long.

## Numbers

- Comparing a complex number with a float directly, `z == 1.0`, as
  arithmetic already does.
- An operation on small [`BigInt`](documents/BigInt.md)s built with `--js`
  that is not a call to the host each: they take some twice the engine's
  own time.
- A `BigInt` as a pattern of `match` and as the end of a range; and a
  quotient and decimal text of very large ones in less than the square
  of their size.
- A fast path for reading and printing floats. Both are exact but do long
  arithmetic every time.
- More of the [vectors](documents/Vector.md): converting one shape to
  another, lane by lane and bit for bit; comparing lane by lane into a
  mask, and choosing by one; the functions of the floats, `sqrt`, `abs`,
  `min` and the rest; unsigned lanes; loading and storing them in
  `Bytes`; and `*` of `Int64`s in a few instructions rather than lane
  by lane, as it is of the smaller ones, though none holds their
  products whole.

## Hosts

- `bin/tsugi-js` with a way to say which servers a program may reach
  under Deno, which now asks at each.
- A page that runs a program in a worker, so that one that runs long
  does not hold the page, and shows what it prints as it prints it; and
  standard input that waits for the reader.

## Sys

- [`Sys`](documents/Sys.md) and `typenameOf` in the World of `eval`,
  which has neither: its interpreter would need what the compiler calls
  for them, and stage0 builds it.
- The environment and the names of directories as Bytes, beside the
  Texts, `Sys::envBytes(name)`, for those that are not UTF-8 and are now
  left out.

## Tooling

- More than one error per compilation.
- At which line calls nest too deeply: the host stops the program, and what
  it says names no line of it.
- A formatter.
- More for an editor than colors: the
  [VS Code extension](editors/vscode/README.md) knows the words and not the
  program. Errors as they are typed, the type under the cursor and going
  to a definition want the compiler as a language server. And the colors
  for tsugi in a Markdown file, and in editors other than VS Code.
- `bin/tsugi run` without a file between: wasmtime's command takes a
  module from a file, so one is written and removed. `--js` already runs
  from memory.
