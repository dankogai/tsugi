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
- More of `JSON` and `SION`: several items one after another in
  MessagePack and CBOR, and CBOR's keys in its fixed order;
  several documents in one text of YAML, and its comments kept; and a
  schema for Protocol Buffers, a `.proto` file, for the names and the
  types of the fields.
- More of `Date`: the machine's own time zone, which WASI does not
  tell; text other than ISO 8601, by a pattern; and a date made from,
  and written as, a week or a day of the year.
- More of subscripts: more than one value between the brackets,
  `grid[x, y]`; two that take the same type with different arguments,
  `[I64]` and `[Bytes]`; a type's own beside one its trait gives for
  the same type, when the two are written differently, `[I64]` and
  `[Int64]`.
- `Type.name` on a function type and on `T??`, which can now be asked
  only by way of a `typealias` or a type parameter; and more to ask of a
  type than its name.
- More of [`Any`](documents/Any.md): `==` and a hash of two that hold
  `Equatable` and `Hashable` values, so that one can be compared and be a
  key, which wants [trait values](#trait-values).
- A `recursive typealias` with type parameters, `[L<T>]`, and one that is
  an optional, a link or a function where it names itself.
- A default for a parameter whose type has a trait's own parameter in
  it, and arguments by name for a variadic function.
- More of traits: bounds on a trait's parameters, functions of the type in an
  extension of a trait, and two traits that ask one type for the same name in
  different ways.
- More of [constructors](documents/struct.md#constructors): a variadic one.
- More of extensions: `array(n, f)` as a function of its type, and an
  extension for one instance of a generic type, `[Bytes]`, as there is for
  `[Byte]`.
- Trait values, `[Shape]`: begun, and the rest is planned
  [below](#trait-values).
- A struct's pattern for what a link leads to, and patterns for arrays,
  `[first, ...rest]`.
- An `await` in the guard of an arm, `n if await f(n) => ...`.
- A `BigInt` as the end of a range, `1n...9n`, as a value and in a pattern.
- A parameter taken apart, `((a, b))`, in a function declared with its name.
- More of [JavaScript modules](documents/JavaScript.md): `T?` for what
  may be `null` or `undefined`; a `Result` for a function that throws or
  a Promise that is rejected, which now end the program; a function of
  tsugi's handed to JavaScript to call back; a `[T]`, as an Array or a
  typed one; a value that a module exports and is no function; a module
  by its URL or by a name such as `node:fs`; and a way to keep the
  JavaScript with the `.wasm`.
- More of [evaluated JavaScript](documents/JavaScript.md#evaluating-javascript):
  a `JSON` of an object, and a `[JSValue]` of an array.
- For modules by URL: a way to take a module anew without editing
  `tsugi.lock` by hand, fetching in the browser's host, a URL with `?` or
  `%` in it, and a `fetch` for the Worlds of evaluated code.
- A path from `/` in `use`, and a path with anything else in it.

## Trait values

A trait as a type, so that one array holds a `Circle` beside a `Square`. All
four steps are done, on 2027-01-01, and are described in
[trait.md](documents/trait.md#a-trait-as-a-type):

```
trait Shape { let .area():F64; var .grow(by:F64) }
extend Shape { let .twice():F64 { .area() * 2.0 } }

var shapes:[Shape] = [Circle(1.0), Square(3.0)]
say(shapes.map { $0.twice() })
shapes[0].grow(2.0)
if let c = shapes[0] as Circle { say(c.r) }
```

### Two things decided

1. **How the type is written.** `[Shape]`, or as Swift has it, `[any Shape]`.
   It is `Shape`. Swift added the word late, since the cost didn't show. Here a
   program is refused where the difference matters, and `T:Shape` and `x:Shape`
   are told apart by where they stand.
2. **How one is made.** By itself where a `Shape` is wanted, as `T` becomes
   `T?`, or always written, as `Any(x)` is. It is made by itself, and by
   `Shape(x)` where nothing says what is wanted. An `Any` is written each
   time because it gives up what the checker knows; a `Shape` keeps all that the
   function asked for. An array isn't made over by itself, as an `[I64]` is no
   `[I64?]`: `circles.map { Shape($0) }`.

An array of two types with nothing that says `[Shape]` stays the error it is:
no trait is guessed.

### How it is made

- A value of two fields: what it holds, kept as an `Any` keeps it, and a table.
- A table for each type that is made a `Shape` somewhere: a function for each
  that the trait asks for, `get` and `set` too, and those that make it an `Any`
  and copy it. It is made once in a program. A program that makes none has none
  of it.
- `s.area()` takes the function from the table and calls it with what is held.
- `eval` has the same table, and changes what is held where it is.
- A `var` function changes what is held where it is, too, if nothing else holds
  it: the copy is made where a value is copied, and not at each call.

Tried on 2026-12-31, with the table and the calls written out in tsugi: all
that is said above of copies, `var` functions, extensions, generic functions,
`Group`, `Sequence<I64>` and `==` works so. Ten million calls of `area()`, on
the same Mac under wasmtime:

|                                                       | A call |
| ----------------------------------------------------- | ------ |
| An array of one type                                  | 4 ns   |
| A union and a `match`                                 | 6 ns   |
| An array of closures                                  | 13 ns  |
| A table, its functions written as the compiler would, and a `[Shape]` as it is now | 16 ns |
| A table, by way of `Any` and `as`                     | 72 ns  |

So it is for where the types aren't known, and a union stays the thing to use
where they are, as the documents say.

### Steps

Each in both compilers and in `eval`, with its tests and documents.

1. **The type.** Done.
2. **With parameters**: `Sequence<I64>`, `Collection<Text>`. Done.
3. **More than one**: `Shape & Named`. Done.
4. **Equal and as keys**: `==` of two `Shape`s where `Shape: Equatable`, and
   `[Hashable:Text]`. Values of two types are never equal, `1` and `I32(1)`
   either. Done.

Two of one table are compared by what the table has for it, in 19 ns; others,
which may still be of one type by way of two traits, by way of an `Any`.

Left out: `==` of two `Any`s; `a as Shape` of an `Any`, which would need a
table of every type's traits in the program; `match` by the type held, for
which `as` does; a trait that asks for an `async` function, which none can
today; and a `Shape` that crosses to JavaScript by `--lib --js`, an error as
other types are.

## Promise

- More of [`fetch`](documents/Promise.md): the headers of the answer,
  and a body that comes in parts.
- `fetch`, and more that waits, without a JavaScript engine: under
  wasmtime only `sleep` does, by WASI's `poll_oneoff`. Reading standard
  input and files without holding everything else up.
- A Promise that can be given up, and a time limit that does more than
  race a `sleep`.
- A choice in an `if` or a `match` before an `await` in the same expression,
  `area(if q { .c(1) } else { .n }, await n)`, wants its union's name.
- A `var` parameter of an `async` function, as far as its first `await`.

## eval

- Speed: evaluated code runs several hundred times slower than compiled,
  and a first `eval` takes about a fifth of a second, to read and check
  the standard library. Run by `wasmtime run` alone, without the larger heap
  that `bin/tsugi run` gives it, it takes over three times as long.

## Numbers

- An operation on small [`BigInt`](documents/BigInt.md)s built with `--js`
  that is not a call to the host each: they take some twice the engine's
  own time.
- A quotient and decimal text of very large `BigInt`s in less than the
  square of their size.
- More of the [vectors](documents/Vector.md): converting one shape to
  another, lane by lane and bit for bit; comparing lane by lane into a
  mask, and choosing by one; the functions of the floats, `sqrt`, `abs`,
  `min` and the rest; unsigned lanes; and `*` of `Int64`s in a few
  instructions rather than lane by lane, as it is of the smaller ones,
  though none holds their products whole.

## Large data

The plan for files and data of gigabytes: an `.iso`, a movie, the weights of a
language model. A 64-bit memory (Memory64) comes last in it, and only a program
that is built to have one has it.

What stands in the way today is not the width of an address:

- An array is in the garbage-collected heap of the engine: 1 GiB at most in a
  JavaScript engine and 1.5 under wasmtime, however wide the memory is.
- The linear memory is a place to hand bytes to the host, and next to empty.

Measured on 2026-12-28, on a Mac with an Apple chip:

|                                  | 32-bit memory | 64-bit memory          |
| -------------------------------- | ------------- | ---------------------- |
| Grows to, in V8 and Safari's JSC | 4 GiB         | 16 GiB, and not 17     |
| Grows to, in wasmtime 52         | 4 GiB         | 256 GiB, the most tried |
| In Bun 1.5.0                     | 4 GiB         | not without a debugging option |
| A tight loop of vectors, V8      | 1             | 1.2 times as long      |
| The same, wasmtime               | 1             | 1.55 times as long     |
| Reads here and there, either     | 1             | 1 to 1.06              |

So 32 bits are the default for large data too, and 64 are asked for.

### 1. `File`: a file in pieces

Done: [File.md](documents/File.md). It is all that an `.iso` needs, or a movie
that is cut or copied: no large memory, in any engine, for a file of any size.
In pieces of 1 MiB it reads 0.75 GB a second under wasmtime and 1.2 in the
JavaScript engines, where wasmtime's own call hands over 5 to 10. The rest of
the time goes into the copy to `Bytes`, byte by byte, which a `Buffer` does
without.

### 2. `Buffer<T>`: one large block, in 32 bits

Done: [Buffer.md](documents/Buffer.md). It holds nearly 4 GiB in every engine,
and a `File` is read right into it: 9 GB a second under wasmtime, and 4 to 7 in
the JavaScript engines, from what the system has in memory already. A loop over
its elements takes as long as over an array's in those, and up to twice as long
under wasmtime. `free()` gives it back. A block that is freed by itself at the
end of a closure, `Buffer<F32>::with(n) { b in ... }`, can be made of that if it
is missed.

### 3. `--memory64`: the same, past 4 GiB

`tsugi build --memory64` (and `run`, `check`, `wat`) gives the program a 64-bit
memory. The source is the same, since counts and indices are `I64` already.

- Without the option a `Buffer` that is too large traps, and says to build with
  it. It is never chosen by itself: it costs Bun, and time.
- What the host is given stays at addresses that fit in 32 bits. WASI's calls
  take no others. What is read into a `Buffer` goes through there by pieces and
  is moved up with `memory.copy`. Tried under wasmtime, into 4 GiB and above.
- In the compilers: the limits of a memory, the addresses in the prelude, and
  `memory.grow`, `memory.copy` and `memory.fill` in the assembler.
- One memory holds both, for Safari has no more than one per module.

### 4. In the browser

- A file that the reader chooses, a `Blob`, can only be waited for on a page:
  `await blob.read(at: n, count: k)`, with `--js`.
- With `--lib --js` a `Buffer<F32>` crosses as a `Float32Array` of the same
  memory, and so the others, with nothing copied. When the memory grows, such an
  array is empty and is to be asked for again.
- A movie as it is stored fits in a `Buffer`. As pictures it does not: one of 4K
  is 33 MB, and 16 GiB are 21 seconds. Decoding stays with the browser
  (WebCodecs), and the pictures come one at a time.

### What it will not do

- Weights of 8 billion numbers of 4 bits, some 4 to 5 GB, fit with
  `--memory64`; those of 70 billion, some 40 GB, only under wasmtime.
- They are read into memory, which takes as much of it: WASI cannot map a file.
  And one thread works on them, so a large model runs, but not fast.

### How it is known to be right

- A program with no `Buffer` is the same, byte for byte, as before each step,
  and a one-line program takes no longer to compile.
- Both compilers make the same module, with the option and without.
- Files past 4 GiB are tested with one that is empty but for its ends, which
  takes no room on the disk; and buffers past 4 GiB, touched only at theirs.

## Hosts

- `bin/tsugi-js` with a way to say which servers a program may reach
  under Deno, which now asks at each.
- A page that runs a program in a worker, so that one that runs long
  does not hold the page, and shows what it prints as it prints it; and
  standard input that waits for the reader.

## Native programs

A `.wasm` file already does well as a "universal binary": the same bytes run on
every system and processor, and wasmtime makes native code of them where they
run. So wasm stays what tsugi makes, and this is an extra, made only when it is
asked for: a program as one native file that runs where there is no wasmtime,
the compiler too.

It is a project of its own, apart from tsugi:
[tsugi-native](https://github.com/dankogai/tsugi-native). It is a translator,
written in tsugi, that takes a finished `.wasm` of tsugi's, writes C and has the
C compiler of the machine, `cc`, make a program of it. The C is only a step on
the way. The optimizing is left to `cc`, and nothing but the program is needed
to run it. It is for tsugi's modules only, not for any `.wasm`: it knows the
instructions that tsugi's compilers use, and stops at any other, saying which.
The compilers do not change: both make the same module already, and wasm is all
that they emit. The two are installed apart, and `bin/tsugi` joins them:
`tsugi build --native` and `tsugi run --native` give the module to the
`tsugi-native` that is in `PATH`, and say so where there is none.

It works, since 2026-12-30, on Linux, on x86-64 and arm64, and on macOS on an
Apple chip:

- 593 golden tests and examples print the same natively as under wasmtime, also
  when made to collect all the time. Exceptions, vectors, `eval`, `Buffer`,
  `File`, `async` and `sleep` are among what they use. What needs `--js` stays
  with the JavaScript engines, `fetch` too.
- The native compiler makes `bootstrap/tsugi.wasm`, byte for byte.
- The translator translates itself, and is a native program.
- Its CI does all of that on Linux for each push, by GCC and by clang.
- Its [releases](https://github.com/dankogai/tsugi-native/releases) have the
  translator built, since 0.1.0 of 2026-12-31, for Linux with glibc 2.28 or
  newer and for macOS on an Apple chip.

Measured that day on a Mac with an M1, by clang, against wasmtime 52 with its
modules compiled ahead:

|                                         | Native | wasmtime             |
| --------------------------------------- | ------ | -------------------- |
| 12 tasks of `benchmark/general`, C is 1 | 1.25   | 2.3                  |
| The compiler, building itself           | 3.1 s  | 4.5 s                |
| The compiler, building a hello          | 0.37 s | 0.42 s               |
| A hello, from start to end              | 2.5 ms | 5.2 ms               |
| The size of a hello                     | 36 KB  | 52 KB + 60 MB engine |

The compiler is 14 MB of C, which takes `clang -O2` 40 seconds in one file. With
GCC 15 the 12 tasks take 1.17.

The C is for GCC and clang alike, in the extensions that both have, and not for
Microsoft's compiler. A closure asks nothing of either, neither GCC's
trampolines nor clang's blocks: in the wasm it is a struct with a function
reference already, and to call it is to call by a pointer. The collector is a
small one of its own, which marks and sweeps, each time that a program has made
six times what it kept the last time, between 32 MB and 1 GB. So one that keeps
little takes some 40 MB, and the compiler, building itself, 1.6 GB.

A native program may do all that its user may: there is no sandbox around it, as
there is under wasmtime.

The other ways looked at:

- A launcher that holds wasmtime's runtime and the program compiled ahead of
  time needs no `cc`, but is no faster than wasmtime, and has to be made again
  for each system and each version of wasmtime.
- [wasm2go](https://github.com/goccy/wasm2go), which makes Go of wasm, does not
  read tsugi's modules: it knows no garbage collection, no typed function
  references and no `try_table`.
- LLVM, or C right from the source, is a second emitter in both compilers, and
  wants a collector all the same.

### What is left of it

- Memory given back to the system: what large objects took is, and what small
  ones took is not.
- The C in several files, compiled side by side.
- A Mac with an Intel chip, which has not been tried.
- Packages for more systems, such as Linux with musl.
- The native compiler of tsugi as a download.

## A library for JavaScript

- More that crosses from and to [a library](documents/library.md): an array, a
  struct, an Optional, a closure and a `Result`.
- A way to have the module inside the `.js` file: `bun build` leaves the `.wasm`
  behind, so that a bundled page does not find it.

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
