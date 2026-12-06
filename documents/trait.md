# trait

A `trait` names what a type may promise to have: functions and
properties, without bodies. `extend Type: Trait` keeps the promise, and a
generic function can then ask for it.

```tsugi
trait Described {
  fn describe(self): Bytes
}

struct Point { .x: I64, .y: I64 }

extend Point: Described {
  fn describe(self): Bytes { "a point at " ++ .x.text() ++ "," ++ .y.text() }
}

extend Bool: Described {
  fn describe(self): Bytes { if self { "yes" } else { "no" } }
}

fn announce<T: Described>(x: T) { say("this is " ++ x.describe()) }

fn main() {
  announce(Point(1, 2))
  announce(true)
  say(Point(3, 4).describe())
}
```

```text
this is a point at 1,2
this is yes
a point at 3,4
```

## What a trait can ask for

| Written in the trait        | Asks the type for                            |
| --------------------------- | -------------------------------------------- |
| `fn name(self, a: A): R`    | a function called on a value, `x.name(a)`    |
| `fn name(a: A): R`          | a function of the type, `T::name(a)`         |
| `let .name: R`              | a property that is read, `x.name`            |
| `var .name: R`              | a property that is read and assigned to      |

`Self` in a trait stands for the type that implements it.

```tsugi
trait Shape {
  let .area: I64
  var .side: I64
  fn unit(): Self
  fn bigger(self, other: Self): Bool
}

struct Square { .s: I64 }

extend Square: Shape {
  let .area: I64 { .s * .s }
  var .side: I64 {
    get { .s }
    set { .s = newValue }
  }
  fn unit(): Square { Square(1) }
  fn bigger(self, other: Square): Bool { .area > other.area }
}

fn grown<T: Shape>(x: T): T {
  x.side = x.side + 1
  x
}

fn main() {
  let u = Square::unit()
  let g = grown(Square(2))
  say(g.area)
  say(g.bigger(u))
}
```

```text
9
true
```

An extension that names a trait gives the type everything the trait asks
for, each with the trait's signature, and nothing else. What it gives
becomes the type's own, so `Square(2).area` works without any trait in
sight. A `let` property in a trait is also met by a `var` one.

## Bounds

A type parameter followed by `: Trait` takes only types that implement
it, and inside the function what the trait asks for can be used on it.
Several traits are joined with `+`. A function of the type is reached
through the parameter: `T::zero()`.

```tsugi
trait Zero {
  fn zero(): Self
}

trait Plus {
  fn plus(self, other: Self): Self
}

extend Int64: Zero {
  fn zero(): I64 { 0 }
}

extend Int64: Plus {
  fn plus(self, other: I64): I64 { self + other }
}

extend Bytes: Zero {
  fn zero(): Bytes { "" }
}

extend Bytes: Plus {
  fn plus(self, other: Bytes): Bytes { self ++ other }
}

fn total<T: Zero + Plus>(xs: [T]): T {
  var sum = T::zero()
  for x in xs { sum = sum.plus(x) }
  sum
}

fn main() {
  say(total([1, 2, 3]))
  say(total(["a", "b", "c"]))
}
```

```text
6
abc
```

Which extension runs is settled when the program is compiled, from the
type `T` turns out to be; nothing is looked up while it runs.

## Generic types

An extension of a generic type covers all its arguments at once, and
says what it needs of them.

```tsugi
union List<T> { .cons(T, List<T>), nil }

extend List<T: Printable>: Printable {
  fn text(self): Bytes {
    match self {
      .cons(head, nil) => head.text(),
      .cons(head, rest) => head.text() ++ " then " ++ rest.text(),
      nil => "nothing",
    }
  }
}

fn main() {
  let l: List<I64> = .cons(1, .cons(2, .cons(3, nil)))
  say(l)
  say(List<Bytes>.nil)
}
```

```text
1 then 2 then 3
nothing
```

## The standard traits

Four traits are known to every program, and stand behind operators,
`say` and maps:

```
trait Equatable  { fn equals(self, b: Self): Bool }
trait Comparable { fn less(self, b: Self): Bool }
trait Hashable   { let .hashValue: I64 }
trait Printable  { fn text(self): Bytes }
```

| Trait        | Gives a type                                  |
| ------------ | --------------------------------------------- |
| `Equatable`  | `==` and `!=`                                 |
| `Comparable` | `<`, `<=`, `>` and `>=`                       |
| `Hashable`   | use as the key of a map, with `Equatable`     |
| `Printable`  | `say`, `print`, `warn` and `x.text()`         |

```tsugi
struct Version { .major: I64, .minor: I64 }

extend Version: Equatable {
  fn equals(self, b: Version): Bool {
    .major == b.major && .minor == b.minor
  }
}

extend Version: Comparable {
  fn less(self, b: Version): Bool {
    .major < b.major || (.major == b.major && .minor < b.minor)
  }
}

extend Version: Hashable {
  let .hashValue: I64 { .major * 1000 + .minor }
}

extend Version: Printable {
  fn text(self): Bytes { .major.text() ++ "." ++ .minor.text() }
}

fn main() {
  let a = Version(1, 2)
  let b = Version(1, 10)
  say(a)
  say(a == b)
  say(a < b)
  say(a >= b)
  let names = [a: "old", b: "new"]
  say(names[Version(1, 10)])
  say([b, a])
}
```

```text
1.2
false
true
false
some(new)
[1.10, 1.2]
```

The numbers, `Bool` and `Bytes` implement all four, except that the
floats are not `Hashable`. Arrays, tuples and optionals implement each
when what they hold does, an [`enum`](type.md#enum) implements all four
without being told, and a struct or union none until the program says
how.

## What a trait does not have

- A trait has no type parameters, no default bodies and no parent
  traits, and its functions have no type parameters of their own.
- A trait is not a type: there is no value "of some `Described`", only
  generic functions over types that implement it.
- A type has one function of each name, so it cannot implement two
  traits that ask for the same one.
- A trait is implemented for a type at most once in a program.

The rules are stated in full in the [reference](reference.md#traits).
