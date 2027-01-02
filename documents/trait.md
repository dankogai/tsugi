# trait

A `trait` names what a type may promise to have: functions and
properties, without bodies. `extend Type:Trait` keeps the promise, and a
generic function can then ask for it. It can be a type as well, `[Shape]`, of
[values of any types that have it](#a-trait-as-a-type).

```typescript
trait Described {
  let .describe():Text
}

struct Point { .x:I64, .y:I64 }

extend Point:Described {
  let .describe():Text {
    "a point at " ++ .x.toText() ++ "," ++ .y.toText()
  }
}

extend Bool:Described {
  let .describe():Text { if self { "yes" } else { "no" } }
}

let announce<T:Described>(x:T) { say("0: ", "this is " ++ x.describe()) }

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

One `extend` may give a type several traits, joined with `&`, and then holds
what each of them asks for, in any order:

```typescript
trait Shape {
  let .area():F64
}

trait Named {
  let .name():Text
}

struct Square { .side:F64 }

extend Square: Shape & Named {
  let .area():F64 { .side * .side }
  let .name():Text { "square" }
}

let told<T:Shape & Named>(x:T):Text { `${x.name()} of ${x.area()}` }

say("0: ", told(Square(3.0)))
```

```text
0: square of 9.0
```

- It is as an `extend` for each of them would be: every trait has to be given
  all that it asks for, and a function that none of them asks for is an error.
- What two of them ask for alike is written once.

## What a trait can ask for

| Written in the trait        | Asks the type for                            |
| --------------------------- | -------------------------------------------- |
| `let .name(a:A):R`          | a function called on a value, `x.name(a)`    |
| `var .name(a:A):R`          | the same, which changes the value            |
| `let ::name(a:A):R`         | a function of the type, `T::name(a)`         |
| `let .name<U>(a:U):R`       | a function with type parameters of its own; [below](#generic-functions) |
| `get .name:R`               | a property, `x.name`                         |
| `set .name=v:R`             | beside its `get`: one that is assigned to as well, `x.name = v` |
| `get ::name:R`              | a property of the type, `T::name`            |
| `let ::(infix ±)(lhs:Self, rhs:Self):R` | the function of an operator, `a ± b`; [below](#operators) |
| `get ([i:A]):R`             | a subscript, `x[i]`; [below](#subscripts)    |
| `set ([i:A])=v:R`           | beside its `get`: one that is assigned to as well, `x[i] = v` |

`Self` in a trait stands for the type that implements it.

```typescript
trait Shape {
  get .area:I64
  get .side:I64
  set .side=v:I64
  let ::unit():Self
  let .bigger(other:Self):Bool
}

struct Square { .s:I64 }

extend Square:Shape {
  get .area:I64 { .s * .s }
  get .side:I64 { .s }
  set .side=v:I64 { .s = v }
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
trait Named { get .name:Text }

struct Money { .cents:I64, .name:Text }
extend Money {
  let .plus(b:Money):Money { Money(.cents + b.cents, .name) }
}

extend Money:Plus {}
extend Money:Named {}
extend Int64:Plus {}
extend Complex<F:FloatingPoint>:Plus {}

let sum<T:Plus>(a:T, b:T):T { a + b }
let hello<T:Named>(x:T):Text { "hello, " ++ x.name }

let main() {
  say("0: ", sum(1, 2))
  say("1: ", sum(1.0 + 2.0.i, 3.0 + 4.0.i))
  say("2: ", sum(Money(150, "yen"), Money(275, "yen")).cents)
  say("3: ", hello(Money(1, "yen")))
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
- A field meets `get .name:T`, and `set .name=v:T` too: it is read and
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
- What is built into arrays, `Bytes` among them, and floats counts too:
  `count`, `sliced`, `push`, `pop` and `shift` of an array, and
  `sign`, `exponent` and `significand` of a float. So does what an
  [extension of a trait](#extending-a-trait) gives every type of that
  trait, such as `plusChecked` of the integers:

```typescript
trait Counted { get .count:I64 }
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
  say("2: ", empty(""))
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

- The `[i]` of arrays, maps and a `Text` counts for a
  [subscript](#subscripts) that a trait asks for, and so does a
  subscript that an extension of another of the type's traits gives.
- A function with type parameters of its own, such as `map`, counts
  for one that the trait asks for with as many:
  [generic functions](#generic-functions).

- A trait may ask for a [constructor](struct.md#one-that-a-trait-asks-for),
  `let ::(n:I64):Self`, which the fields of a struct meet if they have the
  names.

## Bounds

A type parameter followed by `: Trait` takes only types that implement
it, and inside the function what the trait asks for can be used on it.
Several traits are joined with `&`, as the type must have them all. A
function of the type is reached through the parameter: `T::zero()`.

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

extend Text:Zero {
  let ::zero():Text { "" }
}

extend Text:Joins {
  let .joined(with:Text):Text { self ++ with }
}

let total<T:Zero & Joins>(xs:[T]):T {
  var sum = T::zero()
  for x in xs { sum = sum.joined(with: x) }
  sum
}

let main() {
  say("0: ", total([1, 2, 3]))
  say("1: ", total(["a", "b", "c"]))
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
  get ::empty:Self
  let ::(infix <+>)(lhs:Self, rhs:Self):Self
  let ::(prefix ~~)(x:Self):Self
}

extend I64:Monoid {
  get ::empty { 0 }
  let ::(infix <+>)(lhs:I64, rhs:I64):I64 { lhs + rhs }
  let ::(prefix ~~)(x:I64):I64 { x * 10 }
}

extend Text:Monoid {
  get ::empty { "" }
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
  say("1: ", concat(["ab", "c"]))
}
```

```text
0: 60
1: ababcc
```

- An operator is asked for as `let ::(infix ±)`, `let ::(prefix √)` or
  `let ::(postfix °)`. Like other functions of a type, it has no `var`.
- Asking for `+`, `-`, `*`, `/`, `%`, `&+`, `&-`, `&*`, `&/` or `++`, or for
  `-` or `+` before a value, asks for the method it is: `let ::(infix +)(lhs:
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

A trait may name other traits after a colon, joined with `&`: every type
of it must be of those too. A parameter bound by it has their functions
as well as its own.

```typescript
trait Named {
  let .name():Text
}

trait Shape: Named & Textable {
  let .area():I64
}

struct Square { .side:I64 }

extend Square:Named {
  let .name():Text { "square" }
}

extend Square:Textable {
  let .toText():Text { "[]" }
}

extend Square:Shape {
  let .area():I64 { .side * .side }
}

let describe<S:Shape>(s:S):Text {
  s.name() ++ " of " ++ s.area().toText() ++ " " ++ s.toText()
}

let named<N:Named>(n:N):Text { n.name() }

let main() {
  say("0: ", describe(Square(3)))
  say("1: ", named(Square(2)))
}
```

```text
0: square of 9 []
1: square
```

- A type that implements `Shape` must implement `Named` and `Textable`
  too, or it is an error. That may be in an `extend` for each, as here, or in
  one for all three: `extend Square: Named & Textable & Shape { ... }`.
- `S:Shape` is as `S:Shape & Named & Textable`, so `describe` may call
  `name` and `toText`, and pass `s` to `named`.
- A trait refines what the traits it names refine, too. It cannot refine
  itself, by any path.
- One with type parameters is given what they are, of the parameters of the
  trait that refines it or not: [`Collection`](Sequence.md#collection) is
  `trait Collection<Element>: Sequence<Element>`, and a type of
  `Collection<Text>` must be of `Sequence<Text>`, and of no other.
- What an extension of a trait [gives](#extending-a-trait) goes before what
  one of a trait that it refines gives by the same name.
- The standard number traits are built this way: `FloatingPoint` refines
  [`ElementaryFunctions`](#the-number-traits), which complex numbers
  implement too.

## Generic types

An extension of a generic type covers all its arguments at once, and
says what it needs of them.

```typescript
recursive union List<T> { .cons(T, List<T>), nil }

extend List<T:Textable>:Textable {
  let .toText():Text {
    match self {
      .cons(head, nil) => head.toText(),
      .cons(head, rest) => `${head} then ${rest}`,
      nil => "nothing",
    }
  }
}

let main() {
  let l:List<I64> = .cons(1, .cons(2, .cons(3, nil)))
  say("0: ", l)
  say("1: ", List<Text>.nil)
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
  let .name():Text
}

extend Named {
  let .greeting():Text { "hello, " ++ .name() }
  get .initial:Text { .name()[0 ..< 1] }
  let .tagged<T:Textable>(tag:T):Text { .name() ++ "#" ++ tag.toText() }
}

struct Person { .first:Text }
extend Person:Named {
  let .name():Text { .first }
}

struct Robot { .serial:I64 }
extend Robot:Named {
  let .name():Text { "unit " ++ .serial.toText() }
  // A type's own function is used in place of the one given.
  let .greeting():Text { "BEEP" }
}

let welcome<T:Named>(x:T) { say("0: ", x.greeting() ++ "!") }

let main() {
  let ada = Person("ada")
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
- Only functions and properties of values are given, `let .name` and
  `get .name`,
  [subscripts](#subscripts) and the functions of
  [operators](#operators); not other functions of the type, and not
  variables.
- A trait may be extended in any file, any number of times, but with
  each name once.
- What the trait asks for may be given too: that is a
  [default](#a-default-for-what-is-asked-for).
- An extension may ask something of the trait's parameters,
  `extend Sequence<Element:Comparable>`:
  [below](#extensions-with-bounds).

### A default for what is asked for

A trait may ask for a function and give it as well. A type then has the one that
is given, or declares its own, and its own is what runs wherever the function is
called, in a function of a `T:Shape` too:

```typescript
trait Shape {
  get .name:Text
  let .area():F64
  let .describe():Text
}

extend Shape {
  let .describe():Text { .name ++ " of " ++ .area().toText() }
}

struct Square { .side:F64 }
extend Square:Shape {
  get .name:Text { "a square" }
  let .area():F64 { .side * .side }
}

struct Nothing { }
extend Nothing:Shape {
  get .name:Text { "nothing" }
  let .area():F64 { 0.0 }
  let .describe():Text { "nothing at all" }
}

let tell<S:Shape>(x:S) { say("0: ", x.describe()) }

let main() {
  tell(Square(2.0))
  tell(Nothing())
}
```

```text
0: a square of 4.0
0: nothing at all
```

- That is the difference to `greeting` above, which `Named` does not ask for: of
  an `x:T` it is the trait's, whatever the type has.
- The default is as the trait asks, with the same types.
- A trait that refines another may give what the other asks for:
  `trait Solid: Shape { }` with `extend Solid { let .area():F64 { ... } }`. A
  type's own `area` still comes before it.
- Properties, with their `set`, subscripts and operators have defaults as well.
- A default needs no `export`: it is there wherever its trait is.

A trait that refines `Textable`, `Equatable` or `Hashable` may give what they
ask for. A struct or a union has that
[by itself](type.md#what-a-struct-or-a-union-is-of), but what a trait gives goes
before what nobody wrote, and only what the type declares goes before the
trait's:

```typescript
trait Tagged: Textable & Hashable { get .tag:Text }

extend Tagged {
  let .toText():Text { "#" ++ .tag }
  let .equals(b:Self):Bool { .tag == b.tag }
  get .hashValue:I64 { .tag.hashValue }
}

struct Post { .tag:Text, .body:Text }
extend Post:Tagged {}

struct Draft { .tag:Text }
extend Draft:Tagged & Textable {
  let .toText():Text { "draft of " ++ .tag }
}

let main() {
  let (a, b) = (Post("tea", "Green."), Post("tea", "Black."))
  say("0: ", a)
  say("1: ", a == b)
  say("2: ", Set(a, b).count)
  say("3: ", Draft("tea"))
}
```

```text
0: #tea
1: true
2: 1
3: draft of tea
```

- A type that declares one itself names the trait that asks for it too, as
  `Draft` does.
- An [enum](type.md#enum) keeps its own `toText`, `equals`, `hashValue` and
  `less`, which are of its cases.

### Two traits that give the same

If two traits of a type both give a function of one name, neither goes before
the other, and the type has to say what it means:

```ts
trait Swimmer { let .move():Text }
trait Walker { let .move():Text }
extend Swimmer { let .move():Text { "swims" } }
extend Walker { let .move():Text { "walks" } }

struct Duck { }
extend Duck:Swimmer & Walker { }
```

The error is "`Duck` has a function `move` from `Swimmer` and one from `Walker`:
give it one of its own".

- `extend Duck:Swimmer & Walker { let .move():Text { "waddles" } }` settles it.
- If neither trait asks for the function, the error is where it is called.
- A trait that refines the other goes before it.
- A trait of the program goes before one of the standard library.

## Traits with parameters

A trait may take types of its own, which each type that implements it
settles. `Sequence<Element>` is the standard one: an array of `T` is a
`Sequence<T>`.

```typescript
trait Container<Item> {
  let .items():[Item]
}

extend Container {
  get .first:Item? {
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
  say("1: ", Box("x").first)
  say("2: ", size(Pair(1, 2)))
  say("3: ", size(Box(true)))
  say("4: ", sum(Pair(3, 4)))
}
```

```text
0: some(7)
1: some("x")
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
  get .size:I64 { .items().count }
}

// Only where the items are Textable.
extend Container<Item:Textable> {
  let .labels():[Text] { .items().map { $0.toText() } }
}

// The parameter under another name, and another trait.
extend Container<E:Comparable> {
  get .largest:E? { .items().sorted { $0 > $1 }.first }
}

struct Opaque { .n:I64 }

struct Box<T> { .held:[T] }
extend Box<T>:Container<T> {
  let .items():[T] { .held }
}

let top<C:Container<E>, E:Comparable>(c:C):E? { c.largest }

// A standard trait is extended the same way.
extend Sequence<Element:Comparable> {
  get .median:Element? {
    let all = .sorted()
    all.sliced(all.count / 2, all.count).first
  }
}

let main() {
  say("0: ", Box([3, 9, 4]).labels())
  say("1: ", Box([3, 9, 4]).largest)
  say("2: ", Box([Opaque(1)]).size)
  say("3: ", top(Box(["b", "a"])))
  say("4: ", [2.5, 1.5].median)
  say("5: ", "tsugi".median)
}
```

```text
0: ["3", "9", "4"]
1: some(9)
2: 1
3: some("b")
4: some(2.5)
5: some("s")
```

- It names every parameter of the trait, in order, under the trait's
  names or its own, `E` for `Item`, and follows each with the traits it
  asks for, if any: `extend Table<K, V:Textable>`.
- `Box([Opaque(1)])` has `size`, and `labels()` as well, since a struct
  is `Textable` where its fields are; but not `largest`, which is
  refused: "`Opaque` does not implement `Comparable`".
- A generic function has them where it asks its own type parameter for
  the same, as `top` does; without `E:Comparable` the answer is "`E` is
  not known to implement `Comparable`; declare it `E:Comparable`".
- Inside, the parameter is of those traits, and what another extension
  gives under the same bounds can be called.
- A trait still has each name once, whatever its extensions ask for:
  not one `labels` for `Textable` items and another for the rest.
- An extension that [counts](#what-the-type-already-has) such a
  function for another trait asks its type parameter for the same:
  `extend Box<T:Textable>:Labelled {}`.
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
  let .tagged<U:Textable>(tag:U):[Text]
}

struct Pair<T> { .a:T, .b:T }

extend Pair<T:Textable>:Mapped<T> {
  let .map<R>(f:(T):R):[R] { [f(.a), f(.b)] }
  let .tagged<L:Textable>(tag:L):[Text] {
    .map { tag.toText() ++ " " ++ $0.toText() }
  }
}

extend Array<T> {
  let .tagged<L>(tag:L):[Text] { [.count.toText() ++ " items"] }
}

extend Array<T>:Mapped<T> {}

let lengths<S:Mapped<Text>>(s:S):[I64] { s.map { $0.count } }
let halves<S:Mapped<I64>>(s:S):[Float64] { s.map { Float64($0) / 2.0 } }
let numbered<S:Mapped<E>, E>(s:S):[Text] { s.tagged(1) ++ s.tagged("no.") }

let main() {
  say("0: ", lengths(Pair("four", "seven")))
  say("1: ", lengths(["a", "bc", "def"]))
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
- A type parameter may have bounds, `U:Textable`, and a call must then
  give it such a type. The function that keeps the promise asks for
  the same or for less, as the `tagged` of an array does, never for
  more: "`tagged` must be `let .tagged<U:Textable>(U):[Text]` to
  implement `Mapped`".
- What the type already has counts here as anywhere:
  `extend Array<T>:Mapped<T> {}` is enough, for `map` is what the
  extension of `Sequence` gives every Array, and `tagged` is its own.
- A type parameter of the function is not named as one of the trait's.
- Only a function has them: a property, a subscript and the function
  of an operator have none.

## Subscripts

A trait asks for a subscript as an extension declares one, without the
body: `get ([i:I64]):E` asks that `x[i]` be an `E` when `i` is an `I64`,
and `set ([i:I64])=e:E` beside it that `x[i] = e` can be written as well.

```typescript
trait Cells<E> {
  get .size:I64
  get ([i:I64]):E
  set ([i:I64])=v:E
}

struct Row { .cells:[F64] }

extend Row:Cells<F64> {
  get .size:I64 { .cells.count }
  get ([i:I64]):F64 { .cells[i] }
  set ([i:I64])=v:F64 { .cells[i] = v }
}

struct Ring { .items:[Text] }

extend Ring {
  get .size:I64 { .items.count }
  get ([at:Int64]):Text { .items[at % .items.count] }
  set ([at:Int64])=v:Text { .items[at % .items.count] = v }
}

extend Ring:Cells<Text> {}

extend Cells {
  get .first:E { self[0] }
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
  var ring = Ring(["a", "b", "c"])
  swap(var ring, 0, 4)
  say("1: ", ring.items)
  ring.fill(with: "z")
  say("2: ", ring.items)
}
```

```text
0: ([3.5, 2.5, 1.5], 3.5)
1: ["b", "a", "c"]
2: ["z", "z", "z"]
```

- A subscript is known by what it takes, not by a name: the type's
  meets the trait's when it takes the same type and gives the same one.
  The name between the brackets is each one's own, `i` and `at` above,
  and `I64` and `Int64` are one type.
- A `get` alone asks for a subscript that is read. A type's that has a `set`
  meets it, as such a property does, and keeps its `set`;
  on a value known only by the trait, `xs[i]` is then read and not
  assigned to.
- A `set` asks that the type's have one. `xs[i] = x`, `xs[i] += x` and
  `f(var xs[i])` are then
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
  get ([key:Text]):Self
  set ([key:Text])=v:Self
  get ([i:I64]):Self
  set ([i:I64])=v:Self
}

extend JSON:Keyed {}
extend SION:Keyed {}

let firstUser<T:Keyed>(doc:T):T { doc["users"][0] }
let rename<T:Keyed>(var doc:T, to:T) { doc["users"][0] = to }

let main() {
  var json = JSON::parse(`{"users": ["ann", "bob"]}`)
  var sion = SION::parse(`["users": ["cy", "di"]]`)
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
as it gives a function, with a `set` or without:

```typescript
trait Stored<E> {
  get .size:I64
  let .at(i:I64):E
  var .put(i:I64, x:E)
}

extend Stored {
  get ([i:I64]):E { .at(i) }
  set ([i:I64])=v:E { .put(i, v) }
}

struct Row { .cells:[F64] }

extend Row:Stored<F64> {
  get .size:I64 { .cells.count }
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
  get ([i:I64]):E { .at(i) }
  set ([i:I64])=v:E { .put(i, v) }
}

trait Cells<E> { get ([i:Int64]):E; set ([i:Int64])=v:E }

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
  get .count:I64
  get ([i:I64]):E
}

extend Array<T>:Indexed<T> {}
extend Bytes:Indexed<Byte> {}

trait Slots<E> {
  get .count:I64
  get ([i:I64]):E
  set ([i:I64])=v:E
}

extend Array<T>:Slots<T> {}

trait Lookup<K, V> { get ([key:K]):V? }

extend Dict<K:Hashable, V>:Lookup<K, V> {}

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
  var xs = ["a", "b", "c"]
  reverse(var xs)
  say("1: ", xs)
  let ages = ["ann": 30]
  say("2: ", (find(ages, "ann", or: 0), find(ages, "bob", or: -1)))
}
```

```text
0: (3, 99)
1: ["c", "b", "a"]
2: (30, -1)
```

- An array's `[i]` is read and assigned to, so it meets a trait that
  asks for a `get` and one that asks for a `set` too, as that of `Bytes` does.
  That of a `Text` is only read, and meets a `get`: a `Grapheme`.
- A map's `[key]` gives a `V?`, since the key may not be there, and is
  given a `V`: it meets `get ([key:K]):V?` and no `set`. A key is
  `Hashable`, which the extension says: `Dict<K:Hashable, V>`.
- A range of places counts too: `get ([places:Range<I64>]):Self` is met
  by arrays, `Bytes` and a `Text`, and is only read.
- These types are still given no subscript of their own: where a trait
  asks for one, their extension for it is empty.

## A trait as a type

A `[Circle]` holds circles and nothing else. A `[Shape]`, of a trait `Shape`,
holds a value of any type that has the trait beside one of any other:

```typescript
trait Shape {
  let .area():F64
  var .grow(by:F64)
}
extend Shape { let .twice():F64 { .area() * 2.0 } }

struct Circle { .r:F64 }
extend Circle:Shape {
  let .area():F64 { 3.0 * .r * .r }
  var .grow(by:F64) { .r *= by }
}

struct Square { .side:F64 }
extend Square:Shape {
  let .area():F64 { .side * .side }
  var .grow(by:F64) { .side *= by }
}

var shapes:[Shape] = [Circle(1.0), Square(3.0)]
say("0: ", shapes.map { $0.area() }, " ", shapes[1].twice())

let before = shapes
shapes[0].grow(2.0)
shapes.push(Square(1.0))
say("1: ", shapes)
say("2: ", before)

for s in shapes {
  if let c = s as Circle { say("3: a circle of ", c.r) }
}
```

```text
0: [3.0, 9.0] 18.0
1: [Circle(r: 2.0), Square(side: 3.0), Square(side: 1.0)]
2: [Circle(r: 1.0), Square(side: 3.0)]
3: a circle of 2.0
```

- `Shape` is a type like any other: of a variable, a parameter, a result, a
  field, an element, a choice of a union, and with a `?`.
- It has what the trait asks for and what the traits that this one refines ask
  for: functions, those declared `var`, properties and subscripts. It has what
  extensions of them give, too. Each does what it does for the value held.
- What a function gives as a `Self` is a `Shape` here.
- It is of the trait itself. So a generic function takes a `Shape`, as
  `report<S:Shape>(s:S)` does, and a struct that holds a `[Shape]` can be a
  `Shape`.
- It is a value: a copy keeps what it has when the other is changed.
- `s as Circle` is a `Circle?`, `s.typeName` is the name of the type held, and
  `say(s)` writes what is held, as those of an [`Any`](Any.md) do. `Any(s)`
  holds the `Circle` itself.

### How one is made

Where a `Shape` is wanted, a value of the trait becomes one, as a `T` becomes a
`T?`. Where nothing says that one is wanted, `Shape(x)` makes it:

```typescript
trait Shape { let .area():F64 }
struct Circle { .r:F64 }
struct Square { .side:F64 }
extend Circle:Shape { let .area():F64 { 3.0 * .r * .r } }
extend Square:Shape { let .area():F64 { .side * .side } }

let made(round:Bool, size:F64):Shape {
  if round { Circle(size) } else { Square(size) }
}
let largest(shapes:Shape...):Shape? { shapes.max { $0.area() < $1.area() } }

say("0: ", made(true, 1.0), " ", made(false, 1.0))
say("1: ", largest(Circle(1.0), Square(2.0), made(true, 0.5)))

let some = [Shape(Circle(1.0)), Square(2.0)]
let circles = [Circle(1.0), Circle(2.0)]
let all = some ++ circles.map { Shape($0) }
say("2: ", all.count, " of ", all.reduce(0.0) { $0 + $1.area() })
```

```text
0: Circle(r: 1.0) Square(side: 1.0)
1: some(Square(side: 2.0))
2: 4 of 22.0
```

- An array of two types is an error where nothing says `[Shape]`: no trait is
  guessed. One element that is a `Shape` says it for them all.
- An array that is there already isn't made over by itself, as an `[I64]` is no
  `[I64?]`: `circles.map { Shape($0) }`.
- A function for a `[Shape]` is one for an array of any one type of the trait,
  `extend Array<T:Shape> { ... }`, since a `Shape` is of it too.
  `extend [Shape]` is an error.
- What every `Shape` is of as well is said where the trait is declared, as in
  `trait Shape: Textable`. `extend Shape: Textable` is an error.

### With parameters

A trait with [parameters](#traits-with-parameters) is a type of what they are
given: `Sequence<I64>` holds whatever is walked by its `I64`s.

```typescript
let total(xs:Sequence<I64>):I64 { xs.reduce(0, +) }

let all:[Sequence<I64>] = [[1, 2], 1 ... 4, Set(5, 6)]
say("0: ", all.map { total($0) })

trait Stack<T> {
  var .put(x:T)
  get .top:T?
}
extend Array<T>:Stack<T> {
  var .put(x:T) { .push(x) }
  get .top:T? { .last }
}

let twice<T>(var s:Stack<T>, x:T) { s.put(x); s.put(x) }

var s:Stack<Text> = ["a"]
twice(var s, "b")
say("1: ", s, " ", s.top)
```

```text
0: [3, 10, 11]
1: ["a", "b", "b"] some("b")
```

- What a value is of has to be what is asked for: an `[I64]` is a
  `Sequence<I64>` and no `Sequence<Text>`.
- A generic function learns its types from what it is given, as `T` above.
  `Sequence(xs)` does so too, and `Sequence<U8>([1, 2])` says it.
- An array that is written out is of what the sequence is to be of:
  `let xs:Sequence<U8> = [1, 2]` holds an `[U8]`.

### More than one

`Shape & Named` is the type of what is of both, and has what both ask for and
give.

```typescript
trait Shape { let .area():I64 }
trait Named { get .name:Text }

struct Square { .side:I64 }
extend Square: Shape & Named {
  let .area():I64 { .side * .side }
  get .name:Text { "square" }
}
struct Dot { }
extend Dot: Shape & Named {
  let .area():I64 { 0 }
  get .name:Text { "dot" }
}

let shown(x:Shape & Named):Text { `${x.name} of ${x.area()}` }

let all:[Shape & Named] = [Square(3), Dot()]
say("0: ", all.map { shown($0) })
let last:(Named & Shape)? = all.last
say("1: ", last?.name)
let named:Named = all[0]
say("2: ", named.name)

typealias Figure = Shape & Named
say("3: ", Figure(Square(2)).area(), " ", Figure.name)
```

```text
0: ["square of 9", "dot of 0"]
1: some("dot")
2: square
3: 4 Named & Shape
```

- The order says nothing: `Named & Shape` is the same type, and a message has
  the names in an order of its own.
- It is a `Shape` and a `Named`, where one is wanted. A `Shape` is no
  `Shape & Named`, whatever it holds.
- An optional one is `(Shape & Named)?`, in parentheses.
- One of the traits that refines another says it all: with `trait Solid: Shape`,
  `Shape & Solid` is `Solid`.
- `Figure` above is a name for the type. For a bound, or to extend it, declare a
  trait, `trait Figure: Shape & Named { }`, which each type then says that it
  has.
- Where both extensions give a function of one name, `Shape(x).f()` or
  `Named(x).f()` says whose is meant. Where both ask for one, each of another
  type, no type can have both, and it is an error.

### Equal, and as a key

Two values of a trait that refines `Equatable` have `==`, and those of one that
refines `Hashable` are keys. `Equatable` and `Hashable` are types themselves: a
`[Hashable:Text]` has keys of any types that can be keys.

```typescript
trait Shape: Hashable { let .area():I64 }
struct Square { .side:I64 }
struct Dot { .side:I64 }
extend Square: Shape { let .area():I64 { .side * .side } }
extend Dot: Shape { let .area():I64 { 0 } }

let a:Shape = Square(1)
say("0: ", a == Square(1), " ", a == Square(2), " ", a == Dot(1))

let shapes:[Shape] = [Dot(1), Square(2), Square(1)]
say("1: ", shapes.indexOf(a), " ", shapes.includes(Dot(2)))

let names:[Shape:Text] = [Square(1): "unit", Dot(1): "dot"]
say("2: ", names[a], " ", names[Square(2)])

let any:[Hashable:Text] = [1: "one", I32(1): "small", "x": "ex", true: "yes"]
say("3: ", any[1], " ", any[I32(1)], " ", any["x"], " ", any[I8(1)])
```

```text
0: true false false
1: some(2) false
2: some("unit") nil
3: some("one") some("small") some("ex") nil
```

- Values of one type are compared as that type compares them, by an `equals` of
  its own too. Values of two types are never equal: neither are `1` and
  `I32(1)`, nor `1` and `1.0`.
- A value beside a `Shape` becomes one, on either side of `==`, if it is of the
  trait. If not, it is an error, since it could never be equal.
- What holds one is equal, or a key, if the rest of it is: a `[Shape]`, a
  `Shape?`, a struct with a field `.shape:Shape`.
- `trait Shape` that refines neither has no `==`. `Shape & Equatable` is a type
  that has it, of those that are both.

### Which traits can be one

One whose functions can be called with no more known than that there is a value.
Used as a type, any other is an error that names the function:

| The trait asks for                     | Why its value can't be asked            |
| -------------------------------------- | --------------------------------------- |
| `let ::unit():Self`, `get ::max:Self`, a constructor | it is asked of a type, and there is none to ask |
| `let .same(b:Self):Bool`               | the other value may be of another type  |
| `let .pair():[Self]`, `Self?`          | a `Self` within another type; a `Self` alone is fine |
| `let .with<U>(u:U):U`                  | there would have to be one for every `U` |

Such a trait bounds type parameters as ever. Of the standard ones `Textable`,
[`Sequence<T>` and `Collection<T>`](Sequence.md) can be types, and so can
`Equatable` and `Hashable`, though `equals` takes another `Self`: values of two
types are [not equal](#equal-and-as-a-key). `Comparable` and the number traits
can't, since nothing says which of two types comes first. To sort `Shape`s, say
by what: `shapes.sorted(by: { $0.area() < $1.area() })`.

### When to use something else

- Where the kinds are known, a [union](union.md) says so, and `match` is held to
  all of them. It is faster as well.
- Where every value is of one type at a time, a generic function,
  `total<S:Shape>(shapes:[S])`, costs nothing: each call is that of the type.

A call by way of a `Shape` is looked up while the program runs, and what is held
is kept apart. Of ten million calls of a short `area()`, under wasmtime on a
Mac, each took

| Of                                | A call |
| --------------------------------- | ------ |
| an array of one type              | 4 ns   |
| an array of a union, by a `match` | 6 ns   |
| an array of closures              | 13 ns  |
| a `[Shape]`                       | 16 ns  |

A walk of a `Sequence<I64>` takes some 20 ns for each element, as it does in a
function of any `S:Sequence<I64>`, and one of an `[I64]` itself 2. Where that
counts, take an `[I64]`.

## The standard traits

Four traits are known to every program, and stand behind operators,
`say` and maps:

```ts
trait Equatable  { let .equals(b:Self):Bool }
trait Comparable: Equatable { let .less(b:Self):Bool }
trait Hashable: Equatable { get .hashValue:I64 }
trait Textable   { let .toText():Text }
```

| Trait        | Gives a type                                  |
| ------------ | --------------------------------------------- |
| `Equatable`  | `==` and `!=`                                 |
| `Comparable` | `<`, `<=`, `>` and `>=`; it refines `Equatable` |
| `Hashable`   | use as the key of a map; it refines `Equatable` |
| `Textable`   | `say`, `print`, `warn`, `x.toText()` and `Text(x)` |

`Printable` is `Textable` by its name until 0.3.1:
`typealias Printable = Textable` gives a trait another name, as it does a
type, so `extend Version:Printable` and `<T:Printable>` still work. What
it asks for is `toText()`, as a method that turns a value into another
type is named `toX()`: `toText()`, `toArray()`, `toJSON()`. A property
such as `.hex` takes no arguments and keeps its name.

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
  get .hashValue:I64 { .major * 1000 + .minor }
}

extend Version:Textable {
  let .toText():Text { `${.major}.${.minor}` }
}

let main() {
  let a = Version(1, 2)
  let b = Version(1, 10)
  say("0: ", a)
  say("1: ", a == b)
  say("2: ", a < b)
  say("3: ", a >= b)
  let names = [a: "old", b: "new"]
  say("4: ", names[Version(1, 10)])
  say("5: ", [b, a])
}
```

```text
0: 1.2
1: false
2: true
3: false
4: some("new")
5: [1.10, 1.2]
```

`x.toText()` is a [`Text`](Text.md), and `x.toString()` is the same,
as JavaScript has it; a template, `` `${x}` ``, takes it too. A type may
give its `toText` arguments of its own, each with a default:
[`n.toText(radix: 16)`](Integers.md#in-other-bases) is an integer in hex.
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
struct or a union implements `Equatable`, `Hashable` and `Textable`
without being told where all its fields do: see
[what is derived](type.md#what-a-struct-or-a-union-is-of).

A fifth, [`Sequence<Element>`](Sequence.md), is what arrays, maps and
sets have in common, and gives them `map`, `filter`, `reduce` and
`flatMap`. A sixth, [`Collection<Element>`](Sequence.md#collection), refines
it, and gives them the element at any place.

## The number traits

Ten more traits say what kind of number a type is.

| Trait             | Types                               | Asks for                      |
| ----------------- | ----------------------------------- | ----------------------------- |
| `Arithmetic`      | every integer and float type, `Bool`, `BigInt`, `Complex<F>` | `a.plus(b)`, `a.minus(b)`, `a.times(b)`, `a.div(b)` and `a.unaryPlus()`, which are `+`, `-`, `*`, `/` and `+a` |
| `Numeric`         | every integer and float type, `Bool`, `BigInt` | `x.abs()`, and `T::fromI64(n)`, which `T(n)` is made by; and `Arithmetic` |
| `Strideable`      | `I8` to `I64`, `U8` to `U64`, `Byte` | `T::max`, `T::min`, `x.advanced(by: n)`, `x.distance(to: y)`: what a [range](Range.md) is of; and `Comparable` |
| `Integer`         | `I8` to `I64`, `U8` to `U64`, `BigInt` | `x.i64`, `T::parse(s)`, `T::parse(s, radix: r)`, which is its `parseRadix`, and `a.rem(b)`, which is `%`; and `Numeric`, `Comparable` and `Textable` |
| `FixedWidthInteger` | `I8` to `I64`, `U8` to `U64`      | `x.hex`, `T::pow(base, exponent, mod)`, `T::random(range, using)`, and `a.plusNocheck(b)`, `minusNocheck`, `timesNocheck` and `divNocheck`, which are `&+`, `&-`, `&*` and `&/`; and `BinaryInteger` and `Strideable` |
| `SignedInteger`   | `I8`, `I16`, `I32`, `I64`, `BigInt` | `a.unaryMinus()`, which is `-a`; and `Integer` |
| `UnsignedInteger` | `U8`, `U16`, `U32`, `U64`           | nothing but `Integer`         |
| `BinaryInteger`   | `I8` to `I64`, `U8` to `U64`, `BigInt` | what [`n.bits`](Integers.md#bits) shows, and `a.bitAnd(b)`, `bitOr`, `bitXor`, `a.bitNot()`, `a.shiftLeft(n)` and `shiftRight`, which are `&`, `\|`, `~`, `~a`, `<<` and `>>`; and `Integer` |
| `ElementaryFunctions` | `F64`, `F32`, `Complex<F>`      | `T::exp(x)`, `T::log(x)`, `T::pow(x, y)`, `x.sqrt()`, and the trigonometric and hyperbolic functions and their inverses: `T::sin(x)` to `T::atanh(x)` |
| `FloatingPoint`   | `F64`, `F32`                        | `T::nan`, `T::infinity`, `T::pi`, `T::greatestFiniteMagnitude`, `T::leastNormalMagnitude`, `T::leastNonzeroMagnitude`, `T::ulpOfOne`, the rest of the functions of JavaScript's `Math`, `T::atan2(y, x)` and the others of [FloatingPoint.md](FloatingPoint.md#the-functions-of-math), `x.f64`, `T::fromF64(x)`, `x.hex`, `T::random(from, to, using)`, `a.unaryMinus()`, `a.rem(b)`; and `Numeric`, `ElementaryFunctions` and `Textable` |

```typescript
let span<T:FixedWidthInteger>(x:T):Text {
  T::min.toText() ++ " to " ++ T::max.toText()
}

let size<T:Numeric>(x:T):T { x.abs() }

let total<T:Numeric>(xs:[T]):T {
  var s = T(0)
  for x in xs { s = s + x }
  s
}

let mean<T:FloatingPoint>(xs:[T]):T { total(xs) / T(xs.count) }

let twice<T:Arithmetic>(x:T):T { x + x }

let top<T:FloatingPoint>(x:T):T { T::greatestFiniteMagnitude }

let main() {
  say("0: ", U8::max)
  say("1: ", I8::min)
  say("2: ", span(U16(0)))
  say("3: ", span(0))
  say("4: ", size(-3))
  say("5: ", size(-3.5))
  say("6: ", total([1, 2, 3]))
  say("7: ", mean([0.5, 0.25]))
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
7: 0.375
8: 42
9: (3.0-4.0.i)
10: err(overflow)
11: 1.7976931348623157e+308
12: 3.4028235e+38
```

- `T::max` and `T::min` are [properties of the type](#what-a-trait-can-ask-for),
  which a trait asks for as `get ::max:Self` and an extension gives as
  `get ::max { 255 }`. A trait of your own can ask for one the same way.
- `x.abs()` of the least value of a signed integer type traps: it has no
  positive of its type.
- `x.i64` and `T::fromI64(n)` carry an integer of any type to an Int64
  and back, wrapping around: `U8::fromI64(-1)` is 255. `x.f64` and
  `T::fromF64(x)` do the same for floats, rounding.
- `Integer` is every integer type, [`BigInt`](BigInt.md) with those of
  a fixed size, and every other integer trait refines it: a
  `T:SignedInteger` has `%` and `T::fromI64` beside `-a`. What only a
  fixed size has, a greatest and a least and arithmetic that wraps
  around, is asked of a `FixedWidthInteger`; and what has bits, `&` and
  `<<`, of a `BinaryInteger`, which those of a fixed size and `BigInt` are.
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
  `extend Money:Arithmetic { ... }`, and `Numeric` with `abs` and `fromI64`
  besides.
- A number written out, such as `0`, is an `Int64` or a `Float64` and not a
  `T`. `T(n)` is the `Int64` `n` as a `T` that is `Numeric`, and traps where the
  type has no such number: `T(300)` where `T` is a `U8`. `T::fromI64(n)` wraps
  around there. Where `T` is `FloatingPoint`, `T(0.5)` is a `Float64` as a `T`.
  In an [extension of the trait](#extending-a-trait) it is `Self(0)`.

## The trait tree

Every trait that comes with the language, and the types that are of
them. Traits are rounded and types are square. An arrow runs from a
trait to a trait that refines it, or to a type that implements it, so
what is at the head of an arrow has everything behind it. A dotted arrow
holds for some of the type only: a range is a sequence where what it is
of steps. Gray are the four [standard traits](#the-standard-traits),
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
  Textable(Textable):::standardTrait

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
  Textable --> Integer
  BinaryInteger --> FixedWidthInteger
  Strideable --> FixedWidthInteger
  Integer --> SignedInteger
  Integer --> UnsignedInteger
  Integer --> BinaryInteger
  Numeric --> FloatingPoint
  ElementaryFunctions --> FloatingPoint
  Textable --> FloatingPoint

  %% The traits of sequences and the rest
  Sequence("Sequence&lt;Element&gt;"):::otherTrait
  Collection("Collection&lt;Element&gt;"):::otherTrait
  Joinable(Joinable):::otherTrait
  Matchable(Matchable):::otherTrait
  Elapsing(Elapsing):::otherTrait
  Storable(Storable):::otherTrait
  VectorOf("VectorOf&lt;Lane&gt;"):::otherTrait

  Sequence --> Collection
  Storable --> VectorOf

  %% The numbers, every one Hashable but Complex
  subgraph Numbers [the numbers]
    Signed["Int8, Int16, Int32, Int64"]:::someType
    Unsigned["UInt8, UInt16, UInt32, UInt64"]:::someType
    BigInt[BigInt]:::someType
    Bool[Bool]:::someType
    Float64[Float64]:::someType
    Float32[Float32]:::someType
  end
  Complex["Complex&lt;F&gt;"]:::someType
  Hashable --> Numbers

  FixedWidthInteger --> Signed
  SignedInteger --> Signed
  FixedWidthInteger --> Unsigned
  UnsignedInteger --> Unsigned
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
  Dict["Dict&lt;K, V&gt;"]:::someType
  Stride["Stride&lt;I&gt;"]:::someType
  JSON[JSON]:::someType
  SION[SION]:::someType
  Bits["Bits&lt;N&gt;"]:::someType
  CodePoints[CodePoints]:::someType
  Lazy["Lazy&lt;Element&gt;"]:::someType
  Iterator["Iterator&lt;Element&gt;"]:::someType
  Duration[Duration]:::someType
  Buffer["Buffer&lt;T&gt;"]:::someType
  Vectors["VI8x16, VI16x8, VI32x4, VI64x2, VF32x4, VF64x2"]:::someType

  Strideable --> Byte
  Collection --> Bytes
  Joinable --> Bytes
  Matchable --> Bytes
  Sequence --> Text
  Joinable --> Text
  Matchable --> Text
  Collection --> Array
  Joinable --> Array
  Collection -.-> Range
  Collection --> Set
  Collection --> Dict
  Collection -.-> Stride
  Sequence --> JSON
  Sequence --> SION
  Collection --> Bits
  Sequence --> CodePoints
  Sequence --> Lazy
  Sequence --> Iterator
  Elapsing --> Duration
  Collection --> Buffer
  VectorOf --> Vectors
  Storable --> Signed
  Storable --> Unsigned
  Storable --> Float64
  Storable --> Float32
  Storable --> Byte

  %% What is Textable: the table has the few that are not
  ByDefault["nearly every type of the standard library"]:::someType
  Textable --> ByDefault
```

The graph sums up the four gray traits: every number is `Hashable`, so
one arrow goes to them all, and nearly every type of the standard
library is `Textable`. What each type is of them is this table:

| Type                           | `Equatable` | `Comparable` | `Hashable` | `Textable`  |
| ------------------------------ | ----------- | ------------ | ---------- | ----------- |
| `I8` to `U64`, `BigInt`, `Bool`, `Byte` | yes | yes         | yes        | yes         |
| `Float64`, `Float32`           | yes         | yes          | yes        | yes         |
| `Complex<F>`                   | yes         |              |            | yes         |
| `Bytes`, `Text`, `Grapheme`    | yes         | yes          | yes        | yes         |
| `Duration`, `Date`, `SION`, `nil` | yes      | yes          | yes        | yes         |
| an `enum`                      | yes         | yes          | yes        | yes         |
| a struct or a union            | if its fields are |        | if its fields are | if its fields are |
| `[T]`, a tuple                 | if `T` is   | if `T` is    | if `T` is  | if `T` is   |
| `Range<I>`                     | if `I` is   |              | if `I` is  | if `I` is   |
| `[T:]`                         | yes         |              | if `T` is  | if `T` is   |
| `[K:V]`                        | if `V` is   |              | if `V` is  | if `K` and `V` are |
| `T?`, `Result<T, E>`           | if `T` and `E` are |       | if `T` and `E` are | if `T` and `E` are |
| `()`, `JSON`, `RegExp`, `GaussianInt<I>` | yes |            | yes        | yes         |
| `Match<T>`, `Response`, `DurationParts` | yes |             | yes        | yes         |
| the vectors of integers        | yes         |              | yes        | yes         |
| the vectors of floats, `FileError` | yes     |              |            | yes         |
| `T^`                           | yes         |              |            |             |
| `Stride<I>`                    |             |              |            | if `I` is   |
| `Bits<N>`, `CodePoints`, `Any`, the other errors |  |       |            | yes         |
| `Buffer<T>`, `File`, `Promise<T>`, `Random`, `World` | |   |            | yes         |
| `Lazy<Element>`, `Iterator<Element>` | |         |            |             |

- The arrows between traits are the declarations:
  `trait FixedWidthInteger: BinaryInteger & Strideable` draws two of them.
- Every integer trait is under `Integer`. A `BigInt` is a
  `SignedInteger` and a `BinaryInteger`, and no `FixedWidthInteger`: it
  has no greatest. A `Byte` is no integer at all: it only steps, which
  is what makes `'a'...'z'` a range.
- A complex number is `Arithmetic` and not `Numeric`: its `abs` is a
  float, not a complex number.
- A [`Sequence`](Sequence.md) is what a `for` goes over, and every one
  is drawn: an array, a map, a set, a range and a stride of one, `Bytes`,
  which is the array `[Byte]`,
  a `Text` and its `codePoints`, the `bits` of an integer, `JSON` and
  `SION`, a `Buffer`, and what `lazy` and an iterator give.
- A [`Collection`](Sequence.md#collection) is a sequence with a `count`
  that gives the element at any place at once. A `Text` is none, as its
  graphemes are of many lengths, nor is a walk, `Iterator` or `Lazy`.
- [`Joinable`](Sequence.md#joinable) is what `joined` puts together;
  `Matchable` is what a [`RegExp`](RegExp.md) looks through, and what
  [`fetch`](Promise.md#in-a-javascript-engine---js-and-fetch) is given; and
  `Elapsing` is what `sleep` takes, a [`Duration`](Duration.md) or
  seconds as a `Float64`.
- `Storable` is what a [`Buffer`](Buffer.md) holds and what is [read out of
  Bytes](Bytes.md#numbers), and a `VectorOf<F32>` a vector whose lanes are of
  that type. Both are for the types drawn, and not for one of your own.
- A program built with `--js` has one more, which is not drawn:
  `JSConvertible`, what [`JSValue(x)`](JavaScript.md#jsvalue) takes. A
  `Float64`, a `Bool`, a `Text`, `Bytes` and a `BigInt` are of it.
- Nor are two of the standard library's own drawn, which say what can be
  looked for: `BytesPart`, in `Bytes`, is of `Bytes` and a `Byte`, and
  `TextPart`, in a `Text`, of a `Text` and a `RegExp`.
- A type that is of the gray traits only is in the table and not drawn:
  `Grapheme`, `Date`, `nil`, `()`, an optional, a `Result`, a tuple, a `RegExp`
  and its `Match<T>`, a `Response`, a `DurationParts`, a `GaussianInt<I>`, a
  [`File`](File.md), the [vectors](Vector.md), the enums and the errors of the
  standard library, a link `T^` and an [`Any`](Any.md). An `enum` of the
  program's is of all four as the standard library's are; a struct and a union
  are of `Equatable`, `Hashable` and `Textable` where their fields are, and of
  `Comparable` once the program says how.
- A type of the program's joins the tree with an
  [`extend`](#what-the-type-already-has), and a trait of the program's
  with what it [refines](#refining-a-trait).

## What a trait does not have

- A trait's parameters cannot have bounds where it is declared; an
  [extension of it](#extensions-with-bounds) can.
- Not every trait [can be a type](#a-trait-as-a-type): what it asks for must be
  such as can be asked of a value.
- A type has one function of each name, so it implements two traits
  that ask for the same one only if they ask for it the same way.
- A trait is implemented for a type at most once in a program.

The rules are stated in full in the [reference](reference.md#traits).
