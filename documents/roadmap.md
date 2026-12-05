# Roadmap

What tsugi does not have yet. Nothing here is scheduled; the order within
each section is rough priority.

## Before the compiler can be written in tsugi

Self-hosting is the first real milestone, and it is blocked on a few things a
compiler cannot do without.

- **Reading input.** A program can only write to standard output. A compiler
  must read source files and its command line, which means more of WASI:
  arguments, opening and reading files, writing files, an exit status.
- **Standard traits.** Traits exist, but none come with the language: there
  is no built-in equality, ordering, hashing or printing trait, and `==`,
  `<` and `print` do not go through one. `==` works on numbers, `Bool` and
  `Bytes` only; `<` on numbers only.
- **A map type.** Symbol tables want one; it depends on the item above.
- **Text utilities.** Formatting an integer as `Bytes`, searching and
  splitting bytes, and getting a float's decimal text as a value rather than
  only printing it.

## Language

- `for` loops, ranges and iterators.
- More of traits: default bodies, traits with type parameters, parent
  traits, generic functions inside a trait, and calling with `x.method()`.
- Trait values, where the impl is chosen at run time.
- A Unicode `String`: code points, validation, conversion to and from
  `Bytes`.
- Record patterns in `match`, and constructors with named fields.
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
- Bitwise operators and shifts.
- `%` and the usual mathematical functions on `Float64`.
- Printing the shortest decimal that reads back: `0.1` rather than
  `0.10000000000000001`.
- A fast path for reading and printing floats. Both are exact but do long
  arithmetic every time.

## Tooling

- Running and testing under a standalone WASI runtime.
- More than one error per compilation.
- A formatter.
