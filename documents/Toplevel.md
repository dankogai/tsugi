# Top level

What a program can use by its bare name without declaring or importing
anything: a handful of functions, a few values, and the standard types.

```typescript
let main() {
  say("0: ", "hello")
  let squares = array(5) { $0 * $0 }
  say("1: ", squares)
  let powers = sequence(first: 1) {
    if $0 < 100 { $0 * 2 } else { nil }
  }
  say("2: ", powers.map { $0 })
}
```

```text
0: hello
1: [0, 1, 4, 9, 16]
2: [1, 2, 4, 8, 16, 32, 64, 128]
```

## At a glance

| Name                          | Result                     | Does                                     |
| ----------------------------- | -------------------------- | ---------------------------------------- |
| `say(x)`                      | nothing                    | writes `x` and a newline                 |
| `print(x)`                    | nothing                    | writes `x`                               |
| `warn(x)`                     | nothing                    | as `say`, to standard error, after [where it is called](#warn-and-die) |
| `eprint(x)`                   | nothing                    | as `print`, to standard error            |
| `input()`                     | `Bytes`                    | all of standard input that is left       |
| `readLine()`                  | `Bytes?`                   | the next line of it, `nil` at the end    |
| `args()`                      | `[Bytes]`                  | the command line                         |
| `readFile(path)`              | `Result<Bytes, FileError>` | the whole file                           |
| `writeFile(path, data)`       | `Result<(), FileError>`  | makes the file hold `data`               |
| `makeDirectory(path)`         | `Result<(), FileError>`  | makes the directory, and those above it  |
| `readDirectory(path)`         | `Result<[Bytes], FileError>` | the names of what is in it, in order |
| `removeFile(path)`            | `Result<(), FileError>`  | removes the file                         |
| `removeDirectory(path)`       | `Result<(), FileError>`  | removes the directory, which must be empty |
| `fileInfo(path)`              | `Result<FileInfo, FileError>` | [what is there](#directories-and-what-is-at-a-path): `isFile`, `isDirectory`, `count`, `modified` |
| `exit(n)`                     | never returns              | ends the program with status `n`         |
| `die(status: n, message: m)`  | never returns              | [as `warn(m)`, then as `exit(n)`](#warn-and-die) |
| `sleep(seconds)`              | `Promise<()>`            | [resolved](Promise.md) that much later; `seconds` a `Float64` or a [`Duration`](Duration.md) |
| `fetch(url)`, `fetch(url, method: m, headers: h, body: b)` | `Promise<Result<Response, FetchError>>` | what a server answers, [with `--js`](Promise.md#in-a-javascript-engine---js-and-fetch) |
| a name from `use { name():T } from './file.js'` | as declared | a function of a [JavaScript module](JavaScript.md), with `--js` |
| `array(n, f)`                 | `[T]`                      | `[f(0), f(1), ..., f(n-1)]`              |
| `sequence(first: x, next: f)` | `Iterator<T>`              | `x`, `f(x)`, `f(f(x))`, ... until `nil`  |
| `sequence(state: s, next: f)` | `Iterator<T>`              | `f(s)`, `f(s)`, ... until `nil`          |
| `true` `false`                | `Bool`                     | the two truths                           |
| `nil`                         | any `T?`                   | no value: `.none` of `Option`            |
| `sin(x)`, `log(x)`, `pow(x, y)` and the rest | as `x`      | the functions of JavaScript's `Math`; those C11 has for [complex numbers](Complex.md#functions) take those too |
| `pow(base, exponent, mod: m)` | as `base`, an integer  | `base ** exponent`, [modulo `m`](Integers.md#pow-with-a-modulus) if it is given, as Python's `pow` |
| `pow(base, exponent, mod: m)` | `BigInt`               | the same of [`BigInt`s](BigInt.md#powers) |
| `conj(z)` `proj(z)`           | as `z`                     | the conjugate of a complex number, and its projection |
| `eval(source)`                | `Result<Value, Text>`      | runs tsugi source, as `global.eval`      |
| `global`                      | `World`                    | the World that `eval` runs in            |
| `typenameOf(x)`               | `Text`                     | the name of the type of `x`, as [Sys.md](Sys.md#typenameof) has it |

A type's name called as a function converts to that type: `I64(x)`,
`U8(x)`, `F64(x)`, `Byte(n)`, `Set(...xs)`, `Text(x)`. A number type takes a number
of any other that is not complex. Those are listed with their types, [further down](#types-and-conversions).

## Two kinds of name

The names above are of two kinds, and the difference shows only when a
program tries to reuse one.

- `array`, `bytes`, `die`, `exit` and `sequence` are **built in**. The compiler
  knows them, a program cannot declare a function of the same name, and
  they are not values: `let f = exit` is an error. A local variable may
  still hide one.
- The rest are **standard functions**, written in tsugi in the core
  library that comes with every program. They are values like any other
  function, `xs.map(say)` say, and a file that declares its own `say`
  means its own within that file.

The functions of JavaScript's `Math` are standard functions too, for `Float64`
and `Float32` alike: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`,
`sinh`, `cosh`, `tanh`, `asinh`, `acosh`, `atanh`, `exp`, `expm1`, `log`,
`log1p`, `log2`, `log10`, `pow`, `sqrt`, `cbrt`, `hypot`, `sign`, `ceil`,
`floor`, `trunc`, `round`, `min`, `max`, and `abs`, which takes integers as
well. So do `min` and `max`, which are of any `Comparable` type, `min("a", "b")`,
and of as many values as wanted: `max(1, 2, 3)`, `max(...xs)`. `random()` is a
Float64 from 0 up to but not 1, as JavaScript's is; `F32::random()` is a
Float32, and [Random.md](Random.md) has the rest that is random.
[FloatingPoint.md](FloatingPoint.md#the-functions-of-math) says what each
does.

## `STD`

Every name on this page, and every other name of the standard library, can
also be written with `STD::` in front. A file that declares its own `log`
still reaches the standard one that way.

```typescript
let log(message:Text) { say("0: ", "log: " ++ message) }

let main() {
  log("starting")
  say("1: ", STD::log(STD::exp(1.0)))
  STD::say(STD::array(3, { i in i * 10 }))
  let s:STD::Text = STD::Text("text")
  say("2: ", s.count)
}
```

```text
0: log: starting
1: 1.0
[0, 10, 20]
2: 4
```

- `STD` is a namespace and nothing else. It is no value, `let s = STD` is
  an error; no module, `use STD` is an error; and no name a file can give
  its own type, trait or type parameter. So nothing hides it.
- It reaches functions and top-level variables (`STD::say`), types
  (`STD::Text`, `STD::F64`), traits (`<T:STD::Textable>`), functions of
  a type (`STD::F64::pi`) and the built in ones (`STD::array`).

`true`, `false` and `nil` are keywords.

## Writing

`say`, `print`, `warn` and `eprint` take anything that is `Textable`, and
write its `.toText()`. Each takes several values as well, and writes them
one after another with nothing between: `say("x = ", x)`.

```typescript
let main() {
  print("one ")
  print(2)
  say(" three")
  say("0: ", [1.5, 2.5])
  say("1: ", (name: "tsugi", year: 2026))
  warn("this goes to standard error")
}
```

```text
one 2 three
0: [1.5, 2.5]
1: ("tsugi", 2026)
```

Nothing is buffered: what they write has been handed to the host when
they return.

## Reading

`input()` gives everything that is left of standard input, `readLine()`
one line of it without its line end, and `args()` the command line
without the program's name.

```typescript
let main() {
  var total = 0
  while let line = readLine() {
    if let n = I64::parse(line.trimmed()) { total += n }
  }
  say(total)
  say(args().count)
}
```

Nothing is decoded: input and arguments are the bytes they are.

## Files

`readFile`, `writeFile` and `makeDirectory` give a `Result`, whose failure
is a `FileError`: `.notFound`, `.denied`, `.isDirectory`, `.noSpace` or
`.other(n)`. `writeFile` makes a file but no directory for it:
`makeDirectory('a/b/c')` makes `c`, and `a` and `b` before it if they are
not there, and is `.ok(())` if `c` was there already.

```typescript
let main() {
  match readFile('no/such/file') {
    .ok(text) => say(text.count),
    .err(why) => warn(why),
  }
}
```

A path is a `Text` or `Bytes`, here and in all that takes one, and so is what is
written: `writeFile(folder ++ "/notes.txt", "tea")` has a `Text` for each. What
is read is `Bytes`, and `Text::fromUTF8(data)` a `Text?` of them.

Both take a file whole. One that is too large for that is opened, and read and
written in pieces: `File::open(path)` and `File::create(path)`, in
[File.md](File.md).

### Directories, and what is at a path

```typescript
let work():Result<(), FileError> {
  try makeDirectory('notes')
  try writeFile('notes/b.txt', 'second')
  try writeFile('notes/a.txt', 'first')
  for name in try readDirectory('notes') {
    let info = try fileInfo('notes/' ++ name)
    if info.isFile { say("0: ", name, " ", info.count) }
    try removeFile('notes/' ++ name)
  }
  removeDirectory('notes')
}

let main() {
  say("1: ", work())
  say("2: ", removeFile('notes/a.txt'))
}
```

```text
0: a.txt 5
0: b.txt 6
1: ok(())
2: err(no such file or directory)
```

- `readDirectory` gives the names alone, sorted, without `.` and `..`, and
  nothing of what is in the directories among them. They are `Bytes`, as an
  argument is, since a system may allow any. `Text::fromUTF8(name)` is a `Text?`
  of one, to write names that are not ASCII.
- `fileInfo` gives a `FileInfo`. `isFile` and `isDirectory` are both `false` of
  what is neither, as a device. `count` is how many bytes a file has, and 0 for
  the others; `modified` is the [`Date`](Date.md) it was last changed.
- `fileInfo` and `readDirectory` follow a symbolic link, and `removeFile`
  removes the link.
- `removeDirectory` removes only an empty one; `say` of what it gives otherwise
  is `err(directory not empty)`.
- Nothing asks first, and what is removed is gone.

Under WASI a program sees only the directories its host opens for it;
the [reference](reference.md#standard-library) says how a path finds
its directory.

## `exit`

`exit(n)` ends the program at once with status `n`. It never returns, so
it may stand where a value of any type is expected, as `return` may.

```typescript
let main() {
  let n = if let n = I64::parse('42') { n } else { exit(1) }
  say("0: ", n)
  exit(0)
  say("1: ", "never")
}
```

```text
0: 42
```

A program that reaches its end ends with status 0.

## `try` at the top

[`try`](Result.md#try) returns a failure from the function it is in. At the top
of a file there is none, so there an `.err(e)` ends the program: it writes `e`
as `die` does, and the status is 1.

```typescript
let half(n:I64):Result<I64, Text> {
  if n % 2 == 0 { .ok(n / 2) } else { .err(`${n} is odd`) }
}
let a = try half(42)
say("0: ", a)
let b = try half(a)
say("1: ", b)
```

```text
0: 21
```

Run as `halves.tsugi`, it then writes `halves.tsugi line 6: 21 is odd` to
standard error.

A `main` may give a `Result<(), E>`, and then `try` in it is as in any other
function. An `.err(e)` that it returns ends the program in the same way, without
a line, as `copy.tsugi: permission denied`:

```typescript
let main():Result<(), FileError> {
  try writeFile('copy.txt', 'one')
  say("0: ", try readFile('copy.txt'))
  removeFile('copy.txt')
}
```

```text
0: one
```

- The error has to be `Textable`, as every union is from the start.
- Of a `T?`, `.ok(or: "why")` makes a `Result`: at the top `try` takes no other.
- An `async` `main` may give one too, `async let main():Result<(), E>`, and
  `try await` goes at the top of a file as `try` does.
- To end with another status, `match` it and call `exit(n)` or `die`.

## `warn` and `die`

`warn` and `die` say where in the program they are called, as Perl's do,
but before the message rather than after it. On line 42 of `door.tsugi`,
`warn("check the fridge door!")` writes to standard error

```text
door.tsugi line 42: check the fridge door!
```

`die(status: n, message: m)` writes `m` in the same way, and then ends
the program with status `n`, as `exit(n)` does. `n` is an `Int32`, and 1
if it is left out; `m` is `Text` or `Bytes`, and `died` if it is left out.
So `die()` alone writes `door.tsugi line 42: died`, and one value alone is
the message, `die("no such door")`, as in Perl.

```typescript
let half(n:I64):I64 {
  if n % 2 != 0 { die(status: 2, message: "odd: " ++ Text(n)) }
  n / 2
}

let main() {
  say("0: ", half(42))
  let n = I64::parse('7') ?? die("not a number")
  say("1: ", half(n))
}
```

```text
0: 21
```

Run as `half.tsugi`, it then writes `half.tsugi line 2: odd: 7` to
standard error and ends with status 2.

- The file is named as the compiler was given it, and a module by its
  path from there: `tsugi run src/door.tsugi` says `src/door.tsugi`.
  Code that `eval` runs is `eval`.
- `die` is built in, like `exit`: it never returns, so it may stand where
  a value of any type is expected, and it is not a value. The names of
  its arguments may be left out, `die(2, m)`, but not given in another
  order.
- Perl's `die` ends with status 255 if nothing else tells it, but a WASI
  host such as wasmtime takes only 0 to 125, so tsugi's ends with 1.
- `warn` is a standard function and a value, but only a call by its name
  knows where it is: one through a value, `let w = warn` and then `w(x)`,
  writes `x` alone. A closure that calls it, `{ warn($0) }`, says where
  the closure is.
- `eprint` and `exit` are the two without the place.

## `array`

`array(n, f)` makes an array of `n` elements by asking `f` for each, in
order, with its index. Of `Byte`s that is [`Bytes`](Bytes.md).

```typescript
let main() {
  say("0: ", array(4) { $0 * 10 })
  say("1: ", array(3) { i in "ab"[0 ..< i] })
  say("2: ", array(26) { Byte(97 + $0) })
}
```

```text
0: [0, 10, 20, 30]
1: ["", "a", "ab"]
2: abcdefghijklmnopqrstuvwxyz
```

## `sequence`

Both forms come from Swift, and both make a sequence whose elements are
worked out one at a time, as they are asked for.

`sequence(first: x, next: f)` begins with `x`, and each element after
that is what `f` makes of the one before. It ends when `f` gives `nil`.

```typescript
let main() {
  let halves = sequence(first: 40) { n in
    if n > 1 { n / 2 } else { nil }
  }
  say(halves.map { $0 })

  // The path from a node of a tree up to its root.
  let parent = [3: 2, 2: 1, 1: 0]
  for node in sequence(first: 3, next: { parent[$0] }) { print(node) }
  say("")
}
```

```text
[40, 20, 10, 5, 2, 1]
3210
```

`sequence(state: s, next: f)` asks `f` for each element, handing it a
`var` that starts as `s` and is the same at every call. `f` keeps what
it must remember there: its parameter is declared `var`, so a number
does as well as an array or a struct.

```typescript
struct Countdown { .left:I64 }

let main() {
  let fibonacci = sequence(state: [0, 1]) { var s in
    let now = s[0]
    s[0] = s[1]
    s[1] = now + s[1]
    Option.some(now)
  }
  var small:[I64] = []
  for n in fibonacci {
    if n > 100 { break }
    small.push(n)
  }
  say("0: ", small)

  let down = sequence(state: Countdown(3), next: { var c in
    if c.left == 0 { return nil }
    c.left -= 1
    .some(c.left + 1)
  })
  say("1: ", down.map { $0 })
}
```

```text
0: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
1: [3, 2, 1]
```

- The result is an `Iterator<T>`, which is a `Sequence<T>`: `for` walks
  it, and `map`, `filter`, `reduce` and `flatMap` work on it. See
  [Sequence.md](Sequence.md).
- It is lazy. `fibonacci` above never ends, and that is fine as long as
  the loop that walks it does. `fibonacci.prefix(12)` takes the first
  twelve as an array. `map` and `filter` walk to the end, so on a
  sequence without one they never return; `fibonacci.lazy.map(f)` does
  not walk at all. See [`lazy`](Sequence.md#lazy).
- It is walked once. An iterator that has given its elements has no
  more to give; call `sequence` again for another walk.
- The first label, `first:` or `state:`, picks the form, and must be
  written. `next:` may be written, or its function given as a trailing
  closure.
- `sequence`, like `array`, cannot be redefined.

## `eval` and `global`

`eval(source)` checks a piece of tsugi, a `Text`, and runs it. It is
`global.eval(source)`: `global` is a `World`, a program apart from this
one that starts with the standard library and keeps what each `eval`
declares. `World()` makes another.

```typescript
let main() {
  say("0: ", eval("let square(n:I64):I64 { n * n }"))
  say("1: ", eval("square(12)"))
  say("2: ", global.eval("square(1.5)"))
  var fresh = World()
  say("3: ", fresh.eval("square(2)"))
}
```

```text
0: ok(())
1: ok(144)
2: err("1:8: argument 1 of `square` must be Int64, found Float64")
3: err("1:1: unknown function `square`")
```

A program has `World`, `eval` and `global`, and the compiler and
interpreter they need, only when it names one of them.
[World.md](World.md) has the rest.

## Values

`true` and `false` are the two values of [`Bool`](Bool.md). `nil` is the
`.none` of an [`Option`](Optional.md), and takes its type from where it
stands.

```typescript
let main() {
  let found:I64? = nil
  say("0: ", found)
  say("1: ", found ?? 0)
  say("2: ", true && !false)
}
```

```text
0: nil
1: 0
2: true
```

## Types and conversions

Every standard type is known by its bare name, and several by two:

| Types                                             | Page                                 |
| ------------------------------------------------- | ------------------------------------ |
| `I8` `I16` `I32` `I64`, `Int8` ... `Int64`        | [Integers.md](Integers.md)           |
| `U8` `U16` `U32` `U64`, `UInt8` ... `UInt64`      | [Integers.md](Integers.md)           |
| `BigInt`                                          | [BigInt.md](BigInt.md)               |
| `F32` `F64`, `Float32` `Float64`                  | [FloatingPoint.md](FloatingPoint.md) |
| `Bool`                                            | [Bool.md](Bool.md)                   |
| `Byte`, `Bytes`                                   | [Bytes.md](Bytes.md)                 |
| `Text`, `Grapheme`, `CodePoints`                  | [Text.md](Text.md)                   |
| `[T]`, `Array<T>`                                 | [Array.md](Array.md)                 |
| `[K:V]`, `Dict<K, V>`                              | [Dict.md](Dict.md)                     |
| `[T:]`, `Set<T>`                                  | [Set.md](Set.md)                     |
| `Range<I>`, `Stride<I>`                           | [Range.md](Range.md)                 |
| `RegExp`, `Match<T>`, `Matchable`                 | [RegExp.md](RegExp.md)               |
| `T?`, `Option<T>`                                 | [Optional.md](Optional.md)           |
| `Result<T, E>`, `FileError`                       | [Result.md](Result.md)               |
| `File`                                            | [File.md](File.md)                   |
| `Buffer<T>`, `Storable`, `VectorOf<Lane>`         | [Buffer.md](Buffer.md)               |
| `Promise<T>`, `Response`, `FetchError`            | [Promise.md](Promise.md)             |
| `JSON`, `JSONError`                               | [JSON.md](JSON.md)                   |
| `SION`, `SIONError`                               | [SION.md](SION.md)                   |
| `Date`                                            | [Date.md](Date.md)                   |
| `Duration`, `DurationParts`, `Elapsing`           | [Duration.md](Duration.md)           |
| `Sys`                                             | [Sys.md](Sys.md)                     |
| `Sequence<T>`, `Collection<T>`, `Iterator<T>`, `Lazy<T>` | [Sequence.md](Sequence.md)    |
| `()`, `Unit`                                      | [type.md](type.md)                   |
| `World`, `Value`                                  | [World.md](World.md)                 |
| `JSValue`, `JSWorld`, `JSConvertible`, with `--js` | [JavaScript.md](JavaScript.md)      |

and so is every standard trait: `Textable`, `Equatable`, `Comparable`,
`Hashable`, `Sequence`, `Arithmetic`, `Numeric`, `Integer`,
`FixedWidthInteger`, `SignedInteger`, `UnsignedInteger` and
`FloatingPoint`.
[trait.md](trait.md) has them.

A type's name, called, converts to it:

```typescript
let main() {
  say("0: ", I64(3.99))
  say("1: ", U8(200) &+ U8(100))
  say("2: ", F64(7) / 2.0)
  say("3: ", F64("1.5e3"))
  say("4: ", Byte(65))
  say("5: ", [3:, 1:, 3:].count)
}
```

```text
0: 3
1: 44
2: 3.5
3: 1500.0
4: A
5: 2
```

A conversion to an integer type traps when the number does not fit, as
`U8(200) + U8(100)` would; `&+` wraps around instead. The
[reference](reference.md#built-in-functions) has every conversion.
