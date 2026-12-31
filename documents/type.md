# Types

Every value in tsugi has one type, known when the program is compiled.
This page is the map: the types that are there from the start, the ones
a program declares, and how types are written.

## The standard types

| Type                     | Is                                   | Page                                 |
| ------------------------ | ------------------------------------ | ------------------------------------ |
| `Int64`, or `I64`        | a whole number                       | [Integers.md](Integers.md)           |
| `I8` to `I32`, `U8` to `U64` | a whole number of another size   | [Integers.md](Integers.md#other-sizes) |
| `BigInt`                 | a whole number of any size           | [BigInt.md](BigInt.md)               |
| `Byte`                   | one byte of a `Bytes`                | [Bytes.md](Bytes.md#byte)            |
| `Float64`, `Float32`     | a floating-point number              | [FloatingPoint.md](FloatingPoint.md) |
| `VI8x16` to `VF64x2`     | numbers side by side in 128 bits     | [Vector.md](Vector.md)               |
| `Bool`                   | `true` or `false`                    | [Bool.md](Bool.md)                   |
| `Text`, or `String`      | text, as graphemes                   | [Text.md](Text.md)                   |
| `Bytes`                  | a sequence of bytes                  | [Bytes.md](Bytes.md)                 |
| `[T]`, or `Array<T>`     | values of `T` in a row               | [Array.md](Array.md)                 |
| `[K:V]`, or `Dict<K, V>` | a `V` for each key `K`               | [Dict.md](Dict.md)                     |
| `[T:]`, or `Set<T>`      | values of `T`, each at most once     | [Set.md](Set.md)                     |
| `T?`, or `Option<T>`     | a `T`, or `nil`                      | [Optional.md](Optional.md)           |
| `T^`, or `Link<T>`       | a link to a `var` of a `T`           | [Link.md](Link.md)                   |
| `Any`                    | a value of any type; best not used   | [Any.md](Any.md)                     |
| `Result<T, E>`           | a `T`, or an `E` that says why not   | [Result.md](Result.md)               |
| `Promise<T>`             | a `T` that may not be there yet      | [Promise.md](Promise.md)             |
| `JSON`                   | a value of JSON's                    | [JSON.md](JSON.md)                   |
| `SION`                   | a value of SION's, with more kinds   | [SION.md](SION.md)                   |
| `Date`                   | a moment, in seconds since 1970      | [Date.md](Date.md)                   |
| `Duration`               | a length of time, in seconds         | [Duration.md](Duration.md)           |
| `JSValue`                | a value of JavaScript's, with `--js` | [JavaScript.md](JavaScript.md#jsvalue) |
| `JSWorld`                | JavaScript evaluated a piece at a time, with `--js` | [JavaScript.md](JavaScript.md#evaluating-javascript) |
| `(A, B)`                 | a tuple of an `A` and a `B`          | [Tuple.md](Tuple.md)                 |
| `(A, B):R`               | a function                           | [Function.md](Function.md)           |
| `()`, or `Unit`          | nothing; its one value is `()`       |                                      |
| `Nil`                    | nothing; its one value is `nil`      | [Optional.md](Optional.md#nil)       |

## The types a program declares

| Keyword     | Declares                                        | Page                   |
| ----------- | ----------------------------------------------- | ---------------------- |
| `struct`    | a type with every one of its fields             | [struct.md](struct.md) |
| `union`     | a type that is one of its choices               | [union.md](union.md)   |
| `enum`      | a union whose choices are only names            | below                  |
| `typealias` | another name for a type that exists             | below                  |
| `trait`     | what types may promise to have; [a type too](trait.md#a-trait-as-a-type) | [trait.md](trait.md)   |
| `let`       | not a type: a value, and a function is one      | [Function.md](Function.md) |

```typescript
struct Point { .x:I64, .y:I64 }

union Shape { .dot(Point), .line(Point, Point) }

enum Color { .red, .green, .blue }

typealias Path = [Point]

let main() {
  let p = Point(1, 2)
  let s:Shape = .line(p, Point(3, 4))
  let c = Color.green
  let path:Path = [p]
  say("0: ", c)
  say("1: ", path.count)
  match s {
    .dot(_) => say("2: ", "a dot"),
    .line(a, b) => say("3: ", b.x - a.x),
  }
}
```

```text
0: green
1: 1
3: 2
```

A member is declared with a dot, a field of a struct and a choice of a
union alike, because that is how it is written afterwards: `.x` inside
the type's functions, `.red` where the type is wanted.

## `enum`

An `enum` is a union whose choices hold nothing, and which has no type
parameters. Because there is nothing more to it, it can be compared,
ordered, printed and used as the key of a map without being told how.

```typescript
enum Signal { .red, .yellow, .green }

extend Signal {
  let .next():Signal {
    match self {
      .red => .green,
      .green => .yellow,
      .yellow => .red,
    }
  }
}

let main() {
  let s = Signal.red
  say("0: ", s)
  say("1: ", s.next())
  say("2: ", s == .red)
  say("3: ", Signal.red < .green)
  let wait = [Signal.red: 30, .yellow: 5]
  say("4: ", wait[.yellow])
  say("5: ", [Signal.green, .red])
  say("6: ", Signal::all)
  say("7: ", Signal::parse("green"), " ", Signal::parse("blue"))
}
```

```text
0: red
1: green
2: true
3: true
4: some(5)
5: [green, red]
6: [red, yellow, green]
7: some(green) nil
```

| Trait        | For an `enum`                                   |
| ------------ | ----------------------------------------------- |
| `Equatable`  | two values are equal when they are the same one |
| `Comparable` | in the order the choices are written            |
| `Hashable`   | so it can be the key of a map                   |
| `Textable`   | the choice's name, without the dot              |

`Signal::all` is an array of every choice, in the order written, and
`Signal::parse(text)` the choice that `toText()` writes so, a `Signal?`, of
a `Text` or `Bytes`. An `enum` that is given an `all` or a `parse` of its own
has that one instead.

It is otherwise a union like any other: made as `Signal.red` or `.red`,
taken apart with `match`, and extended with functions of its own. Since
it already has `equals`, `less`, `hashValue` and `toText`, it cannot be
given others; declare a `union` to write them yourself. A choice that
holds something, `.box(I64)`, also needs a `union`.

## What a struct or a union is of

A struct or a union is `Equatable`, `Hashable` and `Textable` without
being told, where all of its fields are. It is written as it is made,
and equal to another that is made the same.

```typescript
struct Point { .x:I64, .y:I64 }

union Shape { .dot(Point), .line(from:Point, to:Point), .blank }

struct Named<T> { .name:Text, .value:T }

struct Handler { .run:(I64):I64 }

let main() {
  let p = Point(x: 1, y: 2)
  say("0: ", p)
  say("1: ", p == Point(x: 1, y: 2), " ", p == Point(x: 2, y: 1))
  say("2: ", Shape.line(from: p, to: Point(x: 3, y: 4)))
  say("3: ", [Shape.dot(p), .blank])
  let seen = [p: "start"]
  say("4: ", seen[Point(x: 1, y: 2)])
  say("5: ", [Named(name: "pi", value: 3.14)])
  say("6: ", Handler(run: { $0 + 1 }).run(41))
}
```

```text
0: Point(x: 1, y: 2)
1: true false
2: line(from: Point(x: 1, y: 2), to: Point(x: 3, y: 4))
3: [dot(Point(x: 1, y: 2)), blank]
4: some("start")
5: [Named(name: "pi", value: 3.14)]
6: 42
```

| Trait       | For a struct or a union                                    |
| ----------- | ---------------------------------------------------------- |
| `Equatable` | equal when the fields are; of a union, of the same choice too |
| `Hashable`  | from its fields, so it can be a key of a map or in a set   |
| `Textable` | as it is made: `Point(x: 1, y: 2)`, a choice without the dot |

- A field is written as `say` writes it in an array: `"pi"` in quotes.
  A choice that holds nothing is its name, `blank`, as `nil` is.
- A generic one is of a trait where its type arguments make the fields
  so: `Named<Float64>` is `Textable`, and a `Named<Handler>` would not
  be.
- A field that is of none, a function most often, keeps the type out of
  that trait: `Handler` cannot be printed, compared or made a key, and
  saying so is an error, as before.
- What the program writes itself is used instead: `extend
  Point:Textable` with a `toText` of its own, or a function `equals`,
  `hashValue` or `toText` in any `extend Point`.
- `Comparable` is not among them: no order of the fields is the one
  every program wants. Say how with `extend Point:Comparable`.

## `typealias`

`typealias` gives a type that exists another name. It makes no new type:
the two names can be used for each other everywhere, and `Type.name` is
the one name the type has. The standard library has one of its own:
`String` is another name of [`Text`](Text.md).

```typescript
struct Point { .x:I64, .y:I64 }

typealias Path = [Point]
typealias Try<T> = Result<T, Text>

let first(p:Path):Try<Point> {
  if p.count == 0 { .err("empty") } else { .ok(p[0]) }
}

let main() {
  let path:Path = [Point(1, 2)]
  if let .ok(p) = first(path) { say("0: ", p.x) }
  say("1: ", Path.name)
  say("2: ", Try<I64>.name)
}
```

```text
0: 1
1: [Point]
2: Result<Int64, Text>
```

An alias declared `recursive typealias` may name itself in what it holds.
It then stands for a type without end, as a
[`recursive union`](union.md#recursive) does, but with no choice to wrap
a value in. A von Neumann number is the set of those before it, zero the
empty set:

```typescript
recursive typealias VI = [VI:]

let next(n:VI):VI { n | [n:] }

let main() {
  let zero:VI = [:]
  let one:VI = [zero:]
  let two:VI = [zero:, one:]
  say("0: ", two)
  say("1: ", two == next(one), " ", two.has(one))
  say("2: ", next(next(two)).count)
  say("3: ", VI.name)
}
```

```text
0: [[:]:, [[:]:]:]
1: true true
2: 4
3: [VI:]
```

- Without `recursive` it is an error, `` `VI` names itself: declare it
  `recursive typealias VI` ``.
- Two such types are one where they are alike all the way down:
  `[[VI:]:]` is a `VI`, and a `VI` is a `[VI:]`, which is what its name
  shows.
- The alias is an array, a map, a set or another type with arguments,
  such as a tuple or a struct of yours:
  `recursive typealias Tree = (I64, [Tree])`.
  It cannot be an optional, a link or a function, nor have type
  parameters, and `typealias A = A` is an error.
- Two aliases may name each other, and both are then `recursive`:
  `recursive typealias Forest = [Tree]` and
  `recursive typealias Tree = [Text:Forest]`.
- An array names itself as well as a set does,
  `recursive typealias VA = [VA]`, but an array keeps order and repeats:
  `[one, zero]` is not the `two` that `[zero, one]` is.
  [vonNeumannInt.tsugi](../examples/vonNeumannInt.tsugi) does both.

## Generic types

A struct, a union and an alias may have type parameters, written after
the name. The arguments are worked out from the values and from what is
wanted, or written out.

```typescript
struct Pair<A, B> { .first:A, .second:B }

recursive union Tree<T> { .node(Tree<T>, T, Tree<T>), nil }

let size<T>(t:Tree<T>):I64 {
  match t {
    .node(l, _, r) => size(l) + 1 + size(r),
    nil => 0,
  }
}

let main() {
  let p = Pair("one", 1)
  let t:Tree<Text> = .node(nil, p.first, nil)
  say("0: ", size(t))
  say("1: ", size(Tree<I64>.nil))
  say("2: ", Pair<Text, I64>.name)
}
```

```text
0: 1
1: 0
2: Pair<Text, Int64>
```

## Writing a type

| Written                  | Means                                              |
| ------------------------ | -------------------------------------------------- |
| `Name`                   | a standard or declared type                        |
| `Name<A, B>`             | a generic type with its arguments                  |
| `module.Name`            | a type declared in an imported module              |
| `[T]`                    | `Array<T>`                                         |
| `[K:V]`                 | `Dict<K, V>`                                        |
| `[T:]`                   | `Set<T>`                                           |
| `T?`                     | `Option<T>`; applies to the type just before it    |
| `(A, B)` `(a:A, b:B)`  | a tuple, two members to eight                      |
| `(A, B):R` `(A):()`    | a function, and one that returns nothing           |
| `( Type )`               | the type itself, for grouping: `((A):R)?`          |
| `Self`                   | inside a trait, an extension or a type's own fields, the type itself |

A type's name begins with a capital letter, and nothing else does:
variables, functions, fields, choices and modules are lower case.

## The name of a type

`Type.name` is the name of a type as a `Text`, and inside a generic
function `T.name` is the name of what `T` is there.

```typescript
let describe<T>(x:T):Text { "a " ++ T.name }

let main() {
  say("0: ", I64.name)
  say("1: ", [Text:I64?].name)
  say("2: ", (I64, Bool).name)
  say("3: ", describe(1.5))
  say("4: ", describe([nil]))
}
```

```text
0: Int64
1: [Text:Int64?]
2: (Int64, Bool)
3: a Float64
4: a [Nil]
```

For that reason no choice of a union can be called `name`.

## What types do not do

- Nothing is converted without being asked: `1 + 2.0` is an error, and
  `F64(1) + 2.0` is not.
- There are no subtypes and no inheritance. A value of a union is one of
  its choices; what several types have in common is a [trait](trait.md).
- There is no `null`: a value that may be missing has the type `T?`, and
  must be looked at before it is used.

The rules are stated in full in the [reference](reference.md#types).
