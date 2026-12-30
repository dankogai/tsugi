# BigFloat

`BigFloat`, of the module `bignum`, is a floating-point number of any
precision: 128 bits, some 38 digits, unless you say otherwise. It is a
[`FloatingPoint`](../documents/FloatingPoint.md), so it has every function that
a `Float64` has, and whatever takes a float type takes it.

```typescript
use { BigFloat } from './modules/bignum.tsugi'

let two:BigFloat = 2
say("0: ", sqrt(two))
say("1: ", BigFloat::pi, " ", exp(BigFloat::one))
say("2: ", BigFloat(text: "0.1") + BigFloat(text: "0.2"))
say("3: ", two ** 1000000)
BigFloat::precision = 400
say("4: ", BigFloat::pi)
```

```text
0: 1.41421356237309504880168872420969807857
1: 3.1415926535897932384626433832795028842 2.71828182845904523536028747135266249776
2: 0.3000000000000000000000000000000000000002
3: 9.90065622929589825069792361630190325073e+301029
4: 3.141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647
```

The module uses [`rational.tsugi`](rational.md), and finds it beside itself: in
the same folder, or at the same URL.

## Making one

| Written                          | Is                                                     |
| -------------------------------- | ------------------------------------------------------ |
| `BigFloat(x)`                    | the same number as `x`, of any type that is not complex: `BigFloat(1)`, `BigFloat(0.5)`, `BigFloat(n)` |
| `BigFloat(x, precision: 64)`     | the nearest to it of 64 bits                           |
| `let x:BigFloat = 2`, `= 0.5`    | a number written out, as a `BigInt` or a `Float64`     |
| `BigFloat(text: "0.1")`          | the nearest to what the text writes, or nan            |
| `BigFloat::parse("0.1")`         | a `BigFloat?` of it, `nil` where it writes no number   |
| `BigFloat(sign: -1, exponent: 3, significand: 5n)` | `-1 * 5 * 2 ** 3`                    |
| `BigFloat(scale: 3, mantissa: -5n)` | the same, by its two fields                         |
| `BigFloat::zero` `::one` `::pi` `::infinity` `::nan` | what they say                     |
| `BigFloat::e` `::ln2` `::ln10` `::log2e` `::log10e` `::sqrt2` `::sqrt1_2` | and [those of a `Float64`](../documents/FloatingPoint.md#constants) |

- `::pi` and those in the row below it are of `BigFloat::precision` bits, of
  what that is when they are read. `BigFloat::piTo(256)` and
  `BigFloat::ln2To(256)` are of as many as they say.
- **`BigFloat(0.1)` is not a tenth**, but the `Float64` nearest to one, which
  is written `0.100000000000000005551115123125782702118`. A number with a point
  that is no sum of halves is better read from text.
- Only a [`Rational`](rational.md) may have no end in binary, and is then rounded
  to `BigFloat::precision` bits, if no `precision` is given. `BigFloat("0.1")` is
  `BigFloat(text: "0.1")`.
- `Complex<BigFloat>(z)` converts each part of a complex number, whatever they
  are: `Complex<BigFloat>(third.i)`, and `Complex<BigRat>(z)` back. And
  `Complex<BigFloat>("(0.1+0.2.i)")` reads each from text.
- A program's own type can be given to `BigFloat(x)` and `BigRat(x)` as well, as
  a [`RealNumber`](rational.md#making-one).
- What is read is a decimal, `-1.5e-3`, a hex float, `0x1.8p+1`, `inf` or
  `nan`. `text:` and `parse` take `precision:` too, as in
  `BigFloat(text: "0.1", precision: 64)`.

From a [`BigRat`](rational.md) and back:

```typescript
use { BigFloat } from './modules/bignum.tsugi'
use { BigRat } from './modules/rational.tsugi'

let third = 1n.over(3)
let x = BigFloat(third)
say("0: ", x)
say("1: ", BigFloat(third, precision: 256))
say("2: ", BigRat(x) == third, " ", BigRat(BigFloat(3n.over(8))))
```

```text
0: 0.333333333333333333333333333333333333334
1: 0.333333333333333333333333333333333333333333333333333333333333333333333333333335
2: false (3n/8n)
```

A third has no end in binary, so `x` is only the nearest to it, and `BigRat(x)`
is what `x` is, exactly. Three eighths come back as they were.

## What is exact, and what is rounded

| Written                                   | Is                                            |
| ----------------------------------------- | --------------------------------------------- |
| `x + y` `x - y` `x * y` `x % y` `-x`      | exact, with as many bits as it takes          |
| `x + 1`, `x * 0.5`, `x + n` of a `BigInt` | the same, with the number made a `BigFloat`   |
| `x / y`                                   | the nearest of `BigFloat::precision` bits     |
| `sqrt(x)` `sin(x)` `x ** y` `atan2(y, x)` ... | the same                                  |
| `x.round(precision: 64)`                  | the nearest to `x` of 64 bits                 |
| `x.divided(by: y, precision: 64)`         | the nearest to `x / y` of 64 bits             |
| `sqrt(x, precision: 64)`, `sin(x, precision: 64)`, ... | the nearest to that of 64 bits   |
| `pow(x, y, precision: 64)`, `atan2(y, x, precision: 64)` | and of the functions of two    |
| `x.plus(y, precision: 64)`, and `minus`, `times`, `div` | the arithmetic, rounded once    |

Those with a `precision` are what makes it a
[`BigFloatingPoint`](rational.md#bigfloatingpoint), the trait that it shares
with `BigRat`. Each can be written as a function of the number too,
`x.sqrt(precision: 64)`.

`BigFloat::precision` is a variable, 128 at first. It is read at each call, so
what it is set to holds for all that comes after.

```typescript
use { BigFloat } from './modules/bignum.tsugi'

let two:BigFloat = 2
let third = BigFloat::one / 3
say("0: ", third.significand.bitWidth, " ", (third * third).significand.bitWidth)
say("1: ", (third * third).round(precision: 128).significand.bitWidth)

// Newton's way to the square root of 2, rounding as it goes.
var x:BigFloat = 1.5
for _ in 0 ..< 7 { x = (x + 2 / x) * 0.5 }
let root = sqrt(two)
say("2: ", x.round(precision: 120) == root.round(precision: 120))
say("3: ", x.divided(by: 3, precision: 24), " ", x.f64)
```

```text
0: 128 255
1: 126
2: true
3: 0.4714045226573944091796875 1.4142135623730951
```

- A product has the bits of both its factors, so in a long row of them the
  numbers grow. `x.round(precision: BigFloat::precision)` makes one short
  again; a division or a function does so by itself. (Line 1 is 126 and not
  128 because the last two bits came to 0: a significand is kept odd.)
- The sum of two numbers whose last bits are more than 2^20 places apart is the
  greater of them.
- Of two numbers as near, the one is taken whose last bit is 0. The values
  were compared with those of mpmath, 25,650 of them at 1 to 333 bits: each is
  the nearest, but for one that is closer than 2^-40 of its last bit to halfway
  between two.

## Taking one apart

| Written                          | Is                                                     |
| -------------------------------- | ------------------------------------------------------ |
| `x.signum` `x.exponent` `x.significand` | -1, 0 or 1, an `I64` and a `BigInt`: `x` is `signum * significand * 2 ** exponent`, with an odd significand |
| `x.f64`, `x.bigRat`              | the nearest `Float64`, and the same number as a `BigRat` |
| `x.whole`                        | a `BigInt`, the number without its fraction            |
| `x.floor()` `.ceil()` `.trunc()` `.round()` | a whole `BigFloat`; `round` takes a half away from 0 |
| `x.abs()` `x.min(y)` `x.max(y)`  | the size, the lesser and the greater                   |
| `x.shifted(by: n)`               | `x * 2 ** n`, exactly                                  |
| `x.isFinite` `.isInfinite` `.isNaN` `.isZero` | which it is                               |

- `x.whole` has all the digits: that of `BigFloat(text: "1e1000000")` has a
  million. Of an infinity or nan it ends the program.

## As text

A `BigFloat` is written with the fewest digits that read back as the same
number of `BigFloat::precision` bits, as a `Float64` is with its 53, and in the
same two forms: plainly where its exponent is from -4 up to about the number of
digits it has, with `.0` if it is whole, and with an `e` otherwise. `x.hex` is exact.

```typescript
use { BigFloat } from './modules/bignum.tsugi'

for s in ["0.1", "0.00001", "123.456", "1e38", "1e40", "-inf", "1e-999999"] {
  let x = BigFloat(text: s)
  say("0: ", x, " ", x.round(precision: 12).hex)
}
BigFloat::precision = 53
say("1: ", BigFloat(text: "0.1") * 3, " ", 0.1 * 3.0)
```

```text
0: 0.1 +0x1.99ap-4
0: 1e-05 +0x1.4f8p-17
0: 123.456 +0x1.edep+6
0: 100000000000000000000000000000000000000.0 +0x1.2cep+126
0: 1e+40 +0x1.d64p+132
0: -inf -inf
0: 1e-999999 +0x1.2bap-3321925
1: 0.30000000000000002 0.30000000000000004
```

- A number with more bits than `BigFloat::precision` is written with the digits
  that tell it from its neighbours of that many bits. So is the last line: the
  product of two numbers is exact, and is not rounded to 53 bits as the
  `Float64` beside it is.
- `BigFloat(text: x.toText())` is `x`, if `x` has no more than
  `BigFloat::precision` bits.
- `x.toText(radix: 16)` is `x.hex` without its `+`, its `0x` and the `+` of its
  exponent, which `sign: true`, `prefix: true` and `expsign: true` put there, as
  [those of a `Float64`](../documents/FloatingPoint.md#choosing-the-form-xtotext)
  do. `sign: true` alone writes `+0.1`.
- `x.toText(decimals: 30)` has 30 digits after the point, as [that of a
  `Float64`](../documents/FloatingPoint.md#so-many-decimals-xtotextdecimals-n)
  has: `BigFloat::pi.toText(decimals: 30)` is
  `3.141592653589793238462643383280`.

## Complex numbers

A [`Complex`](../documents/Complex.md) of `BigFloat`s, `x + y.i`, is a
`BigComplex`, the trait of this module for a complex number whose functions and
arithmetic take a `precision`, the bits of each part. So is one of
[`BigRat`](rational.md)s, or of any other `BigFloatingPoint`.

```typescript
use { BigFloat, BigComplex } from './modules/bignum.tsugi'
use { BigRat } from './modules/rational.tsugi'

let x:BigFloat = 1
let y:BigFloat = 2
say("0: ", sqrt(x + y.i))
say("1: ", sqrt(x + y.i, precision: 24))
say("2: ", exp(BigFloat::pi.i / 3).real)
say("3: ", (x + y.i) * (x - y.i), " ", (x + y.i).div(y + x.i, precision: 8))

let square<Z:BigComplex>(z:Z, precision:I64):Z {
  z.times(z, precision: precision)
}
say("4: ", square(x + y.i, 64), " ", square(1n.over(3) + 1n.over(2).i, 4))
let r = 1n.over(3) + 1n.over(2).i
say("5: ", r * r, " ", r / (r + 1), " ", sqrt(r * r))
```

```text
0: (1.272019649514068964252422461737491491716+0.786151377757423286069558585842958929524.i)
1: (1.2720196247100830078125+0.786151349544525146484375.i)
2: 0.500000000000000000000000000000000000003
3: (5.0+0.0.i) (0.80078125+0.6015625.i)
4: (-3.0+4.0.i) ((-9n/64n)+(11n/32n).i)
5: ((-5n/36n)+(1n/3n).i) ((25n/73n)+(18n/73n).i) ((1n/3n)+(1n/2n).i)
```

| Written                                             | Is                                  |
| --------------------------------------------------- | ----------------------------------- |
| `sqrt(z, precision: p)`, `z.sqrt(precision: p)`     | the root, each part of `p` bits; and so `acos` `acosh` `asin` `asinh` `atan` `atanh` `cos` `cosh` `exp` `log` `sin` `sinh` `tan` `tanh` |
| `pow(z, w, precision: p)`, `z.pow(w, precision: p)` | `z ** w`                            |
| `z.plus(w, precision: p)`                           | `z + w`, each part rounded once; and so `minus`, `times` and `div` |
| `z.round(precision: p)`                             | `z` itself, each part rounded       |
| `z.abs(precision: p)`, `z.arg(precision: p)`        | the size and the angle, real numbers |

- Without a `precision`, `sqrt(z)`, `z ** w` and the others have that of the
  parts: `BigFloat::precision`, or `precision` of `rational`. `+`, `-` and `*`
  are exact, and so is `/` of `BigRat`s.
- Each part is the nearest of its bits, however small it is beside the other, as
  far as 7,200 values show that were compared with those of mpmath, of 1 to 200
  bits. It is not so in a power that is not whole: there a part that should be
  0, or is near it, may come out as some 2^-(`p` + 60) of the other.
- There is no negative 0, so on a branch cut a function has the value that C has
  for a part of `+0.0`: `acos` of 2 is `-1.3169...` times i.

## Infinite, nan and zero

- `x / 0` is an infinity with the sign of `x`, and nan if `x` is 0;
  `infinity - infinity` is nan; `sqrt(-1)` and `log(-1)` are nan.
- There is one 0, and it has no sign. A `Float64`'s `-0.0` becomes `0`.
- nan is equal to nothing, itself included, and neither less nor greater.
  But `a <= b` is `!(b < a)`, as of every type that a program makes
  `Comparable`, and that is true where one of them is nan.
- The exponent is an `I64`, so there is hardly a number too large: past
  2^(2^61) it is an infinity, and below one over that 0. The sine, the cosine
  and the tangent of an angle past 2^65536 are nan.
- `BigFloat::greatestFiniteMagnitude` is the infinity and the least magnitudes
  are 0, as no number is the last. `BigFloat::ulpOfOne` is the step from 1 to
  the next number of `BigFloat::precision` bits.

A `BigFloat` is `Equatable`, `Comparable`, `Hashable` and `Textable`.
`BigFloat::random()` is from 0 up to but not 1, and takes `from:`, `to:` and
`using:` as [that of a `Float64`](../documents/Random.md) does.

## See also

- [`rational.md`](rational.md): `BigRat`, where nothing need be rounded
- [`FloatingPoint.md`](../documents/FloatingPoint.md): the functions, one by one
- [swift-bignum](https://github.com/dankogai/swift-bignum), whose `BigFloat`
  this follows
