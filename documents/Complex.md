# Complex numbers

`Complex<F>` is a complex number whose parts are floats, `F64` or `F32`:
C11's `double complex` and `float complex`. `GaussianInt<I>` is one whose
parts are integers of any type. Both are structs of core, with `.real`
and `.imag` fields, and the arithmetic operators work on them.

```typescript
let main() {
  let z = 1.0 + 2.0.i
  say("0: ", z)
  say("1: ", z * z)
  say("2: ", z / 2.0)
  say("3: ", sqrt(-4.0 + 0.0.i))
  say("4: ", exp(F64::pi.i))
  let g = 3 + 4.i
  say("5: ", g * g)
  say("6: ", g.norm)
}
```

```text
0: (1.0+2.0.i)
1: (-3.0+4.0.i)
2: (0.5+1.0.i)
3: (0.0+2.0.i)
4: (-1.0+1.2246467991473532e-16.i)
5: (-7+24.i)
6: 25
```

## Complex

### Making one

```typescript
let main() {
  say("0: ", Complex(real: 1.0, imag: -2.0))
  say("1: ", 2.0.i)
  say("2: ", 1.0 + 2.0.i)
  say("3: ", Complex(abs: 2.0, arg: F64::pi / 2.0))
  say("4: ", Complex<F64>::origin)
  let f:Complex<F32> = Complex(real: 0.5, imag: 0.25)
  say("5: ", f)
  say("6: ", F32(1.5).i)
}
```

```text
0: (1.0-2.0.i)
1: (0.0+2.0.i)
2: (1.0+2.0.i)
3: (1.2246467991473532e-16+2.0.i)
4: (0.0+0.0.i)
5: (0.5+0.25.i)
6: (0.0+1.5.i)
```

- `Complex(real: x, imag: y)` is x + yi. The parts' type is the number's:
  two `F64`s make a `Complex<F64>`.
- `y.i` is yi, of any float `y`, so `1.0 + 2.0.i` is 1 + 2i. Every
  [`FloatingPoint`](trait.md#the-number-traits) has it, and so do
  [`BigRat`](../modules/rational.md), [`BigFloat`](../modules/bignum.md) and
  the `T` of a function of `T:FloatingPoint`.
- `Complex(abs: r, arg: t)` is r(cos t + i sin t), the number at distance
  `r` from zero and angle `t` from the positive real axis. It is
  `Complex::fromAbs(r, arg: t)`, as [struct.md](struct.md#making-one) has
  it.
- `Complex<F>::origin` is 0 + 0i. `Complex(x)` of a number that is not complex
  is x + 0i. Its parts are what is written, `Complex<F32>(x)`, or wanted; or
  else of the type of `x`, and `Float64`s where `x` is an integer. Of an `x` that
  is of the parts' type already it is `Complex::fromReal(x)`.
- `Complex<F32>(z)` of a complex number is one with parts of that type, each
  converted as `F32(x)` does. So it is of a `GaussianInt`: `Complex(1 + 2.i)` is
  `1.0 + 2.0.i`; and `GaussianInt(z)` leaves the fractions of the parts out.
- A float written out where a complex number is wanted is x + 0i:
  `let z:Complex<F64> = 1.5`, an argument, an item of a
  `[Complex<F32>]`, where it is a `Float32`. It is made by
  `Complex::fromFloatLiteral`, [as any type's literal
  is](literals.md#a-type-made-of-what-is-written-out). An integer is
  not a float here either: `let z:Complex<F64> = 1` is an error.
- `Type<A>::name` says which `Complex` is meant where nothing else does:
  `Complex<F32>::origin`, `Complex<F64>::sin(z)`.

### Arithmetic

```typescript
let main() {
  let z = 1.0 + 2.0.i
  let w = 3.0 - 1.0.i
  say("0: ", z + w)
  say("1: ", z - w)
  say("2: ", z * w)
  say("3: ", z / w)
  say("4: ", -z)
  say("5: ", 1.0 / z)
  var v = z
  v *= 2.0.i
  say("6: ", v)
  say("7: ", z == Complex(real: 1.0, imag: 2.0))
  say("8: ", z - 2.0.i == 1.0 + 0.0.i)
}
```

```text
0: (4.0+1.0.i)
1: (-2.0+3.0.i)
2: (5.0+5.0.i)
3: (0.1+0.7.i)
4: (-1.0-2.0.i)
5: (0.2-0.4.i)
6: (-4.0+2.0.i)
7: true
8: true
```

- `+`, `-`, `*`, `/` and unary `-` and `+` are the functions `plus`,
  `minus`, `times`, `div`, `unaryMinus` and `unaryPlus`, as on any type
  that has them; see [operators.md](operators.md#arithmetic).
- A complex number is [`Arithmetic`](trait.md#the-number-traits), the
  trait of what `+`, `-`, `*` and `/` work on, as every number is: a
  function of `T:Arithmetic` takes either. It is not `Numeric`, which
  asks for an `abs` of the type itself, and `z.abs` is a float.
- A float beside a complex number, on either side, is taken as one:
  `1.0 / z` is `Complex::fromReal(1.0) / z`. It must be of the parts'
  type. A `BigRat` beside a `Complex<BigRat>` is taken so too.
- `z + w`, `z - w`, `-z` and `z == w` are those of the parts. `*`, `/` and the
  functions work in `Float64` and round to the parts' type. Those of a
  `Complex<BigRat>` or `Complex<BigFloat>` have all the bits of their parts, and
  take a `precision`: [`BigComplex`](../modules/bignum.md#complex-numbers).
- `==` is equal parts, so a number with a `nan` part equals nothing.
  There is no `<`. A `GaussianInt` is `Hashable`, and a `Complex` is not,
  as the floats are not. A float of the parts' type beside `==`, `!=` or
  `**` is made one, as it is beside `+`, written out or in a variable:
  `z == 0.0` asks whether `z` is on the origin, and `x == z`, `z ** x`
  and `x ** z` take `x` as x + 0i.
- Infinities and zeros are as C11's Annex G has them: a product with an
  infinite factor is infinite even where its parts would come out `nan`,
  and a nonzero number over zero is infinite.

```typescript
let main() {
  let inf = 1.0 / 0.0
  let nan = 0.0 / 0.0
  say("0: ", Complex(real: inf, imag: nan) * 2.0)
  say("1: ", (1.0 + 1.0.i) / 0.0)
  say("2: ", 1.0 / Complex(real: inf, imag: nan))
}
```

```text
0: (inf+nan.i)
1: (inf+inf.i)
2: (0.0+0.0.i)
```

### Parts

```typescript
let main() {
  var z = 3.0 + 4.0.i
  say("0: ", z.real)
  say("1: ", z.imag)
  say("2: ", z.abs)
  say("3: ", z.arg)
  z.abs = 10.0
  say("4: ", z)
  z.arg = 0.0
  say("5: ", z)
  z.imag = -1.0
  say("6: ", z)
}
```

```text
0: 3.0
1: 4.0
2: 5.0
3: 0.9272952180016122
4: (6.000000000000001+7.999999999999999.i)
5: (10.0+0.0.i)
6: (10.0-1.0.i)
```

- `z.abs` is |z|, C11's `cabs`, and `z.arg` the angle from the positive
  real axis, -π to π, C11's `carg`.
- Each can be assigned, which keeps the other: setting `z.abs` scales the
  number, and setting `z.arg` turns it.

### As text

```typescript
let main() {
  say("0: ", 1.0 + 2.0.i)
  say("1: ", 1.0 - 2.0.i)
  say("2: ", Complex(real: 1e17, imag: 0.0 / 0.0))
  say("3: ", Complex(real: -0.0, imag: -0.0))
  say("4: ", (1.0 + 2.0.i).hex)
  say("5: ", (1.0 - 2.0.i).hex)
  let f:Complex<F32> = Complex(real: 0.1, imag: 0.0)
  say("6: ", f)
  let z = 1.5 - 2.5e-3.i
  say("7: ", Complex(z.toText()) == z)
  say("8: ", Complex(z.hex) == z)
  let g:Complex<F32> = Complex(f.toText())
  say("9: ", g == f)
  say("10: ", Complex("1.0+2.0.i"))
}
```

```text
0: (1.0+2.0.i)
1: (1.0-2.0.i)
2: (1e+17+nan.i)
3: (-0.0-0.0.i)
4: (+0x1p0+0x1p+1.i)
5: (+0x1p0-0x1p+1.i)
6: (0.1+0.0.i)
7: true
8: true
9: true
10: (nan+nan.i)
```

- `z.toText()`, which `say` writes, is `(x+y.i)`: the parts as
  [floats](FloatingPoint.md#decimal-sayx) write themselves, each with a
  point unless it has an exponent or is `inf` or `nan`, and a `-` in
  place of the `+` when the imaginary part is negative. It reads as tsugi
  would write the number.
- `z.hex` is `(x.hex` and `y.hex.i)`, the parts in
  [hex](FloatingPoint.md#hexadecimal-xhex), each with its sign.
- `Complex(text)` is the number that the text is, a `Text` or `Bytes`
  written as either of those: `Complex(z.toText())` and `Complex(z.hex)`
  are `z`. The parts are `F32` where a `Complex<F32>` is wanted, as in
  `let g:Complex<F32> = Complex(text)`, and `F64` otherwise. Each part is
  read [as a float is](FloatingPoint.md#reading-f64text), but must be
  all of its place; text not written `(x+y.i)` reads as `nan` in both
  parts, as text that is no number is a `nan` float.
- Parts of another type are read as that type reads its own:
  `Complex<BigFloat>(text)` as [`BigFloat(text)`](../modules/bignum.md#making-one)
  does, and `Complex<BigRat>(text)` fractions too, `((1n/3n)+(2n/3n).i)`. It is
  an error where the type has no `fromText`.

### Functions

C11's functions of `<complex.h>` are functions of the type, and
standard functions at the top for floats and complex numbers alike:
`Complex<F64>::sin(z)`, `Complex::sin(z)` and `sin(z)` are the same.

```typescript
let main() {
  let z = 1.0 + 2.0.i
  say("0: ", exp(z))
  say("1: ", log(z))
  say("2: ", z.sqrt())
  say("3: ", pow(z, 2.0 + 0.0.i))
  say("4: ", sin(z))
  say("5: ", Complex<F64>::atanh(z))
  say("6: ", conj(z))
  say("7: ", proj(Complex(real: 1.0, imag: -1.0 / 0.0)))
}
```

```text
0: (-1.1312043837568135+2.4717266720048188.i)
1: (0.8047189562170503+1.1071487177940904.i)
2: (1.272019649514069+0.7861513777574233.i)
3: (-3.0+4.000000000000002.i)
4: (3.165778513216168+1.9596010414216063.i)
5: (0.1732867951399863+1.1780972450961724.i)
6: (1.0-2.0.i)
7: (inf-0.0.i)
```

| C11               | tsugi                                   | Is                                  |
| ----------------- | --------------------------------------- | ----------------------------------- |
| `CMPLX(x, y)`     | `Complex(real: x, imag: y)`, `x + y.i`  | x + yi                              |
| `creal` `cimag`   | `z.real` `z.imag`                       | the parts                           |
| `cabs` `carg`     | `z.abs` `z.arg`                         | the distance from 0 and the angle   |
| `conj`            | `conj(z)`, `Complex::conj(z)`           | x - yi                              |
| `cproj`           | `proj(z)`, `Complex::proj(z)`           | every infinity as `inf` ± 0i        |
| `cexp` `clog`     | `exp(z)` `log(z)`                       | eᶻ, and the logarithm, its imaginary part from -π to π |
| `cpow`            | `pow(z, w)`, `z ** w`                   | e^(w log z); z⁰ is 1; `w` complex too |
| `csqrt`           | `z.sqrt()`, `sqrt(z)`                   | the root with a real part not negative |
| `csin` `ccos` `ctan` | `sin(z)` `cos(z)` `tan(z)`           |                                     |
| `casin` `cacos` `catan` | `asin(z)` `acos(z)` `atan(z)`     |                                     |
| `csinh` `ccosh` `ctanh` | `sinh(z)` `cosh(z)` `tanh(z)`     |                                     |
| `casinh` `cacosh` `catanh` | `asinh(z)` `acosh(z)` `atanh(z)` |                                   |

- Each is worked out in Float64 and rounded once to the parts' type. They
  are within a few ulps of the true value, and keep the special values of
  C11's Annex G: the infinities, the `nan`s, and the sign of a zero on a
  branch cut. Where Annex G leaves the sign of a zero open, the zero is
  positive, so that the answer is the same on every machine: the sign of
  a `nan` is the machine's, `-` on x86 and `+` on ARM.

```typescript
let main() {
  say("0: ", sqrt(-4.0 + 0.0.i))
  say("1: ", sqrt(conj(-4.0 + 0.0.i)))
  say("2: ", log(0.0.i))
  say("3: ", atanh(1.0 + 0.0.i))
  say("4: ", exp(Complex(real: -1.0 / 0.0, imag: 1.0)))
}
```

```text
0: (0.0+2.0.i)
1: (0.0-2.0.i)
2: (-inf+0.0.i)
3: (inf+0.0.i)
4: (0.0+0.0.i)
```

- `sqrt`, `exp` and the others at the top are those of
  [`ElementaryFunctions`](trait.md#the-number-traits), the trait that
  floats and complex numbers both implement. A generic function of it
  takes either.

```typescript
let fourthRoot<Z:ElementaryFunctions>(x:Z):Z { x.sqrt().sqrt() }

let main() {
  say("0: ", fourthRoot(16.0))
  say("1: ", fourthRoot(-16.0 + 0.0.i))
}
```

```text
0: 2.0
1: (1.4142135623730951+1.414213562373095.i)
```

So does a generic function of `Arithmetic`, which has the operators:

```typescript
let mean<T:Arithmetic>(xs:[T], zero:T, count:T):T {
  var sum = zero
  for x in xs { sum = sum + x }
  sum / count
}

let main() {
  say("0: ", mean([1, 2, 6], 0, 3))
  say("1: ", mean([1.0, 2.5], 0.0, 2.0))
  say("2: ", mean([1.0 + 1.0.i, 3.0 - 5.0.i], 0.0 + 0.0.i, 2.0 + 0.0.i))
}
```

```text
0: 3
1: 1.75
2: (2.0-2.0.i)
```

## Gaussian integers

```typescript
let main() {
  let z = 3 + 4.i
  say("0: ", z)
  say("1: ", z * (1 - 2.i))
  say("2: ", z / (1 + 2.i))
  say("3: ", z % (1 + 2.i))
  say("4: ", z.norm)
  say("5: ", GaussianInt::conj(z))
  say("6: ", z.hex)
  say("7: ", I8(100).i &* I8(2))
  say("8: ", GaussianInt(real: U8(1), imag: U8(0)).hex)
  say("9: ", GaussianInt<I64>::origin)
}
```

```text
0: (3+4.i)
1: (11-2.i)
2: (2+0.i)
3: (1+0.i)
4: 25
5: (3-4.i)
6: (+0x3+0x4.i)
7: (0-56.i)
8: (+0x1+0x0.i)
9: (0+0.i)
```

- `GaussianInt(real: a, imag: b)` is a + bi, and `b.i` is bi, of any
  integer type: `2.i` is a `GaussianInt<I64>`. An integer beside one is
  taken as one in arithmetic. An integer written out is one by `==` as
  well, and wherever one is wanted: `g == 3`,
  `let g:GaussianInt<I64> = 3`.
- `+`, `-`, `*`, unary `-` and `+` and `==` are as on Complex, and trap
  where a part does not fit, as the parts' type does: `I8(100).i * I8(2)`
  traps. `&+`, `&-` and `&*` [wrap around](Integers.md#overflow) instead.
- `z / w` is the Gaussian integer nearest the exact quotient, each part's
  half going up, and `z % w` is `z - w * (z / w)`, which is always less
  in norm than `w`: Euclid's algorithm works on Gaussian integers as on
  integers. Either traps when `w` is zero.
- `z.norm` is a² + b², of the parts' type. `GaussianInt::conj(z)` is
  a - bi.
- `z.toText()` is `(a+b.i)`, and `(a-b.i)` when b is negative. `z.hex`
  writes each part in hex with its sign, a `+` even for a part that
  [`x.hex`](Integers.md#in-other-bases) writes without one.
- `GaussianInt(text)` is the number that either of those is, a `Text` or
  `Bytes`: `GaussianInt(z.toText())` is `z`. The parts are of the type that
  is wanted, as in `let g:GaussianInt<U8> = GaussianInt(text)`, and
  `Int64` otherwise, each read [as `I64(text)` reads
  one](Integers.md#to-and-from-other-types). Text not written so, or
  with a part that is no integer of the type, traps.
