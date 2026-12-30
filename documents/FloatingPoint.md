# Floating point

tsugi has two floating-point types, and each says its size in its name.

| Type      | Short name | What it is                                      |
| --------- | ---------- | ----------------------------------------------- |
| `Float64` | `F64`      | an IEEE 754 binary64 floating-point number      |
| `Float32` | `F32`      | an IEEE 754 binary32 floating-point number      |

The short name is an alias: `F64` and `Float64` are the same type, and can
be mixed freely. The compiler's messages use the long names. There is no
`Float`; a size is always stated.

Most of this page speaks of `Float64`; [`Float32`](#float32) has all of
it too, and a section of its own for where it differs. Integers have a
page of their own, [Integers.md](Integers.md).

## Floats

```typescript
let main() {
  say("0: ", 0.1 + 0.2)
  say("1: ", 1.0 / 3.0)
  say("2: ", 1e23)
  say("3: ", 0x1.8p1)
  say("4: ", 1.0 / 0.0)
  say("5: ", -1.0 / 0.0)
  say("6: ", 0.0 / 0.0)
  say("7: ", 0.1 + 0.2 == 0.3)
}
```

```text
0: 0.30000000000000004
1: 0.3333333333333333
2: 1e+23
3: 3.0
4: inf
5: -inf
6: nan
7: false
```

Literals come in two forms.

| Form    | Examples                      | Meaning                                              |
| ------- | ----------------------------- | ---------------------------------------------------- |
| decimal | `1.5` `1e9` `2.5e-3`          | as usual; `e` gives a power of ten                   |
| hex     | `0x1.8p1` `0x.8p1` `0x1p-3`   | hex digits, then `p` and a power of two in decimal   |

A hex float states the bits of the number directly, so it is the way to write
a float exactly: `0x1.8p1` is 1.5 × 2¹ = 3. The `p` exponent is required, as
it is in C.

A literal that is not exactly a `Float64` is rounded to the nearest one. If
it lies exactly halfway between two, it goes to the one whose last bit is
zero. A literal too large to be a float is a compile error.

The operators are `+ - * /`, [`%`](#the-remainder), the comparisons, and
`==`/`!=`. Arithmetic follows IEEE 754: it never traps, and yields `inf`,
`-inf` or `nan` where the mathematics has no finite answer. `nan` is not
equal to anything, itself included, which makes `x != x` the test for it.

### In a range and in a `match`

`(0.0 ... 1.0).has(x)` asks whether `x` is between the two, and
`match x { ..<0.5 => ..., 0.5 => ..., _ => ... }` takes an arm by it. See
[Range.md](Range.md#floats).

### Constants

`Float64` has constants of its own, reached with `::` by either of its
names: `F64::pi` or `Float64::pi`. `Float32` has the same, as `F32`s.

| Constant        | Is                         | Prints as              |
| --------------- | -------------------------- | ---------------------- |
| `F64::zero`     | zero, with a positive sign | `0.0`                  |
| `F64::nan`      | not a number               | `nan`                  |
| `F64::signalingNaN` | a NaN that signals     | `nan`                  |
| `F64::infinity` | above every number         | `inf`                  |
| `F64::pi`       | π                          | `3.141592653589793`    |
| `F64::greatestFiniteMagnitude` | the last number below infinity | `1.7976931348623157e+308` |
| `F64::leastNormalMagnitude` | the least with a full significand | `2.2250738585072014e-308` |
| `F64::leastNonzeroMagnitude` | the least above zero | `5e-324` |
| `F64::ulpOfOne` | the step from 1 to the next number | `2.220446049250313e-16` |
| `F64::radix`    | the base of the exponent, an `Int64` | `2`          |
| `F64::exponentBitCount` | the bits of the exponent, an `Int64` | `11` |
| `F64::significandBitCount` | and of the significand | `52`            |
| `F64::e`        | e, the base of `ln`        | `2.718281828459045`    |
| `F64::ln2`      | the natural logarithm of 2 | `0.6931471805599453`   |
| `F64::ln10`     | and of 10                  | `2.302585092994046`    |
| `F64::log2e`    | the logarithm of e, base 2 | `1.4426950408889634`   |
| `F64::log10e`   | and base 10                | `0.4342944819032518`   |
| `F64::sqrt2`    | the square root of 2       | `1.4142135623730951`   |
| `F64::sqrt1_2`  | and of one half            | `0.7071067811865476`   |

```typescript
let area(r:F64):F64 { F64::pi * r * r }

let main() {
  say("0: ", area(2.0))
  say("1: ", -F64::infinity)
  say("2: ", F64::nan == F64::nan)
}
```

```text
0: 12.566370614359172
1: -inf
2: false
```

- `pi` and the last seven are the constants of JavaScript's `Math`,
  under its names in lower case, and each is the nearest float to its
  number. The ones from `greatestFiniteMagnitude` to
  `significandBitCount` are named as Swift's `Double` names them; for
  `F32` they are `3.40282347e+38`, `1.17549435e-38`, `1.40129846e-45`,
  `1.1920929e-07`, 2, 8 and 23.
- `nan`, `infinity`, `pi` and the four magnitudes are what the trait
  [`FloatingPoint`](trait.md#the-number-traits) asks of a float type, so
  generic code reaches them as `T::pi`.
- `nan` is a quiet NaN of positive sign, as Swift's is, the same on every
  machine: `F64::nan.toBits().hex` is `+0x7ff8000000000000`. One that
  arithmetic makes, as `0.0 / 0.0`, may have either sign, as the machine
  has it: on x86 it has the minus.
- `signalingNaN` is the NaN that a machine that signals would signal of.
  WebAssembly does not, and arithmetic makes it a quiet one:
  `(F64::signalingNaN + 0.0).isSignalingNaN` is `false`.
- They cannot be assigned to, and an extension of `Float64` cannot
  define one of these names again.
- `-F64::zero` is the negative zero, said outright.

### What kind of number: `x.isNaN`

A float says what kind of number it is, as Swift's `Double` does, with
the same names and no `()`.

```typescript
let main() {
  let x = 0.1
  say("0: ", x.isNormal, " ", x.floatingPointClass)
  say("1: ", x.exponentBitPattern, " ", x.significandBitPattern)
  say("2: ", x.significandWidth, " ", x.binade, " ", x.ulp)
  say("3: ", x.nextUp, " ", x.nextDown)
  say("4: ", (-0.0).nextUp, " ", F64::leastNonzeroMagnitude.isSubnormal)
  say("5: ", F64::nan.isNaN, " ", F64::signalingNaN.isSignalingNaN)
  say("6: ", (-F64::infinity).magnitude, " ", F64::infinity.nextDown)
}
```

```text
0: true positiveNormal
1: 1019 2702159776422298
2: 51 0.0625 1.3877787807814457e-17
3: 0.10000000000000002 0.09999999999999999
4: 5e-324 true
5: true true
6: inf 1.7976931348623157e+308
```

| Property            | Type    | Is                                              |
| ------------------- | ------- | ----------------------------------------------- |
| `x.isZero`          | `Bool`  | whether `x` is `0.0` or `-0.0`                  |
| `x.isFinite`        | `Bool`  | whether it is neither infinite nor a NaN        |
| `x.isInfinite`      | `Bool`  | whether it is `inf` or `-inf`                   |
| `x.isNaN`           | `Bool`  | whether it is not a number: `x != x`            |
| `x.isSignalingNaN`  | `Bool`  | whether it is a NaN that signals                |
| `x.isNormal`        | `Bool`  | whether its significand is full: finite, not zero and not subnormal |
| `x.isSubnormal`     | `Bool`  | whether it is below `leastNormalMagnitude`, and not zero |
| `x.isCanonical`     | `Bool`  | `true`: every float is                          |
| `x.floatingPointClass` | `FloatingPointClassification` | which of `.signalingNaN`, `.quietNaN`, `.negativeInfinity`, `.negativeNormal`, `.negativeSubnormal`, `.negativeZero`, `.positiveZero`, `.positiveSubnormal`, `.positiveNormal` and `.positiveInfinity` it is |
| `x.magnitude`       | as `x`  | `x` without its sign, a NaN's too               |
| `x.exponentBitPattern` | `Int64` | the bits of its exponent, 11, as an integer  |
| `x.significandBitPattern` | `Int64` | the bits of its significand, 52, as an integer |
| `x.significandWidth` | `Int64` | how many bits of the significand come after its first 1 up to its last: 0 for a power of two, -1 for a zero, an infinity or a NaN |
| `x.binade`          | as `x`  | the power of two at or below the magnitude, with the sign: `nan` unless finite |
| `x.ulp`             | as `x`  | the step from the magnitude to the next float above it: `nan` unless finite |
| `x.nextUp`          | as `x`  | the next float above: `-0.0` is `0.0` first, `inf` stays |
| `x.nextDown`        | as `x`  | the next float below, `-(-x).nextUp`            |

- They are of `Float64` and `Float32`. `isZero`, `isFinite`, `isInfinite` and
  `isNaN` are of every [`FloatingPoint`](trait.md#the-number-traits), so a
  generic function of a `T:FloatingPoint` has them, `BigFloat` and `BigRat`
  do, and so does a type of a program's own that implements it, with nothing
  more to write.
- `x.sign`, `x.exponent` and `x.significand` are not Swift's: they are
  integers, as [below](#from-a-sign-an-exponent-and-a-significand).
- With these the hash of a float, which makes every NaN one key, is
  `.isNaN ? Self::nan.toBits() : .toBits()`.

### The remainder

`x % y` is what is left of `x` once `y` is taken from it a whole number
of times, with that number cut toward zero: C's `fmod`, and JavaScript's
`%`.

```typescript
let main() {
  say("0: ", (5.5 % 2.0, -5.5 % 2.0, 5.5 % -2.0))
  say("1: ", (-7 % 3, -7.0 % 3.0))
  say("2: ", (1e300 % 7.0, 0.1 % 0.01))
  say("3: ", (1.0 % 0.0, F64::infinity % 2.0, 2.0 % F64::infinity))
  var angle = 725.0
  angle %= 360.0
  say("4: ", angle)
  let x:F32 = 5.5
  say("5: ", (x % 2.0, x.rem(0.75)))
}
```

```text
0: (1.5, -1.5, 1.5)
1: (-1, -1.0)
2: (1.0, 3.469446951953614e-18)
3: (nan, nan, 2.0)
4: 5.0
5: (1.5, 0.25)
```

- The result has the sign of `x`, as the [`%` of
  integers](Integers.md#arithmetic) has, and is less than `y` in size:
  `-5.5 % 2.0` is -1.5. So `x % 360.0` is not always an angle from 0 up:
  add 360 to a negative one.
- It is exact. Nothing is rounded, however far apart the two are:
  `1e300 % 7.0` is the remainder of that very number. What looks wrong is
  the literal, not the remainder: `0.1 % 0.01` is not 0 because neither
  0.1 nor 0.01 is exactly a float.
- It never traps. It is `nan` if either is, if `x` is an infinity, or if
  `y` is zero; with `y` an infinity it is `x`.
- This is not the remainder of IEEE 754, which takes the nearest whole
  number of times, and may give half of `y`.
- `x.rem(y)` is its function, which every
  [`FloatingPoint`](trait.md) type has, so `a % b` is there for a
  `<F:FloatingPoint>`. A [`Float32`](#float32) has it too.
- `&+`, `&-`, `&*` and `&/` are for integers: a float has nothing to wrap
  around.

### Math

```typescript
let hypot(a:F64, b:F64):F64 { (a * a + b * b).sqrt() }

let main() {
  say("0: ", 2.0.sqrt())
  say("1: ", hypot(3.0, 4.0))
  say("2: ", (-2.5).abs())
  say("3: ", 2.5.ceil())
  say("4: ", 2.5.floor())
  say("5: ", (-2.5).trunc())
  say("6: ", 2.5.round())
  say("7: ", 2.5.roundEven())
  say("8: ", 1.5.min(2.5))
  say("9: ", 1.5.max(2.5))
  say("10: ", 3.0.copysign(-1.0))
  say("11: ", (-1.0).sqrt())
}
```

```text
0: 1.4142135623730951
1: 5.0
2: 2.5
3: 3.0
4: 2.0
5: -2.0
6: 3.0
7: 2.0
8: 1.5
9: 2.5
10: -3.0
11: nan
```

| Function        | Is                                                        |
| --------------- | --------------------------------------------------------- |
| `x.sqrt()`      | the square root; `nan` for a negative `x`                 |
| `x.abs()`       | `x` without its sign                                      |
| `x.ceil()`      | the whole number at or above `x`                          |
| `x.floor()`     | the whole number at or below `x`                          |
| `x.trunc()`     | the whole number toward zero: `x` without its fraction    |
| `x.round()`     | the nearest whole number, a half going away from zero     |
| `x.roundEven()` | the nearest whole number, a half going to the even one    |
| `x.min(y)`      | the lesser of the two                                     |
| `x.max(y)`      | the greater of the two                                    |
| `x.copysign(y)` | `x` with the sign of `y`                                  |

- Each is a float of the same type as `x`: `I64(x.floor())` makes an
  integer of one.
- All are exact, `sqrt` being the nearest float to the true root, as
  IEEE 754 asks. They are the instructions WebAssembly has.
- `min(x, y)` and `max(x, y)` are of anything `Comparable`, and of more than
  two: `max(x, y, z)`, `max(...xs)`. That of no values traps, where
  [`xs.max`](Sequence.md#in-order) is `nil`. Of floats,
  `min` and `max` give `nan` if either is `nan`, and take `-0.0` as less
  than `0.0`.
- A negative literal needs parentheses, since `-2.5.abs()` is
  `-(2.5.abs())`.

### The functions of `Math`

The functions of JavaScript's `Math` are functions of `F64` and `F32`, and
standard functions at the top that take either: `F64::sin(x)` and `sin(x)`
are the same.

```typescript
let main() {
  say("0: ", F64::sin(F64::pi / 6.0))
  say("1: ", cos(F64::pi))
  say("2: ", atan2(1.0, -1.0))
  say("3: ", exp(1.0))
  say("4: ", log(F64::e))
  say("5: ", log10(1000.0))
  say("6: ", pow(2.0, 0.5))
  say("7: ", cbrt(-27.0))
  say("8: ", hypot(3.0, 4.0))
  say("9: ", sign(-0.0))
  say("10: ", abs(-3))
  let x:F32 = 0.5
  say("11: ", asin(x))
}
```

```text
0: 0.49999999999999994
1: -1.0
2: 2.356194490192345
3: 2.718281828459045
4: 1.0
5: 3.0
6: 1.4142135623730951
7: -3.0
8: 5.0
9: -0.0
10: 3
11: 0.5235988
```

| Function                     | Is                                                         |
| ---------------------------- | ---------------------------------------------------------- |
| `sin` `cos` `tan`            | of an angle in radians                                     |
| `asin` `acos` `atan`         | the angle whose sine, cosine or tangent `x` is             |
| `atan2(y, x)`                | the angle from the x axis to the point (x, y), -π to π     |
| `sinh` `cosh` `tanh`         | the hyperbolic functions                                   |
| `asinh` `acosh` `atanh`      | and their inverses                                         |
| `exp(x)` `expm1(x)`          | eˣ, and eˣ - 1                                             |
| `log(x)` `log1p(x)`          | the natural logarithm of `x`, and of 1 + `x`               |
| `log2(x)` `log10(x)`         | the logarithm to base 2 and to base 10                     |
| `pow(x, y)`, `x ** y`        | `x` to the power `y`                                       |
| `sqrt(x)` `cbrt(x)`          | the square root and the cube root                          |
| `hypot(x, y)`                | the square root of x² + y², without overflow on the way    |
| `sign(x)`                    | -1 or 1, or `x` itself if it is a zero or `nan`            |
| `random()`                   | a number from 0 up to but not 1, from the host's random bytes |
| `abs` `ceil` `floor` `trunc` `round` `min` `max` | as the functions [above](#math) |

- Each gives what JavaScript's does, `nan`, the infinities and the zeros
  included, with two differences: `round` takes a half away from zero,
  as `x.round()` does, where `Math.round` takes it up; and `hypot`, `min`
  and `max` take two numbers.
- `sqrt`, `abs`, `ceil`, `floor`, `trunc`, `round`, `min` and `max` are
  the functions of a value above: `sqrt(x)` is `x.sqrt()`, and there is no
  `F64::sqrt(x)`. The rest are functions of the type only, `F64::sin(x)`:
  there is no `x.sin()`.
- `abs` at the top takes any number, integers too.
- `random()` at the top is a Float64, as JavaScript's is; `F32::random()`
  is a Float32. Each takes 64 bits from WASI's `random_get`, which asks the
  host for bytes fit for a key, and makes of them one of the evenly spaced
  numbers its significand can hold: 2⁵³ of them for a Float64, 2²⁴ for a
  Float32. `F64::random(from: a, to: b)` is from `a` up to but not `b`,
  and `using: g` draws on a stream, `Random::stream(seed: n)`, which a
  seed makes the same each time: see [Random.md](Random.md).
- They are fdlibm's, the library behind JavaScript's own, written in tsugi.
  Each is within an ulp of the true value, but for `sinh`, `cosh` and
  `tanh`, which are within two. Arguments are reduced exactly, so
  `sin(1e22)` is right.
- A `Float32` is worked out as a `Float64` and then rounded.
- [`FloatingPoint`](trait.md#the-number-traits) asks for them all, so a
  generic function can call `T::sin(x)`. Those that complex numbers have
  too, `sin`, `exp`, `log`, `pow`, `sqrt` and the other trigonometric and
  hyperbolic functions, it has through
  [`ElementaryFunctions`](trait.md#the-number-traits), which it refines;
  so the same functions at the top take a [complex number](Complex.md):
  `sqrt(-1.0 + 0.0.i)` is `(0.0+1.0.i)`.
- `Math.clz32`, `Math.imul`, `Math.fround` and `Math.f16round` are not
  here.
- A file may declare a `log` of its own and still reach this one as
  [`STD::log`](Toplevel.md#std).

### Identical: `===`

`==` is equality as IEEE 754 has it, where the two zeros are equal and
`nan` equals nothing. `===` asks instead whether two floats are
identical, as JavaScript's `Object.is` does: the same bits, except that
any `nan` is identical to any other. `!==` is its opposite.

```typescript
let main() {
  say("0: ", F64::zero == -F64::zero)
  say("1: ", F64::zero === -F64::zero)
  say("2: ", F64::zero !== -F64::zero)
  say("3: ", F64::nan == F64::nan)
  say("4: ", F64::nan === F64::nan)
}
```

```text
0: true
1: false
2: true
3: false
4: true
```

`===` holds for every type; the [reference](reference.md#expressions) says
what it means for each.

### To other float types, and to complex numbers

```typescript
let main() {
  let x:F32 = 0.1
  say("0: ", x.f64)
  say("1: ", F32::fromF64(0.1))
  say("2: ", 2.0.i)
  say("3: ", 1.5 + 2.0.i)
}
```

```text
0: 0.10000000149011612
1: 0.1
2: (0.0+2.0.i)
3: (1.5+2.0.i)
```

- `x.f64` is a float of either type as a `Float64`, and `T::fromF64(x)` a
  `Float64` rounded to type `T`, as `F64(x)` and `F32(x)` are; a generic
  function of `T:FloatingPoint` reaches its arithmetic through them.
- `y.i` is the [complex number](Complex.md) 0 + yi, so `1.5 + 2.0.i` is
  1.5 + 2i.

## Float32

`Float32`, or `F32`, is the float of 32 bits: 24 of significand where a
`Float64` has 53. A float literal is a `Float32` wherever one is wanted,
and a `Float64` where nothing says.

```typescript
let half(x:F32):F32 { x / 2.0 }

let main() {
  let x:F32 = 0.1
  let y = 0.1
  say("0: ", x)
  say("1: ", y)
  say("2: ", 2.0 * x + 1.5)
  say("3: ", half(3.0))
  say("4: ", F64(x))
  say("5: ", F32(y) == x)
  say("6: ", x.hex)
}
```

```text
0: 0.1
1: 0.1
2: 1.7
3: 1.5
4: 0.10000000149011612
5: true
6: +0x1.99999ap-4
```

- What is wanted comes from a declared type (`let x:F32 = 0.1`), a
  parameter, a field, a function's result, or the other operand of an
  operator, on either side: `2.0 * x`. With nothing to go on, as in
  `let y = 0.1`, the literal is a `Float64`.
- A literal is rounded once, from what was written to the nearest
  `Float32`, a tie going to the even one. One too large for a `Float32`,
  such as `1e39`, is an error where a `Float32` is wanted.
- The two floats do not mix any more than a float and an integer do:
  `x + y` above is an error. `F32(y)` is the nearest `Float32` to a
  `Float64`, and `inf` if it is too large; `F64(x)` is the same number
  exactly. `F32(n)` and `I64(x)` convert to and from `Int64` as they do
  for a `Float64`.
- `say(x)` writes the fewest significant digits that read back as the
  same `Float32` with `F32(text)`, nine at most: `F32(0.1)` is `0.1`,
  though it is the `Float64` 0.100000001490116119384765625.
- `F32(text)` reads as `F64(text)` does, and rounds once, to a `Float32`; and
  so does `F32::parse(text)`, as `F64::parse(text)`.
- `x.hex` is the hex float text of the number, the same as that of
  `F64(x)`. `x.toBits()` is its 32 bits as an integer from 0 to 2³² - 1.
- `F32(sign: s, exponent: e, significand: m)`, `x.sign`, `x.exponent`
  and `x.significand` are as for a `Float64`, except that an infinity's
  exponent is 128, one more than any a `Float32` has.
- `x.isNaN` and the rest of [what kind of number](#what-kind-of-number-xisnan)
  it is are as for a `Float64`, of 8 bits of exponent and 23 of
  significand.
- `F32::zero`, `F32::nan`, `F32::infinity`, `F32::pi` and the rest are
  each the nearest `Float32` to the number: `F32::pi` is `3.14159274`.
- `x.sqrt()`, `x.abs()` and the other [math functions](#math) are there
  for a `Float32`, and give one.
- `==`, `<` and the others, `===`, `say`, arrays, structs and tuples all
  take a `Float32` as they take a `Float64`, and so does `%`.

For more bits than 53 there is the module [`bignum`](../modules/bignum.md),
whose `BigFloat` has as many as you say and every function that a `Float64`
has; and for none lost at all [`rational`](../modules/rational.md), whose
`BigRat` is an exact fraction.

## Floats and integers do not mix

```ts
say(1 + 2.0)   // error: operand of `+` must be Int64, found Float64;
               // write `1.0`
```

Nothing converts a number behind your back. Convert explicitly, by writing
the type you want as if it were a function:

```typescript
let main() {
  let n = 7
  let x = F64(n) / 2.0
  say("0: ", x)
  say("1: ", I64(x))
  say("2: ", I64(-3.99))
  say("3: ", Float64(9007199254740993))
}
```

```text
0: 3.5
1: 3
2: -3
3: 9007199254740992.0
```

- `F64(n)` gives the float nearest to the integer `n`. Integers beyond 2⁵³
  are not all floats, as the last line shows.
- `I64(x)` drops the fraction, rounding toward zero. It traps if `x` is
  `nan`, or too large or too small for an `Int64`.

### From a sign, an exponent and a significand

`F64(sign: s, exponent: e, significand: m)` makes the float
`s * m * 2^e` out of three integers, much as Swift's
`init(sign:exponent:significand:)` does.

```typescript
let main() {
  say("0: ", F64(sign: 1, exponent: -1, significand: 3))
  say("1: ", F64(sign: -1, exponent: 2, significand: 5))
  say("2: ", F64(sign: 1, exponent: 1024, significand: 1))
  say("3: ", F64(sign: 0, exponent: 0, significand: 1))
  say("4: ", F64(sign: 1, exponent: 0, significand: 9007199254740993))
}
```

```text
0: 1.5
1: -20.0
2: inf
3: nan
4: 9007199254740992.0
```

- `sign` is `1` or `-1`, and `0` makes `nan`, whatever the rest. Of any
  other number only its sign counts.
- The result is the nearest float, a tie going to the even one, as the
  last line shows. One too large is `inf`, or `-inf` with a sign of `-1`;
  one too small is zero, which keeps its sign.
- A negative `significand` turns the sign around.
- The three are given by name in any order, or by position as
  `F64(1, -1, 3)`, and are worked out in the order above either way.

`x.sign`, `x.exponent` and `x.significand`, with no `()`, take a float
apart again. Many triples make the same float; these are the one whose
significand is odd, so as small as can be.

```typescript
let main() {
  let x = 0.1
  say("0: ", x.sign)
  say("1: ", x.exponent)
  say("2: ", x.significand)
  say(
    "3: ",
    F64(sign: x.sign, exponent: x.exponent, significand: x.significand) == x,
  )
  say("4: ", F64("-inf").sign)
  say("5: ", F64("nan").sign)
}
```

```text
0: 1
1: -55
2: 3602879701896397
3: true
4: -1
5: 0
```

| `x`             | `.sign` | `.exponent` | `.significand` |
| --------------- | ------- | ----------- | -------------- |
| `1.5`           | 1       | -1          | 3              |
| `-20.0`         | -1      | 2           | 5              |
| `0.0`, `-0.0`   | 1, -1   | 0           | 0              |
| `inf`, `-inf`   | 1, -1   | 1024        | 1              |
| `nan`           | 0       | 0           | 0              |

The constructor makes `x` of its three parts again, zero with its sign
and `nan` included. They cannot be assigned to.

## Floats as text

A float has two written forms: decimal, which is what `print` and
`x.toText()` give, and hexadecimal, which is what `x.hex` gives. Both are a
[`Text`](Text.md); `F64(text)` reads either back, and
[`F64::parse(text)`](#or-nil-f64parsetext) says whether the text is one.

```typescript
let main() {
  let x = 0.1
  say("0: ", x)
  say("1: ", x.hex)
  say("2: ", F64("0.1") == x)
  say("3: ", F64("0.10000000000000001") == x)
  say("4: ", F64(x.hex.bytes) == x)
}
```

```text
0: 0.1
1: +0x1.999999999999ap-4
2: true
3: true
4: true
```

### Decimal: `say(x)`

`print` writes the fewest significant digits that read back as the very
same float, as JavaScript, Swift and Python do, laid out as C's
`printf('%.17g', x)` lays out its seventeen.

- The digits are as few as can be: `0.1` is written `0.1`, though the
  float is not exactly one tenth, for no other float is nearer to `0.1`.
  Where more than one text of that many digits reads back, the one
  nearest the float is written. Seventeen always do, so none is longer.
- If the decimal exponent is from -4 to 16 the number is written plainly;
  otherwise it is written with `e`, a signed exponent of at least two digits.
- A number written plainly always has a point, with `.0` where it has no
  fraction: `1.0` is written `1.0`, and only an integer `1`. One with an
  exponent has none to add, `1e+17`, nor has a hex float, `+0x1p0`.
- A minus sign for negative numbers, including negative zero; no plus sign.

| Value                  | Printed                   |
| ---------------------- | ------------------------- |
| `1.0`                  | `1.0`                     |
| `0.1`                  | `0.1`                     |
| `0.1 + 0.2`            | `0.30000000000000004`     |
| `100000.0`             | `100000.0`                |
| `1e16`                 | `10000000000000000.0`     |
| `1e17`                 | `1e+17`                   |
| `0.0001`               | `0.0001`                  |
| `0.00001`              | `1e-05`                   |
| `1e23`                 | `1e+23`                   |
| `-0.0`                 | `-0.0`                    |
| the largest float      | `1.7976931348623157e+308` |
| the smallest above 0   | `5e-324`                  |
| `1.0 / 0.0`            | `inf`                     |
| `-1.0 / 0.0`           | `-inf`                    |
| `0.0 / 0.0`            | `nan`                     |

`0.1 + 0.2` is not the float nearest to 0.3, which is written `0.3`, so it
needs seventeen digits to tell the two apart. The exact value of a float,
all its digits, is in `x.hex`, below.

### Hexadecimal: `x.hex`

`x.hex` is a `Text` holding the float as a hex float. Nothing is rounded;
the digits are the bits.

- The value always has a sign, `+` or `-`.
- Then `0x1.` and the fraction in up to 13 hex digits, trailing zeros
  dropped, and the point dropped with them if none remain. Zero and the
  subnormal numbers start with `0x0` instead of `0x1`.
- Then `p` and the power of two in decimal. The exponent has a sign too,
  unless it is zero, which is written just `p0`.

| Value                  | `.hex`                        |
| ---------------------- | ----------------------------- |
| `1.0`                  | `+0x1p0`                      |
| `-1.0`                 | `-0x1p0`                      |
| `3.0`                  | `+0x1.8p+1`                   |
| `0.1`                  | `+0x1.999999999999ap-4`       |
| `-0.125`               | `-0x1p-3`                     |
| `0.0`                  | `+0x0p0`                      |
| `-0.0`                 | `-0x0p0`                      |
| the largest float      | `+0x1.fffffffffffffp+1023`    |
| the smallest above 0   | `+0x0.0000000000001p-1022`    |
| `1.0 / 0.0`            | `+inf`                        |
| `-1.0 / 0.0`           | `-inf`                        |
| `0.0 / 0.0`            | `nan`                         |

`.hex` binds tighter than a minus sign, so write `(-1.0).hex`, not
`-1.0.hex`.

### Choosing the form: `x.toText(...)`

`x.hex` is short for `x.toText(radix: 16, sign: true, prefix: true,
expsign: true)`, and `x.toText()` with no arguments is the decimal form.
Each argument can be left out: `radix:` is 10 unless it is given, and
the others `false`. They come in any order:

| Argument         | Does                                                   |
| ---------------- | ------------------------------------------------------ |
| `radix: 10`      | decimal, as `say` writes it; or `16`, a hex float      |
| `sign: true`     | a `+` before a number that is not negative, nor `nan`  |
| `prefix: true`   | `0x` before the hex digits                             |
| `expsign: true`  | a `+` before a positive exponent of a hex float        |

```typescript
let main() {
  let x = 42.195
  say("0: ", x.toText())
  say("1: ", x.toText(sign: true))
  say("2: ", x.hex)
  say("3: ", x.toText(radix: 16))
  say("4: ", x.toText(radix: 16, prefix: true))
  say("5: ", (-0.0).hex)
}
```

```text
0: 42.195
1: +42.195
2: +0x1.518f5c28f5c29p+5
3: 1.518f5c28f5c29p5
4: 0x1.518f5c28f5c29p5
5: -0x0p0
```

- A radix other than 10 or 16 traps. Floats have no `.oct` or `.bin`.
- A minus sign is always written: `sign:` adds only the `+`.
- A `Float32` takes the same arguments, with the fewest digits that read
  back as the `Float32` in decimal.

`x.toBits()` is the same 64 bits as an `Int64`: `(1.0).toBits()` is
`4607182418800017408`, which is `0x3ff0000000000000`. As the 8 bytes that a file
has of it they are `x.toBytes()`, and `F64(bytes: b, at: i)` reads one:
see [Bytes.md](Bytes.md#numbers).

### So many decimals: `x.toText(decimals: n)`

`x.toText(decimals: n)` has `n` digits after the point, the zeros at its end
too, as prices and the columns of a table want it. `sign: true` writes a `+`
here as well, and the two come in either order.

```typescript
let main() {
  say("0: ", 3.0.toText(decimals: 2), " ", 3.14159.toText(decimals: 2))
  say("1: ", 2.5.toText(decimals: 0), " ", (-2.5).toText(decimals: 0))
  say("2: ", 1.5.toText(decimals: 1, sign: true))
  say("3: ", 1.005.toText(decimals: 2), " ", 1.005.toText(decimals: 20))
  say("4: ", 1e22.toText(decimals: 0), " ", (-0.001).toText(decimals: 2))
}
```

```text
0: 3.00 3.14
1: 3 -3
2: +1.5
3: 1.00 1.00499999999999989342
4: 10000000000000000000000 -0.00
```

- The last digit is rounded, from the number as it is exactly, and a half goes
  away from zero, as with `x.round()`. `1.005` has no `Float64`: the nearest is
  a little less, so that it becomes `1.00`. A
  [`BigRat`](../modules/rational.md#as-text) holds it exactly.
- It never has an exponent, however great the number is.
- The sign stays where only zeros are left of the number. `nan` and `inf` are
  written as ever.
- `n` less than 0 traps.

### `nan`

A NaN is written `nan` in both forms, never with a sign, whatever its bits.

### Reading: `F64(text)`

`F64(text)` reads a number from a `Text` or `Bytes` the way C's `strtod`
does, and `F32(text)` reads a `Float32`. It accepts, in order:

1. any amount of white space (space, tab, newline and the like);
2. an optional `+` or `-`;
3. one of
   - decimal digits with an optional point, and an optional exponent `e` or
     `E` with an optional sign: `42`, `1.5`, `.5`, `5.`, `1e-3`;
   - `0x` or `0X`, hex digits with an optional point, and an optional
     exponent `p` or `P`: `0x1.8p1`, `0xA.8`, `0x.1p4`;
   - `inf` or `infinity`, in any mix of upper and lower case;
   - `nan`, in any mix of case.

It reads the longest number it can and **ignores whatever follows**, so
`"3.25 metres"` reads as 3.25, and `"1e"` as 1.

The result is the float nearest to the number written, a tie going to the one
whose last bit is zero. This holds for any number of digits; nothing is
approximated. A number too large reads as `inf`, and one too small as zero.

When the text does not start with a number at all, the result is `nan`. This
is the one place `F64` differs from `strtod`, which returns 0 and reports the
failure separately.

```typescript
let main() {
  say("0: ", F64("  42"))
  say("1: ", F64("3.25 metres"))
  say("2: ", F64("-1e-3"))
  say("3: ", F64("0x1.8p1"))
  say("4: ", F64("-Infinity"))
  say("5: ", F64("9007199254740993"))
  say("6: ", F64("1e400"))
  say("7: ", F64("metres"))
}
```

```text
0: 42.0
1: 3.25
2: -0.001
3: 3.0
4: -inf
5: 9007199254740992.0
6: inf
7: nan
```

Because both written forms identify one float and reading is exact, a float
survives the trip to text and back unchanged, through either form:
`F64(x.toText())` and `F64(x.hex)` are `x`, and so it is with `F32` of a
`Float32`. [Every number type](Integers.md#to-and-from-other-types) is made
of its text so.

### Or `nil`: `F64::parse(text)`

`F64::parse(text)` is an `F64?`: the number that all of a `Text` or `Bytes` is,
or `nil` if it is none. It is what to ask of text that somebody typed.

```typescript
let main() {
  say("0: ", F64::parse("3.25"))
  say("1: ", F64::parse("3.25 metres"), " ", F64::parse(" 3.25"))
  say("2: ", F64::parse("metres") ?? 0.0)
  say("3: ", F64::parse("1e400"), " ", F64::parse("nan"))
  if let x = F32::parse("0x1.8p1") { say("4: ", x * 2.0) }
}
```

```text
0: some(3.25)
1: nil nil
2: 0.0
3: some(inf) some(nan)
4: 6.0
```

- It reads what `F64(text)` reads, but for the white space before it, and
  nothing may follow: `"1e"`, `"1_000"` and `""` are `nil`.
- `inf` and `nan` are numbers it reads, and one too large is `inf`. Where only a
  finite one will do, ask that too: `if let x = F64::parse(s), x.isFinite`.
