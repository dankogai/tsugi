# Rational

`Rational<I>` is a fraction, `num / den`, of any integer type `I`, and
`BigRat` is that of [`BigInt`](../documents/BigInt.md): a fraction of any
size, which is a [`FloatingPoint`](../documents/FloatingPoint.md) as well. The
module gives every integer `n.over(d)`, which makes one.

```typescript
use { Rational, BigRat } from './modules/rational.tsugi'

let a = 1.over(3)
say("0: ", a + 1.over(6), " ", a * 3, " ", a < 2.over(5))
say("1: ", a + 1, " ", 1 / a, " ", a.f64)
say("2: ", (1 ... 10).map({ n in 1.over(n) }).reduce(0.over(1), { $0 + $1 }))
say("3: ", BigRat(text: "0.1") + BigRat(text: "0.2"))
say("4: ", 1n.over(3) ** 5, " ", sqrt(4n.over(9)))
say("5: ", sqrt(2n.over(1)).f64, " ", BigRat::pi.f64)
```

```text
0: (1/2) (1/1) true
1: (4/3) (3/1) 0.3333333333333333
2: (7381/2520)
3: (3n/10n)
4: (1n/243n) (2n/3n)
5: 1.4142135623730951 3.141592653589793
```

## Making one

| Written                       | Is                                                        |
| ----------------------------- | --------------------------------------------------------- |
| `n.over(d)`                   | `n / d` in lowest terms: `6.over(4)` is `(3/2)`           |
| `let r:Rational<I64> = 3`     | `(3/1)`                                                   |
| `Rational(num: n, den: d)`    | the two as they are, whatever they share                  |
| `Rational<I64>::zero`, `::infinity`, `::nan` | `(0/1)`, `(1/0)` and `(0/0)`               |

- `n` and `d` are of one type: `U8(3).over(U8(4))` is a `Rational<U8>`, and
  `1.over(2n)` is an error.
- The sign is the numerator's: `6.over(-4)` is `(-3/2)`.
- `-6.over(4)` is `-(6.over(4))`, as a function binds tighter than a sign.
  It is the same number.
- `Rational(num: 2, den: 4)` is written `(2/4)`, and is equal to
  `1.over(2)`. What arithmetic makes of it is in lowest terms.

and of a `BigRat`:

| Written                       | Is                                                        |
| ----------------------------- | --------------------------------------------------------- |
| `BigRat(x)`                   | the same number as `x`, of any type that is not complex: `BigRat(1)`, `BigRat(0.5)`, `BigRat(n)` |
| `BigRat(text: "0.1")`         | the number that the text writes, exactly: `(1n/10n)`      |
| `BigRat::parse("0.1")`        | a `BigRat?` of it                                         |
| `let r:BigRat = 0.5`          | a `Float64`, exactly: `0.1` is `(3602879701896397n/36028797018963968n)` |
| `r.bigRat`                    | any `Rational` as a `BigRat`                              |

- What is read is a whole number, a decimal, `1.5e-3`, or a hex float,
  `0x1.8p1`; two of them with a `/` between; `inf` or `nan`; and any of
  these in parentheses, so that `r.toText()` reads back as `r`.
- `Rational<I64>(x)` is the same of any other integer type, and traps if a part
  does not fit.
- [`BigFloat(r)`](bignum.md#making-one) is the nearest `BigFloat` to a `BigRat`,
  `F64(r)` and `F32(r)` the nearest of those, and `BigInt(r)` and `I64(r)` are
  what it is without its fraction, `r.whole`.
- What `BigRat(x)` takes is a `RealNumber`, the trait of the module that asks for
  `x.bigRat`. Every integer and float has it, so `0.5.bigRat` is `(1n/2n)`, and
  a program's type can:
  `extend Money:RealNumber { get .bigRat:BigRat { ... } }`.
- `BigRat(text: s)` is nan where `s` writes no number, and
  `BigRat::parse(s)` is `nil`. So it is with more than 100,000 zeros,
  `1e100001`, which would be a number of that many digits.

## Arithmetic

| Written                                  | Is                                             |
| ---------------------------------------- | ---------------------------------------------- |
| `a + b` `a - b` `a * b` `a / b` `a % b` `-a` `+a` | exactly that, in lowest terms         |
| `a + 1`, `2 / a`                         | the same with an integer of the type `I`; of a `BigRat` also with a number with a point, `a + 0.5` |
| `a == b` `a < b` ...                     | by value                                       |
| `a.abs()` `a.min(b)` `a.max(b)`          | the size, the lesser and the greater           |
| `a.floor()` `.ceil()` `.trunc()` `.round()` | a whole number, still a `Rational`; `round` takes a half away from 0 |
| `a.whole`                                | the number without its fraction, an `I`        |
| `a.f64`                                  | the nearest `Float64`                          |
| `a.num` `a.den` `a.signum`               | the parts, and -1, 0 or 1                      |

- A `Rational` of a type with a size is two integers of it, and a sum whose
  parts do not fit traps as an integer would: `I64::max.over(3) + 1.over(7)`.
  What the two denominators share is taken out beforehand, so the numbers on
  the way are as small as can be. Those of a `BigRat` always fit.
- `==` and `<` take two such fractions apart as continued fractions, and
  multiply nothing that might not fit.
- A `Rational` is `Equatable`, `Comparable`, `Hashable` and `Textable`:
  it can be sorted, and be a key of a map.

```typescript
use { Rational } from './modules/rational.tsugi'

let xs = [7.over(2), -7.over(2), 10.over(3), 4.over(1)]
say("0: ", xs.sorted())
say("1: ", xs.map({ $0.round().num }), " ", xs.map({ $0.floor().num }))
say("2: ", 22.over(7) % 1, " ", (-22).over(7) % 1, " ", 22.over(7).whole)
let names = [1.over(2): "half", 1.over(4): "quarter"]
say("3: ", names[2.over(4)], " ", names[1.over(3)])
```

```text
0: [(-7/2), (10/3), (7/2), (4/1)]
1: [4, -4, 3, 4] [3, -4, 3, 4]
2: (1/7) (-1/7) 3
3: some("half") nil
```

## Infinite, and nan

`1.over(0)` is infinite, `(1/0)`, `-1.over(0)` is `(-1/0)`, and `0.over(0)`
is nan, `(0/0)`. They are as a float's, so nothing divides by zero:

| Written                     | Is                                          |
| --------------------------- | ------------------------------------------- |
| `a / 0`                     | an infinity with the sign of `a`; nan if `a` is 0 |
| `1 / infinity`              | 0                                           |
| `infinity - infinity`, `infinity * 0` | nan                               |
| `x.isFinite` `.isInfinite` `.isNaN` `.isZero` | which it is               |

- There is one 0, and it has no sign. So `1 / (-infinity)` is 0, and 1 over
  that is `(1/0)`.
- nan is equal to nothing, itself included, and neither less nor greater.
  But `a <= b` is `!(b < a)`, as of every type that a program makes
  `Comparable`, and that is true where one of them is nan.
- `.whole` of an infinity or nan divides by zero, and traps.

## BigRat as a floating-point number

`BigRat` has all that [`FloatingPoint`](../documents/trait.md#the-number-traits)
asks for, so a function of any `F:FloatingPoint` takes it, and so do `sin`,
`sqrt`, `hypot` and the rest by their bare names. So is a `Rational<I>` for any
other `I` that is an `UnboundedInteger`, the trait of the module that `BigInt`
has; a `Rational<I64>` is not.

```typescript
use { BigRat } from './modules/rational.tsugi'
use rational from './modules/rational.tsugi'

let norm<F:FloatingPoint>(x:F, y:F):F { sqrt(x * x + y * y) }

say("0: ", norm(3n.over(5), 4n.over(5)), " ", norm(0.6, 0.8))
let x = 1n.over(3)
say("1: ", x.sin(precision: 16), " ", x.atan2(over: 2, precision: 16))
say("2: ", BigRat::piTo(16), " ", BigRat::pi.round(precision: 16))
say("3: ", sin(x) == x.sin(precision: 128))
rational.precision = 256
say("4: ", sin(x) == x.sin(precision: 256))
say("5: ", 8n.over(27) ** x, " ", x ** 1000 == x.power(1000))
```

```text
0: (1n/1n) 1.0
1: (21443n/65536n) (43293n/262144n)
2: (3217n/1024n) (3217n/1024n)
3: true
4: true
5: (2n/3n) true
```

- What is rational is exact: a root, `sqrt(4n.over(9))`; a power, of a whole
  exponent or of `0.5`; `exp(0)`.
- What is not is the nearest fraction whose denominator is a power of 2 and
  whose numerator has `precision` bits. That is 128 unless the module's
  variable says otherwise, `rational.precision = 256`.
- Each function takes another precision for one call, as below.
- `BigRat::pi` is to `precision` bits, and so are `::e`, `::ln2`, `::ln10`,
  `::log2e`, `::log10e`, `::sqrt2` and `::sqrt1_2`, [the constants of a
  `Float64`](../documents/FloatingPoint.md#constants). `BigRat::piTo(256)` is
  to as many as it says, and `BigRat::ln2To(256)` is the natural logarithm of 2.
- `x.round(precision: 64)` is the nearest of 64 bits. Exact arithmetic makes
  the parts longer with every step, and this makes them short again.
- `x ** n` of a whole `n` is exact while it comes to 65,536 bits or fewer, and
  rounded past that; `x.power(n)`, with `n` an `I64`, is always exact.
- `BigRat::random(a, b)` is from `a` up to but not `b`, and takes
  `using: stream` as [the others](../documents/Random.md) do. It has no range
  of its own, so the two are always given.
- A number has no size that would make one the greatest: it is
  `BigRat::infinity` that `greatestFiniteMagnitude` is, and `ulpOfOne` and the
  least above 0 are 0.
- `e ** x` past 2^(2^26) is infinite, and below one over that 0. The sine of an
  angle past 2^65536 is nan.
- A [`Complex`](../documents/Complex.md) of them, `1n.over(2) + 1n.over(3).i`,
  is exact in its arithmetic, in a whole power of up to 16,384 bits and where a
  root is rational, and its functions have `precision` bits. With
  [`bignum`](bignum.md#complex-numbers) a call can say how many.

The values were compared with those of mpmath, 12,080 of them at 1 to 333 bits.
Each is the nearest of so many bits, but for one that is closer than 2^-40 of
its last bit to halfway between two.

## BigFloatingPoint

`BigRat` is also a `BigFloatingPoint`, and so is the
[`BigFloat`](bignum.md) of `bignum`. It is the trait of the module for a
`FloatingPoint` whose functions and arithmetic take a `precision`, the
significant bits of what they give. Left out, it is the type's own.

```typescript
use { BigFloatingPoint } from './modules/rational.tsugi'

let x = 2n.over(1)
let third = 1n.over(3)
say("0: ", sqrt(x, precision: 16), " ", x.sqrt(precision: 16))
say("1: ", pow(x, third, precision: 16), " ", third.plus(1, precision: 8))

// The length of a vector, of any such type.
let length<F:BigFloatingPoint>(xs:[F], precision:I64):F {
  let sum = xs.map({ $0 * $0 }).reduce(F::fromF64(0.0), { $0 + $1 })
  sqrt(sum, precision: precision)
}
say("2: ", length([x, 3n.over(1), 6n.over(1)], 64))
say("3: ", length([x, x], 256).den.bitWidth)
```

```text
0: (46341n/32768n) (46341n/32768n)
1: (41285n/32768n) (171n/128n)
2: (7n/1n)
3: 255
```

| Written                                              | Is                                |
| ---------------------------------------------------- | --------------------------------- |
| `sqrt(x, precision: p)`, `x.sqrt(precision: p)`      | the root of `p` bits; and so `acos` `acosh` `asin` `asinh` `atan` `atanh` `cbrt` `cos` `cosh` `exp` `expm1` `log` `log10` `log1p` `log2` `sin` `sinh` `tan` `tanh` |
| `pow(x, y, precision: p)`, `x.pow(y, precision: p)`  | and of two: `atan2(y, x, precision: p)` and `hypot(x, y, precision: p)` |
| `x.plus(y, precision: p)`                            | `x + y` rounded once to `p` bits; and so `minus`, `times` and `div` |
| `x.round(precision: p)`                              | `x` itself, rounded               |
| `F::piTo(p)`, `F::ln2To(p)`                          | pi and the natural logarithm of 2 |
| `F::pi` `F::e` `F::ln2` `F::ln10` `F::log2e` `F::log10e` `F::sqrt2` `F::sqrt1_2` | the constants, to the type's own precision |

- `sqrt(x, precision: p)` needs no `use` of its own. `sqrt` is the standard one,
  and [a name that it has no parameter
  of](../documents/reference.md#calls-with-names) makes it the function of `x`.
- What is rational stays exact: `sqrt(4n.over(9), precision: 16)` is `(2n/3n)`.
  Only `round`, `divided(by:)` and the four of arithmetic always round.
- A `BigFloatingPoint` is `Comparable`, and has `isNaN`, `isInfinite`,
  `isFinite`, `isZero`, `signum`, `bitWidth` and `denominator` as well. A type
  of your own is one by [an extension](../documents/trait.md) that has what the trait
  asks for in [`rational.tsugi`](rational.tsugi).

## As text

`(1/3)`, each part as its type writes it: `(1n/3n)` of a `BigRat`. Its `.hex`
is `(+0x1n/0x3n)`. Both read back as the number, and so do those of a complex
number: `Complex<BigRat>("((1n/3n)+(2n/3n).i)")`.

`x.toText(decimals: 2)` is the number in decimal, with so many digits after the
point, as [that of a
`Float64`](../documents/FloatingPoint.md#so-many-decimals-xtotextdecimals-n) is:
the last one rounded, and a half going away from zero.

```typescript
use { BigRat } from './modules/rational.tsugi'

let third = 1n.over(3)
say("0: ", third, " ", third.toText(decimals: 5), " ",
  (-third).toText(decimals: 1))
let price = BigRat(text: "1.005")
say("1: ", price.toText(decimals: 2), " ", 1.005.toText(decimals: 2))
```

```text
0: (1n/3n) 0.33333 -0.3
1: 1.01 1.00
```

## See also

- [`bignum.md`](bignum.md): `BigFloat`, which rounds and is written in decimal
- [`BigInt.md`](../documents/BigInt.md)
- [swift-bignum](https://github.com/dankogai/swift-bignum), whose `BigRat` this
  follows
