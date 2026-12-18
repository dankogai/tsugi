# trait

A `trait` names what a type may promise to have: functions and
properties, without bodies. `extend Type:Trait` keeps the promise, and a
generic function can then ask for it.

```typescript
trait Described {
  let .describe():Bytes
}

struct Point { .x:I64, .y:I64 }

extend Point:Described {
  let .describe():Bytes {
    'a point at ' ++ .x.text().bytes ++ ',' ++ .y.text().bytes
  }
}

extend Bool:Described {
  let .describe():Bytes { if self { 'yes' } else { 'no' } }
}

let announce<T:Described>(x:T) { say("0: ", 'this is ' ++ x.describe()) }

let main() {
  announce(Point(1, 2))
  announce(true)
  say("1: ", Point(3, 4).describe())
}
```

```text
0: this is a point at 1,2
0: this is yes
1: a point at 3,4
```

## What a trait can ask for

| Written in the trait        | Asks the type for                            |
| --------------------------- | -------------------------------------------- |
| `let .name(a:A):R`          | a function called on a value, `x.name(a)`    |
| `var .name(a:A):R`          | the same, which changes the value            |
| `let ::name(a:A):R`         | a function of the type, `T::name(a)`         |
| `let .name<U>(a:U):R`       | a function with type parameters of its own; [below](#generic-functions) |
| `let .name:R`              | a property that is read, `x.name`            |
| `let ::name:R`             | a property of the type, `T::name`            |
| `var .name:R`              | a property that is read and assigned to      |
| `let ::(infix ±)(lhs:Self, rhs:Self):R` | the function of an operator, `a ± b`; [below](#operators) |
| `let ([i:A]):R`             | a subscript that is read, `x[i]`; [below](#subscripts) |
| `var ([i:A]):R`             | a subscript that is read and assigned to     |

`Self` in a trait stands for the type that implements it.

```typescript
trait Shape {
  let .area:I64
  var .side:I64
  let ::unit():Self
  let .bigger(other:Self):Bool
}

struct Square { .s:I64 }

extend Square:Shape {
  let .area:I64 { .s * .s }
  var .side:I64 {
    get { .s }
    set { .s = newValue }
  }
  let ::unit():Square { Square(1) }
  let .bigger(other:Square):Bool { .area > other.area }
}

let grown<T:Shape>(x:T):T {
  var y = x
  y.side = y.side + 1
  y
}

let main() {
  let u = Square::unit()
  let g = grown(Square(2))
  say("0: ", g.area)
  say("1: ", g.bigger(u))
}
```

```text
0: 9
1: true
```

An extension that names a trait gives the type everything the trait asks
for that the type [does not have yet](#what-the-type-already-has), each
with the trait's signature, and nothing else. What it gives
becomes the type's own, so `Square(2).area` works without any trait in
sight. A `let` property in a trait is also met by a `var` one. A
function must be declared `var` exactly when the trait's is: a caller that
knows only the trait knows from it whether the value changes.

## What the type already has

An extension leaves out what the type already has. A function from
another extension counts, the program's or the standard library's, and
so does a field of a struct, for a property:

```typescript
trait Plus { let .plus(y:Self):Self }
trait Named { let .name:Bytes }

struct Money { .cents:I64, .name:Bytes }
extend Money {
  let .plus(b:Money):Money { Money(.cents + b.cents, .name) }
}

extend Money:Plus {}
extend Money:Named {}
extend Int64:Plus {}
extend Complex<F:FloatingPoint>:Plus {}

let sum<T:Plus>(a:T, b:T):T { a + b }
let hello<T:Named>(x:T):Bytes { 'hello, ' ++ x.name }

let main() {
  say("0: ", sum(1, 2))
  say("1: ", sum(1.0 + 2.0.i, 3.0 + 4.0.i))
  say("2: ", sum(Money(150, 'yen'), Money(275, 'yen')).cents)
  say("3: ", hello(Money(1, 'yen')))
}
```

```text
0: 3
1: (4.0+6.0.i)
2: 425
3: hello, yen
```

- The extension is still written, if with nothing in it: a type is of a
  trait only where an `extend` says so.
- What the type has must be what the trait asks for, the same types and
  `let` or `var` alike. If it is not, the error says what it should be:
  "`Money` has a `plus` that is not `let .plus(Money):Money`, which
  `Plus` asks for".
- A field meets `let .name:T`, and `var .name:T` too: it is read and
  assigned to. A property is never given the name of a field, in any
  extension: "`Money` already has a field `name`".
- An extension may give some of what the trait asks for and leave the
  rest to the type.
- Two traits that ask for the same function are both met by the one
  the type has.
- For a generic type, the extension asks of its type parameters what
  the function's own extension does: `Complex<F>` has `plus` only where
  `F` is `FloatingPoint`.
- A function that its module does not export is not there for an
  extension in another file.
- What is built into `Bytes`, arrays and floats counts too: `count` and
  `slice` of `Bytes` and arrays, `push` and `pop` of arrays, and
  `sign`, `exponent` and `significand` of a float. So does what an
  [extension of a trait](#extending-a-trait) gives every type of that
  trait, such as `plusChecked` of the integers:

```typescript
trait Counted { let .count:I64 }
extend Bytes:Counted {}
extend Array<T>:Counted {}
extend Text:Counted {}

trait Stack<E> { var .push(x:E); var .pop():E }
extend Array<T>:Stack<T> {}

trait Checked { let .plusChecked(y:Self):Result<Self, ArithmeticError> }
extend I64:Checked {}
extend U8:Checked {}

let empty<T:Counted>(x:T):Bool { x.count == 0 }
let swapTop<E, S:Stack<E>>(var s:S) {
  let a = s.pop()
  let b = s.pop()
  s.push(a)
  s.push(b)
}
let fits<T:Checked>(a:T, b:T):Bool {
  match a.plusChecked(b) {
    .ok(_) => true,
    .err(_) => false,
  }
}

let main() {
  say("0: ", empty(''))
  say("1: ", empty([1, 2]))
  say("2: ", empty(Text('')))
  var xs = [1, 2, 3]
  swapTop(var xs)
  say("3: ", xs)
  say("4: ", fits(100, 200))
  say("5: ", fits(U8(100), U8(200)))
}
```

```text
0: true
1: false
2: true
3: [1, 3, 2]
4: true
5: false
```

- The `[i]` of `Bytes`, arrays, maps and a `Text` counts for a
  [subscript](#subscripts) that a trait asks for, and so does a
  subscript that an extension of another of the type's traits gives.
- A function with type parameters of its own, such as `map`, counts
  for one that the trait asks for with as many:
  [generic functions](#generic-functions).

## Bounds

A type parameter followed by `: Trait` takes only types that implement
it, and inside the function what the trait asks for can be used on it.
Several traits are joined with `+`. A function of the type is reached
through the parameter: `T::zero()`.

```typescript
trait Zero {
  let ::zero():Self
}

trait Joins {
  let .joined(with:Self):Self
}

extend Int64:Zero {
  let ::zero():I64 { 0 }
}

extend Int64:Joins {
  let .joined(with:I64):I64 { self + with }
}

extend Bytes:Zero {
  let ::zero():Bytes { '' }
}

extend Bytes:Joins {
  let .joined(with:Bytes):Bytes { self ++ with }
}

let total<T:Zero + Joins>(xs:[T]):T {
  var sum = T::zero()
  for x in xs { sum = sum.joined(with: x) }
  sum
}

let main() {
  say("0: ", total([1, 2, 3]))
  say("1: ", total(['a', 'b', 'c']))
}
```

```text
0: 6
1: abc
```

Which extension runs is settled when the program is compiled, from the
type `T` turns out to be; nothing is looked up while it runs.

On a type parameter, as on any type but a number, `a + b` is
`a.plus(b)`, so with a trait that asks for `let .plus(y:Self):Self`,
`sum = sum + x` works: see [operators.md](operators.md#arithmetic). The
numbers have `plus` already, from [`Arithmetic`](#the-number-traits).

## Operators

A trait may ask for the function of an operator, written as a type gives
one (see [operators.md](operators.md#your-own-operators)). Generic code
can then use the operator on the type parameter:

```typescript
infix operator <+>: AdditionPrecedence
prefix operator ~~

trait Monoid {
  let ::empty:Self
  let ::(infix <+>)(lhs:Self, rhs:Self):Self
  let ::(prefix ~~)(x:Self):Self
}

extend I64:Monoid {
  let ::empty = 0
  let ::(infix <+>)(lhs:I64, rhs:I64):I64 { lhs + rhs }
  let ::(prefix ~~)(x:I64):I64 { x * 10 }
}

extend Text:Monoid {
  let ::empty = Text('')
  let ::(infix <+>)(lhs:Text, rhs:Text):Text { lhs ++ rhs }
  let ::(prefix ~~)(x:Text):Text { x ++ x }
}

let concat<T:Monoid>(xs:[T]):T {
  var out = T::empty
  for x in xs { out = out <+> ~~x }
  out
}

let main() {
  say("0: ", concat([1, 2, 3]))
  say("1: ", concat([Text('ab'), Text('c')]))
}
```

```text
0: 60
1: ababcc
```

- An operator is asked for as `let ::(infix ±)`, `let ::(prefix √)` or
  `let ::(postfix °)`. Like other functions of a type, it has no `var`.
- Asking for `+`, `-`, `*`, `/`, `%`, `&+`, `&-`, `&*` or `&/`, or for `-`
  or `+` before a value, asks for the method it is: `let ::(infix +)(lhs:
  Self, rhs:Self):Self` is `let .plus(rhs:Self):Self`. So the first value
  is a `Self`.
- On values of a type parameter, `a ± b` is the function of `±` in one of
  its traits; if neither operand's type has one, it is an error.

An [extension of the trait](#extending-a-trait) may give an operator a
function, which every type of the trait then has. It takes a `Self`, so
that the values it is given say which type's it is:

```typescript
infix operator <+>: AdditionPrecedence

trait Joined {
  let .joined(y:Self):Self
}

extend Joined {
  let ::(infix <+>)(lhs:Self, rhs:Self):Self { lhs.joined(rhs) }
}

extend I64:Joined {
  let .joined(y:I64):I64 { self * 10 + y }
}

let main() {
  say("0: ", 1 <+> 2 <+> 3)
  say("1: ", I64::(infix <+>)(4, 5))
}
```

```text
0: 123
1: 45
```

That is how every integer and float has `**`: core gives it to
`FixedWidthInteger` and `ElementaryFunctions`.

## Refining a trait

A trait may name other traits after a colon, joined with `+`: every type
of it must be of those too. A parameter bound by it has their functions
as well as its own.

```typescript
trait Named {
  let .name():Bytes
}

trait Shape: Named + Printable {
  let .area():I64
}

struct Square { .side:I64 }

extend Square:Named {
  let .name():Bytes { 'square' }
}

extend Square:Printable {
  let .text():Text { Text('[]') }
}

extend Square:Shape {
  let .area():I64 { .side * .side }
}

let describe<S:Shape>(s:S):Bytes {
  s.name() ++ ' of ' ++ s.area().text().bytes ++ ' ' ++ s.text().bytes
}

let named<N:Named>(n:N):Bytes { n.name() }

let main() {
  say("0: ", describe(Square(3)))
  say("1: ", named(Square(2)))
}
```

```text
0: square of 9 []
1: square
```

- A type that implements `Shape` must implement `Named` and `Printable`
  too, each in an `extend` of its own; it is an error if one is missing.
- `S:Shape` is as `S:Shape + Named + Printable`, so `describe` may call
  `name` and `text`, and pass `s` to `named`.
- A trait refines what the traits it names refine, too. It cannot refine
  itself, by any path, nor a trait with type parameters.
- The standard number traits are built this way: `FloatingPoint` refines
  [`ElementaryFunctions`](#the-number-traits), which complex numbers
  implement too.

## Generic types

An extension of a generic type covers all its arguments at once, and
says what it needs of them.

```typescript
recursive union List<T> { .cons(T, List<T>), nil }

extend List<T:Printable>:Printable {
  let .text():Text {
    match self {
      .cons(head, nil) => head.text(),
      .cons(head, rest) => `${head} then ${rest}`,
      nil => "nothing",
    }
  }
}

let main() {
  let l:List<I64> = .cons(1, .cons(2, .cons(3, nil)))
  say("0: ", l)
  say("1: ", List<Bytes>.nil)
}
```

```text
0: 1 then 2 then 3
1: nothing
```

## Extending a trait

`extend Trait { ... }`, with a trait where a type would be and none
after a colon, gives functions and properties to every type that
implements the trait.
Their bodies use what the trait asks for, so a type writes the one
function the trait needs and has all the others.

```typescript
trait Named {
  let .name():Bytes
}

extend Named {
  let .greeting():Bytes { 'hello, ' ++ .name() }
  let .initial:Bytes { .name().slice(0, 1) }
  let .tagged<T:Printable>(tag:T):Bytes { .name() ++ '#' ++ tag.text().bytes }
}

struct Person { .first:Bytes }
extend Person:Named {
  let .name():Bytes { .first }
}

struct Robot { .serial:I64 }
extend Robot:Named {
  let .name():Bytes { 'unit ' ++ .serial.text().bytes }
  // A type's own function is used in place of the one given.
  let .greeting():Bytes { 'BEEP' }
}

let welcome<T:Named>(x:T) { say("0: ", x.greeting() ++ '!') }

let main() {
  let ada = Person('ada')
  say("1: ", ada.greeting())
  say("2: ", ada.initial)
  say("3: ", ada.tagged(7))
  say("4: ", Robot(9).greeting())
  welcome(ada)
  welcome(Robot(9))
}
```

```text
1: hello, ada
2: a
3: ada#7
4: BEEP
0: hello, ada!
0: hello, unit 9!
```

- Inside, `self` is a value of whatever type implements the trait, and
  `Self` is that type: only what the trait asks for, and what its
  extensions give, can be used on it.
- A function given this way may have type parameters of its own.
- A type that declares a function of the same name has its own, and
  `value.name()` on a value of that type calls it. Where the type is
  only known as a type parameter, as in `welcome` above, the trait's
  is called: which function runs is settled from what is known where
  the call is written.
- Only functions and properties of values are given, `let .name`,
  [subscripts](#subscripts) and the functions of
  [operators](#operators); not other functions of the type, and not
  variables.
- A trait may be extended in any file, any number of times, but with
  each name once.
- An extension may ask something of the trait's parameters,
  `extend Sequence<Element:Comparable>`:
  [below](#extensions-with-bounds).

## Traits with parameters

A trait may take types of its own, which each type that implements it
settles. `Sequence<Element>` is the standard one: an array of `T` is a
`Sequence<T>`.

```typescript
trait Container<Item> {
  let .items():[Item]
}

extend Container {
  let .first:Item? {
    if .items().count > 0 { .some(.items()[0]) } else { nil }
  }
}

struct Pair { .a:I64, .b:I64 }
extend Pair:Container<I64> {
  let .items():[I64] { [.a, .b] }
}

struct Box<T> { .held:T }
extend Box<T>:Container<T> {
  let .items():[T] { [.held] }
}

let size<T, C:Container<T>>(c:C):I64 { c.items().count }
let sum<C:Container<I64>>(c:C):I64 {
  var total = 0
  for x in c.items() { total += x }
  total
}

let main() {
  say("0: ", Pair(7, 8).first)
  say("1: ", Box('x').first)
  say("2: ", size(Pair(1, 2)))
  say("3: ", size(Box(true)))
  say("4: ", sum(Pair(3, 4)))
}
```

```text
0: some(7)
1: some('x')
2: 2
3: 1
4: 7
```

- The parameters are named in the trait's functions and in its
  extensions, like `Item` above.
- `extend Type:Trait<Args>` says what they are for that type, and a
  bound says what they must be: `C:Container<I64>`, or `C:Container<T>`
  with a type parameter that is then whatever the type makes it.
- A type implements a trait once, so its arguments follow from the
  type: a `Pair` is a `Container<I64>` and nothing else.

## Extensions with bounds

An extension of a trait may name the trait's parameters again and say
what they must be. What it gives is then there only for the types of
the trait that make them so.

```typescript
trait Container<Item> {
  let .items():[Item]
}

// For every Container.
extend Container {
  let .size:I64 { .items().count }
}

// Only where the items are Printable.
extend Container<Item:Printable> {
  let .labels():[Text] { .items().map { $0.text() } }
}

// The parameter under another name, and another trait.
extend Container<E:Comparable> {
  let .largest:E? { .items().sorted { $0 > $1 }.first }
}

struct Opaque { .n:I64 }

struct Box<T> { .held:[T] }
extend Box<T>:Container<T> {
  let .items():[T] { .held }
}

let top<C:Container<E>, E:Comparable>(c:C):E? { c.largest }

// A standard trait is extended the same way.
extend Sequence<Element:Comparable> {
  let .median:Element? {
    let all = .sorted()
    all.slice(all.count / 2, all.count).first
  }
}

let main() {
  say("0: ", Box([3, 9, 4]).labels())
  say("1: ", Box([3, 9, 4]).largest)
  say("2: ", Box([Opaque(1)]).size)
  say("3: ", top(Box(['b', 'a'])))
  say("4: ", [2.5, 1.5].median)
  say("5: ", 'tsugi'.median)
}
```

```text
0: ["3", "9", "4"]
1: some(9)
2: 1
3: some('b')
4: some(2.5)
5: some(115)
```

- It names every parameter of the trait, in order, under the trait's
  names or its own, `E` for `Item`, and follows each with the traits it
  asks for, if any: `extend Table<K, V:Printable>`.
- `Box([Opaque(1)])` has `size` and neither of the others:
  `.labels()` on it is refused, "`Opaque` does not implement
  `Printable`".
- A generic function has them where it asks its own type parameter for
  the same, as `top` does; without `E:Comparable` the answer is "`E` is
  not known to implement `Comparable`; declare it `E:Comparable`".
- Inside, the parameter is of those traits, and what another extension
  gives under the same bounds can be called.
- A trait still has each name once, whatever its extensions ask for:
  not one `labels` for `Printable` items and another for the rest.
- An extension that [counts](#what-the-type-already-has) such a
  function for another trait asks its type parameter for the same:
  `extend Box<T:Printable>:Labelled {}`.
- Core gives sequences `joined`, `splitted`, `sorted()`, `min` and
  `max` so: of one whose elements are `Joinable`, `Equatable` or
  `Comparable`. See [Sequence](Sequence.md#in-order).

## Generic functions

A function that a trait asks for may have type parameters of its own,
as a function in an extension may. They come after the trait's, and
each call settles them anew.

```typescript
trait Mapped<E> {
  let .map<U>(f:(E):U):[U]
  let .tagged<U:Printable>(tag:U):[Text]
}

struct Pair<T> { .a:T, .b:T }

extend Pair<T:Printable>:Mapped<T> {
  let .map<R>(f:(T):R):[R] { [f(.a), f(.b)] }
  let .tagged<L:Printable>(tag:L):[Text] {
    .map { tag.text() ++ " " ++ $0.text() }
  }
}

extend Array<T> {
  let .tagged<L>(tag:L):[Text] { [.count.text() ++ " items"] }
}

extend Array<T>:Mapped<T> {}

let lengths<S:Mapped<Bytes>>(s:S):[I64] { s.map { $0.count } }
let halves<S:Mapped<I64>>(s:S):[Float64] { s.map { Float64($0) / 2.0 } }
let numbered<S:Mapped<E>, E>(s:S):[Text] { s.tagged(1) ++ s.tagged("no.") }

let main() {
  say("0: ", lengths(Pair('four', 'seven')))
  say("1: ", lengths(['a', 'bc', 'def']))
  say("2: ", halves(Pair(1, 2)))
  say("3: ", halves([3, 4, 5]))
  say("4: ", numbered(Pair(2.5, 3.5)))
  say("5: ", numbered([true, false]))
}
```

```text
0: [4, 5]
1: [1, 2, 3]
2: [0.5, 1.0]
3: [1.5, 2.0, 2.5]
4: ["1 2.5", "1 3.5", "no. 2.5", "no. 3.5"]
5: ["2 items", "2 items"]
```

- `s.map { $0.count }` makes `U` an `Int64` and
  `s.map { Float64($0) / 2.0 }` a `Float64`, whatever `S` is.
- The function that keeps the promise has as many type parameters, in
  the same places. Their names are its own: `R` for `U`, `L` for `U`.
- A type parameter may have bounds, `U:Printable`, and a call must then
  give it such a type. The function that keeps the promise asks for
  the same or for less, as the `tagged` of an Array does, never for
  more: "`tagged` must be `let .tagged<U:Printable>(U):[Text]` to
  implement `Mapped`".
- What the type already has counts here as anywhere:
  `extend Array<T>:Mapped<T> {}` is enough, for `map` is what the
  extension of `Sequence` gives every Array, and `tagged` is its own.
- A type parameter of the function is not named as one of the trait's.
- Only a function has them: a property, a subscript and the function
  of an operator have none.

## Subscripts

A trait asks for a subscript as an extension declares one, without the
body: `let ([i:I64]):E` asks that `x[i]` be an `E` when `i` is an `I64`,
and `var ([i:I64]):E` that `x[i] = e` can be written as well.

```typescript
trait Cells<E> {
  let .size:I64
  var ([i:I64]):E
}

struct Row { .cells:[F64] }

extend Row:Cells<F64> {
  let .size:I64 { .cells.count }
  var ([i:I64]):F64 {
    get { .cells[i] }
    set { .cells[i] = newValue }
  }
}

struct Ring { .items:[Bytes] }

extend Ring {
  let .size:I64 { .items.count }
  var ([at:Int64]):Bytes {
    get { .items[at % .items.count] }
    set { .items[at % .items.count] = newValue }
  }
}

extend Ring:Cells<Bytes> {}

extend Cells {
  let .first:E { self[0] }
  var .fill(with:E) { for i in 0 ..< .size { self[i] = with } }
}

let swap<E, S:Cells<E>>(var xs:S, i:I64, j:I64) {
  let kept = xs[i]
  xs[i] = xs[j]
  xs[j] = kept
}

let main() {
  var row = Row([1.5, 2.5, 3.5])
  swap(var row, 0, 2)
  say("0: ", (row.cells, row.first))
  var ring = Ring(['a', 'b', 'c'])
  swap(var ring, 0, 4)
  say("1: ", ring.items)
  ring.fill(with: 'z')
  say("2: ", ring.items)
}
```

```text
0: ([3.5, 2.5, 1.5], 3.5)
1: ['b', 'a', 'c']
2: ['z', 'z', 'z']
```

- A subscript is known by what it takes, not by a name: the type's
  meets the trait's when it takes the same type and gives the same one.
  The name between the brackets is each one's own, `i` and `at` above,
  and `I64` and `Int64` are one type.
- `let` asks for a subscript that is read. A type's `var` subscript
  meets it, as a `var` property meets a `let` one, and keeps its `set`;
  on a value known only by the trait, `xs[i]` is then read and not
  assigned to.
- `var` asks for the `set` as well, and the type's must be a `var`
  subscript. `xs[i] = x`, `xs[i] += x` and `f(var xs[i])` are then
  written on a value known only by the trait, which must be a `var`, as
  `xs` of `swap` is.
- In `extend Type:Trait { }` the subscript is declared as in any other
  extension. One that the type has from another extension is taken by
  an empty `extend Type:Trait {}`
  [as the type has it](#what-the-type-already-has).
- A trait may ask for several, which take different types, as a type
  may have several.
- An extension of the trait reads it as `self[i]`, as `first` does, and
  assigns to it in a function declared `var`, as `fill` does.
- So is one that an extension of another of the type's traits gives,
  which is shown further down.

`JSON` and `SION` have the same two subscripts, and one trait names
them:

```typescript
trait Keyed {
  var ([key:Text]):Self
  var ([i:I64]):Self
}

extend JSON:Keyed {}
extend SION:Keyed {}

let firstUser<T:Keyed>(doc:T):T { doc["users"][0] }
let rename<T:Keyed>(var doc:T, to:T) { doc["users"][0] = to }

let main() {
  var json = JSON::parse("{\"users\": [\"ann\", \"bob\"]}")
  var sion = SION::parse("[\"users\": [\"cy\", \"di\"]]")
  say("0: ", (firstUser(json), firstUser(sion)))
  rename(var json, to: "zoe")
  rename(var sion, to: "zed")
  say("1: ", json)
  say("2: ", sion)
}
```

```text
0: ("ann", "cy")
1: {"users":["zoe","bob"]}
2: ["users":["zed","di"]]
```

An extension of a trait gives a subscript to every type of the trait,
as it gives a function, and with `var` a `set` as well:

```typescript
trait Stored<E> {
  let .size:I64
  let .at(i:I64):E
  var .put(i:I64, x:E)
}

extend Stored {
  var ([i:I64]):E {
    get { .at(i) }
    set { .put(i, newValue) }
  }
}

struct Row { .cells:[F64] }

extend Row:Stored<F64> {
  let .size:I64 { .cells.count }
  let .at(i:I64):F64 { .cells[i] }
  var .put(i:I64, x:F64) { .cells[i] = x }
}

let shift<E, S:Stored<E>>(var xs:S) {
  for i in 1 ..< xs.size { xs[i - 1] = xs[i] }
}

let main() {
  var row = Row([1.5, 2.5, 3.5])
  row[0] = 9.5
  row[1] += 1.0
  say("0: ", row.cells)
  shift(var row)
  say("1: ", (row.cells, row[0]))
}
```

```text
0: [9.5, 3.5, 3.5]
1: ([3.5, 3.5, 3.5], 3.5)
```

- `row[0] = 9.5` runs the trait's `set` with `row` as `self`, and so
  does `xs[i - 1] = xs[i]` on a value known only by the trait.
- A trait has one subscript for each type between the brackets, among
  those it asks for and those its extensions give.
- A type's own subscript comes before the one its trait gives, as its
  own function does, when the two are written alike.

Another trait may ask for the subscript that this one gives, and an
empty extension takes it, as it takes a function the type already has:

```typescript
trait Stored<E> {
  let .at(i:I64):E
  var .put(i:I64, x:E)
}

extend Stored {
  var ([i:I64]):E {
    get { .at(i) }
    set { .put(i, newValue) }
  }
}

trait Cells<E> { var ([i:Int64]):E }

struct Row { .cells:[F64] }

extend Row:Stored<F64> {
  let .at(i:I64):F64 { .cells[i] }
  var .put(i:I64, x:F64) { .cells[i] = x }
}

extend Row:Cells<F64> {}

let swap<E, C:Cells<E>>(var xs:C, i:I64, j:I64) {
  let kept = xs[i]
  xs[i] = xs[j]
  xs[j] = kept
}

let main() {
  var row = Row([1.5, 2.5, 3.5])
  swap(var row, 0, 2)
  say(row.cells)
}
```

```text
[3.5, 2.5, 1.5]
```

- `Cells` asks for a subscript that takes an `Int64`, and `Row` has
  one through `Stored`: it is the one that takes the same type, by
  whatever name that was written, `I64` here.
- One that is only read, given with `let`, meets a trait that asks
  with `let` and none that asks with `var`.
- It must give back what the trait asks for, `F64` here, once the
  giving trait's own parameters are those of the type's extension for
  it: `E` is `F64` for a `Row`.
- A subscript of the type's own for the same type is the one counted.
- An extension of a trait that its module does not export gives its
  subscript only in that module, and counts only there.

The `[i]` built into `Bytes`, arrays, maps and a `Text` is a subscript
to a trait as well, and an empty extension takes it:

```typescript
trait Indexed<E> {
  let .count:I64
  let ([i:I64]):E
}

extend Array<T>:Indexed<T> {}
extend Bytes:Indexed<Byte> {}

trait Slots<E> {
  let .count:I64
  var ([i:I64]):E
}

extend Array<T>:Slots<T> {}

trait Lookup<K, V> { let ([key:K]):V? }

extend Map<K:Hashable, V>:Lookup<K, V> {}

let last<E, S:Indexed<E>>(xs:S):E { xs[xs.count - 1] }

let reverse<E, S:Slots<E>>(var xs:S) {
  for i in 0 ..< xs.count / 2 {
    let j = xs.count - 1 - i
    let kept = xs[i]
    xs[i] = xs[j]
    xs[j] = kept
  }
}

let find<K, V, T:Lookup<K, V>>(t:T, key:K, or:V):V { t[key] ?? or }

let main() {
  say("0: ", (last([1, 2, 3]), last('abc')))
  var xs = ['a', 'b', 'c']
  reverse(var xs)
  say("1: ", xs)
  let ages = ['ann': 30]
  say("2: ", (find(ages, 'ann', or: 0), find(ages, 'bob', or: -1)))
}
```

```text
0: (3, 99)
1: ['c', 'b', 'a']
2: (30, -1)
```

- An array's `[i]` is read and assigned to, so it meets a trait that
  asks with `let` and one that asks with `var`. Those of `Bytes` and a
  `Text` are only read, and meet `let`: a `Byte` and a `Character`.
- A map's `[key]` gives a `V?`, since the key may not be there, and is
  given a `V`: it meets `let ([key:K]):V?` and no `var`. A key is
  `Hashable`, which the extension says: `Map<K:Hashable, V>`.
- A range of places counts too: `let ([places:Range<I64>]):Self` is met
  by arrays, `Bytes` and a `Text`, and is only read.
- These types are still given no subscript of their own: where a trait
  asks for one, their extension for it is empty.

## The standard traits

Four traits are known to every program, and stand behind operators,
`say` and maps:

```ts
trait Equatable  { let .equals(b:Self):Bool }
trait Comparable: Equatable { let .less(b:Self):Bool }
trait Hashable: Equatable { let .hashValue:I64 }
trait Printable  { let .text():Text }
```

| Trait        | Gives a type                                  |
| ------------ | --------------------------------------------- |
| `Equatable`  | `==` and `!=`                                 |
| `Comparable` | `<`, `<=`, `>` and `>=`; it refines `Equatable` |
| `Hashable`   | use as the key of a map; it refines `Equatable` |
| `Printable`  | `say`, `print`, `warn`, `x.text()` and `Text(x)` |

```typescript
struct Version { .major:I64, .minor:I64 }

extend Version:Equatable {
  let .equals(b:Version):Bool {
    .major == b.major && .minor == b.minor
  }
}

extend Version:Comparable {
  let .less(b:Version):Bool {
    .major < b.major || (.major == b.major && .minor < b.minor)
  }
}

extend Version:Hashable {
  let .hashValue:I64 { .major * 1000 + .minor }
}

extend Version:Printable {
  let .text():Text { `${.major}.${.minor}` }
}

let main() {
  let a = Version(1, 2)
  let b = Version(1, 10)
  say("0: ", a)
  say("1: ", a == b)
  say("2: ", a < b)
  say("3: ", a >= b)
  let names = [a: 'old', b: 'new']
  say("4: ", names[Version(1, 10)])
  say("5: ", [b, a])
}
```

```text
0: 1.2
1: false
2: true
3: false
4: some('new')
5: [1.10, 1.2]
```

`x.text()` is a [`Text`](Text.md), and `x.toString()` is the same,
as JavaScript has it; a template, `` `${x}` ``, takes it too. A type may
give its `text` arguments of its own, each with a default:
[`n.text(radix: 16)`](Integers.md#in-other-bases) is an integer in hex.
The text of Bytes is only for ASCII; see [Bytes.md](Bytes.md#text-and-other-types).

`Hashable` refines `Equatable`: equal values must have equal
`hashValue`s, which says nothing without `==`. So a type is made
`Hashable` only once it is `Equatable`, and a `T:Hashable` can be
compared with `==` as well as be a key.

`Comparable` refines `Equatable` too: `a <= b` is `a < b` or `a == b`,
and two values neither of which is less are the same one. So a type is
made `Comparable` only once it is `Equatable`, and a `T:Comparable` has
`==` beside `<`.

The numbers, `Bool` and `Bytes` implement all four. Arrays, tuples and
optionals implement each when what they hold does, an
[`enum`](type.md#enum) implements all four without being told, and a
struct or union none until the program says how.

A fifth, [`Sequence<Element>`](Sequence.md), is what arrays, maps and
sets have in common, and gives them `map`, `filter`, `reduce` and
`flatMap`.

## The number traits

Ten more traits say what kind of number a type is.

| Trait             | Types                               | Asks for                      |
| ----------------- | ----------------------------------- | ----------------------------- |
| `Arithmetic`      | every integer and float type, `Bool`, `BigInt`, `Complex<F>` | `a.plus(b)`, `a.minus(b)`, `a.times(b)`, `a.div(b)` and `a.unaryPlus()`, which are `+`, `-`, `*`, `/` and `+a` |
| `Numeric`         | every integer and float type, `Bool`, `BigInt` | `x.abs()`; and `Arithmetic` |
| `Strideable`      | `I8` to `I64`, `U8` to `U64`, `Byte` | `T::max`, `T::min`, `x.advanced(by: n)`, `x.distance(to: y)`: what a [range](Range.md) is of; and `Comparable` |
| `Integer`         | `I8` to `I64`, `U8` to `U64`, `BigInt` | `x.i64`, `T::fromI64(n)`, `T::parse(s)`, and `a.rem(b)`, which is `%`; and `Numeric`, `Comparable` and `Printable` |
| `FixedWidthInteger` | `I8` to `I64`, `U8` to `U64`      | `x.hex`, `T::pow(base, exponent, mod)`, `T::random(range, using)`, and `a.plusNocheck(b)`, `minusNocheck`, `timesNocheck` and `divNocheck`, which are `&+`, `&-`, `&*` and `&/`; and `Integer` and `Strideable` |
| `SignedInteger`   | `I8`, `I16`, `I32`, `I64`, `BigInt` | `a.unaryMinus()`, which is `-a`; and `Integer` |
| `UnsignedInteger` | `U8`, `U16`, `U32`, `U64`           | nothing but `Integer`         |
| `BinaryInteger`   | `I8` to `I64`, `U8` to `U64`, `BigInt` | what [`n.bits`](Integers.md#bits) shows; and `Integer` |
| `ElementaryFunctions` | `F64`, `F32`, `Complex<F>`      | `T::exp(x)`, `T::log(x)`, `T::pow(x, y)`, `x.sqrt()`, and the trigonometric and hyperbolic functions and their inverses: `T::sin(x)` to `T::atanh(x)` |
| `FloatingPoint`   | `F64`, `F32`                        | `T::nan`, `T::infinity`, `T::pi`, `T::greatestFiniteMagnitude`, `T::leastNormalMagnitude`, `T::leastNonzeroMagnitude`, `T::ulpOfOne`, the rest of the functions of JavaScript's `Math`, `T::atan2(y, x)` and the others of [FloatingPoint.md](FloatingPoint.md#the-functions-of-math), `x.f64`, `T::fromF64(x)`, `x.hex`, `T::random(from, to, using)`, `a.unaryMinus()`, `a.rem(b)`; and `Numeric`, `ElementaryFunctions` and `Printable` |

```typescript
let span<T:FixedWidthInteger>(x:T):Bytes {
  T::min.text().bytes ++ ' to ' ++ T::max.text().bytes
}

let size<T:Numeric>(x:T):T { x.abs() }

let total<T:Numeric>(xs:[T], zero:T):T {
  var s = zero
  for x in xs { s = s + x }
  s
}

let twice<T:Arithmetic>(x:T):T { x + x }

let top<T:FloatingPoint>(x:T):T { T::greatestFiniteMagnitude }

let main() {
  say("0: ", U8::max)
  say("1: ", I8::min)
  say("2: ", span(U16(0)))
  say("3: ", span(0))
  say("4: ", size(-3))
  say("5: ", size(-3.5))
  say("6: ", total([1, 2, 3], 0))
  say("7: ", total([0.5, 0.25], 0.0))
  say("8: ", twice(21))
  say("9: ", twice(Complex(1.5, -2.0)))
  say("10: ", I8(100).plusChecked(28))
  say("11: ", top(1.0))
  say("12: ", top(F32(1.0)))
}
```

```text
0: 255
1: -128
2: 0 to 65535
3: -9223372036854775808 to 9223372036854775807
4: 3
5: 3.5
6: 6
7: 0.75
8: 42
9: (3.0-4.0.i)
10: err(overflow)
11: 1.7976931348623157e+308
12: 3.4028235e+38
```

- `T::max` and `T::min` are [properties of the type](#what-a-trait-can-ask-for),
  which a trait asks for as `let ::max:Self` and an extension gives as
  `let ::max = 255`. A trait of your own can ask for one the same way.
- `x.abs()` of the least value of a signed integer type traps: it has no
  positive of its type.
- `x.i64` and `T::fromI64(n)` carry an integer of any type to an Int64
  and back, wrapping around: `U8::fromI64(-1)` is 255. `x.f64` and
  `T::fromF64(x)` do the same for floats, rounding.
- `Integer` is every integer type, [`BigInt`](BigInt.md) with those of
  a fixed size, and every other integer trait refines it: a
  `T:SignedInteger` has `%` and `T::fromI64` beside `-a`. What only a
  fixed size has, a greatest and a least and arithmetic that wraps
  around, is asked of a `FixedWidthInteger`.
- Every `FixedWidthInteger` has `a.plusChecked(b)`, `minusChecked`,
  `timesChecked`, `divChecked`, `remChecked` and `powChecked` too, given
  by an extension of the trait: each is a `Result<T, ArithmeticError>`,
  the number or why there is none. See [Integers.md](Integers.md#overflow).
  The extension gives `**`, `&**`, `a.powNocheck(b)` and `n.quotRem(d)`
  as well, so a `T:FixedWidthInteger` has [powers](Integers.md#powers).
- `FloatingPoint` refines `ElementaryFunctions`, so a `T:FloatingPoint`
  has `T::sin` and `x.sqrt()` as it always had, and a function of
  `ElementaryFunctions` takes [complex numbers](Complex.md#functions) as
  well as floats. `sin`, `exp`, `sqrt` and the others at the top are
  such functions. Two types of [`modules/`](module.md#the-modules-in-modules)
  are `FloatingPoint` as well, and so such a function takes them too:
  [`BigRat`](../modules/rational.md) and [`BigFloat`](../modules/bignum.md).
- `Arithmetic` asks for the arithmetic, and `Numeric` refines it, as
  `Integer` and `FloatingPoint` refine `Numeric`: so `a + b` of a
  `T:Arithmetic` or of a `T:Numeric` is `a.plus(b)`, which on a number
  type is the machine's `+`. `-a` needs `SignedInteger` or
  `FloatingPoint`, `%` needs `Integer` or `FloatingPoint`, and `&+`
  needs `FixedWidthInteger`.
- A [complex number](Complex.md) is `Arithmetic` and not `Numeric`:
  its `abs` is a float, not another complex number. So a function that
  only adds and multiplies takes a `T:Arithmetic`, and has numbers and
  complex numbers alike.
- A type of your own is `Arithmetic` with the five functions, in an
  `extend Money:Arithmetic { ... }`, and `Numeric` with `abs` besides.

## The trait tree

Every trait that comes with the language, and the types that are of
them. Traits are rounded and types are square. An arrow runs from a
trait to a trait that refines it, or to a type that implements it, so
what is at the head of an arrow has everything behind it. A dotted arrow
holds for some of the type only: a range is a sequence where what it is
of steps, and an array is `Equatable` where its elements are. Gray are the four [standard traits](#the-standard-traits),
blue the [number traits](#the-number-traits), green the other traits and
orange the types.

```mermaid
graph LR
  classDef standardTrait fill:#8a8a8a,stroke:none,color:#fff
  classDef numberTrait   fill:#0066cc,stroke:none,color:#fff
  classDef otherTrait    fill:#008844,stroke:none,color:#fff
  classDef someType      fill:#cc6600,stroke:none,color:#fff

  %% The standard traits
  Equatable(Equatable):::standardTrait
  Comparable(Comparable):::standardTrait
  Hashable(Hashable):::standardTrait
  Printable(Printable):::standardTrait

  Equatable --> Comparable
  Equatable --> Hashable

  %% The number traits
  Arithmetic(Arithmetic):::numberTrait
  Numeric(Numeric):::numberTrait
  Strideable(Strideable):::numberTrait
  Integer(Integer):::numberTrait
  FixedWidthInteger(FixedWidthInteger):::numberTrait
  SignedInteger(SignedInteger):::numberTrait
  UnsignedInteger(UnsignedInteger):::numberTrait
  BinaryInteger(BinaryInteger):::numberTrait
  ElementaryFunctions(ElementaryFunctions):::numberTrait
  FloatingPoint(FloatingPoint):::numberTrait

  Arithmetic --> Numeric
  Comparable --> Strideable
  Numeric --> Integer
  Comparable --> Integer
  Printable --> Integer
  Integer --> FixedWidthInteger
  Strideable --> FixedWidthInteger
  Integer --> SignedInteger
  Integer --> UnsignedInteger
  Integer --> BinaryInteger
  Numeric --> FloatingPoint
  ElementaryFunctions --> FloatingPoint
  Printable --> FloatingPoint

  %% The traits of sequences and the rest
  Sequence("Sequence&lt;Element&gt;"):::otherTrait
  Joinable(Joinable):::otherTrait
  Matchable(Matchable):::otherTrait
  Elapsing(Elapsing):::otherTrait

  %% The numbers
  Signed["Int8, Int16, Int32, Int64"]:::someType
  Unsigned["UInt8, UInt16, UInt32, UInt64"]:::someType
  BigInt[BigInt]:::someType
  Bool[Bool]:::someType
  Float64[Float64]:::someType
  Float32[Float32]:::someType
  Complex["Complex&lt;F&gt;"]:::someType

  FixedWidthInteger --> Signed
  SignedInteger --> Signed
  BinaryInteger --> Signed
  FixedWidthInteger --> Unsigned
  UnsignedInteger --> Unsigned
  BinaryInteger --> Unsigned
  SignedInteger --> BigInt
  BinaryInteger --> BigInt
  Numeric --> Bool
  FloatingPoint --> Float64
  Elapsing --> Float64
  FloatingPoint --> Float32
  Arithmetic --> Complex
  ElementaryFunctions --> Complex

  %% The other types
  Byte[Byte]:::someType
  Bytes[Bytes]:::someType
  Text[Text]:::someType
  Array["Array&lt;T&gt;"]:::someType
  Range["Range&lt;I&gt;"]:::someType
  Set["Set&lt;T&gt;"]:::someType
  Map["Map&lt;K, V&gt;"]:::someType
  Stride["Stride&lt;I&gt;"]:::someType
  JSON[JSON]:::someType
  SION[SION]:::someType
  Bits["Bits&lt;N&gt;"]:::someType
  CodePoints[CodePoints]:::someType
  Lazy["Lazy&lt;Element&gt;"]:::someType
  Iterator["Iterator&lt;Element&gt;"]:::someType
  Duration[Duration]:::someType

  Strideable --> Byte
  Sequence --> Bytes
  Joinable --> Bytes
  Matchable --> Bytes
  Sequence --> Text
  Joinable --> Text
  Matchable --> Text
  Sequence --> Array
  Joinable --> Array
  Sequence -.-> Range
  Sequence --> Set
  Sequence --> Map
  Sequence -.-> Stride
  Sequence --> JSON
  Sequence --> SION
  Sequence --> Bits
  Sequence --> CodePoints
  Sequence --> Lazy
  Sequence --> Iterator
  Elapsing --> Duration

  %% The types that are of the standard traits only
  Character[Character]:::someType
  Date[Date]:::someType
  NilType[nil]:::someType
  UnitType["()"]:::someType
  OptionType["T?"]:::someType
  ResultType["Result&lt;T, E&gt;"]:::someType
  TupleType["(A, B) to (A, ..., H)"]:::someType
  RegExp[RegExp]:::someType
  GaussianInt["GaussianInt&lt;I&gt;"]:::someType
  VectorInt["VI8x16, VI16x8, VI32x4, VI64x2"]:::someType
  VectorFloat["VF32x4, VF64x2"]:::someType
  Enums["ArithmeticError, FloatingPointClassification, NormalForm"]:::someType
  LinkType["Link&lt;T&gt;"]:::someType
  FileError[FileError]:::someType
  Errors["FetchError, JSONError, SIONError"]:::someType
  AnyType[Any]:::someType

  %% Arrows from the standard traits: a type that is Comparable or
  %% Hashable is Equatable too, and a number trait may give Comparable
  %% and Printable already.
  Hashable --> Signed
  Hashable --> Unsigned
  Hashable --> BigInt
  Comparable --> Bool
  Hashable --> Bool
  Printable --> Bool
  Comparable --> Float64
  Hashable --> Float64
  Comparable --> Float32
  Hashable --> Float32
  Equatable --> Complex
  Printable --> Complex
  Hashable --> Byte
  Printable --> Byte
  Comparable --> Bytes
  Hashable --> Bytes
  Printable --> Bytes
  Comparable --> Text
  Hashable --> Text
  Printable --> Text
  Equatable -.-> Array
  Comparable -.-> Array
  Hashable -.-> Array
  Printable -.-> Array
  Equatable -.-> Range
  Hashable -.-> Range
  Printable -.-> Range
  Equatable --> Set
  Hashable -.-> Set
  Printable -.-> Set
  Equatable -.-> Map
  Hashable -.-> Map
  Printable -.-> Map
  Printable -.-> Stride
  Hashable --> JSON
  Printable --> JSON
  Comparable --> SION
  Hashable --> SION
  Printable --> SION
  Printable --> Bits
  Printable --> CodePoints
  Comparable --> Duration
  Hashable --> Duration
  Printable --> Duration
  Comparable --> Character
  Hashable --> Character
  Printable --> Character
  Comparable --> Date
  Hashable --> Date
  Printable --> Date
  Comparable --> NilType
  Hashable --> NilType
  Printable --> NilType
  Hashable --> UnitType
  Printable --> UnitType
  Equatable -.-> OptionType
  Hashable -.-> OptionType
  Printable -.-> OptionType
  Equatable -.-> ResultType
  Hashable -.-> ResultType
  Printable -.-> ResultType
  Equatable -.-> TupleType
  Comparable -.-> TupleType
  Hashable -.-> TupleType
  Printable -.-> TupleType
  Hashable --> RegExp
  Printable --> RegExp
  Hashable --> GaussianInt
  Printable --> GaussianInt
  Hashable --> VectorInt
  Printable --> VectorInt
  Equatable --> VectorFloat
  Printable --> VectorFloat
  Comparable --> Enums
  Hashable --> Enums
  Printable --> Enums
  Equatable --> LinkType
  Equatable --> FileError
  Printable --> FileError
  Printable --> Errors
  Printable --> AnyType
```

The arrows of the four gray traits are many, so here they are as a
table too:

| Type                           | `Equatable` | `Comparable` | `Hashable` | `Printable` |
| ------------------------------ | ----------- | ------------ | ---------- | ----------- |
| `I8` to `U64`, `BigInt`, `Bool`, `Byte` | yes | yes         | yes        | yes         |
| `Float64`, `Float32`           | yes         | yes          | yes        | yes         |
| `Complex<F>`                   | yes         |              |            | yes         |
| `Bytes`, `Text`, `Character`   | yes         | yes          | yes        | yes         |
| `Duration`, `Date`, `SION`, `nil` | yes      | yes          | yes        | yes         |
| an `enum`                      | yes         | yes          | yes        | yes         |
| `Array<T>`, a tuple            | if `T` is   | if `T` is    | if `T` is  | if `T` is   |
| `Range<I>`                     | if `I` is   |              | if `I` is  | if `I` is   |
| `Set<T>`                       | yes         |              | if `T` is  | if `T` is   |
| `Map<K, V>`                    | if `V` is   |              | if `V` is  | if `K` and `V` are |
| `T?`, `Result<T, E>`           | if `T` and `E` are |       | if `T` and `E` are | if `T` and `E` are |
| `()`, `JSON`, `RegExp`, `GaussianInt<I>` | yes |            | yes        | yes         |
| the vectors of integers        | yes         |              | yes        | yes         |
| the vectors of floats, `FileError` | yes     |              |            | yes         |
| `Link<T>`                      | yes         |              |            |             |
| `Stride<I>`                    |             |              |            | if `I` is   |
| `Bits<N>`, `CodePoints`, `Any`, the other errors |  |       |            | yes         |
| `Lazy<Element>`, `Iterator<Element>` |       |              |            |             |

- The arrows between traits are the declarations:
  `trait FixedWidthInteger: Integer + Strideable` draws two of them.
- Every integer trait is under `Integer`. A `BigInt` is a
  `SignedInteger` and a `BinaryInteger`, and no `FixedWidthInteger`: it
  has no greatest. A `Byte` is no integer at all: it only steps, which
  is what makes `'a'...'z'` a range.
- A complex number is `Arithmetic` and not `Numeric`: its `abs` is a
  float, not a complex number.
- A [`Sequence`](Sequence.md) is what a `for` goes over, and every one
  is drawn: an array, a map, a set, a range and a stride of one, `Bytes`,
  a `Text` and its `codepoints`, the `bits` of an integer, `JSON` and
  `SION`, and what `lazy` and an iterator give.
- [`Joinable`](Sequence.md#joinable) is what `joined` puts together;
  `Matchable` is what a [`RegExp`](RegExp.md) looks through, and what
  [`fetch`](Promise.md#in-a-javascript-engine---js-and-fetch) is given; and
  `Elapsing` is what `sleep` takes, a [`Duration`](Duration.md) or
  seconds as a `Float64`.
- A type that is of the gray traits only is drawn too: `Character`,
  `Date`, `nil`, `()`, an optional, a `Result`, a tuple, a `RegExp`, a
  `GaussianInt<I>`, the [vectors](Vector.md), the enums and the errors of
  the standard library, a `Link<T>` and an [`Any`](Any.md). An `enum` of
  the program's is of all four as the standard library's are.
- An arrow from `Equatable` is left out where one from `Comparable` or
  `Hashable` says it already, and one from `Comparable` or `Printable`
  where `Integer` or `FloatingPoint` does.
- A type of the program's joins the tree with an
  [`extend`](#what-the-type-already-has), and a trait of the program's
  with what it [refines](#refining-a-trait).

## What a trait does not have

- A trait refines only traits without type parameters.
- A trait's parameters cannot have bounds where it is declared; an
  [extension of it](#extensions-with-bounds) can.
- A trait is not a type: there is no value "of some `Described`", only
  generic functions over types that implement it.
- A type has one function of each name, so it implements two traits
  that ask for the same one only if they ask for it the same way.
- A trait is implemented for a type at most once in a program.

The rules are stated in full in the [reference](reference.md#traits).
