# What the language has

Everything tsugi has so far, each in a line or a few. The
[tour](tour.md) shows it by example and the [reference](reference.md)
states the rules; what is missing is in [TODO.md](../TODO.md).

- number types state their size: `Int64`, `Float64` and `Float32` (IEEE
  754), with `I64`, `F64` and `F32` as built-in shorter names for them. There is
  no `Int` or `Float`. Integer literals may be hex (`0xff`), octal
  (`0o17`) or binary (`0b101`), and a `_` between digits groups them
  (`1_000_000`)
- integers of other sizes: `I8`, `I16`, `I32` and `U8`, `U16`, `U32`,
  `U64` (`Int8`, `UInt8` and so on). A literal is the type wanted of it
  (`let a:U8 = 200`), and nothing mixes: `I64(a)`, `U16(a)` convert, and
  trap if the number does not fit
- integer `+ - *` trap where the result does not fit, as Swift's do;
  `&+ &- &* &/` wrap around instead. Each is a function too: `a.plus(b)`,
  `a.plusNocheck(b)`, and `a.plusChecked(b)`, a `Result` that is
  `.err(.overflow)` where `+` would trap. `<<` and `>>` are smart shifts,
  and `&<<` and `&>>` shift modulo the width. `a ** b` is a power, which
  traps as `*` does; `&**` wraps around, and `a.powChecked(b)` is a
  `Result`. `pow(base, exponent, mod: m)` is the power modulo `m`,
  as Python's is, and `n.quotRem(d)` the tuple `(quot:, rem:)`, as C's
  `div`
- operators of one's own, as Swift declares them: `precedencegroup`,
  `infix operator ±: AdditionPrecedence`, `prefix` and `postfix`, each a
  function of a type, `let T::(infix ±)(lhs:Self, rhs:Self):Self`. The
  built-in ones are in Swift's precedence groups, and `+` and the rest are
  methods, `let T::(infix +)` declaring `.plus`. A trait may ask for an
  operator, so generic code can use it, and an extension of a trait may
  give one to every type of the trait. Spaces say where an operator
  stands, as in Swift: `a + b` or `a+b`, and `-x`
- names and operators past ASCII, as Swift has them: `café`, `次`, `±`
- the number traits: every number, and every complex number, is
  `Arithmetic`, so generic code can add; every number is `Numeric`,
  with `x.abs()`, and `T(0)` is 0 of any `T:Numeric`; the
  integers are `Integer`, as a `BigInt` is, and `SignedInteger` or
  `UnsignedInteger`; those of a fixed size are `FixedWidthInteger`, with
  `T::max` and `T::min`; the floats are `FloatingPoint`,
  with `T::nan`, `T::infinity`, `T::pi`, `T::greatestFiniteMagnitude`,
  `T::leastNormalMagnitude`, `T::leastNonzeroMagnitude` and `T::ulpOfOne`
- a trait can ask for a property of the type, `get ::max:Self`, which an
  extension gives as `get ::max { 255 }`
- `BigInt`, an integer of any size, written `42n` as in JavaScript:
  `2n ** 100n`, with `+ - * / % **`, the bitwise operators and shifts,
  `pow(a, b, m)`, `BigInt(n)`, `I64(x)` and `F64(x)`; a number written
  beside one is made one, `x + 1` and `x == 0`
- complex numbers: `Complex<F>` of either float type, `1.0 + 2.0.i`, with
  `+ - * /`, `z.abs`, `z.arg`, C11's functions (`exp(z)`, `sqrt(z)`,
  `Complex<F64>::atanh(z)`, `conj(z)`) and Annex G's infinities and
  signed zeros; it prints as `(1.0+2.0.i)`. `GaussianInt<I>` has integer
  parts, `3 + 4.i`, and a `/` that rounds to the nearest, with `%`
- `Byte`, one element of a `Bytes`: it prints as its ASCII, `b.u8` is
  its number as a `U8`, and `n.byte` the byte of a `U8`
- `+ - * /`, `%`, comparisons and `==` on both (`x % y` of floats is C's
  `fmod`, exact and with the sign of `x`, as that of integers), and on
  `Int64` the bitwise `& | ~` (`a ~ b` is the exclusive or, `~a` flips
  every bit) and the shifts `<< >>`. The two
  never mix: convert with `F64(n)` and `I64(x)`, or `Float64(n)` and
  `Int64(x)`; to an integer drops the fraction, and traps on NaN or a value
  out of range
- float literals in decimal (`1.5`, `6.02e23`) or as C hex floats
  (`0x1.8p1`, hex digits then a power of two), rounded to nearest, ties to even
- `say(x)` writes a float in the fewest digits that read back as it, as
  JavaScript does (`0.1` prints as `0.1`, `0.1 + 0.2` as
  `0.30000000000000004`), laid out as C's `printf('%.17g')`, and with `.0`
  where it has no fraction: `1.0` prints as `1.0`
- `x.hex` is the float as hex float text. The value always has its sign,
  and so does the exponent unless it is zero: `+0x1.8p+1`, `-0x1p-3`,
  `+0x1p0`, `-0x0p0`. It is short for `x.toText(radix: 16, sign: true,
  prefix: true, expsign: true)`, each of which may be left out
- `x.toText(decimals: 2)` is the float with two digits after its point, `3.00`
- `n.toText(radix: 16)` is an integer in another base, 2 to 36, and `n.hex`,
  `n.oct` and `n.bin` are short for that with `sign: true, prefix: true`:
  `42.hex` is `+0x2a` and `0.hex` is `0x0`
- `F64(sign: 1, exponent: -1, significand: 3)` makes a float of three
  integers, `sign * significand * 2^exponent`, here `1.5`: rounded to
  nearest, `inf` when too large, and `nan` when `sign` is 0
- `x.sign`, `x.exponent` and `x.significand` take a float apart into
  those integers, the significand odd: `1.5` is 1, -1 and 3
- what kind of number a float is, as Swift's `Double` says it, with its
  names: `x.isZero`, `isFinite`, `isInfinite`, `isNaN`,
  `isSignalingNaN`, `isNormal`, `isSubnormal` and `floatingPointClass`;
  and `x.magnitude`, `ulp`, `binade`, `nextUp`, `nextDown`,
  `significandWidth`, `exponentBitPattern` and `significandBitPattern`
- `F64::zero`, `F64::nan`, `F64::signalingNaN`, `F64::infinity`, and
  the constants of JavaScript's `Math`:
  `F64::pi`, `F64::e`, `F64::ln2`, `F64::ln10`, `F64::log2e`,
  `F64::log10e`, `F64::sqrt2` and `F64::sqrt1_2`
- `Float32` has all that `Float64` has: a float literal is one where one
  is wanted (`let x:F32 = 0.1`, `2.0 * x`), `F32(y)` and `F64(x)` convert
  between the two, and `say(x)` writes the fewest digits that read back
  as the `Float32`, nine at most
- vectors of 128 bits, WebAssembly's SIMD: `VI8x16`, `VI16x8`, `VI32x4`,
  `VI64x2`, `VF32x4` and `VF64x2`, made and read as tuples of their lanes
  (`VI32x4(0xde, 0xad, 0xbe, 0xef)`, `VI32x4(repeating: 2)`, `v.0`), with
  every operator their lanes' numbers have, done to each lane: `+` traps
  where a lane does not fit and `&+` wraps around, in one instruction
- math functions of the floats: `x.sqrt()`, `x.abs()`, `x.ceil()`,
  `x.floor()`, `x.trunc()`, `x.round()`, `x.roundEven()`, `x.min(y)`,
  `x.max(y)` and `x.copysign(y)`; and `max(a, b, c)`, `max(...xs)` and the same
  of `min`, of anything `Comparable`
- the functions of JavaScript's `Math`, as functions of `F64` and `F32`
  and at the top for either: `F64::sin(x)` or `sin(x)`, `cos`, `tan`,
  `asin`, `acos`, `atan`, `atan2(y, x)`, `sinh`, `cosh`, `tanh`, `asinh`,
  `acosh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log2`, `log10`,
  `pow(x, y)`, `sqrt`, `cbrt`, `hypot(x, y)`, `sign`, `abs` and the rest;
  fdlibm's, ported to tsugi, each within an ulp or two; and `random()`,
  from WASI's `random_get`
- [`Sys`](Sys.md), what a program can learn of where it runs: the
  version, the system, the environment, the directories it is let into
  and whether it writes to a terminal; and `typenameOf(x)`, the name of
  the type of a value. Only the compiler in tsugi has them
- [random](Random.md) values of every number type and `Bool`:
  `Bool::random()`, `I64::random(1 ... 6)`, `U8::random()`,
  `F64::random(from: a, to: b)`, `xs.shuffle()`, `s.shuffled()` and
  `xs.picked()` or `xs.pick()`, from the host's random bytes or, with `using:`,
  from a stream, `Random::stream(seed: 42)`, xoshiro256**, the same on
  any machine
- `F64(text)` reads a float the way C's `strtod` does: optional white space
  and sign, then decimal (`1.5`, `.5`, `1e-3`), a hex float (`0x1.8p1`),
  `inf`/`infinity` or `nan` in any case; whatever follows the number is
  ignored. The result is the nearest float, ties to even, so text from
  `print` or `.hex` reads back as the same number. Text with no number in it
  reads as `nan` (where `strtod` returns 0 and reports it another way)
- Every number type is made of its text, a `Text` or `Bytes`, so that
  `N(x.toText())` is `x`: `I64(text)`, `U8(text)` and the other integers,
  `F64(text)` and `F32(text)`, `BigInt(text)`, `Complex(text)` and
  `GaussianInt(text)`. An integer's wants all of the text and traps on
  anything else, where `Int64::parse` and `BigInt::parse` give `nil`;
  all of them read `0x`, `0o` and `0b`, so `x.hex`, `x.oct` and `x.bin`
  are read back
- `nan` is written `nan` in both forms, never with a sign; infinity is `inf`
  and `-inf` in decimal, `+inf` and `-inf` in hex
- `Bool`, which is `Bit` by another name, the integer of one bit: `0` is
  `false` and `1` is `true` where one is wanted, and no other integer is;
  `Bool(n)` takes 0 and 1 and traps on the rest, `I64(b)` is 0 or 1;
  `+ - * / %` trap where the result does not fit one bit and `&+ &- &*`
  wrap around; `& | ~` are of its bit; `b.flip()` turns one over in
  place
- `n.bits` is the bits of an integer of any size or of a
  `BigInt`, as a sequence of `Bool`, the lowest first: `n.bits[i]` is
  read, set with `n.bits[i] = true` and turned over with
  `n.bits[i].flip()`; and `n.popcount()`, `n.leadingZeros()` and
  `n.trailingZeros()` count them
- `Bytes`, a sequence of bytes, quoted with `'`: `'bytes'`, or
  `'''bytes'''` over several lines. Only printable ASCII is written as it
  is; anything else is an escape, `\t` or `\xNN`, so `次` is
  `'\xe6\xac\xa1'`
- `Text`, which `String` is another name of: text as graphemes, each
  a grapheme cluster as in Swift:
  `"次"`, `"""` over several lines, and a template between
  backticks, `` `n is ${n}` ``, where `${value}` is the text of a value.
  `s.codePoints` and `s.bytes` are its other two views. `s[n]` is the
  grapheme at place `n` and `s[m ..< n]` the Text of a
  [range](Range.md) of places, counted in graphemes. `s.startsWith(t)`,
  `s.endsWith(t)`, `s.includes(t)`, `s.indexOf(t, from: n)`,
  `s.lastIndexOf(t)` and `s.splitted(separator: t)` find whole graphemes,
  never a part of one. A literal of one grapheme is a `Grapheme` where one is
  wanted, `s[0] == "次"`, and a `Grapheme` is a `Text` where that is wanted.
  `"a"..."z"` is a range of them, as a value and as a pattern.
  stage0 has the type but reads no literal of it
- the Unicode Character Database, as Python's `unicodedata` has it:
  `s.normalized()` (`form: .nfc`, `.nfd`, `.nfkc` or `.nfkd`);
  `s.uppercased()`, `s.lowercased()` and `s.folded()` by the full case
  mappings, `ß` to `SS` and a final sigma, with `language: 'tr'`, `'az'` or
  `'lt'` for theirs;
  `s.titled()`, `s.ucfirsted()` and `s.lcfirsted()` in title case;
  `s.graphemes`; `s.trimmed()`, `s.trimmedStart()`, `s.trimmedEnd()`,
  `s.paddedStart(n, with: f)`, `s.paddedEnd(n)`, `s.repeated(n)`; and of a code
  point, a `U32`, `.name`, `.category`, `.isLetter` and the like,
  `.combining`, `.upper`, `.decomposition`, `.script` and `.hasProperty('Emoji')`
- a command changes a `var`, and the past tense gives a new value: `xs.push(x)`
  and `xs.pushed(x)`, `slice` and `sliced`, `sort` and `sorted`, `pick`, which
  takes an element out, and `picked`; `s.trim()` and `s.trimmed()` of a Text
  or `Bytes`, and so for each of the names above. A command gives nothing, but
  for `pop`, `shift` and `pick`, and not to use what the other gives is an error
- arrays: `[T]` (or `Array<T>`), written `[1, 2, 3]`, which grows at its end: `xs.push(x)`,
  `xs.push(x, ...ys)` and `xs.pop()`; changed anywhere with
  `xs.splice(i, n, ys...)`, `xs.unshift(ys...)` and `xs.shift()`, and searched with `xs.indexOf(x)`,
  `xs.lastIndexOf(x)`, `xs.includes(x)`, `xs.find(f)`, `xs.findIndex(f)`,
  `xs.findLast(f)` and `xs.findLastIndex(f)`, as JavaScript's are, and as every
  `Collection` can be
- dictionaries: `[K:V]` (or `Dict<K, V>`, which `Map<K, V>`,
  `Dictionary<K, V>` and `Hash<K, V>` are other names of), written
  `["a": 1, "b": 2]` or `[:]` when empty. `m[k]` is an `V?`, `m[k] = v`
  sets a key, and there are `m.count`, `m.has(k)`, `m.remove(k)`,
  `m.keys()`, `m.values()` and `m.mapValues { $0 * 2 }`. Keys stay in the order they were first
  set, and may be of any type with the
  standard trait `Hashable`, which refines `Equatable`: integers, floats,
  `Bool`, `Bytes`, `Text`, arrays and tuples of those, or your own. A
  float key is its bits, so `0.0` and `-0.0` are two keys and every NaN
  is one, written with its sign: `[+0.0:, -0.0:, nan:]`.
  `a <| b` is both, with the value of `b` for a key of both, `a |> b` with that
  of `a`, and `a.merged(b) { k, v, w in v + w }` with one that is worked out
- `Bytes` is `[Byte]`, with all that an array has. Of any array: `x.count`,
  `x[i]`, `x.sliced(from, to)`, which is also `x[from ..< to]`, and
  `a ++ b`. An index below zero counts from the end, `x[-1]`, and so
  does the end of a slice, `x[1 ... -2]`. A bad index or
  range traps, and a trap says what was wrong and
  where, `door.tsugi line 42: index out of range`, and ends the program with
  the status 70
- `Range<I>`, the integers from one to another, as a value:
  `first ... last` includes `last` and `first ..< finish` stops before
  `finish`, of any integer type and with any sign, `-1 ... +1`. A range
  is a `Sequence`, with `count` and `has(x)`, and as an index it takes a
  slice, `xs[m ..< n]`. One end may be left out: `first...`, `...last`
  and `..<finish`, so `xs[n...]` is the rest of `xs`.
  `r.stride(by: n)` is every `n`th integer of a range, and with `n` less
  than zero it walks down from the last
- `array(n) { i in ... }` builds an array from its indices
- functions of a type: `let Point.plus(q:Point):Point { ... }` gives a
  type a function called on a value, `p.plus(q)`, with `self` in its
  body; `let Point::diagonal(n:I64):Point { ... }` one that belongs to
  the type, `Point::diagonal(3)`, as `let Point::origin = Point(0, 0)`
  or `var Point::count = 0` gives it a variable. Any type can be given
  them, built-in ones too, and `extend Point { ... }` holds several at
  once, each without the type's name: `let .plus(q:Point):Point`,
  `let ::origin = Point(0, 0)`. Inside, `.x` is short for `self.x`,
  `::origin` for `Self::origin`, and `Self` is the type: `Self(1, 2)` makes
  a `Point`
- [constructors](struct.md#constructors): `let ::(arg:F64, abs:F64):Self`
  makes `Point(abs: 2.0, arg: 0.0)` one. A type may have several, told apart
  by the names of their parameters; one may return a `Self?` or a `Result`;
  and one with the names of all the fields takes their place, so that a struct
  can check what it is made of, and no other file changes its fields. A trait
  may ask for one, and `T(count: 3)` then makes a value of a type parameter
- properties: `get Point.norm:I64 { .x * .x + .y * .y }`, or
  `get .norm:I64 { ... }` in an extension, is worked out at each read,
  `p.norm`. `set .norm=n:I64 { ... }` beside it says what `p.norm = x`
  does, with `x` as `n`; without one it cannot be assigned to. With one, what
  it gives is changed in place too: `p.at.x = 1`, `p.xs.push(2)`. A trait can
  ask for either: `trait Hashable: Equatable { get .hashValue:I64 }`. With
  `::` for the dot it is a property of the type itself, `Point::name`
- subscripts: `get ([i:I64]):T { ... }` in an extension is what
  `value[i]` is, for any type without a `[]` of its own, and
  `set ([i:I64])=v:T { ... }` what `value[i] = x` does. A type may have
  several, told apart by
  what they take, and in `set` `self` is the variable assigned into,
  which a union's subscript gives a new value: `tree[1][0] = x`. A trait asks
  for one, `trait Cells<E> { get ([i:I64]):E; set ([i:I64])=v:E }`, and `xs[i]`
  and `xs[i] = x` are then written for any `S:Cells<E>`, an array
  among them: `extend Array<T>:Cells<T> {}` takes the `[i]` it has,
  as an empty extension takes the subscript that an extension of
  another of the type's traits gives
- `===` and `!==`, identical and not, for any type, as JavaScript's
  `Object.is`: numbers bit for bit (`F64::zero !== -F64::zero`,
  `F64::nan === F64::nan`), anything else when it is the same object
- three standard traits: `Equatable` behind `==` and `!=`, `Comparable`,
  which refines it, behind `<`, `>`, `<=` and `>=`, and `Textable`
  behind `print`. Numbers,
  `Bool`, `Text`, `Bytes` and arrays of them implement all three
  (`"apple" < "pear"`, `[1, 2] == [1, 2]`, `say([1.5, 2.5])`); a
  program's own types do once it writes
  `extend Point:Equatable { let .equals(b:Point):Bool { ... } }`,
  and likewise `less` for `Comparable` and `toText` for `Textable`, which
  was `Printable` and is still by that name. `(42).toText()` is `"42"`, a
  Text, and so is `x.toString()`: a method that turns a value into
  another type is `toX()`, `xs.toArray()`, `answer.toJSON()`, and may
  take arguments, `n.toText(radix: 16)`. The text of Bytes is only for
  ASCII: escape them first, `bs.escaped()`
- mutation: `var x = 0` declares a variable that `x = x + 1` can assign
  to, and `xs[i] = v` stores into an `Array`. Arrays are values: another
  name for one is a copy, made only when one of them is changed, so a
  change through one name is not seen through another; what is meant to
  be shared is held through a [link](Link.md), `T^`. A value of any type
  is held by [`Any(x)`](Any.md) and taken out by `a as T`, a `T?`, which
  is best left alone. `++` and `slice`
  always make a new one, and `Bytes` are not changed at all. A change is
  made only through a
  `var`: `xs.push(v)`, `xs[i] = v` and `p.x = v` are errors when `xs` or
  `p` is a `let`, and a function that changes `self` is declared
  `var .name(...)`, which only a `var` can call. `for var x in xs`,
  `if var x = e` and `.some(var x)` bind a `var`
- no `main` needed: the statements at the top of the file being compiled
  are the program, run in order among its variables. A file that only
  declares starts at `let main() { ... }` instead, and with statements
  `main` is a function like any other. A `main` may give a `Result`, and `try`
  goes at the top of a file: an error is written and the program
  [ends with it](Toplevel.md#try-at-the-top)
- top-level variables: `let limit = 100` or `var count = 0` outside any
  function is one value for the whole program, made before `main` runs, in
  the order written. Every function can use it, function values included,
  and another module writes `config.limit`
- tuples: `(1, "one")` is a value of the type `(I64, Text)`, with members
  `t.0` and `t.1`. Members may be named, `(name: "tsugi", value: 42).value`,
  and the names are no part of the type: `(x:T, y:U)` is `(T, U)`.
  `let (q, r) = divmod(7, 2)` names the members, in a block or at the top
  of a file, and `(x, y) = (y, x)` swaps two variables. `(p, q)` is a
  pattern in `match` and `if let`, and `for (key, value) in pairs` names
  the members of each element. `t.0 = 5` changes a member of a `var`. Tuples of
  two to eight members are printed,
  compared, ordered and used as keys of a map, member by member
- structs: `struct Point { .x:I64, .y:I64 }` declares one, and the name
  of the type makes one: `Point(3, 4)`, the fields in the order declared,
  or `Point(x: 3, y: 4)`, by name, and then in any order, so
  `Point(y: 4, x: 3)` is the same value. There is no `new`. A field
  declared with a default, `n:I64 = 0`, may be left out. Type arguments
  are worked out, or written: `Pair<I64, I64>(1, 2)`, `Stack<Text>()`.
  Values are all named or all not, with one exception: the last field
  may be variadic, `zs:I64...`, a `[I64]` of the values given with no
  name after the others, so `Point(y: 4, x: 3, 0, 1, 2)` has
  `zs == [0, 1, 2]`.
  `Point { x: 3, y: 4 }` is the same thing written as a literal. `p.x`
  reads a field and `p.x = 3` assigns one. Structs can be generic, as in
  `struct Pair<A, B> { .first:A, .second:B }`, and like arrays are values
- [modules](module.md): every file is one. `use geometry` loads `geometry.tsugi` from
  beside the file that says so, and `use geometry from './lib/shapes.tsugi'`
  the file at that path from it, as an `import` of JavaScript does. What
  the file declares with `export`, functions, types and
  the choices of its unions, is then written `geometry.area(s)`,
  `geometry.Point`, `geometry.Shape.rect(a, b)`, and the rest is the
  file's own: `export` is the one access control.
  `use { area, Point as P } from './geometry.tsugi'` makes some of them
  the file's to write bare, under their own names or others. A bare name
  otherwise always means the current file's
  own. A module may be at a URL,
  `use geometry from 'https://example.com/lib/geometry.tsugi'`:
  `bin/tsugi` fetches it once into `.tsugi/` beside the program, and
  `tsugi.lock` there keeps its SHA-256, which the compiler holds it to.
- [`modules/`](../modules/README.md) has some to use:
  [fractions](../modules/rational.md), [floats of any
  precision](../modules/bignum.md), [primes](../modules/prime.md),
  [CSV](../modules/csv.md), [version numbers](../modules/semanticVersion.md),
  [crit-bit trees](../modules/critBitTree.md),
  [hash tries](../modules/hashTrie.md) and
  [linked lists](../modules/linkedlist.md)
- `use { now():Float64, label(s:Float64):Text as stamp } from
  './clock.js'`, in a program built with `--js`: the functions of a
  [JavaScript module](JavaScript.md), each with the type the file gives
  it. Numbers, `Bool`, `Text`, `Bytes` and `BigInt` cross; a `JSValue`
  is any value of JavaScript's, to hold and hand back; and a function
  that gives a Promise is declared to give a `Promise<T>`, to `await`
- [libraries for JavaScript](library.md): `tsugi build --lib` makes of a file a
  WebAssembly module whose exported functions JavaScript calls, on numbers and
  `Bool`s. With `--js` too it writes a `.js` file to `import` and a `.d.ts` file
  with the types: `Text`, `Bytes`, `BigInt`, a `Promise` and any `JSValue` cross
  as well, exported values and default values are there, and a mistake is an
  `Error` that says what and where
- JavaScript [evaluated](JavaScript.md#evaluating-javascript) in such a
  program: `js.eval("let n = 1")` of a `JSWorld`, which keeps what each
  piece declares, and `JSValue::eval("6 * 7")` for a piece alone. Either is
  a `Result<JSValue, Text>`; `v.number`, `v.text` and the like are what the
  value is, `f.call([1, "a"])` calls a function, and `await p.promise()`
  waits for a Promise
- `readDirectory(path)`, `fileInfo(path)`, `removeFile(path)` and
  `removeDirectory(path)`: what is in a directory, what is at a path, and
  [removing it](Toplevel.md#directories-and-what-is-at-a-path)
- `makeDirectory(path)`, beside `readFile` and `writeFile`: the directory
  and those above it that are missing. Only the main file's statements, or else its `main`, run.
  `import geometry` is the older spelling of `use geometry`, kept for now
- `STD::`, the namespace of the standard library: `STD::say` is the
  standard `say` even in a file that declares its own, and
  `STD::log(STD::exp(1.0))`, `STD::Text` and `STD::F64::pi` are always
  the library's. `STD` is a namespace and nothing else: no value, no
  module to `use`, and no name a file can declare
- [`JSON`](JSON.md) and [`SION`](SION.md), data that comes as text:
  `JSON::parse(text)` or `JSON(text: text)` reads it, and
  [JSON5](https://json5.org/) as well, comments and all, unless it is
  told `strict: true`,
  `let j:JSON = ["a": [1, true]]` is one written in the program, as
  `let x:BigInt = 1` and `let z:Complex<F64> = 1.5` are of theirs,
  `json["user"]["langs"][0]` reaches in and `= value` there changes it,
  making what is on the way, `json["count"] += 1` works out numbers
  where they are, and `JSON::stringify(json)` or
  `json.toText(space: 2)` writes it. Nothing fails: text that is not JSON, and a
  key that is not there, is an `.error` value that the next `[]` hands
  on. A `SION` has integers apart from floats, dates and bytes, and any
  value as a key, and is written and read as bytes too, in MessagePack,
  in CBOR and as a message of Protocol Buffers: `sion.toCBOR()`,
  `SION(msgPack: bytes)`, `sion.toProtobuf()`; and as text in
  YAML, in TOML and as a property list in XML: `sion.toYAML()`,
  `SION(toml: text)`, `sion.toXML()`; `value.sorted()` of either
  has its keys in order, `for (key, value) in value` walks it, and
  `value.walk(visit, collect)` walks it to the bottom;
  `answer.toJSON()` reads what `fetch` brought
- [`Date`](Date.md), a moment as seconds since 1970 in a `Float64`:
  `Date::now()`, `Date(year: 2026, month: 12, day: 11)`, `date.year`
  and the rest of the calendar in UTC, and ISO 8601 written by
  `date.toText()` and read by `Date::parse(text)`
- [`Duration`](Duration.md), a length of time as seconds in a
  `Float64`, and what lies between two dates: `Duration(hours: 1,
  minutes: 30)`, `date + duration`, `a.since(b)`, `d.hours`,
  `d.parts.minutes`, `sleep(duration)`, and `PT1H30M` written and read
- `eval("6 * 7")`, which checks and runs tsugi source in a `World`, an
  interpreter apart from the program, and gives `.ok(.int(42))`, or
  `.err` with a compile error or a trap's message: see
  [World](World.md). Evaluated code may `use` modules from the
  current directory, and by URL those that `await w.fetch(source)`
  fetched there, and `eval` in turn. A program carries the compiler
  for it only if it names `eval`, `World` or `global`
- `for x in xs { ... }` over an array, `Bytes`, a map
  (`for (k, v) in m`), a set or any other `Sequence`, and over integers
  with `for i in 0 ..< n` (or `0 ... n` to include `n`), a
  [range](Range.md) like any other;
  `while cond { ... }`, and `while true { ... }`, which a function may end
  in when no `break` leaves it;
  `break` and `continue`, which can name the loop they mean:
  `outer: for ... { ... break outer ... }`
- `return` and `return value`, which leave the innermost function, and are
  optional at its end: `{ return x * x }` is `{ x * x }`; for all of
  these see [flowcontrol.md](flowcontrol.md)
- functions are values declared with `let`, as everything else is:
  `let add(a:I64, b:I64):I64 { a + b }`, which is
  `let add:(I64, I64):I64 = { a, b in a + b }` written the short way;
  `var` instead makes a variable that can be given another function
  later. `let` with inferred or annotated type
- a variadic last parameter, `let sum(xs:I64...)`, a `[I64]` of the
  arguments that follow the others: `sum()`, `sum(1, 2, 3)`,
  `sum(1, ...xs)`; a trait's
  function and the extension's agree on it
- generic types and functions (`union List<T> { .cons(T, List<T>), nil }`,
  `let length<T>(l:List<T>):I64`); type arguments are always inferred, and
  an annotation such as `let xs:List<I64> = nil` settles the rare case
  where nothing else does
- closures: a function is written in braces, `{ x in x + 1 }`, with
  types where they are wanted, `{ (x:I64):I64 in x + 1 }`, or with no
  names at all, `{ $0 + 1 }`, where `$0`, `$1`... are the parameters.
  `$` is the function it is written in, so `$(n - 1)` calls it again,
  in a closure and in a declared function alike; one declared in a
  body, `let fact(n:I64):I64 { ... }`, can use its name too. A function's
  type is written `(I64, I64):Bool`, and `(A):()` when it returns
  nothing. A closure that is the last argument may follow the call,
  `array(5) { i in i * i }`, and alone needs no parentheses,
  `xs.each { say($0) }`; it may follow a type as well,
  `Iterator<I64> { ... }`.
- an operator is a function where one is wanted: `xs.reduce(0, +)`,
  `xs.sorted(by: >)`, `let add:(I64, I64):I64 = +`
- names in any script, `let 値段 = 300`, `let π = F64::pi`, `let 🍣 = 1`, and
  `_` for what is not wanted: see [names.md](names.md)
- parameters are `let` by default; `var n:I64` makes one a variable of
  the function, which the caller does not see assigned to:
  `let gcd(var a:I64, var b:I64):I64 { ... }`
- the last parameters may have default values,
  `let greet(name:Text, greeting:Text = "hello")`, and a call may
  leave them out: `greet("tsugi")`. A default may use the parameters before it,
  `let area(w:F64, h:F64 = w)`, and that of a field the fields. So may those of a closure that a `let`
  names, `let f = { (x:F64, y:F64 = 4.0) in ... }`, which may also be
  variadic
- an argument may be given by the name of its parameter, and then in any
  order: `greet(greeting: "hi", name: "tsugi")`. A closure that a `let`
  names takes them too: `let f = { a, b in a - b }` and `f(b: 1, a: 5)`
  Declared functions (generic ones too) can be passed by name. A name
  is always the function and `()` always the call: `print` is a value, so is
  `Point::diagonal`, a function of the type, and `p.norm` is the function
  `norm` already holding `p`. `Point::norm` is an error, `norm` being of a
  value: `{ $0.norm() }`
- traits: `trait Textable { let .toText():Text }` declares functions a
  type may promise, `extend Point:Textable { ... }` keeps the promise, and
  `let f<T:Textable & Zero>(x:T)` requires it of a type parameter, which
  can then use `x.toText()` and `T::zero()`. An extension for a generic type
  covers all its arguments, `extend List<T:Textable>:Textable`, and one
  extension may keep the promises of several traits,
  `extend Square: Shape & Named { ... }`. Which
  extension runs is chosen at compile time. An extension leaves out what
  the type already has, a function or a field: `extend Int64:Plus {}`.
  A trait may refine others,
  `trait FloatingPoint: ElementaryFunctions & Textable`, whose functions
  a parameter bound by it then has too. A function it asks for may have
  type parameters of its own, `trait Mapped<E> { let .map<U>(f:(E):U):[U] }`,
  which each call settles
- a trait [as a type](trait.md#a-trait-as-a-type):
  `var shapes:[Shape] = [Circle(1.0), Square(3.0)]` holds values of any types
  that have the trait, each with its own functions; `shapes[0].grow(2.0)`
  changes one, and `shapes[0] as Circle` is a `Circle?`. One with parameters
  is one of what they are given: `[Sequence<I64>]` holds an array beside a
  range. `Shape & Named` is the type of what is of both. Where the trait
  refines `Equatable` they have `==`, and a `[Hashable:Text]` has keys of many
  types
- `a + b` on a struct is `a.plus(b)`, and so on for `- * / %` and unary
  `-` and `+`; a number beside one is made one by `Type::fromReal(n)`.
  `==` takes such a number only where it is written out: `z == 1.0`,
  and `x == 0` beside a `BigInt`
- trait extensions: `extend Sequence { let .map<U>(f:(Element):U):[U] { ... } }`
  gives a function to every type of a trait, written once in terms of
  what the trait asks for; a type's own function of that name wins. A
  trait may take types, `trait Sequence<Element>`, which each type
  settles (`extend Array<T>:Sequence<T>`) and a bound may ask for
  (`<S:Sequence<I64>>`). An extension of a trait may ask something of
  them, `extend Sequence<Element:Comparable> { ... }`, and what it gives
  is there only for the types that make them so
- sequences: arrays, maps, sets and `Bytes` are `Sequence`s, and so is any type
  with `iterator()`. Every one has `map`, `filter`, `reduce` and
  `flatMap`: `xs.filter { $0 > 1 }.map { $0 * 2 }`,
  `lines.flatMap { I64::parse($0) }` without the `nil`s,
  `m.reduce(0) { sum, each in sum + each.value }`, and
  `xs.reduce(into: 0) { (var sum, x) in sum += x }` where the function
  changes what it is given; `xs.reduce(+)` begins with the first element and is
  `nil` where there is none. `s.iterator()` is one
  walk, whose `next()` is the next element or `nil`. One of `Equatable`
  elements has `splitted`, one of `Joinable` elements `joined`:
  `["a":, "b":].joined(separator: ",")`, and one of `Comparable`
  elements `sorted()`, `min` and `max`. Elements of any kind are put in order
  by a closure: `people.sorted { $0.age < $1.age }`; and in groups by one too:
  `words.grouped { $0.count }` is a map of arrays, and
  `xs.partitioned { $0 > 0 }` those it is `true` of and the others
- a `Collection` is a sequence with a `count`, its places, `xs.indices`, and the
  element at any place, `xs.at(-1)`, which is `nil` where there is none: arrays,
  maps, sets, ranges and `Bytes` are, and a walk is not
- `trait Collection<Element>: Sequence<Element>`: a trait may refine one that
  has type parameters
- a word of the language can be a name after a `.` or `::`:
  `a.union(b)`, `let .in(other:Self):Bool`
- the spread `...xs`, every element of a sequence: `f(1, ...xs)`,
  `[...xs, ...ys]`, `[...xs:]`, and of a map in a map, `[...defaults, "k": 1]`
- sets: `[3:, 1:, 3:]`, a `[I64:]`, holds each value once, with `has`, `push`,
  `remove`, `union`, `intersection`, `difference`, `symmetricDifference`
  and `isSubset`; `a | b`, `a & b`, `a - b` and `a ~ b` are the four in
  the middle, on any type that has them, and `a + b` is `a | b`; a set of
  `Hashable` elements is `Hashable` itself, so there are sets of sets
- input: `input()` is all of standard input, `readLine()` its next line as
  a `Bytes?`, `args()` the command line as
  a `[Bytes]`, and `readFile(path)` the contents of a file as a
  `Result<Bytes, FileError>`. `union Option<T> { .some(T), nil }`, written
  `T?`, is a standard type, and `nil` is its empty choice wherever a `T?`
  is wanted (elsewhere `nil` is the one value of the type `Nil`), as `x`
  is `.some(x)` there: `let n:I64? = 1`, `return 1`, `f(1)`, and
  `var n? = 1` declares an optional of what the value is;
  `union Result<T, E> { .ok(T), .err(E) }` is
  another, for a failure that says why, and `try parse(text)` gives the
  value of either or else returns the failure from the function it is in. A
  `Result` that nothing looks at is an error: `let _ =` drops one on purpose.
  Both have `map` and `flatMap`, `half(12).flatMap(half)`, and a `Result`
  `mapError` and `flatMapError`. `try m[k].ok(or: .missing)` makes of a
  `nil` the failure that says why.
  A `FileError` is `.notFound`, `.denied`, `.isDirectory`, `.noSpace` or
  `.other(n)`, and prints as the reason. `deno task tsugi0 run FILE.tsugi ARG...` passes arguments on
- waiting: `async let f():T { ... }` is a function that can `await` a
  `Promise<T>`, and a call of it is one; `async { ... }` is such a
  closure. `sleep(seconds)`, `p.then { ... }`, `Promise::all(ps)` and
  `Promise::race(ps)` come with it, and `try await p` for a Promise of a
  `Result`. Nothing is interrupted: what waits runs when what runs has
  ended or awaits. A file can `await` at its top, among its variables
  and statements, a module too, and so can what a `World` evaluates.
  Built with `--js` a Promise is the
  JavaScript engine's own, and `fetch(url)` asks a server, by
  `method: "POST"`, with `headers: [...]` and a `body:` if it is told so
- text: `s.indexOf(part)` and `s.indexOf(part, from: i)` give an
  `I64?`, `startsWith` and `endsWith` a `Bool`; `s.splitted(separator: sep)`
  and `s.lines()` give a `[Bytes]` that `parts.joined(separator: sep)` puts
  back together; `s.trimmed()` drops white space at both ends; and `Int64::parse(s)` is
  an `I64?`, `nil` unless all of `s` is an integer that fits, as
  `U8::parse(s)` and that of every other integer type is for its own
- output: `say(x)` writes `x` and a newline to standard output, and
  `warn(x)` to standard error after where it is called, as in Perl,
  `door.tsugi line 42: x`; `print(x)` and `eprint(x)` are the two without
  the newline, and `eprint` without the place; each takes several values,
  written one after another with nothing between, `say("x = ", x)`;
  `writeFile(path, data)` to write a whole file (a
  `Result<(), FileError>` says whether it worked, and why not),
  `File::open(path)` and `File::create(path)` for a [`File`](File.md) of any
  size, read and written in pieces, `f.read(at: i, count: n)`,
  `f.write(data, at: i)`, `for page in f.chunks(size: n) { ... }` and
  `for line in f.lines() { ... }`,
  and right into a `Buffer`, `f.read(at: i, into: w)`,
  `exit(n)` to end the program with a status, and
  `die(status: n, message: m)` to say where and why first, `die(m)` and
  `die()` with status 1
- [`Buffer<T>`](Buffer.md), a block of up to nearly 4 GiB of numbers, for what
  no array holds: `let w = Buffer<F32>(1_000_000_000)`, `w[i] = 0.5`,
  `w.fill(x)`, `w.copy(from: v)`, `w.vector(at: i)` and `w.free()`; it is
  shared, not copied, and a `Collection<T>`
- numbers out of Bytes and into them, as the head of a file has them:
  `U32(bytes: b, at: 4)`, `n.toBytes(bigEndian: true)`
- `()`, the type of nothing and its value, where a type is wanted:
  `Result<(), E>`, `[()]`, a closure that returns nothing passed where
  `(A):B` is expected, `.ok(())`
- `if`/`else` and `match` as expressions; braces alone are a function,
  so a block's value is had by calling it: `{ ... }()`
- a statement ends with its line, as in Swift and Ruby; `;` is only needed
  between two statements on one line. An expression goes on to the next line
  inside `( )` and `[ ]`, or when the line ends with an operator
- a comma may follow the last item of any list: `[0, 1, 2,]`, arguments,
  parameters, fields, patterns
- named fields in a choice, `.call(name:Text, args:[Expr])`, built
  in order, `.call("f", [])`, or by name in any order,
  `.call(args: [], name: "f")`, and matched by name: `.call(name: f)` looks
  at one field and no other
- `if let x = m[k] { ... } else { ... }` for a value that may be missing
  (any pattern works: `if let .box(w, h) = s`; so do more conditions,
  `if let a = x, let b = y, a < b`, and `if let x` where `x` is the name),
  `while let line = readLine() { ... }` for as long as there is one, and
  `m[k] ?? 0` for a default
- `a?.b.c()`, which asks for more of what may be missing and is `nil` if it
  is, `a?[i]` and `f?(x)` too, and `a!` where it cannot be missing. Both change
  it where it is: `a!.push(3)`, `a?.n = 1`, `m[k]! += 1`
- `x += 1`, and `-=` `*=` `/=` `%=` `**=` `++=` `&=` `|=` `~=` `<<=` `>>=`,
  and `&+=` `&-=` `&*=` `&/=` `&**=` `&<<=` `&>>=` `<|=` `|>=`; and `o ??= x`,
  for an optional that has no value yet
- `m[k] = nil`, or any `V?` that is `nil`, takes the key out of a map
- three kinds of type: `struct Point { .x:I64, .y:I64 }` has all of its
  fields, `union Shape { .dot, .box(I64, I64) }` is one of its choices,
  and `enum Signal { .red, .yellow, .green }` is one of a list of names. An
  `enum` has `==`, `<`, `print` and use as a map key without being told,
  `Signal::all` is every one of them and `Signal::parse("red")` one by name,
  and a struct or a union `==`, `print` and use as a key wherever its
  fields have them. `.other = .choice` gives a choice another name
- a choice is written with a dot: `.box(2, 3)` and `.red` where the type
  is already known (a declared type, a parameter, the other side of `==`),
  `Shape.box(2, 3)` and `Signal.red` anywhere, and `.box(w, h)` in a
  pattern. A field of a struct is declared the same way, `.x:I64`
- `typealias Path = [Point]` gives a type that exists another name, which
  can be used wherever the type can; with type parameters,
  `typealias Try<T> = Result<T, Text>` names one type for each `T`; and
  one may name itself in what it holds, `recursive typealias VI = [VI:]`,
  a set of sets of its own kind. One may name a trait too:
  `typealias Printable = Textable`
- `Type.name` is the name of a type as a `Text`: `I64.name` is `"Int64"`,
  `[I64].name` is `"[Int64]"`, `[Text:I64].name` is `"[Text:Int64]"`,
  `Pair<Text, I64>.name` is `"Pair<Text, Int64>"`, `I64?.name` is
  `"Int64?"`.
  It is the type's one name whatever it was asked by, so `Path.name` is
  `"[Point]"`, and inside a generic function `T.name` is the name of what
  `T` is there
- unions with positional fields; nested, literal and wildcard patterns,
  and ranges as patterns: `match n { ..<0 => ..., 1...9 => ... }`,
  of [floats](Range.md#floats) too: `match bmi { ..<18.5 => ..., _ => ... }`
- several patterns for an arm: `match c { .red | .green => ..., _ => ... }`
- a guard for an arm: `match n { x if x % 2 == 0 => ..., _ => ... }`
- a struct in a pattern as it is made, `match p { Point(x: 0) => ... }`,
  in every field's order or by the names of those that matter; and
  `let Point(x, y) = p` and `for Point(x, y) in ps`, which name the fields
- a `match` that leaves something out says what, however deep:
  `` `match` does not cover `(.green, .blue)` ``; and an arm that those before
  it leave nothing for is an error too
- a `BigInt` as a pattern: `match n { 0n => ..., 1n => ..., _ => ... }`
- a tuple or a struct taken apart where a closure is given it:
  `pairs.map { ((a, b)) in a * b }`, `ps.map { (Point(x, y)) in x - y }`
- a literal of one byte, `'a'`, `'\t'` or `'\x9f'`, is a `Byte` where
  one is wanted, and a pattern of one: `b == 'a'`,
  `match b { '\n' => ..., _ => ... }`
- `Byte('a')`, the `Byte` that a literal is where nothing else says so;
  and a literal among the arguments of a generic function takes the type
  of an argument after it: `span(1, U8(5))`, `same('t', b)`
- a range of Bytes, `'a'...'z'`, as a value, `('a'...'z').has(b)` and
  `for b in 'a'...'z'`, and as a pattern,
  `match b { 'a'...'z' => ..., '0'...'9' => ..., _ => ... }`
- a `Text` literal as a pattern, which the Text equal to it fits:
  `match s { "yes" => ..., "はい" => ..., _ => ... }`; and a `Bytes` literal
  of any length as one, for `Bytes`: `match b { 'GIF89a' => ..., _ => ... }`
- `RegExp`, regular expressions in PCRE's syntax with an engine of its
  own: `/(\w+)@(\w+)/i` is checked when compiled, `RegExp(s, "i")` at run
  time. They match `Text` or `Bytes`, a grapheme at a time (`.` is a
  whole grapheme) or, with `/.../b`, a byte at a time; lazy and possessive
  repeats, atomic and named groups, back references, lookahead and
  lookbehind (of more than one length too), Unicode properties
  (`\p{Greek}`, `\p{bc=AL}`, `\p{lb=ID}`, `\p{ea=W}`, `\p{InHiragana}`,
  `\p{age=6.1}`, `\p{hst=LV}`, `\p{nv=1/2}`, ...), full case
  folding, calls of groups and recursion (`(?R)`, `(?1)`, `(?1(2))`),
  classes with set operations (`(?[...])`), scanning a group's match
  (`(*scs:(1)...)`), conditions
  (`(?(1)...)`, `(?(DEFINE)...)`), branch reset (`(?|...)`), names shared
  by groups (`(?J)`), the verbs (`(*COMMIT)`, `(*SKIP)`, `(*THEN)`, ...),
  script runs (`(*sr:...)`), callouts (`(?C1)`) to a function of the
  program's, settings such as `(*UCP)` and `(*LIMIT_MATCH=n)`, the
  switches (`(?xx)`, `(?r)`, `(?aD)`, ...) and Turkish casing of PCRE2
  10.49, and a limit on backtracking; `test`, `exec`, `matchAll`,
  `replace`, `replaceAll`, `replaceWith` and `replaceAllWith` (with a
  function), `split` and `callout`
- arithmetic, comparison and short-circuit boolean operators
- `say(x)` for anything with `Textable`; `Bytes` are written out as they are
