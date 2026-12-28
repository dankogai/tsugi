# struct

A `struct` is a type whose values have every one of its fields. A field is
declared with a dot, the way it is read inside the type's own functions.

```typescript
struct Point { .x:I64, .y:I64 }

let main() {
  var p = Point(3, 4)
  say("0: ", p.x + p.y)
  p.x = 10
  say("1: ", p.x)
  let q = Point(y: 2, x: 1)
  let r = Point { x: 5, y: 6 }
  say("2: ", q.x * 10 + r.y)
}
```

```text
0: 7
1: 10
2: 16
```

## Making one

The name of the type makes a value of it. There is no `new`.

| Written                | Gives the fields                               |
| ---------------------- | ---------------------------------------------- |
| `Point(3, 4)`          | in the order declared                          |
| `Point(y: 4, x: 3)`    | by name, in any order                          |
| `Point { x: 3, y: 4 }` | by name, as a literal                          |
| `Pair<Text, I64>(...)`  | with the type arguments of a generic struct   |

Every value has a name or none has: `Point(3, y: 4)` is an error. The
values are worked out in the order the fields are declared, however they
are written. No dot is written when a field is given a value.

`Point` with nothing after it is the type, and neither a value nor a function:
`xs.map(Point)` is an error, and `xs.map { Point($0, 0) }` is what it means.

A first value with a name the type has no field of calls a function of
the type: `Celsius(fahrenheit: 212.0)` is `Celsius::fromFahrenheit(212.0)`,
if `Celsius` has that function. It gives what the function returns. Any
values after it are passed on with their names: `Complex(abs: r, arg: t)`
is `Complex::fromAbs(r, arg: t)`. With no label it is `from`, if one value is
not all of the fields: `BigFloat(x)` is `BigFloat::from(x)`, and
`BigFloat(x, precision: 64)` is `BigFloat::from(x, precision: 64)`. Either
may return a `T?` or a `Result`, where not everything makes one.

```typescript
struct Celsius { .degrees:F64 }

extend Celsius {
  let ::fromFahrenheit(f:F64):Celsius { Celsius((f - 32.0) * 5.0 / 9.0) }
  let ::fromKelvin(k:F64):Celsius? { k < 0.0 ? nil : Celsius(k - 273.15) }
}

let main() {
  say("0: ", Celsius(fahrenheit: 212.0).degrees)
  say("1: ", Celsius(degrees: 37.0).degrees)
  say("2: ", Celsius(kelvin: -1.0) == nil)
}
```

```text
0: 100.0
1: 37.0
2: true
```

In an [extension](#functions-and-properties) `Self` is the type, and makes
one as its name does: `Self(.y, .x)`.

## Constructors

A type is given another way to make one by a function of it that has no
name: `let ::(...):Self` in an extension, or `let Point::(...):Point` at the
top of a file. It is known by the names of its parameters, and a call says by
them which one it means, in any order. One whose parameter is
[written `_`](Function.md#a-parameter-with-no-name) is known by having none:

```typescript
struct Point { .x:F64, .y:F64 }

extend Point {
  let ::(_:F64):Self { Self($0, $0) }
  let ::(arg:F64, abs:F64):Self {
    Self(abs * F64::cos(arg), abs * F64::sin(arg))
  }
  let ::(axis:Text):Self? {
    match axis { "x" => Self(1.0, 0.0), "y" => Self(0.0, 1.0), _ => nil }
  }
}

let main() {
  say("0: ", Point(abs: 2.0, arg: 0.0))
  say("1: ", Point(axis: "y"))
  say("2: ", Point(axis: "z"))
  say("3: ", Point(3.0, 4.0))
  say("4: ", Point(5.0))
}
```

```text
0: Point(x: 2.0, y: 0.0)
1: some(Point(x: 0.0, y: 1.0))
2: nil
3: Point(x: 3.0, y: 4.0)
4: Point(x: 5.0, y: 5.0)
```

- It returns a `Self`, or a `Self?` or a `Result<Self, E>` where not
  everything makes one, and is always declared with `let`.
- A type may have several, as long as no call could be of two of them, or of
  one and of the fields or a function `from...`: that is an error where the
  second is declared. The types of what is given do not tell them apart, only
  the names do, and how many are given with none. So `::(_:F64)`,
  `::(degrees:F64)` and `::(turns:F64)` are three, and `::(_:F64)` and
  `::(_:Text)` are one too many.
- What is given with no name comes first: `::(_:F64, scaled:F64)` is called
  `Point(2.0, scaled: 3.0)`.
- Its last parameters may have default values. None is variadic, since what
  is variadic is given without a name, and none is declared `var`.
- [Unions and enums](union.md) may have them too, and so may the types of the
  library and those that are built in.
- `export` is written before it as before any
  [function of a type](reference.md#modules).
- One with only `_`, called `Point(x)`, does what a function `::from` does, and
  a type has one or the other. It is for the file that declares a struct to say
  if it takes as many values as the struct's fields do, as `::(_:F64, _:F64)`
  would here; and what the library's own types make of `T(x)` is not to be
  changed.

One whose parameters have the names of all the fields takes their place:
`Even(4)` and `Even(n: 4)` both call it below, so it can look at what it is
given. Its body makes the value with braces, which fill the fields themselves.

```typescript
struct Even { .n:I64 }

extend Even {
  let ::(n:I64):Self? { n % 2 == 0 ? Self { n: n } : nil }
}

let main() {
  say("0: ", Even(4))
  say("1: ", Even(n: 3))
}
```

```text
0: some(Even(n: 4))
1: nil
```

- Only the file that declares the struct may do that, and then only that file
  may write the braces, `Even { n: 3 }`.
- Only that file may change a field of one either: `e.n = 3`, `e.xs.push(1)`
  and `e.at.x = 0` are errors in any other, through a link and in an extension
  too. Another file calls the functions and sets the properties that this one
  gives the type, gives a `var` another value, `e = f`, and changes a copy.
- If the constructor is not exported and the struct is, no other file can make
  one but by the functions that the file exports.
- With no names, what is given goes to its parameters in the order it has them.

### One that a trait asks for

A [trait](trait.md) asks for a constructor as it asks for any function, with
no body. What is generic can then make a value of a type it does not know, by
the name of the type parameter, and so can what the trait's own extension
gives, by the name `Self`.

```typescript
trait Counted { let ::(count:I64):Self }

struct Plain { .count:I64 }
extend Plain:Counted {}

struct Stars { .text:Text }
extend Stars:Counted {
  let ::(count:I64):Self { Self("*".repeated(count)) }
}

extend Counted {
  let .next(n:I64):Self { Self(count: n + 1) }
}

let make<T:Counted>(n:I64):T { T(count: n) }

let main() {
  let a:Plain = make(3)
  let b:Stars = make(3)
  say("0: ", a)
  say("1: ", b)
  say("2: ", b.next(4))
  say("3: ", Stars(count: 2))
}
```

```text
0: Plain(count: 3)
1: Stars(text: "***")
2: Stars(text: "*****")
3: Stars(text: "**")
```

- A struct that has a field of each name that the trait asks for, and a default
  for every other field, keeps the promise as it is, as `Plain` does. So does a
  type that has such a constructor already.
- Any other type gives one in the extension, and the type then has it like
  any constructor of its own.
- The names must be the ones asked for, and the types too. What it returns is
  a `Self`, a `Self?` or a `Result<Self, E>`, whichever the trait says; the
  fields of a struct do for each of them.
- It has no default values: the function that keeps the promise may.

## Defaults

A field may have a default, and can then be left out. The default is
worked out anew for each value, so two structs never share one array.

```typescript
struct Counter { .name:Text, .n:I64 = 0, .log:[I64] = [] }

let main() {
  var a = Counter("a")
  let b = Counter(name: "b", n: 5)
  a.log.push(1)
  say("0: ", a.n + b.n)
  say("1: ", a.log.count + b.log.count)
}
```

```text
0: 5
1: 1
```

A default may use the fields declared before it, written with their dots:

```typescript
struct Box { .w:F64, .h:F64 = .w, .area:F64 = .w * .h }

let main() {
  say("0: ", Box(w: 2.0))
  say("1: ", Box(w: 2.0, h: 3.0))
}
```

```text
0: Box(w: 2.0, h: 2.0, area: 4.0)
1: Box(w: 2.0, h: 3.0, area: 6.0)
```

It is worked out as the value is made, and only then: to give `.w` another value
later does not change `.area`. For what always follows from the others there are
[properties](#functions-and-properties).

## A variadic last field

The last field may take all the values that are left, as an array.

```typescript
struct Path { .name:Text, .closed:Bool = false, .points:I64... }

let main() {
  let a = Path("a", true, 1, 2, 3)
  let b = Path(name: "b", 4, 5)
  let c = Path("c")
  say("0: ", a.points)
  say("1: ", b.points)
  say("2: ", c.points.count)
}
```

```text
0: [1, 2, 3]
1: [4, 5]
2: 0
```

## Generic structs

A struct may have type parameters, which are worked out from the values
it is made of, or written after the name.

```typescript
struct Pair<A, B> { .first:A, .second:B }

let swap<A, B>(p:Pair<A, B>):Pair<B, A> { Pair(p.second, p.first) }

let main() {
  let p = Pair("one", 1)
  let q = swap(p)
  say("0: ", q.first)
  say("1: ", q.second)
  let empty = Pair<[I64], Text>([], "none")
  say("2: ", empty.first.count)
  say("3: ", Pair<Text, I64>.name)
}
```

```text
0: 1
1: one
2: 0
3: Pair<Text, Int64>
```

An empty map or set may be the [default](#defaults) of a field whose key is a
type parameter. The key has to be `Hashable` where the default is used, and
where the field is changed:

```typescript
struct Table<K, V> { .rows:[K:V] = [:], .name:Text = "table" }

extend Table<K:Hashable, V> {
  var .put(k:K, v:V) { .rows[k] = v }
}

let main() {
  var t = Table<Text, I64>()
  t.put("one", 1)
  say("0: ", t)
}
```

```text
0: Table(rows: ["one": 1], name: "table")
```

An extension of a generic struct may give it properties of the type,
with their type written. Each is worked out when it is read, and the
type's arguments may be written before `::` to say which one is meant.

```typescript
struct Stack<T> { .items:[T] }

extend Stack<T> {
  get ::empty:Stack<T> { Stack([]) }
  var .push(x:T) { .items.push(x) }
}

let main() {
  var s:Stack<I64> = Stack::empty
  s.push(1)
  say("0: ", s.items.count)
  say("1: ", Stack<Text>::empty.items.count)
}
```

```text
0: 1
1: 0
```

## Taking one apart

In a pattern a struct is written as it is made: each field in the order
declared, or by name.

```typescript
struct Point { .x:I64, .y:I64 }

let place(p:Point):Text {
  match p {
    Point(x: 0, y: 0) => "the origin",
    Point(x: 0) => "on the y axis",
    Point(y: 0) => "on the x axis",
    Point(x, y) => `at ${x}, ${y}`,
  }
}

let main() {
  say("0: ", place(Point(0, 0)))
  say("1: ", place(Point(0, 3)))
  say("2: ", place(Point(1, 2)))
  let found:Point? = Point(4, 5)
  if let Point(x: x) = found { say("3: ", x) }
}
```

```text
0: the origin
1: on the y axis
2: at 1, 2
3: 4
```

- By name, a pattern has only the fields it wants: `Point(x: 0)` does not
  look at `y`. In order it has them all, but those at the end that have
  [defaults](#defaults) may be left out.
- Every field is a pattern of its own: a literal, a range, a choice, another
  struct. A bare name binds what is there, and `Point(x, y)` fits every
  `Point`.
- After `if let` the struct may be in an
  [optional](Optional.md#taking-apart-what-is-in-it), as `found` is. In a
  `match` that is `.some(Point(x: x))`.
- The arms must cover every value, as those for a
  [union](union.md#taking-one-apart) must. Without the last one above, the
  compiler asks for a catch-all arm.
- A struct of another module has the module's name before it,
  `shapes.Point(x: 0)`, and a `typealias` will do for its name. Type
  arguments are not written: `Pair(first: a)` fits a `Pair<I64, Text>`.
- The library's own structs, `Range` and `Text` among them, are not taken
  apart so: ask them for what they have. Nor is a struct behind a
  [link](Link.md): `Node(n)` fits a `Node` and not a `Node^`.
- `let Point(x, y) = p` declares a variable for each name in it, and
  `for Point(x, y) in ps` does for each element, as they do for a
  [tuple](Tuple.md). There every field is a name, `_` or parentheses again,
  since any other pattern might not fit. `var` makes the names variables
  that can change, which changes nothing in `p`. At the top of a file they
  are [top-level variables](reference.md#top-level-variables).

```typescript
struct Point { .x:I64, .y:I64 }
struct Line { .from:Point, .to:Point }

let main() {
  let Point(x, y) = Point(3, 4)
  say("0: ", x * x + y * y)
  let Line(from: _, to: Point(x: far)) = Line(Point(0, 0), Point(9, 5))
  say("1: ", far)
  for Point(a, b) in [Point(1, 2), Point(3, 4)] { say("2: ", a * b) }
}
```

```text
0: 25
1: 9
2: 2
2: 12
```

## A struct is a value

Giving a struct another name copies it: a change through one name is not
seen through the other. What both are meant to share is held through a
[link](Link.md), `Point^`.

```typescript
struct Point { .x:I64, .y:I64 }

let move(var p:Point) { p.x = p.x + 1 }

let main() {
  let p = Point(1, 2)
  var q = p
  say("0: ", p === q)
  move(var q)
  say("1: ", p.x)
  say("2: ", q.x)
  say("3: ", p === q)
}
```

```text
0: true
1: 1
2: 2
3: false
```

A field is assigned to through a `var`, never a `let`: without `var` in
`var p:Point`, the assignment in `move` would be an error. `move` is
given the variable `q`, `var q`, and changes `q` alone. See
[`let` and `var`](reference.md#let-and-var).

The copy is made when it is needed, not before: `var q = p` gives `q`
the very struct that `p` holds, which `===` says is the same, and the
first change through either copies it. So a struct is passed, returned
and stored without being copied, and a copy that nothing else holds is
changed where it is.

## Holding its own type

A struct that holds values of its own type, in an array, a map, an
optional or another type, is declared `recursive struct`: a value of it
may then go on without end, as one of a
[`recursive union`](union.md#recursive) may. Without the word it is an
error, `` `Tree` holds a value of its own type: declare it
`recursive struct Tree` ``.

```typescript
recursive struct Tree { .value:I64, .kids:[Tree] = [] }

extend Tree {
  get .total:I64 {
    var n = .value
    for k in .kids { n += k.total }
    n
  }
}

let main() {
  var t = Tree(value: 1, kids: [Tree(value: 2), Tree(value: 3)])
  var other = t
  other.kids[0].kids.push(Tree(value: 10))
  say("0: ", t.total, " ", other.total)
  say("1: ", t.kids.count, " ", other.kids[0].kids[0].value)
}
```

```text
0: 6 16
1: 2 10
```

- What it holds are values, as any struct's are: `other` above is a copy,
  and changing it leaves `t` as it was.
- Where one value is to be reached from several places and changed for
  all of them, a struct holds a [link](Link.md) instead, which needs no
  `recursive`: `struct Node { .value:I64, .next:Node^? }`.
- A field may call the type `Self`, which has the type parameters that it has:
  `struct Cell<T> { .element:T, .next:Self^? }`. So may a choice of a union.

## Functions and properties

`let Type.name` gives a struct a function or a variable of its own,
`get Type.name` a property, and `extend` several at once.
Inside them `.x` is `self.x`, and `::name` is something of the type.

```typescript
struct Point { .x:I64, .y:I64 }

extend Point {
  let ::origin = Point(0, 0)

  get .norm:I64 { .x * .x + .y * .y }

  get .both:I64 { .x + .y }
  set .both=v:I64 {
    .x = v
    .y = 0
  }

  let .plus(other:Point):Point { Point(.x + other.x, .y + other.y) }

  var .shift(by:I64) { .x += by }

  let ::diagonal(n:I64):Point { Point(n, n) }
}

let main() {
  var p = Point::diagonal(3).plus(Point::origin)
  say("0: ", p.norm)
  p.both = 7
  say("1: ", p.x)
  say("2: ", p.both)
  p.shift(by: 2)
  say("3: ", p.x)
}
```

```text
0: 18
1: 7
2: 7
3: 9
```

A property is worked out each time it is read, by its `get`, and is read
without `()`, as a field is. `set .both=v:I64` is what `p.both = 7` does, with
the 7 as `v`; `norm` has no `set`, and is only read. What a property gives may
be changed in place if it has one: `p.at.x = 1` and `p.xs.push(2)` take it by
its `get`, change it and give it to its `set`. Where the two only name a field,
or an element of one, it is changed where it is, and nothing is copied.

A function that changes the value it is called on is declared `var`, as
`shift` is, and a `set` changes it too. In a `get` and in a function declared
`let`, `self` is a `let`: nothing is changed through it. A function
declared `var` is called only on a `var`, which is why `p` is one.

A dot is for what each value has and `::` for what the type has, so tsugi
needs no `static`. A property may be of either: `Point::scale` below is of the
type, and worked out each time it is read, where `let ::origin = value` is
kept.

```typescript
var tenths = 10

struct Point { .x:I64, .y:I64 }

extend Point {
  get ::scale:F64 { F64(tenths) / 10.0 }
  set ::scale=v:F64 { tenths = I64(v * 10.0) }
  get .width:F64 { F64(.x) * ::scale }
}

let main() {
  let p = Point(3, 4)
  say("0: ", Point::scale, " ", p.width)
  Point::scale = 2.5
  say("1: ", Point::scale, " ", p.width)
  say("2: ", [p, Point(1, 1)].map { $0.width })
}
```

```text
0: 1.0 3.0
1: 2.5 7.5
2: [7.5, 2.5]
```

A struct is `Equatable`, `Hashable` and `Textable` where its fields
are, written as it is made, `Point(x: 1, y: 2)`; see
[type.md](type.md#what-a-struct-or-a-union-is-of). It is `Comparable`
once the program says how, as [trait.md](trait.md) has it. Nor has it
arithmetic, until it has `plus` and the rest: then `p + q` is
`p.plus(q)`, as [operators.md](operators.md#arithmetic) has it.

## Subscripts

`get ([i:I64]):T { ... }` in an `extend` says what `value[i]` is, and
`set ([i:I64])=v:T { ... }` what `value[i] = x` does, with `x` as `v`. A type
may have several, which take different types:

```typescript
struct Scores { .names:[Text], .points:[I64] }

extend Scores {
  get ([name:Text]):I64 {
    for i in 0 ..< .names.count {
      if .names[i] == name { return .points[i] }
    }
    0
  }
  set ([name:Text])=v:I64 {
    for i in 0 ..< .names.count {
      if .names[i] == name {
        .points[i] = v
        return
      }
    }
    .names.push(name)
    .points.push(v)
  }
  get ([i:I64]):Text { .names[i] }
}

let main() {
  var scores = Scores([], [])
  scores["ada"] = 3
  scores["alan"] = 2
  scores["ada"] += 10
  say("0: ", (scores["ada"], scores["alan"], scores["kurt"]))
  say("1: ", scores[0])
}
```

```text
0: (13, 2, 0)
1: ada
```

Outside an `extend` the type comes first, `get Scores([i:I64]):Text
{ ... }`. The rules are in the
[reference](reference.md#subscripts).

## What a struct does not have

- There is no inheritance. One struct can hold another, and
  [traits](trait.md) say what types have in common.
- Fields are all visible wherever the struct is; there is no `private`.
  Whether another file has the struct at all is its
  [`export`](module.md#export).

The rules are stated in full in the
[reference](reference.md#structs).
