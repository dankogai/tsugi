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
- Properties with a getter and a setter, as in Swift, read and assigned
  like fields: `x.count` is the first property, and is built in.
- More of `JSON` and `SION`: several items one after another in
  MessagePack and CBOR, and CBOR's keys in its fixed order; values from
  what is written in the program, `let j:JSON = ["a": 1]`; walking one
  as a sequence; and keys sorted on the way out.
- More of `Date`: the machine's own time zone, which WASI does not
  tell; text other than ISO 8601, by a pattern; and the week and the
  day of the year.
- More of `Duration`: `sleep` and the timers taking one, and its parts,
  the hours and the minutes left over, apart from its text.
- More of subscripts: more than one value between the brackets,
  `grid[x, y]`; two that take the same type with different arguments,
  `[I64]` and `[Bytes]`; one that a trait asks for; and one for a range
  of a type's own, to assign to a slice.
- `Type.name` on a function type and on `T??`, which can now be asked
  only by way of a `typealias` or a type parameter; and more to ask of a
  type than its name.
- More on arrays: inserting and removing in the middle, searching; and
  `sorted()` without `by:` for elements that are `Comparable`.
- `Hashable` for `Float64`, `Option`, sets, structs and unions without
  writing it out.
- A default for a parameter whose type has a trait's own parameter in
  it, and arguments by name for a variadic function.
- Deriving `Equatable`, `Comparable` and `Printable` for structs and
  unions.
- More of traits: generic functions inside a trait, a trait that refines
  a trait with type parameters, bounds on a trait's parameters, functions
  of the type in an extension of a trait, one `extend` for several traits,
  two traits that ask one type for the same name, and an extension for a
  trait that the type's own functions already satisfy.
- More of extensions: `array(n, f)` and `bytes(xs)` as functions of their
  types, an extension for one instance of a generic
  type (`Array<Bytes>`).
- Trait values, where the extension is chosen at run time.
- More of `String`: searching, splitting, a
  literal for a `Character`, String literals as patterns, and a way of
  keeping where a character is, so that `s[n]` need not walk.
- Struct patterns in `match`, and `while let`.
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
  and a first `eval` takes about forty milliseconds, to read the
  standard library.

## Numbers

- `parse` for the integer types other than `Int64`; a literal for one
  `Byte`; `plus` and the rest on the number types, so that one trait can
  add numbers and complex numbers alike.
- Comparing a complex number with a float directly, `z == 1.0`, as
  arithmetic already does; and `Complex<F>` made of an integer literal.
- `%` on `Float64` and `Float32`.
- An operation on small [`BigInt`](documents/BigInt.md)s built with `--js`
  that is not a call to the host each: they take some twice the engine's
  own time.
- A `BigInt` as a pattern of `match` and as the end of a range; and a
  quotient and decimal text of very large ones in less than the square
  of their size.
- Printing the shortest decimal that reads back: `0.1` rather than
  `0.10000000000000001`.
- A fast path for reading and printing floats. Both are exact but do long
  arithmetic every time.

## Hosts

- `bin/tsugi-js` with a way to say which servers a program may reach
  under Deno, which now asks at each.
- A page that runs a program in a worker, so that one that runs long
  does not hold the page, and shows what it prints as it prints it; and
  standard input that waits for the reader.

## Tooling

- More than one error per compilation.
- A formatter.
- More for an editor than colors: the
  [VS Code extension](editors/vscode/README.md) knows the words and not the
  program. Errors as they are typed, the type under the cursor and going
  to a definition want the compiler as a language server. And the colors
  for tsugi in a Markdown file, and in editors other than VS Code.
- `bin/tsugi run` without a file between: wasmtime's command takes a
  module from a file, so one is written and removed. `--js` already runs
  from memory.
