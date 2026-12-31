<p align="center"><img src="assets/tsugi-logo-horizontal.svg" alt="tsugi" width="420"></p>

# tsugi

[![CI (Ubuntu)](https://github.com/dankogai/tsugi/actions/workflows/ci-ubuntu.yml/badge.svg)](https://github.com/dankogai/tsugi/actions/workflows/ci-ubuntu.yml)
[![CI (macOS)](https://github.com/dankogai/tsugi/actions/workflows/ci-macos.yml/badge.svg)](https://github.com/dankogai/tsugi/actions/workflows/ci-macos.yml)
[![stage0](https://github.com/dankogai/tsugi/actions/workflows/stage0.yml/badge.svg)](https://github.com/dankogai/tsugi/actions/workflows/stage0.yml)
[![Documents](https://github.com/dankogai/tsugi/actions/workflows/documents.yml/badge.svg)](https://github.com/dankogai/tsugi/actions/workflows/documents.yml)

The tsugi programming language: statically typed, garbage-collected, with
unions and pattern matching, compiled to WebAssembly.

```ts
let fizzbuzz(n:I64):Text {
  var fb = "" // type is inferred as Text
  if n % 3 == 0 { fb = fb ++ "fizz" }
  if n % 5 == 0 { fb ++=     "buzz" }
  fb.count != 0 ? fb : n.toText()
}

for s in (1...15).map(fizzbuzz) { say(s) }
```

The value of a function is what it ends in, so `return` can be left out. It
does not have to be, and `fizzbuzz` may as well be written like this:

```ts
let fizzbuzz(n:I64):Text {
  if n % 15 == 0 { return "fizzbuzz" }
  if n % 3 == 0 { return "fizz" }
  if n % 5 == 0 { return "buzz" }
  return n.toText()
}
```

Try it in the browser, with nothing to install:
[tsugi-lang.github.io](https://tsugi-lang.github.io) has the tour and a
notebook.

## Using it

The compiler is a WASI program, kept built in `bootstrap/tsugi.wasm`. With
[wasmtime](https://wasmtime.dev) 47 or later installed, nothing else is
needed:

```bash
bin/tsugi run hello.tsugi         # build it and run it
bin/tsugi build hello.tsugi       # or write hello.wasm
wasmtime run --dir . hello.wasm   # and run that
bin/tsugi build --lib lib.tsugi   # write a library that JavaScript calls
bin/tsugi build --lib --js lib.tsugi   # and the lib.js to import it by
bin/tsugi build --native hello.tsugi   # write hello, a native program
bin/tsugi check hello.tsugi       # only say what is wrong with it
sh bootstrap/test.sh              # build the compiler with itself and test it
bin/tsugi help                    # every command
bin/tsugi --version               # tsugi 0.7.16 (118e367)
```

To have `tsugi` as a command, link to it from a directory of your `PATH`:

```bash
ln -s "$PWD/bin/tsugi" ~/.local/bin/tsugi
```

`--dir .` lets a program see the directory it is run in. To open
`../notes.txt` it has to be given `--dir ..` as well, and `--dir /` for a
whole path such as `/etc/hosts`. `bin/tsugi` gives the compiler all three,
and `run` the program.

A program may [use a module by its URL](documents/reference.md#modules-by-url).
`bin/tsugi` fetches it with `curl` the first time, into `.tsugi/` beside
the program, and `tsugi.lock` there pins what was fetched:

```bash
bin/tsugi fetch hello.tsugi       # fetch what it uses by URL, and no more
```

A program runs in a JavaScript engine too: [Deno](https://deno.com), Node,
Bun or a browser, by the [host](host/README.md) for them. Built with `--js`
it has the engine's [`BigInt`](documents/BigInt.md), several times faster
than tsugi's own, and its [`Promise`](documents/Promise.md), with `fetch`;
and it can call [JavaScript](documents/JavaScript.md), the functions of a
module that it uses with their types,
`use { now():Float64 } from './clock.js'`. Then it needs such an engine.

```bash
bin/tsugi run --js big.tsugi      # build it in memory and run it
bin/tsugi build --js big.tsugi    # or write big.wasm
bin/tsugi-js big.wasm             # and run that
```

And a program may be a native one, a single file that runs with no engine at
all. That is made of its `.wasm` by
[tsugi-native](https://github.com/dankogai/tsugi-native), a project of its own
that is installed apart from this one. With `--native`, `bin/tsugi` gives the
module to the `tsugi-native` in your `PATH`. Its
[releases](https://github.com/dankogai/tsugi-native/releases) are for Linux,
on x86-64 and arm64, and for macOS on an Apple chip, and it wants a C
compiler, GCC or clang:

```bash
bin/tsugi run --native hello.tsugi     # build it and run it
bin/tsugi build --native hello.tsugi   # or write hello
./hello                                # and run that
```

It goes with neither `--js` nor `--lib`. A native program has no
sandbox around it, and may do all that its user may.

[`host/index.html`](host/index.html) is a page that builds a program and
runs it in the browser, and [`editors/vscode`](editors/vscode/README.md)
colors tsugi in Visual Studio Code.

## Documents

The [documents](documents/) folder has the full story:

- [tour](documents/tour.md): the language by example
- [reference](documents/reference.md): every rule and built-in
- [grammar](documents/grammar.md): the syntax, from tokens to declarations
- a page for each standard type:
  [Integers](documents/Integers.md),
  [BigInt](documents/BigInt.md),
  [FloatingPoint](documents/FloatingPoint.md),
  [Complex](documents/Complex.md),
  [Bool](documents/Bool.md), [Bytes](documents/Bytes.md),
  [Text](documents/Text.md),
  [Array](documents/Array.md), [Dict](documents/Dict.md),
  [Set](documents/Set.md), [Range](documents/Range.md),
  [RegExp](documents/RegExp.md),
  [Sequence](documents/Sequence.md),
  [Optional](documents/Optional.md), [Link](documents/Link.md),
  [Result](documents/Result.md), [File](documents/File.md),
  [Buffer](documents/Buffer.md),
  [Promise](documents/Promise.md),
  [JSON](documents/JSON.md), [SION](documents/SION.md),
  [Date](documents/Date.md), [Duration](documents/Duration.md),
  [Random](documents/Random.md), [Sys](documents/Sys.md),
  [Tuple](documents/Tuple.md) and [Vector](documents/Vector.md)
- [types](documents/type.md), and what a program declares:
  [Function](documents/Function.md), [struct](documents/struct.md),
  [union](documents/union.md), [trait](documents/trait.md), with
  [the tree](documents/trait.md#the-trait-tree) of the traits that come
  with the language, and [module](documents/module.md)
- [flow control](documents/flowcontrol.md): `if`, `match`, `for`, `while` and
  what leaves them
- [names](documents/names.md): what one is made of, in any script, and `_`,
  which names nothing
- [literals](documents/literals.md) and
  [operators](documents/operators.md): every one, by example
- [top level](documents/Toplevel.md): `say`, `sequence` and the other
  functions and values every program has
- [World](documents/World.md): `eval`, which runs tsugi source while the
  program runs
- [JavaScript](documents/JavaScript.md): the functions of JavaScript
  modules, `JSValue`, and `JSWorld`, which evaluates JavaScript
- [features](documents/features.md): everything the language has, a
  line or a few each
- [design](documents/design.md): the decisions and their reasons
- [stage0](documents/stage0.md): inside the bootstrap compiler

And the [examples](examples/) folder has whole programs: a quine, the
lambda calculus, the SKI combinators, and a Brainf*ck interpreter and
compiler. The [modules](modules/README.md) folder has modules for a program
to `use`, each with a page of its own: [fractions](modules/rational.md),
[floating-point numbers of any precision](modules/bignum.md),
[primes](modules/prime.md), [CSV](modules/csv.md), [version
numbers](modules/semanticVersion.md), [crit-bit
trees](modules/critBitTree.md), [hash tries](modules/hashTrie.md) and [linked
lists](modules/linkedlist.md).

## Design

- **One backend: wasm + WASI.** Native code comes from the wasm: a
  runtime compiles it, or [tsugi-native](documents/reference.md#native-programs)
  makes a program of it. There are no hand-written arm64/amd64 backends.
- **WasmGC for memory.** There is no collector or shadow stack in the
  runtime.
- **Generics by monomorphization.** No value is boxed for them; the price is
  that polymorphic recursion is rejected.
- **Values, copied on write.** A struct, an array, a map and a set are
  values, as in Swift. What is meant to be shared is held through a
  link, `T^`.
- **Closures copy a `let` and share a `var`.**
- **No C FFI.** The outside world is reached through WASI and host imports.
- **Self-hosting early.** The compiler is written in tsugi and builds
  itself; the bootstrap compiler it was translated from is kept beside it,
  and the two must make the same module of every program.

[design](documents/design.md) has each decision with its reasons.

## The repository

| Folder                   | Holds                                                  |
| ------------------------ | ------------------------------------------------------ |
| [compiler](compiler/README.md) | the compiler, written in tsugi                   |
| [stage0](stage0/README.md) | the bootstrap compiler, in TypeScript on Deno; the standard library, `core.tsugi`, and the golden tests |
| `bootstrap`              | a compiler built earlier, `tsugi.wasm`, and the test of building it anew with wasmtime alone |
| `bin`                    | `tsugi`, the compiler under wasmtime, and `tsugi-js`, a program in a JavaScript engine |
| [host](host/README.md)   | what runs a program on Deno, Node, Bun and in a browser |
| [editors](editors/vscode/README.md) | syntax coloring for Visual Studio Code      |
| [documents](documents/README.md) | the tour, the reference and a page for each type |
| [examples](examples/)    | whole programs                                         |
| [modules](modules/README.md) | modules to `use`: `CSV`, `SemanticVersion`, `Rational`, `BigFloat` and primes |
| [benchmark](benchmark/README.md) | `BigInt` against the integers of JavaScript, Python and Ruby, vectors against numbers one at a time, and general tasks against C, Swift, Go, Rust, JavaScript, Python, Ruby and Perl |
| `.github/workflows`      | the CI: `ci-ubuntu.yml` runs `bootstrap/test.sh` on Ubuntu, on eight machines, for each push and pull request that changes `bootstrap/tsugi.wasm`, `bootstrap/test.sh`, `bin/tsugi` or `modules/`, and `stage0.yml` stage0's tests, on eight machines, for each that changes `stage0/`, `compiler/core/` or the JavaScript in `host/`; `documents.yml` runs `documents/check.mjs` for each that changes a page or what builds its examples; `ci-macos.yml` runs `bootstrap/test.sh` on macOS when asked |

## Past and future

tsugi is written in a dialogue: Dan asks and decides, and Claude builds.
[Dialogue.md](Dialogue.md) is how it came to be what it is,
[CHANGELOG.md](CHANGELOG.md) what each release has, and
[TODO.md](TODO.md) what it does not have yet.

## License

The [MIT License](LICENSE).
