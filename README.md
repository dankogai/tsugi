# tsugi

The tsugi programming language: statically typed, garbage-collected, with
unions and pattern matching, compiled to WebAssembly.

```
recursive union Expr {
  .num(I64),
  .add(Expr, Expr),
  .neg(Expr),
}

let eval(e:Expr):I64 {
  match e {
    .num(n)    => n,
    .add(a, b) => eval(a) + eval(b),
    .neg(a)    => 0 - eval(a),
  }
}

let e:Expr = .add(.num(1), .neg(.num(2)))
say(eval(e))
```

## Documents

The [documents](documents/) folder has the full story:

- [tour](documents/tour.md): the language by example
- [reference](documents/reference.md): every rule and built-in
- a page for each standard type:
  [Integers](documents/Integers.md),
  [BigInt](documents/BigInt.md),
  [FloatingPoint](documents/FloatingPoint.md),
  [Complex](documents/Complex.md),
  [Bool](documents/Bool.md), [Bytes](documents/Bytes.md),
  [String](documents/String.md),
  [Array](documents/Array.md), [Map](documents/Map.md),
  [Set](documents/Set.md), [Range](documents/Range.md),
  [RegExp](documents/RegExp.md),
  [Sequence](documents/Sequence.md),
  [Optional](documents/Optional.md), [Ref](documents/Ref.md),
  [Result](documents/Result.md) and
  [Tuple](documents/Tuple.md)
- [types](documents/type.md), and what a program declares:
  [Function](documents/Function.md), [struct](documents/struct.md),
  [union](documents/union.md) and [trait](documents/trait.md)
- [literals](documents/literals.md) and
  [operators](documents/operators.md): every one, by example
- [top level](documents/Toplevel.md): `say`, `sequence` and the other
  functions and values every program has
- [World](documents/World.md): `eval`, which runs tsugi source while the
  program runs
- [design](documents/design.md): the decisions and their reasons
- [stage0](documents/stage0.md): inside the bootstrap compiler
- [roadmap](documents/roadmap.md): what is missing

And the [examples](examples/) folder has whole programs: a quine, the
lambda calculus, the SKI combinators, and a Brainf*ck interpreter and
compiler.

## Design

- **One backend: wasm + WASI.** Native code comes from running the wasm
  through an AOT runtime, not from hand-written arm64/amd64 backends.
- **WasmGC for memory.** union values are GC structs; there is no collector or
  shadow stack in the runtime.
- **Generics by monomorphization.** Each instantiation of a generic function
  or type that is reachable from `main` is compiled as its own copy, so no
  value is ever boxed. The price is that polymorphic recursion is rejected.
- **Values, copied on write.** A struct, an array, a map and a set are
  values, as in Swift: `var b = a` is a copy, but one made only when it
  is needed. Each such value carries a flag, set once a second variable,
  field or element may hold it, and changing a flagged one changes a copy
  instead. What is meant to be shared is held through a reference, `T^`.
- **Closures copy a `let` and share a `var`.** A function value is a GC
  struct holding its code and each variable it uses: a copy of a `let`,
  which cannot differ from the original, and a reference to a box that
  holds a `var`, which the function it is written in uses too. Only a `var`
  that a closure uses is kept in a box. Top-level variables are not
  captured at all; there is one of each.
- **No C FFI.** The outside world is reached through WASI and host imports.
- **Self-hosting early.** `stage0/` is a throwaway bootstrap compiler. Once
  tsugi can compile itself, the self-compiled `.wasm` becomes the bootstrap
  and stage0 is deleted.

## stage0

A TypeScript compiler that runs on [Deno](https://deno.com) and emits WAT,
assembled by [watr](https://github.com/dy/watr). It is written as plain
functions over tagged unions so that it can be translated into tsugi almost
line for line.

```bash
cd stage0
deno task tsugi0 run tests/expr.tsugi     # compile and run
deno task tsugi0 wat tests/expr.tsugi     # show the generated WAT
deno task tsugi0 build tests/expr.tsugi   # write tests/expr.wasm
deno task test                            # golden tests in tests/
```

| File         | Role                                                   |
| ------------ | ------------------------------------------------------ |
| `lexer.ts`   | source text to tokens                                  |
| `float.ts`   | float literals to their exact bit patterns             |
| `parser.ts`  | tokens to AST (`ast.ts`), recursive descent            |
| `check.ts`   | name resolution, type inference, traits, exhaustiveness |
| `emit.ts`    | checked AST to WAT: monomorphization, closure lifting  |
| `runtime.ts` | hand-written WAT prelude: `print`, hex floats            |
| `core.tsugi` | runtime in tsugi: standard traits, floats and text     |
| `bigint.tsugi`, `bigint_js.tsugi` | more of `core`: `BigInt` by tsugi itself, or with `--js` by a JavaScript engine |
| `compile.ts` | module loading, the pipeline                           |
| `host.ts`    | a minimal WASI host, and the engine's `BigInt`         |

## Using it

The compiler is a WASI program, kept built in `bootstrap/tsugi.wasm`. With
[wasmtime](https://wasmtime.dev) installed, nothing else is needed:

```bash
bin/tsugi build hello.tsugi       # write hello.wasm
wasmtime run --dir . hello.wasm   # run it
sh bootstrap/test.sh              # build the compiler with itself and test it
```

`--dir .` lets a program see the directory it is run in. To open
`../notes.txt` it has to be given `--dir ..` as well, and `--dir /` for a
whole path such as `/etc/hosts`. `bin/tsugi` gives the compiler all three.

A program built with `--js` has the [`BigInt`](documents/BigInt.md) of a
JavaScript engine, several times faster than tsugi's own, and needs such
an engine to run: `bin/tsugi-js` runs it in [Deno](https://deno.com).

```bash
bin/tsugi build --js big.tsugi    # write big.wasm
bin/tsugi-js big.wasm             # run it
```

## compiler

The compiler written in tsugi, which will replace stage0. It is a
translation of stage0, file by file, with an assembler of its own where
stage0 uses a JavaScript library, and each part is tested against the part it
stands for. It compiles every program stage0 does into the same wasm module,
byte for byte. One of those programs is the compiler: built by itself, it is
the module it was run from.

```bash
cd stage0
deno task tsugi0 run ../compiler/main.tsugi tokens tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi tree tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi check tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi wat tests/expr.tsugi
deno task tsugi0 run ../compiler/main.tsugi build tests/expr.tsugi
```

| File            | Role                                    | State                              |
| --------------- | --------------------------------------- | ---------------------------------- |
| `ast.tsugi`     | the syntax tree, types, error reporting | as `ast.ts`                        |
| `lexer.tsugi`   | source text to tokens, floats included  | same tokens as `lexer.ts`          |
| `parser.tsugi`  | tokens to the syntax tree               | same tree as `parser.ts`           |
| `compile.tsugi` | a main file to its whole program        | loads modules as `compile.ts` does |
| `check.tsugi`   | names and types                         | same checked program as `check.ts` |
| `dump.tsugi`    | a tree as text, for comparing           | same text as `dump.ts`             |
| `emit.tsugi`    | the checked tree to WAT                 | same WAT as `emit.ts`              |
| `runtime.tsugi` | the WAT prelude                         | made from `runtime.ts`             |
| `corelib.tsugi` | the source of `core`                    | made from `core.tsugi` and the two of `BigInt` |
| `assemble.tsugi` | WAT to a wasm module                   | same bytes as stage0's assembler   |
| `main.tsugi`    | command line: `tokens`, `tree`, `check`, `wat`, `build` |                    |

`deno task test` compares the two lexers, the two parsers, the two checkers,
the two emitters and the two assemblers on every tsugi source in the
repository, and on the samples in `compiler/tests`, and has the compiler
build itself twice over. The compiler carries the runtime prelude and the
source of `core` inside itself: `runtime.tsugi` and `corelib.tsugi` are
written by `deno task embed`, which is to be run after changing `runtime.ts`,
`core.tsugi`, `bigint.tsugi` or `bigint_js.tsugi`, and a test fails if it
was not.

`bootstrap/tsugi.wasm` is a compiler built earlier, kept so that the
compiler can be built without stage0. It need not be the newest, only able
to build today's source; `deno task bootstrap` writes it anew. Apart from
the tests under Deno, `bootstrap/test.sh` uses wasmtime and nothing of
stage0 but its test programs: the kept module builds the compiler, the
result builds itself until it no longer changes, and that compiler compiles
and runs every golden test in `stage0/tests`.

### What the language has so far

- number types state their size: `Int64`, `Float64` and `Float32` (IEEE
  754), with `I64`, `F64` and `F32` as built-in shorter names for them. There is
  no `Int` or `Float`. Integer literals may be hex (`0xff`), and a `_`
  between digits groups them (`1_000_000`)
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
  `Result`. `pow(base, exponent, modulus: m)` is the power modulo `m`,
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
- the number traits: every number is `Numeric`, with `x.abs()` and the
  arithmetic, so generic code can add; the
  integers are `Integer`, with `T::max` and `T::min`, and
  `SignedInteger` or `UnsignedInteger`; the floats are `FloatingPoint`,
  with `T::nan`, `T::infinity`, `T::pi`, `T::greatestFiniteMagnitude`,
  `T::leastNormalMagnitude`, `T::leastNonzeroMagnitude` and `T::ulpOfOne`
- a trait can ask for a property of the type, `let ::max:Self`, which an
  extension gives as `let ::max = 255`
- `BigInt`, an integer of any size, written `42n` as in JavaScript:
  `2n ** 100n`, with `+ - * / % **`, the bitwise operators and shifts,
  `pow(a, b, m)`, `BigInt(n)`, `I64(x)` and `F64(x)`; a number written
  beside one is made one, `x + 1` and `x == 0`
- complex numbers: `Complex<F>` of either float type, `1.0 + 2.0.i`, with
  `+ - * /`, `z.abs`, `z.arg`, C11's functions (`exp(z)`, `sqrt(z)`,
  `Complex<F64>::atanh(z)`, `conj(z)`) and Annex G's infinities and
  signed zeros; it prints as `(1.0+2.0.i)`. `GaussianInt<I>` has integer
  parts, `3 + 4.i`, and a `/` that rounds to the nearest, with `%`
- `Byte`, one element of a `Bytes`: it prints as its character, `b.u8` is
  its number as a `U8`, and `n.byte` the byte of a `U8`
- `+ - * /`, comparisons and `==` on both (`%` on `Int64` only), and on
  `Int64` the bitwise `& | ~` (`a ~ b` is the exclusive or, `~a` flips
  every bit) and the shifts `<< >>`. The two
  never mix: convert with `F64(n)` and `I64(x)`, or `Float64(n)` and
  `Int64(x)`; to an integer drops the fraction, and traps on NaN or a value
  out of range
- float literals in decimal (`1.5`, `6.02e23`) or as C hex floats
  (`0x1.8p1`, hex digits then a power of two), rounded to nearest, ties to even
- `say(x)` writes a float the way C's `printf('%.17g')` does: decimal, and
  with enough digits to be lossless (`0.1` prints as `0.10000000000000001`)
- `x.hex` is the float as hex float text. The value always has its sign,
  and so does the exponent unless it is zero: `+0x1.8p+1`, `-0x1p-3`,
  `+0x1p0`, `-0x0p0`. It is short for `x.text(radix: 16, sign: true,
  prefix: true, expsign: true)`, each of which may be left out
- `n.text(radix: 16)` is an integer in another base, 2 to 36, and `n.hex`,
  `n.oct` and `n.bin` are short for that with `sign: true, prefix: true`:
  `42.hex` is `+0x2a` and `0.hex` is `0x0`
- `F64(sign: 1, exponent: -1, significand: 3)` makes a float of three
  integers, `sign * significand * 2^exponent`, here `1.5`: rounded to
  nearest, `inf` when too large, and `nan` when `sign` is 0
- `x.sign`, `x.exponent` and `x.significand` take a float apart into
  those integers, the significand odd: `1.5` is 1, -1 and 3
- `F64::zero`, `F64::nan`, `F64::infinity`, and the constants of JavaScript's `Math`:
  `F64::pi`, `F64::e`, `F64::ln2`, `F64::ln10`, `F64::log2e`,
  `F64::log10e`, `F64::sqrt2` and `F64::sqrt1_2`
- `Float32` has all that `Float64` has: a float literal is one where one
  is wanted (`let x:F32 = 0.1`, `2.0 * x`), `F32(y)` and `F64(x)` convert
  between the two, and `say(x)` writes nine digits, as C's `%.9g`
- math functions of the floats: `x.sqrt()`, `x.abs()`, `x.ceil()`,
  `x.floor()`, `x.trunc()`, `x.round()`, `x.roundEven()`, `x.min(y)`,
  `x.max(y)` and `x.copysign(y)`
- the functions of JavaScript's `Math`, as functions of `F64` and `F32`
  and at the top for either: `F64::sin(x)` or `sin(x)`, `cos`, `tan`,
  `asin`, `acos`, `atan`, `atan2(y, x)`, `sinh`, `cosh`, `tanh`, `asinh`,
  `acosh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log2`, `log10`,
  `pow(x, y)`, `sqrt`, `cbrt`, `hypot(x, y)`, `sign`, `abs` and the rest;
  fdlibm's, ported to tsugi, each within an ulp or two; and `random()`,
  from WASI's `random_get`
- `F64(text)` reads a float the way C's `strtod` does: optional white space
  and sign, then decimal (`1.5`, `.5`, `1e-3`), a hex float (`0x1.8p1`),
  `inf`/`infinity` or `nan` in any case; whatever follows the number is
  ignored. The result is the nearest float, ties to even, so text from
  `print` or `.hex` reads back as the same number. Text with no number in it
  reads as `nan` (where `strtod` returns 0 and reports it another way)
- `nan` is written `nan` in both forms, never with a sign; infinity is `inf`
  and `-inf` in decimal, `+inf` and `-inf` in hex
- `Bool`
- `Bytes`, a sequence of bytes, quoted with `'`: `'text'`, or
  `'''text'''` over several lines. Only printable ASCII is written as it
  is; anything else is an escape, `\t` or `\xNN`, so `次` is
  `'\xe6\xac\xa1'`
- `String`, text as characters, each a grapheme cluster as in Swift:
  `"次"`, `"""` over several lines, and a template between
  backticks, `` `n is ${n}` ``, where `${value}` is the text of a value.
  `s.codepoints` and `s.bytes` are its other two views. `s[n]` is the
  character at place `n` and `s[m ..< n]` the String of a
  [range](documents/Range.md) of places, counted in characters. stage0 has the
  type but reads no literal of it
- the Unicode Character Database, as Python's `unicodedata` has it:
  `s.normalize()` (`form: .nfc`, `.nfd`, `.nfkc` or `.nfkd`); `s.upper()`,
  `s.lower()` and `s.fold()` by the full case mappings, `ß` to `SS` and a
  final sigma, with `language: 'tr'`, `'az'` or `'lt'` for theirs;
  `s.title()`, `s.ucfirst()` and `s.lcfirst()` in title case;
  `s.graphemes`; `s.trim()`, `s.trimStart()`, `s.trimEnd()`,
  `s.padStart(n, with: f)`, `s.padEnd(n)`, `s.repeat(n)`, `s.reversed()`
  and `s.sorted(by: f)`, by characters; and of a code point, a `U32`,
  `.name`, `.category`, `.isLetter` and the like, `.combining`, `.upper`,
  `.decomposition`, `.script` and `.hasProperty('Emoji')`
- arrays: `[T]` (or `Array<T>`), written `[1, 2, 3]`, which grows at its end: `xs.push(x)`
  and `xs.pop()`
- maps: `[K:V]` (or `Map<K, V>`), written `['a': 1, 'b': 2]` or `[:]` when
  empty. `m[k]` is an
  `V?`, `m[k] = v` sets a key, and there are `m.count`, `m.has(k)`,
  `m.remove(k)`, `m.keys()` and `m.values()`. Keys stay in the order they
  were first set, and may be of any type with the standard traits `Hashable`
  and `Equatable`: integers, `Bool`, `Bytes`, arrays of those, or your own
- on both `Bytes` and arrays: `x.count`, `x[i]` (a `Byte` for
  `Bytes`), `x.slice(from, to)`, which is also `x[from ..< to]`, and
  `a ++ b`. A bad index or range traps
- `Range<I>`, the integers from one to another, as a value:
  `first ... last` includes `last` and `first ..< finish` stops before
  `finish`, of any integer type and with any sign, `-1 ... +1`. A range
  is a `Sequence`, with `count` and `has(x)`, and as an index it takes a
  slice, `xs[m ..< n]`. One end may be left out: `first...`, `...last`
  and `..<finish`, so `xs[n...]` is the rest of `xs`.
  `r.stride(by: n)` is every `n`th integer of a range, and with `n` less
  than zero it walks down from the last
- `array(n) { i in ... }` builds an array from its indices, and
  `bytes(xs)` turns a `[Byte]` into `Bytes`
- functions of a type: `let Point.plus(q:Point):Point { ... }` gives a
  type a function called on a value, `p.plus(q)`, with `self` in its
  body; `let Point::diagonal(n:I64):Point { ... }` one that belongs to
  the type, `Point::diagonal(3)`, as `let Point::origin = Point(0, 0)`
  or `var Point::count = 0` gives it a variable. Any type can be given
  them, built-in ones too, and `extend Point { ... }` holds several at
  once, each without the type's name: `let .plus(q:Point):Point`,
  `let ::origin = Point(0, 0)`. Inside, `.x` is short for `self.x`,
  `::origin` for `Self::origin`, and `Self` is the type
- properties: `let Point.norm:I64 { .x * .x + .y * .y }`, or
  `let .norm:I64 { ... }` in an extension, is
  worked out at each read, `p.norm`, and cannot be assigned to.
  `var .name:T { get { ... } set { ... } }` can be: `p.name = x` runs
  `set` with `x` as `newValue`. A trait can ask for either:
  `trait Hashable { let .hashValue:I64 }`
- `===` and `!==`, identical and not, for any type, as JavaScript's
  `Object.is`: numbers bit for bit (`F64::zero !== -F64::zero`,
  `F64::nan === F64::nan`), anything else when it is the same object
- three standard traits: `Equatable` behind `==` and `!=`, `Comparable`
  behind `<`, `>`, `<=` and `>=`, and `Printable` behind `print`. Numbers,
  `Bool`, `Bytes` and arrays of them implement all three
  (`'apple' < 'pear'`, `[1, 2] == [1, 2]`, `say([1.5, 2.5])`); a
  program's own types do once it writes
  `extend Point:Equatable { let .equals(b:Point):Bool { ... } }`,
  and likewise `less` for `Comparable` and `text` for `Printable`.
  `(42).text()` is `"42"`, a String, and so is `x.toString()`. The text
  of Bytes is only for ASCII: escape them first, `bs.escape()`
- mutation: `var x = 0` declares a variable that `x = x + 1` can assign
  to, and `xs[i] = v` stores into an `Array` or `Bytes`. Those two are
  references: a change through one name is seen through every other, and
  `++` and `slice` always make a new one. A change is made only through a
  `var`: `xs.push(v)`, `xs[i] = v` and `p.x = v` are errors when `xs` or
  `p` is a `let`, and a function that changes `self` is declared
  `var .name(...)`, which only a `var` can call. `for var x in xs`,
  `if var x = e` and `.some(var x)` bind a `var`
- no `main` needed: the statements at the top of the file being compiled
  are the program, run in order among its variables. A file that only
  declares starts at `let main() { ... }` instead, and with statements
  `main` is a function like any other
- top-level variables: `let limit = 100` or `var count = 0` outside any
  function is one value for the whole program, made before `main` runs, in
  the order written. Every function can use it, function values included,
  and another module writes `config.limit`
- tuples: `(1, 'one')` is a value of the type `(I64, Bytes)`, with members
  `t.0` and `t.1`. Members may be named, `(name: 'tsugi', value: 42).value`,
  and the names are no part of the type: `(x:T, y:U)` is `(T, U)`.
  `let (q, r) = divmod(7, 2)` names the members and `(x, y) = (y, x)`
  swaps two variables. `(p, q)` is a pattern in `match` and `if let`, and
  `for (key, value) in pairs` names the members of each element. Tuples
  of two to eight members are printed,
  compared, ordered and used as keys of a map, member by member
- structs: `struct Point { .x:I64, .y:I64 }` declares one, and the name
  of the type makes one: `Point(3, 4)`, the fields in the order declared,
  or `Point(x: 3, y: 4)`, by name, and then in any order, so
  `Point(y: 4, x: 3)` is the same value. There is no `new`. A field
  declared with a default, `n:I64 = 0`, may be left out. Type arguments
  are worked out, or written: `Pair<I64, I64>(1, 2)`, `Stack<Bytes>()`.
  Values are all named or all not, with one exception: the last field
  may be variadic, `zs:I64...`, a `[I64]` of the values given with no
  name after the others, so `Point(y: 4, x: 3, 0, 1, 2)` has
  `zs == [0, 1, 2]`.
  `Point { x: 3, y: 4 }` is the same thing written as a literal. `p.x`
  reads a field and `p.x = 3` assigns one. Structs can be generic, as in
  `struct Pair<A, B> { .first:A, .second:B }`, and like arrays are references
- modules: every file is one. `use geometry` loads `geometry.tsugi` from
  the directory of the file being compiled, and its functions, types and
  the choices of its unions are then written `geometry.area(s)`,
  `geometry.Point`, `geometry.Shape.rect(a, b)`. Unqualified names always mean the current file's
  own. Only the main file's statements, or else its `main`, run.
  `import geometry` is the older spelling of `use geometry`, kept for now
- `STD::`, the namespace of the standard library: `STD::say` is the
  standard `say` even in a file that declares its own, and
  `STD::log(STD::exp(1.0))`, `STD::String` and `STD::F64::pi` are always
  the library's. `STD` is a namespace and nothing else: no value, no
  module to `use`, and no name a file can declare
- `eval("6 * 7")`, which checks and runs tsugi source in a `World`, an
  interpreter apart from the program, and gives `.ok(.int(42))`, or
  `.err` with a compile error or a trap's message: see
  [World](documents/World.md). Evaluated code may `use` modules from the
  current directory, and `eval` in turn. A program carries the compiler
  for it only if it names `eval`, `World` or `global`
- `for x in xs { ... }` over an array, `Bytes`, a map
  (`for (k, v) in m`), a set or any other `Sequence`, and over integers
  with `for i in 0 ..< n` (or `0 ... n` to include `n`), a
  [range](documents/Range.md) like any other;
  `while cond { ... }`;
  `break` and `continue`, which can name the loop they mean:
  `outer: for ... { ... break outer ... }`
- `return` and `return value`, which leave the innermost function
- functions are values declared with `let`, as everything else is:
  `let add(a:I64, b:I64):I64 { a + b }`, which is
  `let add:(I64, I64):I64 = { a, b in a + b }` written the short way;
  `var` instead makes a variable that can be given another function
  later. `let` with inferred or annotated type
- a variadic last parameter, `let sum(xs:I64...)`, a `[I64]` of the
  arguments that follow the others: `sum()`, `sum(1, 2, 3)`; a trait's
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
  type is written `(I64, I64):Bool`, and `(A):Unit` when it returns
  nothing. A closure that is the last argument may follow the call,
  `array(5) { i in i * i }`, and alone needs no parentheses,
  `xs.each { say($0) }`.
- parameters are `let` by default; `var n:I64` makes one a variable of
  the function, which the caller does not see assigned to:
  `let gcd(var a:I64, var b:I64):I64 { ... }`
- the last parameters may have default values,
  `let greet(name:Bytes, greeting:Bytes = 'hello')`, and a call may
  leave them out: `greet('tsugi')`
- an argument may be given by the name of its parameter, and then in any
  order: `greet(greeting: 'hi', name: 'tsugi')`
  Declared functions (generic ones too) can be passed by name. A name
  is always the function and `()` always the call: `print` is a value,
  `Point::norm` is the function taking a point, and `p.norm` is that
  function already holding `p`
- traits: `trait Printable { let .text():String }` declares functions a
  type may promise, `extend Point:Printable { ... }` keeps the promise, and
  `let f<T:Printable + Zero>(x:T)` requires it of a type parameter, which
  can then use `x.text()` and `T::zero()`. An extension for a generic type
  covers all its arguments, `extend List<T:Printable>:Printable`. Which
  extension runs is chosen at compile time. A trait may refine others,
  `trait FloatingPoint: ElementaryFunctions + Printable`, whose functions
  a parameter bound by it then has too
- `a + b` on a struct is `a.plus(b)`, and so on for `- * / %` and unary
  `-` and `+`; a number beside one is made one by `Type::fromReal(n)`.
  `==` takes no such number: `z == 1.0 + 0.0.i`, not `z == 1.0`; but
  beside a `BigInt` a number written out does, `x == 0`
- trait extensions: `extend Sequence { let .map<U>(f:(Element):U):[U] { ... } }`
  gives a function to every type of a trait, written once in terms of
  what the trait asks for; a type's own function of that name wins. A
  trait may take types, `trait Sequence<Element>`, which each type
  settles (`extend Array<T>:Sequence<T>`) and a bound may ask for
  (`<S:Sequence<I64>>`)
- sequences: arrays, maps, sets and `Bytes` are `Sequence`s, and so is any type
  with `iterator()`. Every one has `map`, `filter`, `reduce` and
  `flatMap`: `xs.filter { $0 > 1 }.map { $0 * 2 }`,
  `m.reduce(0) { sum, each in sum + each.value }`. `s.iterator()` is one
  walk, whose `next()` is the next element or `nil`
- a word of the language can be a name after a `.` or `::`:
  `a.union(b)`, `let .in(other:Self):Bool`
- sets: `Set([3, 1, 3])` holds each value once, with `has`, `insert`,
  `remove`, `union`, `intersection`, `difference` and `isSubset`;
  `a | b`, `a & b` and `a ~ b` are the three in the middle, on any type
  that has them
- input: `input()` is all of standard input, `readLine()` its next line as
  a `Bytes?`, `args()` the command line as
  a `[Bytes]`, and `readFile(path)` the contents of a file as a
  `Result<Bytes, FileError>`. `union Option<T> { .some(T), nil }`, written
  `T?`, is a standard type, and `nil` is its empty choice wherever a `T?`
  is wanted (elsewhere `nil` is the one value of the type `Nil`);
  `union Result<T, E> { .ok(T), .err(E) }` is
  another, for a failure that says why, and `try parse(text)` gives the
  value of either or else returns the failure from the function it is in.
  A `FileError` is `.notFound`, `.denied`, `.isDirectory`, `.noSpace` or
  `.other(n)`, and prints as the reason. `deno task tsugi0 run FILE.tsugi ARG...` passes arguments on
- text: `s.find(part)` and `s.findFrom(part, i)` give an
  `I64?`, `startsWith` and `endsWith` a `Bool`; `s.splitted(separator: sep)`
  and `s.lines()` give a `[Bytes]` that `parts.joined(separator: sep)` puts
  back together; `s.trim()` drops white space at both ends; and `Int64::parse(s)` is
  an `I64?`, `nil` unless all of `s` is an integer that fits
- output: `say(x)` writes `x` and a newline to standard output, and
  `warn(x)` to standard error, as in Perl; `print(x)` and `eprint(x)` are
  the two without the newline;
  `writeFile(path, data)` to write a whole file (a
  `Result<Unit, FileError>` says whether it worked, and why not), and
  `exit(n)` to end the program with a status
- `Unit`, the type of nothing, where a type is wanted: `Result<Unit, E>`,
  `[Unit]`, a closure that returns nothing passed where `(A):B` is
  expected. `()` is its value, as in `.ok(())`
- `if`/`else` and `match` as expressions; braces alone are a function,
  so a block's value is had by calling it: `{ ... }()`
- a statement ends with its line, as in Swift and Ruby; `;` is only needed
  between two statements on one line. An expression goes on to the next line
  inside `( )` and `[ ]`, or when the line ends with an operator
- a comma may follow the last item of any list: `[0, 1, 2,]`, arguments,
  parameters, fields, patterns
- named fields in a choice, `.call(name:Bytes, args:[Expr])`, built
  in order, `.call('f', [])`, or by name in any order,
  `.call(args: [], name: 'f')`, and matched by name: `.call(name: f)` looks
  at one field and no other
- `if let x = m[k] { ... } else { ... }` for a value that may be missing
  (any pattern works: `if let .box(w, h) = s`), and `m[k] ?? 0` for a default
- `x += 1`, and `-=` `*=` `/=` `%=` `**=` `++=` `&=` `|=` `~=` `<<=` `>>=`,
  and `&+=` `&-=` `&*=` `&/=` `&**=` `&<<=` `&>>=`
- three kinds of type: `struct Point { .x:I64, .y:I64 }` has all of its
  fields, `union Shape { .dot, .box(I64, I64) }` is one of its choices,
  and `enum Signal { .red, .yellow, .green }` is one of a list of names. An
  `enum` has `==`, `<`, `print` and use as a map key without being told
- a choice is written with a dot: `.box(2, 3)` and `.red` where the type
  is already known (a declared type, a parameter, the other side of `==`),
  `Shape.box(2, 3)` and `Signal.red` anywhere, and `.box(w, h)` in a
  pattern. A field of a struct is declared the same way, `.x:I64`
- `typealias Path = [Point]` gives a type that exists another name, which
  can be used wherever the type can; with type parameters,
  `typealias Try<T> = Result<T, Bytes>` names one type for each `T`
- `Type.name` is the name of a type as `Bytes`: `I64.name` is `'Int64'`,
  `[I64].name` is `'[Int64]'`, `[Bytes:I64].name` is `'[Bytes:Int64]'`,
  `Pair<Bytes, I64>.name` is `'Pair<Bytes, Int64>'`, `I64?.name` is
  `'Int64?'`.
  It is the type's one name whatever it was asked by, so `Path.name` is
  `'[Point]'`, and inside a generic function `T.name` is the name of what
  `T` is there
- unions with positional fields; nested, literal and wildcard patterns,
  and ranges as patterns: `match n { ..<0 => ..., 1...9 => ... }`
- `RegExp`, regular expressions in PCRE's syntax with an engine of its
  own: `/(\w+)@(\w+)/i` is checked when compiled, `RegExp(s, 'i')` at run
  time. They match `String` or `Bytes`, a character at a time (`.` is a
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
- `say(x)` for anything with `Printable`; `Bytes` are written out as they are

### Not yet

- more of traits: default bodies, traits with type parameters, two
  traits asking one type for the same name, trait values
  chosen at run time, and deriving the standard traits for structs and unions
- `array(n, f)` and `bytes(xs)` as functions of their types
- properties with a getter and a setter; `x.count` is built in
- more of ranges: ends that are not integers
- noticing that `while true { ... }` never falls through: a function that
  ends in one still needs a final value or `return`
- more of `String`: searching and splitting
- struct patterns in `match`, and `while let`
- private declarations (everything in a module is visible to its users),
  nested module paths, and importing names so they can be used unqualified
- the shortest decimal that reads back (`0.1` rather than
  `0.10000000000000001`); `%` on floats
- full exhaustiveness checking: nested patterns currently need a catch-all arm
