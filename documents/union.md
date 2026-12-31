# union

A `union` is a type whose values are one of several choices. A choice is
declared with a dot and a lower-case name, and may hold fields.

```typescript
union Shape {
  .circle(I64),
  .rect(I64, I64),
  .empty,
}

let area(s:Shape):I64 {
  match s {
    .circle(r) => 3 * r * r,
    .rect(w, h) => w * h,
    .empty => 0,
  }
}

let main() {
  let s:Shape = .rect(3, 4)
  say("0: ", area(s))
  say("1: ", area(.circle(2)))
  let t = Shape.empty
  say("2: ", area(t))
}
```

```text
0: 12
1: 12
2: 0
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

```typescript
enum Color { .red, .green }

let name(c:Color):Text { if c == .red { "stop" } else { "go" } }

let main() {
  let a:Color = .red
  let b = Color.green
  say("0: ", name(a))
  say("1: ", name(.green))
  say("2: ", [Color.red, .green])
  say("3: ", b == .green)
  let c = if b == a { Color.red } else { .green }
  say("4: ", c)
}
```

```text
0: stop
1: go
2: [red, green]
3: true
4: green
```

Where nothing says which union is meant, as in `let c = .red`, the dot
alone is an error, and the compiler asks for `Color.red`.

Inside a function that has `self`, `.name` also means `self.name`. It is
a choice when the union that is wanted, or an
[optional](Optional.md#where-one-is-wanted) of which is wanted, has one of
that name, and `self.name` otherwise:

```typescript
union State { .idle, .busy(I64) }

struct Worker { .state:State, .jobs:I64 }

extend Worker {
  var .start() { .state = .busy(.jobs) }
  var .stop() { .state = .idle }
  let .isIdle():Bool { .state === .idle }
}

let main() {
  var w = Worker(.idle, 3)
  w.start()
  say("0: ", w.isIdle())
  w.stop()
  say("1: ", w.isIdle())
}
```

```text
0: false
1: true
```

## Taking one apart

[`match`](flowcontrol.md#match) has an arm for each choice, and must cover them
all. Its arms
are of one type; beside an arm that is `nil`, the others are made
[optionals](Optional.md#one-or-nil). In a pattern
a choice is always written with the dot alone, since the type of what is
matched is known; a name without a dot binds whatever is there, and `_`
fits anything. `.add` alone, with no parentheses, is an `.add` of whatever
fields.

```typescript
recursive union Expr {
  .num(I64),
  .add(Expr, Expr),
  .mul(Expr, Expr),
}

let eval(e:Expr):I64 {
  match e {
    .num(n) => n,
    .add(.num(0), x) => eval(x),
    .add(a, b) => eval(a) + eval(b),
    .mul(a, b) => eval(a) * eval(b),
  }
}

let main() {
  let e:Expr = .add(.num(1), .mul(.num(2), .num(3)))
  say("0: ", eval(e))
  if let .add(first, _) = e { say("1: ", eval(first)) }
}
```

```text
0: 7
1: 1
```

Covering them all is looked at as deep as the patterns go. Without the arm
`.add(a, b)` the error is `` `match` does not cover `.add(.num(_), _)` ``,
where the `_` of `.num` is a number other than the `0` that has an arm.

An arm may ask for more than its pattern can say, after `if`. If the answer is
false, the arms after it are tried:

```typescript
union Shape { .circle(I64), .rect(I64, I64) }

let kind(s:Shape):Text {
  match s {
    .rect(w, h) if w == h => "square"
    .rect(_, _) => "rectangle"
    .circle(r) if r > 10 => "big circle"
    .circle(_) => "circle"
  }
}

let main() {
  say("0: ", kind(.rect(2, 2)))
  say("1: ", kind(.rect(2, 3)))
  say("2: ", kind(.circle(4)))
}
```

```text
0: square
1: rectangle
2: circle
```

Such an arm covers nothing: without `.rect(_, _)` the error is
`` `match` does not cover `.rect(_, _)`: an arm with an `if` covers nothing ``.

One arm may have several patterns, with `|` between them, and is taken if any
of them fits:

```typescript
enum Color { .red, .orange, .green, .blue }

union Shape { .circle(r:I64), .square(side:I64), .rect(w:I64, h:I64) }

let warm(c:Color):Bool {
  match c {
    .red | .orange => true
    .green | .blue => false
  }
}

let width(s:Shape):I64 {
  match s {
    .square(n) | .rect(w: n) => n
    .circle(r) => r * 2
  }
}

let size(n:I64):Text {
  match n {
    0 | 1 => "small"
    2...9 | 11 => "middling"
    _ => "large"
  }
}

let main() {
  say("0: ", Color::all.map(warm))
  say("1: ", width(.square(3)), " ", width(.rect(4, 5)))
  say("2: ", [1, 11, 12].map(size))
}
```

```text
0: [true, true, false, false]
1: 3 4
2: ["small", "middling", "large"]
```

Each of them binds the same names, of the same types, for the body cannot
know which one it was. They can stand inside another pattern too,
`.some(.red | .orange)`, and an `if` after them is asked whichever fits.

A union may refer to itself, as `Expr` does, and to types declared later.

## Named fields

A choice's fields can have names instead of positions. They are then
given in order or by name, a field with a default can be left out, and a
pattern names only the fields it wants. A default may use the fields before it,
by their names: `.rect(w:F64, h:F64 = w)`.

```typescript
recursive union Node {
  .leaf(value:I64),
  .call(name:Text, args:[Node], note:Text? = nil),
}

let describe(n:Node):Text {
  match n {
    .leaf(value: v) => v.toText(),
    .call(name: f, args: a) => f ++ " with " ++ a.count.toText(),
  }
}

let main() {
  say("0: ", describe(.call(args: [.leaf(1)], name: "f")))
  say("1: ", describe(.call("g", [])))
}
```

```text
0: f with 1
1: g with 0
```

## `nil`

One choice of a union may be `nil`, the choice that stands for nothing.
It is written without a dot, and holds no fields.

```typescript
recursive union List<T> { .cons(T, List<T>), nil }

let length<T>(l:List<T>):I64 {
  match l {
    .cons(_, rest) => 1 + length(rest),
    nil => 0,
  }
}

let main() {
  let l:List<I64> = .cons(1, .cons(2, nil))
  say("0: ", length(l))
  let none:List<Text> = nil
  say("1: ", length(none))
  say("2: ", length(List<I64>.nil))
}
```

```text
0: 2
1: 0
2: 0
```

The standard `T?` is such a union, `union Option<T> { .some(T), nil }`;
see [Optional.md](Optional.md). Where no union is wanted, `nil` is the
one value of the type `Nil`.

## `recursive`

A union that holds a value of its own type is declared
`recursive union`, as `List` above is: a value of it may go on without
end. So is one whose values hold their own type further in, through an
array, a map, a struct or another union.

```typescript
recursive union Json {
  .null,
  .number(I64),
  .array([Json]),
}

let depth(j:Json):I64 {
  match j {
    .array(xs) => {
      var most = 0
      for x in xs { if depth(x) > most { most = depth(x) } }
      most + 1
    },
    _ => 0,
  }
}

let main() {
  say(depth(.array([.number(1), .array([.null])])))
}
```

```text
2
```

- A union that loops back to itself with no `recursive` type on the way
  is an error: `` `Json` holds a value of its own type: declare it
  `recursive union Json` ``. One `recursive` type anywhere on the loop
  is enough.
- A struct may be `recursive` too:
  [`recursive struct Tree`](struct.md#holding-its-own-type). Where no
  type of its own is wanted, a [`typealias`](type.md#typealias) can name
  itself instead: `recursive typealias Nest = [Nest]`.

## Generic unions

`List<T>` above has a type parameter. The type arguments of a value are
worked out from its fields and from what is wanted; when neither says, as
for an empty list, they are written: `List<I64>.nil`.

## The same word in two unions

A choice belongs to its union, so two unions can use the same word, and a
pattern never needs the name of a module.

```typescript
union Door { .open, .closed }
union File { .open(Text), .missing }

let main() {
  let d = Door.open
  let f = File.open("notes.txt")
  match d {
    .open => say("0: ", "come in"),
    .closed => say("1: ", "knock"),
  }
  match f {
    .open(name) => say("2: ", name),
    .missing => say("3: ", "no file"),
  }
}
```

```text
0: come in
2: notes.txt
```

## Another name for a choice

`.other = .choice` among the choices gives a choice a second name. It
makes and matches the same value, which is written by its first name: so
a choice can be renamed without breaking what was written before.

```typescript
union Shape {
  .circle(r:I64),
  .rect(w:I64, h:I64),
  .round = .circle,
}

let main() {
  let s = Shape.round(r: 2)
  say("0: ", s)
  match s {
    .round(r) => say("1: ", r),
    .rect(w, h) => say("2: ", w * h),
  }
}
```

```text
0: circle(r: 2)
1: 2
```

## A union or a trait

A union lists its kinds in one place, and a `match` is held to all of them. A
[trait as a type](trait.md#a-trait-as-a-type), `[Shape]`, lists none: any type
that has the trait can be in the array, one of another file too, and what can be
done with a value is what the trait asks for. Take the union where you know the
kinds, and the trait where others are to add theirs.

## Functions and traits

A union is extended like any type. It is `Equatable`, `Hashable` and
`Textable` where its fields are, written as it is made, `circle(1)`,
until it says otherwise, as `Shape` does here; see
[type.md](type.md#what-a-struct-or-a-union-is-of). It is `Comparable`
once it says how. `===` is there from the start: two values are
identical when they are the same object, or the same choice without
fields.

```typescript
union Shape { .circle(I64), .square(I64) }

extend Shape:Textable {
  let .toText():Text {
    match self {
      .circle(r) => `circle of ${r}`,
      .square(s) => `square of ${s}`,
    }
  }
}

extend Shape {
  let .grown():Shape {
    match self {
      .circle(r) => .circle(r + 1),
      .square(s) => .square(s + 1),
    }
  }
}

let main() {
  say("0: ", Shape.circle(1).grown())
  say("1: ", [Shape.square(2), .circle(3)])
}
```

```text
0: circle of 2
1: [square of 2, circle of 3]
```

A union whose choices hold nothing is better declared an `enum`, which
is `Comparable` too without being told; see [type.md](type.md#enum).

A union or an enum may have [constructors](struct.md#constructors), which its
name calls: `let Shape::(radius:F64):Shape { .circle(radius) }` makes
`Shape(radius: 2.0)` a circle.

## Subscripts

A union may be given a [subscript](reference.md#subscripts), as any type
may. A union is a value and has no fields to change, so the `set` of one
gives `self` another value: in it, `self` is the variable that was
assigned into.

```typescript
recursive union Tree { .leaf(I64), .node([Tree]), nil }

extend Tree {
  get ([i:I64]):Tree {
    match self {
      .node(kids) => if i < kids.count { kids[i] } else { nil },
      _ => nil,
    }
  }
  set ([i:I64])=v:Tree {
    var kids:[Tree] = []
    if let .node(old) = self { kids = old }
    while kids.count <= i { kids.push(nil) }
    kids[i] = v
    self = .node(kids)
  }
}

let main() {
  var t:Tree = nil
  t[1] = .leaf(7)
  t[0] = .node([])
  t[0][2] = .leaf(9)
  if let .leaf(n) = t[0][2] { say("0: ", n) }
  if let .node(kids) = t[0] { say("1: ", kids.count) }
  if let .leaf(n) = t[1] { say("2: ", n) }
}
```

```text
0: 9
1: 3
2: 7
```

The rules are stated in full in the [reference](reference.md#unions).
