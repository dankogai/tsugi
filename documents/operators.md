# Operators

From loosest to tightest binding:

| Operators                        | Operands              | Does                                  |
| -------------------------------- | --------------------- | ------------------------------------- |
| `??`                             | `T?` and `T`          | the value, or else the right side     |
| `\|\|`                           | `Bool`                | or                                    |
| `&&`                             | `Bool`                | and                                   |
| `==` `!=`                        | any `Equatable` type  | equal, not equal                      |
| `===` `!==`                      | any type              | identical, not identical              |
| `<` `<=` `>` `>=`                | any `Comparable` type | ordering                              |
| `..<` `...`                      | integers              | a [range](Range.md), up to or through |
| `+` `-`                          | numbers, any type with `plus`, `minus` | sum, difference      |
| `&+` `&-`                        | integers, any type with `plusNocheck`, `minusNocheck` | the same, wrapping around |
| `++`                             | `Bytes`, `[T]`        | one after the other                   |
| `\|` `~`                         | `Int64`, sets         | bitwise or, exclusive or              |
| `*` `/`                          | numbers, any type with `times`, `div` | product, quotient     |
| `%`                              | `Int64`, any type with `rem` | remainder                      |
| `&*` `&/`                        | integers, any type with `timesNocheck`, `divNocheck` | the same, wrapping around |
| `&`                              | `Int64`, sets         | bitwise and                           |
| `<<` `>>` `&<<` `&>>`            | `Int64`               | shifts                                |
| unary `-` `+` `!` `~` and `try`  |                       | negate, keep, not, flip bits, pass up |
| `f(x)` `x[i]` `x.name` `T::name` |                       | call, index, member                   |

- The comparisons, `==` and `===` share one level and do not chain: `a < b < c`
  is an error. Every other level groups left to right, except `??`, which groups
  right to left.
- `++`, `|`, `~`, `&+` and `&-` bind as `+` does, and `%`, `&`, `&*` and
  `&/` as `*` does.
- Both operands of a binary operator have the same type. Nothing is converted:
  `1 + 2.0` is an error. The one exception is a number beside a value of a
  type with `fromReal` in arithmetic, below; comparisons have none, so
  `z == 1.0` is an error where `z` is complex.
- Postfix forms bind tighter than unary ones, so `-x.abs()` is `-(x.abs())`.
- As in Swift, a binary operator has space on both sides or on neither, and
  a unary one is written against its operand: `a + b`, `a+b` and `-x`, but
  not `a +b` or `- x`. The characters of an operator run together, so
  `a*-b` is the operator `*-`; write `a * -b`.

## Arithmetic

```tsugi
let main() {
  say(1 + 2 * 3)
  say((1 + 2) * 3)
  say(7 / 2)
  say(7 % 2)
  say(7.0 / 2.0)
  say(-7 / 2)
  let x = 3
  say(-x + +x)
}
```

```text
7
9
3
1
3.5
-3
0
```

On [integers](Integers.md), `/` drops the fraction, `%` has the sign of its left
operand, and a result that does not fit traps, as in Swift. `&+`, `&-`, `&*`
and `&/` [wrap around](Integers.md#overflow) instead: `I64::max &+ 1` is
`I64::min`. On [floats](FloatingPoint.md) there is no `%` and no `&+`, and
nothing traps.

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

The numbers have these functions too, so `3.plus(4)` is 7.

```tsugi
struct Money { .cents:I64 }

extend Money {
  let ::fromReal(cents:I64):Money { Money(cents) }
  let .plus(b:Money):Money { Money(.cents + b.cents) }
  let .minus(b:Money):Money { Money(.cents - b.cents) }
  let .unaryMinus():Money { Money(0 - .cents) }
}

let main() {
  let a = Money(250)
  say((a + Money(100)).cents)
  say((-a).cents)
  say((1000 - a).cents)
  var b = a
  b += 50
  say(b.cents)
}
```

```text
350
-250
750
300
```

- A type without the function, or one whose function takes something
  else, is an error, as calling it by name would be.
- A number on either side of a type that has `fromReal` is made one of the
  type first: `1000 - a` is `Money::fromReal(1000).minus(a)`. That is how
  `1.0 + 2.0.i` makes a [complex number](Complex.md). Only the arithmetic
  operators do this: both sides of `==`, `!=` and the comparisons are of
  one type, so `z == 1.0` is an error and `z == 1.0 + 0.0.i` is the way
  to ask it.
- `a += b` is `a = a + b`, as for numbers, and so are `-=`, `*=`, `/=`
  and `%=`.
- On a type parameter, the function is the one its traits ask for: with
  `T:Plus`, where `Plus` asks for `plus`, `a + b` adds two `T`s.

## Comparing

```tsugi
struct Point { .x:I64, .y:I64 }

extend Point:Equatable {
  let .equals(b:Point):Bool { .x == b.x && .y == b.y }
}

let main() {
  say(1 < 2)
  say('apple' < 'pear')
  say([1, 2] == [1, 2])
  let p = Point(1, 2)
  let q = Point(1, 2)
  say(p == q)
  say(p != q)
  say(p === q)
  say(p === p)
  say(0.0 == -0.0)
  say(0.0 === -0.0)
}
```

```text
true
true
true
true
false
false
true
true
false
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

```tsugi
let loud():Bool {
  say('asked')
  true
}

let main() {
  say(true && false)
  say(true || loud())
  say(false && loud())
  say(!true)
  say(1 < 2 && 2 < 3)
}
```

```text
false
true
false
false
true
```

`&&` and `||` work out their right side only when the left has not settled the
answer. Their operands are `Bool` and nothing else.

## Bits

```tsugi
let main() {
  say(0xf0 & 0x3c)
  say(0xf0 | 0x0f)
  say(0xff ~ 0x0f)
  say(~0)
  say(1 << 10)
  say(-1024 >> 3)
  say(6 & 1 == 0)
  say(1 + 2 << 3)
}
```

```text
48
255
240
-1
1024
-128
true
17
```

The bitwise operators bind as they do in Swift, not as in C: `x & 1 == 0` is
`(x & 1) == 0`, and `1 + 2 << 3` is `1 + (2 << 3)`. `<<` and `>>` are Swift's
smart shifts: a shift by the number of bits or more leaves 0, or -1 for a
negative number shifted right, and a negative amount shifts the other way.
`&<<` and `&>>` shift by their right operand modulo the number of bits, as the
machine does. `>>` fills with the sign bit; there is no shift that fills with
zeros. `<<` and `>>` are written with nothing between their two characters.

On a value that is not an integer, `a | b` is `a.union(b)`, `a & b` is
`a.intersection(b)` and `a ~ b` is `a.difference(b)`: the operators of a
[set](Set.md), and of any type that has those functions. `^` is no
operator on numbers: it makes and follows [references](Ref.md).

## Joining and falling back

```tsugi
let main() {
  say('ab' ++ 'cd')
  say([1, 2] ++ [3])
  let found:I64? = nil
  say(found ?? 0)
  say(Option.some(7) ?? 0)
  let other:I64? = .some(2)
  say(found ?? other ?? 1)
}
```

```text
abcd
[1, 2, 3]
0
7
2
```

`a ++ b` is a new `Bytes` or array of both. `a ?? b` is the `x` of a `.some(x)`,
or else `b`, which is worked out only then.

## Assigning

Assignment is a statement, not an operator: it has no value and cannot stand
inside a condition or an argument.

```tsugi
let main() {
  var n = 10
  n += 5
  n -= 3
  n *= 2
  n /= 4
  n %= 4
  say(n)
  var bits = 0xf0
  bits &= 0x3c
  bits |= 1
  bits ~= 0xff
  bits <<= 1
  bits >>= 2
  say(bits)
  var s = 'a'
  s ++= 'b'
  say(s)
  var x = 1
  var y = 2
  (x, y) = (y, x)
  say(x * 10 + y)
}
```

```text
2
103
ab
21
```

`target op= value` is `target = target op value`, for `+` `-` `*` `/` `%` `++`
`&` `|` `~` `<<` and `>>`. The target is written once but worked out twice, so
an index such as `xs[next()]` calls `next` twice. Assigning to a
[`var` property](reference.md#properties) runs its `set`.

## Reaching in

| Written      | Is                                                 |
| ------------ | -------------------------------------------------- |
| `x.name`     | a field of `x`, or a property of its type          |
| `x.name(a)`  | a call of the function `name` of the type of `x`   |
| `x.0`        | a member of a tuple                                |
| `x[i]`       | an element of an array or `Bytes`, or a map's `V?` |
| `f(a, b)`    | a call                                             |
| `Type::name` | a function or variable of a type                   |
| `.name`      | `self.name`, inside a function of a type           |
| `::name`     | `Self::name`, inside an extension                  |
| `Type.name`  | the name of the type, as `Bytes`                   |

```tsugi
struct Point { .x:I64, .y:I64 }

extend Point {
  let ::origin = Point(0, 0)
  let .norm:I64 { .x * .x + .y * .y }
  let .isHome():Bool { .norm == ::origin.norm }
}

let main() {
  let p = Point(3, 4)
  say(p.x)
  say(p.norm)
  say(p.isHome())
  say(Point::origin.isHome())
  say(Point.name)
}
```

```text
3
25
false
true
Point
```

## Other marks

| Mark      | Where                                                     |
| --------- | --------------------------------------------------------- |
| `T...`    | after a parameter's or last field's type: variadic        |
| `=>`      | between a pattern and its arm in `match`                  |
| `T?`      | in a type: an optional `T`                                |
| `:`       | before a type, after a label, and between a key and value |

`a ..< b` and `a ... b` are operators, in the table at the top: each
makes a [`Range`](Range.md). They do not chain, as comparisons do not.
One end may be left out: `a...`, `...b` and `..<b`.

## Lines

A line that stops in the middle of an expression, as after an operator or a dot,
goes on to the next. A line that begins with `+`, `-`, `~`, `...`, `..<`, `(`,
`[` or `.` begins a new statement and never continues the one before; any other
operator at the start of a line does continue it. So a long expression is broken after its
operators, not before them.
