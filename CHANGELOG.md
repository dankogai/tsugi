# Changelog

What changed in each release of tsugi, the newest first. Versions are as
[Semantic Versioning](https://semver.org) has them. Before 1.0.0 a release
that raises the middle number, as 0.2.0 does, may change the language so
that a program has to be changed too; this file will say how.

## 0.8.2, 2027-01-02

### Added

- **`x == nil` and `x != nil` are for every `T?`.** They were refused where two
  values of `T` cannot be compared: of a closure, an `Any`, a value of a trait,
  a struct that holds one of those, and a `T` of which nothing is known. See
  [Optional.md](documents/Optional.md).
- **A `Match`, a `Response` and a `DurationParts` are printed, compared and
  keys**, as a struct of a program's is, and so is a struct that holds one:
  `say(re.exec(s))`. A program that says itself how one of them is printed,
  compared or hashed, with `extend Response:Textable`, has to drop that.

### Fixed

- **`typenameOf(s)` of a value of a trait is the trait's name**, `Shape`, as
  `T.name` and `typenameOf([s])` have it. It was `Any`.
- **A number written first is of what an `await` after it gives.** With an `f`
  that gives an `I32`, `b ? 1 : await f()` is an `I32`, as `b ? await f() : 1`
  was, and so with `if` and `match`, and in an `async` closure. The error where
  the two sides do not fit named a `set` that no program wrote.
- **A number written first for a generic struct is of the field after it.**
  `Pair(1, x)` of a `struct Pair<T> { .a:T, .b:T }` and an `x` of `I32` is what
  `Pair(x, 1)` is, and so are `Complex(1.0, f)` with an `F32` and `Pair(nil, o)`
  with an optional `o`.
- Three messages say what to write. The patterns `I32(5)`, `Byte(97)` and, of a
  `Byte`, `97` name `5` and `'a'`; and `async var .name()` and `async get` say
  why there are none.

## 0.8.1, 2027-01-01

### Fixed

- **`r.value!` of a `Result` says what went wrong.** It stopped the program with
  "`!` found nil" and kept the reason to itself. It is "`!` found an error: disk
  full" now, where the error has a text, in a `World` too. See
  [Result.md](documents/Result.md#not-to-be-dropped).
- **A number written first is of what comes after it.** With an `x` of `I32`,
  `[x, 1]` compiled and `[1, x]` did not; nor did `b ? 1 : x`,
  `if b { 1 } else { x }`, `match n { 1 => 0, _ => x }`, `[1: 3, 2: x]`,
  `Set(1, x)`, `[[1, 2], [3, x]]` and `[(1, 2), (x, 3)]`. All do now, and so
  with any other type a number may be of: `[1.0, f]` of an `F32`, `[1, n]` of a
  `BigInt`, `[1.0, z]` of a `Complex`.
- **`[0] ++ xs` is of what `xs` is**, as `xs ++ [0]` was: with an `[I32]`, an
  `[F64?]`, a `[Byte]`, an `[[I32]]` or a `[Shape]` on the right.
- Four messages say what to write. `dog as Animal`, `let a:Any = 1` and a `Dog?`
  where an `Animal?` is wanted name `Animal(dog)`, `Any(...)` and
  `.map { Animal($0) }`, and the pattern `P { x: 1 }` names `P(x: p)`.

## 0.8.0, 2027-01-01

This release changes the language: five things that compiled do not any more.
The compiler finds each and says what to write.

### Changed

- **A `Result` that nothing looks at is an error.** `writeFile(path, data)` on
  its own failed without a word. Write `try writeFile(path, data)` to hand the
  failure on, `writeFile(path, data).value!` to stop the program at one, or
  `let _ = writeFile(path, data)` to let it be. See
  [Result.md](documents/Result.md#not-to-be-dropped).
- **`s.codepoints` is `s.codePoints`**, of a `Text` and of a `Grapheme`, as
  `Text::fromCodePoints` has it.
- **`import` is not a spelling of `use` any more.** Write `use`.
- An `if let` or a `while let` whose pattern fits whatever comes, as
  `if let (a, b) = (1, 2)`, is an error, as `if let a = 1` was: there is nothing
  to ask.
- `extend [Shape] { ... }` and `extend Array<Shape> { ... }`, with a trait's
  name, are an error, as with a struct's. They gave their functions to every
  array, `Shape` being taken for a name of the element's type. Write
  `extend Array<T:Shape> { ... }`.

### Added

- **A trait can be a type.** `var shapes:[Shape] = [Circle(1.0), Square(3.0)]`
  holds values of any types that have the trait, each with its own functions.
  A value of the trait becomes a `Shape` where one is wanted, and
  `Shape(x)` makes one elsewhere. `shapes[0].grow(2.0)` changes that one,
  `shapes[0] as Circle` is a `Circle?`, and a generic function
  `f<S:Shape>(s:S)` takes a `Shape` too. A trait with parameters is one of what
  they are given: `let all:[Sequence<I64>] = [[1, 2], 1 ... 4]`. Traits joined
  with `&` are one of what is of them all: `let x:Shape & Named = Square(3.0)`.
  Those of a trait that refines `Equatable` have `==`, and of one that refines
  `Hashable` are keys: `[Hashable:Text]` has keys of many types.
  A trait that asks for something of a type, for another `Self` or for a
  function with type parameters of its own can't be one. See
  [trait.md](documents/trait.md#a-trait-as-a-type).
- `s.replacedWith(re, f)` and `s.replacedAllWith(re, f)` of a `Text`, and
  `replaceWith` and `replaceAllWith`, which change a `var`. Where `replaced`,
  `replacedAll`, `replace` or `replaceAll` is given a function, of a `Text` or
  a `RegExp`, it is these: `s.replacedAll(/\d+/) { "<" ++ $0.text ++ ">" }`.

### Fixed

- The number that `reduce` begins with is of the type that its function wants:
  `xs.reduce(0) { $0 + $1 }` and `xs.reduce(0, +)` of an `[I32]`, a `[U8]` or a
  `[BigInt]` were refused, since the `0` was an `I64`.
- A `nil` given to a generic function waits for the other arguments, as a number
  does: `both(nil, n)` of an `n:I64?`.
- `tsugi run` that is killed ends its program too, with `--native` or without.
  The program ran on to its own end.
- `Any(x)` in a generic function, given an `Any`, made an `Any` that held
  another, whose `as` found nothing. It is the one given, as it is elsewhere.
- `typealias Ints = Sequence<I64>` names a type, and a bound `S:Ints` said
  "unknown trait"; it now says what `Ints` is.
- `I64<Bytes>(1)` and `Any<I64>(1)` took no notice of what is between `<` and
  `>`. They have no type parameters, and it is an error.
- `.n == k` is what `self.n == k` is, also where `n` is an optional, a
  `Complex`, an `[I32]` or a value of a trait: it was refused. So are `!=`, and
  `+`, `-`, `*`, `/` and `**` of a complex number and a real, `.z * r`.
- `[1] == xs` of an `[I32]` was refused where `xs == [1]` was not. So were a
  map, a set and a tuple written on the left.
- An `Any` where an `[I64]` is wanted says that `a as [I64]` is what it holds,
  if it is one, and a pattern `Sq(n)` for an `Any` says to ask by `as`.
  `Shape::area(x)`, of a trait, says to write `x.area()`.
- What is after `??` is called so where its type is wrong, and not a `match`
  arm; and `struct S { var .x:I64 }` is told that a field is written `.x:T`.
- [flowcontrol.md](documents/flowcontrol.md) said that a condition is a `Bool`
  and nothing else: a `0` and a `1` written out are too.

## 0.7.16, 2026-12-31

### Added

- `tsugi build --native FILE.tsugi [OUT]` writes a native program, and
  `tsugi run --native` runs one: the module is given to
  [tsugi-native](https://github.com/dankogai/tsugi-native), a project of its own
  that is installed apart. Where it is not in `PATH`, tsugi says so. See
  [reference.md](documents/reference.md#native-programs).

### Changed

- `tsugi` says `there is no option` of one that it does not know, and that an
  option goes before the file. Both were taken for files.
- Where the first branch of an `if`, or arm of a `match`, is no `Result` and a
  later one is, the error is at the first and tells of `.ok(x)`. An `else` that
  gives nothing is told of `.ok(())`.

### Fixed

- `tsugi build a.tsugi b.tsugi` wrote the module over `b.tsugi`. An output that
  ends in `.tsugi` is an error, and so is the source itself.
- A function in a named member of a tuple can be called by its name: `t.f(3)`
  where `t` is `(f:(I64):I64, n:I64)`.
- After a branch that does not come back, as `return` and `die(...)` do not, the
  next is told what is wanted: `if x > 0 { return .ok(1) } else { .ok(x) }`.
- `tsugi check .` stopped with an index out of range.
- A `RegExp` may repeat a group that holds only an assertion: `(?:^)*`,
  `(?:\B)?`.

## 0.7.15, 2026-12-31

### Added

- A path is a `Text` or `Bytes`, and so is what is written to a file:
  `writeFile(folder ++ "/a.txt", "tea")`. See
  [Toplevel.md](documents/Toplevel.md#files).

### Changed

- Two traits of a type that give a function of the same name, neither of them
  refining the other, are an error, where the one named first was taken without
  a word. The type settles it with one of its own. What a trait of the program
  gives goes before what one of the standard library does. See
  [trait.md](documents/trait.md#two-traits-that-give-the-same).
- A function that must give a `Result` and gives `()`, or what belongs in it, is
  told of `.ok(())`, `.ok(...)` or `.err(...)`, and `extend Stack` of a
  `Stack<T>` of `extend Stack<T>`.

### Fixed

- The `toText`, `equals` or `hashValue` that a trait gives was passed over for
  the one that a struct or a union has by itself. An `enum` keeps its own.
- A default for what a trait asks for was not there in another file unless it
  was exported, and the error named something that nobody had written.

## 0.7.14, 2026-12-31

### Added

- `try` at the top of a file, and a `main` that gives a `Result<(), E>`: an
  error is written and the program ends with the status 1. See
  [Toplevel.md](documents/Toplevel.md#try-at-the-top).
- `readDirectory(path)`, `fileInfo(path)`, `removeFile(path)` and
  `removeDirectory(path)`. See
  [Toplevel.md](documents/Toplevel.md#directories-and-what-is-at-a-path). A
  `Host` of one's own has `remove`, `list` and `info` for them, if it likes.
- Ranges of floats, `(0.0 ... 1.0).has(x)`, and floats in patterns:
  `match bmi { ..<18.5 => ..., 18.5 ..< 25.0 => ..., _ => ... }`. See
  [Range.md](documents/Range.md#floats).
- A default for what a trait asks for: the trait's extension may give a function
  that the trait has, and a type may have its own instead. See
  [trait.md](documents/trait.md#a-default-for-what-is-asked-for).

### Changed

- A slip in what other languages call a thing gets its name here, `xs.lenght` as
  `xs.length` does, and one in the name of a trait the trait that is meant.
- A bound of a type's parameter, `struct Heap<T:Comparable>`, is told where it
  goes: `extend Heap<T:Comparable> { ... }`.
- An index that is known not to be below zero, as the `i` of `for i in 0 ..< n`
  and `i + 1` are, is no longer asked whether it counts from the end. `nbody`
  takes two thirds of the time, what it took before `xs[-1]` came with 0.5.3,
  and `fannkuch` 6% less.

### Fixed

- `for i in a ... b` where `b` is `I64::max` stopped the program after its
  second last element.
- `count` of a range or a stride of more `U64`s than an `Int64` counts to
  stopped the program. It is `Int64::max`, as of an `Int64`'s.
- In a function of a `T:Solid`, where `Solid` refines `Shape` and gives the
  `area` that `Shape` asks for, a type's own `area` was passed over.

## 0.7.13, 2026-12-30

### Added

- `x << n` and `x <<= n` of any integer by an `Int64`, and `flags |= 1 << n`,
  where the `1` takes the type of `flags`. See
  [Integers.md](documents/Integers.md#bits).
- `xs.reduce(f)` with nothing to start from: it begins with the first element,
  and is `nil` where there is none. `xs.reduce(+)`, `names.reduce { ... }`.
- `xs.indices`, the range `0 ..< xs.count`, of any `Collection`.
- `.ok` alone in a pattern, for a choice whatever is in it: `match save() { .ok
  => ..., .err(e) => ... }`, `.some => ...`.

### Changed

- `xs.shift()` and `xs.unshift(x)` no longer move the other elements, so an
  array is a queue: 200,000 elements are taken off the front in 5 ms, which took
  3 seconds. An array type that a program never shifts is as it was.
- Calls nest a million deep under `tsugi run`, where they stopped after some ten
  thousand, and the compiler reads expressions that nest much deeper. In a
  JavaScript engine the depth is the engine's.
- `for i in r` of a range of `Int64` in a variable is counted through, some ten
  times as fast as before.
- A type named with a small letter, as in `struct point`, is told that such a
  name begins with a capital.

## 0.7.12, 2026-12-30

### Added

- A pattern for a `T` fits a `T?` everywhere: `match s.first { "a" => ...,
  nil => ..., _ => ... }`, `while let .num(x) = tokens.at(i)`, `(1, b)` on an
  `(I64?, I64)`. A name and `_` still take the whole optional. See
  [Optional.md](documents/Optional.md#taking-apart-what-is-in-it).
- `f()!` as a statement, where what `f` gives has to be there and is not looked
  at: `lines.next()!`, `writeFile(path, data).value!`.
- An assignment as an arm of a `match`, with no braces: `"+" => sum += n`.
- `&`, `|`, `~`, `<<` and `>>` in a function of a `T:BinaryInteger`, as in
  `n & T(1)`. A `FixedWidthInteger` is a `BinaryInteger` now. See
  [trait.md](documents/trait.md#the-number-traits).
- `s.lines()` of a `Text`, a `[Text]`.
- `c.uppercased()` and `c.lowercased()` of a `Grapheme`, a `Text`:
  `s[0].uppercased() ++ s[1...]`.

### Changed

- A type of a program's own that is a `FixedWidthInteger` has to be a
  `BinaryInteger` too, which asks for `bitAnd`, `bitOr`, `bitXor`, `bitNot`,
  `shiftLeft` and `shiftRight`.
- A program that extends `Text` with a `lines` of its own, or `Grapheme` with an
  `uppercased` or a `lowercased`, has to do without: they are there.

### Fixed

- A number written out on the left of `&`, `|` and `~` is of the type on the
  right, as it was the other way round: `1 | u`, and `u | 1 << 3`, of a `U8`.
  So is one before a field that is named alone, `1 + .count`.
- What is wrong is said better: `Color::red` names `Color.red`; a `<` of one's
  own names `Comparable` and `less`, and `==` `Equatable` and `equals`; a
  `toText` for an `enum` says that a `union` can have its own; and `!` after a
  `Result` names its `.value`.

## 0.7.11, 2026-12-30

### Added

- `T(0)` in a function of a `T:Numeric`: `T(n)` is the `Int64` `n` as a number of
  the type, whichever it is, and traps where the type has no such number.
  `T(0.5)` of a `T:FloatingPoint` is a `Float64` as one. So
  `let sum<T:Numeric>(xs:[T]):T { xs.reduce(T(0)) { $0 + $1 } }` needs no zero
  given. See [trait.md](documents/trait.md#the-number-traits).
- `e.ok(or: x)` of every optional, its value as a `Result`, or `.err(x)`:
  `try m[k].ok(or: .notFound)`. See
  [Optional.md](documents/Optional.md#with-a-reason-okor).
- `m[1]` and `m["year"]` of a `Match`, what the group of that number or name
  matched.
- `n.popcount()`, `n.leadingZeros()` and `n.trailingZeros()` of every integer of a
  fixed size.
- A closure after a type, `Iterator<I64> { ... }` or `Button(title: "OK") { ... }`,
  is the last of what makes a value of it, as it is a function's last argument.
- What `try` is given is told how the function fails, so that `.ok(or: .notFound)`
  after it needs no name of the type.
- More of what is written another way is pointed to: `zip(xs, ys)`,
  `s.matchAll(re)`, `s.match(re)`, `s.test(re)`, `s.search(re)`, `s.indexOf(re)`,
  `a.subtracting(b)`, `array(4, 0.0)`, and `try` on a `T?` in a function that
  returns a `Result`.

### Fixed

- The message for `x.0` where `x` may be `nil` called the member `_0`, and that for
  `CodePoints` named a property that there is not, `text.codePoints`.

### Changed

- **A type of your own that is `Numeric` needs `fromI64`** besides `abs`: `extend
  Money:Numeric` has `let ::fromI64(x:I64):Money { ... }` too, the number `x` as
  one of the type. An `Integer` had to have it already, and has it in its
  extension for `Numeric` now.
- The first entry of a map or a set is found at once, however many were removed
  before it: a map of 50,000 entries that is emptied from the front took half a
  minute, and takes a hundredth of a second.
- A `Text` counts its graphemes once, and keeps the place it was last asked for:
  `s.count` again costs nothing, and a loop over `s[i]` or `s[i ..< i + 3]` goes
  through `s` once.

## 0.7.10, 2026-12-30

### Added

- `s.grouped(by: f)` of every sequence, a map of its elements in groups by what
  `f` gives for each, and `s.partitioned(by: f)`, those `f` is `true` of and the
  others. See [Sequence.md](documents/Sequence.md#in-groups).
- `m.mapValues(f)` of a map, a map of the same keys.
- `indexOf`, `lastIndexOf`, `findIndex`, `findLast` and `findLastIndex` of every
  `Collection`, a `Buffer`, a range, a map and a set too; an array had them. Of a
  range `indexOf` takes no walk.
- A `Promise`, a `Random` and a `World` are `Textable`: `Promise(waiting)` or
  `Promise(resolved)`, `Random()` or `Random(stream)`, and `World()`. `eval`
  shows them so too, and not what they are made of.

### Fixed

- `m.map { (k, v) in v.count }`, a closure of two values where one tuple is
  given, said "cannot infer the type of the value before `.count`" if its body
  needed a type. It says that `{ ((k, v)) in ... }` takes a tuple apart, as it did
  of any other body.

### Changed

- `map`, `filter`, `reduce`, `min`, `max`, `every`, `find` and the like of a
  `Buffer` are as quick as an array's: they took several times as long.
- A program that adds a `grouped`, a `partitioned`, a `mapValues` or one of the
  five above to every sequence, map or Collection, or makes a `Promise`, a
  `Random` or a `World` `Textable`, is told that there is one.

## 0.7.9, 2026-12-29

### Added

- Numbers out of `Bytes` and into them: `U32(bytes: b, at: 4)`, the same as
  `U32::fromBytes(b, at: 4)`, and `n.toBytes()`, of every integer type of a
  fixed size, `F32`, `F64`, `Byte` and the vectors. The lowest byte comes first,
  or the highest with `bigEndian: true`. See
  [Bytes.md](documents/Bytes.md#numbers).
- `f.lines()` of a `File`, its lines one by one, however large it is. See
  [File.md](documents/File.md#line-by-line).
- `xs.chunks(size: n)` of every sequence, its elements `n` at a time in arrays;
  of a `Lazy` it is a `Lazy`.
- A `Buffer` and a `File` are `Textable`, `Buffer(3)` and `File(open)`, and so
  is a struct that holds one. `eval` shows them so too, and not what they are
  made of.
- `w.vector(at: i)` of a `Buffer` needs no type beside it, as only one vector
  has such lanes. `{ w[$0] }` needs none either: what is in `[]` is an `I64`
  where nothing else says what it is, if the type has a subscript of one.

### Fixed

- `Buffer<I32>(count: 3)` and `Buffer<I32>(3, 4)` were told that a `Buffer` has
  no constructor. The message says what makes one, `Buffer(count)`, and that of
  `File(path)` says `File::open(path)`.
- A file that ends right after the `[` of an `xs[` stopped the compiler with
  "index out of range". It says that the `[` is not closed.

### Changed

- A program that adds a `chunks` of its own to every array or sequence, a
  `lines` to `File`, or a `fromBytes` to a type of numbers, is told that there is
  one, and needs another name for it.

## 0.7.8, 2026-12-29

### Added

- `File`, an open file that is read and written in pieces, so that it may be
  larger than what fits in memory: `File::open(path)`, `File::open(path,
  writing: true)`, `File::create(path)`, `f.count`, `f.read(at: i, count: n)`,
  `f.write(data)`, `f.write(data, at: i)` and `f.close()`. `for page in
  f.chunks(size: n) { ... }` goes through all of it, `n` bytes at a time. See
  [File.md](documents/File.md). `readFile` and `writeFile` stay as they are. A
  program with a type `File` of its own keeps it.
- `Buffer<T>`, a block of up to nearly 4 GiB of numbers or vectors, for what is
  too large for an array: `let w = Buffer<F32>(1_000_000_000)`. `w[i] = x`,
  `w.fill(x)`, `w.copy(from: v)`, `w.vector(at: i)` and `w.setVector(v, at: i)`
  work on it in place, and it is a `Collection<T>`. A copy of it is the same
  block, and `w.free()` gives it back. A `File` is read right into one,
  `f.read(at: i, into: w)`, and written from one, `f.write(from: w)`. See
  [Buffer.md](documents/Buffer.md). A program with a type `Buffer` of its own
  keeps it.
- Any name given to an argument may pick the function, not only the first: with
  a `fillTo(n:I64, from:I64)`, `tank.fill(from: 1, to: 5)` calls it as
  `tank.fill(to: 5, from: 1)` does. It was an error.
- A host of `host/tsugi.js` may have an `open`, which opens a file for that.
  Those of Deno, Node and Bun do; one without it works as before.

### Fixed

- `eval("U64::max")` gave `.int(-1)`, and showed `-1`. A `U64` past the greatest
  `I64` is now a `Value` of its own, `.uint(18446744073709551615)`, and shows as
  its number, in an array or a struct too. Every other integer is an `.int`, as
  before. A `match` of a `Value` that names every choice, with no `_`, needs an
  arm for `.uint(n)`.

## 0.7.7, 2026-12-29

### Added

- A default value may use what is declared before it: `let area(w:F64, h:F64 =
  w)`, `struct Box { .w:F64, .h:F64 = .w }` and `.rect(w:F64, h:F64 = w)`. See
  [Function.md](documents/Function.md#a-default-that-uses-a-parameter). In a
  default, a parameter now hides a top-level variable of its name.
- Functions declared one after another in a body can call each other. See
  [Function.md](documents/Function.md#functions-that-call-each-other). Among
  them, a name that a later one has is now that one, and not a function at the
  top of the file.
- Every sequence has `s.find(f)` and `s.includes(x)`, which only arrays, ranges,
  Bytes and Text had: sets, maps, iterators, lazy ones and your own. See
  [Sequence.md](documents/Sequence.md#what-every-sequence-has). A program that
  gives every sequence a `find` or an `includes` of its own, or `[T:]` an
  `includes`, has to delete it or give it another name.

### Changed

- Small programs compile in about 0.39 s where it was 0.46, and the compiler
  itself in 4.0 s where it was 4.5. The heap that the compiler begins with
  is 1.5 GiB now, and compiling a large program takes that much memory.
- More errors say what to write: `if x = 3`, `if n` of an `I64?`, `for i in 3`,
  `say()`, a parameter or a field with no type, a `struct` inside a function, `x`
  where it is `.x`, a name that is declared further down, and a missing comma
  between parameters, in a tuple or after the default of a field.

## 0.7.6, 2026-12-28

### Added

- `if let (a, b) = found` and `if let Point(x: a) = found` take apart a tuple
  or a struct that is in an optional, and so do `if var` and `while let`.
  `.some((a, b))` may be written as before. See
  [Optional.md](documents/Optional.md#taking-apart-what-is-in-it).
- `F64::parse(s)` and `F32::parse(s)`, the float that all of `s` is, or `nil`.
  See [FloatingPoint.md](documents/FloatingPoint.md#or-nil-f64parsetext). A
  program that declares a `parse` of its own on `F64` or `F32` has to delete it
  or give it another name.

### Changed

- More errors say what to write: a choice that is nearly one of the type wanted,
  `let s:Shape = .circl(1)`; `Level.usual`, which is `Level::usual`; `a.v` of a
  link, whose value is `a^`; and a missing comma in an array or a map of several
  lines. "`S` does not implement `Textable`" says which field or choice is why.

### Fixed

- A struct or a union with a type parameter may have an empty map or set for a
  default, `struct Table<K, V> { .rows:[K:V] = [:] }`. `K` has to be `Hashable`
  where the default is used. It was an error at the declaration.
- An `async` function or closure may end in a command, as any other may:
  `async let add(n:I64) { xs.push(n) }`.
- A `;` may follow a function declared inside another, as the reference says.
- An error about a RegExp where a pattern is wanted shows all of it.

## 0.7.5, 2026-12-28

### Fixed

- A copy of a variable changed after it was taken, a `let` too, if it was taken
  while a function was changing a part of the variable: `h.c.more({ k = h })`,
  where `more` is declared `var`, went on changing `k.c`, and what the closure
  changed of `h.c` after that was lost. So it was with a parameter declared
  `var`, `work(var h.c, f)`. Earlier releases do it too.
- A variable given together with a part of it is read as it was: `h` in
  `h.a.c.with(h)` and in `f(var h.c, h)` changed while the function ran.
- A closure left by a function that was given a part of a variable while
  something was changing that part, as `leave(var h.c)` in `h.c.more { ... }`
  or `leave(var self)`, has a value of its own. It went on changing `h.c`.
- `f(var self)` in a closure gives `self` what `f` makes of it, also if `f` has
  given its parameter another value. The closure alone saw that one.
- `eval` loses nothing any more of what a closure changes of a variable at the
  top of a file, or of a field or an element, while a function declared `var` is
  called on it. If the variable is given another value meanwhile, the function
  goes on with the one it had, as in a program.

## 0.7.4, 2026-12-28

### Added

- A parameter with no name, `let f(_:T, opt:U):R { ... }`: it is given by its
  place alone, and the body calls it `$0`. A
  [constructor](documents/struct.md#constructors) may have one, so `Angle(x)`,
  `Angle(degrees: x)` and `Angle(turns: x)` can be three. See
  [Function.md](documents/Function.md#a-parameter-with-no-name).
- `.record` and `.choice` of a `Value` have a `shown`, the text of one whose
  type has a `toText` of its own.

### Changed

- `eval` shows a value as `say` does, by the `toText` of its type:
  `ok(2026-01-01T00:00:00Z)`. It was `ok(Date(epoch: 1767225600.0))`, and so of
  a `Duration`, a `Complex`, a `JSON`, a range, a RegExp and any type of a
  program's.
- A library for JavaScript takes a number where an `F64` or an `F32` is
  declared, and nothing else: `twice("2")` is a `TypeError`. It was 4.
- The product of two `Complex<F64>` takes half the time it did.
- `examples/mandelbrot` is written with `Complex`.
- A closure that a function declared `var` leaves has a value of its own once the
  function has ended: after `let add = a.adder()`, `add(1)` does not change `a`.
  It did, and changed whatever `a` had been copied to as well (see below). While
  the function runs they share `self`, as before. See
  [Function.md](documents/Function.md#what-a-closure-can-use).
- More errors say what to write: Text where Bytes are wanted and the reverse,
  a number where a Text is, `65` for a `Byte`; `say(x, end: "")`; a line that
  begins with `.map`; fields with no comma between them; `f<I64>(3)`; a function
  with a body in a `trait`; `"a", "b" =>` in a `match`; `JSON(text)`; and fields
  that do not fit, where the type has constructors.

### Fixed

- `tsugi` reads and writes files two directories up and more, `../../x.tsugi`.
  It could not when run by wasmtime.
- `eval` lost what a closure changed of `self` in a function declared `var`:
  `xs.map { .n += $0 }` left `n` as it was. So was what a closure changed of a
  local variable while a function declared `var` was called on it. Of a variable
  at the top of a file, and of a field, `eval` still loses that.
- A closure that a function declared `var` gave back changed copies of the
  variable: `let f = a.adder(); let b = a; f(1)` changed `b`, a `let`. So did
  one given a field, an element or a top-level variable, `keep(var a.b)`.
- `eval` takes and gives a link: `Link(5)` was an error of the interpreter's
  own, and so was any use of a variable that held one.
- `let x = f() ?? return` at the top of a file, and `try` there, say that they
  are outside of a function.

## 0.7.3, 2026-12-28

### Changed

- An array takes less than 1.5 GiB in a program for wasmtime, as wasmtime has no
  room for a larger one: it traps, `cannot make an array of that size`, with the
  line. wasmtime stopped the program in its own words, with no line.
- `I64(hex: s)` is `I64::fromHex(s)` where a program has given `I64` that
  function, as it is of any other type.
- What an error says of a value of another type tells what makes one of it:
  `I64(x)` of an `I32`, `??` and `!` of an `I64?`, `await` of a `Promise<I64>`.
- The end of a file that comes too early says which bracket is still open: "the
  `{` of line 2 is not closed".
- An integer that is too large for an `I64` says what holds it, a `UInt64` or a
  BigInt with an `n` after it.
- `[1, 2].joined(separator: ", ")` says that integers are not joined, and that
  `.map { $0.toText() }` makes Texts of them. It said that the separator should
  be an `I64`.
- `Array(repeating: 0, count: 3)` says that `array(n) { i in ... }` makes one.
  It spoke of a `fromRepeating` that nobody had written.

### Fixed

- A module at a URL in double quotes is fetched. `tsugi fetch` did not see it,
  and the build said that it had not been fetched.
- `I64(foo: x)`, and so any integer type, `Byte`, `array` and `exit`, took a
  value by a name that is none of theirs, in silence: `I64(hex: "12")` was 12.
  It is an error.

## 0.7.2, 2026-12-27

### Added

- The path of a module may stand in double quotes: `use shapes from
  "./geometry.tsugi"`.
- The [tour](documents/tour.md) tells of libraries for JavaScript, and of one
  `extend` for several traits.

### Changed

- In a program built with `--js`, and in a library, an array of more than a
  gigabyte traps, `cannot make an array of that size`, with the line. The
  JavaScript engine has none as large, and said so in words of its own.
- An array given to a library where it takes a `Bytes` is called one:
  "JavaScript gave an array where a Bytes was declared".
- A function that a library gives to JavaScript has its own name there, `area`
  and not `$area`, which is what a list of calls shows.

### Fixed

- `tsugi run` said that `calls nest too deeply` of an array too large to make:
  `array(1000000000) { $0 }`. It says now that it cannot make one of that size.
- A library that uses a JavaScript module and is built into another directory
  finds it: `out/shapes.js` imports `../clock.js`, and no longer `./clock.js`.

## 0.7.1, 2026-12-27

### Added

- One `extend` for several traits: `extend Square: Shape & Named { ... }` holds
  what each of them asks for.
- A library built with `--lib --js` has default values: `pow(3)` of
  `pow(x:F64, by:F64 = 2.0)` is 9, and the `.d.ts` file says `by?: number`.
- A library gives out what `export let` of a variable holds: a function, `export
  let add = { (x:F64, y:F64):F64 in x + y }`, and with `--js` a value, `export
  let pi = 3.14`. They were left out in silence.

### Changed

- In a library an exported variable that JavaScript can't have is an error, as
  such a function was: an array, a `var`, and without `--js` a value.
- A number that is no whole one of its type is a `TypeError` in a library built
  with `--js`, "JavaScript gave 256 where an integer from 0 to 255 was
  declared". It was an `Error`.
- `tsugi build --lib --js shapes.tsugi shapes.js` takes the name for that of all
  three files. It wrote the module into `shapes.js`.

### Fixed

- A BigInt that doesn't fit an `I64` or a `U64` is a `TypeError` with `--js`,
  given to a library or by a JavaScript module. It was cut to 64 bits in
  silence: `2n ** 64n` came in as 0.
- `Date::now()` had digits that the clock never gave, `47.1030002Z`, in a
  JavaScript engine.
- A library with an exported `then` is an error. `import()` of it never ended.
- What goes wrong at the top of a library's file, as `[1, 2][5]` does, rejects
  the `import` with what tsugi says of it, with `--js`. It could be "unreachable"
  and no more.
- A library with a `BigInt` literal of more than 64 bits did not open.

## 0.7.0, 2026-12-27

### Added

- `tsugi build --lib` makes a library: a WebAssembly module whose functions,
  those that the main file declares with `export let`, JavaScript calls. They
  take and give numbers and `Bool`s. See [library.md](documents/library.md).
- `tsugi build --lib --js` writes `shapes.js` beside `shapes.wasm`, which a page,
  Deno, Node and Bun import as it is, and `shapes.d.ts` with its types. A
  `Text`, a `Bytes`, a `BigInt`, a `JSValue` and a `Promise` cross too, a
  mistake is an `Error` with its message, and the library may use JavaScript
  modules. `examples/mandelbrot` is one with a page.
- `library` of the host, `host/tsugi.js`, makes one ready that prints, and tells
  what stops a function as an `Error`.

### Changed

- **Traits are joined with `&`, no longer `+`:** `trait Shape: Named & Textable`
  and `<T:Hashable & Textable>`, as a type has to be both. A program that joins
  them with `+` has to be changed, and the error says so.
- A module has only what it uses of the runtime, of WASI's functions and of
  core's variables: `say('hello')` is 1.7 kB rather than 12.7, and the
  compiler itself 4.2 MB rather than 5.3.

## 0.6.8, 2026-12-27

### Added

- An operator is a function after a `=` too: `let add:(I64, I64):I64 = +`.
- `xs[...]` is all of `xs`, and `xs[...] = ys` puts `ys` in its place.
- Errors that say what to write: a function that says no result and ends in a
  value, or in `return` of one, is told the `:Float64` that belongs after its
  parameters; where a sum of floats begins with `0`, in `xs.reduce(0, +)` or in
  a `var total = 0`, that it is to be `0.0`; and where a name is given that no
  parameter has, which names there are.
- The VS Code extension colors names with emoji in them, `🍣`.

### Changed

- `T.name`, the name of a type, is a `Text` and no longer `Bytes`, and so is
  `a.typeName` of an `Any`. `T.name.bytes` is what it was.
- A Text written out as the last thing in a function that says no result,
  `let hi() { "hi" }`, is an error, as a number there was. It was let go in
  silence.
- `xs.flatMap(f)` of an array, where `f` gives ranges, is 3 to 4 times as fast.

### Fixed

- `T.name` stopped the program where the name was not in ASCII, as `T犬` is.
- `xs.reduce(720, / )`, with a space, and `["div": /, "add": +]` were read as
  regular expressions.

## 0.6.7, 2026-12-27

### Added

- An operator is a function where one is wanted: `xs.reduce(0, +)`,
  `xs.sorted(by: >)`. See
  [Function.md](documents/Function.md#an-operator-as-a-function).
- `max` and `min` of more than two values, `max(1, 2, 3)`, and of those of a
  sequence, `max(...xs)`.
- `r.value` of a `Result<T, E>`, a `T?`: the value, or `nil` of an `.err(e)`. See
  [Result.md](documents/Result.md#as-an-optional).
- `_` may be the name of more than one parameter, `{ _, _ in 0 }`, and of more
  than one variable at the top of a file.
- [names.md](documents/names.md), a page on names in any script, and on `_`.
- [return.tsugi](examples/return.tsugi), an example with each function written
  with `return` and without it, and more of `return` in the documents, which
  hardly showed that it may stand at the end of a function.
- Errors that say what to do: of a closure after a call at the head of a `for`,
  an `if`, a `while` or a `match`, which goes in parentheses,
  `for x in (xs.sorted { $0 > $1 }) { ... }`; and of `where` after a function or
  an extension, for which there is `<T:Comparable>`.

### Changed

- `_` cannot be read: `let _ = 3` and then `say(_)` was 3, and is an error.
- An extension of `Result` that declares a `.value` of its own is an error, now
  that there is one.
- `map`, `filter`, `reduce` and `toArray` of a range are 3 to 10 times as fast,
  and `zip` of two arrays 4 times. `xs.sorted()` of an array is 15 percent
  faster than it was, and of one of ten elements 3 times as fast.

### Fixed

- What an error advises of `[1, 2.5, 3]` is `write 1.0`, of the first number that
  is no float, and not `write 3.0`.

## 0.6.6, 2026-12-27

### Added

- An `if` and a `while` take more than one condition: `if let a = x, let b = y`,
  `if let a = x, a > 2`, `while n > 0, let line = readLine()`. And `if let x` is
  `if let x = x`. See
  [Optional.md](documents/Optional.md#more-than-one-condition).
- What changes an array changes a slice of it where it is:
  `xs[0 ..< 2].sort()`, `xs[0 ..< 2][0] = 9`, and so with `Bytes` and with a
  type's own subscript of a `Range`. See
  [Array.md](documents/Array.md#in-the-middle).
- `flatMap` takes a function that gives a `U?`, and leaves the `nil`s out:
  `["1", "x", "3"].flatMap { I64::parse($0) }` is `[1, 3]`.
- `parts.joined()` puts nothing between the parts.
- `max(1, 2)` and `min("a", "b")`: of any two of a `Comparable` type, where
  they were of floats alone.
- [flowcontrol.md](documents/flowcontrol.md), a page on `if`, `match`, `for`,
  `while` and what leaves them.
- Errors that say what to do: `did you mean` of a name with one slip in it, be
  it of a variable, a function, a field, a parameter, a choice or a type; what
  makes a float of an integer, `write 3.0` or `F64(n)`; of `guard` and of
  `for ... where`; and of an `if` without an `else` where its value is wanted.

### Changed

- `flatMap` of an array with a function that gives arrays takes about a sixth of
  the time it took.
- `let v = if c { "a" }` is an error, as `let v = if c { 1 }` was: without an
  `else` there is no value to give. It made `v` a `()`, and the Text was lost.

### Fixed

- `(xs[0], y) = (4, 5)` of a `[U8]`: a number, an array, a map, a closure or a
  `nil` written there is of the type of what it is assigned to, as after
  `xs[0] =`.
- A trait as the type of a field was an `unknown type`; the error says that it is
  a trait.

## 0.6.5, 2026-12-26

### Added

- `xs[1 ..< 3] = ys` puts the elements of `ys`, more or fewer, in the place of
  those of the slice, as `xs.splice` does, and `xs[1 ..< 3] ++= ys` puts them
  after it. See [Array.md](documents/Array.md#in-the-middle).
- `Dict(...pairs)` is the map of any sequence of pairs, and
  `Dict((k, v), (k, v))` that of those. See [Dict.md](documents/Dict.md).
- A type may give `++` a function, `let ::(infix ++)(a:Self, b:Self):Self`,
  and a trait may ask for one. It is the method `concat`, as `+` is `plus`.
- `LinkedList<T>` has `xs ++ ys` and `xs[a ..< b] = ys`.
- Errors that say what to do: of `{ (k, v) in ... }` where one tuple is given,
  which is taken apart by `{ ((k, v)) in ... }`; of `x++`, `do { } while`, `->`,
  `throw`, `catch`, `impl` and `defer`; of `Double`, `List`, `HashMap` and other
  names of types elsewhere, and of `hasPrefix`, `split`, `join`, `toString` and
  the like; and of a struct that is given what one of its other constructors
  takes, as `LinkedList([1, 2])`.

### Changed

- What an array does by itself no longer goes through an `Iterator`. Of 100,000
  integers in wasmtime, `map` and `filter` take about a quarter of the time
  they took, `reduce`, `reversed`, `min`, `max`, `every` and `some` a tenth,
  `unshift` and `slice` less than a seventh, and a `splice` in the middle a
  third.
- A long array of optionals, tuples or arrays that is written out no longer
  keeps wasmtime busy before the program starts: 4,000 tuples took it 4.3 s,
  and take 0.6 s.

### Fixed

- A function with type parameters that was given too many arguments could stop
  the compiler in TypeScript, where it now says how many it takes.
- `cs.joined(1, 2)` of graphemes spoke of a `graphemesJoined`, which is the
  compiler's own name.

## 0.6.4, 2026-12-26

### Added

- The module [linkedlist](modules/linkedlist.md): `LinkedList<T>`, which works
  as a `[T]` does and shares its cells with its copies, and
  [how it does](benchmark/arrayvslinkedlist.md) against one.
- `Self` in the fields of a `struct` and the choices of a `union` is the type
  that is declared: `struct Cell<T> { .element:T, .next:Self^? }`.
- `[1, nil, 3]` is an `[I64?]`, and `["a": 1, "b": nil]` a `[Text:I64?]`, as
  `if` and `match` have done with a `nil` beside something else. So is
  `[2, x]` of an `x` that is an `I64?`, where only `[x, 2]` was. And
  `[[:], ["a": 1]]` takes the types of the empty map from the other.
- Ranges of Graphemes: `"a"..."z"` is a pattern for a `Grapheme`, with one end
  or two, and a value that `has(c)`. See
  [Range.md](documents/Range.md#graphemes).
- What is wanted of what a closure gives says what it takes, if it is
  arithmetic on that: `let xs:[U8] = [1, 2].map { $0 + 1 }`. And
  `array(3) { 0 }` is of what is wanted of it.
- `(1 ..< 5).includes(x)` works out nothing but the two ends, as `has(x)` does.
- Errors that say what to do: of a value that may be `nil`, as in
  `m['a'] += 1`; of a function that nobody called, `say(m.keys)`; of a function
  inside the braces of a `struct`; and of names that other languages use,
  `length`, `append`, `forEach`, `toUpperCase`, `println` and `null`.

### Changed

- The commands and what makes a new `Text` in upper and lower case have the
  names Swift gives the latter. The old names are errors that say so:

  | 0.6.3                         | 0.6.4                               |
  | ----------------------------- | ----------------------------------- |
  | `s.uppered()` `s.lowered()`   | `s.uppercased()` `s.lowercased()`   |
  | `s.upper()` `s.lower()`       | `s.uppercase()` `s.lowercase()`     |

## 0.6.3, 2026-12-26

### Added

- `Text::fromCodePoints(0x6b21, 0x1f600)`, of any number of code points, and
  a number written out there needs no `U32(...)`. One sequence of them is
  still taken: `Text::fromCodePoints(s.codepoints)`.
- An array, a set, a map or a range written out takes its elements' type from
  what is asked of a type parameter: with `f<S:Sequence<U8>>(xs:S)`,
  `f([1, 2])`, `f([1:, 2:])` and `f(1 ..< 5)`, which were errors. So does one
  that is spread, `let xs:[U8] = [...(1 ..< 5)]`.
- And from what is wanted of a function or a property of it:
  `let xs:[U8] = [1, 2].reversed()`, `let n:U8 = [1, 2].first ?? 0`.
- A `Text` literal of one grapheme is a `Grapheme` where one is wanted:
  `s[0] == "a"`, `match c { "a" => ... }`, `counts["a"]`. `Grapheme("a")` is
  one anywhere.
- A `Grapheme` where a `Text` is wanted is the `Text` of it: `"x" ++ c`,
  `t ++= c`, `s.includes(c)`, `I64(c)`, which all needed `c.string`.

### Changed

- `Character` is `Grapheme` now, the type of an element of a `Text`. A program
  that writes `Character` has to be changed, and an error says so. The
  documents and the messages say grapheme, code point or byte, whichever is
  meant.
- `s.graphemes` is a `[Grapheme]`, and was a `[Text]`. Where an array of Texts
  is needed, it is `s.graphemes.map { $0.string }`.
- What is wrong with an argument of a variadic parameter is said of that
  argument, "argument 2 of `f` must be ...", and not of an "array element"
  that nobody wrote.

## 0.6.2, 2026-12-26

### Added

- A member of a tuple in a `var` can be assigned to and changed, as a field
  can: `t.0 = 5`, `t.name += 1`, `t.1.push(2)`, `f(var t.0)`. See
  [Tuple.md](documents/Tuple.md).
- `xs[await f()] = v`, as `xs[await f()] += v` was taken before.
- A `;` may stand after a function in an `extend`, as in a trait:
  `extend P { let .a():I64 { 1 }; let .b():I64 { 2 } }`.

### Changed

- The place that an assignment or a call changes is found before the value is
  worked out, and an index below zero is counted from the end as it was then.
  `xs[-1] = f()`, where `f` pushes to `xs`, changed the new last element, and
  now changes the one that was last. The same holds for `xs[-1] += f()`,
  `xs[k].n = f()` where `f` changes `k`, `xs[-1].push(f())` and
  `add(var xs[-1], f())`, which put what it had changed back over the new one.
- Changing or reading what a property gives copies nothing either where it names
  an element at a place written out, `{ .rows[0] }` or `{ .rows[-1] }`, or where
  one of the type names a top-level variable, `get ::all:[T] { store }`.

### Fixed

- A property that a module does not export could be changed in place from
  another file, `s.rows.push(1)`, where it only names a field. So could one
  whose `set` alone is not exported.
- `g[k].push(await f())`, where `k` is a `var` or a call, pushed to a copy, and
  what it pushed was lost. So it was with `m[k]!` and `r^`.
- `f(var xs, await g())` was refused.
- `a?.b?.xs[k] += await f()` was refused, or was more than the compiler could
  write out.

## 0.6.1, 2026-12-26

### Changed

- What finds the target of `+=`, `++=`, `??=` and the like is worked out once,
  and before the value: `xs[next()] += 1` calls `next` once. It was worked out
  twice, so that where `next` gave another number each time one element was read
  and another written.
- Every name in an `extend` or a trait begins with `.` or `::`. One without
  either was of the type, and `get p:I64 { ... }` for `get .p:I64 { ... }` was
  taken without a word. It is an error now, which shows both. Write
  `let ::k = 5` where there was `let k = 5`, and `let ::f()` where there was
  `let f()`.
- Changing what a property or a subscript gives copies nothing where its `get`
  and `set` only name a field, `{ .xs }` and `{ .xs = v }`, or an element of
  one, `{ .xs[i] }`: `b.list.push(i)`, 80,000 times over, took 5 s and takes
  0.02 s. Nor does reading it, with a `set` or without one, make the next change
  copy the whole. A place out of range in what such a subscript reads is
  reported where the subscript is used, and not in its `get`.

### Fixed

- Declaring a property a second time says that there is a property of that name
  already, and not a function.

## 0.6.0, 2026-12-25

### Added

- `Collection`, a trait: a sequence with a `count` that gives the element at any
  place without a walk, `c.at(i)`. The first is at 0 and the last at -1, and
  where there is none it is `nil`. Arrays, `Bytes`, maps, sets, ranges, their
  strides and the bits of an integer are Collections; `Text`, `Iterator` and
  `Lazy` are not. See [Sequence.md](documents/Sequence.md#collection).
- A trait may refine one that has type parameters:
  `trait Collection<Element>: Sequence<Element>`. See
  [trait.md](documents/trait.md#refining-a-trait).
- `people.sorted { $0.age < $1.age }`, with no `by`, of elements that are not
  `Comparable` too, and so `sort`, `min` and `max`.
- `s.splitted(re)` of a `Text` by a `RegExp`; and `replaced`, `replacedAll`,
  `replace` and `replaceAll` of a `Text` take a `Text` in place of the
  `RegExp`, `s.replaced("o", with: "0")`, and put the other there as it is.
- `x ??= y` gives an optional a value where it has none, and only then works out
  `y`: `m[k] ??= []`. See [Optional.md](documents/Optional.md).
- `m[k] = v` of a map takes a `v` that may be missing, and with `nil` takes the
  key out. A map whose values may be `nil` keeps a `nil`, as it did. See
  [Dict.md](documents/Dict.md).
- What a property or a subscript with a `set` gives is changed in place:
  `b.at.n = 4`, `b.near! += 1`, `b.xs.push(3)`, `rows[0].push(3)`. See
  [reference.md](documents/reference.md#properties).

### Changed

- A property and a subscript are declared with `get` and `set`, and no longer
  with `let` and `var`, which are for what is kept or called. A `set` names what
  it is given itself, where it was `newValue`:

  | Was                                    | Is                                 |
  | -------------------------------------- | ---------------------------------- |
  | `let .x:T { ... }`, `let .x:T = e`     | `get .x:T { ... }`                 |
  | `var .x:T { get { ... } set { ... } }` | `get .x:T { ... }` and `set .x=v:T { ... }` |
  | `let ([i:I64]):T { ... }`              | `get ([i:I64]):T { ... }`          |
  | `var ([i:I64]):T { get { ... } set { ... } }` | `get ([i:I64]):T { ... }` and `set ([i:I64])=v:T { ... }` |
  | `let .x:T` and `var .x:T` of a trait   | `get .x:T`, and `set .x=v:T` with it |
  | `let ::x = e` in an extension for a trait | `get ::x { e }`                 |
  | `let ::x:T = e` in one of a generic type | `get ::x:T { e }`                |

  So are those of the type, `get ::x:T`, and those outside an `extend`,
  `get Type.x:T`. A program with the old form does not compile, and the error
  shows the new one. `let ::x = e` in the extension of a type that is not
  generic is the variable it was, and nothing that reads or assigns to a
  property is to be changed. See
  [struct.md](documents/struct.md#functions-and-properties).
- A `set` may be kept to its file where its `get` is exported:
  `export get .x:T { ... }` and `set .x=v:T { ... }`.
- `++=` puts what is added at the end of what is there in a field or an element
  too, `w.out ++= t` and `rows[i] ++= [x]`, and so does `s = s ++ t ++ u`,
  where nothing else holds it. 200,000 times over took one second to eleven,
  and takes a fiftieth of one.
- `picked()` of a range, a map or a set no longer makes an array of it first.
- What an extension of a trait gives comes before what one of a trait that it
  refines gives by the same name, whichever the type was given first.
- `Collection` is in the place of `Ended`, which the standard library had for
  itself.

### Fixed

- What `toText()` of `Bytes` past ASCII says on stopping named `escape()`, which
  is `escaped()` since 0.5.4.
- `bs.find('b')`, `bs.findFrom('b', 1)` and `xs.contains(x)` are errors that say
  what to write: `indexOf`, and `includes` or `has`.
- `a/.b`, with no space, is `a / .b`. It was an error.
- `(t.f)(4)` calls the function that a property `f` gives. It was refused, as
  `t.f(4)` still is, which now says so.
- Assigning to a property with no `set` says that it has none.

## 0.5.4, 2026-12-25

### Added

- An end of a slice below zero counts from the last place, as an index does:
  `xs[2 ... -2]` is `xs[2...xs.count - 2]`, `xs[..< -1]` is all but the last,
  and `xs.sliced(1, -1)` all but the first and the last, of an array, `Bytes`
  and, with a range, a `Text`. It traps if there are too few. A start below zero
  traps, as it did. See [Range.md](documents/Range.md#a-slice).
- `T::parse(s, radix: 16)` of a type parameter `T:Integer`, and there too `s`
  may be a `Text`.
- A property of the type itself that is worked out, `let ::name:T { ... }`, and
  one that can be assigned to, `var ::name:T { get { ... } set { ... } }`, read
  and set as `Type::name`. See
  [struct.md](documents/struct.md#functions-and-properties).
- `Type::name += 1`, of such a property and of a variable of the type.
- `xs[... -2]`, a range with no start before an end with a sign. `...-` is one
  operator, as it was, and the error says to put a space in it.
- `xs.pushed(x)`, `unshifted`, `spliced`, `sliced` and `picked`, of every
  sequence but a `Text`, which has `sliced`, and `inserted` and `removed` of sets and `removed` of maps: the new
  value that `push` and the rest would make of it. See
  [Sequence.md](documents/Sequence.md#in-order).
- `xs.slice(a, b)`, `xs.shift()` and `xs.pick()`, which change the array: the
  first leaves only the slice, and the others take out the first element, or
  one at random, and give it. Sets and maps have `pick` too.
- The same of `Text`, `s.trim()`, `s.upper()` and so on, and `trim` and `escape`
  of `Bytes`: each changes a `var`. There is none for `unescaped`, which may be
  `nil`.
- The sets and maps of the modules `hashTrie` and `critBitTree` have the pairs
  too: `pushed`, `inserted`, `removed` and `pick`.
- `bs.lastIndexOf(part)` and `bs.includes(part)` of `Bytes`, where `part` is
  `Bytes` or a `Byte`, as it may be for `indexOf` and `splitted`.
- `s.replaced(re, with: t)` and `s.replacedAll(re, with: t)` of a `Text`, and
  `s.replace` and `s.replaceAll`, which change a `var`. See
  [Text.md](documents/Text.md#changing-in-place).
- `extend [T] { ... }` for `extend Array<T>`, `extend [T:]` for `Set<T>`, and
  `extend [Byte]` for `Bytes`.
- `s[1...]`, `s[a ..< b]` of any sequence, and lazily of a lazy one.
- An error for changing what is a `let`, or held by nothing, names what gives
  a new one: `` `sorted` gives a new one ``.

### Changed

- **A command changes what it is called on, and the past tense makes a new
  value**, throughout. So what gives a new one is renamed, and the old name
  is an error on a `let`:

  | 0.5.3                                      | 0.5.4                                          |
  | ------------------------------------------ | ---------------------------------------------- |
  | `xs.slice(a, b)`                           | `xs.sliced(a, b)`, or `xs[a ..< b]`            |
  | `xs.shift()` `xs.shift(n)`                 | `xs[1...]` `xs[n...]`, which trap if too short |
  | `xs.randomElement()`                       | `xs.picked()`                                  |
  | `s.trim()` `trimStart` `trimEnd`           | `trimmed` `trimmedStart` `trimmedEnd`          |
  | `s.upper()` `lower` `title` `fold`         | `uppered` `lowered` `titled` `folded`          |
  | `s.ucfirst()` `lcfirst`                    | `ucfirsted` `lcfirsted`                        |
  | `s.normalize()` `repeat`                   | `normalized` `repeated`                        |
  | `s.padStart(n)` `padEnd`                   | `paddedStart` `paddedEnd`                      |
  | `s.escape()` `unescape`                    | `escaped` `unescaped`                          |
  | `json.removing(k)`, and of a `SION`        | `removed`                                      |

  On a `var` the old name changes it, and `let t = s.trim()` is an error which
  says that `trimmed` gives a new one. So is a new value that is not used,
  `xs.sorted()` by itself, and what `filter`, `prefix`, `zip`, `joined`,
  `splitted`, `union` and the like give, and `re.replace(s, with: t)`.
- `s ++= t` of a `Text` puts `t` at its end where nothing else holds `s`: a Text
  made in a loop, 200,000 characters one by one, took a second and takes a
  thirtieth.

- **`Bytes` is `[Byte]`**, one type by two names. So `Bytes` can be changed as an
  array can, `b[i] = 'x'`, `b.push('x')`, `b.splice(1, 2)`, and a `[Byte]` is
  written as `Bytes` are: `say(['a', 'b'])` of `Byte`s is `ab`, and traps if one
  is past ASCII. `bytes(xs)` is no longer needed, and gives `xs`. What looked for
  a part has the names that a `Text` and an array have:

  | 0.5.3                  | 0.5.4                        |
  | ---------------------- | ---------------------------- |
  | `bs.find(part)`        | `bs.indexOf(part)`           |
  | `bs.findFrom(part, i)` | `bs.indexOf(part, from: i)`  |

  `bs.find(f)` is that of every array, the first `Byte` of which `f` is true. The
  same `Bytes` written twice are one object, `'a' === 'a'`. See
  [Bytes.md](documents/Bytes.md).
- **A `Text` is no array**, but one value, as a string of JavaScript's is. It has
  no `reversed`, `sorted`, `shuffled`, `picked`, `pushed`, `unshifted` or
  `spliced`: `Text(s.toArray().reversed())` is its characters the other way
  round. It is walked as before, by `for`, `map`, `filter` and the rest.
- **What changes a value gives nothing**, but for `pop`, `shift` and `pick`, which
  give the element that they take out. `xs.splice(i, n)` gave the elements it
  took, which are `xs[i ..< i + n]` before, and `push`, `insert` and `remove` of
  a set, `remove` of a map, and `set` of a map of the two modules gave a `Bool`:
  ask `s.has(x)` before.
- `Person::name` is no longer a function of the values for a property `name`
  of theirs, which 0.5.3 made it: `Type::name` is a property of the type, and
  `value.name` one of its value. Write `people.map { $0.name }`. The example
  that 0.5.3 gave below did not work for a field.
- Nor is `Point::norm` one for a function `norm` that is declared with a dot,
  passed on or called: write `points.map { $0.norm() }` and `p.norm()`. So
  `Text::trim`, `F64::sqrt(x)` and `I64::plus` are errors that say what to
  write. A function declared with `::` is a value under its full name, as it
  was, and the function of an operator is one: `reduce(0, I64::(infix +))`.
- `xs.slice(0, n)`, now `sliced`, with an `n` below zero trapped, and
  `xs[0..<n]` was empty. Both count from the end now.
- A type that a program makes an `Integer` has to have `parseRadix(s, radix)`
  beside `parse(s)`.

### Fixed

- An array in an array that `++`, `++=` or a slice had copied was still the same
  one: after `let b = a ++ [[2]]`, `a[0][0] = 9` changed `b` as well.
- `struct S { ... }` in a program that has an `enum` was an error, "type
  parameter `S` shadows a type".
- The names of the arguments of the built-in `slice` and `push` were not looked
  at: `xs.slice(foo: 1, bar: 3)` was taken.
- A function declared `var` that gave its `self` to one that changes it did
  nothing where `self` is a number, a `Bool`, an optional or a value of
  an `enum` or a `union`. It is an error now: there is nothing in such a value
  to change.

## 0.5.3, 2026-12-24

### Added

- Several patterns for one arm of a `match`, with `|` between them:
  `.red | .green => "warm"`, `0 | 1 => n`, `.circle(n) | .square(n) => n`.
  They can stand inside another pattern and in `if let` too, and each binds
  the same names. See the [reference](documents/reference.md#patterns).
- `Color::all` of an `enum` is a `[Color]` of every choice, and
  `Color::parse("red")` the one of a name, a `Color?`. An `enum` that has an
  `all` or a `parse` of its own keeps it. See
  [type.md](documents/type.md#enum).
- An index below zero counts from the end: `xs[-1]` is `xs[xs.count - 1]`, to
  read and to assign to, of an array, `Bytes`, a `Text`, a `JSON` and a `SION`.
- `s.last` and `s.isEmpty` of every [sequence](documents/Sequence.md).
- `s.min(by: f)` and `s.max(by: f)`, in the order that `f` says, as
  `s.sorted(by: f)` has it.
- `I64::parse("ff", radix: 16)`, of every integer type and `BigInt`, reads what
  `n.toText(radix: 16)` writes.
- `I64::parse` and the others read a `Text` as well as `Bytes`.
- A property is a function by the name of its type, as a function of the type's
  values was: `people.map(Person::name)`.

### Changed

- `xs[-1]` trapped, and is the last element now. An index still traps before
  the first, below `-xs.count`.
- Of a field that a type does not have the compiler says
  `` `[Int64]` has no field `length` ``. It said that a value of the type has no
  fields, though it has a `count`.
- What is wanted of a call of a generic function says what is wanted of its
  arguments, as it did for a struct: with `id<T>(x:T):T`, `let n:U8 = id(3)`
  and `let n:I64? = id(nil)` were errors, and so was
  `let p:Promise<I64?> = Promise::resolved(3)`. See the
  [reference](documents/reference.md#type-inference).
- Where the compiler cannot tell which type a `.some`, `.ok` or `.err` is of,
  it names the one that is most often meant: `` write `Type.some`, as in
  `Option.some` ``.

### Fixed

- A range with no end before a guard, `5... if n > 7 => ...`, was an error.
- An `enum` with a choice whose name is not ASCII, `.春`, did not compile.
- `Person::name`, of a property, made a module that no host accepts.
- A program that ends inside of a call or an array, `say(` or `[1,`, stopped the
  compiler with `index out of range`. It is told `expected an expression, found
  end of file`. The same in what a `World` evaluates ended the program that
  evaluates it, and is an `.err` now.
- The documents said that `let j:JSON? = 1` is an error. It has been
  `.some(1)` since 0.4.3.

## 0.5.2, 2026-12-24

### Added

- **`JSWorld` evaluates JavaScript**, in a program built with `--js`, as a
  `World` does tsugi: `var js = JSWorld()`, and then `js.eval("let n = 1")`
  and `js.eval("n + 1")`, each a `Result<JSValue, Text>`. What a piece
  declares is there for the next, `let` and `const` too.
  `JSValue::eval("6 * 7")` evaluates a piece alone. See
  [JavaScript.md](documents/JavaScript.md#evaluating-javascript).
- A `JSValue` can be made and looked into: `JSValue(x)` of a `F64`, `Bool`,
  `Text`, `Bytes` or `BigInt`, and `v.number`, `v.bool`, `v.text`, `v.bytes`
  and `v.bigInt`, each `nil` if `v` is no such thing. `f.call([1, "a"])`
  calls a function, and is a `Result<JSValue, Text>`.
- `await v.promise()` waits for the Promise that a `JSValue` is, and is a
  `Result<JSValue, Text>`: one that is rejected is an `.err`. See
  [JavaScript.md](documents/JavaScript.md#awaiting-one).
- A type with a `::fromBigIntLiteral` can be made of a BigInt that is written
  out, `3n`, where it is wanted, as with `::fromIntegerLiteral` of a `3`.
  `JSValue` has it: `f.call([3n])`.

### Changed

- `JSValue` in a program built without `--js` is told what it needs:
  `` `JSValue` needs a JavaScript engine: build with `--js` ``. It was an
  unknown type.
- `say` of a `JSValue` that JavaScript's `String` cannot make text of, such as
  `Object.create(null)`, writes `an object`. It ended the program.

### Fixed

- `JSValue()` was compiled to a module that no engine would load. It is an
  error now.
- A program that has a function `eval` or `global` of a type of its own,
  `Money::eval(x)`, no longer carries the library of the tsugi `eval`, which
  is over two megabytes.

## 0.5.1, 2026-12-23

### Changed

- **A closure called where it is written has the types of what it is given**:
  `{ x in x * x }(2.5)` is `6.25` and `{ x in x * x }(2n)` is `4n`. Both were
  errors, since `x` was taken to be an `Int64`. A closure with a name still
  has one type, settled at its `let`.
- `-9223372036854775808`, the smallest integer, can be written as it is. It
  was "integer literal too large" anywhere but in a pattern.
- A `;` may follow any declaration at the top of a file, also one that ends in
  `}`: `struct P { .x:I64 }; say(1)`.
- What is called as a constructor and has none is told what makes a value:
  `` `JSON` has no constructor: `JSON.number(...)` makes one ``, and likewise of
  `Option`, `Result`, any other union or enum, a map and a `Character`. The
  messages for a map, a `Character` and a `World` spoke of fields that no
  program can give.

### Fixed

- The inner workings of a map, a `World` and a `Random`, such as `m.hashes`,
  could be read by a program. They were never documented, and are hidden now.

## 0.5.0, 2026-12-23

A program has to be changed only if it has one of these, which are errors now:

- an arm of a `match` that is never reached, because the arms before it take
  all that it fits. Delete it; or put it before them, if it was meant to be
  taken.
- an integer in a pattern that is not of the type matched, as `300` for a
  `U8`, which nothing could be. Delete that arm.
- an extension of its own of `FloatingPoint` that gives `isNaN`, `isInfinite`,
  `isFinite` or `isZero`, which every `FloatingPoint` now has. Delete those.

### Added

- **A trait may ask for a constructor**, `let ::(count:I64):Self`, which may
  also return a `Self?` or a `Result<Self, E>`. A generic function makes a value
  of its type parameter with it, `T(count: 3)`, and what the trait's own
  extension gives does so with `Self(count: 3)`. A struct whose fields have
  the names asked for, and defaults if there are more, keeps the promise with
  an empty extension.
- **A closure takes a tuple or a struct apart** where it is given one:
  `pairs.map { ((a, b)) in a * b }`, `points.map { (Point(x, y)) in x - y }`,
  and beside other parameters, `{ (sum, (a, b)) in sum + a * b }`.
- **A `BigInt` in a pattern**: `match n { 0n => ..., -3n => ..., _ => ... }`,
  and `3` where one is matched is `3n`.
- **Every `FloatingPoint` has `isNaN`, `isInfinite`, `isFinite` and `isZero`**,
  so that a generic function can ask. A type of a program's own that
  implements the trait has them without a change to it.

### Changed

- **An arm of a `match` that is never reached is an error**: "this arm is never
  reached: those before it take all it fits". It looks as deep as the patterns
  do: after `(1, _)` and `(_, true)` the arm `(1, true)` is one. An arm with a
  guard takes nothing for certain, so what is after it may be the same.
- An integer in a pattern that is not of the type matched is an error, as an end
  of a range has been: "integer literal is out of range for UInt8". It had
  been a pattern that nothing fits.

### Fixed

- `===` of two `BigInt`s in what [`eval`](documents/World.md) evaluates is
  whether they are the same number. It had been `false` but for one and the
  same value.
- What makes a value of a type may be followed by `?`: `Even(4)?.n`, where a
  constructor returns a `Self?`. It had been taken for the name of a type.
- `Array(3)`, `Unit(3)` and `Row(3)`, of an alias of an array, are told what
  makes one: "`Array` has no constructor: `[a, b]` makes one". They had been
  told of the choices of a union.
- What the compiler says of a type written for a value tells better how to
  make one: `` `x^` `` of `Link`, `` `a...b` `` of `Range` and
  `` `async { ... }` `` of `Promise`, where it had said `Link(...)` and so on;
  and of a union or an enum one of its choices, `` `Color.red` is one ``,
  where it had said nothing. Of `Sys`, which is only a name for its
  functions, it no longer says that `Sys(...)` makes one.
- `Bytes(3)` is told what `Bytes` can be made of: "no constructor of `Bytes`
  takes this: it has `(base64:)`, `(hex:)`, `(percent:)`". It had been told
  of the choices of a union.

## 0.4.7, 2026-12-23

A program has to be changed only if it writes the name of a type for a value
of it, or a value for its type, as this says: write `Counter()`, and `Self()`
for `Self`; and for the name of the type `Counter.name`, not `Counter().name`.

### Fixed

- The name of a type is not a value. `Counter`, where every field has a
  default value, had been taken for `Counter()`, and `Counter.n` for
  `Counter().n`. Now it is an error, and is said to be one wherever a type is
  written for a value or for a function, as in `xs.map(Point)`:
  `` `Point` is a type, not a value: `Point(...)` makes one ``. It had been
  "missing field `x` of `Point`". Of `Array` it says that `[a, b]` makes one,
  and of `Dict` that `[k: v]` does. So it is with `Self`, which in an
  extension of `Counter` had been taken for `Self()`.
- `Counter()` is not a type. `Counter().name` had been the name of the type,
  also of a struct with a field `name`; now it is that field.

## 0.4.6, 2026-12-22

No program has to be changed, but for one whose `Box<I8>(many: xs)` is given
what does not fit its type arguments, as the last part of this says.

### Added

- **A closure that a `let` names is called as a declared function is.** After
  `let f = { (x:F64, y:F64 = 4.0) in sqrt(x * x + y * y) }`:
  - its arguments may be given by name, `f(y: 4.0, x: 3.0)`;
  - its last parameters may have default values, `f(3.0)`, which in a body
    may use what is there;
  - its last one may be variadic, `let sum = { (xs:I64...) in ... }`.

  So may those of a function declared with `let` in a body. Only a generic
  function still has to be declared at the top of a file or for a type.
- **A guard for an arm of a `match`**, `n if n > 4 => ...`: the arm is taken
  if its pattern fits and what follows `if` is true, and otherwise the arms
  after it are tried. It covers nothing, so the arms without one must cover
  every value.
- **Constructors**, functions of a type that have no name:
  `let ::(arg:F64, abs:F64):Self { ... }` makes `Point(abs: 2.0, arg: 0.0)`
  one.
  - The names of the values, in any order, say which one is meant, so that a
    type may have several. That a call could be of two is an error where they
    are declared.
  - One returns a `Self`, a `Self?` or a `Result<Self, E>`.
  - One whose parameters have the names of all the fields takes their place, so
    that a struct can check what it is made of. Only the file that declares the
    struct may then write `Point { x: 1.0, y: 2.0 }` or change a field of one,
    `p.x = 3.0`.
  - Structs, unions, enums, and the types of the library may have them.
- **`Self(x, y)` and `Self { x: 1 }`** make a value of the type that is
  extended, as its name does, `let .flip():Self { Self(.y, .x) }`.

### Changed

- The type of nothing is `()` in what the compiler says, as `[T]`, `[K:V]` and
  `T?` were already: `` `f` must return Int64, found () ``. So it is in the name
  of a type, `Result<(), E>.name`, and in the documents. `Unit` is still its
  name where one is wanted, `extend Unit`.
- What a message says a `for`, an index, a `push` or a `try` can take is
  written so too: ``a `[T]` or a `[K:V]` ``, not "an Array or a Dict".

### Fixed

- In an `async` function of a type, a choice before an `await` in the same
  expression may be given what a function returns, `area(.circle(f()),
  await n)`, and may stand in an array, `total([.circle(2), .none],
  await n)`, without its union's name. In any `async` function so may a
  choice with nothing given to it, `area(.none, await n)`, and one that waits
  itself, `area(.circle(await m), await n)`.
- An argument given by name to a function that has no parameters is said to
  be that, `` `f` has no parameter `x` ``.
- `T(x)` of a struct whose `T::from` returns something else than a `T`, as a
  `T?` or a `Result`, is what it returns. It had been taken for a `T`, and the
  program could not be run.
- `T(x)` is `T::fromText(x)`, or what `x` is where it is a number written out,
  also of a struct that has neither `from` nor `fromReal`.
- The type arguments in `Box<I8>(many: [1, 2])`, which is
  `Box<I8>::fromMany([1, 2])`, are kept, and what is given has to fit them:
  they had been dropped without a word. So has it in `Box<I8>([1, 2])`, which
  is `Box<I8>::from([1, 2])`.
- `x.max` of an integer `x` says in both compilers that `max` belongs to the
  type.

## 0.4.5, 2026-12-22

No program has to be changed.

### Added

- **`let Point(x, y) = p`** names the fields of a struct, as
  `let (a, b) = pair` does the members of a tuple: in order or by name,
  `let Point(x: a) = p`, with `var` for `let`, at the top of a file, and in
  `for Point(x, y) in ps`.

### Fixed

- A message about a number that is out of place quotes it as it is written.
  Of `1.5` it gave the bits, ``found `4609434218613702656 1069547520` ``,
  and of `0x1F` the decimal.
- In an `async` function of a type, `.circle(2)` before an `await` in the
  same expression, `area(.circle(2), await n)`, is a choice of the union
  that is wanted, where it was taken for a function of the type. In any
  `async` function it may be given a `var` there, `.circle(r)`.

## 0.4.4, 2026-12-22

No program has to be changed.

### Added

- **A pattern for a struct**, written as it is made: `Point(x: 0, y: y)` in
  `match`, `if let` and `while let`, and inside other patterns. Fields not
  named are not looked at, and `Point(x, y)` takes them in order.

### Changed

- **A `match` whose arms cover everything is accepted, however deep its
  patterns go.** `.some(.some(x))`, `.some(nil)` and `nil` cover an
  `I64??`, and `(true, _)`, `(_, true)` and `(false, false)` two `Bool`s.
  An arm used to count only if all inside its choice was a name or `_`, and
  a tuple always needed a catch-all arm.
- The error for a `match` that leaves something out names it as a pattern
  that can be put in as an arm: `` `match` does not cover
  `(.green, .blue)` ``, and `.circle(_)` where it said `.circle`.
- **A float of many digits is read faster**: `F64(text)`, and `JSON::parse`
  with it, takes under half a microsecond for one of 17 digits, where it
  took 2.7, and for one with a large exponent, where it took 8. `F32(text)`
  goes the same way. What is read is the nearest float, as before.

## 0.4.3, 2026-12-21

No program has to be changed, unless it gives `Option` a `map` or a
`flatMap` of its own, or `Result` one of those, a `mapError` or a
`flatMapError`, or has a function or a property of `self` written
`.name` where a `T?` is wanted.

### Added

- `var name? = value` declares an optional of what the value is:
  `var n? = 1` is an `Int64?`, and `var m? = n` an `Int64?` too.
- **`map` and `flatMap` of an optional and of a `Result`**, which make
  each a monad, and `mapError` and `flatMapError` of a `Result`, as Swift
  names them: `half(12).flatMap(half)` is `.some(3)`, and
  `r.mapError(f)` has what `try` wants of a function with another `E`.
  A program that has its own in an `extend` is told, ``error: `Option`
  already has a function `map` ``, and can leave it out or name it
  otherwise.
- `JSON::parse(text, strict: true)` reads JSON alone, as RFC 8259 has
  it, where `JSON::parse(text)` reads JSON5 too: a comment, a comma
  after the last value, a key without quotes, a string in `'`, a number
  such as `+1`, `.5`, `01` or `0x1F`, and an escape such as `\x41` are
  each a syntax error that says where it is.
- `modules/critBitTree.tsugi`: crit-bit trees, maps and sets kept in the
  order of their keys, after Dan Kogai's swift-critbittree. `CBTDict` and
  `CBTSet` are trees of nodes, which share what their copies have in
  common; `CBADict` and `CBASet` keep the same tree in arrays, and
  remember the order the keys came in. Their keys are `CritBitKey`: the
  integers, the floats, in IEEE 754's total order with every NaN one key
  and the last, `Bool`, `Bytes`, `Text`, and a type of one's own that
  says what its bits are. `t.withPrefix(p)` is the entries whose
  keys begin with `p`.
- `modules/hashTrie.tsugi`: `HashTrieDict` and `HashTrieSet`, CHAMP hash
  tries after the `TreeDictionary` and `TreeSet` of Apple's
  swift-collections: maps and sets of `Hashable` keys whose copies cost
  nothing and share all they have in common.

### Changed

- **A `T` where a `T?` is wanted is put in `.some(...)`**, as in Swift:
  `let n:I64? = 1` is `let n:I64? = .some(1)`, and so are an assignment,
  an argument, a returned value, a field, an element and the `set` of a
  property or a subscript, so `t[k] = v` works on the maps of
  `critBitTree` and `hashTrie` as `m[k] = v` does on a `[K:V]`. A `T` is
  put in two where a `T??` is wanted, and a `T?` in one, beside a `nil`
  too, and `f(1)` of `let f<T>(x:T?)` has
  `T` an `Int64`. Beside an optional, the other side of an `if`, of
  `c ? a : b` or of `==`, and the other arms of a `match`, are put in
  `.some(...)` too: `c ? 1 : o` and `o == 1` compile.
- **`.name` where a `T?` is wanted is a choice of `T`** when `T` has one
  of that name, as where a `T` is wanted, and as Swift has it:
  `let c:Color? = .red`. It was a function or a property of `self`
  before, which is now written `self.name()` there; core's regular
  expressions had three.
- **`tsugi run` begins a program with a heap of 1 GiB**, not 256 MiB.
  wasmtime makes a heap larger only when what is asked for does not fit
  after collecting, and so a program that kept near half of it collected
  again and again, each time for little. One that makes little takes a
  few megabytes more.
- **Maps take less to make and to walk.** A map of eight entries or fewer
  has no hash table, and looks for a key among its hashes. A map written
  out with its keys, as `["id": 1, "name": n]`, is made at once, and
  `for (k, v) in m` walks the entries where they are, with no tuple and
  no closure for each. A `Text` written out is made once, however often
  it is used.
- **`for x in s` over a `[K:]` walks the set's keys where they are**, as
  one over a `[K:V]` does, with no closure called for each: a set takes
  as long as the keys of a map. Ten walks of a million `Int64` took
  572 ms in wasmtime and take 30, and of a million `Text` 622 and 46; in
  V8, 105 and 13, and 142 and 28.
- **A float is written as text in less time.** One that 15 digits or
  fewer write, as `0.1` and `1500.0`, is found by multiplying by a power
  of ten and dividing again, and one of 17, as `1.0 / 3.0`, by Grisu3, as
  V8 has it; both took the long way of exact decimal digits, which is
  left for the one in some two hundred that Grisu3 is not sure of. The
  text is the same as before. 400,000 floats took 1.24 s and take 0.14;
  `1.0 / 3.0` and the like take a fifth of the time they did.
- **`s ++= x` on a variable of Bytes puts `x` in place**: the variable
  keeps room at its end, twice as much whenever it runs out, where each
  `++=` copied the whole into new Bytes. 400,000 numbers written one
  after another took 24 s and take 0.10.
- **`splitted` and `joined` of Bytes take a fourth and a fifth of the
  time.** `joined`, and that of `Text`, makes Bytes of the whole length
  once and copies the parts into them, and `splitted` walks the text
  once.
- **`+`, `-` and `*` of Int64 are worked out and checked where they are
  written**, not by a call: a product makes one only when a side does
  not fit in 32 bits. fib of benchmark/general took 3.6 times C's time in
  wasmtime and 2.2 in V8, and took 2.3 and 1.0 with this alone.
- **`for i in r.stride(by: n)` counts through the integers**, with no
  closure called for each. sieve of benchmark/general took 6.06 s in
  wasmtime, and 0.86 with this alone.
- **An array is read and changed with fewer calls**: `a[i]` is read
  where it is, its bounds checked as before, and `a[i].f += v` makes one
  call where it made six. nbody of benchmark/general took 1.09 s in
  wasmtime, and 0.49 with this alone.
- **JSON is read and written in less time.** `JSON::parse` cuts out a
  string that has no escape at once, and makes each object of its keys
  and values at the end; `JSON::stringify` writes a whole number by its
  digits. The json task of benchmark/general took 3.5 s as `tsugi run`
  ran it, and takes 1.1 now; in V8, 0.76 s and 0.45 now.
- **`m[k] = (m[k] ?? 0) + 1` looks for `k` once**, not twice: so does
  any `m[k] = v` whose `v` reads `m[k]` and calls nothing, where `m` is
  a variable, `k` a variable or written out, and a key of a type that
  core hashes. `m[k] ?? d` there makes no optional, where `d` is a
  variable or written out. A map's table finds its slot by a shift and
  a mask, not a division.
- **`x >> 16` and `x << 3` are one instruction** where the count is
  written out and less than the width of `x`, rather than a call that
  works out Swift's smart shift.
- **A loop that only indexes a local Array asks once whether anything
  else holds it**, before the loop, and copies it there if need be,
  rather than at each `a[i] = v` in it. That is a loop in which `a` is
  only read by `a[i]` and changed by `a[i] = v`: given to nothing else,
  given no new value, captured by no lambda and not made in the loop.
  `a[i] = v` puts the element in place rather than calling a function
  of the runtime's, and so does `-x` of an Int64. fannkuch of
  benchmark/general took 0.84 s in wasmtime and takes 0.37.
- **So does a loop that changes fields of elements, `a[k].f = v`**, and
  each element `a[k]` whose `k` it does not change, if `k` is in range;
  so does one of a top-level Array, where the loop calls nothing but
  core's functions of numbers. `a.count` in the loop is no use that
  stops it. Statements in a row that change fields of the same element,
  whose values call no code of the program's and read no whole element,
  ask once. `$T.uniqueAt` is worked out where it is, not called, and a
  function of core's that is one instruction, as `.sqrt()` is, is that
  instruction. nbody of benchmark/general took 0.46 s in wasmtime and
  takes 0.18.
- **A function of core's given a lambda that captures nothing calls it
  by name**, not through the closure: the call has an instance of the
  function of its own, as does a call that function makes with the
  lambda in turn. That is a lambda written in the call, as in
  `xs.map { $0 * 2 }`, or the default of a parameter, as `.sort()` has.
  wasmtime takes much longer over a call through a closure than over
  one by name. sort of benchmark/general took 0.65 s in wasmtime and
  takes 0.27; the compiler builds itself 6% faster.
- **`m[k] = (m[k] ?? 0) + 1` puts a count found where it is**: when the
  map holds numbers, the new value is worked out first, an entry that
  is there takes it in place, and only a new key goes to `mapPut`, so a
  map that is a top-level variable is no longer put in a box for each.
  `mapFind` and `mapValueOr` are no longer lent a map whose key core
  hashes, as they reach nothing of the program's.
- **`joined` with a separator of one byte** makes its Bytes full of
  that byte, with `bytesFill`, a new function of the runtime's, and
  copies only the parts. wordcount of benchmark/general took 0.37 s in
  wasmtime and takes 0.34.
- **A RegExp search tries only where a match can begin**: when each way
  from the start of a pattern takes a unit by a literal or a set first,
  the bytes a match can begin with are found as it is compiled, and a
  search skips any other. Text that is ASCII with no CR before a LF, and
  any text in bytes mode, is read a byte a unit, with no table of where
  each unit begins; and a search makes no new arrays for each place it
  tries. regex of benchmark/general took 8.2 times C's time in wasmtime
  and takes 1.5; in V8, 0.7 rather than 4.2.
- **A number in decimal is written by the runtime**: `decimalBelow`, a
  new function of the runtime's, counts the digits and writes them into
  Bytes of that length, where they were pushed one by one into an
  array, each after a call that divides, which was then reversed and
  copied; a UInt64 that an Int64 can hold takes it too. Digits with no
  sign or prefix before them are no longer copied again. stringbuild of
  benchmark/general took 5.9 times C's time in wasmtime and takes 1.7;
  in V8, 1.4 rather than 4.2.
- **An array of small elements is packed**: an Array of Bool, Byte, I8
  or U8 keeps each element in one byte, of I16 or U16 in two, and of I32
  or U32 in four, where each took the eight of an i64, or a Bool the
  four of an i32; read, it is widened as before. JSON's reader reads a
  number of 15 digits or fewer at once, as the long way would, and
  looks at the first byte before it makes `true`, `false`, `null`,
  `Infinity` or `NaN` to compare with. json of benchmark/general took
  4.8 times C's time in wasmtime and takes 2.1, as the run now fits the
  heap with no collection; in V8, 1.2 rather than 2.1. sieve, an array
  of 5 * 10^7 Bools, takes 2.3 and 1.7 rather than 3.5 and 2.6.

### Fixed

- A stride whose step is near the least or the greatest Int64 has all of
  its integers. `(0...I64::max).stride(by: I64::max)` had one, `0`, and
  has two; `(I64::min..<0).stride(by: I64::min)` stopped the program,
  and is `[-1]`.
- A program run on Deno writes all of what it prints. Deno may take less
  than it is given at once, and the rest was not written: a line of
  580 KB lost 26 KB.

## 0.4.2, 2026-12-19

### Clearer errors

- A method by its name before 0.4.0, taken as a value without a call,
  says what it is now, as a call of it does: `5.text` says ``a value of
  type Int64 has no fields; `text` is `toText` since 0.4.0``.
- A trait written where a type is asked for says so: `let x:Textable`,
  `Textable::toText(5)` and `Textable(1)` say ``error: `Textable` is a
  trait, not a type``. They said ``unknown type `Textable` `` or
  ``unknown constructor `Textable` ``.

### Changed

- The grammar of the extension for Visual Studio Code colors `Text`, the
  other types of core, such as `JSON`, `Date` and `Complex`, and its
  traits, such as `Equatable` and `Textable`, as standard types, as it
  did `Int64` and `Dict`.

## 0.4.1, 2026-12-19

### Fixed

- A trait alias may name another trait alias, written before it or after
  it: `typealias Viewed = Seen` after `typealias Seen = Shown`. It said
  ``unknown type `Seen` ``.
- The tour and seven other places in the documents named the method
  `text` and two named `array`, as before 0.4.0; they say `toText` and
  `toArray`.

### Clearer errors

- A module that exports a trait alias but not the trait it names is told
  so at the alias: ``error: `Seen` is exported, but the trait
  `seen.Shown` it names is not``. The error came later, in the file that
  used the alias, and was about a function of the trait.

## 0.4.0, 2026-12-19

What a program may have to be changed for is names, of methods that turn
a value into another type, which are now `toX()`:

- **`text()` is `toText()`.** A type of the program's own gives
  `let .toText():Text` in `extend T:Textable`, or in
  `extend T:Printable`, the same trait by its old name; and `x.text()`,
  `n.text(radix: 16)` and the like are `x.toText()` and
  `n.toText(radix: 16)`.
- **`.array()`, `.bits()` and `.json()` are `.toArray()`, `.toBits()`
  and `.toJSON()`**, of a sequence, a float and a `Response`.

The compiler says what each is now where it meets the old name. `Map`,
`Printable` and the old names of the choices of `JSON` and `SION` are
still there, as other names of the new ones.

### Added

- A float beside a complex number is made one in `==`, `!=` and `**` too,
  as in `+`, `-`, `*` and `/`, written out or in a variable and on either
  side: `z == 0.0` asks whether `z` is on the origin, and `z == x`,
  `x != z`, `z ** x` and `x ** z` of a float `x` take it as x + 0i. So is
  an integer beside a `GaussianInt`, and the number that the `fromReal`
  of a type of the program's takes. It was an error but for a number
  written out, `z == 1.0`.
- A struct or a union is `Equatable`, `Hashable` and `Textable` without
  being told, each where all of its fields are, as an `enum` has been:
  equal when its fields are, and written as it is made,
  `Point(x: 1, y: 2)` or `line(from: ..., to: ...)`. A generic one is so
  where its type arguments are. What the program gives the type itself
  is used instead, and a field of a function type keeps the trait away.
  An `Any` that holds such a value now writes it, not `<Point>`.
  `Comparable` is not derived.
- A pattern of a choice may leave out the fields at the end that have
  defaults, which match anything: a field added with a default keeps
  the patterns written before.
- A `Value` that a World hands back writes a struct or a choice with the
  labels of its fields, `P(x: 3.14, y: 2.718)`, where it wrote
  `P(3.14, 2.718)`: `.record` and `.choice` have `names` at the end,
  with a default, so `.record(of, fields)` still matches.
- `sion.toProtobuf()` writes a dictionary as a message of Protocol
  Buffers, and `SION(protobuf: bytes)` reads one, with no schema: the
  keys are the numbers of the fields, as `protoc --decode_raw` shows
  them. A field that comes again is an array, and what has a length is
  read as a string, a message or data, whichever it can be first.
- `SION(text: text)` and `JSON(text: text)` read text as
  `SION(string:)` and `JSON(string:)` do.
- `.other = .choice` among the choices of a union or an `enum` gives a
  choice another name, which makes and matches the same value: a choice
  can be renamed and the name it had kept.
- `+`, `-`, `*`, `/`, `%` and `**`, and `-` and `+` before a value, of
  a `SION` and a `JSON` that hold numbers, and so `+=` and the others:
  `sion["count"] += 1`. Two `.int`s are as two `Int64`s, but worked out
  in floats where those would trap; any other kind is
  `.error(.notArithmetic(kind))`, a new choice of `SIONError` and
  `JSONError`, so nothing stops the program. A number beside one is made
  one, `sion * k` of an `Int64` `k`.
- An integer written out beside a type whose `fromReal` takes floats is
  made one by the type's `fromIntegerLiteral`, if it has that, as a
  float written out is by `fromFloatLiteral` where `fromReal` takes
  integers: so `json + 1`.
- `JSON(text:)`, `SION(text:)` and the other ways to read one take
  [JSON5](https://json5.org/) too, as Postel's law would have it:
  comments, `//` and `/* */`, a comma after the last value, keys
  without quotes, strings in `'` with JSON5's escapes and lines joined
  by `\`, numbers such as `+1`, `.5`, `5.` and `0x1F`, `Infinity` and
  `NaN`, and the spaces of Unicode. A SION reads JSON's objects and
  `null` as well. What is written is JSON, or SION, as before.
- `json.toText(space: n)` and `sion.toText(space: n)`, as
  `JSON::stringify(json, space: n)` and `SION::stringify` are.
- A `typealias` may name a trait: `typealias Printable = Textable`.
  The name stands for the trait in a bound, in `extend P:Printable`, and
  after the `:` of a trait that refines it.

### Changed

- `[K:V]` is `Dict<K, V>`, where it was `Map<K, V>`: `Map` would be
  read beside `.map()`, which every sequence has. `Map` stays, a
  `typealias` as `Dictionary` and `Hash` are, so no program has to
  change; `extend Map<K, V>` and `STD::Map` still work. A message of the
  compiler names one `[K:V]` as before, and says `Dict` where it said
  `Map`. `documents/Map.md` is now
  [Dict.md](documents/Dict.md).
- A `JSON` and a `SION` hold a `.text` where they held a `.string`, and
  a `.dict` where a JSON held an `.object` and a SION a `.dictionary`.
  The old names are aliases of the new ones, so `.string("a")` and a
  pattern `.object(fields)` work as before. `json.dict` and `sion.dict`
  are the dictionary as an Option, beside `json.object` and
  `sion.dictionary`; `.kind` still says `String`, `Object` and
  `Dictionary`.
- `Printable` is `Textable`, and what it asks for is `toText()`, where it
  was `text()`: a method that turns a value into another type is named
  `toX()`, beside `toString()`, `toJSON()` and `toHex()`, and leaves room
  for arguments. So `n.text(radix: 16)` is `n.toText(radix: 16)`, and
  `x.toText(decimals: 2)`, `sign:`, `prefix:` and `expsign:` the same.
  `Printable` stays, a `typealias` of the trait, so `extend P:Printable`
  and `<T:Printable>` still work; but `text()` itself is gone, and a
  type of a program's own that gives `text()` has to give `toText()`.
  A message of the compiler says `Textable`, and where a program asks
  for `text`, `array`, `bits` or `json` that a type now has by its new
  name, it says that name: "`Int64` has no function `text`; it is
  `toText` since 0.4.0".
- The others that a method turned into another type are renamed the same
  way: `.array()` of a sequence is `.toArray()`, the `.bits()` of a
  float `.toBits()`, and `answer.json()` of a `Response`
  `answer.toJSON()`. What takes no arguments and is a property, `.hex`,
  `.oct`, `.bin`, `.i64` and the like, keeps its name, as do the
  functions of a type, `T::f()`.
- `json.text` and `sion.text` are the `Text` of a `.text`, as an
  Option, now that `.toText()` is what writes the value; `.string` is
  the same by its old name.

## 0.3.1, 2026-12-18

### Added

- `while let pattern = value { ... }` goes round for as long as the value
  fits the pattern, worked out anew each time:
  `while let line = readLine() { ... }`, `while let .apply(f, a) = t`. As
  in `if let`, a bare name is `.some(name)`, `_` asks only whether there is
  a value, and `while var` binds a `var`.
- A `while true` that no `break` leaves never goes on to what is after it,
  as `return` does not, so a function may end in one with no value after
  it for show.
- A float says what kind of number it is, as Swift's `Double` does:
  `x.isZero`, `isFinite`, `isInfinite`, `isNaN`, `isSignalingNaN`,
  `isNormal`, `isSubnormal`, `isCanonical` and `floatingPointClass`; and
  `x.magnitude`, `exponentBitPattern`, `significandBitPattern`,
  `significandWidth`, `binade`, `ulp`, `nextUp` and `nextDown`.
  `F64::signalingNaN` and `F32::signalingNaN` are new constants.
- `Dictionary<K, V>` and `Hash<K, V>` are other names of `Map<K, V>`,
  as `String` is of `Text`, for those who know a map by Swift's name or
  by Perl's and Ruby's. `Map` stays its name; `Object` is not one.
- `Float64` and `Float32` are `Hashable`, so a float can be a key and an
  element of a set. The hash is the bits, with one for every NaN, so
  `0.0` and `-0.0` are two keys and every NaN is one: a map takes two keys
  for one when their hashes are the same and they are `==`, or neither is
  `==` to itself. A float key is written with its sign,
  `[+0.0:, -0.0:, nan:]`. A `SION` or a `JSON` of a number, a `Date` and
  a `Duration` hash their float so too; they took the two zeros for one.

### Fixed

- `F64::nan` and `F32::nan` are a quiet NaN of positive sign on every
  machine. They were `0.0 / 0.0`, whose sign is the machine's: on x86 it
  has the minus, so `F64::nan.bits()` was not the same everywhere.

### Clearer errors

- `as` at the start of a line, after the value it asks on the line before,
  says that it goes on that line: a line that begins with `as` is a
  statement of its own, for `as` may be a name. It said
  ``expected `;`, a new line or `}`, found `I64` ``.

## 0.3.0, 2026-12-18

One thing a program may have to be changed for:

- **`a ~ b` of two sets is their symmetric difference**, the elements of
  one but not both, as `~` of two integers is their exclusive or. It was
  the difference, which is now `a - b`, or `a.difference(b)` as before.
  `a ~ b` of a type of the program's calls its `symmetricDifference`.

### Added

- `Any`, a value of any type kept with its type: `Any(x)` holds `x`, and
  `a as T` is what it holds as a `T?`, `nil` if it is not a `T`. Nothing
  becomes an `Any` unless written so. It is best not used:
  [Any.md](documents/Any.md) shows what to use instead.
- `s.push(x)` of a set puts `x` in, as that of an array does, and says
  whether it was new; `s.insert(x)` is another name of it.
- `recursive struct`, a struct that holds values of its own type, in an
  array, a map, an optional or another type:
  `recursive struct Tree { .value:I64, .kids:[Tree] = [] }`. It was an
  error, and a struct held a link to one instead, which it still may.
- A `recursive typealias` may name itself in what it holds,
  `recursive typealias VI = [VI:]`: a set of sets of its own kind, without
  end, as a von Neumann number is. `[[VI:]:]` is a `VI`. The alias is an
  array, a map, a set or another type with arguments, not an optional, a
  link or a function, and has no type parameters. One that names itself
  without `recursive` is an error, as `typealias Loop = [Loop]` was.
  [examples/vonNeumannInt.tsugi](examples/vonNeumannInt.tsugi) writes
  von Neumann numbers as sets and as arrays.
- `s.symmetricDifference(t)` of a set, `s - t` for its difference and
  `s + t` for its union, the same as `s | t`; and `-=` and `+=` of them.
- A set is `Hashable` when its elements are, and a map when its values
  are, so that a set may hold sets and a map have sets or maps for keys:
  `[[1:, 2:]:, [2:, 1:]:]` is `[[1:, 2:]:]`. So are an optional, a range
  and a `Result` of Hashable parts, `JSON`, `RegExp`, `GaussianInt`, `()`
  and a `SemanticVersion`.

What a program writes is different:

- **A `Value` that holds a `Text`, `Bytes` or a `Character` is quoted in a
  collection**, as they are: what a `World` gives back for `"a b"` is
  written `ok("a b")`, where it was `ok(a b)`, and `[v]` of it `["a b"]`. On
  its own it is written `a b`, as it was.

## 0.2.1, 2026-12-17

One thing a program may have to be changed for:

- **`m.keys()` is a set**, `[K:]`, of the keys in the order they were first
  set, where it was an array. A loop over it, `count`, and the functions of
  a sequence, `sorted()` among them, are as they were; what takes a key by
  its place, `m.keys()[0]`, is written `m.keys().array()[0]`.

And what a program writes is different:

- **A `Text` in an array, a map, a set or a tuple is between double quotes**,
  and `Bytes` between single quotes, as a program writes them:
  `say(["a b", "c"])` writes `["a b", "c"]`, where it wrote `[a b, c]`, and
  `["🦏":, "🐪":]` is written so, where it was `[🦏:, 🐪:]`. `\`, the quote
  and each control character are escaped: `['tab\t']`. So is what an
  optional and a result hold, `some("x")` and `err("why")`, and what a
  `World` gives back, `err("1:4: expected an expression, ...")`. A `Text`
  or `Bytes` of its own is written as it was.
- **A `Character` in what holds values is between double quotes too**,
  `["h", "é"]` and `some("é")`, and **a `Byte` is its number**,
  `'ts'.array()` being `[116, 115]`, as a `World` already wrote it. A `Byte`
  past ASCII is `\xNN` of its own, `\xe9`, where it trapped.

### Added

- `s.mapped(v)` of a set, a map of each element to `v`:
  `beasts.mapped(0)`, `s.mapped(value: false)`. Given a function, the value
  of each is what it gives for it, `s.mapped { $0.count }`, and of an
  `async` closure a promise.

## 0.2.0, 2026-12-17

Two things a program may have to be changed for:

- **`Set(xs)` of an array is an error**: write `Set(...xs)`, or `[...xs:]`.
  It was the set of the elements of `xs`. `Set([1, 2])` is now `[1:, 2:]`, or
  `Set(1, 2)`. The compiler says so wherever it meets one.
- **A range with no start is in parentheses** as an argument of a call and in
  an array: `say((...3))` and not `say(...3)`, which is now a spread. Nothing
  changes for `xs[...3]`, nor for a range with a start.

And what a program writes is different: a set is written as `[3:, 1:]`, where
it was `Set([3, 1])`, and the empty one as `[:]`. So is its type in
`Type.name` and in errors, `[Int64:]`.

### Added

- The spread `...xs`, as in JavaScript: each element of a sequence as an
  argument of a variadic function, `f(1, ...xs)`, or in an array,
  `[0, ...xs]`. In a map `...m` is the entries of another, and the later value
  wins: `[...defaults, 'k': 1]`.
- `[a:, b:]`, a set, and `[T:]`, its type, which is `Set<T>`: a map and its
  type with the values left out. `[:]` is an empty set where one is wanted.
- `Set(a, b)`, the set of those values.
- `a <| b` and `a |> b`, a map of the entries of two: a key of both has the
  value of `b` with `<|` and that of `a` with `|>`. `a <|= b` and
  `a |>= b` assign it. A program that declared either operator for itself no
  longer has to, and cannot.
- `a.merged(b) { key, x, y in x + y }`, where a function makes the value of a
  key of both, and `a.merge(b)`, which changes `a`.
- `==` of two maps, whose values have it.
- `xs.push(a, b)` and `xs.push(...ys)`, which put several at the end.
- The extension for Visual Studio Code has a color for a spread, apart from a
  range, and for `<|`, `|>` and what assigns them.

### Fixed

- A program may have any number of unions and function types. With more than
  128, counting what the program has from tsugi, the compiler stopped, and a
  program with a `World` came near that with few of its own.

## 0.1.3, 2026-12-17

This version is a tag without a release: `--version` still says 0.1.2 there.

No program has to be changed, unless it gives `Float64` or `Float32` a
`textDecimals` of its own.

### Added

- `x.text(decimals: 2)`, a float with so many digits after its point: `3.00` of
  `3.0`. So of a `BigRat` and of a `BigFloat`.
- `Complex<BigFloat>(text)` and `Complex<BigRat>(text)`, and so for parts of
  any type that is read from text, are what `z.text()` and `z.hex` write. Each
  was an error.
- `x.text(radix: 16)` of a `BigFloat`, with `sign:`, `prefix:` and `expsign:`,
  as a `Float64` has it.

## 0.1.2, 2026-12-17

No program has to be changed, unless it relies on how a whole float is written.

### Changed

- A float with no fraction is written with its `.0`: `say(1.0)` writes `1.0`,
  `say(-0.0)` writes `-0.0`, and so in an array, in `Text(x)` and in
  `x.text()`, for `F64`, `F32` and `BigFloat`. It was written `1`, as the integer
  is. What has an exponent has no `.0`, `1e+17` and `+0x1p0`, nor have the
  numbers of a `JSON`, as in JavaScript.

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
  integer type, and its primes in order, `I64::primes()` and
  `I64::primes(from: n)`.
- A page for each module in `modules/`: `rational.md`, `bignum.md`, `prime.md`,
  `csv.md` and `semanticVersion.md`.
- A `BigInt` beside a value of a type whose `fromReal` takes one is made one
  of it in arithmetic, `x + n`; and so is `0.5` beside a type whose `fromReal`
  takes integers, by its `fromFloatLiteral`.
- `x.i` of every `FloatingPoint`, a program's own and the `T` of a function
  too. It was of `Float64` and `Float32` alone.
- In arithmetic a value of the type that `fromReal` takes is made one beside the
  other, whatever its type: `x + y.i` of two `BigRat`s. Only a number was.
- Sums, differences and `==` of complex numbers are those of the parts, and so
  exact where the parts are. They went by way of `Float64`.
- `BigFloatingPoint` of `modules/rational.tsugi`, the trait of `BigRat` and
  `BigFloat`, whose functions and arithmetic take a `precision`:
  `sqrt(x, precision: 256)`, `x.plus(y, precision: 64)`. It has the constants
  of a `Float64` too, `T::e`, `T::ln2`, `T::sqrt2` and the others.
- `BigComplex` of `modules/bignum.tsugi`, the same of complex numbers of either:
  `sqrt(x + y.i, precision: 256)`. Without a `precision` their products,
  quotients and functions have that of the parts, and no longer a `Float64`'s.
- The name of an argument picks the function of a value after arguments without
  a name too, and in a call of a function that has no parameter of the name:
  `f(x, y, label: z)` is `x.fLabel(y, z)`, if the type of `x` has that. Each was
  an error.
- `T(x)` makes one of a number of any other type, for every number type:
  `F64(x)` of a `Float64` itself, `F32(n)` of a `BigInt`, `BigInt(x)` of a
  `Float32`, `Byte(b)`, `Complex(1)`, `GaussianInt(n)`, `BigRat(0.5)`,
  `BigFloat(1.0)`, and `F64(r)`, `I64(r)` and the others of those. Each was an
  error. `Real(x)` does too, where `Real` is another name for a `Float64`.
- `Complex<F32>(z)` and `GaussianInt<I8>(z)` convert the parts of a complex
  number of either type: `Complex<BigFloat>(1n.over(3).i)`, `Complex(1 + 2.i)`.
- `T(x)` of a program's own struct is `T::from(x)`, if it has that function and
  more fields than one, and `T(x, label: y)` is `T::from(x, label: y)`.
- `let (x, y) = (3, 4)` at the top of a file, `var` and `export` too. It was for
  blocks alone.

### Fixed

- `Complex<F32>(text)` and `GaussianInt<U8>(text)` are of the type that is
  written. They were a `Complex<F64>` and a `GaussianInt<I64>`.
- `let (x, y):(I64, F32) = (3, 2.5)`: the type that is written is what the
  numbers are made of. It was an error, `2.5` being a `Float64`.
- A property of a generic type is reached by an alias that has its arguments:
  `Z::origin` after `typealias Z = Complex<F64>`. It was an error that asked
  for a type annotation.
- `.n << .k` in an `extend` is a shift of a `BigInt` where the field `n` is
  one, and so are `.n & .m` and the others. It was taken for one of `Int64`s.
- `for x in Type::name` walks a variable of a type that is a `Lazy`, or any
  other sequence but an array. It was an error, an unknown variable `name`.
- In an `async` function nothing after `a?.f(await b)` was run if `a` was
  `nil`, where that is a statement of its own.

### Clearer errors

- A number that does not go with the other operand is named as what it is:
  ``operand of `*` must be Complex<Float64>, found Int64`` for `z * 2`. It said
  `found Complex<Int64>`, of which there is none. And what is wrong beside `**`
  or an operator of a program's own is an operand of that, where it was an
  argument of a function `infix**`.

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
