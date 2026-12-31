# Any

`Any` holds a value of any type, with its type. `Any(x)` puts `x` in one,
and `a as T` takes it out again as a `T?`, which is `nil` if what `a`
holds is not a `T`.

Do not use it. A program that reaches for `Any` nearly always has a type
that says what it means, and the checker can then hold it to that. With
`Any`, a mistake the checker would have found becomes a `nil` at run time,
or one never noticed. tsugi has it as it has a [link](Link.md): a thing
that can be done, made plain where it is done, and not made easy. The
[sections below](#instead-of-any) show what to write instead in the
cases where `Any` tempts most.

```typescript
struct Point { .x:I64, .y:I64 }

let main() {
  let things = [Any(42), Any("forty-two"), Any(Point(x: 4, y: 2))]
  say("0: ", things)
  say("1: ", things[0] as I64, " ", things[1] as I64)
  say("2: ", (things[0] as I64 ?? 0) + 1)
  say("3: ", things[2].typeName)
  if let p = things[2] as Point { say("4: ", p.x + p.y) }
}
```

```text
0: [42, "forty-two", Point(x: 4, y: 2)]
1: some(42) nil
2: 43
3: Point
4: 6
```

| Written      | Result  | Does                                           |
| ------------ | ------- | ---------------------------------------------- |
| `Any(x)`     | `Any`   | holds `x`, a value of any type, with its type  |
| `a as T`     | `T?`    | what `a` holds, if it is a `T`; or else `nil`  |
| `a.typeName` | `Text`  | the name of its type, as `T.name` gives it     |
| `a.toText()` | `Text`  | what `a` holds, as `say` writes it             |

- Nothing becomes an `Any` by itself: `Any(x)` is always written, as
  `.some(x)` is for an optional. `let xs:[Any] = [1, "a"]` is an error.
  `Any(a)` of an `Any` is `a` itself; an `Any` never holds another.
- `a as T` asks for that type and no other: an `Any` that holds an `Int32`
  gives `nil` for `as I64`. It converts nothing; `I64(x)` does that.
  `a as Any` is an error, and so is `as` of anything but an `Any` or a
  [value of a trait](trait.md#a-trait-as-a-type).
- `as` binds less tightly than a range and more than `??`:
  `a as I64 ?? 0` is `(a as I64) ?? 0`. A `?` written against the type is
  the type's, `a as I64?`, and one with space around it is not.
- What an `Any` holds is a value, as a variable's is: what is put in is a
  copy, and so is what is taken out. Changing either changes nothing
  else.
- An `Any` writes what it holds as `say` would, and between quotes in a
  collection as the collection would. A value that cannot be written, a
  function or a struct with one in it, is written as the name of its type
  between angle brackets: `<Handler>`.
- An `Any` is not `Equatable`, `Comparable` or `Hashable`: two cannot be
  compared, sorted, kept in a set or made the keys of a map. Values of
  [`Equatable` or `Hashable`](trait.md#equal-and-as-a-key) as a type can, all
  but sorted: `[Hashable:Text]` has keys of many types.
- A [World](World.md) hands back an `Any` as what it holds.

## What it costs

- The checker no longer knows what a value is. Where a program would have
  been refused, it now runs, and the mistake is a `nil` from `as`, which
  `??` may well hide.
- Each place that takes values out asks type by type, `if let n = a as
  I64 { ... }`, and nothing tells it when a new type is put in. A
  [`match`](tour.md#unions-and-match) on a union is told.
- What can be done with the values is what every type can do, which is
  little: an `Any` cannot be added, compared or sorted.
- Each value is kept in a box of its own, which takes memory and time.

## Instead of `Any`

### Values of a few kinds: a union

An array of numbers, texts and flags is an array of a
[union](union.md) of them. A `match` must cover every kind, and adding
one makes the checker say where it is not yet handled.

```typescript
union Item { .number(I64), .words(Text), .flag(Bool) }

let describe(item:Item):Text {
  match item {
    .number(n) => `the number ${n}`,
    .words(s) => `the words "${s}"`,
    .flag(b) => if b { "yes" } else { "no" },
  }
}

let main() {
  let items:[Item] = [.number(42), .words("hello"), .flag(true)]
  for item in items { say(describe(item)) }
}
```

```text
the number 42
the words "hello"
yes
```

### Values that do the same thing: a trait

Values of different types that are used the same way share a
[trait](trait.md), and a generic function takes any of them. To keep them
together, use the trait [as a type](trait.md#a-trait-as-a-type): a `[Shape]`
holds them all, and the checker knows what each can do.

```typescript
struct Circle { .r:F64 }
struct Square { .side:F64 }

trait Shape { let .area():F64 }
extend Circle:Shape { let .area():F64 { 3.0 * .r * .r } }
extend Square:Shape { let .area():F64 { .side * .side } }

let report<S:Shape>(name:Text, s:S):Text { `${name}: ${s.area()}` }

let main() {
  say("0: ", report("circle", Circle(r: 1.0)))
  say("1: ", report("square", Square(side: 2.0)))
  let shapes:[Shape] = [Circle(r: 2.0), Square(side: 3.0)]
  say("2: ", shapes.map { $0.area() })
}
```

```text
0: circle: 3.0
1: square: 4.0
2: [12.0, 9.0]
```

### A function that takes anything: a type parameter

A function that takes a value of any type takes a `T`, and asks of it
what it needs: here, that it can be written.

```typescript
let shown<T:Textable>(label:Text, x:T):Text { `${label} = ${x}` }

let main() {
  say(shown("n", 42))
  say(shown("xs", [1, 2, 3]))
}
```

```text
n = 42
xs = [1, 2, 3]
```

### Data of no fixed shape: JSON

Settings, messages and documents read from outside are
[`JSON`](JSON.md), or [`SION`](SION.md) where they hold more kinds of
value. Each kind is a choice of its own, and a missing or mistyped field
is `nil` where it is asked for.

```typescript
let main() {
  let settings = JSON::parse(`{"name": "tsugi", "port": 8080}`)
  say("0: ", settings["name"].text ?? "none")
  say("1: ", settings["port"].number ?? 0.0)
  say("2: ", settings["debug"].bool ?? false)
}
```

```text
0: tsugi
1: 8080.0
2: false
```

### Fields of different types: a struct

A record whose fields are known is a [struct](struct.md), with defaults
for those that may be left out, rather than a `[Text:Any]`.

```typescript
struct Config { .name:Text, .port:I64 = 80, .debug:Bool = false }

let main() {
  let c = Config(name: "tsugi", port: 8080)
  say("0: ", c.name, " ", c.port, " ", c.debug)
}
```

```text
0: tsugi 8080 false
```

### A value that may be missing: an optional

Where a value may be absent, its type is [`T?`](Optional.md), not an
`Any` that may hold nothing.

### A type that holds itself: `recursive`

A set of sets of its own kind is `recursive typealias VI = [VI:]`, and a
tree a `recursive struct` or a `recursive union`. See
[type.md](type.md#typealias) and [union.md](union.md#recursive).

## When it is the thing to use

Where parts of a program that do not know each other's types hand values
through a part that knows none of them: what plugins leave for one
another under names, a cache of whatever was worked out. Keep the `Any`s
inside that part, and give the rest typed functions to it.

```typescript
// What plugins leave for one another, each under a name only they agree on.
var board:[Text:Any] = [:]

let leave<T>(name:Text, x:T) { board[name] = Any(x) }

let pick<T>(name:Text):T? {
  if let a = board[name] { a as T } else { nil }
}

let main() {
  leave("count", 3)
  leave("title", "Report")
  let count:I64? = pick("count")
  let wrong:Text? = pick("count")
  say("0: ", count, " ", wrong)
  say("1: ", board)
}
```

```text
0: some(3) nil
1: ["count": 3, "title": "Report"]
```
