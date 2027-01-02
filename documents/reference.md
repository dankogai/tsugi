# tsugi reference

This states the rules of the language as stage0 implements them. For a
gentler introduction read [tour.md](tour.md) first, and for the syntax
alone, rule by rule, [grammar.md](grammar.md).

## Source text

- A program is one or more files of UTF-8 text with the extension `.tsugi`.
  A byte order mark at the start of a file is passed over.
- White space separates tokens and is otherwise ignored.
- A comment runs from `//` to the end of the line.
- Names are made of letters, digits and `_`, and do not start with a
  digit. Letters are Swift's: past ASCII, `café`, `次`, `Δ` and `𝑥` are
  names, and a combining mark may follow a letter. stage0 reads names of
  ASCII only. Two names are the same if their code points are. Case matters,
  and how it begins decides what a name can be:

  | Starts with                | Used for                                              |
  | -------------------------- | ----------------------------------------------------- |
  | an upper-case letter, of category `Lu` or `Lt` | types, type parameters, traits    |
  | any other letter or `_`    | variables, functions, parameters, fields, choices, modules |

- `_` alone names nothing. It stands where a name is declared or bound, any
  number of times, and cannot be read or assigned to. See
  [names.md](names.md#_).

- An operator is a run of the signs `/ = - + ! * % < > & | ~`, and of
  Swift's operator signs past ASCII, such as `±`, `×` and `→`. The
  longest run is one operator, as in Swift: `a+-b` is `a`, `+-` and `b`,
  so a sign after an operator has a space before it, `a + -b`. A run that
  begins with `..` may hold dots too, as `...` and `..<` do. A run of `>`
  is a token each, so that `>>` can close two lists of type arguments.
  `?`, `??` and `^` are tokens of their own. A `?` with space before it is
  the operator of `cond ? a : b`; one that touches what is before it
  marks an optional. So is a `!` that touches a value before it, and has
  after it a space, a `.`, a bracket or the end: `x!`, `x!.name`, `x![0]`.
- The spaces around an operator say where it stands, as in Swift. With
  space on both sides or on neither, `a + b` or `a+b`, it is between two
  values; with space before it only, `-x`, it is before one; and with
  space after it only, `a...`, it is after one. An opening bracket, a
  comma, `;` and `:` count as space before it, and a closing bracket, a
  comma, `;`, `:` and a comment as space after it. So `a +b` and `- x`
  are errors.

- By convention a name of several words is written in camel case:
  `startsWith`, `readFile`, `HashTable`. The compiler does not insist, but
  every standard name follows it.

- By convention no space stands between a name and its type, `x:I64`,
  while one follows the colon after a label, a key or a loop's name:
  `Point(x: 1)`, `["a": 1]`, `outer: for ...`. Either is accepted.

- These words are reserved: `let` `var` `struct` `union` `enum` `type` `typealias` `trait` `extend` `self` `for` `in`
  `use` `import` `export` `match` `if` `else` `while` `return` `break` `continue` `true` `false` `nil` `try` `async` `await`,
  and `fn`, which means nothing. After a `.` or `::` any of them but `nil`
  can be the name of a field, property or function: `a.union(b)`,
  `let .in(other:Self):Bool`.
- `precedencegroup`, `infix`, `prefix`, `postfix` and `operator` are not
  reserved: they [declare operators](operators.md#your-own-operators) only
  at the start of a line at the top of a file, and are names anywhere else.
- `$0`, `$1` and so on are the parameters of a [closure](#function-values)
  that names none, and `$` is the function it is written in.

## Literals

| Kind    | Examples                         | Notes                                                    |
| ------- | -------------------------------- | -------------------------------------------------------- |
| integer | `42` `0xff` `0o17` `0b101` `1_000` | an `Int64`, or the integer type that is wanted; it must fit; hex, octal and binary after `0x`, `0o` and `0b` |
| `BigInt` | `42n` `0xffn` `0b101n` `1_000n` | an integer of any size: an integer with `n` right after it, as its text has |
| float   | `1.5` `1e9` `2.5e-3`             | a point needs a digit on both sides                      |
| float   | `0x1.8p3` `0x.8p1` `0x1p-1074`   | hex digits, then `p` and a power of two; `p` is required |
| Bool    | `true` `false`                   | and `0` and `1` where a `Bool` is wanted: see [Bool.md](Bool.md#a-bit) |
| nil     | `nil`                            | `nil` where a `T?` is wanted, else the value of `Nil`   |
| Bytes   | `'bytes'` `'''bytes'''`          | printable ASCII and escapes; `'''` may span lines        |
| `Byte`  | `'a'` `'\t'` `'\x9f'`            | a `Bytes` literal of one byte, where a `Byte` is wanted; see [Bytes.md](Bytes.md#byte) |
| Text    | `"text"` `"""text"""` `` `n: ${n}` `` | UTF-8 and escapes; see [Texts](#texts). Not read by stage0 |
| array   | `[1, 2, 3]` `[]`                 | all elements of one type                                 |
| map     | `["a": 1, "b": 2]` `[:]`         | all keys of one type, all values of one type             |
| RegExp  | `/a+b?/` `/\w+/i`                | a `RegExp`, checked as it is compiled; see [Regular expressions](#regular-expressions) |

A `_` between two digits of a number, as in `1_000_000` or
`0xffff_ffff`, groups them and is otherwise ignored. One that is not
between two digits, as in `1_`, `1_.5` or `0x_ff`, is an error.

A minus sign is not part of a number: `-5` is the operator `-` applied to
`5`. A float literal is a `Float32` where one is wanted and a `Float64`
otherwise; it is rounded to the nearest float of that type, a tie going to the
one whose last bit is zero, and a literal too large for it is an error.

Escapes in a `Bytes` literal:

| Escape | Byte               |
| ------ | ------------------ |
| `\n`   | 10, line feed      |
| `\t`   | 9, tab             |
| `\r`   | 13, carriage return |
| `\0`   | 0                  |
| `\\`   | a backslash        |
| `\'`   | a single quote     |
| `\"`   | a double quote     |
| `\xNN` | the byte `NN`, hex |

Between the quotes a byte from the space to `~` stands for itself, except
`\` and, in `'...'`, the `'`. Any other byte must be an escape, and there is
no `\u`. `'''...'''` ends at the next `'''` and may hold line ends, each
the byte 10 however the file ends its lines; a `\` before a line end
removes it. `"` begins a [`Text`](#texts) literal, and so does a
backtick.

A literal where a type other than its own is wanted is given to a
function of that type, if it has the one for it, and is what the
function makes: `T::fromIntegerLiteral` for a number written without a
point, `::fromFloatLiteral` for one with, `::fromBigIntLiteral` for one
with an `n`, `::fromBoolLiteral`, `::fromTextLiteral`,
`::fromBytesLiteral`, `::fromArrayLiteral` for `[a, b]` and
`::fromMapLiteral` for `[key: value]`. The literal is
checked as the function's parameter, so what is in an array or a map is
wanted as that parameter's items are. A number may have a sign, or be
arithmetic of numbers written out. [`JSON`](JSON.md) and
[`SION`](SION.md) have these functions, [`BigInt`](BigInt.md) and
`GaussianInt` the one for an integer and [`Complex`](Complex.md) the one
for a float, and [a type of the program's
own](literals.md#a-type-made-of-what-is-written-out) may declare them.

## Types

| Type                     | Values                                                    |
| ------------------------ | --------------------------------------------------------- |
| `Int64`, or `I64`        | integers from -2^63 to 2^63 - 1; see [Integers.md](Integers.md) |
| `Int8` `Int16` `Int32`, or `I8` `I16` `I32` | integers of 8, 16 and 32 bits; see [Integers.md](Integers.md#other-sizes) |
| `UInt8` `UInt16` `UInt32` `UInt64`, or `U8` `U16` `U32` `U64` | integers from 0, of that many bits |
| `BigInt`                 | integers of any size, written `42n`; see [BigInt.md](BigInt.md) |
| `Byte`                   | one element of a `Bytes`; see [Bytes.md](Bytes.md#byte)   |
| `Float64`, or `F64`      | IEEE 754 binary64; see [FloatingPoint.md](FloatingPoint.md) |
| `Float32`, or `F32`      | IEEE 754 binary32; see [FloatingPoint.md](FloatingPoint.md#float32)   |
| `VI8x16` `VI16x8` `VI32x4` `VI64x2` `VF32x4` `VF64x2` | a vector of 128 bits, its lanes of `I8` to `I64`, `F32` or `F64`; see [Vector.md](Vector.md) |
| `Bool`, or `Bit`         | `true` and `false`, the integer of one bit; see [Bool.md](Bool.md#a-bit) |
| `Nil`                    | `nil` and nothing else; see [Optional.md](Optional.md#nil) |
| `Bytes`                  | another name of `[Byte]`; see [Bytes.md](Bytes.md)        |
| `[T]`, or `Array<T>`     | a sequence of `T` that can grow at its end                |
| `[K:V]`, or `Dict<K, V>` | keys of type `K`, each with a value of type `V`           |
| `[T:]`, or `Set<T>`      | values of type `T`, each at most once; see [Set.md](Set.md) |
| `T?`, or `Option<T>`     | `.some(x)` with an `x` of type `T`, or `nil`, also written `nil` |
| `T^`, or `Link<T>`       | a [link](#links) to a `var` that holds a `T`              |
| `( Type )`               | the type itself; for grouping, as in `((A):R)?`           |
| `(A, B)`, `(a:A, b:B)` | a [tuple](#tuples) of an `A` and a `B`, two to eight      |
| `()`                     | nothing: a type with one value, `()`                      |
| `(A, B):R`               | functions from `A` and `B` to `R`                         |
| `(A):()`               | functions from `A` that return nothing                    |
| `Promise<T>`             | a `T` that may not be there yet; see [Promise.md](Promise.md) |
| `JSValue`                | any value of JavaScript's, in a program built with `--js`; see [JavaScript.md](JavaScript.md#jsvalue) |
| `JSWorld`                | what [evaluates JavaScript](#javascript-evaluated), in such a program |
| `Name`, `Name<A, B>`     | a declared type, with type arguments if it is generic     |
| `module.Name`            | a type declared in an imported module                     |

Each of the standard types has a page of its own, with examples:
[Integers](Integers.md), [BigInt](BigInt.md),
[FloatingPoint](FloatingPoint.md), [Bool](Bool.md), [Bytes](Bytes.md),
[Array](Array.md), [Dict](Dict.md), [Set](Set.md),
[Optional](Optional.md), [Link](Link.md), [Result](Result.md),
[Promise](Promise.md), [Tuple](Tuple.md) and [Vector](Vector.md).
[type.md](type.md) maps them all, and [Function.md](Function.md),
[struct.md](struct.md), [union.md](union.md) and [trait.md](trait.md) go
through what a program declares.
[literals.md](literals.md) and [operators.md](operators.md) show every
literal and operator at work.

`[T]`, `[K:V]`, `[T:]`, `T?` and `T^` are short forms of `Array<T>`,
`Dict<K, V>`, `Set<T>`, `Option<T>` and `Link<T>`. Either may be written and
error messages use the short ones. `?` and `^` apply to the type just before them, so `(A):R?`
returns an optional `R`, `[T]?` is an optional array where `[T?]` is an
array of optionals, and `T^?` is an optional link.
`extend` takes `[T]` and `[T:]` too, and `[Byte]`, which is `Bytes`; with a
bound, and of a map, it takes the long names, `extend Array<T:Bound>`,
`extend Dict<K, V>`, and so does what is before a `::`. The short forms always mean the standard types,
even in a file that declares an `Option` of its own.

`I64` and `Int64` are one type under two names, as are `F64` and `Float64`,
and `F32` and `Float32`.
Error messages use the long names. There is no `Int` or `Float`.

A function with no return type returns nothing. "Nothing" is a type of its
own, `()`, with one value, which is written `()` too. After the parameters of
a function that is declared the type is left out; it is written in the type of
a function, `(A):()`, and as a type argument, as in `Result<(), E>` for what
may fail but has nothing to return, and it is what `T` becomes when a function
that returns nothing is passed where `(A):T` is expected. A `()` can be bound
to a local variable, passed and stored like any other value; it implements
`Equatable`, every one being equal to every other, `Hashable`, and
`Textable`, as `()`. Where only a name will do, as after `extend` and before
`.name`, the type is `Unit`.

The integer types are told apart, and none converts to another unless
it is written: `U16(n)`. Their arithmetic, bits and comparisons are those
of `Int64` at their own size, a `UInt64`'s division, ordering and `>>`
being unsigned; there is no unary `-` on an unsigned type. An integer
literal has the integer type its place wants, and must fit it. A `Byte`
has `.u8`, its number as a `UInt8`, and a `UInt8` has `.byte`; a `Byte`
is `Equatable`, `Comparable`, `Hashable` and `Textable`, as the byte
itself, or `\xNN` past ASCII, and has no arithmetic. In an array, a map, a
tuple or another of what holds values, a `Byte` is written as its number,
`[116, 115]`.

### The name of a type

`Type.name` is the name of a type, as a `Text`.

| Written                 | Is                    |
| ----------------------- | --------------------- |
| `I64.name`, `Int64.name` | `Int64`              |
| `F64.name`              | `Float64`             |
| `Bool.name`, `Bytes.name`, `Unit.name` | `Bool`, `Bytes`, `()` |
| `[I64].name`            | `[Int64]`             |
| `[Text:I64].name`       | `[Text:Int64]`        |
| `I64?.name`, `Option<I64>.name` | `Int64?`      |
| `Pair<Text, I64>.name`  | `Pair<Text, Int64>`   |
| `[Pair<I64, Bool>?].name` | `[Pair<Int64, Bool>?]` |
| `Point.name`            | `Point`               |
| `shapes.Point.name`     | `shapes.Point`        |

- It is the name error messages use: a type has one, however it was
  written. A [type alias](#type-aliases) has the name of what it stands
  for, so with `typealias Maybe = I64?`, `Maybe.name` is `Int64?`; one for
  `Pair<Text, I64>` gives `Pair<Text, Int64>`, and one for
  `(I64):Bool` gives `(Int64):Bool`.
- Inside a generic function, `T.name` is the name of what `T` is in that
  use of it, and `[T].name` of an array of them. `Self.name` works where
  `Self` does. So the compiler in tsugi has
  [`typenameOf(x)`](Sys.md#typenameof), the name of the type of a value.
- What is written before `.name` is a name, a name with its type
  arguments, `[T]`, `[K:V]`, `[T:]` or any of these followed by `?`, and the
  arguments may be any types. A function type and a `T??` are asked by
  way of an alias or a type parameter: `??` there is the operator.
- A `<` after a name opens type arguments when types follow it up to a
  `>`, and after that comes `.`, `]`, `:`, `,`, `)`, `(` or `{ field:`;
  otherwise it is a comparison. Nothing is lost by this, since comparisons do not chain.
- A type written this way is not a value. Anything but `.name` after it,
  or the `(` or `{` that [makes a struct](#structs), is an error, as is
  `?` after a value.
- On a value, `.name` is a field or a function as before: a type is meant
  only when what is written is the name of one.

Arrays, structs, maps and sets are **values**. Binding one to another name,
passing it, or storing it gives a copy, made only when one of them is
changed, so a store through one name is not seen through another; see
[`let` and `var`](#let-and-var). So are optionals, whose value can be
changed. What is meant to be shared is held through
a [link](#links). Numbers, `Bool`, functions and the values of other
unions cannot be changed once made, so the question does not arise for them.

## Declarations

A file is a sequence of declarations, in any order. Everything declared at
the top level of a file can be used throughout that file, before or after its
declaration, except that a top-level variable's initializer can only use the
top-level variables above it.

### `use`

```ts
use name
use name from './path/file.tsugi'
use name from 'https://example.com/path/file.tsugi'
use { name, Name, name as other, Name as Other } from './path/file.tsugi'
use { name(param:Type):Type, name():Type as other } from './path/file.js'
```

Makes a module available under `name`: the one in `name.tsugi` beside this
file, or with `from` the one in the file at that path from this file, or
at that URL. With braces it makes some of what that module exports
available under bare names, their own or with `as` others. From a file
of JavaScript, in a program built with `--js`, each name is a function
with the type written after it. See
[Modules](#modules), [Modules by URL](#modules-by-url) and
[JavaScript modules](#javascript-modules).

### `export`

```ts
export struct Name { ... }
export let name(...) { ... }
export var name = value
export extend Type { ... }
```

Before a `struct`, `union`, `enum`, `typealias`, `trait`, `extend`, `let`
or `var` at the top of a file, makes what it declares available to the
files that use the file. What is declared without it is the file's own.
See [Modules](#modules).

### Unions

```ts
union Name { .choice, .choice(Type, Type), nil, ... }
union Name<T, U> { ... }
recursive union Name { ... }
```

Declares a type whose values are one of several choices, each with zero
or more positional fields. A choice is declared with a dot and a
lower-case name, which must be unique within its union; two unions may
use the same name. One choice may be `nil`, with no dot and no fields. A
choice cannot be called `name`. A type may refer to types declared later.
A union whose values may hold a value of its own type, directly or by way
of arrays, maps, structs and other unions, is declared `recursive union`;
without it such a loop is an error, unless another type on the loop is
`recursive`. A struct may be `recursive` too, and an `enum` not.
[union.md](union.md) has examples.

```ts
union Name { .choice(field:Type, field:Type = expr), ... }
```

A choice's fields may instead all have names. Such a choice is
built as a [struct](#structs) is: `.choice(a, b)`, the fields in the order
declared, or by name, `.choice(field: a, field: b)`, in any order; the
values are worked out in the order the fields are declared. A field with a
default may be left out.

```ts
Name.choice    Name.choice(a, b)    Name.nil
.choice        .choice(a, b)        nil
```

A choice makes a value of its union. It is written after the name of the
union, or with the dot alone where that union is already what is wanted:

- A union is wanted by a declared type (of a variable, parameter, field
  or result), by the other operand of `==`, `!=`, `===` and the
  comparisons, by the other branch of an `if` or `match`, by the other
  elements of an array, and by the field or argument the value is for.
- Where nothing wants one, as in `let s = .dot`, the dot alone is an
  error: write `Shape.dot`, or give the variable its type.
- Inside a function that has `self`, `.name` is a choice when the union
  that is wanted has one of that name, and `self.name` otherwise.
- Where an optional of the union is wanted, the union is:
  `let s:Shape? = .dot` is `.some(Shape.dot)`, and `.name` there is a
  choice of `Shape` even where `self` has a `name` too, which is called as
  `self.name()`.
- The type arguments of a generic union are inferred, or written:
  `Option<I64>.nil`.
- `nil` is the choice `nil` of the union that is wanted, and the value of
  [`Nil`](Optional.md#nil) where none is.

#### Choice aliases

```ts
union Name { .choice(Type), .other = .choice, ... }
```

`.other = .choice` among the choices of a union or an `enum` is another
name for `.choice`: `.other(x)` makes the same value as `.choice(x)`,
and a pattern `.other(x)` matches it. It is no choice of its own: a
value is written, and counted by `match`, as the choice it stands for.
The name must not be one of the union's choices or other aliases, and
`.choice` must be one of its choices. It keeps an old name working: the
`.string`, `.object` and `.dictionary` of a [`JSON` and a
`SION`](#json-and-sion) are such aliases.

### Enums

```ts
enum Name { .choice, .choice, ... }
```

Declares a union whose choices have no fields, and which has no type
parameters. It is used like any other union, and in addition implements the
four standard traits from the start:

| Trait        | Meaning                                         |
| ------------ | ----------------------------------------------- |
| `Equatable`  | two values are equal when they are the same one |
| `Comparable` | in the order the choices are written            |
| `Hashable`   | so it can be the key of a map                   |
| `Textable`   | the choice's name, without the dot              |

Because a type has one function of each name, an `enum` cannot be given its
own `equals`, `less`, `hashValue` or `toText`; declare a `union` to write
them.

It has two functions of the type besides:

| Written             | Type     | Is                                          |
| ------------------- | -------- | ------------------------------------------- |
| `Name::all`         | `[Name]` | every choice, in the order written          |
| `Name::parse(text)` | `Name?`  | the choice of that name, or of that other name, of a `Text` or `Bytes`; `nil` if there is none |

An `enum` whose file gives it an `all` or a `parse` of its own has that one
instead.

### Structs

```ts
struct Name { .field:Type, .field:Type, ... }
struct Name<T> { ... }
```

Declares a type whose values have every one of the named fields. A field
is declared with a dot, as it is read inside the type's own functions.
[struct.md](struct.md) has examples.

```ts
struct Name { .field:Type = expr, ... }
```

```ts
struct Name { .field:Type, .rest:Type... }
recursive struct Name { ... }
```

A struct whose values may hold a value of its own type, directly or by way
of arrays, maps, other structs and unions, is declared `recursive struct`;
without it such a loop is an error, unless another type on the loop is
`recursive`. A [link](#links) holds no value, so `.next:Name^?` needs no
`recursive`.

In the types of its fields, their default values and the choices of a union,
`Self` is the type that is declared, with its own type parameters: in
`struct Cell<T>`, `.next:Self^?` is `.next:Cell<T>^?`.

The last field may be variadic. Its type is `[Type]`, and it holds the
values given with no name after those of the other fields; with none it
is empty, so it takes no default. No other field can be variadic.

A field may have a default value. A literal that leaves the field out gets
the value of `expr`, worked out anew each time, so a default such as `[]`
is never shared. The expression can use what the top level of its file
can, functions, types and top-level variables, and the fields declared before
its own, with their dots: `.w:F64, .h:F64 = .w`. The default of a choice's field
uses those before it by their names: `.rect(w:F64, h:F64 = w)`. An empty
map or set, `.m:[K:V] = [:]`, may be the default where `K` is a type parameter:
where it is used, `K` has to be `Hashable`.

```ts
Name(a, b)
Name(field: a, field: b)
Name<A, B>(a, b)
Name { field: a, field: b }
```

The name of the type makes a value of it. There is no `new`.

- Without labels, the values are the fields in the order declared. There
  may be fewer values than fields if the fields left over have defaults,
  so `Name()` builds a struct whose fields all have them.
- `Name` with nothing after it is a type and no value, also where `Name()`
  would do. It is not a function either: where one is wanted, write
  `{ (x:A):Name in Name(x) }`, or `{ Name($0) }`.
- With labels the order is free: `Point(y: 4, x: 3)` is `Point(x: 3, y: 4)`.
  The values are worked out in the order the fields are declared,
  whichever way they are written, defaults in their places.
- Every value has a label or none has: `Point(3, y: 4)` is an error. The
  one exception is a [variadic](#structs) last field, which takes the
  values with no label that follow the others, labelled or not:
  `Point(y: 4, x: 3, 0, 1, 2)`. They always come last. Given by its
  label, or in a literal, the field takes an array: `zs: [0, 1, 2]`.
- Without labels and with a variadic field, the values go to the other
  fields first, every one of them, and what is left to the variadic one.
- The type arguments of a generic struct are inferred from the values and
  from what is expected, or written after the name, when they are checked
  against the values.
- An [alias](#type-aliases) of a struct makes one the same way.
- `Name^(a, b)` makes one and a [link](#links) to it.
- The form in braces is the same value written as a literal, always by
  name.
- Only a struct is made of its fields by the name of its type; a value of a
  union is made by one of its [choices](#unions), or by a constructor.
- `Name(label: x)`, a first value with a label, is `Name::fromLabel(x)`
  when the type has that function and no field `label`: the label, its
  first letter made upper case, after `from`. Any values after the first
  are passed on with their labels: `Complex(abs: r, arg: t)` is
  `Complex::fromAbs(r, arg: t)`. This holds for any type with such a
  function, `Bytes(base64: s)` being `Bytes::fromBase64(s)`, and what it
  gives is what the function returns, an optional one as often as not.
- `Name(x)`, one value with no label where the struct has more fields to
  give, converts `x`. It is `x` itself if `x` is of the type; what `x` is
  [where one is wanted](literals.md#a-type-made-of-what-is-written-out), if it
  is a number written out; or else `Name::fromReal(x)` if that takes one of the
  type of `x`, `Name::fromText(x)` of a `Text` or `Bytes`, and
  `Name::from(x)`, whichever of them the type has. Where it has `from`, values
  with labels may follow: `BigFloat(x, precision: 64)` is
  `BigFloat::from(x, precision: 64)`. With none of them a field is missing.
  It too gives what the function returns.
- A type may have [constructors](struct.md#constructors) of its own,
  `let ::(arg:F64, abs:F64):Self { ... }`. `Name(abs: r, arg: t)`, where every
  value has a label, calls the one that takes all of them and lacks none, and
  `Name()` one that needs nothing. Values with no label, which come first, are for its
  parameters [written `_`](Function.md#a-parameter-with-no-name), as many as it
  has: `Name(x)` is `let ::(_:F64):Self`. One returns a `Self`, a `Self?` or a
  `Result<Self, E>`. That one call could be of two of them, or of one and of the
  fields or a function `from...`, is an error where they are declared.
- A [trait may ask for one](struct.md#one-that-a-trait-asks-for),
  `let ::(n:I64):Self`, and `T(n: 3)` then makes a value of a type parameter
  that has the trait.
- A constructor whose parameters have the names of all the fields takes the
  place of the fields, with labels and without. Only the file that declares the
  struct may have it, and `Name { field: a }` is then for that file alone, and
  so is changing a field of one: `p.x = v`, `p.xs[i] = v`, `p.xs.push(v)`.
- Type arguments that are written are the function's, `Box<I8>(many: xs)`
  being `Box<I8>::fromMany(xs)`, and what is given has to fit them.

### Tuples

```ts
(Type, Type, ...)
(name:Type, name:Type, ...)
```

A tuple type is not declared: it is there once it is written. It has two
members or more, and at most eight.

- `(a, b, c)` makes a value of it and `(name: a, other: b)` one whose
  members have names. Every member is named or none is, and no name
  twice. The values are worked out from left to right.
- `t.0`, `t.1` and so on are the members, counted from zero, and
  `t.0.1` is a member of a member. A named member is also `t.name`.
- The names are no part of the type: `(x:T, y:U)` is the type `(T, U)`,
  and a value written with other names, or none, is a value of it. A
  member can be reached by a name where the type of the value was written
  with it: in the tuple itself, the declared type of a variable,
  parameter, field or result, or an alias. `Type.name` leaves them out:
  `(x:I64, y:Text).name` is `'(Int64, Text)'`.
- `let (a, b) = t` and `var (a, b) = t` declare a variable for each
  member; `_` in place of a name declares none, and parentheses nest:
  `let ((a, b), _) = t`. The value must be a tuple of as many members.
  At the top of a file they are [top-level
  variables](#top-level-variables).
- `(a, b) = t` assigns each member to what stands in its place: a
  variable, element or field, `_`, or parentheses again. The right side
  is worked out whole before anything is assigned, so `(x, y) = (y, x)`
  swaps `x` and `y`. A number written there is of the type of what it is
  assigned to.
- A member of a `var` can be assigned to and changed, as a field can:
  `t.0 = 1`, `t.name += 1`, `t.1.push(2)`.
- A tuple is `Textable`, `Equatable`, `Comparable` and `Hashable` when
  all its members are. It is printed as `(1, "one")`, without names, and
  ordered by its first member, then its second, and so on.
- A tuple is a value, as a struct is.
- `(p, q)` is a [pattern](#patterns) for a tuple in `match` and `if let`.
  In `for (a, b) in xs` the parentheses hold names, `_` and parentheses
  again, as after `let`.

### Derived traits

A struct, and a union that is not an `enum`, implements `Equatable`,
`Hashable` and `Textable` without an `extend`, each where all of its
fields do, unless the program gives the type that trait itself, or a
function of the name the trait asks for (`equals`, `hashValue`,
`toText`). A type of the standard library is not given them so: it has
what it has.

- `a == b` is true when the fields are equal, in the order declared; of
  a union, when the two are the same choice and its fields are equal.
- `hashValue` mixes the fields' own, and of a union the choice's place.
- `toText()` writes the value as it is made: the name of the struct, or of
  the choice without its dot, then the fields in parentheses, each after
  its label where it has one, as a collection writes its elements:
  `Point(x: 1, y: 2)`, `line(from: Point(x: 1, y: 2), to: ...)`,
  `some("a")`. A choice with no fields is its name: `blank`.
- A field of a type parameter asks the parameter for the trait, so a
  generic type has it where its type arguments do: `Named<T>` is
  `Textable` where `T` is. A field of another type asks what that
  type's own extension asks, `[K: V]` that `V` be `Equatable`.
- A field of a function type, or of any type without the trait, leaves
  the type without it.
- A type that holds itself, `recursive union List { .cons(I64, List),
  .empty }`, has them where its other fields allow.
- `Comparable` is never derived.

### Type aliases

```ts
typealias Name = Type
typealias Name<T, ...> = Type
recursive typealias Name = Type
```

Gives a type that exists another name. The two are one type: a value of
either is a value of the other, what is declared for one is there for the
other, and error messages use the type's own name.

- `Type` is any type: `[Point]`, `[Text:I64]`, `I64?`,
  `Pair<Text, I64>`, `(I64):Bool`, or another alias.
- Declared `recursive typealias`, it may name the alias in what it holds,
  `recursive typealias VI = [VI:]`: a set of sets of its own kind,
  without end. Two such types are one where they are alike all the way
  down, so `[[VI:]:]` is a `VI`. Such an alias is an array, a map, a set
  or another type with arguments, not an optional, a link or a function,
  and has no type parameters; `typealias A = A`, and two that are each
  other, are errors. One that names itself without `recursive` is an
  error, and so is each alias on the way round from it to itself.
- With type parameters, the name stands for one type for each choice of
  them: after `typealias Try<T> = Result<T, Text>`, `Try<I64>` is
  `Result<Int64, Text>`. It is always written with all of its arguments.
  The parameters cannot have bounds, need not all be used, and may come
  in any order on the right: `typealias Swapped<A, B> = Pair<B, A>`.
- The name can be used wherever that of a type can: in a type, as
  `Name { field: ... }` if it names a struct, as `Name::function()`, and
  in `extend Name`. `Name::member` is that of the type with the arguments the
  alias gives it: after `typealias Z = Complex<F64>`, `Z::origin` is a
  `Complex<Float64>`. Other modules write `module.Name`. A struct made by
  an alias has the types the alias gives it: with
  `typealias Named<V> = Pair<Text, V>`, the `first` of
  `Named { first: ..., second: ... }` must be `Text`.
- An extension is for a type whatever its arguments, so one written by an
  alias must stand for just that: `extend Duo<A, B>` after
  `typealias Duo<A, B> = Pair<A, B>`, but not `extend Entry` after
  `typealias Entry = Pair<Text, I64>`.
- It must differ from every type and trait of its module.
- It may name a trait instead, or another name of one, neither of them
  with parameters: `typealias Printable = Textable`. The name then
  stands for the trait wherever a trait is named: in a bound,
  `<T:Printable>`, in `extend Point:Printable`, and after the `:` of a
  trait that refines it. An exported one names an exported trait.
- The word `type` is reserved but means nothing.

### Functions

```ts
let name(param:Type, ...):Type { body }
let name(param:Type, ...) { body }
let name<T, U>(...) ...
```

A function is a value, and `let` declares it as it declares any other.
Parameters always have types. Without `:Type` the function returns nothing,
and to end it in a value such as `x * 2` is an error; what a call gives there
is let go.
The body holds statements, and its last expression is the function's
result. `return e` may be written there as well, and anywhere before it:
`{ return x * x }` is `{ x * x }`.

A parameter cannot be assigned to unless it is declared `var name:Type`.
Then the body may assign to it as to a local `var`, which changes nothing
for the caller. `let name:Type` may be written and is the same as
`name:Type`. Neither word is part of the function's type.

```ts
let name:(Type, ...):Type = { param, ... in body }
var name(param:Type, ...):Type { body }
```

The first is the same function written as a variable with a [function
value](#function-values); the declaration is the short way to write it, and
the only way for a function with type parameters. `var` declares a variable
that holds the function and can be assigned another of its type. In a body,
`let name(...) { ... }` and `var name(...) { ... }` declare a local variable
the same way. Those declared with `let` one right after another can call each
other, as functions at the top of a file can.

```ts
let name(param:Type, rest:Type...) { body }
```

The last parameter may be variadic. In the body it is a `[Type]`. A call
gives the other parameters their arguments first, every one of them, and
the arguments that follow, none or more, make the array.

- No other parameter can be variadic. A function declared at the top of a
  file has one, or one of a type, or a
  [closure that a `let` names](#function-values).
- It holds for functions of a type and of a trait as well:
  `stack.put(1, 2, 3)`.
- A trait's function and the extension's that implements it agree on
  it: both take `xs:I64...`, or both take `xs:[I64]`.
- An array is not spread into it unless it is written with `...`: for a
  `let sum(xs:I64...)`, `sum([1, 2])` is an error and `sum(...[1, 2])` is
  `sum(1, 2)`. `...xs` may stand among other arguments, `sum(0, ...xs, 9)`,
  for any sequence `xs` but a map, and so for a variadic field.
- A range with no start, as an argument, is in parentheses: `f((...3))`.
- The function's type is that of one taking an array, `([I64]):I64`,
  and called by way of a [function value](#function-values) it is given
  one: after `let f = sum`, `f([1, 2])`.

```ts
let name(param:Type, other:Type = value) { body }
```

A parameter may have a default value, and a call may then leave its
argument out: `name(1)` is `name(1, value)`.

- The parameters with a default are the last ones: after one, each has
  one. A call that gives its arguments in order leaves them out from the
  end, so with defaults for `b` and `c`, `f(a, b)` leaves out `c`. Given
  by name, any may be left out: `f(a, c: 3)` leaves out `b`.
- The value is any expression of the parameter's type. It is worked out
  at each call that leaves the argument out, before the function is
  entered, and not otherwise.
- It sees what the top of its file sees, functions, top-level variables and
  types, and the parameters before its own: `let f(a:I64, b:I64 = a * 2)`. It
  does not see `self`, nor the parameters after it. That of a closure or a
  function in a body sees what is there as well, as the closure does.
- The parameter before it is what the call gives, or its own default. Values
  are worked out in the order of the parameters where a default uses one, and
  each of them once.
- A function declared at the top of a file has them, and so has a
  function of a type, called on a value or on the type, and a
  [closure that a `let` names](#function-values). What a trait asks for has
  none; the function that keeps its promise may, for calls on its own type.
- A function with a default value has no variadic parameter.
- Defaults are not part of the function's type. As a
  [function value](#function-values) it takes every argument: after
  `let f = name`, `f(1)` is an error.
- The parameter's type may have the function's type parameters in it, or
  those of the type an extension is written for: `xs:[T] = []`,
  `other:T? = nil`. In an extension of a trait it cannot yet have the
  trait's own, such as `Element`.
- A call with too few or too many arguments is an error that says how
  many the function takes: `takes 1 to 3 argument(s)`.

```ts
name(value, param: value, other: value)
```

An argument may be given by the name of its parameter, and those given
by name may come in any order: for `let box(width:I64, height:I64)`,
`box(height: 2, width: 1)` is `box(1, 2)`.

- Arguments without a name may come first, and go to the first
  parameters in order: `box(1, height: 2)`. The rest are by name.
- An argument without a name after a named one, which a
  [closure after the call](#function-values) is, goes to the first
  parameter that has no argument yet.
- A parameter left without an argument takes its default value, whichever
  parameter it is; one that has none is an error, as are a name the
  function has no parameter of, and a parameter given twice.
- The arguments are worked out in the order of the parameters, not in
  the order written.
- A name may be a word of the language: `xs.prefix(while: f)`.
- A declared function called by its name takes them: one at the top of
  a file, of a type, of a trait, by the names the trait gives, or of an
  extension. So does a `let` whose value is written as a closure that names
  its parameters, `let f = { (x:I64, y:I64):I64 in x - y }`, and a function
  declared with `let` in a body. Any other function value does not, since
  its type has no names, and neither does a variadic function, nor a
  built-in one but [`sequence`](#built-in-functions).

#### Calls with names

In a call on a value, `value.name(label: x)`, a name given to an argument
may instead pick the function: if the type has a function
`nameLabel`, the label with its first letter in upper case after the
name, that is the one called, and the argument is one without a name.

- `xs.prefix(2)` is `prefix`, and `xs.prefix(while: f)` is `prefixWhile`,
  which can also be called by that name.
- So a type has several functions of one name by declaring
  `let .fill()`, `let .fillBy(n:I64)` and `let .fillTo(n:I64)`:
  `tank.fill()`, `tank.fill(by: 5)`, `tank.fill(to: 70)`.
- Where the type has no such function, the name is that of a parameter
  of `name`.
- After arguments without a name it is so only if `name` has no parameter of
  that name: `x.plus(y, precision: 64)` is `x.plusPrecision(y, 64)`, as `plus`
  takes no `precision`.
- Of several names the first that picks a function does so, and the rest are
  those of its parameters: `f.read(at: 0, into: w)` is `f.readInto(at: 0, w)`,
  as is `f.read(into: w, at: 0)`.
- A call of a function that is no type's, with such a name after its first
  argument and no parameter of it, is one on that argument, if its type has
  the function: `sqrt(x, precision: 64)` is `x.sqrt(precision: 64)`, and so
  `x.sqrtPrecision(64)`. The first argument is no number written out.
- Otherwise it holds only for a call on a value.

### The program

Running a program runs the file that was compiled:

- Its top-level variables are made and its top-level statements run, in
  the order written. A statement is whatever may stand in a function's
  body and declares nothing: a call, an assignment, an `if`, `for`,
  `while` or `match`.
- If it has no statement at its top and declares a function `main`, that
  is then called. Such a `main` has no parameters and no type parameters, and
  returns nothing or a `Result<(), E>` where `E` is `Textable`. If it returns
  `.err(e)`, the file's name, `: ` and `e.toText()` are written to standard
  error, and the program ends with status 1. An `async` one is waited for.
- If it has statements, `main` is a function like any other, and runs only
  if they call it.
- A file with neither is a program that does nothing.

```typescript
var total = 0
for n in [1, 2, 3] { total += n }
let report() { say(total) }
report()
```

```text
6
```

- A statement ends at `;` or the end of its line, as in a body.
- `return` cannot stand at the top of a file; `exit(0)` ends the program
  there.
- What a statement declares inside its own braces is local to them.
  `let` and `var` at the top are top-level variables, seen by every
  function.
- Only the file being compiled has statements at its top. An imported
  module declares, and its variables are made first.

### Top-level variables

```ts
let name = expr
let name:Type = expr
var name = expr
let (name, name) = expr
let Point(name, name) = expr
```

Declares one variable for the whole program, or one for each name in the
parentheses that take a [tuple](#tuples) or a struct apart. The type is that
of the initializer, which an annotation may state and sometimes must (`[]`,
`[:]`); it cannot be generic or `()`. A `var` can be assigned to, from any
function. The name must differ from every function and other top-level
variable of the module, and a local variable of the same name hides it.

Initializers run once, before `main`, in this order: a module's variables
after those of the modules it imports, and within a file from top to bottom,
each in its place among the [statements](#the-program) there.
An initializer may be any expression and may call functions. It cannot name
its own variable or one declared further down. A function it calls can, and
then finds no value there yet: the program [traps](#traps) if the variable holds
`Bytes`, an array, a struct, a union or a function, and reads `0`, `0.0` or
`false` otherwise.

Unlike a local, a top-level variable is never copied into a function value,
so a top-level `var` can be read and assigned inside one.

### Extensions

```ts
let Type.name(param:Type, ...):Type { body }
var Type.name(param:Type, ...):Type { body }
let Type::name(param:Type, ...):Type { body }
let Type::(param:Type, ...):Type { body }
get Type.name:Type { body }
set Type.name=value:Type { body }
get Type([name:Type]):Type { body }
set Type([name:Type])=value:Type { body }
get Type::name:Type { body }
set Type::name=value:Type { body }
let Type::name = expr
var Type::name = expr
let Type<T, U:Bound>.name ...
```

A type is given functions, properties, [subscripts](#subscripts) and
variables of its own by writing
it before the name: a dot for what every value of the type has, `::` for
what the type itself has. A type may be given things any number of times,
in any module of the program, and what it is given can be used everywhere
without an import.

```ts
extend Type {
  let .name(param:Type, ...):Type { body }
  var .name(param:Type, ...):Type { body }
  let ::name(param:Type, ...):Type { body }
  let ::(param:Type, ...):Self { body }
  get .name:Type { body }
  get ([name:Type]):Type { body }
  get ::name:Type { body }
  let ::name = expr
  ...
}
extend Type<T, U:Bound> { ... }
```

`extend` holds several of them at once, each written without the type. It
means the same, and is needed only to implement a [trait](#traits).

- The type is `Int64`, `Float64`, `Bool`, `Text`, `Bytes`, `[T]`, or a declared
  type, written `module.Name` if it is another module's. Function types and
  type parameters cannot be extended.
- A generic type is extended for all its arguments at once: its arguments
  are written as type parameters, `List<T>` and not `List<I64>`, but for
  `[Byte]`, which is a type of its own, `Bytes`; and what
  the extension needs of them is stated on them, `extend List<T:Textable>`
  or `let List<T:Textable>.name`. A function may add type parameters of
  its own.
- A function declared with a dot is called on a value: `value.name(args)`.
  In its body `self` is that value; it is not written among the
  parameters. `.name` means `self.name`, for fields and functions alike.
  `self` cannot be assigned to.
- A function declared with `::` belongs to the type: `Type::name(args)`.
- A function called on a value is declared `var .name` when it changes the
  value: when it assigns to a field of `self`, stores into it, or calls on
  it another function declared `var`. In a function declared `let`,
  `self` is a [`let`](#let-and-var), through which nothing is changed. A
  function declared `var` cannot be called on a `let`.
- Any other function of a type is declared with `let`, never `var`: which
  one a call means is settled when the program is compiled.
- `get .name:Type { body }` is a [property](#properties) of each value, and
  `get ::name:Type { body }` one of the type itself; `set` says what assigning
  to one does. `let` and `var` declare what is kept or called, and `get` and
  `set` what is worked out.
- `let ::name = expr` and `var ::name = expr` declare a variable that belongs to
  the type: `Type::name`. It is a
  [top-level variable](#top-level-variables) in every other way, initialized
  where it is written among the file's others. A generic type cannot have
  variables; its extension may give it properties of the type,
  `get ::name:Type { expr }`, as `Complex<F64>::origin` is.
- Inside `extend`, and in a trait, every name begins with the `.` or the `::`
  that it is found by: `get name:Type` and `let name()` are errors, as they do
  not say whether a value has it or the type.
- Inside these declarations `Self` means the type, so `Self::name` is another way
  to write `Type::name`, and `::name` alone is a shorter one: `.name` is
  to `self` what `::name` is to `Self`. `Self(x, y)` and `Self { x: 1 }` make
  a value as `Type(x, y)` and `Type { x: 1 }` do, one with the type arguments
  that `self` has: in an extension of `Box<T>`, `Self(x)` is a `Box<T>`. In a
  function that a trait gives to every type of it, `Self` makes nothing,
  since it may be any of them.
- A type has at most one function, property or variable of a given name, counting all
  its extensions. `count`, `sliced`, `push`, `pop` and `shift` are taken on
  arrays, `Bytes` among them.
- `x.count` is a built-in property: on an array and a map it is
  the number of items.
- A function of the type is a value under its full name: `Point::diagonal` is
  an `(I64):Point`. One of its values is not found that way, by a call or
  without: `Point::norm` is an error, and `{ $0.norm() }` the function that
  takes a point.

A struct's field that holds a function is called the same way,
`button.action(1)`, and a field wins over a function of the same name.

### Properties

```ts
get Type.name:Type { body }
set Type.name=value:Type { body }
```

A property is a value worked out from `self` each time it is read. It is
read as a field is, `value.name`, and inside the type's own functions as
`.name`.

- The type after the colon is required. The body is a function's body with
  `self` in scope.
- A property with a `get` alone is read-only: assigning to it is an error.
- `set .name=value:Type { body }` runs when `x.name = v` is written, with `v`
  as `value`, or whatever name it gives it: a parameter like any other. The
  `=` may have spaces around it or none. A `set` goes with a `get` of the same
  name, in either order, in the same extension, or for those written with the
  type before the name, in the same file; and what it takes is of the type that
  the `get` gives. It changes the value, as a function declared `var` does: in
  it `self` is a `var`, and `x` must be one.
- `get` changes nothing: in it `self` is a `let`.
- `get` and `set` are words only there. A function, a variable or a field may
  be named so: `table.set(key, v)`.
- `value.name += x` reads with `get` and then writes with `set`, as every
  compound assignment does.
- What a property gives can be changed in place if it has a `set`:
  `value.name.x = 1`, `value.name! += 1`, `value.name.push(3)`. The `get` is run
  once, what it gave is changed, and the `set` is run with that. Of a
  `value.name?.x = 1` where there is no value, only the `get` is. A compound
  assignment to such a part, `value.name.x += 1`, reads it first, with a `get`
  more; and so may an index into it that counts from the end.
- Where the two only give a field another name, `get .name:[T] { .items }` and
  `set .name=v:[T] { .items = v }`, or an element of one, `{ .items[i] }` or
  `{ .items[0] }`, it is the field that is changed, where it is:
  `value.name.push(3)` copies nothing, however long `items` is. So it is with a
  property of the type that names a top-level variable. Reading is the same,
  with a `set` or without one: `value.name[0]` is `value.items[0]`. Any other
  `get` gives a value of its own, and what its `set` keeps is changed in a copy.
- Calling a property, `value.name()`, is an error. The function that a property
  gives is called with the property in parentheses, `(value.name)(x)`.
- With `::` in place of the dot it is a property of the type, not of its values:
  `get Type::name:Type { body }`, read as `Type::name`, and
  `set Type::name=value:Type { body }`, run by `Type::name = x`. There is no
  `self` in
  it. `Type::name` never means the property `name` of a value, nor
  `value.name` one of the type: each is an error that says how to write it.
- Nothing is stored: `get` runs at every read and `set` at every
  assignment. What they keep, they keep in fields.

```typescript
struct Celsius { .degrees:F64 }

extend Celsius {
  get .fahrenheit:F64 { .degrees * 1.8 + 32.0 }
  set .fahrenheit=v:F64 { .degrees = (v - 32.0) / 1.8 }
}

let main() {
  var c = Celsius(100.0)
  say("0: ", c.fahrenheit)
  c.fahrenheit = 32.0
  say("1: ", c.degrees)
  c.fahrenheit += 18.0
  say("2: ", c.degrees)
}
```

```text
0: 212.0
1: 0.0
2: 10.0
```

### Subscripts

```ts
get Type([name:Type]):Type { body }
set Type([name:Type])=value:Type { body }
```

A subscript is what `value[i]` is, for a value of a type that declares
one. In an `extend` it is written without the type's name, as an
operator's function is written in parentheses: `get ([i:I64]):T { ... }`.

- Between the brackets is one name and its type: what is written in
  `value[...]`. The type after the parentheses is what `value[i]` is,
  and is required. The body is a function's body with `self` and that
  name in scope.
- A subscript with a `get` alone is read-only: assigning to `value[i]` is an
  error.
- `set ([i:I64])=v:T { ... }` runs when `value[i] = x` is written, with `x` as
  `v`. As that of a property does, it goes with a `get` that takes and gives
  the same.
- In `set`, `self` is the variable that was assigned into, and can be
  given another value altogether, `self = other`, which is how the
  subscript of a union changes it. `value` must be a `var`, or a field or
  an element of one.
- A subscript of an optional, `get ([k:K]):V?`, is assigned a `V` as
  well, which `set` is given as `.some(x)`: `value[k] = x` as for a map,
  and `value[k] = nil` to give it a `nil`. A `set` that hands it on to a
  map, `.held[k] = v`, then takes the key out.
- `value[i] += x` reads with `get` and then writes with `set`; `i` is
  worked out once.
- A subscript of a subscript is assigned to from the inside out:
  `tree[1][0] = x` reads `tree[1]`, runs its `set` for `[0]`, and then
  runs the `set` of `tree` for `[1]` with what that left. So does any other
  change of what a subscript gives: `tree[1].xs.push(2)`, `t[k]! += 1`.
- `value[i]` can be given to a parameter declared `var`, `f(var
  value[i])`, when the subscript has a `set`: what the function leaves
  is assigned back.
- A type may have several subscripts, which take different types:
  `value[0]` and `value["name"]` are then two different functions. They
  are told apart by the type itself and not by its arguments, so `[I64]`
  and `[Text]`, both arrays, are one too many; a type parameter is taken
  when no other fits.
- Any type can be given one, numbers and `Bool` too, but for `Bytes`,
  `Text`, arrays and maps, which have their own `[]`.
- A subscript is exported as a function is, alone or with its `extend`.
- A [trait](#traits) asks for one without a body: `get ([i:Type]):Type`
  for a subscript that is read, and `set ([i:Type])=value:Type` beside it for
  one that is assigned to as well. A type meets it with a subscript that takes
  the same type and gives the same, whatever the name between the brackets;
  one with a `set` meets either. `value[i]` on a
  value whose type is a type parameter bound by the trait is then the
  trait's, and is assigned to, `value[i] = x`, `value[i] += x` and
  `f(var value[i])`, only where the trait asks for the `set`.
- An extension of a trait can give one, with a `set` or without, to every type
  that implements it. A trait has one for each type between the
  brackets, among those it asks for and those its extensions give.

```typescript
struct Grid { .width:I64, .cells:[I64] }

extend Grid {
  get ([i:I64]):I64 { .cells[i] }
  set ([i:I64])=v:I64 { .cells[i] = v }
  get ([at:(I64, I64)]):I64 { .cells[at.1 * .width + at.0] }
  set ([at:(I64, I64)])=v:I64 { .cells[at.1 * .width + at.0] = v }
  get ([row:Text]):[I64] {
    if row == "top" { .cells[0 ..< .width] } else { .cells[.width...] }
  }
}

let main() {
  var g = Grid(2, [1, 2, 3, 4])
  g[0] = 10
  g[(1, 1)] += 36
  say("0: ", (g[0], g[3], g[(0, 1)]))
  say("1: ", g["top"])
}
```

```text
0: (10, 40, 3)
1: [10, 2]
```

### Traits

```ts
trait Name {
  let .name(param:Type, ...):Type
  let ::name(param:Type, ...):Type
  let .name<T:Bound, ...>(param:Type, ...):Type
  get .name:Type
  set .name=value:Type
  get ::name:Type
  let ::(infix ±)(lhs:Self, rhs:Self):Type
  get ([name:Type]):Type
  set ([name:Type])=value:Type
  ...
}
trait Name: Trait & Trait { ... }
```

A trait declares functions without bodies, of a value (`.name`) or of the
type (`::name`), and properties without bodies. In their signatures `Self` stands for the type
that implements the trait. A function does not stand in for a property,
nor a property for a function. `get .name:Type` asks for a property, with
a `set` or without, and `set .name=value:Type` beside it for one with a `set`.
`get ::name:Type` asks for a property of the type itself, read as
`T::name`, which an extension for the trait gives as `get ::name { value }`:
its type is the trait's unless one is written.
`let ::(infix ±)(...)`, and `prefix` and
`postfix`, ask for the function of an
[operator](operators.md#your-own-operators); of `+` and the other
operators that are methods, it asks for the method, `.plus(rhs:Self)`,
and its first value is a `Self`. `get ([name:Type]):Type` asks for a
[subscript](#subscripts), and `set ([name:Type])=value:Type` for its `set` as
well; a trait asks for one of each type between the brackets.

```ts
extend Type:Trait { let .name(...) ... { body } ... }
extend Type<T:Bound>:Trait { ... }
extend Type: Trait & Other { ... }
```

An extension that names a trait gives the type the trait's functions and
properties: all of
them, no others, each with the trait's signature after `Self` is replaced by
the type. They become functions of the type like any other, so
`value.name()` and `Type::name()` call them directly.

It leaves out those the type already has, so `extend Int64:Plus {}` is
enough where `Plus` asks for `plus`. A function or property from any
other extension counts, if the extension's file can see it, and a field
of a struct counts as a property, read or assigned to. Each must have
the trait's signature, and for a generic type be there wherever the
extension is: the extension's bounds include those of the function's
own. What is built into arrays and floats counts as well,
`count`, `sliced`, `push`, `pop`, `shift` and the parts of a float, and so does
what an extension of one of the type's traits gives it. A subscript
counts when it takes the type the trait's takes, by whatever name: a
`let` or a `var` one where the trait asks with `let`, a `var` one where
it asks with `var`. The
`[i]` built into arrays, maps and `Text` counts as one: read at
an `Int64` or a `Range<Int64>`, and for an array assigned to at an
`Int64` as well; a map's is read at its key for an optional, and is
given a value and no optional, so it meets no `var`. A subscript that an
extension of another of the type's traits gives counts too, where the
type has none of its own for that type: the one that takes the same
type once the giving trait's parameters are those of the type's
extension for it, read where it is given with `let`, read and assigned
to with `var`, and only in a file that can see the extension.

- A trait can be implemented for a type at most once in a program.
- Because a type has one function of each name, a type implements two
  traits that both ask for the same name only if they ask for the same
  function: the second extension leaves it out.
- A property does not have the name of a field of its type.
- `trait Name: A & B` refines `A` and `B`: a type that implements `Name`
  must implement them too, each in an extension of its own, and a type
  parameter bound by `Name` has their functions as well. A trait refines
  what those refine in turn, but never itself. One with type parameters is
  given its types, which may be of `Name`'s own parameters,
  `trait Name<E>: Sequence<E>`, and a type implements it with those same
  types. What an extension of `Name` gives comes before what one of `A` gives
  by the same name.
- An extension of a trait may give what that trait asks for, or what one that it
  refines asks for, with the signature that is asked. A type that has none of
  its own has that one. In a function of a `T:Name`, a function that `Name` or a
  trait it refines asks for is always the type's, whoever gave it; one that none
  of them asks for is that of the extension.
- A function a trait asks for may have type parameters of its own,
  `let .name<U:Bound>(u:U):R`, which come after `Self` and the trait's
  and are named as none of those. Each call settles them. The function
  that keeps the promise has as many, told apart by their places and
  named as it likes, each asking for no trait that the trait's in its
  place does not; what the type already has counts by the same rule. A
  property, a subscript and the function of an operator have none.
- One `extend` may name several traits, `extend Type: A & B { ... }`, which is
  one for each: a function in it is for the first of them that asks for it,
  and the others find it as one that the type has. It holds no variables when it
  names a trait.

```ts
trait Name<A, B> { ... }
extend Type:Name<Type, ...> { ... }
```

A trait may have type parameters, named in its functions. An extension
that names the trait gives each a type, in terms of its own type
parameters: `extend Array<T>:Sequence<T>`. Since a type implements a
trait once, the trait's arguments follow from the type. A trait's
parameters have no bounds.

```ts
extend Trait { let .name(...) ... { body } ... }
```

An extension whose target is a trait, with no second trait, gives
functions and properties of values, and [subscripts](#subscripts), to
every type that implements the trait.

- In it `self` has the type `Self`, a type parameter bound by the trait,
  and the trait's own parameters are in scope by their names. Its
  functions may have type parameters of their own.
- On a value of a type that implements the trait, `value.name()` means
  the type's own function of that name if it has one, and otherwise the
  one given by the trait's extension. On a value whose type is a type
  parameter bound by the trait it means the trait's, but for a default.
- What the trait asks for, or one that it refines, may be given too, as a
  default: a type that does not have it gets it from there, and one that does
  keeps its own, on a type parameter too. It is there wherever the trait is,
  exported or not.
- Such a default goes before the `equals`, `hashValue` and `toText` that a
  struct or a union has [by itself](#derived-traits), not
  before those of an `enum`.
- If two traits of the program give a type the same name, and neither refines
  the other, it is an error unless the type has its own: where the type is
  extended if a trait asks for it, and otherwise where it is used. What a trait
  of the program gives goes before what one of the standard library does.
- It holds only `let .name`, `get .name`, subscripts and the functions of
  operators,
  `let ::(infix ±)(...)`, each of which takes a `Self`: no other
  functions of the type, no variables. `a ± b` on a value of a type of
  the trait, and `T::(infix ±)(a, b)`, call the trait's, unless the type
  has its own.
- A trait has each such name once.
- `extend Trait<A:Bound, B> { ... }` names every parameter of the trait
  again, in order and by any names, each with the traits it asks for.
  Those names are then the ones in scope, and what the extension gives
  is there only for a type that makes the parameters of those traits:
  for a type parameter, where its own bounds say so. Without `<...>`
  the trait's own names are in scope and nothing is asked.
- An extension that names the trait may declare a function that an
  extension of the trait gives; it is then the type's own.

### Traits as types

A trait, with its arguments if it has parameters, `Shape` or `Sequence<I64>`, or
another name of one, written where a type is, is the type of a value of any type
that implements it with those.
[trait.md](trait.md#a-trait-as-a-type) has examples.

- What the trait asks for, and each that it refines, is of values. An error at
  the first use as a type names one that is of the type, `::name`; has type
  parameters of its own; takes a `Self`, but for the `equals` of `Equatable`; or
  gives one within another type.
- Where a `Trait` or a `Trait?` is wanted, a value of a type that implements it
  is made one: an argument, a result, an initial value, what is assigned, an
  element, a field, and each side of an `if`, a `match` or a `??`. Nothing
  within a value is made over: an `[I64]` is no `[Trait]`.
- `A & B`, and so on, is the type of a value of any type that implements each of
  the traits. Their order says nothing, and one that another of them refines is
  left out: of those with arguments that is an error, as is one written twice.
  `?` and `^` after it need parentheses, `(A & B)?`; after `as`, `&` is the
  operator. It is an error if two of them ask for one name and each for another
  type, as they are declared: `x:T` of an `A<T>` and of a `B<T>` are two,
  whatever each is given. What the extensions of two of them give by one name
  is called on an `A(x)`.
- `Trait(x)` makes one of an `x` of a type that implements it. Of a `Trait` it
  is that. The trait's arguments are what the type of `x` makes them, or are
  written, `Trait<I64>(x)`.
- Where a `Trait<E>` is wanted and `E` is not known, `E` is what the value makes
  it. An array that is written out is of the elements that make it a
  `Trait<E>`, if arrays implement `Trait`: of `U8`s where a `Sequence<U8>` is
  wanted.
- Beside a `Trait`, in an array or a map that is written out, an `if` or a
  `match`, or on the other side of `==`, a value of the trait is one.
- It implements the trait, those that it refines, and `Textable`. It has what
  extensions of those give, and none of its own. A `typealias` of `A & B`, or of
  a trait with arguments, names the type: it makes one, `Name(x)`, and is
  neither a bound nor extended.
- `s as T` and `s.typeName` are as those of an [`Any`](#any), and so is what it
  is written as, unless the trait asks for `toText`. `Any(s)` holds what `s`
  holds. `as Trait` is an error.
- It is `Equatable` or `Hashable` if the trait refines that or is it. Two are
  equal if what they hold is of one type and equal by its `equals`. It is never
  `Comparable`: a trait that refines that is no type.
- A copy is a value of its own: a function declared `var`, a `set` or a
  subscript's `set` changes what the one holds.
- `Trait.name` is the name of the trait, with its arguments: `Shape`,
  `Sequence<Int64>`. That of `B & A` is `A & B`, by the names in full.

### Bounds

A type parameter of a function or an extension may be followed by the traits it
must implement: `<T:Textable>`, `<T:Textable & Zero>`, `<T: m.Textable>`,
and `<S:Sequence<I64>>` or `<E, S:Sequence<E>>` for a trait with
parameters, whose arguments must be what the type makes them. Inside, the
traits' functions may be used on `T`. At each use of the function the type
that `T` turns out to be must implement them, or it is an error. Type
parameters of a `type` cannot have bounds: those of its extensions can.

On a value whose type is a type parameter, `x.name()` means the function
of that name in one of the parameter's traits, and `T::name()` likewise for
a function of the type. `a ± b` and `√a`, where `a` is of the type
parameter, likewise mean the operator's function in one of its traits. Which extension runs is decided when the program
is compiled, from the type `T` turns out to be.

### Standard traits

Three traits stand behind operators and `print` (a fourth, `Hashable`, is for
[map](#dictionaries) keys). They are used without a module name, in every file:

```ts
trait Equatable  { let .equals(b:Self):Bool }
trait Comparable: Equatable { let .less(b:Self):Bool }
trait Textable   { let .toText():Text }
```

| Written    | Means                  |
| ---------- | ---------------------- |
| `a == b`   | `a.equals(b)`          |
| `a != b`   | `!a.equals(b)`         |
| `a < b`    | `a.less(b)`            |
| `a > b`    | `b.less(a)`            |
| `a <= b`   | `!b.less(a)`           |
| `a >= b`   | `!a.less(b)`           |
| `say(x)` | writing out `x.toText()` |
| `x.toString()` `Text(x)` | `x.toText()`             |

`Printable` is `Textable` by its name until 0.3.1, a
[trait alias](#type-aliases): `typealias Printable = Textable`. A type
made `Printable` gives `toText()` all the same.

In what an array, a map, a set, a tuple, an optional or a result
writes, a `Text` or a `Grapheme` is between double quotes and `Bytes`
between single quotes, as a program writes them, with `\`, the quote and
each control character escaped, and a `Byte` is its number:
`say(["a b", "c\n"])` writes `["a b", "c\n"]`, `say(('x', 1))` writes
`('x', 1)`, and `say('ab'.toArray())` writes `[97, 98]`. A `Text`, a
`Grapheme`, `Bytes` or a `Byte` of its own is written as it is. So is
a [`Value`](World.md#value) that holds one, quoted in a collection and
bare on its own.

The operands are evaluated once each, left first, whichever way round `less`
is then called. `Comparable` refines `Equatable`: what is put in order is
told apart as well, so a type is made `Equatable` before it is
`Comparable`, and a `T:Comparable` has `==`.

These types implement them from the start:

| Type                  | `Equatable`              | `Comparable`                                  | `Textable`                          |
| --------------------- | ------------------------ | --------------------------------------------- | ----------------------------------- |
| `Int64`               | yes                      | yes                                           | decimal                             |
| `Float64`             | `nan` equals nothing     | `nan` is neither below nor above anything     | the fewest digits that read back, laid out as C's `%.17g`, with a point: `1.0` |
| `Float32`             | `nan` equals nothing     | `nan` is neither below nor above anything     | the fewest digits that read back as the `Float32`      |
| `Bool`                | yes                      | `false < true`                                | `true`, `false`                     |
| `Bytes`               | same bytes               | byte by byte; a prefix comes first            | the bytes themselves; traps past ASCII |
| `[T]`                 | same length and elements | element by element; a prefix comes first      | `[a, b, c]`                         |

`[T]` implements each trait when `T` does. An `enum` implements them all.
Structs and other unions implement `Equatable`, `Hashable` and
`Textable` where their fields do, as [derived](#derived-traits), and
`Comparable` once the program says how.

On `Int64`, `Float64` and `Float32` all six comparisons are the machine's own, in
generic code too, so `nan <= nan` is false as IEEE 754 has it. For every
other type `<=` and `>=` are defined by `less` as above, which for an array
holding a `nan` makes them true where `<` is false.

Ten traits sort the number types, and each type implements those that
fit it:

```ts
trait Arithmetic {
  let .plus(y:Self):Self; let .minus(y:Self):Self
  let .times(y:Self):Self; let .div(y:Self):Self; let .unaryPlus():Self
}
trait Numeric: Arithmetic {
  let .abs():Self; let ::fromI64(x:Int64):Self
}
trait Strideable: Comparable {
  get ::max:Self; get ::min:Self
  let .advanced(by:Int64):Self; let .distance(to:Self):Int64
}
trait Integer: Numeric & Comparable & Textable {
  get .i64:Int64
  let .rem(y:Self):Self
  let ::parse(s:Bytes):Self?
  let ::parseRadix(s:Bytes, radix:Int64):Self?  // T::parse(s, radix: r)
}
trait FixedWidthInteger: BinaryInteger & Strideable {
  get .hex:Text
  let .plusNocheck(y:Self):Self; let .minusNocheck(y:Self):Self
  let .timesNocheck(y:Self):Self; let .divNocheck(y:Self):Self
  let ::pow(base:Self, exponent:Self, mod:Self):Self
}
trait SignedInteger: Integer { let .unaryMinus():Self }
trait UnsignedInteger: Integer {}
trait BinaryInteger: Integer {  // what has `.bits`
  let .bitAnd(b:Self):Self; let .bitOr(b:Self):Self
  let .bitXor(b:Self):Self; let .bitNot():Self
  let .shiftLeft(n:Int64):Self; let .shiftRight(n:Int64):Self
}
trait ElementaryFunctions {
  let ::exp(x:Self):Self; let ::log(x:Self):Self
  let ::pow(x:Self, y:Self):Self; let .sqrt():Self
  let ::sin(x:Self):Self; let ::asinh(x:Self):Self  // and the rest
}
trait FloatingPoint: Numeric & ElementaryFunctions & Textable {
  let .unaryMinus():Self
  get ::nan:Self
  get ::infinity:Self
  get ::pi:Self
  get ::greatestFiniteMagnitude:Self
  get ::leastNormalMagnitude:Self
  get ::leastNonzeroMagnitude:Self
  get ::ulpOfOne:Self
  let .ceil():Self; let .floor():Self
  let .trunc():Self; let .round():Self
  let .min(b:Self):Self; let .max(b:Self):Self
  let .rem(y:Self):Self
  let ::atan2(y:Self, x:Self):Self; let ::hypot(x:Self, y:Self):Self
  // and the rest
  get .f64:Float64; let ::fromF64(x:Float64):Self; get .hex:Text
}
extend FloatingPoint {
  get .isNaN:Bool; get .isInfinite:Bool; get .isFinite:Bool; get .isZero:Bool
}
```

`Arithmetic` is what can be added, subtracted, multiplied and divided:
every `Numeric` type, and `Complex<F>`, which is not `Numeric` since its
`abs` is a float.
`Numeric` is every integer and float type, `BigInt`, and `Bool`, the
integer of one bit; `Integer` every integer type and `BigInt`, each of
which is also `SignedInteger` or `UnsignedInteger`, and a
`BinaryInteger`, which gives them [`bits`](Integers.md#one-by-one)
and asks for what `&`, `|`, `~`, `<<` and `>>` do;
`FixedWidthInteger` is the integer types of a fixed size, `I8` to
`U64`, which have a greatest and a least and arithmetic that wraps
around; and
`FloatingPoint` is `Float64` and `Float32`, and asks for the functions of
JavaScript's `Math`, which [FloatingPoint.md](FloatingPoint.md#the-functions-of-math)
lists. `ElementaryFunctions` has those of them that complex numbers have
too: `acos`, `acosh`, `asin`, `asinh`, `atan`, `atanh`, `cos`, `cosh`,
`exp`, `log`, `pow`, `sin`, `sinh`, `sqrt`, `tan` and `tanh`.
`Complex<F>` implements it as well. `x.i64` and `T::fromI64(n)` carry an
integer to an Int64 and back, wrapping; `x.f64` and `T::fromF64(x)` do
the same for a float, rounding. `T(n)`, where `T` is a type parameter that
is `Numeric`, is `T::fromI64(n)` of an Int64 `n`, and traps if that is not
`n`; and `T(x)`, where it is `FloatingPoint`, `T::fromF64(x)` of a Float64.
`x.abs()` of the least value
of a signed integer type traps. Arithmetic on a type parameter bound by
a number trait calls the functions it asks for, which are the
operators': `a.plus(b)` is `a + b` and `a.plusNocheck(b)` is `a &+ b`.
Every `FixedWidthInteger` also has `a.plusChecked(b)`, `minusChecked`,
`timesChecked`, `divChecked`, `remChecked` and `powChecked`, which give a
`Result<T, ArithmeticError>`: the number, or `.err(.overflow)` or
`.err(.divisionByZero)` where the operator would trap. See
[trait.md](trait.md#the-number-traits) and
[Integers.md](Integers.md#overflow). It has `a ** b`, `a &** b`,
`a.powNocheck(b)` and `n.quotRem(d)`, the tuple `(quot:, rem:)`, as well, and every `ElementaryFunctions` has `a ** b`,
which is `T::pow(a, b)`.

A file may declare a trait of its own with one of these names; within that
file the name then means the file's own. Its functions cannot be called
`equals`, `less`, `toText` or `hashValue` on a type that already has one.

## Statements

The body of a function, a closure, a loop or a branch holds statements
between its braces, optionally followed by a final expression.

| Statement                    | Meaning                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `let name = expr`            | binds a variable that is neither assigned to nor changed through |
| `let name:Type = expr`      | the same, checked against `Type`                          |
| `let name(p:T):R { body }`   | binds a [function](#functions): `let name = { (p:T):R in body }` |
| `var name = expr`            | binds a variable that can be assigned to                  |
| `name = expr`                | assigns to a `var`                                        |
| `expr[index] = expr`         | stores into a `[T]` or `Bytes`; sets a key of a `[K:V]`    |
| `expr[range] = expr`         | puts the elements of an array in the place of a [slice](#ranges) |
| `expr.field = expr`          | stores into a struct                                      |
| `target += expr`             | `target = target + expr`; also `-=` `*=` `/=` `%=` `++=` `&=` `\|=` `~=` `<<=` `>>=` `&<<=` `&>>=` `**=` `&+=` `&-=` `&*=` `&/=` `&**=` `<\|=` `\|>=` |
| `target ??= expr`            | `target = expr` if `target` is `nil`, and nothing if not   |
| `expr`                       | evaluates `expr` and discards the value                   |

- A name is in scope from the end of its own `let` or `var` to the end of the
  block, so an initializer cannot refer to the variable it initializes. A
  later binding of the same name hides the earlier one.
- A statement ends at `;`, at the end of its line, or at the `}` that closes
  the block. The `;` is needed only between two statements on one line. The
  same holds for `use`, top-level `let` and `var`, and the functions listed in
  a `trait` or an `extend`. A `;` may also follow a declaration that ends in
  `}`.
- The end of a line does not end a statement inside `( )` or `[ ]`, or when
  the line stops in the middle of an expression, as after an operator or a
  dot. A line that begins with `+`, `-`, `~`, `...`, `..<`, `(`, `[` or
  `.` begins a new statement, and never continues the line before it. Any other operator at
  the start of a line does continue it.
- The final expression of a body, with no `;` after it, is its value. A
  body with no final expression has no value.
- Where no value is wanted, the value of an expression is dropped: in a
  statement, at the end of a function that declares no return type, in the
  body of a `while`, and in an `if` without `else`. An `if` or `match`
  there need not give its branches one type.
- An expression that only computes a value (a literal, a name, a field, an
  index, an operator, a function value) is an error where its value is
  dropped. A call, an assignment, `if` and `match` are not, nor is `f()!`, a
  `!` after what a call gives: it stops the program where there is no value.
- `return` followed by the end of the line returns nothing.
- Wherever items are separated by commas, a comma may follow the last one:
  parameters, arguments, type parameters and arguments, fields, choices,
  array and map entries, and patterns. The arms of a `match` are separated
  by a comma or by the end of a line.
- `if`, `match`, `while` and `for` may be followed by another
  statement on the same line.
- What finds the target is worked out before `expr`: `xs[i] = expr` is of the
  element that `i` said first, whatever `expr` does to `i`, and
  `xs[-1] = expr` of the one that was last before it.
- `target += expr` is `target = target + expr`, but that what finds the target
  is worked out once: an index such as `xs[next()]` calls `next` once. So it is
  in `target ??= expr`, whose `expr` is worked out only where `target` is
  `nil`.
- `m[k] = expr` of a map takes an `expr` that may be missing too, a `V?`: if it
  is, the key is taken out. A map whose values may be `nil` keeps a `nil`.
- Assignment is a statement, not an expression: it cannot appear inside a
  condition or an argument.
- A value given where an optional is wanted is put in `.some(...)`:
  `x = 1`, where `x` is an `I64?`, is `x = .some(1)`, as are
  `let n:I64? = 1`, an argument, a returned value, a field, an element and
  the `set` of a property or a subscript. A `T` is put in two where a
  `T??` is wanted. `nil` and a value that is as deep an optional already
  are given as they are. See
  [Optional.md](Optional.md#where-one-is-wanted).

### `let` and `var`

A `let` cannot be assigned to, and what it holds cannot be changed through
it. A `var` can be both.

```typescript
let main() {
  var xs = [1, 2]
  xs.push(3)
  xs[0] = 10
  let ys = xs
  say(ys)
}
```

```text
[10, 2, 3]
```

- Changing what a variable holds is assigning to an element or a key,
  `xs[i] = v`, or to a field, `p.x = v`, `push` and `pop`, and calling a
  function declared `var .name`, such as `xs.sort(by: f)`. Each is an
  error through a `let`.
- A `Text` is not changed at all: `s[i] = v` is an error. A `var` of it is
  given a new value instead, by `s ++= t` and by `s.trim()` too.
- In a function declared `var`, `self` can be changed where it has
  elements or fields: an array, a map, a set, a `Text` or a struct. A number,
  a `Bool`, an optional and a value of an `enum` or a `union` have
  nothing in them to change, and changing such a `self` is an error: declare
  a `let` that gives a new one.
- What decides is the variable the target begins with: `a.b[i].c = v`
  needs `a` to be a `var`, whatever `a.b` is. What a call returns is no
  variable's, and changing it is an error, as the change would be lost:
  `make().push(v)` and `make().x = v`. A function declared `var .name`
  made a value, `xs.push`, is given a `var` of its own.
- `var name? = v` and `let name? = v` declare an optional of what `v`
  is: a `T?` of a `T`, and of a `T?` that `T?` itself. `nil` gives no
  type to make one of, and a type is not written there: `var n? = nil`
  and `var n?:I64 = 1` are errors.
- A parameter is a `let` unless declared `var`. So are the variable of a
  `for`, unless written `for var x in xs`; a name a pattern binds, unless
  written `var x`, as in `.some(var x)`, or bound by `if var`; `self`, in
  a function declared `let`; and a top-level `let`.
- A struct, a tuple, an array, a map and a set are values: `let ys = xs`
  and `var b = a` give a copy, as do passing one and storing it, and what
  is changed through one name is not seen through another. The copy is
  made when it is needed, as in Swift: a value that a second variable,
  field or element may hold is flagged, and changing a flagged one changes
  a copy of it instead, which nothing else holds. What is meant to be
  shared is held through a [link](#links).
- A parameter declared `var` is the caller's variable, which the call
  gives as `var x`: a local `var`, `var r^`, or an element or a field of a
  variable, `var a[i]`, which is copied in and put back when the call
  returns. A `let` cannot be given; nor can a value a call makes. The
  type of such a function says so, `(var I64):()`.
- A closure shares `self` of the function declared `var` it is in, and a
  parameter declared `var`, while the function runs. One that is left when the
  function has ended has a value of its own from then on; only a local `var`
  that the parameter was given stays shared with it.
- What a [link](#links) links to is always a `var`, `r^.x = v`, though
  the link is a `let`.

### Links

`T^` is a link to a `var` that holds a `T`; `x^` makes one and `r^`
follows one. [Link.md](Link.md) has examples, and says why it is called a
link.

- `x^`, where `x` is a local `var`, is a link to `x` itself, which both
  then share. For any other value it is a link to a new `var` that holds
  it: `10^`, `p^` where `p` is a `let`. A top-level `var` has no link
  made to it.
- `r^`, where `r` is a link, is what it links to: a `var`, which
  can be assigned to and changed through, whether `r` is a `let` or not.
- Which of the two `^` is depends on the type of what comes before it.
- `Name^(args)` is `Name(args)^`.
- Two links are equal when they link to the same `var`.
- `^` between two values, `a ^ b`, or as `^=`, is an error: the exclusive
  or of two integers is `a ~ b`.

### Any

`Any` holds a value of any type with its type. [Any.md](Any.md) has
examples, and what to use instead, which is nearly always better.

- `Any(x)` holds `x`. Nothing is made an `Any` but by writing it; `Any(a)`
  of an `Any` is `a`.
- `a as T`, of an `Any` `a`, is a `T?`: what `a` holds if its type is `T`,
  the same type however it is written, and otherwise `nil`. It converts
  nothing. `as` of anything else but a [value of a trait](#traits-as-types), and
  `as Any`, are errors. A `?` that
  touches `T` is part of it, and one with space on both sides is not.
- `a.typeName` is the name of the type of what it holds, as `T.name`.
- It is `Textable`, as what it holds is written; a value that cannot be
  written, a function or a struct that holds one, as `<Handler>`. It is
  not `Equatable`, `Comparable` or `Hashable`.
- What it holds is a copy, and so is what `as` gives.

## Expressions

From loosest to tightest binding, in Swift's precedence groups:
`TernaryPrecedence`, `LogicalDisjunctionPrecedence`,
`LogicalConjunctionPrecedence`,
`ComparisonPrecedence`, `NilCoalescingPrecedence`, `CastingPrecedence`,
`RangeFormationPrecedence`, `AdditionPrecedence`,
`MultiplicationPrecedence`, and above it both `BitwiseShiftPrecedence` and
`ExponentiationPrecedence`, which is not Swift's and holds `**` and `&**`.

| Operators                   | Operands                             | Notes                         |
| --------------------------- | ------------------------------------ | ----------------------------- |
| `cond ? a : b`              | a `Bool`, and two values of one type | `a` if `cond` is true, or else `b`; only that one is worked out; groups right to left |
| `\|\|`                      | `Bool`                               | right side only if needed     |
| `&&`                        | `Bool`                               | right side only if needed     |
| `==` `!=`                   | any type with [`Equatable`](#standard-traits) | same level as the next row  |
| `===` `!==`                 | any type                             | identical, and not; same level |
| `<` `<=` `>` `>=`           | any type with [`Comparable`](#standard-traits) | comparisons do not chain   |
| `??`                        | `T?` and `T`                         | the left side's value, or else the right; groups right to left |
| `as`                        | an [`Any`](#any) or a [trait's value](#traits-as-types), and a type `T` | what it holds, as a `T?`; does not chain |
| `..<` `...`                 | two integers of one type             | a [`Range`](#ranges); they do not chain |
| `+` `-`                     | numbers, a `Bool`, or a type with `plus`, `minus` | see below; a `Bool` is an integer of [one bit](Bool.md#a-bit) in these and in `*` `/` `%` `&+` `&-` `&*` |
| `&+` `&-`                   | integers, or a type with `plusNocheck`, `minusNocheck` | wrapping around; level of `+` |
| `++`                        | `Text`, `Bytes`, `[T]`, or a type with `concat` | concatenation; level of `+` |
| `<\|` `\|>`                 | `[K:V]`                         | [both maps](#dictionaries), the right or the left value of a key of both; level of `+` |
| `\|` `~`                    | integers, a `Bool`, or a type with `union`, `symmetricDifference` | bitwise or, exclusive or; level of `+` |
| `*` `/`                     | numbers, or a type with `times`, `div` | see below                   |
| `%`                         | numbers, or a type with `rem`        | remainder, with the sign of the left side; of floats it is C's [`fmod`](FloatingPoint.md#the-remainder); level of `*` |
| `&*` `&/`                   | integers, or a type with `timesNocheck`, `divNocheck` | wrapping around; level of `*` |
| `&`                         | integers, a `Bool`, or a type with `intersection` | bitwise and; level of `*`   |
| `<<` `>>`                   | integers, the right one an `Int64` or as the left | smart shifts; `>>` keeps the sign; they do not chain |
| `&<<` `&>>`                 | the same                             | shifts by the amount modulo the bits |
| `**`                        | numbers, complex numbers, or a type with its function | a power; groups right to left |
| `&**`                       | integers, or a type with its function | wrapping around; level of `**` |
| unary `-` `+`               | numbers, or a type with `unaryMinus`, `unaryPlus` |                  |
| unary `!`                   | `Bool`                               | level of unary `-`            |
| unary `~`                   | integers, a `Bool`                   | every bit flipped; level of unary `-` |
| `try`                       | `Result<T, E>`, `T?`                 | the value, or else the function returns the failure; level of unary `-` |
| `await`                     | `Promise<T>`                         | the value, when it is there; in an `async` function; level of unary `-` |
| `f(args)` `x[i]` `x.name` `x^` |                                   | calls, indexing, fields, [links](#links) |
| `x!`                        | `T?`                                 | the value, or else a [trap](#traps); level of `x.name` |
| `x?.name` `x?[i]` `x?(args)` `x?^` | `T?`                          | that, and all that follows it, of the value, as an optional; `nil` if there is none: see [Optional.md](Optional.md#asking-for-more-e) |

In a `var` both change what the optional holds where it is, `x!.push(v)` and
`x?.name = v`, as [Optional.md](Optional.md#changing-what-is-in-it) says.

Binary operators of one level group left to right, except `? :`, `??` and
`**`, which group right to left, and comparisons, ranges and shifts, which cannot be
chained at all: `a < b < c` is an error. Both operands of a binary operator have the same type; nothing is
converted implicitly. Postfix forms bind tighter than unary ones, so `-x.hex`
means `-(x.hex)`.

`cond ? a : b` is `if cond { a } else { b }`. What is before the `?` is
everything back to an assignment, what is between `?` and `:` is any
expression, and what is after `:` is everything but an assignment, another
`? :` included: `a ? b : c ? d : e` is `a ? b : (c ? d : e)`. The `?` has a
space before it, and a line may begin with it or with the `:`.

Where one side of it, of an `if` with an `else`, or one arm of a `match`,
is `nil` as it is written, the others are put in `.some(...)` and the
whole is an optional: `c ? 1 : nil` and `match n { 1 => 5, _ => nil }` are
each an `I64?`. A side that is itself such an `if` or `match` counts as a
`nil`, so `a ? 1 : b ? 2 : nil` is one too. A side that is an optional
already is left as it is, and so is one of a union with a `nil` of its
own, unless an optional of it is wanted. Beside a side that is an
optional, the others are put in `.some(...)` too: `c ? 1 : o`, where `o`
is an `I64?`, is an `I64?`, as `o == 1` compares two. Nothing else makes
an optional where none is wanted: `o ?? nil` is an error.

A program declares operators of its own as Swift does, with
`precedencegroup Name { higherThan: A lowerThan: B associativity: right }`,
`infix operator ±: Group`, `prefix operator √` and `postfix operator °`, at
the top of a file; the files that `use` it have them too. Two operators
whose groups nothing orders are not mixed without parentheses. Each is a
function of a type: `let T::(infix ±)(lhs:A, rhs:B):R`, or
`let ::(infix ±)...` in an extension, which `T::(infix ±)(a, b)` calls.
`a ± b` calls that of `a`'s type if one fits, and otherwise that of
`b`'s. [operators.md](operators.md#your-own-operators) has more.

On a struct, a union or a type parameter, `a + b` is `a.plus(b)`, `a - b`
`a.minus(b)`, `a * b` `a.times(b)`, `a / b` `a.div(b)`, `a % b`
`a.rem(b)`, `-a` `a.unaryMinus()` and `+a` `a.unaryPlus()`, and `a &+ b`
`a.plusNocheck(b)`, `a &- b` `a.minusNocheck(b)`, `a &* b`
`a.timesNocheck(b)` and `a &/ b` `a.divNocheck(b)`, and on any type but an
array `a ++ b` is `a.concat(b)`; on a type parameter they are the functions its traits ask for. Declaring
`let T::(infix +)(lhs:Self, rhs:Self)` declares `.plus`, and so on for the
rest: these are their methods. If the other operand
is a number, a literal or of a number type or a `BigInt`, and the type has a
function `::fromReal`, the number is first made `Type::fromReal(n)`: `1.0 + z`
is `Complex::fromReal(1.0).plus(z)`. So is an operand of any other type that is
the one `::fromReal` takes. Where that takes integers and the type has
`::fromFloatLiteral`, a literal with a point is made by that. Compound assignments follow, as `a += b`
is `a = a + b`. So do `==` and `!=`, and an operator the program declares
where its function takes two of the type and none takes the two as they
are, as `**`: `z == x` and `z ** x` of a float `x` are
`z == Complex::fromReal(x)` and `z ** Complex::fromReal(x)`. Only a name,
a field, an element, a call or arithmetic on them is so looked at; a
number written out is made of the other side's type [as a literal
is](#literals), `z == 1.0`. `<` and the rest, `===` and `!==` take two
of one type. Two things go
further. Beside a [`BigInt`](BigInt.md) only a number written out is
made one, not one of a number type, and in a comparison and beside a
bitwise operator as well: `x == 0` and `x & 0xff`, but not `x + n` of an
`Int64` `n`. And a number written out beside `**`, or beside an operator
the program declares, is made the type where the operator's function
takes two of the type and none takes the number as it is: `x ** 2`.

`a === b` says whether the two are identical, and `a !== b` that they
are not. It is what JavaScript's `Object.is` is, asks nothing of the
type, and never calls `equals`:

| Type                          | `a === b` when                                  |
| ----------------------------- | ----------------------------------------------- |
| `Int64`, `Bool`, `()`         | they are equal                                  |
| `Float64`, `Float32`          | they have the same bits, or both are `nan`      |
| a vector                      | every lane is identical to the other's          |
| a union                       | they are the same object, or the same choice without fields: `nil === nil` |
| any other type                | they are the same object                        |

- So `F64::zero == -F64::zero` and `F64::zero !== -F64::zero`, and
  `F64::nan != F64::nan` and `F64::nan === F64::nan`.
- A struct, an array, `Bytes`, a tuple or a function is identical to
  itself alone: after `let q = p`, `p === q`, while `Point(1, 2)` written
  twice makes two objects, and so does `[1]`. `'a'` written twice is one, as a
  literal of `Bytes` is made once. A copy is the same
  object until one of the two is changed, which copies it.

The bitwise operators bind as they do in Swift, not as in C: `x & 1 == 0`
is `(x & 1) == 0`, and `1 + 2 << 3` is `1 + (2 << 3)`. A number written out
is of the type beside it, on either side: `1 | u` of a `U8` is a `U8`. In a
function of a `T:BinaryInteger` they are of a `T`, but for `&<<` and `&>>`.
`<<` and `>>` are
Swift's smart shifts: by the number of bits or more, every bit is shifted
out, so `1 << 64` is 0 and `-1 >> 64` is -1, and a negative amount shifts
the other way. `&<<` and `&>>` shift by the amount modulo the number of
bits, so `1 &<< 64` is 1. `>>` fills with the sign bit;
there is no shift that fills with zeros. `<<` and `>>` must be written
without a space inside.

An integer of any type is shifted by an `Int64`, or by one of its own type, and
the result is of its type. A number written out that is shifted is of the type
wanted, as one that is not shifted is: `flags |= 1 << n` and
`flags & ~(1 << n)` are of the type of `flags`, whatever `n` is. Where none is
wanted, `1 << n` is of the type of `n`.

Operands, arguments and elements are evaluated left to right, and each stays
what it was when it was evaluated: `f(xs, xs.pop())` is given the `xs` from
before the `pop`. The place that a call or an assignment changes is found first
as well, with every index and link on the way to it: `xs[-1].push(f())` pushes
to the element that was the last before `f` was called. What is there is then
changed as it is once the rest has been evaluated: `xs.push(xs.pop())` leaves
`xs` as it was. The fields of a struct or choice are evaluated in the order they
are declared, however they are written.

### Other forms

| Form                                   | Value                                                        |
| -------------------------------------- | ------------------------------------------------------------ |
| `name`                                 | a variable, or a top-level function as a value               |
| `module.name` `STD::name`              | a function or variable of a used module, or of the standard library |
| `value.name(a, b)`                     | a call of the function `name` of the value's type            |
| `Type::name` `module.Type::name`       | a function or variable of a type; see [Extensions](#extensions) |
| `self`                                 | in a function of a type declared with a dot, the value it was called on |
| `.name` `.name(a, b)`                  | `self.name` and `self.name(a, b)`, or a choice of the union that is wanted |
| `Type.choice` `Type.choice(a, b)`      | a value of a [union](#unions)                                |
| `Name(a, b)`                           | a [struct](#structs), by the name of its type                |
| `Name { field: a, field: b }`          | a struct; every field, in any order                          |
| `[a, b, c]`                            | an array                                                     |
| `[k: v, k: v]` `[:]`                   | a map; see [Dictionaries](#dictionaries)                             |
| `{ x, y in body }` `{ $0 + $1 }`       | a function value; see [Function values](#function-values)    |
| `(+)` `f(xs, +)` `[<, >]`               | an operator between two values, alone between brackets or commas: `{ $0 + $1 }`. Not `...` or `..<` |
| `$` `$(a, b)`                          | the function it is written in, and a call of it              |
| `( expr )`                             | grouping                                                     |
| `{ statements; expr }()`               | a function called on the spot: the value of `expr`           |
| `if c { a } else { b }`                | one branch or the other; both of the same type               |
| `if c { a }`                           | no value; `a` must produce none                              |
| `if let p = e { a } else { b }`        | `a` if `e` fits the pattern `p`, whose names `a` can use     |
| `if let name = e { a }`                | the same with `.some(name)` for `p`: `e` is a `T?`            |
| `if let (p, q) = e { a }` `if let Point(p, q) = e { a }` | the same with `.some(...)` around it, where `e` is an optional; a pattern that fits every `e` is an error |
| `if let _ = e { a }`                   | the same with `.some(_)` for `p`: `a` if `e` is not `nil`     |
| `if var p = e { a }`                   | the same, with each name `p` binds a `var`                   |
| `if let name { a }`                    | `if let name = name { a }`                                   |
| `if c, let p = e, d { a } else { b }`  | `a` if [all of them](Optional.md#more-than-one-condition) hold, each with the names of those before it |
| `match e { pattern => expr, ... }`     | the first arm whose pattern fits                             |
| `while c { body }`                     | no value; repeats while `c` holds                            |
| `while true { body }`                  | no value, or if no `break` leaves it, any: it never ends     |
| `while let p = e { body }`             | no value; repeats while `e`, worked out each time, fits `p`; more conditions may follow, as in an `if` |
| `for x in xs { body }`                 | no value; `x` is each item of an `Array` or `Bytes` in turn  |
| `for (a, b) in xs { body }`            | no value; `a` and `b` are the members of each tuple in turn  |
| `for var x in xs { body }`             | the same, with `x` a `var`                                   |
| `for i in a ..< b { body }`            | no value; `i` is each integer from `a` up to but not `b`     |
| `for i in a ... b { body }`            | the same, including `b`                                      |
| `name: while ...` `name: for ...`      | a loop with a name                                           |
| `break` `continue`                     | leave the innermost loop, or go on to its next turn          |
| `break name` `continue name`           | the same for the loop of that name                           |
| `return` `return expr`                 | leave the innermost function, declared or in braces          |
| `try expr`                             | the `x` of `.ok(x)` or `.some(x)`; an `.err(e)` or `nil` is returned from the innermost function instead |
| `await expr`                           | the value of a [`Promise`](Promise.md), in a function declared `async let name() { ... }`, a closure `async { ... }`, or at the top of a file |

About `try`:

- As a statement, `try e` keeps nothing of a success, whatever its type:
  `try writeFile(path, data)` goes on if the file was written and returns
  the `.err` if not.
- A `Result` that is dropped, as `writeFile(path, data)` alone drops one, is
  an error: `try` hands its `.err` on, `.value!` stops the program at one, and
  `let _ = writeFile(path, data)` goes on after one.
- `try e` on a `Result<T, E>` is `match e { .ok(x) => x, .err(e) => return
  .err(e) }`, so the function around it must return a `Result` with the same
  `E`; what its `T` is does not matter. On a `T?` it is `match e { .some(x)
  => x, nil => return nil }`, and the function must return an `Option`.
  The two do not mix, and nothing is converted.
- At the top of a file, and in what a variable there is made of, there is no
  function to return from. There `e` is a `Result<T, E>` with an `E` that is
  `Textable`, and an `.err(e)` ends the program as `die(e.toText())` does.
- It applies to what follows it as a unary operator does: `try f(x) + 1`
  is `(try f(x)) + 1`, and each call that may fail gets its own `try`.

About `async` and `await`:

- `async let name(...):T { ... }` is a function that can wait: a call
  runs it as far as its first `await` and is a `Promise<T>`, which
  `await` in another `async` function gives the `T` of. `async { x in
  ... }` is a closure that does the same. A function with no body, a
  `var` and an expression that is no closure take no `async`.
- `await` binds as `try` does, and the two go together: `try await p`
  for a `Promise<Result<T, E>>`.
- A file may `await` at its top: in what a `let` or `var` there is made
  of, and in a statement of the file being compiled. What follows waits
  for the value, in that file and in every file made after it, so a
  module's awaited variable is there for the files that use it. A
  variable declared after an `await` is still known to every function,
  and a file without statements runs its `main` when they are all made.
  The source a [`World`](World.md) evaluates may wait at its top too.
- [Promise.md](Promise.md) has the rest: the order things run in,
  `sleep`, `then`, `Promise::all`, `Promise::race`, and `fetch`.

About loops, which [flowcontrol.md](flowcontrol.md) goes through by example:

- The variable of a `for` is a `let`, made anew each time round: it cannot
  be assigned to, and nothing is changed through it. `for var x in xs`
  makes it a `var`, still made anew each time round.
- `for x in xs` works out `xs` once and goes over that value: what is
  pushed to `xs` during the loop is not visited.
- Both ends of a range are worked out once, before the first turn. A
  [range](#ranges) of `Int64` written in the `for` is counted through,
  and no `Range` is made; any other is walked as a sequence.
- `for x in s` takes any [`Sequence`](#sequences) as well: a map, whose
  elements are `(key:K, value:V)`, a set, an iterator, or a type of the
  program's. It asks for `s.iterator()` once and takes what `next()`
  hands out until that is `nil`. A type parameter bound by `Sequence`
  will do.
- A loop's name is known only inside that loop, and not inside a function
  value written there. Two loops, one inside the other, cannot share a
  name. After `break` or `continue` the name must be on the same line.

`return`, `break` and `continue` never produce a value, so they fit wherever
any type is expected: `let n = if ok { x } else { return 0 };`.

Nor does a `while true` that no `break` leaves: it never goes on to what
is after it, so a function may end in one, and a `return` is what leaves
it. Only the literal `true` counts, and only a `break` that leaves this
loop, as the innermost or by its name.

```typescript
let firstOver(xs:[I64], n:I64):I64 {
  var i = 0
  while true {
    if xs[i] > n { return xs[i] }
    i += 1
  }
}
let main() { say(firstOver([1, 5, 9], 4)) }
```

```text
5
```

`else if` chains as usual. After `=>` braces hold the statements of the arm,
and the comma after them may be omitted; they are a function there only if
they name parameters, `=> { x in ... }`, or stand in parentheses.

### Patterns

| Pattern               | Fits                                                      |
| --------------------- | --------------------------------------------------------- |
| `_`                   | anything                                                  |
| `name`                | anything, and binds it                                    |
| `var name`            | anything, and binds it as a `var`                         |
| `42` `-1`             | that integer, of the type matched                         |
| `42n` `-1n`           | that `BigInt`; where one is matched, `42` is `42n`        |
| `1...9` `0..<10`      | an integer of the type matched in that range              |
| `1...` `...9` `..<10` | likewise, with one end                                    |
| `1.5` `-0.5`          | the floats equal to it                                    |
| `0.0...1.0` `0.0..<1.0` `0.5...` `..<0.5` | a float in that range                 |
| `true` `false`        | that `Bool`                                               |
| `'yes'` `''`          | the `Bytes` equal to it                                   |
| `"yes"` `""`          | the `Text` equal to it. Not read by stage0                |
| `'a'` `'\n'`          | on a `Byte`, that `Byte`: a literal of one byte           |
| `'a'...'z'` `'a'..<'z'` `'a'...` `...'z'` | a `Byte` in that range              |
| `"a"..."z"` `"a"..<"z"` `"a"...` `..."z"` | a `Grapheme` in that range. Not read by stage0 |
| `nil`                 | the choice `nil` of the union matched, or the `nil` of `Nil` |
| `(p, q)`              | a tuple, if its members fit the sub-patterns              |
| `( p )`               | what `p` fits                                             |
| `Point(p, q)`         | a struct `Point`, if its fields fit the sub-patterns      |
| `Point(field: p)`     | a struct `Point`, if the named fields fit; others are not looked at |
| `.choice` `.choice(p, q)` | that choice, if its fields fit the sub-patterns       |
| `.choice(field: p)`   | that choice, if the named fields fit; others are not looked at |
| `p \| q`              | what `p` or `q` fits                                      |

An integer in a pattern, and an end of a range pattern, is a literal, `-`
before it or not, of the type matched: neither `300` nor `0...300` can match
a `U8`. A range that has no integer in it, as `5...1` and `0..<0` have not,
is an error, and there is none of `BigInt`s.

A float literal, `-` before it or not, matches the floats that are `==` to it,
so `0.0` matches `-0.0`, and a range of two or one what is between them, as
[`has`](#ranges) says. An integer literal does not match a float, nor a float
literal an integer. A `nan` fits none, and a `match` on a float needs a
catch-all arm.

A `Bytes` literal in a pattern is what the type matched makes it. On
`Bytes`, and where nothing says what is matched, it matches the `Bytes`
equal to it, of any length. On a `Byte` it must be of one byte, and is
that `Byte`. A `match` on `Bytes` needs a catch-all arm.

A `Text` literal in a pattern, `"yes"` or `"""yes"""`, matches the
`Text` equal to it, and nothing of another type. A template with
`${...}` in it is not a pattern. A `match` on a `Text` needs a catch-all
arm. A range of `Text` literals matches a `Grapheme` and nothing else; each
end is one `Grapheme`, and a `match` on one needs a catch-all arm too.

A choice in a pattern is one of the union that is matched, so the union
is not named, whichever module declares it; the type of what is matched
must be known by then. A name with no dot always binds.

A pattern for a `T` fits a `T?` as well, and a `T??`: on an `I64?`, `5` is
`.some(5)` and `1...9` is `.some(1...9)`; `(a, b)` is `.some((a, b))` on an
optional tuple, and `.red` is `.some(.red)` on an optional union, since `.some`
and `nil` are all the choices an optional has. So it is with a pattern inside of
another. A name and `_` take the whole optional, unless one stands alone after
`if let` or `while let`. A `let Point(x, y) = p` takes no optional apart, since
it has to fit.

A `match` must be exhaustive: every value of the type must fit an arm. Arms
are tried in order. The check looks as deep as the patterns do, into choices
and tuples, so `.some(.some(x))`, `.some(nil)` and `nil` cover an `I64??`,
and `(true, _)`, `(_, true)` and `(false, false)` two `Bool`s. The error for
one that is not names a value left out, as a pattern that would take it:
`` `match` does not cover `(.green, .blue)` ``. In it `_` is anything, or,
where an arm has a literal, something other than that. If all that can be
said is `_`, the error asks for a catch-all arm, `_` or a name.

An arm that is never reached is an error as well: one whose pattern fits only
what the arms before it, those without a guard, take already. So `5` is after
`0...9`, a second `.none`, and `_` after arms that cover everything.

An arm may have a guard, `pattern if cond => body`. It is taken if its pattern
fits and `cond`, a `Bool` that may use the names the pattern binds, is true;
if not, the arms after it are tried. `cond` is worked out only when the
pattern fits. An arm with a guard counts for nothing in what the arms cover,
even one that says `if true`. There can be no `await` in a guard.

Integers are covered if the integer and range patterns leave none of the type
out: `..<0`, `0` and `1...` cover an `Int64`, and `...127` and `128...` a
`U8`. If they leave some out and one of them is a range, the error names the
least: `` `match` does not cover `0` ``. `Byte`s are the same, by their
numbers: `..<'\x80'` and `'\x80'...` cover them. No list of literals covers
`Bytes`, a `Text` or a `BigInt`.

The work this takes can grow as a power of the number of arms. A `match` that
would take too much of it, which no ordinary one does, is asked for a
catch-all arm, whether it needs one or not. How much is too much is the same
on every machine, and a catch-all arm is always seen. That an arm is never
reached goes untold where telling it would take too much.

Several patterns with `|` between them fit what any of them does, tried in
order: `.red | .green => "warm"`, `0 | 1 | 10... => n`. They can stand
wherever a pattern can, as in `.some(1 | 2)` and `if let .a(n) | .b(n) = x`,
and reach as far as the pattern does, up to its `,`, `)`, `=`, `if` or `=>`. A
guard after them is for them all. Each must bind the same names, of the same
types and as `var` or not alike. One that the patterns before it leave nothing
is an error, as an arm is.

A choice can also be matched as `.choice` alone, which looks at none of its
fields: `.some`, or the `.ok` of a `Result<(), E>`. One with named fields can be
matched with a pattern for each field in the order declared.
Fields at the end that have defaults may be left out of such a pattern,
and are not looked at: `.record(of, fields)` fits a `Value.record`, whose
`names` has one. A field added with a default so keeps the patterns
written before it; one without a default must still be matched.

A struct's pattern follows the same rules for its fields: all by name or none,
every one in the order declared if none, and those at the end that have
defaults may be left out. It begins with the struct's name, `Self`, or a
`typealias` of it, after the module's name if it is another module's, and has
no type arguments. The parentheses are never left out. A struct of the
standard library has no pattern, and a link to a struct does not fit the
struct's. If all the sub-patterns are names or `_`, it is a catch-all.

`let Point(x, y) = p` and `var Point(x: a) = p` declare a variable for each
name in such a pattern, in a block or at the top of a file, and
`for Point(x, y) in ps` for each element. Every field is then a name, `_`, or
a tuple or a struct in parentheses again.

There are no patterns for floats or arrays, and a tuple pattern has no names
for its members.

## Function values

[Function.md](Function.md) goes through all of this by example.

- A function type is written `(A, B):R`: the parameters' types in
  parentheses, a colon, and what is returned, which is `()` for a
  function that returns nothing, `(A):()`. `():R` takes nothing.
- A colon inside brackets is a map's, so `[(A, B):R]` is the map whose
  key is the tuple `(A, B)`, and an array of such functions is
  `[((A, B):R)]`. Parentheses about one type, or none, are no key that
  is written: `[(A):R]` and `[():R]` are arrays of functions.
- A name is the function itself and parentheses call it: `f` is a function,
  `f()` what it returns. That holds for every function, and there is nothing
  that is called by being named.
- A declared function is a value under its name, a generic one included,
  which is then used at whatever type the context requires.
- A function declared with `::` is a value under its full name,
  `[1, 2].map(Point::diagonal)`. What is declared with a dot is of a value, and
  is reached from one: `people.map { $0.name }` of a property, and
  `words.map { $0.trimmed() }` of a function.
- `value.name`, without a call, is the function `name` of the value's type
  already holding that value: `let bump = counter.bump` makes a function
  for which `bump(5)` is `counter.bump(5)`. The value before the dot is
  worked out once, when the function is made. This covers `slice`, `push`
  and `pop` as well.
- `array`, `bytes`, `die`, `exit` and the conversions `I64(x)` and `F64(x)` are the
  exceptions: they can be called but are not values.

A function value is written in braces, a closure:

| Written                        | Is a function                                  |
| ------------------------------ | ---------------------------------------------- |
| `{ x, y in body }`             | of `x` and `y`, their types from the context   |
| `{ (x:T, y:U):R in body }`     | of `x` and `y`, with the types stated          |
| `{ (x, y) in body }`           | the first again; any type may be left out      |
| `{ body }`                     | of `$0`, `$1`..., as many as `body` uses       |
| `{ () in body }`               | of nothing                                     |

- Types that are not written come from where the closure is used: an
  annotation, a parameter it is passed to, what is done with it.
- In a closure that names no parameters, `$0` is the first and `$1` the
  second. It takes as many as the highest it uses, or as many as are
  wanted of it where it stands if that is more: where a `(I64, I64):I64`
  is wanted, `{ $1 }` and `{ 7 }` both take two. `$0` cannot be used in a
  closure that names its parameters, nor in a declared function.
- `$` is the function it is written in, so `$(args)` calls it again: the
  innermost closure, or else the declared function, which for a function
  of a type is called on the same `self`.
- A function declared in a body, `let fact(n:I64):I64 { ... }`, can also
  call itself by its name, and so can the closures inside it. A closure
  that is the value of a variable, `let name = { ... }` or `var name`,
  local or top-level, can call itself by the variable's name too, where
  that names nothing else already: inside it the name is the closure
  itself, whatever the variable holds later, and is not assigned to.
- A closure that is the last argument of a call may follow it, on the
  line where the call ends: `array(5) { i in i * i }` is
  `array(5, { i in i * i })`. With no other argument the parentheses may
  be left out, `xs.each { say($0) }`, when what is called is a name, a
  member `a.b` or `T::b`, `$`, or a type: `Iterator<I64> { ... }` is
  `Iterator<I64>({ ... })`, unless what follows the `{` is `name:`, as in
  `Point { x: 1 }`. Only one closure follows a call. In the
  condition of an `if` or `while`, and in what a `for` or `match` goes
  over, a `{` begins the body instead, unless the call is inside
  parentheses or brackets.
- A closure's parameter may be declared `var`, or `let`, in either form:
  `{ (var n:I64) in ... }`, `{ var total, x in ... }`.
- A closure that is the value of a `let`, `let f = { (x:T, y:U = v) in ... }`,
  may have default values and a variadic last parameter, `(xs:T...)`, and a
  call of `f` may give arguments by name; so may a function declared with
  `let` in a body. A parameter with a default states its type. They are the
  variable's and no part of the function's type, so another variable that is
  given `f` has none of it. Any other closure, a `var`'s too, with a default
  or a variadic parameter is an error.
- Braces where a statement or a value is expected are always a closure.
  `{ ... }()` calls it at once, and that is how a few statements are used
  as a value. After the `=>` of a `match` braces hold the arm's statements,
  unless they name parameters.
- A closure may use the parameters and variables of the functions around
  it. It **copies** a `let` and a parameter when it is created, and
  **shares** a `var`: what the function or the closure assigns to it, the
  other sees, for as long as either lives. A `var` declared in a loop is a
  new one each turn. A top-level variable is not copied, and can be read
  and assigned.
- `return` in a closure leaves the closure. It is as optional at the end as
  in a declared function: `{ x in return x * 2 }` is `{ x in x * 2 }`.

## Generics

Types and functions may declare type parameters in `<...>`. Type arguments
are not written where a generic thing is used; they are inferred from the
arguments, the expected result, or an annotation:

```ts
let empty:List<I64> = nil
```

A generic type's arguments may be written before `::`, where nothing else
would tell them: `Complex<F32>::origin`, `Complex<F64>::sin(z)`. They
settle the type parameters of the extension the function or property is
in, and must agree with the arguments.

Inside a generic function a type parameter is opaque: nothing can be done
with a value of type `T` except pass it around, and call the functions of
the traits it is [bound](#bounds) by.

Each distinct use of a generic function or type is compiled separately. One
consequence is visible: a function that calls itself at an ever-larger type
is rejected.

## Type inference

Types of variables, closures and type arguments are inferred within each
function. Inference proceeds left to right, and a few operations must know
the type of their operand at the point they are written, because the type
decides what they mean:

- `x.count`, `x.sliced(a, b)`, `x[i]`, `a ++ b`
- `x.name`
- `F64(x)`

When the compiler cannot tell, it says so and an annotation fixes it. An
arithmetic or ordering operator whose operands are otherwise unknown takes
them to be `Int64`.

A number written out and a literal of one byte take the type that is
wanted of them, and with nothing wanted are an `Int64`, a `Float64` and
`Bytes`. As an argument of a generic function, such a literal whose type
is a type parameter not yet settled waits for an argument after it that
is of that same parameter and is no such literal, and takes its type:
with `span<T>(a:T, b:T)`, `span(1, U8(5))` is of `U8`, and `same('t', b)`
of `Byte` where `b` is one. Only an argument of the parameter itself is
waited for, not one of `[T]` or `(T):T`. With no such argument, and nothing
wanted of the call, the literal is what it is alone: `after('a')` is of
`Bytes`, and `after(Byte('a'))` of `Byte`.

An array, a set, a map or a range written out takes its elements' type from
the trait that is asked of the parameter: with `total<S:Sequence<U8>>(xs:S)`,
`total([1, 2])` is given a `[U8]`, `total([1:, 2:])` a `Set<U8>` and
`total(1 ..< 5)` a `Range<U8>`. So does one that is spread, `let xs:[U8] =
[...(1 ..< 5)]`, and one that a side of an `if` or a `match` ends in.

What is wanted of a function or a property of something written out, where
its elements' types say what it gives, says what they are:
`let xs:[U8] = [1, 2].reversed()` is of `U8`, and so is
`let n:U8 = [1, 2].first ?? 0`. It reaches through a chain of them,
`[2, 1].sorted().reversed()`, and into a closure whose body is its parameter
or arithmetic on it, or an `if` or a `match` of those: in
`let xs:[U8] = [1, 2].map { $0 + 1 }` the `1` and the `2` are `U8`. Any other
closure says nothing of what it takes: with statements before what it gives,
`{ let y = $0; y + 1 }`, that is an error.

Where nothing is wanted of the elements of an array or a set or the values of
a map, they say together what they are, as the sides of a `match` do: one that
is `nil` as it is written, or of a `T?`, makes them all `T?`, wherever it
stands. So `[1, nil]`, `[nil, 1]` and, with an `x` of `I64?`, `[2, x]` are of
`[I64?]`, and `["a": 1, "b": nil]` is a `[Text:I64?]`. It does not reach into
an element: `[[1], [nil]]` is an error.

A number or a byte written out before one that says its type is of that type:
with an `x` of `I32`, `[1, x]` is an `[I32]` as `[x, 1]` is. It is the same of
the keys and the values of a map, the elements of a set, the sides of an `if`,
the arms of a `match` and what is on the left of `++`: `[1: 3, 2: x]`,
`Set(1, x)`, `b ? 1 : x` and `[0] ++ [x]`. This one reaches into an element:
`[[1, 2], [3, x]]` and `[(1, 2), (x, 3)]` are of `I32` too. So are the fields of
one type of a generic struct, `Pair(1, x)` of a `struct Pair<T> { .a:T, .b:T }`,
and a side that waits, `b ? 1 : await f()`. Where the number
cannot be of that type it is an `I64` or an `F64`, and the error is at what does
not fit it: `[1, flag]`.

What is wanted of a call of a generic function says what is wanted of its
arguments. With `make<T>(x:T):[T]`, `let xs:[U8] = make(3)` makes the `3` a
`U8`, and `let xs:[I64?] = make(n)` puts an `n` of `I64` in `.some(...)`. It is
the same with a constructor and with `Promise::resolved(x)`. A function that
gives a `T` or a `T?`, as `id<T>(x:T):T` does, takes what is wanted only for
what is written out, a literal, `nil`, a choice `.name` or an array of those:
`let n:U8 = id(3)` and `let n:I64? = id(nil)`. If any other argument says what
`T` is, that is what it is, except that a closure after a literal is held to
the literal. What is wanted does not reach through an `await`, a `try` or a
call inside of the call.

A closure called where it is written takes the types of its parameters from
what it is given: `{ x in x * x }(2.5)` is of `Float64`, and of `BigInt` with
`2n`. What is written out there still takes the type that the closure wants
of it: with a `z` of `Float32`, so is the `2.5` of `{ x in x * z }(2.5)`. A
closure that is given a name has one type, which is settled where it is
declared: after `let f = { x in x * x }`, `f(2.5)` is an error, and
`{ (x:F64) in x * x }` is what takes it.

A type parameter that asks for `Matchable`, which `Text` and `Bytes` are,
is `Bytes` if nothing else says which: `fetch(url)` leaves out the body, and
with it whether that would have been a `Text` or `Bytes`.

## Built-in functions

| Function            | Argument                | Result      | Does                                                         |
| ------------------- | ----------------------- | ----------- | ------------------------------------------------------------ |
| `array(n, f)`       | `Int64`, `(I64):T`      | `[T]`       | `[f(0), f(1), ..., f(n-1)]`, computed in that order          |
| `exit(n)`           | `Int64`                 | never returns | ends the program with status `n`                           |
| `die(status: n, message: m)` | `Int32`, `Text` or `Bytes` | never returns | writes where it is called, `m` and a newline to standard error, and ends the program with status `n`; `n` is 1 and `m` `died` if left out |
| `sequence(first: x, next: f)` | `T`, `(T):T?` | `Iterator<T>` | `x`, `f(x)`, `f(f(x))` and so on until `f` gives `nil`, each worked out when it is asked for |
| `sequence(state: s, next: f)` | `S`, `(var S):T?` | `Iterator<T>` | `f(var s)` again and again until it gives `nil`; `f` changes `s` to remember |
| `I64(x)` `Int64(x)` | `Float64` or `Float32`  | `Int64`     | `x` without its fraction                                     |
| `I64(x)` `U8(x)` and each other integer type | any integer, a float or a `Byte` | that type | the same number; traps if it does not fit          |
| `I64(b)` `U8(b)` and each other integer type | `Bool` | that type | 1 for `true` and 0 for `false` |
| `Byte('a')`         | a `Bytes` literal of one byte | `Byte` | the byte it is; a literal of another length is an error |
| `Bool(n)` `Bit(n)`  | any integer             | `Bool`      | `false` for 0 and `true` for 1; traps for any other, and `Bool(2)` written out is an error |
| `I64(s)` `U8(s)` and each other integer type | `Text` or `Bytes` | that type | the integer that all of `s` is, as `Int64::parse` reads one; traps if it is none of the type, so `I64(n.toText())` is `n` |
| `Byte(n)`           | any integer, or a `Byte` | `Byte`     | the byte with that number; traps unless 0 to 255             |
| `F64(n)` `Float64(n)` | any integer           | `Float64`   | the nearest float to `n`                                     |
| `F64(x)` `Float64(x)` | either float          | `Float64`   | the same number                                              |
| `F32(x)` `Float32(x)` | either float          | `Float32`   | the nearest `Float32` to `x`, `inf` if too large             |
| `F64(x)` `F32(x)`   | a `BigInt`, or any type with an `f64` | that type | `x.f64`, and `x.f32` or that of `x.f64` |
| `I64(x)` `U8(x)` and each other integer type, `BigInt(x)` | a `BigInt`, or any type with a `whole` | that type | that of `x.whole`, the number without its fraction; traps if it does not fit |
| `BigInt(x)`         | any integer or float    | `BigInt`    | `x` without its fraction; traps if it is `nan` or an infinity |
| `Complex(x)` `GaussianInt(x)` | any of these numbers | that type | `x` + 0i, of the parts that are written, `Complex<F32>(x)`, or wanted; or else of the type of `x`, if it can be one's, and `Float64` or `Int64` if not |
| `Complex(z)` `GaussianInt(z)` | either of these | that type | each part of `z` converted to the type of the parts, which is found as above |
| `F32(...)` `Float32(...)` | as `F64`          | `Float32`   | from an `Int64`, from text, and from a sign, an exponent and a significand, as `F64` |
| `F64(s)` `Float64(s)` | `Text` or `Bytes`     | `Float64`   | the number that `s` starts with, and `nan` if none; see [FloatingPoint.md](FloatingPoint.md) |
| `BigInt(s)` | `Text` or `Bytes`     | `BigInt`   | the integer that all of `s` is, with its `n` or without; traps if it is none; see [BigInt.md](BigInt.md#as-text) |
| `Complex(s)` `GaussianInt(s)` | `Text` or `Bytes` | that type | the number that `s` is, written `(x+y.i)`; see [Complex.md](Complex.md#as-text) |
| `F64(sign: s, exponent: e, significand: m)` | three `Int64` | `Float64` | the nearest float to `s * m * 2^e`, and `nan` when `s` is 0; by name in any order or by position; see [FloatingPoint.md](FloatingPoint.md) |

Built into arrays, of which `Bytes` is one, and called on a value:

| Function         | On                    | Result   | Does                                                        |
| ---------------- | --------------------- | -------- | ----------------------------------------------------------- |
| `x.count`        | `[T]`            | `Int64`  | the number of elements                                      |
| `x.sliced(a, b)`  | `[T]`            | the same | a new sequence of elements `a` up to but not including `b`; a `b` below zero counts from the end, `x.count + b` |
| `x[r]`           | `[T]`            | the same | with `r` a `Range<Int64>`: `x.sliced(a, b)` for `a ..< b`, and `x.sliced(a, b + 1)` for `a ... b`; a start of `Int64::min` is 0, and an end through `Int64::max` is `x.count`, so `x[a...]` is `x.sliced(a, x.count)` and `x[..<b]` is `x.sliced(0, b)`; `x[...]` is `x[0...]`; a `b` below zero counts from the end, so `x[a...-n]` is `x[a...x.count - n]` |
| `xs.push(x)`     | `[T]`            | nothing  | adds `x` at the end of `xs`; also several, `xs.push(x, ...ys)` |
| `xs.pop()`       | `[T]`            | `T`      | removes the last element of `xs` and returns it             |
| `xs.shift()`     | `[T]`            | `T`      | removes the first element of `xs` and returns it            |

Another name for one of these types converts as the type does: with
`typealias Real = F64`, `Real(1)` is `F64(1)`.

The names in the first table cannot be redefined, though a local variable
may hide one, and they are not values.

`sequence` is the one of these that is told apart by its labels: the
first, `first:` or `state:`, must be written and picks the form. `next:`
may be written or left out, and its function may be a trailing closure.
`pow` is two functions too, told apart by the first argument: of
integers it is [`pow(base, exponent, mod: m)`](Integers.md#pow-with-a-modulus),
and it is that one as well where an argument is named `base`,
`exponent` or `mod`; of [`BigInt`s](BigInt.md#powers) it is a third;
otherwise it is the one of floats and complex numbers. [Toplevel.md](Toplevel.md) has every bare name in one place.

## Standard library

Besides the [standard traits](#standard-traits), these are declared for
every program and used without a module name:

```ts
union Option<T> { .some(T), nil }
union Result<T, E> { .ok(T), .err(E) }
union FileError { .notFound, .denied, .isDirectory, .noSpace, .other(I64) }
struct Iterator<Element> { ... }
struct Set<T> { ... }
struct Complex<F> { .real:F, .imag:F }
struct GaussianInt<I> { .real:I, .imag:I }
struct BigInt { ... }
```

`Complex<F>` of a `FloatingPoint` `F` is a complex number, with the
arithmetic operators, C11's functions and Annex G's special values;
`GaussianInt<I>` of a `FixedWidthInteger` `I` is one with integer
parts, whose
`/` rounds to the nearest. `y.i` is `yi` of any number `y`,
and of any `FloatingPoint`.
[Complex.md](Complex.md) has them in full. A `BigInt` is an integer of
any size, written `42n`: [BigInt.md](BigInt.md).

`T?` implements `Equatable` when `T` does, and `Hashable` and `Textable`
likewise, as `nil` or `some(x)`. `Result<T, E>` does when both `T` and `E`
do, and prints as `ok(x)` or `err(e)`. An `Option` says that a value may be missing; a
`Result` also says why, with an `E` of the program's choosing: a message, an
`enum` of what can go wrong, or a struct with the details. Both are
ordinary unions, taken apart with `match` and `if let`, and [`try`](#other-forms)
passes the failure of either to the caller.

| Function            | Type of the argument | Result         | Is                                        |
| ------------------- | -------------------- | -------------- | ----------------------------------------- |
| `o.map(f)`          | `(T):U`              | `U?`           | `f` of the value, or `nil` if there is none |
| `o.flatMap(f)`      | `(T):U?`             | `U?`           | the same, of an `f` that gives an optional |
| `o.ok(or: e)`       | `E`                  | `Result<T, E>` | `.ok` of the value, or `.err(e)` if there is none |
| `r.value`           | a property           | `T?`           | the value of an `.ok(x)`, and `nil` of an `.err(e)` |
| `r.map(f)`          | `(T):U`              | `Result<U, E>` | `f` of the value in `.ok(...)`, or the `.err(e)` |
| `r.flatMap(f)`      | `(T):Result<U, E>`   | `Result<U, E>` | `f` of the value, or the `.err(e)`        |
| `r.mapError(f)`     | `(E):F`              | `Result<T, F>` | the `.ok(x)`, or `f` of the failure in `.err(...)` |
| `r.flatMapError(f)` | `(E):Result<T, F>`   | `Result<T, F>` | the `.ok(x)`, or `f` of the failure       |

### Sequences

```ts
struct Iterator<Element> { .step:():Element? }
trait Sequence<Element> { let .iterator():Iterator<Element> }
```

`it.next()` calls `step`: the next element, or `nil` when none is left.
`[T]` is a `Sequence<T>`, `[K:V]` a `Sequence<(key:K, value:V)>` in the
order its keys were first set, `[T:]` a `Sequence<T>`, `Range<I>` a
`Sequence<I>`, `Bytes` a
`Sequence<Byte>`, and
`Iterator<T>` a `Sequence<T>` of what is left of it. An
[extension of the trait](#traits) gives every sequence:

| Function             | Type of the argument            | Result      | Is                                           |
| -------------------- | ------------------------------- | ----------- | -------------------------------------------- |
| `s.map(f)`           | `(Element):U`                   | `[U]`       | `f` of each element, in order                |
| `s.filter(keep)`     | `(Element):Bool`                | `[Element]` | the elements `keep` is `true` of             |
| `s.reduce(start, f)` | `A`, `(A, Element):A`           | `A`         | `start` combined with each element in turn   |
| `s.reduce(f)`        | `(Element, Element):Element`    | `Element?`  | the elements combined from the first on, or `nil` if there is none |
| `s.reduce(into: start, f)` | `A`, `(var A, Element):()` | `A`       | `start` as `f` has changed it for each element in turn; it is the function `reduceInto` |
| `s.flatMap(f)`       | `(Element):S`, `S:Sequence<U>`  | `[U]`       | the elements of each `f(x)`, one after another |
| `s.flatMap(f)`       | `(Element):U?`       | `[U]`       | the value of each `f(x)` that is not `nil` |
| `s.prefix(n)`        | `Int64`                         | `[Element]` | the first `n` elements, all of them if there are fewer, none if `n` is less than 1 |
| `s.prefix(while: keep)` | `(Element):Bool`             | `[Element]` | the elements before the first that `keep` is `false` of; it is the function `prefixWhile` |
| `s.chunks(size: n)`  | `Int64`                         | `[[Element]]` | the elements `n` at a time, in arrays, the last of which has what is left; it traps if `n` is less than 1 |
| `s.first`            | a property                      | `Element?`  | the first element, or `nil`                  |
| `s.last`             | a property                      | `Element?`  | the last element, or `nil`                   |
| `s.isEmpty`          | a property                      | `Bool`      | whether there is none                        |
| `s.sliced(a, b)` `s[r]` | `Int64`s, a `Range<Int64>`  | `[Element]` | the elements at those places, as of an [array](#standard-library) |
| `s.pushed(xs...)`    | `Element...`                    | `[Element]` | the elements and then `xs`                   |
| `s.unshifted(xs...)` | `Element...`                    | `[Element]` | `xs` and then the elements                   |
| `s.spliced(i, n, xs...)` | `Int64`, `Int64`, `Element...` | `[Element]` | the elements with `xs` in the place of the `n` from `i` |
| `s.picked(using: r)` | a `Random`, the host's if left out | `Element?` | one of the elements, chosen at random; `nil` if there are none |
| `s.zip(other)`       | `S`, `S:Sequence<U>`            | `[(Element, U)]` | each element with the one at the same place in `other`, as many as the shorter has |
| `s.enumerated()`     |                                 | `[(offset:I64, element:Element)]` | each element with the number of those before it |
| `s.toArray()`        |                                 | `[Element]` | every element                                |
| `s.every(cond)`      | `(Element):Bool`                | `Bool`      | whether `cond` is `true` of every element; `true` if there are none |
| `s.some(cond)`       | `(Element):Bool`                | `Bool`      | whether `cond` is `true` of an element; `false` if there are none |
| `s.find(cond)`       | `(Element):Bool`                | `Element?`  | the first element of which `cond` is `true`; `nil` if there is none |
| `s.includes(x)`      | `Element`, `Element:Equatable`  | `Bool`      | whether an element is equal to `x`           |
| `s.reversed()`       |                                 | `[Element]` | the elements, the last first                 |
| `s.sorted(by: f)`    | `(Element, Element):Bool`       | `[Element]` | the elements in the order `f` says: `f(a, b)` is whether `a` goes before `b`; the sort is stable |
| `s.min(by: f)` `s.max(by: f)` | `(Element, Element):Bool` | `Element?` | the first of the least or the greatest elements in the order `f` says; the functions `minBy` and `maxBy` |
| `s.grouped(by: f)`   | `(Element):K`, `K:Hashable`     | `[K:[Element]]` | the elements that `f` gives each key for, under that key, both in the order they came |
| `s.partitioned(by: f)` | `(Element):Bool`              | `([Element], [Element])` | the elements that `f` is `true` of, and the others |
| `s.lazy`             | a property                      | `Lazy<Element>` | the same elements, as a lazy sequence    |

Each asks the sequence for a new iterator and walks it to its end, but
for `prefix`, which stops asking after `n` elements, `prefix(while:)`,
which stops at the first `false`, `first` and `isEmpty`, which ask for one,
`last` and `picked` of a `Collection`, `zip`, which stops when either sequence
ends, `every`, `some`, `find` and `includes`, which stop at the first element
that settles them, and `lazy`, which asks for nothing.

```ts
trait Collection<Element>: Sequence<Element> {
  get .count:I64
  let .at(i:I64):Element?
}
```

A `Collection` gives the element at any place without a walk: `c.at(0)` is the
first, `c.at(-1)` the last, and it is `nil` where there is none. Arrays,
`Bytes`, maps, sets, ranges, their strides and the bits of an integer are
Collections; `Text`, `Iterator`, `Lazy`, `JSON` and `SION` are not. Its places
are `c.indices`, the `Range<Int64>` `0 ..< c.count`.

A name in the past tense gives a new value; the same name in the present
tense, a command, changes what it is asked of, in place, and is called only
on a `var`. A command gives nothing, but for `pop`, `shift` and `pick`, which
give the element they take out, and a new value that is not used is an error,
as is one that `filter`, `prefix`, `zip`, `joined` or `splitted` gives, or
`union` and the like of a set.
`map`, `filter`, `flatMap`, `zip` and `prefix` give a new value
too. Arrays, `Bytes` and `Text` have functions of their own, and a sequence
of `Equatable`, of `Joinable` or of `Comparable` elements more, from extensions of
`Sequence` with [bounds](#traits):

| Function                | Of                 | Result      | Is                                         |
| ----------------------- | ------------------ | ----------- | ------------------------------------------ |
| `s.reverse()` `s.sort(by: f)` | `[T]`         |             | the same as `reversed` and `sorted`, in place |
| `s.slice(a, b)`         | `[T]`, `Text`      |             | leaves only the elements `sliced` gives, in place |
| `xs.pick(using: r)`     | `[T]`, a set, a map | `T?`       | takes the element that `picked` gives out  |
| `s.trim()` `s.escape()` | `Bytes`, `Text`    |             | the same as `trimmed` and `escaped`, in place; for the rest of a Text's see [Text.md](Text.md#changing-in-place) |
| `s.sorted()`            | `Sequence<T>`, `T:Comparable` | `[T]`       | the elements from the least up: `sorted(by: { $0 < $1 })` |
| `s.sort()`              | `[T]`, `T:Comparable` |          | the same, in place                         |
| `s.min` `s.max`         | `Sequence<T>`, `T:Comparable` | `T?` | the first of the least or the greatest elements; `nil` if there are none |
| `s.splitted(separator: sep)` | `Bytes`, `Text`    | `[Bytes]`, `[Text]` | the pieces between each `sep`, one more than there are separators |
| `xs.splitted(separator: x)` | `Sequence<T>`, `T:Equatable` | `[[T]]` | the pieces between each element equal to `x` |
| `parts.joined(separator: sep)` | `Sequence<T>`, `T:Joinable` | `T` | `parts` one after another, `sep` between each two; nothing, if it is left out and the parts are `Bytes`, `Text`s or arrays |
| `xs.splice(start, n, items...)` | `[T]`      |             | takes `n` elements from `start` out and puts `items` in their place, in place; traps as `xs.sliced(start, start + n)` does |
| `xs.unshift(items...)`  | `[T]`              |             | puts `items` before the first element, in place |
| `xs.indexOf(x)` `xs.lastIndexOf(x)` | `Collection<T>`, `T:Equatable` | `Int64?` | the index of the first or the last element equal to `x`; `nil` if none is |
| `xs.includes(x)`        | `Sequence<T>`, `T:Equatable` | `Bool`    | whether an element is equal to `x`         |
| `xs.find(f)` `xs.findLast(f)` | `Sequence<T>`, `Collection<T>` | `T?`        | the first or the last element of which `f` is true; `nil` if there is none |
| `xs.findIndex(f)` `xs.findLastIndex(f)` | `Collection<T>` | `Int64?` | the index of that element                  |

`s.sorted(by: f)` is the function `sortedBy` and `s.sort(by: f)` is
`sortBy`, which are of any sequence and any array. The name `by` may be left
out: `s.sorted { ... }`, `s.sorted(f)`, and `sort`, `min` and `max` with one
argument, are the same, unless the type has a function of that name that
takes something else.

```ts
trait Joinable { let .between(parts:[Self]):Self }
```

`sep.between(parts)` is what `parts.joined(separator: sep)` gives.
`Bytes`, `Text` and every array are `Joinable`.

```ts
struct Lazy<Element> { .walk:():Iterator<Element> }
```

A `Lazy<Element>` is a `Sequence<Element>` whose `iterator()` calls
`walk`. It has functions of its own, which are found before those of the
trait:

| Function         | Type of the argument | Result          | Is                                        |
| ---------------- | -------------------- | --------------- | ----------------------------------------- |
| `l.map(f)`       | `(Element):U`        | `Lazy<U>`       | `f` of each element                       |
| `l.filter(keep)` | `(Element):Bool`     | `Lazy<Element>` | the elements `keep` is `true` of          |
| `l.prefix(n)`    | `Int64`              | `Lazy<Element>` | the first `n` elements                    |
| `l.prefix(while: keep)` | `(Element):Bool` | `Lazy<Element>` | the elements before the first `false`  |
| `l.chunks(size: n)` | `Int64`           | `Lazy<[Element]>` | the elements `n` at a time, and what is left |
| `l.sliced(a, b)` `l[r]` | `Int64`s, a `Range<Int64>` | `Lazy<Element>` | the elements at those places; it traps when one asked for is not there |
| `l.zip(other)`   | `S`, `S:Sequence<U>` | `Lazy<(Element, U)>` | each element with one of `other`     |
| `l.enumerated()` |                      | `Lazy<(offset:I64, element:Element)>` | each element with its place |
| `l.lazy`         | a property           | `Lazy<Element>` | `l`                                       |

None of them walks anything. A walk over the result walks what it was
made from, calling `f` or `keep` for each element as it comes to it, and
after `n` elements `prefix` asks for no more. Nothing is remembered from
one walk to the next. `reduce`, `flatMap`, `toArray` and `for` are those of
every sequence, and walk it.

### Texts

```ts
struct Text { ._bytes:Bytes }
typealias String = Text
struct Grapheme { ._bytes:Bytes }
struct CodePoints { ._bytes:Bytes }
```

`String` is `Text` by another name: either is written wherever a type
is, and a message of the compiler's names the type `Text`.

A `Text` is text as a sequence of graphemes. It holds UTF-8 that is
well formed, always, and is not changed once made; `_bytes` is not for a
program to touch, and `s.bytes`, `c.bytes` and `s.codePoints.bytes` are
copies of it. A `Grapheme` is one extended grapheme cluster of
Unicode Standard Annex #29, by the properties of Unicode 18.0.

A literal is read by the compiler written in tsugi, and not by stage0,
where `"` and a backtick are errors:

| Written       | Is                                                        |
| ------------- | --------------------------------------------------------- |
| `"..."`       | a Text on one line                                        |
| `"""..."""` | one that may hold line ends, each the code point 10; a `\` before a line end removes it |
| `` `...` ``   | a template, which may hold line ends, and `${e}` for any expression `e` |

- Between the quotes, UTF-8 stands for itself, except `\`, the quote
  that would end the literal, a control character, and in a template a
  `${`. The escapes are `\n`, `\t`, `\r`, `\0`, `\\`, `\"`, `\'`,
  `` \` ``, `\$`, and `\u{H}` with one to six hex digits for the code
  point of that number, which must not be a surrogate nor past 10FFFF.
  There is no `\x`.
- A template is the Text of its pieces with `e.toText()` for each
  `${e}` between them, so every `e` is `Textable`. Inside `${...}`
  braces pair up, and the `}` that has no `{` ends it.

| Function                         | Result       | Is                                              |
| -------------------------------- | ------------ | ----------------------------------------------- |
| `Text(x)`                        | `Text`       | of a `Textable` `x`, `x.toText()`, which traps for Bytes past ASCII; of a `Sequence<Grapheme>`, the graphemes joined |
| `Text::fromUTF8(utf8)`           | `Text?`      | the Text of those Bytes, `nil` unless they are well-formed UTF-8 |
| `Text::fromCodePoints(u, v, ...)` | `Text?`     | of any number of `U32`, or of one `Sequence<U32>`; `nil` if one is a surrogate or past 0x10FFFF |
| `s.count`                        | `Int64`      | how many graphemes; counted once                |
| `s.isEmpty`                      | `Bool`       | whether it has none                             |
| `s.codePoints`                   | `CodePoints` | a `Sequence<U32>` of its code points, with a `count`, and `bytes`, a copy of its UTF-8 |
| `s.bytes`                        | `Bytes`      | a copy of its UTF-8                             |
| `s.escaped()`                     | `Text`       | `s` as a literal writes it, in printable ASCII: `\n` `\t` `\r` `\0` `\\` `\'` `\"`, and `\u{XXXX}` or `\u{XXXXXX}` in lower-case hex for other control characters and code points past U+007E |
| `s.unescaped()`                   | `Text?`      | the Text a literal with `s` between its quotes is; `nil` for a `\` that begins no escape |
| `s.encodeURIComponent()`         | `Text`       | as JavaScript's: letters, digits and `-_.!~*'()` as they are, other bytes of the UTF-8 `%` and two upper-case hex digits |
| `s.decodeURIComponent()`         | `Text?`      | as JavaScript's: each `%` and two hex digits the byte they are; `nil` if a `%` lacks them or the bytes are not UTF-8 |
| `s.concat(t)`, `s ++ t`          | `Text`       | `s` and then `t`                                |
| `s.startsWith(t)` `s.endsWith(t)` `s.includes(t)` | `Bool` | whether the Text `t` is at the start of `s`, at the end, or anywhere, as whole graphemes |
| `s.indexOf(t, from: n)` `s.lastIndexOf(t)` | `Int64?` | the place of the first `t` in `s`, at `n` or later if it is given, and of the last; `nil` if there is none |
| `s.splitted(separator: t)`       | `[Text]`     | the pieces of `s` between each `t`, as whole graphemes |
| `s[n]`                           | `Grapheme`   | the grapheme at place `n`, an `Int64`; counted from the end if it is below zero; traps unless `-s.count <= n < s.count` |
| `s[r]`                           | `Text`       | with `r` a `Range<Int64>`, the graphemes at its places; traps unless `0 <= a <= b <= s.count` for `a ..< b`. `s[a...]`, `s[...b]` and `s[..<b]`, and a `b` below zero, are as for an array |
| `c.codePoints` `c.bytes`         | as above     | of a `Grapheme`                                 |
| `c.string`                       | `Text`       | the Text of the one `Grapheme`                  |
| `Grapheme("é")`                  | `Grapheme`   | the one that the literal is                     |

- `Text` is a `Sequence<Grapheme>`, and with `Grapheme` is
  `Equatable`, `Comparable`, `Hashable` and `Textable`. Equality and
  order are those of the UTF-8 bytes, which is the order of the code
  points; nothing is normalized. `toText()` is the Text itself.
- A `Text` literal of one grapheme is a `Grapheme` where one is wanted, and a
  pattern for one; of any other length it is an error there. A `Grapheme`
  where a `Text` is wanted, or beside a `Text` in `==`, `<` and the like or in
  the sides of an `if` or a `match`, is `c.string`. So it is as an argument of
  a type parameter, if the trait asked of it is one of `Text` and not of
  `Grapheme`, and where a number is read: `I64(c)`. `c ++ t` is a `Text`, and
  so is a sequence of graphemes `joined`.
- `a ++ b` on a value of any type that has a function `concat` is
  `a.concat(b)`.
- A place is counted in graphemes from zero, and found by walking from the
  place last asked for, or from the start if that is past it. `s[n]` and
  `s[r]` are not assigned to.

### Ranges

```ts
struct Range<I> { .lowerBound:I, .upperBound:I, .closed:Bool }
```

`a ..< b` is `Range(a, b, false)` and `a ... b` is `Range(a, b, true)`,
where `a` and `b` are of one integer type: that of the `Range` the
expression is wanted as, or else that of the end that is not a literal,
or else `Int64`. They may be `Byte`s, `Grapheme`s or floats of one type as well;
those of the last two are not walked. Anything else at an end is an error. The
operators bind tighter than comparisons and looser than `+`, and do not chain.

A range may be written with one end. With `I` the type of the end that
is written:

| Written   | Is                         |
| --------- | -------------------------- |
| `a...`    | `Range(a, I::max, true)`   |
| `...b`    | `Range(I::min, b, true)`   |
| `..<b`    | `Range(I::min, b, false)`  |

Of floats, `I::infinity` is there in place of `I::max` and `-I::infinity` in
place of `I::min`.

`a...` is that where what follows `...` is `)`, `]`, `}`, `,`, `;`, `{`,
the end of a template's `${`, or a new line; anywhere else `...` goes on
to the other end. There is no `a..<`.

| Function         | Result    | Is                                              |
| ---------------- | --------- | ----------------------------------------------- |
| `r.isEmpty`      | `Bool`    | `b <= a` for `a ..< b`, and `b < a` for `a ... b` |
| `r.count`        | `Int64`   | how many integers are in it; 0 if it is empty, and `Int64::max` if there are more than that |
| `r.has(x)`       | `Bool`    | whether `x` is one of them; so `r.includes(x)`  |

- `r.count` and `Sequence<I>` are of a `Range<I>` where `I` is
  `Strideable`: an integer type or `Byte`. The elements are those from
  `a` up, each `x.advanced(by: 1)` of the one before; none past the last
  is worked out.
- A range of floats has every float between its ends, by `<` and `<=`: a `nan`
  is in none, and one with a `nan` for an end is empty. It is no `Sequence`.
- A range is of integers, of floats, of Bytes or of Graphemes. An end written as
  a `Bytes` literal makes it a `Range<Byte>`, and each end is then a `Byte`:
  `'a'...'z'`, `s[0]..<'z'`, `'x'...`. One written as a `Text` literal makes
  it a `Range<Grapheme>`, `"a"..."z"`, which has both of its ends, and has
  every `Grapheme` ordered between them. It is no `Sequence`.
- `r.stride(by: n)`, with `n` an `Int64`, is a `Stride<I>`:
  `struct Stride<I> { .range:Range<I>, .step:Int64 }`, a `Sequence<I>`
  with a `count` and an `isEmpty`. Its elements are the first integer of
  `r` and each `x.advanced(by: n)` after it that is in `r`, if `n` is
  more than zero; if less, the last integer of `r` and each after it
  likewise, going down. It traps if `n` is zero. A `Stride` is
  `Textable` where `I` is, as `(a..<b).stride(by: n)`.
- A `Range<I>` is `Equatable` where `I` is: equal are two with equal
  bounds and the same `closed`. It is `Hashable` and `Textable` where `I`
  is, as
  `a..<b` or `a...b`.
- `x[r]` on `Bytes` or an array, with `r` a `Range<Int64>`, is a
  [slice](#built-in-functions). `x[r] = ys` puts the elements of `ys`, of the
  type of `x` and of any number, in the place of those of the slice, as
  `x.splice` does, and `x[r] ++= ys` puts them after it. It traps where `x[r]`
  does. A slice is not changed in any other way: `x[r].sort()` is an error.
- A type of one's own is given both by a [subscript](#subscripts) of a
  `Range<I64>`.

### Sets

```ts
struct Set<T> { ... }
```

`[T:]`, which is `Set<T>`, holds values of `T`, which must be `Hashable`,
each at most once, in the order they were first put in.

| Written              | Result    | Does                                              |
| -------------------- | --------- | ------------------------------------------------- |
| `[a:, b:]`, `Set(a, b)` | `[T:]` | a new set of those values                         |
| `[...xs:]`, `Set(...xs)` | `[T:]` | a new set of the elements of the sequence `xs`   |
| `[:]`, `Set<T>()`    | `[T:]`    | a new empty set; for `[:]` the context must say so |
| `s.count`            | `Int64`   | the number of elements                            |
| `s.has(x)`           | `Bool`    | whether `x` is an element; also `s.includes(x)`   |
| `s.push(x)`          |           | puts `x` in, if it is not there; several too      |
| `s.insert(x)`        |           | the same as `s.push(x)`                           |
| `s.remove(x)`        |           | takes `x` out, if it is there                     |
| `s.pushed(xs...)`    | `[T:]`    | a new set with `xs` in; also `s.inserted(xs...)`  |
| `s.removed(x)`       | `[T:]`    | a new set without `x`                             |
| `s.pick()`           | `T?`      | takes one out, chosen at random, and gives it     |
| `s.union(t)`, `s \| t`, `s + t` | `[T:]` | a new set of the elements of either |
| `s.intersection(t)`, `s & t` | `[T:]` | a new set of the elements of both          |
| `s.difference(t)`, `s - t` | `[T:]` | a new set of the elements of `s` not in `t` |
| `s.symmetricDifference(t)`, `s ~ t` | `[T:]` | a new set of the elements of one but not both, those of `s` first |
| `s.isSubset(t)`      | `Bool`    | whether `t` has every element of `s`              |
| `s.mapped(v)`        | `[T:V]`   | a new map of each element to `v`; `s.mapped(value: v)` too |
| `s.mapped { f }`     | `[T:V]`   | a new map of each element `x` to `f(x)`, called in order |

`Set(xs)` of an array `xs` is an error, unless the type says that the elements
are arrays: it is `[xs:]`, the set of the one array, or `[...xs:]`.

A set is a value, like an array. `[T:]` is `Equatable`, two sets
being equal when they have the same elements in any order, and
`Textable` when `T` is, as `[a:, b:]`, and `Hashable`, the hash
of its elements in any order, so that there are sets of sets.

`a | b`, `a & b` and `a ~ b`, where `a` is not an `Int64`, are
`a.union(b)`, `a.intersection(b)` and `a.symmetricDifference(b)`, whatever
type `a` has: an error if it has no such function. A set's `plus` and
`minus`, which `a + b` and `a - b` are, are its union and difference.

### Dictionaries

```ts
typealias Map<K, V> = Dict<K, V>
typealias Dictionary<K, V> = Dict<K, V>
typealias Hash<K, V> = Dict<K, V>
```

`Map`, `Dictionary` and `Hash` are `Dict` by other names: its own until
0.3.1, Swift's, and Perl's and Ruby's. Any of them is written wherever a
type is, and a message of the compiler's names the type `[K:V]`.
`Object` is not one.

`[K:V]` is a standard type. Its keys must implement the standard trait
`Hashable`, which refines `Equatable`:

```ts
trait Hashable: Equatable { get .hashValue:I64 }
```

Equal keys must have equal `hashValue`s, which says nothing without
`==`: so a type is `Hashable` only once it is `Equatable`, and a
`K:Hashable` has `==` and can be a key. `Int64`, `Bool`, `Text`, `Bytes`,
`Float64` and `Float32` implement `Hashable`, and `[T]`, `[T:]`, `T?` and
`Range<T>` when `T` does, `[K:V]` when `V` does, a `Result` and a tuple
when its parts do, and so do `()`, `JSON`, `SION`, `RegExp`, `GaussianInt`
and the vectors of integers; `Complex` and the vectors of floats do not.

Two keys are one when their hashes are the same and they are `==`, or
neither is `==` to itself. The hash of a float is its bits, with one for
every NaN: so `0.0` and `-0.0` are two keys, though they are `==`, and
every NaN is one key, though none is `==` to itself. A float key is
written with its sign, `[+0.0:, -0.0:, nan:]`.

| Written            | Type          | Does                                                        |
| ------------------ | ------------- | ----------------------------------------------------------- |
| `[k: v, k: v]`     | `[K:V]`   | a new map; a key written twice keeps its last value         |
| `[...m, k: v]`     | `[K:V]`   | the entries of `m`, and `k: v`; a later value wins          |
| `Dict(...ps)`, `Dict((k, v), (k, v))` | `[K:V]` | a new map of pairs; the last of one key is kept |
| `[:]`              | `[K:V]`   | a new empty map; the context must say which `K` and `V`     |
| `m[k]`             | `V?`   | `.some(v)` if `m` has the key `k`, else `nil`               |
| `m[k] = v`         |               | sets the value of `k`, adding the key if it is new          |
| `m.count`          | `Int64`       | the number of keys                                          |
| `m.has(k)`         | `Bool`        | whether `m` has the key                                     |
| `m.remove(k)`      |               | takes the key out, if it is there                           |
| `m.removed(k)`     | `[K:V]`       | a new map without the key                                   |
| `m.pick()`         | `(key:K, value:V)?` | takes an entry out, chosen at random, and gives it    |
| `m.keys()`         | `[K:]`   | a new set of the keys, in their order                       |
| `m.values()`       | `[V]`    | a new array of the values, in the order of their keys       |
| `m.mapValues(f)`   | `[K:U]`  | a new map of the same keys, each with `f(v)` for its value `v` |
| `m <\| n`, `m \|> n` | `[K:V]` | a new map of the entries of both; a key of both has the value of `n`, or of `m` |
| `m.merged(n, resolver)` | `[K:V]` | the same, where `resolver(k, v, w)` makes the value of a key of both; without one, `m <\| n` |
| `m.merge(n, resolver)` |    | the same, changing `m`                                      |

- A map is a value, like an array: `m[k] = v` and `m.remove(k)` change
  the map of the variable they are written on.
- Keys are kept in the order they were first set. Setting the value of a key
  that is there does not move it; removing it and setting it again does.
- A key that is itself mutable, such as an array, must not be changed while
  it is in a map.
- `[K:V]` implements `Textable` when `K` and `V` do, as `[k: v, k: v]`, and
  `Equatable` when `V` does: two maps are equal if they have the same keys
  with equal values, in any order. It is `Hashable` when `V` is, its
  hash too taking the entries in any order.

| Function          | Result           | Does                                                              |
| ----------------- | ---------------- | ----------------------------------------------------------------- |
| `input()`         | `Bytes`          | reads standard input to its end; what had not been read before    |
| `readLine()`      | `Bytes?`         | the next line of standard input, or `nil` when there is no more   |
| `args()`          | `[Bytes]`        | the command line, without the program's name                      |
| `readFile(path)` | `Result<Bytes, FileError>` | the whole file at `path`, or why it cannot be read |
| `writeFile(path, data)` | `Result<(), FileError>` | makes the file at `path` hold exactly `data`, creating or replacing it, or says why it cannot |
| `makeDirectory(path)` | `Result<(), FileError>` | makes the directory at `path`, and those it is to be in that are not there; one that is there is left as it is |
| `readDirectory(path)` | `Result<[Bytes], FileError>` | the names of what the directory at `path` has in it, sorted, without `.` and `..` |
| `removeFile(path)` | `Result<(), FileError>` | removes the file at `path`, or the symbolic link; of a directory it is `.err(.isDirectory)` |
| `removeDirectory(path)` | `Result<(), FileError>` | removes the directory at `path`, if nothing is in it |
| `fileInfo(path)` | `Result<FileInfo, FileError>` | what is at `path`, links followed: its `isFile`, `isDirectory`, `count` of bytes, 0 but for a file, and `modified`, a `Date` |
| `File::open(path, writing: false)` | `Result<File, FileError>` | opens the file at `path`, to be read, and written too if `writing` is `true` |
| `File::create(path)` | `Result<File, FileError>` | makes the file at `path` empty, creating or replacing it, and opens it to be written and read |
| `print(x)`        | nothing          | writes `x.toText()` to standard output                            |
| `say(x)`          | nothing          | as `print(x)`, with a newline after it                            |
| `warn(x)`         | nothing          | as `say(x)`, to standard error, after where it is called          |
| `eprint(x)`       | nothing          | as `print(x)`, to standard error                                  |

- `input()` returns when input ends, so a second call gives empty `Bytes`.
- `readLine()` returns as soon as a line has come. The line is without its
  newline and without a carriage return before that, as the lines of
  `text.lines()` are; the last line need not end in a newline. The two can
  be mixed: `input()` gives what `readLine()` has not yet given.
- A WASI program has no directory of its own: the host opens some for it,
  each under a name, as `wasmtime run --dir . --dir .. --dir /tmp` opens
  three. A path belongs to the directory whose name it begins with, the
  longest such name if there are several, and is looked up there by the
  rest of it. `.` is the directory of every path that does not begin with
  `/`, so `--dir .` is enough for `notes.txt` and `sub/../notes.txt`;
  `../notes.txt` wants `--dir ..` and `/etc/hosts` wants `--dir /` or
  `--dir /etc`. A path that belongs to none cannot be opened. `tsugi run` opens
  the current directory, each of those it is in, and `/`. Under stage0's
  own `run` every path means what it would to the shell.
- A `path`, and the `data` that `writeFile` and `f.write` take, is a `Text` or
  `Bytes`. A `Text` is its UTF-8.
- A `FileError` is the reason a file could not be read or written:

  | Value         | Prints as                   | When                                             |
  | ------------- | --------------------------- | ------------------------------------------------ |
  | `.notFound`    | `no such file or directory` | there is no such file, or no such directory to hold it |
  | `.denied`      | `permission denied`         | the program may not: by the file's permissions, because the file system is read only, or because the path is in no directory the host opened |
  | `.isDirectory` | `is a directory`            | the path is that of a directory                  |
  | `.noSpace`     | `no space left`             | there is no room for the data, or a quota or size limit would be passed |
  | `.other(n)`    | `error n`                   | anything else; `n` is WASI's number for the error |

  It implements `Equatable` and `Textable`, so
  `readFile(path) == .err(.notFound)` and `say(why)` work, and `match`
  tells the reasons apart.
- A [`File`](File.md) is an open file, which may be larger than what fits in
  memory. `f.count` is the size it has now, an `Int64`. `f.read(at: i,
  count: n)` is a `Result<Bytes, FileError>` of the `n` bytes from `i`, or of fewer,
  down to none, if the file ends before that; `i` is 0 and `n` all the rest if
  left out. `f.write(data, at: i)` is a `Result<(), FileError>`, and writes
  after all there is without `at:`; past the end, what is skipped is zeros.
  `f.chunks(size: n)` is a `Lazy<Result<Bytes, FileError>>` of all its bytes in
  order, `n` at a time, or 1 MiB if that is left out, each read when it is asked
  for; the first that fails is the last. `f.lines()` is the same of its lines,
  without their ends, as `s.lines()` has them. `f.close()` lets go of it, a
  second time without effect. A copy of a `File` is the same open file. Its text
  is `File(open)` or `File(closed)`. It traps to use one that is closed, to give
  a place or a count below zero, to ask for chunks of less than one byte, and to
  read more at once than an array may hold.
- A [`Buffer<T>`](Buffer.md) is a block of elements of a `T:Storable`: an
  integer type of a fixed size, `F32`, `F64`, `Byte` or a vector. It is in the
  linear memory, which holds nearly 4 GiB of them in all. `Buffer<T>(n)` has
  `n`, each 0, and traps if there is no room; `Buffer<T>::of(n)` is a
  `Buffer<T>?`. It is a `Collection<T>`. `w[i]`, `w[i] = x`, `w[a ..< b]`, an
  array, and `w[a ..< b] = xs` are as those of an array, but that `w` is no
  variable that they change, that `xs` must have as many elements, and that
  every copy of `w` is the same block. `w.fill(x, part: r)` and
  `w.copy(from: v, part: r, at: i)` work on all of it where `part` is left out,
  and `at` is 0. `w.vector(at: i)` is the vector whose lanes are `T`, an error
  where there is none, and `w.setVector(v, at: i)` puts one there. The text of a
  Buffer is `Buffer(n)`. `w.free()` gives the block back:
  it has no elements from then on, in any copy, and a second time does nothing.
- `f.read(at: i, into: w)` fills a `Buffer` from the place `i` of a `File` and
  is a `Result<I64, FileError>` of how many bytes that was, and
  `f.write(from: w, at: i)` a `Result<(), FileError>`. Both take a `part: r` of
  the elements. The lowest byte of an element comes first.
- Nothing is decoded: input, arguments and files are the bytes they are.
- `print`, `say`, `warn` and `eprint` take one value or several, each
  of them `Textable`: `say(a, b, c)` writes their texts one after
  another with nothing between, and then the newline, so
  `say("x = ", x)` writes `x = 1`. The values are worked out from the
  first to the last. As a value, `xs.map(say)`, each is the function
  of one value.
- `warn` begins with where it is called, as Perl's ends with it: the file
  as the compiler was given it, a module's by its path from there, and
  the line, `door.tsugi line 42: check the fridge door!`. A call through
  a value of `warn` cannot know where it is, and writes its values alone.
  `die(status: n, message: m)` writes `m` so, and then ends the program
  as `exit(n)` does. `m` is `Text` or `Bytes`; `n` is 1 if it is left out,
  and `m` `died`, so `die()` and `die(m)` are as Perl's. The names of its
  arguments may be left out, but not given in another order.
- Nothing is buffered: what `print`, `say`, `warn`, `eprint`, `writeFile`
  and the `write` of a `File` write has been handed to the host when they
  return.
- `exit(n)` ends the program at once. Because it never returns it may stand
  where a value of any type is expected, like `return`. A program that
  reaches its end ends with status 0. The host sees the low bits
  of `n`; 0 to 125 is the range that means the same everywhere. In code
  that a [`World`](#evaluation) runs, it ends only the `eval`.

Unlike the built-in functions these are ordinary functions. They can be
passed as values, and a file that declares a function of the same name
means its own within that file.

### Functions of `Bytes`

`Bytes` is `[Byte]`, and has [what every array has](#built-in-functions) and these
besides. They work on bytes, and those of a `Text` are under [Texts](#texts): nothing
here knows about UTF-8 or about upper and lower case.

| Function                | Result         | Does                                                        |
| ----------------------- | -------------- | ----------------------------------------------------------- |
| `s.startsWith(part)`    | `Bool`         | whether `s` begins with `part`                              |
| `s.endsWith(part)`      | `Bool`         | whether `s` ends with `part`                                |
| `s.includes(part)`      | `Bool`         | whether `part`, Bytes or a `Byte`, is anywhere in `s`       |
| `s.indexOf(part)` `s.lastIndexOf(part)` | `I64?` | the index where `part` first or last appears in `s` |
| `s.indexOf(part, from: i)` | `I64?`      | the same as `indexOf`, looking only at index `i` and after  |
| `s.splitted(separator: sep)` | `[Bytes]` | the pieces of `s` between each `sep`              |
| `s.lines()`             | `[Bytes]`      | the lines of `s`, without their line ends                   |
| `parts.joined(separator: sep)` | `Bytes` | `parts` one after another with `sep` between them     |
| `s.trimmed()`              | `Bytes`        | `s` without the white space at either end                   |
| `s.toBase64(urlsafe: u, padding: p)` | `Bytes` | `s` in base64; `-` and `_` for `+` and `/` if `u`, and padded with `=` if `p`; both `false` if left out |
| `Bytes(base64: s)` `Bytes::fromBase64(s)` | `Bytes?` | the Bytes that `s` is the base64 of, in either alphabet, padded or not; `nil` if it is not base64 |
| `s.toHex(uppercase: u)` | `Bytes` | `s` in hex, two digits to a byte, in upper case if `u`; `false` if left out |
| `Bytes(hex: s)` `Bytes::fromHex(s)` | `Bytes?` | the Bytes that `s` is the hex of, its digits in either case; `nil` if it is not an even number of hex digits |
| `s.toPercent(keep: k)` | `Bytes` | `s` percent-encoded: letters, digits, `-`, `.`, `_`, `~` and the bytes of `k` as they are, every other byte `%` and two hex digits in upper case; `k` is `''` if left out |
| `Bytes(percent: s)` `Bytes::fromPercent(s)` | `Bytes?` | the Bytes that `s` percent-encodes, each `%` and two hex digits the byte they are; `nil` if a `%` lacks its two digits |
| `s.escaped()`            | `Bytes` | `s` as a literal writes it, in printable ASCII: `\n` `\t` `\r` `\0` `\\` `\'` `\"`, and `\xNN` in lower-case hex for every other byte that is not |
| `s.unescaped()`          | `Bytes?` | the Bytes a literal with `s` between its quotes is; `nil` for a `\` that begins no escape |
| `s.toText()` `Text(s)`  | `Text`         | `s`, which must be ASCII: a byte past `~`, 0x7e, traps      |
| `Int64::parse(s)` `Int64::parse(s, radix: r)` | `I64?` | the integer that `s`, a `Text` or `Bytes`, is, in decimal or after `0x`, `0o` or `0b`, or in base `r`; a function of `Int64`, not `Bytes` |
| `U8::parse(s)` and each other integer type | that type, optional | the same, and `nil` too if the integer does not fit the type |
| `F64::parse(s)` `F32::parse(s)` | `F64?`, `F32?` | the float that all of `s` is, `inf` and `nan` too; `nil` if it is none; see [FloatingPoint.md](FloatingPoint.md#or-nil-f64parsetext) |
| `n.bits`                | `Bits<Int64>`, or of the type of `n` | the bits of the integer `n` as a [sequence](#sequences) of `Bool`, the lowest first, with `count`; `n.bits[i]` is read, and set in a `var` `n`; a `BigInt` has it too; see [Integers.md](Integers.md#one-by-one) |
| `n.popcount()` `n.leadingZeros()` `n.trailingZeros()` | `Int64` | how many bits are on, and how many are off above the highest and below the lowest that is; of every integer type of a fixed size |
| `b.flip()`              |         | turns the `Bool` `b` over where it is, a `var`, an element or a field: `n.bits[i].flip()` |
| `n.toText(radix: r, sign: s, prefix: p)` | `Text`         | the integer `n` in base `r`, 2 to 36, 10 if left out; `+` before a positive `n` if `s`, and `0x`, `0o` or `0b` for 16, 8 and 2 if `p`; see [Integers.md](Integers.md#in-other-bases) |
| `n.hex` `n.oct` `n.bin` | `Text`         | `n.toText(radix: 16, sign: true, prefix: true)` and the same of 8 and 2; no sign for an unsigned `n` |
| `x.toText(radix: r, sign: s, prefix: p, expsign: e)` | `Text`         | the float `x` in decimal, as `say` writes it, or with `radix: 16` a hex float; see [FloatingPoint.md](FloatingPoint.md#choosing-the-form-xtotext) |
| `x.toText(decimals: n, sign: s)` | `Text`    | the float `x` with `n` digits after its point; see [FloatingPoint.md](FloatingPoint.md#so-many-decimals-xtotextdecimals-n) |
| `x.hex`                 | `Text`         | the `Float64` `x` as hex float text, `x.toText(radix: 16, sign: true, prefix: true, expsign: true)`; see [FloatingPoint.md](FloatingPoint.md) |
| `x.toBits()`            | `Int64`        | the 64 bits of the `Float64` `x`, read as an integer        |
| `x.toBytes(bigEndian: b)` | `Bytes`      | the bytes of `x`, of any type that a `Buffer` holds, the lowest first, or the highest if `b`, which is `false` if left out |
| `T(bytes: s, at: i, bigEndian: b)` `T::fromBytes(s, at: i, bigEndian: b)` | `T` | the value of such a type `T` that the bytes of `s` from `i` on are, 0 if left out; it traps where they are not all there; see [Bytes.md](Bytes.md#numbers) |
| `x.sqrt()` `x.abs()` `x.ceil()` `x.floor()` `x.trunc()` `x.round()` `x.roundEven()` | as `x` | of a float: the square root, the number without its sign, and the whole number above, below, toward zero and nearest; see [FloatingPoint.md](FloatingPoint.md#math) |
| `x.min(y)` `x.max(y)` `x.copysign(y)` | as `x` | of two floats: the lesser, the greater, and `x` with the sign of `y` |
| `F64::sin(x)` `F32::sin(x)` and so on | as `x` | the functions of JavaScript's `Math`: `sin` `cos` `tan` `asin` `acos` `atan` `atan2` `sinh` `cosh` `tanh` `asinh` `acosh` `atanh` `exp` `expm1` `log` `log1p` `log2` `log10` `pow` `sqrt` `cbrt` `hypot` `abs` `sign` `ceil` `floor` `trunc` `round` `min` `max`, and `random()`; `min(x, y)` and `max(x, y)` are of anything `Comparable`; see [FloatingPoint.md](FloatingPoint.md#the-functions-of-math) |
| `sin(x)` `pow(x, y)` and so on | as `x` | the same at the top, for either float type; `abs(x)` for any number |
| `max(a, b, c...)` `min(a, b, c...)` | as `a` | the greatest and the least of two values or more of one `Comparable` type, or of what is spread, `max(...xs)`, which traps if that is none |
| `x.sign`                | `Int64`        | 1 or -1 for the `Float64` `x`, and 0 for `nan`; no `()`     |
| `x.exponent` `x.significand` | `Int64` | the integers with `x == sign * significand * 2^exponent`, the significand odd; see [FloatingPoint.md](FloatingPoint.md) |
| `x.isZero` `x.isFinite` `x.isInfinite` `x.isNaN` `x.isSignalingNaN` `x.isNormal` `x.isSubnormal` `x.isCanonical` | `Bool` | what kind of number the float `x` is, as Swift's; no `()`; see [FloatingPoint.md](FloatingPoint.md#what-kind-of-number-xisnan) |
| `x.floatingPointClass` | `FloatingPointClassification` | the same as one of ten: `.quietNaN`, `.negativeZero` and so on |
| `x.magnitude` `x.binade` `x.ulp` `x.nextUp` `x.nextDown` | as `x` | the float without its sign, its power of two, its step to the next, and the next above and below |
| `x.exponentBitPattern` `x.significandBitPattern` `x.significandWidth` | `Int64` | the bits of its exponent and its significand, and how many of the latter count |
| `F64::zero` `F64::nan` `F64::infinity` | `Float64` | positive zero, not a number, and what lies above every number |
| `F64::pi` `F64::e` `F64::ln2` `F64::ln10` `F64::log2e` `F64::log10e` `F64::sqrt2` `F64::sqrt1_2` | `Float64` | the constants of JavaScript's `Math`; see [FloatingPoint.md](FloatingPoint.md) |
| the same of `F32`       | as `F64` | `x.hex`, `x.toBits()` (32 bits), `x.sign`, `x.exponent`, `x.significand`, and `F32::zero` to `F32::sqrt1_2`; see [FloatingPoint.md](FloatingPoint.md#float32) |

- An empty `part` is at the start, at the end, and found wherever the search
  begins. A negative `i` counts as 0.
- `splitted` always gives one more piece than there are separators, so
  pieces may be empty: `',a,'.splitted(',')` is three pieces, and
  `''.splitted(',')` is one. Separators are taken left to right and do not
  overlap. An empty `sep` separates nothing: the result is `[s]`.
- `lines` ends a line at each `\n` and also drops a `\r` just before it. A
  last line need not end in `\n`, and text that does end in one has no empty
  line after it: `'a\nb\n'.lines()` is two lines, and `''.lines()` is none.
- White space for `trim` is the space and bytes 9 to 13 (tab, line feed,
  vertical tab, form feed, carriage return).
- `Int64::parse` wants all of `s` to be an integer: an optional `+` or `-`,
  then decimal digits, or `0x`, `0o` or `0b` and digits of that base.
  Anything else gives `nil`, including white space, an empty `s`, and a
  number outside `Int64`. This is stricter than `F64(s)`, which reads the
  number at the start and ignores the rest; `F64::parse(s)` is as strict.
  `I64(s)` reads what
  `Int64::parse(s)` does and is the integer itself, and traps where that
  gives `nil`. `I8::parse`, `U8::parse` and the other integer types read
  the same, and give `nil` for a number outside the type.

### Regular expressions

`/pattern/switches` is a `RegExp`, and so is `RegExp(source, switches)`
made at run time, which gives a `Result<RegExp, Bytes>`. The pattern is
PCRE's syntax, compiled for a backtracking engine of tsugi's own. A
literal's pattern is checked by the compiler, and a mistake is a compile
error. [RegExp.md](RegExp.md) has the whole syntax.

- `/` begins a literal at the start of an expression, after an operator
  or `(` `[` `{` `,` `:` `=`, and after a keyword other than `self`,
  `true`, `false` and `nil`. After anything else it divides, and after
  the `^` of a link, `r^ / 2`. Nor does it begin one where it is
  [the operator alone](Function.md#an-operator-as-a-function), `(720, /)`:
  before a `)`, or before a `]`, a `,` or the end of a line on which
  there is no other `/`. The literal
  ends at the next `/` not escaped and not inside `[...]`, on the same
  line.
- The switches are `i` `m` `s` `x` `xx` `n` and one of `b` (bytes mode)
  and `u` (Unicode mode, the default). Any other is an error.
- In Unicode mode the unit of matching is a grapheme, a grapheme cluster
  as `Text` counts them: `.` and `\X` match one, a literal matches only
  whole graphemes, and a class tests a grapheme's first code point. In
  bytes mode the unit is a byte.
- `\d`, `\w`, `\s`, `\b` and the POSIX classes are of ASCII, or of
  Unicode after `(*UCP)`; `\p{name}` and `\P{name}` are of Unicode's
  properties: general categories, scripts and Script_Extensions, its
  binary properties, and those with values: Bidi_Class, Line_Break,
  East_Asian_Width, the break properties, Vertical_Orientation, the Indic
  categories, Hangul_Syllable_Type, Canonical_Combining_Class,
  Decomposition_Type, the quick checks of normalization, Joining_Type,
  Joining_Group, Bidi_Paired_Bracket_Type, Numeric_Type, Numeric_Value
  (`\p{nv=1/2}`, compared as a number), Block and Age.
- With `i` case is ignored by Unicode's full case folding, so a unit of
  the text and the pattern may differ in length (`ß` and `ss`); classes
  take in what folds alike, escapes do not. In bytes mode `i` is of ASCII.
- `(?R)`, `(?1)`, `(?&name)` and `\g<1>` call the pattern or a group, and
  `(?(1)yes|no)` and its kin choose by a condition: whether a group has
  matched, whether a call is under way, an assertion, or `DEFINE`.
- `(?^)` turns the switches off, `(?J)` lets groups share a name, `(?xx)`
  passes over spaces in a class, `(?r)` keeps ASCII and what is past it
  from matching each other in any case, and `(?aD)`, `(?aS)`, `(?aW)`,
  `(?aP)` and `(?aT)` make the escapes and classes of `(*UCP)` ASCII
  again. A lookbehind may be of more than one length, up to 255.
  `(?[...])` makes a class of others with `!`, `&`, `|`, `-` and `^`;
  `(*scs:(1)x)` matches `x` in what group 1 matched; `(?1(2))` is a call
  that keeps what group 2 matches in it. `(*CASELESS_RESTRICT)` and
  `(*TURKISH_CASING)` change how case folds, and with `i`, `\p{Lu}`,
  `\p{Ll}` and `\p{Lt}` are `\p{LC}`. The syntax is that of PCRE2 10.49.
- `(?|...)` numbers the groups of each choice alike. The verbs
  `(*FAIL)`, `(*ACCEPT)`, `(*COMMIT)`, `(*PRUNE)`, `(*SKIP)`, `(*THEN)`
  and `(*MARK:name)` steer the backtracking, as PCRE2's do. `(*sr:x)`
  matches `x` if it is of one script. A pattern may begin with settings
  such as `(*UCP)`, `(*NOTEMPTY)`, `(*CRLF)` and `(*LIMIT_MATCH=n)`.
- `(?C1)` and `(?C"text")` are callouts: `re.callout(f)` is `re` calling
  `f` with a `Callout` at each, and what `f` gives back says whether the
  match goes on, fails there, or the search ends.
- A search that goes back more than 10,000,000 times, or the limit
  `(*LIMIT_MATCH=n)` sets, traps.
- What a grapheme is, its properties and its folding are of Unicode
  18.0.
- The functions are `re.test(s)`, `re.exec(s)`, `re.matchAll(s)`,
  `re.replace(s, with: t)`, `re.replaceAll(s, with: t)`,
  `re.replaceWith(s, f)`, `re.replaceAllWith(s, f)`, `re.splitted(s)` and
  `re.callout(f)`, where `s` is a `Text` or `Bytes` and the text that
  comes back is of its type. A `Match<T>` has `.text`, `.index`, `.range`,
  `.captures`, `.named`, `.mark` and `.input`, its places counted in
  units; `m[1]` is `m.captures[1]`, and `m["year"]` `m.named["year"]`.
- By the Text, `s.replaced(re, with: t)` and `s.replacedAll(re, with: t)` are
  the first two, and `s.replace` and `s.replaceAll` give a `var` that; with a
  function for `t` they are `s.replacedWith(re, f)`, `s.replacedAllWith(re, f)`,
  `s.replaceWith` and `s.replaceAllWith`, which may be written so too;
  `s.splitted(re)` is `re.splitted(s)`. A `Text` may stand for `re`: it is
  found as whole graphemes, an empty one nowhere, and `t` takes its place as
  it is, with no `$` read.

### JSON and SION

- `JSON` is a union of `nil`, `.bool(Bool)`, `.number(F64)`,
  `.text(Text)`, `.array([JSON])`, `.dict([Text:JSON])` and
  `.error(JSONError)`. `SION` is one of `nil`, `.bool(Bool)`,
  `.int(I64)`, `.float(F64)`, `.date(Date)`, `.text(Text)`,
  `.data(Bytes)`, `.ext(Bytes)`, `.array([SION])`,
  `.dict([SION:SION])` and `.error(SIONError)`. Both are
  `Equatable`, `Hashable` and `Textable`. Their names until 0.3.1 are
  [aliases](#choice-aliases) of the same choices: `.string` of `.text`
  in both, `.object` of a JSON's `.dict` and `.dictionary` of a SION's.
- `JSON::parse(text)`, `JSON(string: text)`, `JSON(text: text)` and
  `JSON::fromString(text)` read a `Text` or `Bytes`;
  `JSON::stringify(json, space: n)`, `json.toText()` and
  `json.toText(space: n)` write a `Text`. `SION` has the same seven.
- Both read [JSON5](https://json5.org/) as well: comments, a comma
  after the last value, keys without quotes, strings in `'`, and
  numbers such as `+1`, `.5`, `0x1F`, `Infinity` and `NaN`;
  `JSON::parse(text, strict: true)` reads JSON alone, and says that
  those are syntax errors. A `SION`
  reads JSON's objects as dictionaries, and `null` as `nil`. What is
  written is strict JSON, or SION.
- Reading does not fail. Text that is neither is
  `.error(.syntax(why))`, where `why` begins with the number of the byte
  it stopped at.
- `value[i]` with an `Int64` and `value[key]` with a `Text`, and for a
  `SION` with a `SION`, are [subscripts](#subscripts) with a `set`.
  Reading what is not there gives `.error(.indexOutOfRange(i))`,
  `.error(.keyNonexistent(key))` or `.error(.notSubscriptable(kind))`,
  and reading an `.error` gives it back. Assigning makes an array or an
  object of `nil` and of such an `.error`, fills an array with `nil` up
  to `i`, and leaves a value of another kind as it is.
- `.bool`, `.number`, `.text`, `.array`, `.dict` and `.error`, and a
  `SION`'s `.int`, `.float`, `.date`, `.data` and `.ext`, are the value
  as an optional; `json.int` is the number if it is whole. `.text` is the
  `Text` of a `.text`, while `.toText()` writes the value; `.string`,
  `json.object` and `sion.dictionary` are `.text` and `.dict` by their
  old names.
  `.isNil`, `.kind`, `.count` and `.removed(key)` are for both.
- `+`, `-`, `*`, `/`, `%` and `**`, and `-` and `+` before a value, of
  numbers: of two `.int`s of a `SION` as of two `Int64`s, but in floats
  where those would trap, and of any other kind
  `.error(.notArithmetic(kind))`, with an `.error` handed on. A number
  beside one is made one, by `fromReal`: `sion + 1`, `json * x`.
- `sion.toJSON()`, `JSON(sion: sion)`, `json.toSION()` and
  `SION(json: json)` go between the two, and `response.toJSON()` reads the
  body of what `fetch` answered.
- `sion.toMsgPack()` and `sion.toCBOR()` are a `SION` as `Bytes` in
  MessagePack and in CBOR, and `SION(msgPack: bytes)` and
  `SION(cbor: bytes)` read them, with an `.error` for bytes that are
  neither. An item that a `SION` has no kind for, an ext, a tag, an
  integer beyond an `Int64`, is an `.ext` of its bytes, written back as
  they are.
- `sion.toProtobuf()` is a dictionary as a message of Protocol Buffers,
  with no schema: its keys are the numbers of the fields, an array is
  its field repeated, and a dictionary in it a message in it.
  `SION(protobuf: bytes)` reads one back: a varint is an `.int`, 32 or
  64 bits a `.float`, and what has a length a `.text` where it is
  text, else a message where it is one, else `.data`; a field that
  comes again makes an `.array`.
- `sion.sorted()` and `json.sorted()` are the value with the keys of
  every dictionary, or object, in it in the order of `<`, and
  `sorted(by: { k0, k1 in ... })` in the order that the function says:
  what writes the value then writes them so. A `SION` is `Comparable`:
  by kind, `nil`, truths, numbers, dates, strings, data, exts, arrays
  and dictionaries, and by value within a kind.
- A `JSON` and a `SION` are each a `Sequence` of `(key, value)`: of an
  array the places of its items, as a `.number` or an `.int`, with the
  items, of an object or a dictionary its keys with their values, and
  of any other kind nothing. `for (key, value) in sion` walks one level.
- What is written out where a `JSON` or a `SION` is wanted is one:
  `let j:JSON = ["a": [1, true, nil]]`. A number is a `.number`, or in a
  `SION` an `.int` or a `.float`; `true` and `false` a `.bool`; a `Text`
  a `.text`; `[a, b]` an `.array` and `[key: value]` a `.dict`, of
  what is made of their items in turn; and in a
  `SION`, `'bytes'` is a `.data`.
- `sion.walk(visit, collect)` walks it to the bottom and makes one
  value of any type: `visit` of what is no array and no dictionary, and
  `collect` of each of those after the values in it, with itself, its
  keys each with what was made of its value, and its depth.
  `sion.walked(visit:, collect:)` makes a `SION` the same way, and a
  function left out leaves a value as it is, or rebuilds, as
  `node.rebuilt(pairs)` does. A `JSON` has the same four, `isIterable`
  among them.
- `sion.toYAML()`, `sion.toXML()` and `sion.toTOML()` are a `SION` as a
  `Text` in YAML, as a property list in XML, and in TOML, and
  `SION(yaml: text)`, `SION(xml: text)` and `SION(toml: text)` read
  them, with an `.error` for text that is none. `toPropertyList()` and
  `SION(propertyList: text)` are the XML two by another name. YAML
  keeps every kind; the other two leave out an entry that is `nil`,
  write a key that is no string as its text, and TOML is of a
  dictionary only.
- Each is on a page of its own: [JSON.md](JSON.md), [SION.md](SION.md).

### Date

- `struct Date { .epoch:F64 }` is a moment, the seconds since the start
  of 1970 in UTC. It is `Equatable`, `Comparable`, `Hashable` and
  `Textable`.
- `Date(epoch: x)`; `Date(year: y, month: m, day: d, hour: h, minute: n,
  second: s, nanosecond: f)`, which is `Date::fromYear`, every name
  after the first with a value if it is not given, and what is past its
  range carried; `Date::parse(text)` and `Date(string: text)`, a `Date?`
  from ISO 8601; and `Date::now()`, from the clock of the machine.
- `.year`, `.month`, `.day`, `.hour`, `.minute`, `.second`,
  `.nanosecond`, `.weekday`, 0 for Sunday, `.dayOfYear`, and ISO 8601's
  `.dayOfWeek`, 1 for Monday, `.weekOfYear` and `.yearOfWeek` are each
  an `Int64`, by
  the Gregorian calendar in UTC, with no leap seconds.
- `date + duration` and `date - duration` are dates, `a.since(b)` is the
  `Duration` between, and `date.toText()` and `date.toISOString()` are
  `2026-12-11T09:30:00Z`, with what is past the second after a point.
- `struct Duration { .seconds:F64 }` is a length of time, below zero for
  one that goes back, and is `Equatable`, `Comparable`, `Hashable` and
  `Textable`. `Duration(seconds: x)`; `Duration(days: d, hours: h,
  minutes: m, seconds: s)`, `Duration(hours: h, ...)` and
  `Duration(minutes: m, ...)`, which are `Duration::fromDays`,
  `::fromHours` and `::fromMinutes`, with whole days, hours and minutes;
  and `Duration::parse(text)` and `Duration(string: text)`, a
  `Duration?` from ISO 8601.
- `.minutes`, `.hours` and `.days` are all of it in that unit, a
  `Float64`. `a + b`, `a - b`, `-a`, `d * x` and `d / x`, with `x` a
  `Float64`, and `d.abs()` are durations. `d.toText()` is `PT1H30M`.
- `d.parts` is a `DurationParts`, a struct of `.days`, `.hours`,
  `.minutes`, `.seconds` and `.nanoseconds`, each an `Int64`: the whole
  days and what is left over of each smaller unit, all below zero in a
  duration that goes back. `Duration(parts: p)` is what they are
  together.
- `sleep(time)` takes a `Duration` or a `Float64` of seconds: each is
  of the trait `Elapsing`.
- Each is on a page of its own: [Date.md](Date.md),
  [Duration.md](Duration.md).

### Evaluation

`World()` is a program apart, which starts with the standard library
alone. `w.eval(source)`, with `source` a `Text`, parses it as more of
that program, checks it against what the World already has, and runs its
statements and the initializers of its variables in order, in an
interpreter. It gives a `Result<Value, Text>`. [World.md](World.md) has
the details.

- The answer is `.ok` of the value of the last statement, if the source
  ends in one, of any type, else `.ok(.unit)`. A `Value` is one of `.int`
  (every integer type), `.uint` (a `U64` past the greatest `I64`), `.float`,
  `.float32`, `.bool`, `.bytes`, `.string`, `.unit`, `.array`,
  `.map(keys:, values:)`, `.set`,
  `.record(of:, fields:, names:)` (structs and tuples), `.choice(of:,
  name:, fields:, names:)` and `.function`; it is `Textable` and
  `Equatable`. `names` are the labels of the fields, where they have
  them, and a value is written with them: `Point(x: 1, y: 2)`.
- What the source declares stays for the next `eval` of the same World,
  and may not be declared again. A World does not see the program's own
  declarations, nor another World's.
- A compile error is `.err` of `line:column: message`, and leaves nothing
  of the source behind. A trap, and having more than 100,000 calls under
  way at once, is `.err` of the trap's message after the line and column
  of what trapped, or of the call that led into the standard library if
  it trapped there; what ran before it stays done. `exit(n)` there ends
  only the `eval`, which is `.err` of `exit(n)`, and so does `die`, after
  it writes its message.
- The interpreter keeps its calls in its own memory, not on the stack, so
  evaluated code recurses as deeply as compiled code.
- `use name` in the source loads `name.tsugi`, and the modules it uses,
  from the current directory, once for each World; a later piece may write
  `name.x` without `use` again. `use name from './path/file.tsugi'` is
  the file there from the current directory, and
  `use { name } from './path/file.tsugi'` gives its `name` bare to that
  piece and those after. An error in a module names its file.
- `global` is a `World` made when the program starts, and `eval(source)`
  is `global.eval(source)`.
- Evaluated code has `World`, `Value`, `eval` and `global` too: its
  `global` is the World it runs in. The evaluating program evaluates for
  it, and up to 50 `eval`s may be under way one inside another.
- A program has `World`, `Value`, `eval` and `global` only when one of its
  files names `World`, `eval` or `global` and does not declare that name
  itself; then the compiler's lexer, parser and checker, the interpreter
  and the source of the standard library come with it.

## Traps

Some mistakes cannot be caught by the compiler and stop the program when they
happen. There is no way to catch a trap, except in code that a
[`World`](#evaluation) runs, where a trap is an `.err`.

A trap writes what was wrong to standard error, after the file and the line
it happened at, as [`die`](#built-in-functions) does, and the program ends with the
status 70:

```text
half.tsugi line 3: division by zero
```

The file is named as the compiler was given it, or for a module as it was
found. What traps inside the standard library is at the line of the program
that called it. Where that is not known, as of a function of the library that
was passed as a value, the message stands alone.

Two things are stopped by the host and not by the program, which then cannot
say where. Calls nested deeper than the host's stack end it with the status
134. `tsugi run` gives a program a stack of 64 MiB, on which a small function
calls itself a million times; a JavaScript engine has its own, for some ten
thousand calls. Either way `tsugi run` says that they `nest too deeply`, under
wasmtime after what wasmtime says. And more memory than there is ends it in the
host's own words: `GC heap out of memory` under wasmtime, with the status 1,
which is also what a program's own `exit(1)` gives, so `tsugi run` cannot tell
the two apart and adds nothing.

| Operation                     | Traps when                                             |
| ----------------------------- | ------------------------------------------------------ |
| `x[i]`, `x[i] = v`            | not `-x.count <= i < x.count`: an `i` below zero counts from the end |
| `x.sliced(a, b)`, `x[a ..< b]`, `x[a ..< b] = ys` | not `0 <= a <= b <= x.count`, with `x.count` added to a `b` below zero |
| `xs.splice(i, n, ys...)`      | not `0 <= i <= i + n <= xs.count`                      |
| `array(n, f)`                 | `n` is negative or [too large](#how-large-an-array-is) |
| `xs.push(x)`, `xs ++ ys`, `xs ++= ys` | there would be [too many](#how-large-an-array-is) |
| `xs.pop()`                     | `xs` is empty                                          |
| `x!`                          | `x` is `nil`                                           |
| `a + b`, `a - b`, `a * b`, `-a`, `x.abs()` on integers | the result does not fit the type |
| `a / b`, `a % b` on integers  | `b` is zero, or `a` is the least of a signed type and `b` is -1 |
| `a &/ b`                      | `b` is zero                                            |
| `I64(x)`, `U8(x)` and the others, `Byte(n)` | the number does not fit the type, or is NaN |
| reading a top-level variable  | its initializer has not run yet and it holds a link |
| a `RegExp` search             | it goes back more than 10,000,000 times, or as many as `(*LIMIT_MATCH=n)` says |
| `T::random(range)`            | the range is empty: see [Random.md](Random.md)         |
| `F64::random(from: a, to: b)` | `a` is not less than `b`, or `b - a` is not finite     |

`&+`, `&-` and `&*` do not trap: a result that does not fit wraps around,
at the size of its type, as `&/` does for the least signed value by -1.
Float arithmetic never traps; it yields `inf` or `nan` as IEEE 754 says.

### How large an array is

An array has at most 2^31 - 1 elements, and fewer where they are large: they
take less than 1.5 GiB together, the most that wasmtime has room for as
`tsugi run` starts it, and less than 1 GiB in a program built with `--js` or a library,
since a JavaScript engine has no larger array. An `I64`, an `F64` or what is not
a number takes 8 bytes, an `I32` or an `F32` 4, an `I16` 2, and an `I8`, a
`Byte` or a `Bool` 1. So it is some 201 million `I64`s, or 134 million in a
JavaScript engine. One that is to have more traps: `cannot make an array of that
size`. Several that are smaller may still take more memory than there is.

## Modules

[module.md](module.md) has these by example.

- Every file is a module. A file names the modules it uses, each with a
  lower-case name that is its own choice.
- `use name` is the file `name.tsugi` in the directory of the file that
  says so, which need not be the directory of the file being compiled.
- `use name from './lib/shapes.tsugi'` is the file at that path, known as
  `name` in the file that says so. The path is from that file's directory,
  as an `import` of JavaScript is: it begins with `./` or `../`, or is
  [a URL](#modules-by-url), names
  the file whole, with its `.tsugi`, and has letters, digits, `_`, `-`,
  `.` and `/` alone. It may stand in double quotes as well, `"./shapes.tsugi"`.
  So `use name` is `use name from './name.tsugi'`.
  `import`, the older spelling of `use`, is a keyword still and an error.
- A module is its file. Two paths to one file are one module, whatever
  each file that uses it calls it, and its variables are made once. Two
  files of one name in two directories are two modules.
- In one file a name is one module: a second `use` of the name for another
  file is an error, and one for the same file changes nothing.
- An error that names something of a module names it by the name of the
  module's file if that is beside the file being compiled,
  `geometry.Point`, and by its path from there if not:
  `./lib/geometry.Point`.
- What a used module declares is written with the module's name:
  `geometry.area(s)`, `geometry.Point`, `geometry.Point(0, 0)`,
  `geometry.Shape.rect(a, b)`. This holds in expressions and types. A
  choice written with the dot alone, `.rect(a, b)`, needs no module name,
  in a pattern or where its union is wanted.
- `use { area, Point } from './geometry.tsugi'` makes those two names of
  the module the file's to write bare: `area(s)`, `Point(0, 0)`,
  `Point::origin`, `p:Point`. It does not make the module available by a
  name: that is `use geometry`, which the file may say as well.
  ```ts
  use { area, Point as P, Shape } from './geometry.tsugi'

  say(area(Shape.rect(P(0, 0), P(3, 4))))
  ```
- What can be named so is what the module declares at its top and
  exports: a function, a variable, a `struct`, `union` or `enum`, a
  `typealias` and a trait. A name the module does not have is an error,
  `` module `geometry` has no `nothing` ``, and so is one it does not
  export. What a type has, its functions and `Type::name`s, is not named:
  it comes with the type, and with a value of it.
- `name as other` uses it under another name, of the same kind: one that
  begins in lower case for a function or a variable, and with a capital
  for a type or a trait. One thing may have several names.
- A name that is used is the module's own thing and no copy: a `var` that
  is used bare is assigned to as the module's is, and the two files see
  one value.
- In one file a bare name is one thing: a name that is used cannot also be
  declared at the top of the file, and cannot be used again for something
  else. Using it again for the same thing changes nothing. A local
  variable or a parameter hides it, as it hides the file's own.
- The path is written as for `use name from`, and is not optional: there
  is no `use { area } from geometry`. The braces may hold nothing,
  `use {} from './operators.tsugi'`, which loads the module, for its
  operators or the conformances it declares.
- The names may be on several lines, and a comma may follow the last.
- A function nothing calls is not compiled into the program, whether its
  module was used whole or in part, so using less of a module makes
  nothing smaller. A module's top-level variables are all made.
- A bare name that is not used so always means the current file's own
  declaration. Two modules may use the same name for different things.
- A module's exported top-level variables are written the same way,
  `config.limit`, and its `var`s can be assigned to:
  `config.verbose = true`.
- A local variable hides a module of the same name.
- A `use` may be anywhere at the top of a file, after what needs it too.
- What a module declares is its own unless it is declared `export`, which
  makes it available to the files that use the module. That is the one
  access control: there is no `private`, and nothing between.
  `geometry.helper(s)` of a `helper` that is not exported is an error,
  `` `geometry.helper` is not exported by its module ``, and so are its
  type in a type, its trait as a bound and its variable in an assignment.
- `export` stands before `struct`, `union`, `enum`, `recursive`,
  `typealias`, `trait`, `extend`, `let`, `var` and `async let`, at the top
  of a file. A type's fields and choices go where the type does: none is
  exported or kept by itself.
- `export extend Type { ... }` exports every function and variable in the
  block. In a block without it, `export let .name()` exports that one. So
  a type's functions that are the file's own are in an `extend` of their
  own, or are the ones not marked. `export let Type.name()`,
  `export let Type::name = value` and `export get Type.name:T` export the one
  they declare. A `set` that is not marked is the file's own, though its `get`
  is exported.
- What a type has by a trait, in `extend Type: Trait { ... }`, is
  available wherever the type and the trait both are, and `export` of it,
  the block or one function, is an error. If the trait is not exported, no
  other file can call it.
- The functions a trait is given, in `extend Trait { ... }`, are exported
  as a type's are, by the block or one at a time.
- What is exported has nothing in its type that is not: the types of an
  exported function's parameters and of its result, the traits asked of
  its type parameters, an exported variable's type, an exported type's
  fields and choices, what an exported `typealias` names, and what an
  exported trait refines and its functions take and give. So a value of a
  type that is a file's own never reaches another file. Its body may use
  anything.
  ```ts
  struct Hidden { .n:I64 }
  export let make():Hidden { Hidden(1) }
  // error: `make` is exported, but `Hidden` in its type is not
  ```
- An exported `var` can be assigned to by the files that use the module,
  and an exported `let` cannot.
- A module's operators and precedence groups come with it, without
  `export`. The standard library needs none either.
- `export` in the file being compiled, or in what a
  [World](World.md) evaluates, is checked as it is anywhere and changes
  nothing, since no file uses those.
- There is no `export` of a `use`: a file exports what it declares, not
  what it uses.
- Modules may use each other in a cycle. The file being compiled cannot be
  used, by any path, and only its statements, or else its `main`, are
  [the program](#the-program).
- `STD` is the namespace of the standard library, which every file has:
  `STD::name` is always its `name`, even in a file that declares a `name`
  of its own. That is how such a file reaches the standard one:
  `STD::say(x)`, `STD::log(STD::exp(1.0))`. It holds the types, traits and
  functions of [Toplevel.md](Toplevel.md) and the rest of the library:
  `STD::Text`, `STD::Option<I64>`, `<T:STD::Textable>`, `STD::F64::pi`,
  `STD::array(3, f)`.
- `STD` is a namespace alone: `STD` by itself is an error, as are
  `use STD` and a type, trait or type parameter named `STD`. So nothing
  hides it. `std` is a name like any other.
- `use core` is an error: `core` is the compiler's own name for the module
  that `STD` is. A file `core.tsugi` beside the file being compiled cannot
  be used by a path either.
- A program that names `World`, `eval` or `global` has, besides, the
  compiler's own modules for [evaluation](#evaluation), under names that
  no file can write: they do not collide with a module of the program's
  that has the same name.

### Modules by URL

```ts
use geometry from 'https://example.com/lib/geometry.tsugi'
use { area, Point as P } from 'https://example.com/lib/geometry.tsugi'
```

- The path after `from` may be a URL, of `https://` or `http://`. The
  module is then the file there, used as any other is, by a name or in
  part.
- The URL is a host, with a port or without, and the path of a file on it
  that ends in `.tsugi`. It has letters, digits, `_`, `-`, `.`, `/` and
  `:` alone, so no `?query`, no `#part`, no `%20` and no `user@`, and no
  `.` or `..` among its parts: it is written one way, since it is what
  the module is known by. Two files that use one URL use one module.
- A `use` inside such a module is from its URL, as a link in a page is:
  `use util` there is `util.tsugi` beside it on the same host, and
  `use { scale } from '../top.tsugi'` the file a directory up. Nothing is
  above the top of a site. It may use another URL too.
- The compiler reaches no network. It reads the module from `.tsugi/` in
  the directory of the file being compiled, where
  `https://example.com/lib/geometry.tsugi` is
  `.tsugi/https/example.com/lib/geometry.tsugi`, and a host with a port,
  `localhost:8080`, is the directory `localhost_8080`. A module that is
  not there is an error that says where it should be.
- `bin/tsugi` puts it there. `build`, `run`, `wat` and `check` fetch what
  the program uses by URL and has not got, with `curl`, saying
  `fetch URL` for each on standard error, and then what those use in
  turn. `bin/tsugi fetch FILE.tsugi` does that and nothing else. What has
  been fetched is not fetched again, so a program that has all it uses
  builds with no network. To fetch a module anew, remove its file.
- `tsugi.lock`, beside the file being compiled, says what each of those
  modules was when the program was first compiled with it: a line for
  each, its SHA-256 as 64 hexadecimal digits, two spaces, and its URL,
  in the order of the URLs.
  ```
  62db745e142eecd0050dcba7500067f641ce08528e223b883519db6478eb0ade  https://example.com/top.tsugi
  ```
  The compiler writes the line of a module it has not seen, and after
  that refuses one whose bytes are not what the line says, whether it
  changed where it came from or in `.tsugi/`:
  `` `https://example.com/top.tsugi` is not what `tsugi.lock` says it is ``.
  To take a module as it is now, remove its line. The file is meant to
  be kept with the program, so that everyone who builds it builds the
  same thing; `.tsugi/` can be thrown away and fetched again.
- The compiler's `needs FILE.tsugi` prints what `bin/tsugi` then fetches:
  a line for each module that is used by URL, by the file or by what is
  there of what it uses, and has not been fetched, the URL, a space and
  the file it goes to.
- A [`World`](World.md#modules-by-url) uses a module by its URL from
  `.tsugi/` in the current directory, held to `tsugi.lock` there, and
  `await w.fetch(source)` fetches what a piece lacks as the program runs,
  in a JavaScript engine.

### JavaScript modules

```ts
use { now():Float64, label(seconds:Float64):Text as stamp } from './clock.js'
```

- A program built with `--js` uses the functions that a JavaScript module
  exports, each with the type the file gives it: its parameters, and
  after `:` what it gives, as a function is declared. `as` names it
  otherwise. [JavaScript.md](JavaScript.md) has the whole of it.
- Each is a function of the file's own, not exported, and called and
  passed as any function is. It has no type parameters, defaults,
  variadic or `var` parameter.
- What crosses, either way, is a number, a `Bool`, a `Text`, a `Bytes`,
  a `BigInt` and a `JSValue`, any value of JavaScript's; a function may
  also give a `Promise` of one of those or of nothing, or nothing. An
  `Int64` and a `UInt64` are BigInts to JavaScript, and the other
  integers and the floats are numbers.
- What comes back is held to its type by the host, which throws a
  `TypeError` if it is not that; so does a function that throws, and a
  Promise that is rejected. Any of them ends the program.
- The path begins with `./` or `../`, from the file that says `use`, and
  ends in `.js` or `.mjs`. The module is no part of the `.wasm`: the host
  loads it when the program starts, by its path from the main file.
- It is an error without `--js`, in a module that is used by its URL, and
  in what a [World](World.md) evaluates.

### JavaScript evaluated

```ts
var js = JSWorld()
js.eval("let n = 40")
js.eval("n + 2")            // .ok, of the number 42
JSValue::eval("6 * 7")      // the same, and nothing is kept
```

- In a program built with `--js`, `w.eval(source)` of a `JSWorld` evaluates
  `source`, a `Text` of JavaScript, and is a `Result<JSValue, Text>`: the
  value of its last statement, or what it threw. What it declares, `let` and
  `const` too, is there for the next piece. `eval` changes the `JSWorld`,
  which is kept in a `var`; a copy of one is the same one.
- `JSValue::eval(source)` evaluates it in a scope of its own.
- `JSValue(x)` is `x`, a `F64`, `Bool`, `Text`, `Bytes` or `BigInt`, as
  JavaScript has it, and what is written out where a `JSValue` is wanted is
  one. `v.number`, `v.bool`, `v.text`, `v.bytes` and `v.bigInt` are what `v`
  is, or `nil`. `v.call([x, y])` calls the function that `v` is, and is a
  `Result<JSValue, Text>` as well.
- `v.promise()` is a `Promise<Result<JSValue, Text>>`: what the Promise that
  `v` is comes to, or what it was rejected with. A `v` that is none is what
  it comes to.
- The code can do what the engine lets the program do. It is no sandbox.
  [JavaScript.md](JavaScript.md#evaluating-javascript) has the rest.

## The compiler

`bin/tsugi` is the compiler in tsugi, run by
[wasmtime](https://wasmtime.dev) 47 or later:

```bash
bin/tsugi run   FILE.tsugi [ARG...]        # compile and run, with arguments
bin/tsugi build FILE.tsugi [OUT]           # write FILE.wasm, or OUT
bin/tsugi build --native FILE.tsugi [OUT]  # write FILE, a native program
bin/tsugi check FILE.tsugi                 # say what is wrong, or nothing
bin/tsugi fetch FILE.tsugi                 # fetch the modules it uses by URL
bin/tsugi wat   FILE.tsugi                 # print the WebAssembly text
bin/tsugi help                             # say all this
bin/tsugi --version                        # tsugi 0.8.1 (118e367)
```

`run`, `build`, `check` and `wat` take `--js` before the file, for a
[JavaScript engine](JavaScript.md). `build`, `check` and `wat` take `--lib`, for
a [library](library.md) whose exported functions JavaScript calls, and with
both `build` writes a `.js` and a `.d.ts` file beside the module. `check`
prints nothing of a program that would compile, and its status is 0; it is 1 of
one that would not. An option goes before the file; what follows the file after
`run` is the program's. `build` writes over no source: an OUT that ends in
`.tsugi` is an error.

stage0, the compiler in TypeScript, from the `stage0` directory:

```bash
deno task tsugi0 run   FILE.tsugi [ARG...] # compile and run, with arguments
deno task tsugi0 wat   FILE.tsugi          # print the WebAssembly text
deno task tsugi0 build FILE.tsugi [OUT]    # write FILE.wasm, or OUT
deno task tsugi0 --version                 # tsugi0 0.8.1 (118e367)
```

The version is as Semantic Versioning has it, the same of
both compilers: `-dev` until the release it leads to is made. In
parentheses is the commit of the checkout the compiler is run from, as
`git rev-parse --short HEAD` gives it; where there is no git or no
checkout, or tsugi is only a part of one, the version is said alone, and so it is when the compiler's
module is run by itself, `wasmtime run bootstrap/tsugi.wasm --version`.

An error is reported as `file:line:column: error: message`, and compilation
stops at the first one. The compiled module exports `_start` and `memory`, and
has in it only what `_start` leads to. Of `wasi_snapshot_preview1` it imports
what it uses of these: `fd_write`, `fd_read`, `fd_pread`, `fd_pwrite`,
`fd_filestat_get`, `fd_close`, `path_open`,
`path_create_directory`, `path_unlink_file`, `path_remove_directory`,
`path_filestat_get`, `fd_readdir`, `fd_fdstat_get`, `fd_prestat_get`,
`fd_prestat_dir_name`, `proc_exit`, `args_sizes_get`, `args_get`, `random_get`,
`clock_time_get`, `poll_oneoff`, `environ_sizes_get` and `environ_get`. It needs
a runtime with the WebAssembly garbage collection proposal; a program that uses
[`eval`](#evaluation) needs the exception handling proposal too. One built
with `--js` may import from `bigint`, `promise` and `value` besides, which
[the host](../host/README.md) has, and from each JavaScript module it
uses, by its path, the functions it calls.

### Native programs

`tsugi build --native hello.tsugi` writes `hello`, or OUT: a program for the
machine it is built on, which runs with no wasmtime. `tsugi run --native`
builds one, runs it with its arguments and keeps nothing. Its status is the
program's.

[tsugi-native](https://github.com/dankogai/tsugi-native) makes it, a project of
its own that is installed apart from tsugi and wants a C compiler. `bin/tsugi`
builds the module as ever and gives it to the `tsugi-native` that it finds in
`PATH`. Where there is none, it says so, with the status 127. Those who do not
use `--native` need none of this.

A native program may do all that its user may: no wasmtime is around it to keep
it to some directories. `--native` goes with neither `--js` nor `--lib`, which
are for JavaScript.
