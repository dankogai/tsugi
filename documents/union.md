# union

A `union` is a type whose values are one of several choices. A choice is
declared with a dot and a lower-case name, and may hold fields.

```tsugi
union Shape {
  .circle(I64),
  .rect(I64, I64),
  .empty,
}

fn area(s: Shape): I64 {
  match s {
    .circle(r) => 3 * r * r,
    .rect(w, h) => w * h,
    .empty => 0,
  }
}

fn main() {
  let s: Shape = .rect(3, 4)
  say(area(s))
  say(area(.circle(2)))
  let t = Shape.empty
  say(area(t))
}
```

```text
12
12
0
```

## Making one

A choice makes a value of its union.

| Written              | Where                                               |
| -------------------- | --------------------------------------------------- |
| `.rect(3, 4)` `.empty` | where the union is already what is wanted         |
| `Shape.rect(3, 4)` `Shape.empty` | anywhere                                |

A union is wanted by a declared type, whether of a variable, a parameter,
a field or a result; by the other side of `==`; by the other branch of an
`if` or a `match`; and by the other elements of an array.

```tsugi
enum Color { .red, .green }

fn name(c: Color): Bytes { if c == .red { "stop" } else { "go" } }

fn main() {
  let a: Color = .red
  let b = Color.green
  say(name(a))
  say(name(.green))
  say([Color.red, .green])
  say(b == .green)
  let c = if b == a { Color.red } else { .green }
  say(c)
}
```

```text
stop
go
[red, green]
true
green
```

Where nothing says which union is meant, as in `let c = .red`, the dot
alone is an error, and the compiler asks for `Color.red`.

Inside a function that has `self`, `.name` also means `self.name`. It is
a choice when the union that is wanted has one of that name, and
`self.name` otherwise:

```tsugi
union State { .idle, .busy(I64) }

struct Worker { .state: State, .jobs: I64 }

extend Worker {
  fn start(self) { .state = .busy(.jobs) }
  fn stop(self) { .state = .idle }
  fn isIdle(self): Bool { .state === .idle }
}

fn main() {
  let w = Worker(.idle, 3)
  w.start()
  say(w.isIdle())
  w.stop()
  say(w.isIdle())
}
```

```text
false
true
```

## Taking one apart

`match` has an arm for each choice, and must cover them all. In a pattern
a choice is always written with the dot alone, since the type of what is
matched is known; a name without a dot binds whatever is there, and `_`
fits anything.

```tsugi
union Expr {
  .num(I64),
  .add(Expr, Expr),
  .mul(Expr, Expr),
}

fn eval(e: Expr): I64 {
  match e {
    .num(n) => n,
    .add(.num(0), x) => eval(x),
    .add(a, b) => eval(a) + eval(b),
    .mul(a, b) => eval(a) * eval(b),
  }
}

fn main() {
  let e: Expr = .add(.num(1), .mul(.num(2), .num(3)))
  say(eval(e))
  if let .add(first, _) = e { say(eval(first)) }
}
```

```text
7
1
```

A union may refer to itself, as `Expr` does, and to types declared later.

## Named fields

A choice's fields can have names instead of positions. They are then
given in order or by name, a field with a default can be left out, and a
pattern names only the fields it wants.

```tsugi
union Node {
  .leaf(value: I64),
  .call(name: Bytes, args: [Node], note: Bytes? = nil),
}

fn describe(n: Node): Bytes {
  match n {
    .leaf(value: v) => v.text(),
    .call(name: f, args: a) => f ++ " with " ++ a.count.text(),
  }
}

fn main() {
  say(describe(.call(args: [.leaf(1)], name: "f")))
  say(describe(.call("g", [])))
}
```

```text
f with 1
g with 0
```

## `nil`

One choice of a union may be `nil`, the choice that stands for nothing.
It is written without a dot, and holds no fields.

```tsugi
union List<T> { .cons(T, List<T>), nil }

fn length<T>(l: List<T>): I64 {
  match l {
    .cons(_, rest) => 1 + length(rest),
    nil => 0,
  }
}

fn main() {
  let l: List<I64> = .cons(1, .cons(2, nil))
  say(length(l))
  let none: List<Bytes> = nil
  say(length(none))
  say(length(List<I64>.nil))
}
```

```text
2
0
0
```

The standard `T?` is such a union, `union Option<T> { .some(T), nil }`;
see [Optional.md](Optional.md). Where no union is wanted, `nil` is the
one value of the type `Nil`.

## Generic unions

`List<T>` above has a type parameter. The type arguments of a value are
worked out from its fields and from what is wanted; when neither says, as
for an empty list, they are written: `List<I64>.nil`.

## The same word in two unions

A choice belongs to its union, so two unions can use the same word, and a
pattern never needs the name of a module.

```tsugi
union Door { .open, .closed }
union File { .open(Bytes), .missing }

fn main() {
  let d = Door.open
  let f = File.open("notes.txt")
  match d {
    .open => say("come in"),
    .closed => say("knock"),
  }
  match f {
    .open(name) => say(name),
    .missing => say("no file"),
  }
}
```

```text
come in
notes.txt
```

## Functions and traits

A union is extended like any type, and is `Equatable`, `Printable` and
the rest once it says how. `===` is there from the start: two values are
identical when they are the same object, or the same choice without
fields.

```tsugi
union Shape { .circle(I64), .square(I64) }

extend Shape: Printable {
  fn text(self): Bytes {
    match self {
      .circle(r) => "circle of " ++ r.text(),
      .square(s) => "square of " ++ s.text(),
    }
  }
}

extend Shape {
  fn grown(self): Shape {
    match self {
      .circle(r) => .circle(r + 1),
      .square(s) => .square(s + 1),
    }
  }
}

fn main() {
  say(Shape.circle(1).grown())
  say([Shape.square(2), .circle(3)])
}
```

```text
circle of 2
[square of 2, circle of 3]
```

A union whose choices hold nothing is better declared an `enum`, which
has all of that without being told; see [type.md](type.md#enum).

The rules are stated in full in the [reference](reference.md#unions).
