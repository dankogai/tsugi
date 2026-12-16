# module

Every file is a module. A file says which other files it uses, with `use`,
and what of its own those files may use, with `export`. There is nothing
else to set up: no manifest, no package, and no line in a file that says
what module it is.

`geometry.tsugi`:

```typescript
export struct Point { .x:I64, .y:I64 }

export union Shape {
  .dot(Point),
  .rect(Point, Point),
}

export let area(s:Shape):I64 {
  match s {
    .dot(_) => 0,
    .rect(a, b) => width(a, b) * (b.y - a.y),
  }
}

let width(a:Point, b:Point):I64 { b.x - a.x }
```

`main.tsugi`, beside it:

```typescript
use geometry

let main() {
  let origin = geometry.Point(0, 0)
  let r = geometry.Shape.rect(origin, geometry.Point(3, 4))
  say("0: ", geometry.area(r))
  say("1: ", geometry.area(.dot(origin)))
  match r {
    .rect(_, far) => say("2: ", far.x),
    .dot(_) => say("3: ", 'a dot'),
  }
}
```

```text
0: 12
1: 0
2: 3
```

`width` is not exported, so it is `geometry.tsugi`'s own:
`geometry.width(a, b)` in `main.tsugi` is an error,
`` `geometry.width` is not exported by its module ``.

## `use`

| Written                                           | Uses                               | Known here as     |
| ------------------------------------------------- | ---------------------------------- | ----------------- |
| `use geometry`                                    | `geometry.tsugi` beside this file  | `geometry`        |
| `use shapes from './lib/geometry.tsugi'`          | the file at that path              | `shapes`          |
| `use { area, Point as P } from './geometry.tsugi'` | some of what the file exports     | `area` and `P`    |
| `use {} from './operators.tsugi'`                 | the file, for its operators        | nothing           |

- A `use` stands at the top of a file, anywhere there: after what needs it
  too.
- `import` is the same as `use`, with `from` or without, kept for now.
- A module may also be at a URL, or be JavaScript: see
  [Elsewhere](#elsewhere).

## A module by its name

`use geometry` makes the module known by a name, and what it exports is
written with that name in front.

| Written                        | Is                                       |
| ------------------------------ | ---------------------------------------- |
| `geometry.area(s)`             | a function                               |
| `geometry.Point`               | a type, in a type: `p:geometry.Point`    |
| `geometry.Point(0, 0)`         | a value of the type                      |
| `geometry.Point::origin`       | what a type has by `::`                  |
| `geometry.Shape.rect(a, b)`    | a choice of a union                      |
| `geometry.limit`               | a top-level variable                     |
| `<T:geometry.Measured>`        | a trait, as a bound                      |

- The name begins in lower case and is the using file's own choice:
  `use shapes from './geometry.tsugi'` and `shapes.area(s)`. Another file
  may know the same module by another name.
- A choice written with the dot alone, `.rect(a, b)`, needs no module
  name, in a pattern or where its union is wanted.
- What a value has needs none either: `r.w`, `r.double()`. A type's
  fields, choices and functions go where its values go.
- A module's `var` can be assigned to, `config.verbose = true`, and its
  `let` cannot.
- In one file a name is one module. A second `use` of the name for another
  file is an error, `` `geometry` is another module already ``, and one for
  the same file changes nothing.
- A local variable hides a module of the same name.
- A bare name always means the file's own declaration, or the standard
  library's, unless it was [used bare](#names-used-bare).

## The path

```ts
use geometry from './lib/geometry.tsugi'
use util from '../util.tsugi'
```

- The path is from the directory of the file that says `use`, as an
  `import` of JavaScript is, which need not be the directory of the file
  being compiled. So a module says where the files it uses are from its
  own place, and can be moved with them.
- It begins with `./` or `../`, names the file whole, with its `.tsugi`,
  and has letters, digits, `_`, `-`, `.` and `/` alone.
- `use name` is `use name from './name.tsugi'`.
- A module that is not there is an error that says where it was looked
  for: `` cannot find module `geometry` at lib/geometry.tsugi ``.

## Names used bare

`use { ... } from` makes some of a module's names the file's to write
without the module's name, each under its own name or, with `as`, another.

```typescript
use { area, Point as P, Shape } from './geometry.tsugi'

let corner:P = P(3, 4)
say("0: ", area(Shape.rect(P(0, 0), corner)))
say("1: ", area(.dot(corner)))
```

```text
0: 12
1: 0
```

- What can be named is what the module declares at its top and exports: a
  function, a variable, a `struct`, `union` or `enum`, a `typealias` and a
  trait. What a type has, its functions and `Type::name`s, is not named:
  it comes with the type.
- `name as other` is of the same kind: a name that begins in lower case
  for a function or a variable, and with a capital for a type or a trait.
  One thing may have several names.
- It does not make the module known by a name: `geometry.area` is still
  unknown. That is `use geometry`, which the file may say as well.
- The path is not optional: there is no `use { area } from geometry`.
- A name that is used is the module's own thing and no copy. A `var` that
  is used bare is assigned to as the module's is, and both files see one
  value.
- In one file a bare name is one thing: a name that is used cannot also be
  declared at the top of the file, `` `area` is declared here too ``, and
  cannot be used again for something else. A local variable or a
  parameter hides it, as it hides the file's own.
- The names may be on several lines, and a comma may follow the last.
- The braces may hold nothing, `use {} from './operators.tsugi'`, which
  loads the module for [what comes with it](#what-comes-without-export).
- Using less of a module makes a program no smaller: a function that
  nothing calls is not compiled into it, however its module was used.

## `export`

What a file declares is its own unless it is declared `export`. That is
the one access control: there is no `private`, and nothing between.

`account.tsugi`:

```typescript
export struct Account { .owner:Bytes, .cents:I64 }

// Every function and variable of an exported `extend` is exported.
export extend Account {
  let .deposit(n:I64):Account { Account(.owner, .cents + n) }
  let ::empty = Account('nobody', 0)
}

// In one that is not, each says so for itself.
extend Account {
  let .fee():I64 { .cents / 100 }
  export let .afterFee():Account { Account(.owner, .cents - .fee()) }
}

export var opened = 0
export let limit = 1000000

export let open(owner:Bytes):Account {
  opened += 1
  note(owner)
  Account(owner, 0)
}

// The file's own: no other file sees these.
var notes:[Bytes] = []
let note(owner:Bytes) { notes.push(owner) }
export let noted():I64 { notes.count }
```

A file that uses it:

```typescript
use bank from './account.tsugi'

let a = bank.open('ann').deposit(2500)
say("0: ", a.afterFee().cents)
say("1: ", (bank.opened, bank.noted(), bank.limit))
bank.opened = 10
say("2: ", bank.opened)
say("3: ", bank.Account::empty.owner)
```

```text
0: 2475
1: (1, 1, 1000000)
2: 10
3: nobody
```

`a.fee()` there is an error, `` `account.Account::fee` is not exported by
its module ``, and so are `bank.note('x')` and `bank.notes`.

- `export` stands before `struct`, `union`, `enum`, `recursive`,
  `typealias`, `trait`, `extend`, `let`, `var` and `async let`, at the top
  of a file.
- A type's fields and choices go where the type does: none is exported or
  kept by itself. A type that should keep its inside to itself is one the
  file does not export, behind functions that it does.
- `export extend Type { ... }` exports every function and variable in the
  block. In a block without it, `export let .name()` exports that one.
  `export let Type.name()` and `export let Type::name = value` export the
  one they declare.
- The functions a trait is given, in `extend Trait { ... }`, are exported
  as a type's are, by the block or one at a time.
- An exported `var` can be assigned to by the files that use the module,
  and an exported `let` cannot.
- An exported function may call what is not exported, as `open` calls
  `note`.
- There is no `export` of a `use`: a file exports what it declares, not
  what it uses.
- `export` in the file being compiled is checked as it is anywhere and
  changes nothing, since no file uses that one.

### What is exported has exported types

What is exported has nothing in its type that is not.

```ts
struct Hidden { .n:I64 }
export let make():Hidden { Hidden(1) }
// error: `make` is exported, but `Hidden` in its type is not
```

- That holds for the types of an exported function's parameters and of
  its result, the traits asked of its type parameters, an exported
  variable's type, an exported type's fields and choices, what an
  exported `typealias` names, and what an exported trait refines and its
  functions take and give.
- So a value of a type that is a file's own never reaches another file,
  not through a result whose type was inferred either.
- A body may use anything.

### What comes without `export`

- What a type has by a trait, in `extend Type: Trait { ... }`, is there
  wherever the type and the trait both are. `export` of it, the block or
  one function, is an error. If the trait is not exported, no other file
  can call it.
- A module's operators and precedence groups come with it, to every file
  that uses it, by a name, in part or with `use {} from`.

## A module is its file

- Two paths to one file are one module, whatever each file that uses it
  calls it: `use geometry` and
  `use same from './lib/../geometry.tsugi'` are one, with one set of
  types and variables.
- Two files of one name in two directories are two modules, and their
  types are two types.
- An error that names something of a module names it by the name of the
  module's file if that is beside the file being compiled,
  `geometry.Point`, and by its path from there if not,
  `./lib/geometry.Point`, whatever the file was called where it was used.

## What runs

- Only the file being compiled has statements at its top. A module
  declares, and a statement there is an error:
  `only the file being compiled has statements at its top`.
- A module's top-level variables are all made, once, before the
  statements of the file being compiled run.
- A `main` in a module is a function like any other. Only the statements
  of the file being compiled, or else its `main`, are
  [the program](reference.md#the-program).
- Modules may use each other in a cycle.
- The file being compiled cannot be used, by any path:
  `` cannot use `main`: it is the main file ``.

## The standard library

The standard library needs no `use`, and its names are written bare. A
file may still declare a `say` or a `log` of its own, and then `STD::`
reaches the standard one.

```typescript
let say(n:I64) { STD::say(n * 2) }

say(21)
STD::say(21)
```

```text
42
21
```

- `STD::name` is always the library's `name`: `STD::say(x)`,
  `STD::Text`, `STD::Option<I64>`, `<T:STD::Printable>`, `STD::F64::pi`.
  It holds the types, traits and functions of
  [Toplevel.md](Toplevel.md) and the rest of the library.
- `STD` is a namespace alone: `STD` by itself is an error, as are
  `use STD` and a type, trait or type parameter named `STD`. So nothing
  hides it. `std` is a name like any other.
- `use core` is an error: `core` is the compiler's own name for the
  module that `STD` is.

## The modules in `modules/`

The folder [`modules/`](../modules) of the repository holds modules that
are not the standard library: small and of use, and examples of how a
module is written. Each is a file named in lower case that exports types
named with a capital, whose functions are reached with `::`.

| File                                                       | Exports                       | Is                                         |
| ---------------------------------------------------------- | ----------------------------- | ------------------------------------------ |
| [`bignum.tsugi`](../modules/bignum.tsugi)                   | `BigFloat`                    | floating-point numbers of any precision    |
| [`csv.tsugi`](../modules/csv.tsugi)                         | `CSV`, `CSVError`             | rows of fields, read and written, RFC 4180 |
| [`prime.tsugi`](../modules/prime.tsugi)                     | `n.isPrime` of every integer  | whether an integer is prime, and the primes beside it |
| [`rational.tsugi`](../modules/rational.tsugi)               | `Rational`, `BigRat`          | fractions of any integer type              |
| [`semanticVersion.tsugi`](../modules/semanticVersion.tsugi) | `SemanticVersion`             | version numbers, read, ordered and bumped  |

```typescript
use { CSV } from './modules/csv.tsugi'
use { SemanticVersion } from './modules/semanticVersion.tsugi'

// Whether the version `have` is at least `need`.
let enough(have:Text, need:Text):Bool {
  if let h = SemanticVersion::parse(have) {
    if let n = SemanticVersion::parse(need) { return h >= n }
  }
  false
}

let main() {
  let tools = "tool,have,need\nwasmtime,40.0.0,38.0.0\n" ++
    "deno,2.5.6,2.6.0\nnode,24.0.0-rc.1,24.0.0\n"
  match CSV::records(tools) {
    .err(why) => say("not CSV: ", why),
    .ok(records) => {
      var rows = [["tool", "enough"]]
      for r in records {
        let ok = enough(r["have"] ?? "", r["need"] ?? "")
        rows.push([r["tool"] ?? "", `${ok}`])
      }
      print(CSV::write(rows))
    },
  }
}
```

```text
tool,enough
wasmtime,true
deno,false
node,false
```

- The path above is from a program at the root of a checkout. Anywhere
  else, `use { CSV } from
  'https://raw.githubusercontent.com/dankogai/tsugi/main/modules/csv.tsugi'`
  fetches it once, as [Elsewhere](#elsewhere) says.
- `CSV::parse(text)` is a `Result` of the rows, each an array of its
  fields, and `CSV::records(text)` of maps from the names in the first
  row; `separator: '\t'` reads TSV. A `CSVError` says which line is
  wrong. `CSV::write(rows)` quotes the fields that need it.
- `SemanticVersion::parse(text)` is an optional, `nil` for what
  [semver.org](https://semver.org) does not allow. A version is
  `Comparable` by precedence, where `1.0.0-rc.1 < 1.0.0` and the build
  after a `+` does not count, and `Printable`; `nextMajor()`,
  `nextMinor()` and `nextPatch()` are what npm's `version` makes of it.
- They are written with `Text` literals, so they are for the compiler in
  tsugi, `bin/tsugi`, and not for stage0.

### Rational numbers

`rational`, `bignum` and `prime` are of numbers. The first gives every integer
type `n.over(d)`, a fraction, and that of `BigInt` is a `BigRat`.

```typescript
use { BigRat } from './modules/rational.tsugi'

say("0: ", 1.over(3) + 1.over(6))
say("1: ", 2.over(3) < 3.over(4), " ", 1.over(0))
say("2: ", 1n.over(3) * 2 + 0.5)
say("3: ", BigRat(text: "0.1") + BigRat(text: "0.2"))
say("4: ", (2n.over(1)).sqrt(precision: 24), " ", sqrt(4n.over(9)))
say("5: ", BigRat::pi.f64)
```

```text
0: (1/2)
1: true (1/0)
2: (7n/6n)
3: (3n/10n)
4: (11863283n/8388608n) (2n/3n)
5: 3.141592653589793
```

- `Rational<I>` takes `+`, `-`, `*`, `/`, `%` and the comparisons, all exact.
  Of a type of a fixed size it traps where a part of the result does not fit.
- A `BigRat` is a [`FloatingPoint`](trait.md#the-number-traits), so it has the
  functions of one, and generic functions over one take it. What is not
  rational is rounded, to 128 bits or as many as `precision:` says.

### Floating-point numbers of any precision

```typescript
use { BigFloat } from './modules/bignum.tsugi'

let two:BigFloat = 2
say("0: ", sqrt(two))
say("1: ", two.sqrt(precision: 64))
say("2: ", BigFloat(text: "0.1") * 3)
say("3: ", two ** 1000000)
BigFloat::precision = 200
say("4: ", BigFloat::pi)
```

```text
0: 1.41421356237309504880168872420969807857
1: 1.414213562373095048763788073031832936977
2: 0.3000000000000000000000000000000000000002
3: 9.90065622929589825069792361630190325073e+301029
4: 3.141592653589793238462643383279502884197169399375105820974944
```

- `+`, `-`, `*` and `%` are exact, so a product has the bits of both its
  factors; `/` and the functions are rounded to `BigFloat::precision` bits.
- It is written with the fewest digits that read back as the same number of
  `BigFloat::precision` bits. Line 1 is a number of 64 bits, with the digits
  it takes to tell it from its neighbours of 128.
- `bignum.tsugi` uses `rational.tsugi`, which must be beside it.

### Primes

```typescript
use prime from './modules/prime.tsugi'

say("0: ", 97.isPrime, " ", 91.isPrime)
say("1: ", 100.nextPrime, " ", 100.prevPrime)
say("2: ", I64::primes.prefix(8).array())
say("3: ", ((1n << 127) - 1).isPrime)
say("4: ", (1n << 200).nextPrime.isSurelyPrime)
```

```text
0: true false
1: 101 some(97)
2: [2, 3, 5, 7, 11, 13, 17, 19]
3: true
4: (isPrime: true, isProbable: true)
```

- Below 3,317,044,064,679,887,385,961,981 the answer is proven. A greater
  number that is said to be prime has passed a test that no composite is
  known to pass, and `isSurelyPrime` says so.

[modules/README.md](../modules/README.md) lists all that each of them has.

## Elsewhere

| Module                         | Written                                                  | See                                             |
| ------------------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| at a URL                       | `use geometry from 'https://example.com/geometry.tsugi'` | [Modules by URL](reference.md#modules-by-url)   |
| of JavaScript, with `--js`     | `use { now():Float64 } from './clock.js'`                | [JavaScript.md](JavaScript.md)                  |
| in what a `World` evaluates    | `w.eval("use geometry; ...")`                            | [World.md](World.md)                            |

- A module at a URL is used as any other is, by a name or in part, and
  what it uses in turn is from its own URL. `bin/tsugi` fetches it once
  into `.tsugi/` beside the program, and `tsugi.lock` there holds it to
  what it was.
- A JavaScript module has no types and no `export` of tsugi's, so the
  file that uses a function of one writes its type.
- What a World evaluates may `use` modules, from the current directory.

## What goes wrong

| Written                                         | Error                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `use nothing`                                   | `` cannot find module `nothing` at nothing.tsugi ``                    |
| `use Geometry`                                  | `` expected a module name, found `Geometry` ``                         |
| `use a from 'lib/a.tsugi'`                      | ``the path of a module begins with `./`, `../` or `https://` ``        |
| `use a from './lib/a'`                          | ``a module is a file whose name ends in `.tsugi` ``                    |
| `use geometry` twice, for two files             | `` `geometry` is another module already ``                             |
| `geometry.width(a, b)`                          | `` `geometry.width` is not exported by its module ``                   |
| `use { width } from './geometry.tsugi'`         | `` `geometry.width` is not exported by its module ``                   |
| `use { nothing } from './geometry.tsugi'`       | `` module `geometry` has no `nothing` ``                               |
| `use { area } from geometry`                    | `` expected `from` and the path of a module, as in `from './name.tsugi'`, found `geometry` `` |
| `use { area as Area } from './geometry.tsugi'`  | `` another name for `area` begins in lower case, as it does ``         |
| `use { area }` and `let area()` in one file     | `` `area` is declared here too ``                                      |
| `bank.limit = 3`, of an exported `let`          | `` cannot assign to `limit`: declare it with `var` ``                  |
| `export say(1)`                                 | `` expected `struct`, `union`, `enum`, `typealias`, `trait`, `extend`, `let` or `var` after `export`, found `say` `` |
| `export use geometry`                           | the same, `` found `use` ``                                            |
| `export extend R: Equatable { ... }`            | ``there is no `export` of what a type has by a trait: it is there wherever the type and the trait are`` |
