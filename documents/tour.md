# A tour of tsugi

tsugi is a statically typed, garbage-collected language with algebraic data
types, pattern matching and type inference, compiled to WebAssembly. This
tour walks through it by example. For the exact rules see
[reference.md](reference.md).

To run a program, save it as `hello.tsugi` and:

```bash
bin/tsugi run hello.tsugi
```

## Hello

```typescript
say("hello, world")
```

```text
hello, world
```

That is a whole program: the statements at the top of a file run from the
first to the last. `say` writes a value and a newline, or several values
one after another. Comments run from `//` to the end of the line.

A file that only declares things, with no statement at its top, starts at
its function `main` instead, which takes nothing and returns nothing, or a
[`Result`](Toplevel.md#try-at-the-top):

```typescript
let main() {
  say("hello, world")
}
```

```text
hello, world
```

`let` declares it, as it declares everything that has a name. Most of this
tour is written that way; either will do. Only the file given to the
compiler has statements at its top, so a program split into several files
keeps them, or its `main`, in the one that is run.

## Values and variables

```typescript
let main() {
  let answer = 42            // Int64, inferred
  let ratio:F64 = 1.5       // an annotation is allowed, rarely needed
  let ok = answer > 40 && ratio < 2.0
  let name = "tsugi"

  var count = 0              // `var` can be assigned to, `let` cannot
  count = count + 1

  say("0: ", answer)
  say("1: ", ratio)
  say("2: ", ok)
  say("3: ", name)
  say("4: ", count)
}
```

```text
0: 42
1: 1.5
2: true
3: tsugi
4: 1
```

The `"0: "` before each value is a label, there so that a line of the
output can be found from the `say` that wrote it: an example that has more
than one `say` numbers them from 0, in the order they are written. A `say`
in a loop writes its label each time round.

A name may be in any script: `値段`, `café` and `π` are names, and so is `🍣`. A
type's begins with a capital, and any other name does not. `_` stands where a name
would and names nothing: `let _ = f()`. [names.md](names.md) has the rest.

The basic types are `Int64`, `Float64`, `Bool` and `Text`. `I64` and `F64`
are shorter names for the two number types. There is a `Float32` too, `F32`. Integers and floats never mix in
one operation; [Integers.md](Integers.md) and
[FloatingPoint.md](FloatingPoint.md) have the details.

`let` and `var` can also stand outside any function. Such a variable is made
once, in its place among the statements at the top and before `main` runs,
and every function in the file can use it:

```typescript
let keywords = ["let", "var", "if"]
var errors = 0

let complain(what:Text) {
  errors = errors + 1
  warn(what)
}

let main() {
  say("0: ", keywords.count)
  complain("oops")
  say("1: ", errors)
}
```

```text
0: 3
1: 1
```

They are made from top to bottom, so one can be built from those above it,
but not from those below.

## Functions

A function is a value. In full it is written in braces,
`{ (x:T, y:U):R in ... }`: what it takes, what it returns, `in`, and its
body.

```typescript
let main() {
  let add = { (x:I64, y:I64):I64 in x + y }
  let greet = { (name:Text):() in say("0: ", "hello, " ++ name) }

  greet("tsugi")
  say("1: ", add(1, 2))
  say("2: ", { (x:F64):F64 in x * x }(1.5))     // called on the spot
  say("3: ", typenameOf(add))
  say("4: ", typenameOf(greet))
  say("5: ", typenameOf({ say("Hello") }))
}
```

```text
0: hello, tsugi
1: 3
2: 2.25
3: (Int64, Int64):Int64
4: (Text):()
5: ():()
```

The type of a function is written as the function begins: what it takes, a
colon, and what it returns. `()` is nothing, so `():()` is a function that
takes nothing and returns nothing.

`let` names a function as it names any value, and has a shorter way to do
it. The parameters and the return type go before the brace, after the name,
and `in` is not needed. `let add(x:I64, y:I64):I64 { x + y }` is the `add`
above, and most functions are declared like that:

```typescript
let square(n:I64):I64 {
  n * n
}

let describe(n:I64):Text {
  if n < 0 {
    return "negative"
  }
  if n == 0 { "zero" } else { "positive" }
}

let main() {
  say("0: ", square(7))
  say("1: ", describe(-3))
  say("2: ", describe(0))
}
```

```text
0: 49
1: negative
2: zero
```

A declaration always has the types of its parameters. The return type may be
left off if the function returns nothing. The value of a function is the
value of its body's last expression, or whatever a `return` hands back
earlier. A function that returns nothing throws that value away.

That makes a `return` at the end optional, not wrong. This tour leaves it
out, and your programs need not: the two functions of each pair here do the
same.

```typescript
let cube(n:I64):I64 { n * n * n }
let cube2(n:I64):I64 { return n * n * n }

let isLeap(year:I64):Bool {
  year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}

let isLeap2(year:I64):Bool {
  if year % 400 == 0 { return true }
  if year % 100 == 0 { return false }
  return year % 4 == 0
}

let main() {
  say("0: ", cube(3), " ", cube2(3))
  say("1: ", isLeap(1900), " ", isLeap2(1900))
  say("2: ", isLeap(2000), " ", isLeap2(2000))
  say("3: ", [1, 2].map { $0 * 2 }, " ", [1, 2].map { return $0 * 2 })
}
```

```text
0: 27 27
1: false false
2: true true
3: [2, 4] [2, 4]
```

[return.tsugi](../examples/return.tsugi) has more of such pairs.

A parameter is a `let`: the body cannot assign to it, and works on a
`var` of its own. One declared `var` is the caller's variable instead,
which the call gives as `var x`, and the caller sees what is done to it:

```typescript
let gcd(a:I64, b:I64):I64 {
  var x = a
  var y = b
  while y != 0 { (x, y) = (y, x % y) }
  x
}

let swap(var a:I64, var b:I64) { (a, b) = (b, a) }

let main() {
  var x = 48
  var y = 18
  say("0: ", gcd(x, y))
  swap(var x, var y)
  say("1: ", [x, y])
}
```

```text
0: 6
1: [18, 48]
```

A function in braces may leave out what is known from where it stands: the
types, then the parentheses, then the names too, with `$0`, `$1` in their
places. These four are one function, said at less and less length:

```typescript
let apply(f:(I64, I64):I64):I64 { f(6, 7) }

let main() {
  say("0: ", apply({ (x:I64, y:I64):I64 in x * y }))
  say("1: ", apply({ (x, y) in x * y }))
  say("2: ", apply({ x, y in x * y }))
  say("3: ", apply({ $0 * $1 }))
}
```

```text
0: 42
1: 42
2: 42
3: 42
```

Here `apply` says what it wants, an `(I64, I64):I64`. The first of them
stands anywhere, since it says everything itself. There is more about
functions in braces [further on](#functions-as-values).

The last parameter may be variadic, written with `...` after its type. It
is an array of however many arguments follow the others, none included:

```typescript
let sum(xs:I64...):I64 {
  var total = 0
  for x in xs { total += x }
  total
}

let main() {
  say("0: ", sum())
  say("1: ", sum(1, 2, 3))
  let xs = [3, 1, 4]
  say("2: ", sum(1, ...xs))
}
```

```text
0: 0
1: 6
2: 9
```

`...xs` spreads a sequence: each of its elements is an argument. It does the
same in an array, `[0, ...xs]`.

A parameter may have a default value, and a call may then leave it out.
Those with one come last. An argument may also be given by the name of
its parameter, and then in any order:

```typescript
let greet(name:Text, greeting:Text = "hello", mark:Text = "!"):Text {
  greeting ++ ", " ++ name ++ mark
}

let main() {
  say("0: ", greet("tsugi"))
  say("1: ", greet("tsugi", "welcome"))
  say("2: ", greet("tsugi", mark: "?"))
  say("3: ", greet(mark: ".", greeting: "bye", name: "tsugi"))
}
```

```text
0: hello, tsugi!
1: welcome, tsugi!
2: hello, tsugi?
3: bye, tsugi.
```

## Everything is an expression

`if` and `match` produce values, so they can go anywhere a value can;
`cond ? a : b` is the short way to write an `if` that picks one of two.
Braces on their own are a function, so a few statements that work out a
value are written as one and called on the spot.

```typescript
let main() {
  let n = 7
  let size = if n < 10 { "small" } else { "large" }
  let cube = {
    let sq = n * n
    sq * n
  }()
  say("0: ", size)
  say("1: ", cube)
}
```

```text
0: small
1: 343
```

A statement ends with its line. A semicolon does the same job and is only
needed to put two statements on one line, `say(a); say(b)`. The value of
a block is its last expression, unless a semicolon follows it: `{ a; b }` has
the value of `b`, and `{ a; b; }` has none.

An expression can run over several lines if each line but the last ends in
the middle of it, most simply with an operator:

```typescript
let main() {
  let total = 1 +
    2 +
    3
  let words = [
    "one",
    "two",
  ]
  say("0: ", total)
  say("1: ", words)
}
```

```text
0: 6
1: ["one", "two"]
```

Inside parentheses and brackets line ends mean nothing, and the last item of
anything written as a list may be followed by a comma, which keeps a list
with one item per line tidy. Outside them a new line that begins with `+`,
`-`, `(`, `[` or `.` starts a new statement, since each of those can begin
one; the compiler rejects a line whose value nobody uses, so a slip is caught
rather than run.

## Loops

`for` takes the items of an array or the graphemes of a `Text` one at a time,
or the integers of a [range](Range.md): `a ..< b` stops before `b`, and
`a ... b` includes it. A range is a value too, and as an index it takes a
slice, `xs[1 ..< 3]`. `for` takes the elements of a map, a set or any other
[sequence](#sequences-and-sets) the same way. The loop's variable is a new `let` each time round.

```typescript
let main() {
  for word in ["one", "two"] {
    say("0: ", word)
  }
  var total = 0
  for i in 1 ... 10 {
    if i % 2 == 1 { continue }
    total = total + i
  }
  say("1: ", total)
}
```

```text
0: one
0: two
1: 30
```

`while` repeats for as long as a condition holds. `break` leaves a loop and
`continue` goes on to its next turn; a loop can be given a name, and then
either can say which loop is meant. [flowcontrol.md](flowcontrol.md) has all of
this in one place.

```typescript
let main() {
  let rows = [[1, 2, 3], [4, 5, 6]]
  var found = "nowhere"
  search: for r in 0 ..< rows.count {
    for c in 0 ..< rows[r].count {
      if rows[r][c] == 5 {
        found = r.toText() ++ "," ++ c.toText()
        break search
      }
    }
  }
  say("0: ", found)

  var n = 1
  while n < 100 { n = n * 2 }
  say("1: ", n)
}
```

```text
0: 1,1
1: 128
```

## Unions and `match`

A `union` is a type whose values are one of several choices. A choice is
written with a dot and a lower-case name, and may hold fields.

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
  say("0: ", area(.circle(2)))
  say("1: ", area(.rect(3, 4)))
  say("2: ", area(.empty))
}
```

```text
0: 12
1: 12
2: 0
```

`area` wants a `Shape`, so `.circle(2)` is enough there. Where nothing
says which union is meant, name it: `let s = Shape.circle(2)`. In a
pattern the dot alone always does, because the type of what is matched is
known. [union.md](union.md) has the whole story.

`match` must cover every case, and the compiler says which one is missing,
however deep: `` `match` does not cover `.some(nil)` ``. Patterns nest, and
can hold literals, names to bind, and `_` for "anything". Several for one arm
have `|` between them, `0 | 1 => "few"`:

```typescript
recursive union Expr {
  .num(I64),
  .add(Expr, Expr),
  .mul(Expr, Expr),
}

let simplify(e:Expr):Expr {
  match e {
    .add(.num(0), x) => simplify(x),
    .mul(.num(1), x) => simplify(x),
    .mul(.num(0), _) | .mul(_, .num(0)) => .num(0),
    other => other,
  }
}

let eval(e:Expr):I64 {
  match e {
    .num(n) => n,
    .add(a, b) => eval(a) + eval(b),
    .mul(a, b) => eval(a) * eval(b),
  }
}

let main() {
  say("0: ", eval(simplify(.add(.num(0), .mul(.num(1), .num(9))))))
  say("1: ", eval(.mul(.add(.num(1), .num(2)), .num(5))))
}
```

```text
0: 9
1: 15
```

An arm can ask for more than a pattern says, with a guard: `if` and a
condition after the pattern, which may use the names it binds. If the
condition is false, the arms below are tried. A guard promises nothing, so
the arms without one must still cover every case:

```typescript
let size(n:I64):Text {
  match n {
    0 => "none",
    n if n < 0 => "less than none",
    n if n % 2 == 0 => "even",
    _ => "odd",
  }
}

let main() {
  say("0: ", size(0))
  say("1: ", size(-4))
  say("2: ", size(4))
  say("3: ", size(7))
}
```

```text
0: none
1: less than none
2: even
3: odd
```

The compiler also says so if an arm can never be reached, because those above
it take everything it fits.

A choice's fields can have names instead of positions. They are then
given by name, in any order, and a pattern names only the fields it wants.
A field with a default value can be left out.

```typescript
recursive union Node {
  .leaf(value:I64),
  .call(name:Text, args:[Node], note:Text? = nil),
}

let describe(n:Node):Text {
  match n {
    .leaf(value: v) => v.toText()
    .call(name: f, args: a) => f ++ " with " ++ a.count.toText()
  }
}

let main() {
  say(describe(.call(args: [.leaf(value: 1)], name: "f")))
}
```

```text
f with 1
```

## Enums

An `enum` is a union whose choices are only names. Because there is
nothing more to them, the compiler already knows how to compare, order, hash
and print them.

```typescript
enum Signal { .red, .yellow, .green }

extend Signal {
  let .next():Signal {
    match self {
      .red => .green
      .green => .yellow
      .yellow => .red
    }
  }
}

let main() {
  let s = Signal.red
  say("0: ", s.next())
  say("1: ", s == .red)
  say("2: ", Signal.red < .green)
  let wait = [Signal.red: 30, .green: 25]
  say("3: ", wait.keys())
  say("4: ", Signal::all, " ", Signal::parse("yellow"))
}
```

```text
0: green
1: true
2: true
3: [red:, green:]
4: [red, yellow, green] some(yellow)
```

A union with fields gets all of that but the order, as long as its fields
have it, and so does a struct: two can be compared with `==`, one can be the
key of a map, and `say` writes it as it is made. An order it gets when the
program says how, with an extension.

## Structs

A `struct` is a type whose values have every one of its named fields. A
field is declared with a dot, the way it is read inside the type's own
functions.

```typescript
struct Point { .x:I64, .y:I64 }

let add(a:Point, b:Point):Point {
  Point(a.x + b.x, a.y + b.y)
}

let main() {
  let p = Point(1, 2)                      // in the order declared
  var q = add(p, Point(y: 20, x: 10))      // by name, in any order
  say("0: ", q.x)
  say("1: ", q.y)

  q.x = 0                                  // fields can be assigned
  say("2: ", q.x)
}
```

```text
0: 11
1: 22
2: 0
```

The name of a type is what makes a value of it, as in Swift, and there is no
`new`: `Point(1, 2)` calls a function, the [constructor](#constructors) of
`Point`. Without labels the values are the fields in the order they were
declared. With them the order is free: `Point(y: 20, x: 10)` is `Point(x:
10, y: 20)`. It is every field by name or none. For a generic struct the
type arguments are worked out from the values, or written: `Pair<I64,
I64>(1, 2)`. The same value can be written as a literal, `Point { x: 1, y: 2
}`.

A pattern takes a struct apart as it is made. `Point(x: 0, y: y)` fits one
whose `x` is 0 and binds its `y`, and `Point(x: 0)` does not look at `y`.

The last field may be variadic, written with `...` after its type. It is
an array of the values that come, with no name, after the others, however
those were given, and empty when none come:

```typescript
struct Path { .name:Text, .closed:Bool, .points:I64... }

let main() {
  let a = Path("a", false, 1, 2, 3)
  let b = Path(closed: true, name: "b", 4, 5)
  let c = Path("c", true)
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

That is the one place where values with and without names meet:
`Path("a", closed: false)` is an error.

A field can have a default value, and may then be left out. The
default is worked out afresh for each value, so two structs never share one
array. `x += 1` is short for `x = x + 1`, and every other binary operator
that is not a comparison has its own: `-=`, `*=`, `/=`, `%=`, `**=`,
`++=`, `&=`, `|=`, `~=`, `<|=`, `|>=`, `<<=` and `>>=`, and `&+=` and the
others of the operators that wrap around. `x ??= y`, of an optional, gives `x` a
value only where it has none.

```typescript
struct Counter { .name:Text, .n:I64 = 0, .log:[I64] = [] }

let main() {
  var a = Counter("a")
  let b = Counter(name: "b", n: 10)
  a.n += 1
  a.log ++= [a.n]
  say("0: ", a.n)
  say("1: ", b.n)
  say("2: ", a.log)
  say("3: ", b.log)
}
```

```text
0: 1
1: 10
2: [1]
3: []
```

## Tuples

A tuple is two values or more in parentheses, and a type of its own: no
declaration comes first. Its members are reached by their places, counted
from zero.

```typescript
let divmod(a:I64, b:I64):(I64, I64) { (a / b, a % b) }

let main() {
  let t = (1, "one", 2.5)
  say("0: ", t.0)
  say("1: ", t.1)
  say("2: ", t)

  let (q, r) = divmod(17, 5)       // names for the members
  say("3: ", q)
  say("4: ", r)

  var x = 1
  var y = 2
  (x, y) = (y, x)                  // swaps the two
  say("5: ", x)
  say("6: ", y)
}
```

```text
0: 1
1: one
2: (1, "one", 2.5)
3: 3
4: 2
5: 2
6: 1
```

Members can be given names, which are then another way to reach them. The
names are no part of the type: `(name:Text, value:I64)` is the type
`(Text, I64)`, and a value of one is a value of the other.

```typescript
typealias Entry = (name:Text, value:I64)

let largest(entries:[Entry]):Entry {
  var best = entries[0]
  for e in entries {
    if e.value > best.value { best = e }
  }
  best
}

let main() {
  let e = largest([("a", 1), (name: "b", value: 3), ("c", 2)])
  say("0: ", e.name)
  say("1: ", e.1)
  say("2: ", (1, 2) == (1, 2))
  say("3: ", (1, "b") < (1, "c"))
}
```

```text
0: b
1: 3
2: true
3: true
```

A tuple is printed, compared with `==` and `<`, and can be the key of a
map, whenever its members can. The members of a `var` can be assigned to, as
the fields of a struct can: `t.0 = 5`.

A pattern in parentheses takes a tuple apart, in `match` and `if let`, and
`for` names the members of each element the same way. So does a closure that
is given one: `pairs.map { ((a, b)) in a + b }`. Putting two values in a tuple
is how to `match` on both at once:

```typescript
let both(a:I64?, b:I64?):I64 {
  match (a, b) {
    (.some(x), .some(y)) => x + y,
    (.some(x), nil) => x,
    (nil, .some(y)) => y,
    _ => 0,
  }
}

let main() {
  say("0: ", both(.some(1), .some(2)))
  say("1: ", both(nil, .some(2)))
  for (name, n) in [("a", 1), ("b", 2)] {
    say("2: ", name ++ "=" ++ n.toText())
  }
}
```

```text
0: 3
1: 2
2: a=1
2: b=2
```

## Generics

Types and functions can take type parameters. You never write the type
arguments at a use; they are inferred.

```typescript
union Maybe<T> { .nothing, .just(T) }

struct Pair<A, B> { .first:A, .second:B }

let swap<A, B>(p:Pair<A, B>):Pair<B, A> {
  Pair { first: p.second, second: p.first }
}

let orElse<T>(o:Maybe<T>, fallback:T):T {
  match o {
    .just(x) => x,
    .nothing => fallback,
  }
}

let main() {
  let p = swap(Pair { first: 1, second: "one" })
  say("0: ", p.first)
  say("1: ", p.second)
  say("2: ", orElse(.just(5), 0))
  say("3: ", orElse(.nothing, "nothing"))
}
```

```text
0: one
1: 1
2: 5
3: nothing
```

## Functions of a type

A type is given functions and variables of its own with `let`, and
properties with `get`, by writing the type before the name.
`let Point.plus(...)`, with a dot, is called on a value, which is `self` in
its body. `let Point::diagonal(...)`, with `::`, belongs to the type itself,
as a variable `let Point::origin` does. A property, `get Point.norm:I64 { ... }`, is worked out from the
value each time it is read, and is read like a field: it is no function, and
has no `()`.

`extend Point { ... }` holds several of them at once, each written without
the type's name:

```typescript
struct Point { .x:I64, .y:I64 }

extend Point {
  let ::origin = Point(0, 0)

  get .norm:I64 { .x * .x + .y * .y }

  let ::diagonal(n:I64):Point { Point(n, n) }

  let .plus(other:Point):Point {
    Point(.x + other.x, .y + other.y)
  }

  var .double() {
    .x = .x * 2
    .y = .y * 2
  }

  let .isOrigin():Bool { .norm == ::origin.norm }
}

// One at a time, the type goes before the name.
let Point.scaled(k:I64):Point { Point(.x * k, .y * k) }

let main() {
  let p = Point::diagonal(1)
  var q = p.plus(Point::origin).plus(p)
  q.double()
  say("0: ", q.x)
  say("1: ", q.scaled(2).x)
  say("2: ", q.norm)
  say("3: ", q.isOrigin())
  say("4: ", Point::origin.isOrigin())
}
```

```text
0: 4
1: 8
2: 32
3: false
4: true
```

Inside such a function `self` is the value it was called on, and `.x` is
short for `self.x`: a name that starts with a dot belongs to `self`. That
goes for its functions too, so `.plus(other)` is `self.plus(other)`.
Likewise a name that starts with `::` belongs to the type: `::origin` is
`Point::origin` here.

`double` changes the point it is called on, so it is declared `var`
rather than `let`, and it is called only on a `var`: `q` is one. Nothing
is changed through a `let`, whether by a function like `double`, by
`push`, or by assigning to a field or an element; in a function declared
`let`, `self` is a `let` too.

A property can be assigned to if it has a `set` beside its `get`, which says
what to do with what it is given, by a name of its own:

```typescript
struct Celsius { .degrees:F64 }

extend Celsius {
  get .fahrenheit:F64 { .degrees * 1.8 + 32.0 }
  set .fahrenheit=v:F64 { .degrees = (v - 32.0) / 1.8 }
}

let main() {
  var c = Celsius(100.0)
  say("0: ", c.fahrenheit)
  c.fahrenheit = 50.0
  say("1: ", c.degrees)
}
```

```text
0: 212.0
1: 10.0
```

A subscript says what `value[i]` is. It is declared in parentheses, with
what goes between the brackets inside them, and like a property it has a
`get`, and a `set` if it is assigned to:

```typescript
struct Week { .hours:[I64] }

extend Week {
  get ([day:Text]):I64 { .hours[if day == "sat" { 5 } else { 6 }] }
  set ([day:Text])=v:I64 { .hours[if day == "sat" { 5 } else { 6 }] = v }
  get ([day:I64]):I64 { .hours[day] }
}

let main() {
  var w = Week([8, 8, 8, 8, 6, 0, 0])
  w["sat"] = 2
  w["sun"] += 1
  say((w[4], w["sat"], w[6]))
}
```

```text
(6, 2, 1)
```

A type may have several, as `Week` has one for a name and one for a
number; [more in the reference](reference.md#subscripts).

Any type can be extended, the built-in ones included, and as often as you
like. For a generic type the extension is generic too:

```typescript
struct Stack<T> { .items:[T] = [] }

extend Stack<T> {
  var .put(x:T) { .items.push(x) }
  let .size():I64 { .items.count }
}

extend Text {
  let .shout():Text { self ++ "!" }
}

let main() {
  var s = Stack<Text>()
  s.put("a")
  s.put("b")
  say("0: ", s.size())
  say("1: ", "hey".shout())
}
```

```text
0: 2
1: hey!
```

The standard types work the same way: `xs.count`, `xs.push(x)`,
`text.splitted(",")`, `Float64::pi`.

A type can be given another name, and asked for its own:

```typescript
struct Point { .x:I64, .y:I64 }

typealias Path = [Point]

let describe<T>(x:T):Text { `a ${T.name}` }

let main() {
  let path:Path = [Point(0, 0)]
  say("0: ", Path.name)
  say("1: ", [I64].name)
  say("2: ", [Text:I64].name)
  say("3: ", describe(path))
  say("4: ", describe(1.5))
}
```

```text
0: [Point]
1: [Int64]
2: [Text:Int64]
3: a [Point]
4: a Float64
```

`typealias` makes no new type: a `Path` is a `[Point]`, and that is its
name. An alias may have type parameters of its own:
`typealias Try<T> = Result<T, Text>` makes `Try<I64>` another name for
`Result<I64, Text>`. `Type.name` is the name of a type as a `Text`; inside a
generic function, `T.name` is the name of whatever `T` is.

## Constructors

A constructor is just a function: one that belongs to a type and makes a
value of it. A struct comes with one, which takes its fields. Any type can
be given more, with `let Type::(...):Self`. That is how every function of a
type is declared, but there is no name after the `::`, because the type's
own name is what calls it:

```typescript
struct Point { .x:F64, .y:F64 }

let Point::(radius:F64, angle:F64):Self {
  Self(radius * F64::cos(angle), radius * F64::sin(angle))
}

let Point::(_:F64):Self { Self($0, $0) }

let Text::(stars:I64):Self { "*".repeated(stars) }

let main() {
  say("0: ", Point(3.0, 4.0))                 // the one it comes with
  say("1: ", Point(radius: 2.0, angle: 0.0))
  say("2: ", Point(1.0))
  say("3: ", Text(stars: 5))                  // built-in types have them
}
```

```text
0: Point(x: 3.0, y: 4.0)
1: Point(x: 2.0, y: 0.0)
2: Point(x: 1.0, y: 1.0)
3: *****
```

`Self` is the type the constructor is of. A type may have several, and a
call says by the names of the parameters which one it means. One may have a
parameter with no name, `_`, which is given by its place alone and which the
body calls `$0`; any function may. In `extend Point { ... }` a constructor is
declared as `let ::(...):Self`.

The `::` matters, because `Point` is a type and not a function. `Point(...)`
is always a constructor, but `Point` itself is not one, nor a value of any
other kind: it cannot be passed, or given to a variable. Where a function is
wanted, write one that calls the constructor:

```typescript
struct Point { .x:F64, .y:F64 }

let Point::(both:F64):Self { Self(both, both) }

let main() {
  let diagonal = { (n:F64):Point in Point(both: n) }
  say("0: ", typenameOf(diagonal))
  say("1: ", [1.0, 2.0].map(diagonal))
  say("2: ", [3.0].map({ Point(both: $0) }))
}
```

```text
0: (Float64):Point
1: [Point(x: 1.0, y: 1.0), Point(x: 2.0, y: 2.0)]
2: [Point(x: 3.0, y: 3.0)]
```

One that cannot always make a value of what it is given returns a `Self?`, a
value that [may be missing](#growing-arrays-and-maps). And one whose
parameters have the names of all the fields takes the place of the one the
struct comes with. So no `Even` is odd:

```typescript
struct Even { .n:I64 }

let Even::(n:I64):Self? {
  n % 2 == 0 ? Self { n: n } : nil      // braces fill the fields themselves
}

let main() {
  say("0: ", Even(4))
  say("1: ", Even(5))
}
```

```text
0: some(Even(n: 4))
1: nil
```

[struct.md](struct.md#constructors) has the rest of the rules.

## Traits

A trait names functions that a type may promise to have. `extend Type:Trait`
keeps the promise for one type, and a bound such as `T:Described` lets a
generic function rely on it.

```typescript
struct Point { .x:I64, .y:I64 }
recursive union List<T> { nil, .cons(T, List<T>) }

trait Described {
  let .describe():Text
}

extend Bool:Described {
  let .describe():Text { if self { "yes" } else { "no" } }
}

extend Point:Described {
  let .describe():Text {
    if .x == 0 && .y == 0 { "origin" } else { "a point" }
  }
}

extend List<T:Described>:Described {
  let .describe():Text {
    match self {
      nil => "nil",
      .cons(head, tail) => head.describe() ++ ", " ++ tail.describe(),
    }
  }
}

let loud<T:Described>(x:T):Text {
  x.describe() ++ "!"
}

let main() {
  say("0: ", true.describe())
  say("1: ", loud(Point { x: 0, y: 0 }))
  say("2: ", List.cons(true, .cons(false, nil)).describe())
}
```

```text
0: yes
1: origin!
2: yes, no, nil
```

Which `describe` runs is settled by the type of the value when the program
is compiled. The extension for `List<T>` covers every list whose elements
are `Described`, and asking it of a list of something else is a compile
error.

A trait can also ask for a function of the type itself, `let ::name`. A generic function
reaches it through its type parameter, `T::zero()`:

```typescript
trait Zero {
  let ::zero():Self
  let .add(other:Self):Self
}

extend Int64:Zero {
  let ::zero():I64 { 0 }
  let .add(other:I64):I64 { self + other }
}

extend Text:Zero {
  let ::zero():Text { "" }
  let .add(other:Text):Text { self ++ other }
}

let sum<T:Zero>(xs:[T]):T {
  var total = T::zero()
  var i = 0
  while i < xs.count {
    total = total.add(xs[i])
    i = i + 1
  }
  total
}

let main() {
  say("0: ", sum([1, 2, 3]))
  say("1: ", sum(["a", "b"]))
}
```

```text
0: 6
1: ab
```

`Self` is the type doing the promising: `Int64` in the first extension,
`Text` in the second.

An extension's function has the trait's parameters and result exactly,
`...` included: where the trait writes `xs:I64...`, so does the
extension, and `xs:[I64]` there is an error.

A bound may ask for several traits, joined with `&`, and so may one `extend`
keep the promises of several:

```typescript
struct Square { .side:F64 }

trait Named {
  let .name():Text
}

trait Shape {
  let .area():F64
}

extend Square:Named & Shape {
  let .name():Text { "square" }
  let .area():F64 { .side * .side }
}

let told<T:Named & Shape>(x:T):Text {
  `a ${x.name()} of ${x.area()}`
}

let main() {
  say("0: ", told(Square(3.0)))
}
```

```text
0: a square of 9.0
```

A trait can be a type as well. A `[Shape]` holds values of different types, all
of which have the trait:

```typescript
trait Shape { let .area():F64 }

struct Circle { .r:F64 }
struct Square { .side:F64 }
extend Circle:Shape { let .area():F64 { 3.0 * .r * .r } }
extend Square:Shape { let .area():F64 { .side * .side } }

let main() {
  let shapes:[Shape] = [Circle(1.0), Square(3.0)]
  say("0: ", shapes.map { $0.area() })
  if let c = shapes[0] as Circle { say("1: ", c.r) }
}
```

```text
0: [3.0, 9.0]
1: 1.0
```

Not every trait can be one: see
[trait.md](trait.md#a-trait-as-a-type). Where the kinds are known, a union tells
more.

### The standard traits

Three familiar things are written in terms of three traits that come with
the language:

| Trait        | Its function                      | Behind                  |
| ------------ | --------------------------------- | ----------------------- |
| `Equatable`  | `let .equals(b:Self):Bool`        | `==` and `!=`           |
| `Comparable` | `let .less(b:Self):Bool`          | `<`, `>`, `<=` and `>=` |
| `Textable`   | `let .toText():Text`              | `say`, `print`          |

Numbers, `Bool`, `Text`, `Bytes` and arrays of them already implement all
three. A struct or a union is `Equatable` and `Textable` without being told,
where its fields are, and `Comparable` only if you say how. Implement any of
them for a type of your own, and the operators and `say` do as you wrote, on
it and on arrays of it.

```typescript
struct Version { .major:I64, .minor:I64 }

extend Version:Equatable {
  let .equals(b:Version):Bool {
    .major == b.major && .minor == b.minor
  }
}

extend Version:Comparable {
  let .less(b:Version):Bool {
    if .major != b.major { .major < b.major } else { .minor < b.minor }
  }
}

extend Version:Textable {
  let .toText():Text { `${.major}.${.minor}` }
}

let largest<T:Comparable>(xs:[T]):T {
  var best = xs[0]
  var i = 1
  while i < xs.count {
    if xs[i] > best { best = xs[i] }
    i = i + 1
  }
  best
}

let main() {
  let old = Version { major: 1, minor: 9 }
  let new = Version { major: 1, minor: 10 }
  say("0: ", new)
  say("1: ", old < new)
  say("2: ", [old, new] == [old, new])
  say("3: ", largest([old, new]))
  say("4: ", largest(["fig", "pear", "apple"]))
  say("5: ", "v" ++ new.toText())
}
```

```text
0: 1.10
1: true
2: true
3: 1.10
4: pear
5: v1.10
```

`toText` is also how a number becomes text: `(42).toText()` is `"42"`, a
[Text](Text.md), and `(42).toText(radix: 16)` is `"2a"`. A type
can have only one function of a given name, so a trait of your own cannot
ask `Int64` for another `toText`.

`==` asks a type's `equals`. `===` asks nothing of the type: it says
whether two values are identical, the same number bit for bit or the very
same object, and `!==` that they are not.

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Equatable {
  let .equals(b:Point):Bool { .x == b.x && .y == b.y }
}

let main() {
  let p = Point(1, 2)
  let q = Point(1, 2)
  let r = p
  say("0: ", p == q)
  say("1: ", p === q)
  say("2: ", p === r)
  say("3: ", F64::zero == -F64::zero)
  say("4: ", F64::zero === -F64::zero)
}
```

```text
0: true
1: false
2: true
3: true
4: false
```

## Functions as values

Functions can be passed, returned and stored. In
`{ (x:T, y:U):R in ... }` the types are usually left out, because they come
from where the function is used: `{ x in x + n }`. With no names at all, the
parameters are `$0`, `$1` and so on. Such a function can use the `let`
variables and parameters around it. An operator is a function too where one is
wanted: `xs.reduce(0, +)` is `xs.reduce(0, { $0 + $1 })`.

```typescript
let twice(f:(I64):I64):(I64):I64 {
  { x in f(f(x)) }
}

let adder(n:I64):(I64):I64 {
  { (x:I64):I64 in x + n }
}

let double(x:I64):I64 { x * 2 }

let main() {
  let add10 = adder(10)
  say("0: ", add10(5))
  say("1: ", twice(double)(3))          // a named function is a value too
  say("2: ", twice({ x in x - 1 })(0))
  say("3: ", twice({ $0 * $0 })(3))
}
```

```text
0: 15
1: 12
2: -2
3: 81
```

A closure that is the last argument of a call may be written after it,
and if it is the only one the parentheses may go:

```typescript
let each(xs:[I64], f:(I64):()) { for x in xs { f(x) } }

let main() {
  let squares = array(4) { i in i * i }
  each(squares) { say("0: ", $0) }
  let report:(():Text):() = { say("1: ", ">> " ++ $0()) }
  report { "done" }
}
```

```text
0: 0
0: 1
0: 4
0: 9
1: >> done
```

`$` alone is the function it is written in, so `$(...)` calls it again.
That is how a function with no name calls itself, and a declared one may
do the same:

```typescript
let fib(n:I64):I64 { if n < 2 { n } else { $(n - 1) + $(n - 2) } }

let main() {
  let factorial:(I64):I64 = { if $0 < 2 { 1 } else { $0 * $($0 - 1) } }
  say("0: ", factorial(10))
  say("1: ", fib(20))
}
```

```text
0: 3628800
1: 6765
```

A name is always the function itself, and parentheses are what call it. That
goes for the standard functions and for the functions of a type: after a
value, the name gives the function with that value already in hand. To take
the value as an argument is what a closure is for, `{ $0.trimmed() }`. Only the
name of a type is no function, though parentheses after it call [one of its
constructors](#constructors).

```typescript
let each<T>(xs:[T], f:(T):()) {
  var i = 0
  while i < xs.count {
    f(xs[i])
    i = i + 1
  }
}

let main() {
  each(["a", "b"], say)          // `say` itself, not a call of it
  var seen:[I64] = []
  each([1, 2, 3], seen.push)     // the `push` of this array
  say("0: ", seen)
  seen.push(4)
  say("1: ", ["  x ", " y"].map { $0.trimmed() })
}
```

```text
a
b
0: [1, 2, 3]
1: ["x", "y"]
```

## Bytes and arrays

`[T]` holds any number of values of one type. `Bytes` is a `[Byte]`, numbers
from 0 to 255: what is in a file before anyone says what it means, and what
JavaScript would keep in a `Uint8Array`. It is written in single quotes, with
anything that is not printable ASCII as an escape, and has all that an
[array](Array.md) has. `Bytes` is not for words: they are a
[`Text`](Text.md), in double quotes, which `String` is another name of, and
which has [a chapter of its own](#text).

```typescript
let sum(xs:[I64]):I64 {
  var total = 0
  var i = 0
  while i < xs.count {
    total = total + xs[i]
    i = i + 1
  }
  total
}

let main() {
  var xs = [3, 1, 4, 1, 5]
  say("0: ", xs.count)
  say("1: ", xs[2], " ", xs[-1])  // from the start, or from the end
  say("2: ", sum(xs ++ [9, 2, 6]))
  say("3: ", sum(xs.sliced(1, 3)))

  let squares = array(5) { i in i * i }
  say("4: ", squares[4])

  xs[0] = 100                 // arrays can be stored into
  say("5: ", sum(xs))

  let png = '\x89PNG\r\n\x1a\n'  // what every PNG file begins with
  say("6: ", png.count)
  say("7: ", png[0].u8)       // the number of a byte, a U8
  say("8: ", png.sliced(1, 4))
  say("9: ", "次".bytes.map { $0.u8 })  // the UTF-8 of a Text
  say("10: ", png.sliced(0, 4) == '\x89' ++ 'PNG')
}
```

```text
0: 5
1: 4 5
2: 31
3: 5
4: 16
5: 111
6: 8
7: 137
8: PNG
9: [230, 172, 161]
10: true
```

Arrays and structs are values: assigning one to another name gives a copy,
made only when one of them is changed, so a change made through one name is
not seen through the other. A `Text` is not changed at all. What is meant to
be shared is held through a [link](Link.md), `T^`.

## Growing arrays, and maps

`push` adds to the end of an array and `pop` takes from it. A `[K:V]`
takes keys to values; it is written like an array with a `:` in each entry,
and read and written with `[ ]`.

The types are written the way their values are: `[Text]` is an array of
`Text` and `[Text:I64]` a map from `Text` to `I64`. In the same spirit
`I64?` is an `I64` that may be missing, `.some(n)` or `nil`; where one is
wanted, `n` alone is put in `.some(...)`. Their full names are
`Array<Text>`, `Dict<Text, I64>` and `Option<I64>`.

```typescript
let main() {
  // An array grows at its end.
  var words:[Text] = []
  words.push("one")
  words.push("two")
  words.push("one")
  say("0: ", words)
  say("1: ", words.pop())
  say("2: ", words.count)

  // A map takes keys to values.
  var ages = ["ann": 31, "bob": 27]
  ages["cy"] = 5
  ages["ann"] = 32
  say("3: ", ages)
  say("4: ", ages["bob"])
  say("5: ", ages["zed"])
  match ages["ann"] {
    .some(age) => say("6: ", age + 1),
    nil => say("7: ", "who?"),
  }
  ages.remove("bob")
  say("8: ", ages.keys())
  say("9: ", ages.count)

  // An empty map needs its type said.
  var seen:[I64:Bool] = [:]
  seen[42] = true
  say("10: ", seen.has(42))
}
```

```text
0: ["one", "two", "one"]
1: one
2: 2
3: ["ann": 32, "bob": 27, "cy": 5]
4: some(27)
5: nil
6: 33
8: ["ann":, "cy":]
9: 2
10: true
```

Reading a map gives an `Option`, because the key may not be there. Two
short forms save writing a `match` each time: `if let` runs its block when
there is a value, binding it to the name, and `a ?? b` is the value of `a`
if it has one and `b` if not. Two more are for what is done with it: `a?.name`
is the `name` of the value if there is one, as an optional, and `a!` is the
value itself, which stops the program if there is none. In a `var` both change
it where it is: `ages["bob"]! += 1`.

```typescript
let main() {
  let ages = ["ann": 31, "bob": 27]
  if let age = ages["ann"] {
    say("0: ", age + 1)
  }
  if let age = ages["zoe"] {
    say("1: ", age)
  } else {
    say("2: ", "no zoe")
  }
  say("3: ", ages["zoe"] ?? 0)
  say("4: ", (ages["ann"]?.toText(), ages["zoe"]?.toText()))
  say("5: ", ages["bob"]! + 1)
}
```

```text
0: 32
2: no zoe
3: 0
4: (some("31"), nil)
5: 28
```

`if let` takes any pattern, `if let .rect(w, h) = shape { ... }`; a bare
name is short for `.some(name)`, and a bare `_` for `.some(_)`, which asks
only whether a value is there. `if let (a, b) = pair` takes apart a tuple that
is in an optional, and `if let Point(x: x) = found` a struct. More conditions
may follow, each after a comma, and all have to hold:
`if let a = ages["ann"], a > 30 { ... }`.

A function of your own gives an optional the same way: it returns the value,
or `nil`. A variable is made one by its type, or by a `?` after its name,
which makes it an optional of whatever the value is. `e.map(f)` is `f` of the
value in `e`, if there is one, and `e.flatMap(f)` is for an `f` that gives an
optional itself:

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let main() {
  let age:I64? = 31
  say("0: ", age)
  var best? = 0
  best = nil
  say("1: ", best)
  best = 7
  say("2: ", best)
  say("3: ", half(12).map { $0 + 1 })
  say("4: ", half(12).flatMap(half))
  say("5: ", half(7).flatMap(half))
}
```

```text
0: some(31)
1: nil
2: some(7)
3: some(7)
4: some(3)
5: nil
```

[Optional.md](Optional.md) has the rest.

Two maps are made one by `a <| b`. Where a key is in both, the arrow comes
from the map whose value it is, so `a |> b` is for that of `a`, and
`a.merged(b)` takes a function that makes one of the two:

```typescript
let main() {
  let a = ["ann": 31, "bob": 27]
  let b = ["bob": 28, "cat": 40]
  say("0: ", a <| b)
  say("1: ", a |> b)
  say("2: ", a.merged(b) { key, x, y in x > y ? x : y })
}
```

```text
0: ["ann": 31, "bob": 28, "cat": 40]
1: ["ann": 31, "bob": 27, "cat": 40]
2: ["ann": 31, "bob": 28, "cat": 40]
```

A map
remembers the order in which its keys were first set. A key can be
anything `Hashable`: a number, a `Bool`, a `Text`, `Bytes`, an array, a set or
a tuple of those, and a struct or a union whose fields all are.

## Sequences and sets

Arrays and maps are sequences: things whose elements can be walked over.
Every sequence has `map`, `filter`, `reduce` and `flatMap`, which take a
function and give an array, or for `reduce` one value. A set holds each
value once, and is a sequence too. It is written as a map without the values,
`[3:, 1:]`, and its type `[I64:]`.

```typescript
let main() {
  let xs = [3, 1, 4, 1, 5]
  say("0: ", xs.map { $0 * 2 })
  say("1: ", xs.filter { $0 > 1 }.reduce(0) { $0 + $1 })
  say("2: ", xs.flatMap { [$0, $0] }.count)

  let ages = ["ada": 36, "bob": 41]
  say("3: ", ages.filter { $0.value > 40 }.map { $0.key })

  var seen = [...xs:]
  say("4: ", seen)
  say("5: ", seen.has(4))
  seen.push(9)
  say("6: ", seen.count)
}
```

```text
0: [6, 2, 8, 2, 10]
1: 12
2: 10
3: ["bob"]
4: [3:, 1:, 4:, 5:]
5: true
6: 5
```

Those four functions are written once, for the trait `Sequence`, in an
extension of the trait itself: `extend Sequence { ... }`. A type of your
own has them as soon as it says how to walk over it.
[Sequence.md](Sequence.md) and [trait.md](trait.md#extending-a-trait)
show how.

## Input

A program reads three things: standard input, its command line, and files.

```typescript
let countLines(data:Bytes):I64 {
  var n = 0
  for byte in data {
    if byte.u8 == 10 { n += 1 }
  }
  n
}

let main() {
  let names = args()
  if names.count == 0 {
    say(countLines(input()))
    return
  }
  for name in names {
    match readFile(name) {
      .ok(data) => say(name, ": ", countLines(data)),
      .err(why) => say(name, ": ", why),
    }
  }
}
```

```bash
printf 'a\nb\n' | bin/tsugi run count.tsugi
```

```text
2
```

```bash
bin/tsugi run count.tsugi hello.tsugi nothing.txt
```

```text
hello.tsugi: 1
nothing.txt: no such file or directory
```

- `input()` is everything left on standard input, as `Bytes`, since nobody
  has said that it is text. `Text::fromUTF8(data)` is the `Text` of it, or
  `nil` if it is not UTF-8.
- `readLine()` is the next line of it, as a `Bytes?` without the newline,
  and `nil` once there is no more. It waits for that line only, so a
  program can answer each line as it comes:
  `while let line = readLine() { say(line) }`.
  `T?` is short for `Option<T>`, a standard type declared as
  `union Option<T> { .some(T), nil }`.
- `args()` is the command line as a `[Bytes]`, without the program's
  own name. The name of a file is `Bytes` or a `Text`.
- `readFile(path)` is a `Result<Bytes, FileError>`: `.ok(contents)`, or
  `.err(why)` if the file cannot be read. `Result` is another standard type,
  `union Result<T, E> { .ok(T), .err(E) }`, of which [Failures](#failures)
  says more. A `FileError` is one of `.notFound`, `.denied`, `.isDirectory`,
  `.noSpace` and `.other(n)`; its `toText()` is the reason in words.

## Output

`say` writes to standard output and `eprint` to standard error,
`writeFile` writes a whole file, and `exit` ends the program with a status
for whoever ran it. `warn` and `die` are for messages that say where in
the program they come from, as Perl's do: `warn(x)` writes
`copy.tsugi line 12: ` before `x` and a newline, and
`die(status: n, message: m)` writes `m` so and then ends the program with
status `n`.

```typescript
let main() {
  let names = args()
  if names.count != 2 {
    eprint("usage: copy FROM TO\n")
    exit(2)
  }
  let data = match readFile(names[0]) {
    .ok(data) => data,
    .err(why) =>
      die(status: 1, message: Text(names[0]) ++ ": " ++ why.toText()),
  }
  if let .err(why) = writeFile(names[1], data) {
    warn(names[1], ": ", why)
    exit(1)
  }
}
```

`exit` and `die` never return, which is why the `.err` arm above can end in
one where `Bytes` is expected. `writeFile` replaces the file if it exists.
It has nothing to hand back when it works, only a reason when it does not,
so it returns a `Result<(), FileError>`.
A file too large to be read whole is a [`File`](File.md), read in pieces, and
numbers too many for an array are in a [`Buffer`](Buffer.md).

`print` is `say` without the newline, for output that is put together a
piece at a time, and `eprint` is the same to standard error.

## Failures

`nil` says that there is no value, but not why. `Result<T, E>` does: it is
`.ok(value)`, or `.err(reason)` with a reason of whatever type the program
likes.

```ts
let digit(c:Grapheme):Result<I64, Text> {
  match I64::parse(c.bytes) {
    .some(n) => .ok(n),
    nil => .err(`not a digit: ${c}`),
  }
}

let number(text:Text):Result<I64, Text> {
  if text.isEmpty { return .err("no digits") }
  var n = 0
  for c in text { n = n * 10 + try digit(c) }
  .ok(n)
}

let main() {
  say(number("1234"))
  match number("12x4") {
    .ok(n) => say(n),
    .err(why) => say("no number, because " ++ why),
  }
}
```

```
ok(1234)
no number, because not a digit: x
```

- `Result` is a union like any other: `match` and `if let .ok(n) = ...` take
  it apart.
- `try digit(c)` is the digit if there is one. If there is not, `number`
  returns that `.err` at once, to its own caller. A function that uses `try`
  on a `Result` must itself return a `Result` with the same kind of reason.
- A `Result` is not dropped by mistake: `writeFile(path, data)` alone is an
  error. `try` before it hands a failure on, `.value!` after it stops the
  program, and `let _ =` before it lets a failure be.
- `try` works on an `Option` too, in a function that returns one: a `nil`
  is passed up.
- `map` and `flatMap` work on a `Result` as on an optional, and `mapError`
  and `flatMapError` on its reason: `number(s).mapError(f)` has the kind
  of reason that `f` gives, which is what `try` may want.

A function that can fail but has nothing to return when it does not returns
a `Result<(), E>`. `()` is the type of nothing, the one a function
without a return type has, and is written as its one value is:

```ts
let copy(from:Text, to:Text):Result<(), FileError> {
  let data = try readFile(from)
  try writeFile(to, data)
  .ok(())
}

let main() {
  match copy("notes.txt", "notes.bak") {
    .ok(_) => say("copied"),
    .err(.notFound) => say("nothing to copy"),
    .err(why) => say(why),
  }
}
```

`try` on a line of its own keeps nothing of a success and passes a failure
up, as `try writeFile(to, data)` does here.

## Waiting

A function declared `async` can wait for a value that is not there yet,
with `await`, and a call of it is the `Promise` of what it returns.

```typescript
async let slowly(n:I64):I64 {
  await sleep(0.01)
  n * n
}

async let main() {
  say("0: ", await slowly(7))
  let both = await Promise::all([slowly(2), slowly(3)])
  say("1: ", both)
}
```

```text
0: 49
1: [4, 9]
```

`sleep(seconds)` is a Promise that a timer resolves. The two calls in the
array wait at the same time: a call runs as far as its first `await` and
returns. A file can `await` at its top, with no function around: among
its statements, and in what its variables are made of, a module's too.
[Promise.md](Promise.md) has the rest, and `fetch`.

## Text

Between double quotes is a `Text`: graphemes, as a reader counts them,
whatever they are made of. A template, between backticks, is a `Text` too,
with the text of a value where `${value}` is.

```typescript
let main() {
  let s = "naïve 👨‍👩‍👧"
  say("0: ", s.count, " ", s.codePoints.count, " ", s.bytes.count)
  say("1: ", s[2], " ", s[..<5])
  say("2: ", Text(s.toArray().reversed()))
  say("3: ", s.indexOf("v"), " ", s.includes("👩"))
  say("4: ", s.splitted(" "))
  say("5: ", `${s.uppercased()}!`)
}
```

```text
0: 7 11 25
1: ï naïve
2: 👨‍👩‍👧 evïan
3: some(3) false
4: ["naïve", "👨‍👩‍👧"]
5: NAÏVE 👨‍👩‍👧!
```

A place is counted in graphemes, and what is searched for is whole
graphemes: the family is one, so no woman is found in it.
[Text.md](Text.md) has the rest, and [RegExp.md](RegExp.md) the patterns.

A handful of functions take a `Text` apart and put it together:

```typescript
let main() {
  let config = "name = tsugi\nstage = 0\n"
  for row in config.trimmedEnd().splitted("\n") {
    let pair = row.splitted("=")
    let key = pair[0].trimmed()
    let value = pair[1].trimmed()
    match Int64::parse(value.bytes) {
      .some(n) => say("0: ", `${key} is the number ${n}`),
      nil => say("1: ", `${key} is the text ${value}`),
    }
  }
  say("2: ", config.indexOf("stage"))
  say("3: ", config.startsWith("name"))
  say("4: ", ["a", "b", "c"].joined(separator: "-"))
}
```

```text
1: name is the text tsugi
0: stage is the number 0
2: some(13)
3: true
4: a-b-c
```

`indexOf` and `Int64::parse` answer with an `Option`, since the part may not
be there and the text may not be a number.

`Int64::parse` reads [`Bytes`](Bytes.md), and `s.bytes` is the UTF-8 of a
`Text`. `Text::fromUTF8(b)` goes the other way, and is `nil` where `b` is not
UTF-8.

## Modules

Every file is a module. `use` brings in another file from the same
directory, and what that file declares with `export` is then written with
the module's name in front. The rest is the file's own, as `width` is
here. A file elsewhere is used by its path from the file that says so,
under a name chosen there: `use geometry from './lib/shapes.tsugi'`.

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

`main.tsugi`:

```typescript
use geometry

let main() {
  let origin = geometry.Point(0, 0)
  let r = geometry.Shape.rect(origin, geometry.Point(3, 4))
  say("0: ", geometry.area(r))
  say("1: ", geometry.area(.dot(origin)))
  match r {
    .rect(_, far) => say("2: ", far.x),
    .dot(_) => say("3: ", "a dot"),
  }
}
```

```text
0: 12
1: 0
2: 3
```

A choice written with the dot alone needs no module name: the union it
belongs to is known from the pattern's value, or from what `area` takes.

Some of a module's names can be used bare, as in JavaScript, each under
its own name or another:

```ts
use { area, Point as P, Shape } from './geometry.tsugi'

say(area(Shape.rect(P(0, 0), P(3, 4))))
```

A module may be somewhere else altogether. `bin/tsugi` fetches it the
first time the program is built, keeps it in `.tsugi/` beside the program,
and writes its hash to `tsugi.lock`, so that what is built later is what
was built then:

```ts
use { area, Point } from 'https://example.com/lib/geometry.tsugi'
```

The folder [`modules/`](../modules/README.md) of tsugi's repository has some to
begin with: fractions, floating-point numbers of any precision, primes, CSV,
version numbers, maps and sets kept in the order of their keys, and others
whose copies share what they have in common.

And in a program built with `--js`, for a JavaScript engine, a module may
be JavaScript. It has no types, so the file says what type each function
it uses has, and [JavaScript.md](JavaScript.md) has the rest:

```ts
use { now():Float64, label(seconds:Float64):Text } from './clock.js'
```

Such a program can evaluate JavaScript too: `JSValue::eval("6 * 7")`, or
piece by piece in a `JSWorld`, which keeps what each piece declares.

`export` is the one access control. `geometry.width(a, b)` in `main.tsugi`
is an error, `` `geometry.width` is not exported by its module ``, and an
exported function cannot take or give a type that is not exported. A
type's fields go where the type does, and `export extend Point { ... }`
exports the functions in it.

The standard library needs no `use`. Its names can be used bare, but a
file may declare its own `say` or `log`, and `STD::say` and `STD::log`
still reach the standard ones. [module.md](module.md) has all of `use`
and `export`.

### A library for JavaScript

It goes the other way too: JavaScript can use a file of tsugi. What the file
exports is what it gets:

`shapes.tsugi`:

```ts
export let pi = 3.14

export let area(w:F64, h:F64 = 1.0):F64 { w * h }

export let greet(name:Text):Text { `Hello, ${name}!` }
```

`tsugi build --lib --js shapes.tsugi` writes `shapes.wasm` and, beside it,
`shapes.js`, which a page, Deno, Node and Bun import as any other module, and
`shapes.d.ts` with its types for TypeScript:

```js
import { area, greet, pi } from "./shapes.js";

area(2); // 2
greet("次"); // "Hello, 次!"
```

Numbers, `Bool`, `Text`, `Bytes` and `BigInt` cross both ways, an `async`
function gives a Promise, and a mistake is an `Error` that says what was wrong
and where. [library.md](library.md) has the rest.

## Where next

- [reference.md](reference.md) states every rule.
- Each standard type has a page of its own: [Integers.md](Integers.md),
  [BigInt.md](BigInt.md), [FloatingPoint.md](FloatingPoint.md),
  [Bool.md](Bool.md),
  [Text.md](Text.md), [Bytes.md](Bytes.md), [Array.md](Array.md), [Dict.md](Dict.md),
  [Set.md](Set.md), [Sequence.md](Sequence.md),
  [Optional.md](Optional.md), [Result.md](Result.md),
  [Promise.md](Promise.md) and [Tuple.md](Tuple.md).
- [type.md](type.md) is the map of the types, with `enum` and
  `typealias`; [Function.md](Function.md), [struct.md](struct.md),
  [union.md](union.md) and [trait.md](trait.md) go through what a program
  declares.
- [flowcontrol.md](flowcontrol.md) goes through `if`, `match`, `for`, `while`
  and what leaves them.
- [literals.md](literals.md) and [operators.md](operators.md) list every
  literal and operator.
- [TODO.md](../TODO.md) lists what tsugi does not have yet.
