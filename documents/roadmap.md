# Roadmap

What tsugi does not have yet. Nothing here is scheduled; the order within
each section is rough priority.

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
- A trait for what `Bytes`, `Array` and `Map` have in common (a sequence, or
  something to iterate over), so that `for` works on any of them and on a
  program's own types. That is `Sequence`, and a range is a value now.
- More of `Range`: ends that are not integers, and assigning to a slice.
- Properties with a getter and a setter, as in Swift, read and assigned
  like fields: `x.count` is the first property, and is built in.
- `Type.name` on a function type and on `T??`, which can now be asked
  only by way of a `typealias` or a type parameter; and more to ask of a
  type than its name.
- More on arrays: inserting and removing in the middle, sorting, searching.
- `Hashable` for `Float64`, `Option`, sets, structs and unions without
  writing it out.
- More of sequences: a lazy `flatMap`.
- A default for a parameter whose type has a trait's own parameter in
  it, and arguments by name for a variadic function.
- Deriving `Equatable`, `Comparable` and `Printable` for structs and
  unions.
- More of traits: parent traits, generic functions inside a trait, bounds
  on a trait's parameters, functions of the type in an extension of a
  trait, one `extend` for several traits, and two traits that ask one type
  for the same name.
- More of extensions: `array(n, f)` and `bytes(xs)` as functions of their
  types, an extension for one instance of a generic
  type (`Array<Bytes>`), and type arguments written out before `::`
  (`Stack<I64>::empty`).
- Trait values, where the extension is chosen at run time.
- More of `String`: searching, splitting, a
  literal for a `Character`, String literals as patterns, and a way of
  keeping where a character is, so that `s[n]` need not walk.
- Struct patterns in `match`, and `while let`.
- Full exhaustiveness checking. Nested patterns currently need a catch-all
  arm.
- Capturing a `var` in a closure.
- Knowing that `while true { ... }` never falls through, so a function ending
  in one needs no dummy result.
- Private declarations, nested module paths, and importing a name for bare
  use.

## eval

- An interpreter that keeps its own stack, so that evaluated code can
  recurse as deep as compiled code, not about 200 calls.
- `eval` and `use` inside evaluated code.
- The line and column of a trap in evaluated code.
- Speed: a first `eval` takes most of a second, to check the standard
  library, and evaluated code runs about a thousand times slower than
  compiled.
- An `exit` in evaluated code that ends only the `eval`.

## Numbers

- `parse` for the integer types other than `Int64`; a literal for one
  `Byte`; arithmetic through a trait, so that generic code can add.
- `%` on `Float64` and `Float32`.
- Printing the shortest decimal that reads back: `0.1` rather than
  `0.10000000000000001`.
- A fast path for reading and printing floats. Both are exact but do long
  arithmetic every time.

## Tooling

- More than one error per compilation.
- A formatter.
