# tsugi reference

This states the rules of the language as stage0 implements them. For a
gentler introduction read [tour.md](tour.md) first.

## Source text

- A program is one or more files of UTF-8 text with the extension `.tsugi`.
- White space separates tokens and is otherwise ignored.
- A comment runs from `//` to the end of the line.
- Names are made of ASCII letters, digits and `_`, and do not start with a
  digit. Case matters, and the first character decides what a name can be:

  | Starts with                | Used for                                              |
  | -------------------------- | ----------------------------------------------------- |
  | a lower-case letter or `_` | variables, functions, parameters, fields, modules     |
  | an upper-case letter       | types, type parameters, constructors, traits          |

- These words are reserved: `fn` `let` `var` `type` `trait` `impl` `for` `import`
  `match` `if` `else` `while` `return` `break` `continue` `true` `false`.

## Literals

| Kind    | Examples                         | Notes                                                    |
| ------- | -------------------------------- | -------------------------------------------------------- |
| integer | `42` `0xff`                      | at most 9223372036854775807                              |
| float   | `1.5` `1e9` `2.5e-3`             | a point needs a digit on both sides                      |
| float   | `0x1.8p3` `0x.8p1` `0x1p-1074`   | hex digits, then `p` and a power of two; `p` is required |
| Bool    | `true` `false`                   |                                                          |
| Bytes   | `"text"`                         | the UTF-8 bytes of the text; cannot span lines           |
| array   | `[1, 2, 3]` `[]`                 | all elements of one type                                 |
| map     | `["a": 1, "b": 2]` `[:]`         | all keys of one type, all values of one type             |

A minus sign is not part of a number: `-5` is the operator `-` applied to
`5`. Float literals are rounded to the nearest `Float64`, a tie going to the
one whose last bit is zero; a literal too large to be a float is an error.

Escapes in a `Bytes` literal:

| Escape | Byte               |
| ------ | ------------------ |
| `\n`   | 10, line feed      |
| `\t`   | 9, tab             |
| `\r`   | 13, carriage return |
| `\0`   | 0                  |
| `\\`   | a backslash        |
| `\"`   | a double quote     |
| `\xNN` | the byte `NN`, hex |

## Types

| Type                     | Values                                                    |
| ------------------------ | --------------------------------------------------------- |
| `Int64`, or `I64`        | integers from -2^63 to 2^63 - 1                           |
| `Float64`, or `F64`      | IEEE 754 binary64                                         |
| `Bool`                   | `true` and `false`                                        |
| `Bytes`                  | a sequence of bytes                                       |
| `Array<T>`               | a sequence of `T` that can grow at its end                |
| `Map<K, V>`              | keys of type `K`, each with a value of type `V`           |
| `fn(A, B): R`            | functions from `A` and `B` to `R`                         |
| `fn(A)`                  | functions from `A` that return nothing                    |
| `Name`, `Name<A, B>`     | a declared type, with type arguments if it is generic     |
| `module.Name`            | a type declared in an imported module                     |

`I64` and `Int64` are one type under two names, as are `F64` and `Float64`.
Error messages use the long names. There is no `Int` or `Float`, and no
`String`: text is `Bytes` until a Unicode-aware `String` exists, and the name
is reserved for it.

A function with no return type returns nothing. "Nothing" is a type of its
own, shown as `Unit` in error messages, but it cannot be written, bound to a
variable, or used as a type argument.

`Bytes`, arrays and records are **references**. Binding one to another name,
passing it, or storing it does not copy it, and a store through one name is
seen through all of them. Numbers, `Bool`, functions and ADT values cannot be
changed once made, so the question does not arise for them.

## Declarations

A file is a sequence of declarations, in any order. Everything declared at
the top level of a file can be used throughout that file, before or after its
declaration, except that a top-level variable's initializer can only use the
top-level variables above it.

### `import`

```
import name;
```

Makes the module in `name.tsugi` available. See [Modules](#modules).

### Algebraic data types

```
type Name { Ctor, Ctor(Type, Type), ... }
type Name<T, U> { ... }
```

Declares a type with one or more constructors, each with zero or more
positional fields. A constructor name must be unique within its module. A
type may refer to itself and to types declared later.

### Records

```
type Name { field: Type, field: Type, ... }
type Name<T> { ... }
```

Declares a type with named fields. A `type` whose braces begin with a
lower-case name is a record; one that begins with an upper-case name is an
algebraic data type.

### Functions

```
fn name(param: Type, ...): Type { body }
fn name(param: Type, ...) { body }
fn name<T, U>(...) ...
```

Parameters always have types. Without `: Type` the function returns nothing.
The body is a block, and its value is the function's result. Parameters
cannot be assigned to.

A program must have, in the file being compiled, a function `main` with no
parameters, no type parameters and no return type. Running the program runs
it.

### Top-level variables

```
let name = expr;
let name: Type = expr;
var name = expr;
```

Declares one variable for the whole program. The type is that of the
initializer, which an annotation may state and sometimes must (`[]`, `[:]`);
it cannot be generic or `Unit`. A `var` can be assigned to, from any
function. The name must differ from every function and other top-level
variable of the module, and a local variable of the same name hides it.

Initializers run once, before `main`, in this order: a module's variables
after those of the modules it imports, and within a file from top to bottom.
An initializer may be any expression and may call functions. It cannot name
its own variable or one declared further down. A function it calls can, and
then finds no value there yet: the program traps if the variable holds
`Bytes`, an array, a record, an ADT or a function, and reads `0`, `0.0` or
`false` otherwise.

Unlike a local, a top-level variable is never copied into a function value,
so a top-level `var` can be read and assigned inside one.

### Traits

```
trait Name {
  fn method(param: Type, ...): Type;
  ...
}
```

A trait declares functions without bodies. In their signatures `Self` stands
for the type that implements the trait, and every one of them must mention
`Self`, in a parameter or in the result. Each is an ordinary function of the
trait's module: it is called as `method(x)`, or `m.method(x)` from another
module, and can be passed as a value. There is no `x.method()` form.

A trait has no type parameters, no default bodies and no parent traits, and
its functions have no type parameters of their own.

### Impls

```
impl Trait for Type { fn method(...) ... { body } ... }
impl<T: Bound> Trait for Type<T> { ... }
```

An impl gives one type the functions of one trait: all of them, no others,
each with the trait's signature after `Self` is replaced by the type. `Self`
may be written inside an impl and means that type.

- The type is `Int64`, `Float64`, `Bool`, `Bytes`, `Array<T>`, or a declared
  type. Function types and type parameters cannot implement a trait.
- A generic type is implemented once for all its arguments: the type is
  written with distinct type parameters, `List<T>` and not `List<I64>`. What
  the impl needs of them is stated as bounds, `impl<T: Show>`.
- A trait can be implemented for a type at most once in a program. The impl
  may be in any module of the program, and applies everywhere.

### Bounds

A type parameter of a function or an impl may be followed by the traits it
must implement: `<T: Show>`, `<T: Show + Zero>`, `<T: m.Show>`. Inside, the
traits' functions may be used on `T`. At each use of the function the type
that `T` turns out to be must implement them, or it is an error. Type
parameters of a `type` cannot have bounds.

Which impl a call uses is decided from the types alone, at compile time. If
the types do not settle it, as in a bare `zero()`, an annotation is needed:
`let z: F64 = zero();`.

### Standard traits

Three traits stand behind operators and `print` (a fourth, `Hash`, is for
[map](#maps) keys). They and their functions are used
without a module name, in every file:

```
trait Eq   { fn eq(a: Self, b: Self): Bool; }
trait Ord  { fn lt(a: Self, b: Self): Bool; }
trait Show { fn show(x: Self): Bytes; }
```

| Written    | Means                 |
| ---------- | --------------------- |
| `a == b`   | `eq(a, b)`            |
| `a != b`   | `!eq(a, b)`           |
| `a < b`    | `lt(a, b)`            |
| `a > b`    | `lt(b, a)`            |
| `a <= b`   | `!lt(b, a)`           |
| `a >= b`   | `!lt(a, b)`           |
| `print(x)` | writing out `show(x)` |

The operands are evaluated once each, left first, whichever way round `lt`
is then called.

These types implement them from the start:

| Type                  | `Eq`                     | `Ord`                                         | `Show`                              |
| --------------------- | ------------------------ | --------------------------------------------- | ----------------------------------- |
| `Int64`               | yes                      | yes                                           | decimal                             |
| `Float64`             | `nan` equals nothing     | `nan` is neither below nor above anything     | as C's `%.17g`                      |
| `Bool`                | yes                      | `false < true`                                | `true`, `false`                     |
| `Bytes`               | same bytes               | byte by byte; a prefix comes first            | the bytes themselves                |
| `Array<T>`            | same length and elements | element by element; a prefix comes first      | `[a, b, c]`                         |

`Array<T>` implements each trait when `T` does. Records and algebraic data
types implement none until the program says how.

On `Int64` and `Float64` all six comparisons are the machine's own, in
generic code too, so `nan <= nan` is false as IEEE 754 has it. For every
other type `<=` and `>=` are defined by `lt` as above, which for an array
holding a `nan` makes them true where `<` is false.

A file may declare a trait or function of its own with one of these names;
within that file the name then means the file's own.

## Statements

A block `{ ... }` holds statements, optionally followed by a final expression.

| Statement                    | Meaning                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `let name = expr;`           | binds an immutable variable                               |
| `let name: Type = expr;`     | the same, checked against `Type`                          |
| `var name = expr;`           | binds a variable that can be assigned to                  |
| `name = expr;`               | assigns to a `var`                                        |
| `expr[index] = expr;`        | stores into an `Array` or `Bytes`; sets a key of a `Map`  |
| `expr.field = expr;`         | stores into a record                                      |
| `expr;`                      | evaluates `expr` and discards the value                   |

- A name is in scope from the end of its own `let` or `var` to the end of the
  block, so an initializer cannot refer to the variable it initializes. A
  later binding of the same name hides the earlier one.
- The final expression of a block, written without `;`, is the block's value.
  A block with no final expression has no value.
- `if`, `match`, `while` and nested blocks may stand as statements without a
  `;`, provided they produce no value.
- Assignment is a statement, not an expression: it cannot appear inside a
  condition or an argument.

## Expressions

From loosest to tightest binding:

| Operators                   | Operands                             | Notes                         |
| --------------------------- | ------------------------------------ | ----------------------------- |
| `\|\|`                      | `Bool`                               | right side only if needed     |
| `&&`                        | `Bool`                               | right side only if needed     |
| `==` `!=`                   | any type with [`Eq`](#standard-traits) | same level as the next row  |
| `<` `<=` `>` `>=`           | any type with [`Ord`](#standard-traits) | comparisons do not chain   |
| `+` `-`                     | `Int64`, `Float64`                   |                               |
| `++`                        | `Bytes`, `Array<T>`                  | concatenation; level of `+`   |
| `*` `/`                     | `Int64`, `Float64`                   |                               |
| `%`                         | `Int64`                              | remainder; level of `*`       |
| unary `-` `+`               | `Int64`, `Float64`                   |                               |
| unary `!`                   | `Bool`                               | level of unary `-`            |
| `f(args)` `x[i]` `x.name`   |                                      | calls, indexing, fields       |

Binary operators of one level group left to right, except comparisons,
which cannot be chained at all: `a < b < c` is an error. Both operands of a binary operator have the same type; nothing is
converted implicitly. Postfix forms bind tighter than unary ones, so `-x.hex`
means `-(x.hex)`.

Operands, arguments and elements are evaluated left to right. The fields of a
record are evaluated in the order they are written.

### Other forms

| Form                                   | Value                                                        |
| -------------------------------------- | ------------------------------------------------------------ |
| `name`                                 | a variable, or a top-level function as a value               |
| `module.name`                          | a function of an imported module                             |
| `Ctor` `Ctor(a, b)`                    | a value of an algebraic data type                            |
| `Name { field: a, field: b }`          | a record; every field, in any order                          |
| `[a, b, c]`                            | an array                                                     |
| `[k: v, k: v]` `[:]`                   | a map; see [Maps](#maps)                                     |
| `fn(x, y) { body }`                    | a function value; see [Function values](#function-values)    |
| `( expr )`                             | grouping                                                     |
| `{ statements; expr }`                 | a block                                                      |
| `if c { a } else { b }`                | one branch or the other; both of the same type               |
| `if c { a }`                           | no value; `a` must produce none                              |
| `match e { pattern => expr, ... }`     | the first arm whose pattern fits                             |
| `while c { body }`                     | no value; repeats while `c` holds                            |
| `break` `continue`                     | leave, or restart, the innermost `while`                     |
| `return` `return expr`                 | leave the innermost function or lambda                       |

`return`, `break` and `continue` never produce a value, so they fit wherever
any type is expected: `let n = if ok { x } else { return 0 };`.

`else if` chains as usual. An arm of a `match` whose body is a block may omit
the comma after it.

### Patterns

| Pattern               | Fits                                                      |
| --------------------- | --------------------------------------------------------- |
| `_`                   | anything                                                  |
| `name`                | anything, and binds it                                    |
| `42` `-1`             | that `Int64`                                              |
| `true` `false`        | that `Bool`                                               |
| `Ctor` `Ctor(p, q)`   | that constructor, if its fields fit the sub-patterns      |
| `module.Ctor(p)`      | a constructor of an imported module                       |

A `match` must be exhaustive. The check is deliberately simple: it knows that
all constructors of a type, or both `true` and `false`, cover everything, but
only when what is inside each constructor pattern is a name or `_`. Anything
subtler needs a final catch-all arm. Arms are tried in order.

There are no patterns for floats, `Bytes`, arrays or records; a value of type
`Bytes` cannot be matched on at all.

## Function values

- A function type is written `fn(A, B): R`.
- A top-level function is a value when named without calling it, including a
  generic one, which is then used at whatever type the context requires.
- A lambda is `fn(x, y) { body }`. Parameter and return types may be
  written, `fn(x: I64): I64 { ... }`, and otherwise come from the context.
- A lambda may use the parameters and `let` variables of the functions around
  it. It **copies** them when it is created. A `var` cannot be used inside a
  lambda; copy it into a `let` first.
- A lambda cannot call itself, because its `let` is not in scope inside it.
  Recursion needs a top-level function.

## Generics

Types and functions may declare type parameters in `<...>`. Type arguments
are never written where a generic thing is used; they are inferred from the
arguments, the expected result, or an annotation:

```
let empty: List<I64> = Nil;
```

Inside a generic function a type parameter is opaque: nothing can be done
with a value of type `T` except pass it around, and call the functions of
the traits it is [bound](#bounds) by.

Each distinct use of a generic function or type is compiled separately. Two
consequences are visible: `Unit` cannot be a type argument, and a function
that calls itself at an ever-larger type is rejected.

## Type inference

Types of variables, lambdas and type arguments are inferred within each
function. Inference proceeds left to right, and a few operations must know
the type of their operand at the point they are written, because the type
decides what they mean:

- `len(x)`, `slice(x, a, b)`, `x[i]`, `a ++ b`
- `x.name`
- `F64(x)`

When the compiler cannot tell, it says so and an annotation fixes it. An
arithmetic or ordering operator whose operands are otherwise unknown takes
them to be `Int64`.

## Built-in functions

| Function            | Argument                | Result      | Does                                                         |
| ------------------- | ----------------------- | ----------- | ------------------------------------------------------------ |
| `print(x)`          | any type with `Show`    | nothing     | writes `show(x)` and a newline to standard output            |
| `len(x)`            | `Bytes`, `Array<T>`, `Map<K, V>` | `Int64` | the number of bytes, elements or keys                     |
| `slice(x, a, b)`    | `Bytes` or `Array<T>`   | the same    | a new sequence of elements `a` up to but not including `b`   |
| `array(n, f)`       | `Int64`, `fn(I64): T`   | `Array<T>`  | `[f(0), f(1), ..., f(n-1)]`, computed in that order          |
| `bytes(xs)`         | `Array<Int64>`          | `Bytes`     | the bytes whose values are `xs`                              |
| `push(xs, x)`       | `Array<T>`, `T`         | nothing     | adds `x` at the end of `xs`                                  |
| `pop(xs)`           | `Array<T>`              | `T`         | removes the last element of `xs` and returns it              |
| `exit(n)`           | `Int64`                 | never returns | ends the program with status `n`                           |
| `I64(x)` `Int64(x)` | `Float64`               | `Int64`     | `x` without its fraction                                     |
| `F64(n)` `Float64(n)` | `Int64`               | `Float64`   | the nearest float to `n`                                     |
| `F64(s)` `Float64(s)` | `Bytes`               | `Float64`   | the number that `s` starts with; see [numbers.md](numbers.md) |

And one built-in property: `x.hex`, for a `Float64`, is `x` as hex float text.

`print` writes an `Int64` in decimal, a `Bool` as `true` or `false`, a
`Float64` as C's `%.17g`, `Bytes` exactly as they are, and anything else as
its [`Show`](#standard-traits) impl has it.

These names cannot be redefined, though a local variable may hide one. They
are not values: `print` can be called but not passed.

## Standard library

Besides the [standard traits](#standard-traits), these are declared for
every program and used without a module name:

```
type Option<T> { None, Some(T) }
```

`Option<T>` implements `Eq` when `T` does, and `Show` likewise, as `None` or
`Some(x)`.

### Maps

`Map<K, V>` is a standard type. Its keys must implement the standard trait
`Hash` as well as `Eq`:

```
trait Hash { fn hash(x: Self): I64; }
```

Equal keys must have equal hashes. `Int64`, `Bool` and `Bytes` implement
`Hash`, and `Array<T>` when `T` does; `Float64` does not.

| Written            | Type          | Does                                                        |
| ------------------ | ------------- | ----------------------------------------------------------- |
| `[k: v, k: v]`     | `Map<K, V>`   | a new map; a key written twice keeps its last value         |
| `[:]`              | `Map<K, V>`   | a new empty map; the context must say which `K` and `V`     |
| `m[k]`             | `Option<V>`   | `Some(v)` if `m` has the key `k`, else `None`               |
| `m[k] = v;`        |               | sets the value of `k`, adding the key if it is new          |
| `len(m)`           | `Int64`       | the number of keys                                          |
| `has(m, k)`        | `Bool`        | whether `m` has the key                                     |
| `remove(m, k)`     | `Bool`        | takes the key out; whether it was there                     |
| `keys(m)`          | `Array<K>`    | a new array of the keys                                     |
| `values(m)`        | `Array<V>`    | a new array of the values, in the order of their keys       |

- A map is a reference, like an array.
- Keys are kept in the order they were first set. Setting the value of a key
  that is there does not move it; removing it and setting it again does.
- A key that is itself mutable, such as an array, must not be changed while
  it is in a map.
- `Map<K, V>` implements `Show` when `K` and `V` do, as `[k: v, k: v]`.

| Function          | Result           | Does                                                              |
| ----------------- | ---------------- | ----------------------------------------------------------------- |
| `input()`         | `Bytes`          | reads standard input to its end; what had not been read before    |
| `args()`          | `Array<Bytes>`   | the command line, without the program's name                      |
| `read_file(path)` | `Option<Bytes>`  | the whole file at `path` (a `Bytes`), or `None` if it cannot be read |
| `write_file(path, data)` | `Bool`    | makes the file at `path` hold exactly `data`, creating or replacing it; `false` if it cannot |
| `eprint(x)`       | nothing          | as `print(x)`, to standard error                                  |
| `write(x)`        | nothing          | as `print(x)`, without the newline                                |
| `ewrite(x)`       | nothing          | as `eprint(x)`, without the newline                               |

- `input()` returns when input ends, so a second call gives empty `Bytes`.
  There is no reading line by line; `lines(input())` splits it afterwards.
- A path is handed to the host as it is. Under WASI it is looked up in the
  first directory the host has opened for the program; under stage0's own
  `run` it means what it would to the shell.
- Nothing is decoded: input, arguments and files are the bytes they are.
- Nothing is buffered: what `print`, `write`, `eprint`, `ewrite` and
  `write_file` write has been handed to the host when they return.
- `exit(n)` ends the program at once. Because it never returns it may stand
  where a value of any type is expected, like `return`. A program that
  reaches the end of `main` ends with status 0. The host sees the low bits
  of `n`; 0 to 125 is the range that means the same everywhere.

Unlike the built-in functions these are ordinary functions and types. They
can be passed as values, and a file that declares something of the same
name means its own within that file.

### Text

Text is `Bytes`, and these work on bytes: nothing here knows about UTF-8 or
about upper and lower case.

| Function                 | Result         | Does                                                        |
| ------------------------ | -------------- | ----------------------------------------------------------- |
| `starts_with(s, part)`   | `Bool`         | whether `s` begins with `part`                              |
| `ends_with(s, part)`     | `Bool`         | whether `s` ends with `part`                                |
| `find(s, part)`          | `Option<I64>`  | the index where `part` first appears in `s`                 |
| `find_from(s, part, i)`  | `Option<I64>`  | the same, looking only at index `i` and after               |
| `split(s, sep)`          | `Array<Bytes>` | the pieces of `s` between each `sep`                        |
| `lines(s)`               | `Array<Bytes>` | the lines of `s`, without their line ends                   |
| `join(parts, sep)`       | `Bytes`        | `parts` one after another with `sep` between them           |
| `trim(s)`                | `Bytes`        | `s` without the white space at either end                   |
| `parse_int(s)`           | `Option<I64>`  | the integer that `s` is                                     |

- An empty `part` is at the start, at the end, and found wherever the search
  begins. A negative `i` counts as 0.
- `split` always gives one more piece than there are separators, so pieces
  may be empty: `split(",a,", ",")` is three pieces, and `split("", ",")` is
  one. Separators are taken left to right and do not overlap. An empty `sep`
  separates nothing: the result is `[s]`.
- `lines` ends a line at each `\n` and also drops a `\r` just before it. A
  last line need not end in `\n`, and text that does end in one has no empty
  line after it: `lines("a\nb\n")` is two lines, and `lines("")` is none.
- White space for `trim` is the space and bytes 9 to 13 (tab, line feed,
  vertical tab, form feed, carriage return).
- `parse_int` wants all of `s` to be an integer: an optional `+` or `-`,
  then decimal digits, or `0x` and hex digits. Anything else gives `None`,
  including white space, an empty `s`, and a number outside `Int64`. This is
  stricter than `F64(s)`, which reads the number at the start and ignores
  the rest.

These, like the functions above, are ordinary functions that a file's own
function of the same name hides.

## Traps

Some mistakes cannot be caught by the compiler and stop the program when they
happen. There is no way to catch a trap.

| Operation                     | Traps when                                             |
| ----------------------------- | ------------------------------------------------------ |
| `x[i]`, `x[i] = v`            | `i` is negative or not less than `len(x)`              |
| `b[i] = v` for `Bytes`        | `v` is not in 0..255                                   |
| `slice(x, a, b)`              | not `0 <= a <= b <= len(x)`                            |
| `array(n, f)`                 | `n` is negative or larger than 2^31 - 1                |
| `pop(xs)`                     | `xs` is empty                                          |
| `bytes(xs)`                   | an element is not in 0..255                            |
| `a / b`, `a % b` on `Int64`   | `b` is zero; for `/`, also if the quotient does not fit |
| `I64(x)`                      | `x` is NaN or its integer part does not fit            |
| reading a top-level variable  | its initializer has not run yet and it holds a reference |

`Int64` addition, subtraction and multiplication do not trap: a result that
does not fit wraps around. Float arithmetic never traps; it yields `inf` or
`nan` as IEEE 754 says.

## Modules

- Every file is a module, named after the file without `.tsugi`. A module
  name therefore has to be a lower-case name.
- `import name;` loads `name.tsugi` from the directory of the file being
  compiled. Imports are not relative to the importing file's own directory,
  and there are no nested paths.
- What an imported module declares is always written with the module's name:
  `geometry.area(s)`, `geometry.Point`, `geometry.Rect(a, b)`,
  `geometry.Point { x: 0, y: 0 }`. This holds in expressions, types and
  patterns.
- An unqualified name always means the current file's own declaration. Two
  modules may use the same name for different things.
- A module's top-level variables are written the same way, `config.limit`,
  and its `var`s can be assigned to: `config.verbose = true;`.
- A local variable hides a module of the same name.
- Everything in a module is visible to its importers; there is no `private`.
- Modules may import each other in a cycle. The file being compiled cannot be
  imported, and only its `main` is the program's entry point.
- The name `core` belongs to the compiler's own runtime module and cannot be
  imported.

## The compiler

From the `stage0` directory:

```bash
deno task tsugi0 run   FILE.tsugi [ARG...] # compile and run, with arguments
deno task tsugi0 wat   FILE.tsugi          # print the WebAssembly text
deno task tsugi0 build FILE.tsugi [OUT]    # write FILE.wasm, or OUT
```

An error is reported as `file:line:column: error: message`, and compilation
stops at the first one. The compiled module imports `fd_write`, `fd_read`,
`fd_close`, `path_open`, `proc_exit`, `args_sizes_get` and `args_get` from
`wasi_snapshot_preview1`, exports `_start` and `memory`, and needs a runtime
with the WebAssembly garbage collection proposal.
