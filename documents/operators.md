# Operators

From loosest to tightest binding, in Swift's precedence groups:

| Group                          | Operators                        | Operands              | Does                                  |
| ------------------------------ | -------------------------------- | --------------------- | ------------------------------------- |
| `TernaryPrecedence`            | `? :`                            | a `Bool`, and two of one type | [the one, or else the other](#choosing) |
| `LogicalDisjunctionPrecedence` | `\|\|`                           | `Bool`                | or                                    |
| `LogicalConjunctionPrecedence` | `&&`                             | `Bool`                | and                                   |
| `ComparisonPrecedence`         | `==` `!=`                        | any `Equatable` type  | equal, not equal                      |
|                                | `===` `!==`                      | any type              | identical, not identical              |
|                                | `<` `<=` `>` `>=`                | any `Comparable` type | ordering                              |
| `NilCoalescingPrecedence`      | `??`                             | `T?` and `T`          | the value, or else the right side     |
| `CastingPrecedence`            | `as`                             | an `Any` or a [trait's value](trait.md#a-trait-as-a-type), and a type | what it holds, as a `T?`: [Any.md](Any.md) |
| `RangeFormationPrecedence`     | `..<` `...`                      | integers              | a [range](Range.md), up to or through |
| `AdditionPrecedence`           | `+` `-`                          | numbers, any type with `plus`, `minus` | sum, difference      |
|                                | `&+` `&-`                        | integers, any type with `plusNocheck`, `minusNocheck` | the same, wrapping around |
|                                | `++`                             | `Text`, `Bytes`, `[T]`, any type with `concat` | one after the other |
|                                | `\|` `~`                         | `Int64`, sets         | bitwise or, exclusive or              |
|                                | `<\|` `\|>`                      | maps                  | both, and [whose value wins](Dict.md#merging) |
| `MultiplicationPrecedence`     | `*` `/`                          | numbers, any type with `times`, `div` | product, quotient     |
|                                | `%`                              | numbers, any type with `rem` | remainder                      |
|                                | `&*` `&/`                        | integers, any type with `timesNocheck`, `divNocheck` | the same, wrapping around |
|                                | `&`                              | `Int64`, sets         | bitwise and                           |
| `BitwiseShiftPrecedence`       | `<<` `>>` `&<<` `&>>`            | integers              | shifts                                |
| `ExponentiationPrecedence`     | `**`                             | numbers, complex numbers | a power                            |
|                                | `&**`                            | integers              | the same, wrapping around             |
|                                | unary `-` `+` `!` `~` and `try`  |                       | negate, keep, not, flip bits, pass up |
|                                | `f(x)` `x[i]` `x.name` `T::name` |                       | call, index, member                   |

- The groups and what they bind are Swift's, so `x ?? 0 == 0` is
  `(x ?? 0) == 0`. [Your own operators](#your-own-operators) go in these
  groups or in groups of their own.
- `ExponentiationPrecedence` is not Swift's, which has no `**`. It binds
  tighter than `MultiplicationPrecedence`, and has no order with
  `BitwiseShiftPrecedence`, so `a << b ** c` needs parentheses.
- `AdditionPrecedence` and `MultiplicationPrecedence` group left to right,
  and `? :`, `??` and `**` right to left: `2 ** 3 ** 2` is `2 ** 9`. The
  comparisons, the ranges and the shifts do not chain: `a < b < c` and
  `a << b << c` are errors.
- Both operands of a binary operator have the same type. Nothing is converted:
  `1 + 2.0` is an error. The one exception is a number beside a value of a
  type with `fromReal` in arithmetic, below. In a comparison only a
  number written out is made the type of the other side, as [a literal
  is](literals.md#a-type-made-of-what-is-written-out) wherever such a
  type is wanted: `z == 1.0` where `z` is complex, and `x == 0` beside a
  [`BigInt`](BigInt.md#with-other-numbers).
- A [vector](Vector.md) has every operator of its lanes' numbers, which
  it does to each lane: `VI32x4` has `+` and `&+`, the bits and the
  shifts, and `VF64x2` the arithmetic of floats. Its shifts are by a
  number of the lanes' type, the same for every lane.
- Postfix forms bind tighter than unary ones, so `-x.abs()` is `-(x.abs())`.
- As in Swift, a binary operator has space on both sides or on neither, and
  a unary one is written against its operand: `a + b`, `a+b` and `-x`, but
  not `a +b` or `- x`. The signs of an operator run together, so
  `a*-b` is the operator `*-`; write `a * -b`. A `.name` with nothing before
  its dot may follow at once: `a/.b` is `a / .b`.

## Arithmetic

```typescript
let main() {
  say("0: ", 1 + 2 * 3)
  say("1: ", (1 + 2) * 3)
  say("2: ", 7 / 2)
  say("3: ", 7 % 2)
  say("4: ", 7.0 / 2.0)
  say("5: ", -7 / 2)
  let x = 3
  say("6: ", -x + +x)
}
```

```text
0: 7
1: 9
2: 3
3: 1
4: 3.5
5: -3
6: 0
```

On [integers](Integers.md), `/` drops the fraction, `%` has the sign of its left
operand, and a result that does not fit traps, as in Swift. `&+`, `&-`, `&*`
and `&/` [wrap around](Integers.md#overflow) instead: `I64::max &+ 1` is
`I64::min`. On [floats](FloatingPoint.md) `%` is
[C's `fmod`](FloatingPoint.md#the-remainder), with the sign of its left
operand too; there is no `&+`, and nothing traps.

`a ** b` is `a` to the power `b`: of integers it traps where the result
does not fit, and `&**` [wraps around](Integers.md#powers); of floats and
[complex numbers](Complex.md) it is `pow(a, b)`. `-2 ** 2` is 4, since `-`
before a value binds tighter than any operator between two.

On any other type, a struct, a union or a type parameter, the
arithmetic operators call functions of the type:

| Written  | Means              |
| -------- | ------------------ |
| `a + b`  | `a.plus(b)`        |
| `a - b`  | `a.minus(b)`       |
| `a * b`  | `a.times(b)`       |
| `a / b`  | `a.div(b)`         |
| `a % b`  | `a.rem(b)`         |
| `-a`     | `a.unaryMinus()`   |
| `+a`     | `a.unaryPlus()`    |
| `a &+ b` | `a.plusNocheck(b)` |
| `a &- b` | `a.minusNocheck(b)` |
| `a &* b` | `a.timesNocheck(b)` |
| `a &/ b` | `a.divNocheck(b)` |

The numbers have these functions too, so `3.plus(4)` is 7. The first
four and `unaryPlus` are what the trait
[`Arithmetic`](trait.md#the-number-traits) asks for, which every number
and every complex number implements: `a + b` of a `T:Arithmetic` adds
any of them.

```typescript
struct Money { .cents:I64 }

extend Money {
  let ::fromReal(cents:I64):Money { Money(cents) }
  let .plus(b:Money):Money { Money(.cents + b.cents) }
  let .minus(b:Money):Money { Money(.cents - b.cents) }
  let .unaryMinus():Money { Money(0 - .cents) }
}

let main() {
  let a = Money(250)
  say("0: ", (a + Money(100)).cents)
  say("1: ", (-a).cents)
  say("2: ", (1000 - a).cents)
  var b = a
  b += 50
  say("3: ", b.cents)
}
```

```text
0: 350
1: -250
2: 750
3: 300
```

- A type without the function, or one whose function takes something
  else, is an error, as calling it by name would be.
- A number on either side of a type that has `fromReal` is made one of the
  type first: `1000 - a` is `Money::fromReal(1000).minus(a)`. That is how
  `1.0 + 2.0.i` makes a [complex number](Complex.md). Only the arithmetic
  operators do this: both sides of `==`, `!=` and the comparisons are of
  one type, so `z == x` of a float `x` is an error. A float written out
  is another matter, `z == 1.0`: it is made complex as [a literal
  is](literals.md#a-type-made-of-what-is-written-out) wherever one is wanted.
- So is a value of any other type, if it is the one that `fromReal` takes:
  `r + z` of a `BigRat` `r` and a `Complex<BigRat>` `z` is
  `Complex::fromReal(r).plus(z)`.
- So is a `BigInt`, beside a type of another kind. Where `fromReal` takes
  integers, a number written with a point is made one of the type by its
  [`fromFloatLiteral`](literals.md#a-type-made-of-what-is-written-out), if
  it has that: so `BigRat`, of [`rational`](../modules/rational.md),
  has `x + 1`, `x + 1n` and `x + 0.5`. Where it takes floats, an integer
  written out is made one by its `fromIntegerLiteral`, if it has that:
  so a [`JSON`](JSON.md#arithmetic) has `json + 1`.
- `**`, and an operator a program declares, does it for a number written
  out, where its function takes two of the type and none takes the
  number as it is: `z ** 2.0` is `z ** Complex::fromReal(2.0)`.
- `a += b` is `a = a + b`, as for numbers, and so are `-=`, `*=`, `/=`,
  `%=`, `**=` and the ones that wrap around, `&+=` and the others.
- On a type parameter, the function is the one its traits ask for: with
  `T:Plus`, where `Plus` asks for `plus`, `a + b` adds two `T`s.

## Comparing

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Equatable {
  let .equals(b:Point):Bool { .x == b.x && .y == b.y }
}

let main() {
  say("0: ", 1 < 2)
  say("1: ", "apple" < "pear")
  say("2: ", [1, 2] == [1, 2])
  let p = Point(1, 2)
  let q = Point(1, 2)
  say("3: ", p == q)
  say("4: ", p != q)
  say("5: ", p === q)
  say("6: ", p === p)
  say("7: ", 0.0 == -0.0)
  say("8: ", 0.0 === -0.0)
}
```

```text
0: true
1: true
2: true
3: true
4: false
5: false
6: true
7: true
8: false
```

| Written             | Means                                                    |
| ------------------- | -------------------------------------------------------- |
| `a == b` `a != b`   | `a.equals(b)`, and not                                   |
| `a < b` `a > b`     | `a.less(b)`, `b.less(a)`                                 |
| `a <= b` `a >= b`   | `!b.less(a)`, `!a.less(b)`                               |
| `a === b` `a !== b` | the same number bit for bit, or the same object; and not |

`==` and `<` work on any type that implements `Equatable` and `Comparable`: the
standard types do, and a type of your own once it says how. `===` asks nothing
of the type. It is what JavaScript's `Object.is` is: for a float, the same bits
or both `nan`; for a struct, an array, `Bytes`, a tuple or a function, the very
same object.

## Logic

```typescript
let loud():Bool {
  say("0: ", "asked")
  true
}

let main() {
  say("1: ", true && false)
  say("2: ", true || loud())
  say("3: ", false && loud())
  say("4: ", !true)
  say("5: ", 1 < 2 && 2 < 3)
}
```

```text
1: false
2: true
3: false
4: false
5: true
```

`&&` and `||` work out their right side only when the left has not settled the
answer. Their operands are `Bool` and nothing else.

## Choosing

```typescript
let sign(n:I64):Text { n < 0 ? "minus" : n == 0 ? "zero" : "plus" }

let noted(what:Text):Text {
  say("0: ", "asked for " ++ what)
  what
}

let main() {
  let n = 7
  say("1: ", n % 2 == 0 ? "even" : "odd")
  say("2: ", (sign(-3), sign(0), sign(n)))
  say("3: ", n > 3 && n < 10 ? n * 2 : n + 1)
  say("4: ", n > 3 ? noted("left") : noted("right"))
  say("5: ", (n > 5 ? n : nil, n > 9 ? "big" : n > 8 ? "large" : nil))
  let size = n < 10
    ? "small"
    : "large"
  say("6: ", size)
}
```

```text
1: odd
2: ("minus", "zero", "plus")
3: 14
0: asked for left
4: left
5: (some(7), nil)
6: small
```

- `cond ? a : b` is `a` if `cond` is true and otherwise `b`: it is
  `if cond { a } else { b }`, written as an operator. Only the one that is
  taken is worked out.
- `cond` is a `Bool`, and `a` and `b` are of one type, which is the type
  of the whole.
- Beside a `nil` that is written out, the other side is made an
  [optional](Optional.md#one-or-nil): `n > 5 ? n : nil` is an `I64?`,
  `.some(n)` or `nil`.
- It binds looser than every other operator, so each of the three is
  taken whole: `n > 3 && n < 10 ? n * 2 : n + 1` needs no parentheses.
  Only `=` and its like are looser, so `x = c ? a : b` and
  `x += c ? a : b` assign what was chosen.
- It groups to the right, so a row of them reads as `else if` does:
  `a ? b : c ? d : e` is `a ? b : (c ? d : e)`. Between `?` and `:` is any
  expression, another of these too.
- The `?` has a space before it. One that touches what is before it marks
  an optional type, `T?`, so `n > 3? a : b` is an error that says so.
- A line may begin with `?` or with `:`, and the expression goes on.

## Bits

```typescript
let main() {
  say("0: ", 0xf0 & 0x3c)
  say("1: ", 0xf0 | 0x0f)
  say("2: ", 0xff ~ 0x0f)
  say("3: ", ~0)
  say("4: ", 1 << 10)
  say("5: ", -1024 >> 3)
  say("6: ", 6 & 1 == 0)
  say("7: ", 1 + 2 << 3)
}
```

```text
0: 48
1: 255
2: 240
3: -1
4: 1024
5: -128
6: true
7: 17
```

The bitwise operators bind as they do in Swift, not as in C: `x & 1 == 0` is
`(x & 1) == 0`, and `1 + 2 << 3` is `1 + (2 << 3)`. `<<` and `>>` are Swift's
smart shifts: a shift by the number of bits or more leaves 0, or -1 for a
negative number shifted right, and a negative amount shifts the other way.
`&<<` and `&>>` shift by their right operand modulo the number of bits, as the
machine does. `>>` fills with the sign bit; there is no shift that fills with
zeros. `<<` and `>>` are written with nothing between their two signs. An
integer of any type is shifted by an `Int64`, or by one of its own type.

On a value that is not an integer, `a | b` is `a.union(b)`, `a & b` is
`a.intersection(b)` and `a ~ b` is `a.symmetricDifference(b)`, the
elements of one but not both: the operators of a [set](Set.md), and of
any type that has those functions. A set's `a - b` is its difference and
`a + b` its union, as `plus` and `minus` are of any type. On a
[`BigInt`](BigInt.md#bits) they are of its bits, as on an integer, and
`<<` and `>>` shift it by an `Int64`; it has no `&<<` or `&>>`. So it is
with a type parameter that is a [`BinaryInteger`](trait.md#the-number-traits):
`x & T(1)` of a `T`. `^` is no
operator on numbers: it makes and follows [links](Link.md).

## Joining and falling back

```typescript
let main() {
  say("0: ", "ab" ++ "cd")
  say("1: ", [1, 2] ++ [3])
  let found:I64? = nil
  say("2: ", found ?? 0)
  say("3: ", Option.some(7) ?? 0)
  let other:I64? = .some(2)
  say("4: ", found ?? other ?? 1)
}
```

```text
0: abcd
1: [1, 2, 3]
2: 0
3: 7
4: 2
```

`a ++ b` is a new `Text`, `Bytes` or array of both, and of any other type what
[its function](#your-own-operators) of `++` gives. `a ?? b` is the `x` of a `.some(x)`,
or else `b`, which is worked out only then. After an optional, `a!` is its
value for certain, and `a?.name` asks for more of it if there is one: both are
in [Optional.md](Optional.md#asking-for-more-e).

`a <| b` is a new [map](Dict.md#merging) of the entries of both. Of a key that
both have, the value is that of `b`, and with `a |> b` that of `a`: the arrow
comes from the map whose value it is.

```typescript
let main() {
  let a = ["x": 1, "y": 2]
  let b = ["y": 20, "z": 30]
  say("0: ", a <| b)
  say("1: ", a |> b)
}
```

```text
0: ["x": 1, "y": 20, "z": 30]
1: ["x": 1, "y": 2, "z": 30]
```

In some other languages `x |> f` is `f(x)`. Here that is written `f(x)`, or as
a method, `x.f()`.

## Assigning

Assignment is a statement, not an operator: it has no value and cannot stand
inside a condition or an argument.

```typescript
let main() {
  var n = 10
  n += 5
  n -= 3
  n *= 2
  n /= 4
  n %= 4
  say("0: ", n)
  var bits = 0xf0
  bits &= 0x3c
  bits |= 1
  bits ~= 0xff
  bits <<= 1
  bits >>= 2
  say("1: ", bits)
  var s = "a"
  s ++= "b"
  say("2: ", s)
  var x = 1
  var y = 2
  (x, y) = (y, x)
  say("3: ", x * 10 + y)
}
```

```text
0: 2
1: 103
2: ab
3: 21
```

`target op= value` is `target = target op value`, for `+` `-` `*` `/` `%` `++`
`&` `|` `~` `<|` `|>` `<<` and `>>`, but that what finds the target is worked
out once: an index such as `xs[next()]` calls `next` once. Assigning to a
[property](reference.md#properties) runs its `set`, and so does
assigning to `x[i]` where the type of `x` has a
[subscript](reference.md#subscripts).

`x ??= y` is `x = y` where `x` is `nil`, and otherwise nothing: `y` is then not
worked out.

What an optional holds is assigned to as `x! = v`, and a part of it as
`x!.name = v`, or as `x?.name = v`, which does nothing if there is none: see
[Optional.md](Optional.md#changing-what-is-in-it).

## Reaching in

| Written      | Is                                                 |
| ------------ | -------------------------------------------------- |
| `x.name`     | a field of `x`, or a property of its type          |
| `x.name(a)`  | a call of the function `name` of the type of `x`   |
| `x.0`        | a member of a tuple                                |
| `x[i]`       | an element of an array or `Bytes`, or a map's `V?` |
| `x[i]`       | a [subscript](reference.md#subscripts) of its type |
| `f(a, b)`    | a call                                             |
| `Type::name` | a function or variable of a type                   |
| `.name`      | `self.name`, inside a function of a type           |
| `::name`     | `Self::name`, inside an extension                  |
| `Type.name`  | the name of the type, as a `Text`                  |

```typescript
struct Point { .x:I64, .y:I64 }

extend Point {
  let ::origin = Point(0, 0)
  get .norm:I64 { .x * .x + .y * .y }
  let .isHome():Bool { .norm == ::origin.norm }
}

let main() {
  let p = Point(3, 4)
  say("0: ", p.x)
  say("1: ", p.norm)
  say("2: ", p.isHome())
  say("3: ", Point::origin.isHome())
  say("4: ", Point.name)
}
```

```text
0: 3
1: 25
2: false
3: true
4: Point
```

## Other marks

| Mark      | Where                                                     |
| --------- | --------------------------------------------------------- |
| `T...`    | after a parameter's or last field's type: variadic        |
| `...xs`   | among arguments, or in an array, a map or a set: [the elements of `xs`](Function.md#spreading-a-sequence) |
| `=>`      | between a pattern and its arm in `match`                  |
| `T?`      | in a type: an optional `T`                                |
| `:`       | before a type, after a label, between a key and value, and after each element of a [set](Set.md) |

`a ..< b` and `a ... b` are operators, in the table at the top: each
makes a [`Range`](Range.md). They do not chain, as comparisons do not.
One end may be left out: `a...`, `...b` and `..<b`. Where `...b` would be a
spread, it is written `(...b)`.

## Your own operators

As in Swift, an operator of one's own is declared, with the group it
binds as, and then given a function on a type:

```typescript
precedencegroup ScalePrecedence {
  higherThan: MultiplicationPrecedence
  associativity: right
}

infix operator <*>: ScalePrecedence
infix operator %%: MultiplicationPrecedence
prefix operator +/
postfix operator *!

// The remainder that is never negative.
let I64::(infix %%)(lhs:I64, rhs:I64):I64 {
  let r = lhs % rhs
  if r < 0 { r + rhs.abs() } else { r }
}
let I64::(prefix +/)(n:I64):I64 { (1...n).reduce(0, { $0 + $1 }) }
let I64::(postfix *!)(n:I64):I64 { (1...n).reduce(1, { $0 * $1 }) }

struct Vec { .x:I64, .y:I64 }

extend Vec {
  let ::(infix +)(lhs:Self, rhs:Self):Self {
    Vec(lhs.x + rhs.x, lhs.y + rhs.y)
  }
  let ::(infix <*>)(lhs:I64, rhs:Self):Self { Vec(lhs * rhs.x, lhs * rhs.y) }
}

let main() {
  say("0: ", -7 % 3)
  say("1: ", -7 %% 3)
  say("2: ", +/10)
  say("3: ", 5*! + 1)
  let v = Vec(1, 2) + 3 <*> Vec(1, 1)
  say("4: ", v.x)
  say("5: ", (2 <*> 3 <*> v).y)
  say("6: ", I64::(infix %%)(-7, 3))
}
```

```text
0: -1
1: 2
2: 55
3: 121
4: 4
5: 30
6: 2
```

- `precedencegroup Name { ... }` says any of `higherThan:` and `lowerThan:`,
  each one or more groups; `associativity:`, `left`, `right` or `none`, the
  last if it is not said; and `assignment:`, which is read and means
  nothing. Swift's groups are there to name, `DefaultPrecedence` among
  them.
- `infix operator ±: Group` declares an operator between two values, of
  `DefaultPrecedence` if no group is named. `prefix operator √` and
  `postfix operator °` declare one before and after a value. These are
  written at the top of a file, and the files that `use` it have them too.
- Where nothing orders two groups, as `DefaultPrecedence` and
  `AdditionPrecedence`, their operators are not mixed without parentheses.
- An operator is a run of `/ = - + ! * % < > & | ~` and of Swift's operator
  signs past ASCII, such as `±`, `×` and `√`; the compiler in tsugi
  reads those, and stage0 does not. One wholly of `>` cannot be declared,
  since it may close two lists of type arguments.
- `let T::(infix ±)(lhs:A, rhs:B):R { ... }` gives the type `T` the function
  of `±`, as does `let ::(infix ±)...` in an extension of `T`. `a ± b` calls
  the one of `a`'s type if it has one whose parameters fit, and otherwise
  the one of `b`'s. Written out, it is `T::(infix ±)(a, b)`, and so for
  those that are methods, below: `T::(infix +)(a, b)` is `a.plus(b)`.
- The functions of `+`, `-`, `*`, `/`, `%`, `&+`, `&-`, `&*`, `&/` and `++`,
  and of `-` and `+` before a value, are the methods those operators are
  already: `let ::(infix +)(lhs:Self, rhs:Self)` declares `.plus(rhs:Self)`,
  with `lhs` for `self`, and that of `++` is `.concat`. So their first value
  is a `Self`. No other operator that is built in can be given a function, and
  arrays keep the `++` they have.
- A [trait](trait.md#operators) may ask for the function of an operator,
  `let ::(infix ±)(lhs:Self, rhs:Self):Self`, so that generic code can use
  it on a type parameter bound by the trait, and an
  [extension of a trait](trait.md#extending-a-trait) may give one to every
  type of the trait. That is how the integers and the floats have `**`.
- `**` and `&**` are declared already, in `ExponentiationPrecedence`, and
  `<|` and `|>` in `AdditionPrecedence`; a type of one's own may give them
  functions.

## An operator alone

Where a function is wanted, an operator between two values may stand for
itself: `xs.reduce(0, +)`, `xs.sorted(by: >)`. See
[Function.md](Function.md#an-operator-as-a-function).

## Lines

A line that stops in the middle of an expression, as after an operator or a dot,
goes on to the next. A line that begins with `+`, `-`, `~`, `...`, `..<`, `(`,
`[` or `.`, or with an operator written against what follows it, begins a new
statement and never continues the one before; any other operator at the
start of a line does continue it. So a long expression is broken after its
operators, not before them.
