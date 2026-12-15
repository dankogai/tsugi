# Changelog

What changed in each release of tsugi, the newest first. Versions are as
[Semantic Versioning](https://semver.org) has them. Before 1.0.0 a release
that raises the middle number, as 0.2.0 would, may change the language so
that a program has to be changed too; this file will say how.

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
