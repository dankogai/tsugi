# Roadmap

What tsugi does not have yet. Nothing here is scheduled; the order within
each section is rough priority.

## The compiler in tsugi

Self-hosting is the first real milestone. The language is ready for it, and
the translation of stage0 has begun in `compiler/`:

- done: the lexer, with float literals read by `F64(text)`; the syntax
  tree and the parser; loading a program's modules; the checker
- next: the emitter and the runtime prelude

What it still wants from outside itself:

- **An assembler.** stage0 hands its WAT to a JavaScript library. A
  compiler written in tsugi has to write the wasm binary itself, or leave
  that step to an outside tool.
- **Its own copy of `core.tsugi`.** stage0 finds the file next to itself.
  The compiler in tsugi reads it from the directory it is run in, and
  should carry it inside itself instead.
- **Bitwise operators and shifts**, which writing a binary wants.
- **Reading a line at a time**, for programs that talk to someone.
  `input().lines()` only works once input has ended.

## Language

- `Result<T, E>` and a way to pass a failure up, once the compiler is
  written in tsugi. Until then a failure is an `Option`, or a message and
  `exit`.
- A trait for what `Bytes`, `Array` and `Map` have in common (a sequence, or
  something to iterate over), so that `for` works on any of them and on a
  program's own types, and ranges as values.
- Properties with a getter and a setter, as in Swift, read and assigned
  like fields: `x.count` is the first property, and is built in.
- `type Name = Type`, another name for an existing type. The word is
  already reserved for it.
- More on arrays: inserting and removing in the middle, sorting, searching.
- Sets, and `Hashable` for `Float64`, `Option`, structs and unions without writing
  it out.
- Deriving `Equatable`, `Comparable` and `Printable` for structs and
  unions.
- More of traits: default bodies, traits with type parameters, parent
  traits, generic functions inside a trait, one `extend` for several traits,
  and two traits that ask one type for the same name.
- More of extensions: `array(n, f)` and `bytes(xs)` as functions of their
  types, an extension for one instance of a generic
  type (`Array<Bytes>`), and type arguments written out (`Stack<I64>::new()`).
- Trait values, where the extension is chosen at run time.
- A Unicode `String`: code points, validation, conversion to and from
  `Bytes`.
- Struct patterns in `match`, and `while let`.
- Full exhaustiveness checking. Nested patterns currently need a catch-all
  arm.
- `Unit` as a type argument, so that a lambda returning nothing can be passed
  where `fn(A): B` is expected.
- Recursive lambdas.
- Capturing a `var` in a lambda.
- Knowing that `while true { ... }` never falls through, so a function ending
  in one needs no dummy result.
- Private declarations, nested module paths, and importing a name for bare
  use.
- Type aliases declared by the programmer.

## Numbers

- Number types of other sizes, named the same way: `Int32`, `Float32`,
  unsigned integers.
- `%` and the usual mathematical functions on `Float64`.
- Printing the shortest decimal that reads back: `0.1` rather than
  `0.10000000000000001`.
- A fast path for reading and printing floats. Both are exact but do long
  arithmetic every time.

## Tooling

- Running and testing under a standalone WASI runtime.
- More than one error per compilation.
- A formatter.
