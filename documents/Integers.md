# Integers

`Int64`, or `I64`, is a signed integer of 64 bits: every whole number from
-2⁶³ to 2⁶³ - 1. It is the integer that a literal is when nothing says
otherwise, and the one that counts and indexes. The [others](#other-sizes)
are `I8`, `I16`, `I32`, and `U8`, `U16`, `U32` and `U64` without a sign.

`I64` and `Int64` are one type under two names, and can be mixed freely.
The compiler's messages use the long one. There is no `Int`; a size is
always stated. An integer with no size at all is a
[`BigInt`](BigInt.md), written `42n`.

## Arithmetic

```typescript
let main() {
  say("0: ", 7 / 2)
  say("1: ", -7 / 2)
  say("2: ", 7 % 2)
  say("3: ", -7 % 2)
  say("4: ", 0xff)
  say("5: ", 0o377)
  say("6: ", 0b1111_1111)
  say("7: ", 9223372036854775807 &+ 1)
}
```

```text
0: 3
1: -3
2: 1
3: -1
4: 255
5: 255
6: 255
7: -9223372036854775808
```

- Literals are decimal or, after `0x`, `0o` or `0b`, hexadecimal, octal
  or binary, and a `_` between two digits groups them: `1_000_000`,
  `0xff_ff`, `0b1111_1111`.
- Division drops the fraction, rounding toward zero. The remainder `%` has
  the sign of the left operand.
- A sum, difference or product that does not fit traps, as in Swift:
  `9223372036854775807 + 1` stops the program. `&+`, `&-`, `&*` and `&/`
  wrap around instead, as the last line shows; see
  [Overflow](#overflow). Dividing by zero traps.
- `&`, `|` and `~` work on the 64 bits: between two integers `~` is the
  exclusive or, and before one it flips every bit. `<<` and `>>` shift them.
  `>>` keeps the sign: `-1024 >> 3` is `-128`. A shift of 64 or more
  leaves 0, or -1 for a negative number shifted right, and a negative
  amount shifts the other way: Swift's smart shifts. `&<<` and `&>>`
  shift by the amount modulo 64. An integer of another type is shifted by an
  `Int64` too, and stays of its type.
- The smallest integer is written `-9223372036854775808`, though
  `9223372036854775808` alone is too large. It is `I64::min` too.

## Bits

```typescript
let main() {
  say("0: ", 0xf0 & 0x3c)
  say("1: ", 0xf0 | 0x0f)
  say("2: ", 0xff ~ 0x0f)
  say("3: ", ~0)
  say("4: ", 1 << 10)
  say("5: ", -1024 >> 3)
  let x = 6
  say("6: ", x & 1 == 0)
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
```

- The bitwise operators bind as they do in Swift, not as in C: `x & 1 == 0`
  is `(x & 1) == 0`.
- `>>` fills with the sign bit. There is no shift that fills with zeros.
- A number written out is of the type of what is beside it, on either side:
  `1 | u` and `u | 1 << 3` of a `U8` are a `U8`. So is `u | 1 << n`, though
  `n` is an `Int64`: `flags |= 1 << n` sets a bit of a `U32`, and
  `flags &= ~(1 << n)` clears it.
- `1 << 64` is 0 and `1 << -1` is `1 >> 1`, 0; `1 &<< 65` is 2.

### One by one

`n.bits` is the bits of `n` as [Bools](Bool.md#a-bit), the lowest first:
`n.bits[i]` is the one worth 2^i.

```typescript
let main() {
  var n = 5
  say("0: ", (n.bits[0], n.bits[1], n.bits[2], n.bits.count))
  n.bits[1] = true
  say("1: ", n)
  n.bits[0] = 0
  n.bits[3].flip()
  say("2: ", n)
  var flags:U8 = 0
  flags.bits[7] = 1
  say("3: ", (flags, flags.bits))
  var ones = 0
  for bit in flags.bits { ones += I64(bit) }
  say("4: ", (ones, flags.bits.map({ I64($0) })))
  var masks = [1, 2]
  masks[1].bits[0].flip()
  say("5: ", masks)
  var view = n.bits
  view[0] = true
  say("6: ", (view.of, n))
  n.bits = view
  say("7: ", n)
}
```

```text
0: (true, false, true, 64)
1: 7
2: 14
3: (128, [false, false, false, false, false, false, false, true])
4: (1, [0, 0, 0, 0, 0, 0, 0, 1])
5: [1, 3]
6: (15, 14)
7: 15
```

- `n.bits[i]` reads a bit, `n.bits[i] = true` sets it in `n`, `= false`
  clears it, and `n.bits[i].flip()` turns it over. `n` is a `var` then, or
  an element or a field of one. `0` and `1` are the two Bools here as
  anywhere one is wanted.
- There are as many as the type is wide: 64 of an `Int64`, 8 of a `U8`,
  and so on for the [other sizes](#other-sizes). The highest of a signed
  type is its sign. An index before the first or past the last
  **traps**.
- `n.bits` is a [sequence](Sequence.md) of `Bool`: it goes in a `for`,
  and has `map`, `filter` and the rest. It has `count`, and is `Textable`
  as the array of them.
- It is a view, a value of the type `Bits<Int64>` here, that holds the
  number as `of`: one kept in a variable changes by itself, and `n.bits =
  view` puts its number in `n`.
- `n.popcount()` is how many of the bits are on, and `n.leadingZeros()` and
  `n.trailingZeros()` how many are off above the highest that is on and below
  the lowest: `12.popcount()` is 2, `U8(12).leadingZeros()` 4 and
  `12.trailingZeros()` 2. Of 0 both are as many as the type is wide. Each is one
  instruction of the machine, and every integer type of a fixed size has them.
- What has `bits` is a `BinaryInteger`, the trait of every integer type
  and of `BigInt`: `let ones<N:BinaryInteger>(n:N):I64` takes any of
  them. It has the operators too, all but `&<<` and `&>>`:
  `let isOdd<N:BinaryInteger>(n:N):Bool { n & N(1) == N(1) }`.
- A [`BigInt`](BigInt.md#one-by-one) has them too. A
  [`Byte`](Bytes.md#byte) is no integer and has none; its number has,
  `b.u8.bits`. The bytes of an integer are `n.toBytes()`, and
  `U32(bytes: b, at: i)` reads one: see [Bytes.md](Bytes.md#numbers).
  A float has `x.toBits()`,
  which is its pattern as an `Int64`: see
  [FloatingPoint.md](FloatingPoint.md).

## Comparing, counting and matching

```typescript
let kind(n:I64):Text {
  match n {
    0 => "none",
    1 => "one",
    -1 => "owed",
    _ => "many",
  }
}

let main() {
  say("0: ", 3 < 5)
  say("1: ", 3 == 3 && 3 !== 4)
  var total = 0
  for i in 1 ... 10 { total += i }
  say("2: ", total)
  for i in 0 ..< 3 { print(i) }
  say("")
  say("3: ", kind(1))
  say("4: ", kind(-1))
  say("5: ", kind(7))
}
```

```text
0: true
1: true
2: 55
012
3: one
4: owed
5: many
```

- `==`, `!=`, `<`, `<=`, `>` and `>=` are the machine's own. `===` on
  integers is the same as `==`.
- `for i in a ..< b` counts from `a` up to but not `b`, and `a ... b`
  includes `b`. Each is a [`Range`](Range.md), a value of its own.
- An integer literal, with or without `-`, is a pattern, and so is a
  [range](Range.md#a-pattern) of them. A `match` on an integer needs a
  catch-all arm, unless its ranges and integers leave none of the type
  out.
- An `Int64` is `Hashable`, so it can be the key of a [map](Dict.md).

## To and from other types

```typescript
let main() {
  let n = 42
  say("0: ", n.toText() ++ "!")
  say("1: ", F64(n) / 5.0)
  say("2: ", I64(8.75))
  say("3: ", I64(-8.75))
  say("4: ", I64(n.toText()) == n)
  say("5: ", I64("-0x2a") + 1)
  say("6: ", I64(n.bin) == n)
  say("7: ", U8(U8::max.toText()))
  say("8: ", Int64::parse('42'))
  say("9: ", Int64::parse('-0x2a'))
  say("10: ", Int64::parse('0b101010'))
  say("11: ", Int64::parse('42 apples'))
  say("12: ", Int64::parse(''))
  say("13: ", Int64::parse('12') ?? 0)
  say("14: ", (U8::parse('255'), U8::parse('256'), I8::parse('-0x80')))
}
```

```text
0: 42!
1: 8.4
2: 8
3: -8
4: true
5: -41
6: true
7: 255
8: some(42)
9: some(-42)
10: some(42)
11: nil
12: nil
13: 12
14: (some(255), nil, some(-128))
```

- Nothing converts a number behind your back: `1 + 2.0` is an error.
  `F64(n)` and `F32(n)` give the nearest float; `I64(x)` drops the
  fraction of a float, rounding toward zero, and takes an integer of
  another type or a `Byte` as it is. See
  [FloatingPoint.md](FloatingPoint.md).
- `n.toText()` is the integer in decimal, as a [`Text`](Text.md),
  which is also what `say(n)` writes. [In other bases](#in-other-bases)
  are below.
- `I64(text)` is the integer that the text is, a `Text` or `Bytes`, so
  `I64(n.toText())` is `n` again, and so are `I64(n.hex)`, `I64(n.oct)`
  and `I64(n.bin)`. `U8(text)` and [the other sizes](#other-sizes) read
  theirs. All of the text must be the integer: an optional `+` or `-`,
  then decimal digits, or `0x`, `0o` or `0b` and digits of that base.
  Anything else **traps**, as a number that does not fit does: white
  space, an empty text, `"42 apples"`, `U8("256")`.
- `Int64::parse(s)` reads the same of `s`, a `Text` or `Bytes`, as an
  `I64?`, and gives `nil` where `I64(s)` traps: it is the one for text
  that may not be a number. Every integer type has its own,
  `U8::parse(s)` a `U8?` and so on, which is `nil` too for a number that
  does not fit the type. `I64::parse` is the same function by the short
  name.
- `I64(b)` of a [`Bool`](Bool.md#a-bit) is 0 or 1.

## In other bases

```typescript
let main() {
  say("0: ", 42.hex)
  say("1: ", (-42).hex)
  say("2: ", 0.hex)
  say("3: ", 42.oct)
  say("4: ", 42.bin)
  say("5: ", 255.toText(radix: 16))
  say("6: ", 255.toText(radix: 36, sign: true))
  say("7: ", 255.toText(radix: 2, prefix: true))
  say("8: ", 42.toText(sign: true))
  say("9: ", U8(42).hex)
  say("10: ", I64::parse("ff", radix: 16), " ", I64::parse("12", radix: 2))
  say("11: ", U8::parse("0xff", radix: 16), " ", U8::parse("100", radix: 16))
}
```

```text
0: +0x2a
1: -0x2a
2: 0x0
3: +0o52
4: +0b101010
5: ff
6: +73
7: 0b11111111
8: +42
9: 0x2a
10: some(255) nil
11: some(255) nil
```

`n.toText(radix: r, sign: s, prefix: p)` writes `n` in base `r`, from 2 to
36, with the digits past 9 in lower case. Each argument can be left
out, and they come in any order: `radix:` is 10 unless it is given, and
the others `false`. `42.toText(sign: true)` is `+42`.

- `sign: true` puts a `+` before a positive number. Zero has no sign,
  and a negative number always has its `-`.
- `prefix: true` puts `0x`, `0o` or `0b` after the sign, for a radix of
  16, 8 or 2; other bases have none.
- `n.hex`, `n.oct` and `n.bin` are short for `n.toText(radix: 16, sign:
  true, prefix: true)` and the same in 8 and 2: `+0x2a`, `-0x2a` and
  `0x0`. Of an unsigned integer they have no sign: `U8(42).hex` is
  `0x2a`.
- What these three write is read back: `I64(n.hex)`, `I64(n.oct)` and
  `I64(n.bin)` are `n`, and [`Int64::parse`](#to-and-from-other-types)
  reads them too. The digits of another base alone are not: they are read
  by `Int64::parse(s, radix: r)`, and of every integer type by its own. A
  `0x`, `0o` or `0b` may be before the digits if `r` is what it says. A
  function of any `T:Integer` has `T::parse(s, radix: r)` too.
- A radix outside 2 to 36 traps, of either.

## Other sizes

| Type            | Long name | Holds                           |
| --------------- | --------- | ------------------------------- |
| `I8`            | `Int8`    | -128 to 127                     |
| `I16`           | `Int16`   | -32768 to 32767                 |
| `I32`           | `Int32`   | -2³¹ to 2³¹ - 1                 |
| `I64`           | `Int64`   | -2⁶³ to 2⁶³ - 1                 |
| `U8`            | `UInt8`   | 0 to 255                        |
| `U16`           | `UInt16`  | 0 to 65535                      |
| `U32`           | `UInt32`  | 0 to 2³² - 1                    |
| `U64`           | `UInt64`  | 0 to 2⁶⁴ - 1                    |

```typescript
let main() {
  let a:U8 = 200
  let b:U8 = 100
  say("0: ", a &+ b)
  say("1: ", a &- b &- b &- 1)
  say("2: ", a / 3)
  say("3: ", ~a)
  say("4: ", a << 1)
  let c:I8 = -128
  say("5: ", c &- 1)
  let d:U64 = 18446744073709551615
  say("6: ", d)
  say("7: ", d / 3)
  say("8: ", d &+ 2)
  say("9: ", I64(a) + 1000)
  say("10: ", U16(a) * 300)
  say("11: ", F64(a) / 8.0)
  say("12: ", U8(3.9))
  say("13: ", a == 200)
  say("14: ", [a, b, 3])
}
```

```text
0: 44
1: 255
2: 66
3: 55
4: 144
5: 127
6: 18446744073709551615
7: 6148914691236517205
8: 1
9: 1200
10: 60000
11: 25.0
12: 3
13: true
14: [200, 100, 3]
```

- Each is a type of its own, and none mixes with another: `a + n`, with
  `n` an `Int64`, is an error. `I64(a)`, `U16(a)` and so on convert, from
  any integer, from a float without its fraction, and from a
  [`Byte`](Bytes.md#byte).
- An integer literal is the type that is wanted of it: a `U8` in
  `let a:U8 = 200`, in `a + 1` and in `a == 200`. One that does not fit is
  an error, as `let a:U8 = 256` is. With nothing wanted it is an `Int64`.
- Arithmetic traps where the result does not fit the type: `200 + 100`
  traps in a `U8`, and `200 &+ 100` is 44. `<<` drops the bits shifted
  out, and `&<<` and `&>>` shift by the amount modulo the number of bits.
- There is no `-x` of an unsigned integer.
- A `U64` divides, compares and shifts to the right without a sign.
- All are `Equatable`, `Comparable`, `Hashable` and `Textable`, and an
  integer pattern in `match` matches any of them, as does a
  [range](Range.md#a-pattern) of them: `0...127`.
- An index and a count are always `Int64`. The ends of a
  [range](Range.md) are of any integer type, both of the same one.
- `U8` has `n.byte`, the [`Byte`](Bytes.md#byte) with that number.

## Greatest, least and without a sign

```typescript
let main() {
  say("0: ", I64::max)
  say("1: ", I64::min)
  say("2: ", U8::max)
  say("3: ", I16::min)
  say("4: ", U64::max)
  say("5: ", (-5).abs())
  say("6: ", I8(-127).abs())
}
```

```text
0: 9223372036854775807
1: -9223372036854775808
2: 255
3: -32768
4: 18446744073709551615
5: 5
6: 127
```

- Every integer type is an [`Integer`](trait.md#the-number-traits), as
  a [`BigInt`](BigInt.md#traits) is, and a `SignedInteger` or an
  `UnsignedInteger`, which refine it. Those of this page have a size,
  and are `FixedWidthInteger` as well, with `T::max` and `T::min`, the
  greatest and the least value the type holds, and with `&+` and
  `plusChecked`: a generic function that needs those asks for a
  `T:FixedWidthInteger`. It is a `BinaryInteger`, with `&`, `|`, `~`, `<<`
  and `>>`, and `Strideable`, as a
  [`Byte`](Range.md#bytes) is: it has `x.advanced(by: n)`, the integer
  `n` steps on, and `x.distance(to: y)`, how many steps away `y` is, an
  `Int64`: what a [range](Range.md) is walked and counted with.
  `T::random()` is any value of the type, and `T::random(1 ... 6)` one of
  a range, every one alike: see [Random.md](Random.md).
- Every number is a `Numeric`, with `x.abs()`, the number without its
  sign. The least value of a signed type has no positive, and traps.
- `Numeric` refines `Arithmetic`, which asks for the arithmetic, so a
  generic function of `T:Arithmetic`, `T:Numeric`, `T:Integer` or
  `T:FloatingPoint` can add and multiply:
  `let sum<T:Numeric>(xs:[T]):T` may do `s = s + x`. One of
  `T:Arithmetic` takes [complex numbers](Complex.md#arithmetic) too.
- `T(0)` in such a function is 0 of the type, whichever it is, and `T(n)` any
  `Int64`: see [trait.md](trait.md#the-number-traits).

```typescript
let main() {
  say("0: ", U8(200).i64)
  say("1: ", U8::fromI64(-1))
  say("2: ", I8::fromI64(200))
  let big:U64 = U64::max
  say("3: ", big.i64)
  say("4: ", U64::fromI64(-1))
  say("5: ", 3.i)
  say("6: ", 1 + 2.i)
}
```

```text
0: 200
1: 255
2: -56
3: -1
4: 18446744073709551615
5: (0+3.i)
6: (1+2.i)
```

- `x.i64` is an integer of any type as an `Int64`, and `T::fromI64(n)` an
  `Int64` as one of type `T`. Both keep the bits and wrap around, as `&+`
  does, where `I64(x)`, `U8(n)` and `T(n)` trap: a `U64` past `I64::max` is
  negative, and `U8::fromI64(-1)` is 255.
- `n.i` is the [Gaussian integer](Complex.md#gaussian-integers) 0 + ni,
  so `1 + 2.i` is 1 + 2i.

## Overflow

```typescript
let main() {
  let a:U8 = 200
  say("0: ", a &+ 100)
  say("1: ", a.plusChecked(55))
  say("2: ", a.plusChecked(56))
  say("3: ", I8::min.divChecked(-1))
  say("4: ", 7.divChecked(0))
  say("5: ", a.plus(55))
  say("6: ", I64::max &* 2)
  var n:I16 = 32767
  n &+= 1
  say("7: ", n)
}
```

```text
0: 44
1: ok(255)
2: err(overflow)
3: err(overflow)
4: err(divisionByZero)
5: 255
6: -2
7: -32768
```

- `a + b`, `a - b`, `a * b`, `-a`, and `a / b` and `a % b` of the least
  signed value by -1 trap where the result does not fit the type, as in
  Swift. `&+`, `&-`, `&*` and `&/` wrap around instead, and so do `&+=`,
  `&-=`, `&*=` and `&/=`. `&/` by zero still traps. `&<<=` and `&>>=`
  shift as `&<<` and `&>>` do.
- Each operator is a function of the type too: `a.plus(b)` is `a + b`,
  `minus`, `times`, `div`, `rem`, `unaryMinus` and `unaryPlus` are `-`,
  `*`, `/`, `%`, `-a` and `+a`, and `a.plusNocheck(b)` is `a &+ b`, as
  `minusNocheck`, `timesNocheck` and `divNocheck` are `&-`, `&*` and `&/`.
- `a.plusChecked(b)` is `.ok(a + b)`, or `.err(.overflow)` where `a + b`
  would trap, a `Result<T, ArithmeticError>`: so are `minusChecked`,
  `timesChecked`, `divChecked` and `remChecked`, the last two giving
  `.err(.divisionByZero)` for a `b` of 0. No operator stands for them.
  They are Swift's `addingReportingOverflow` and the others, as a Result.
- Floats do not trap: they go to `inf`.

## Powers

```typescript
let main() {
  say("0: ", 2 ** 10)
  say("1: ", 2 ** 3 ** 2)
  let a:U8 = 2
  say("2: ", a ** 7)
  say("3: ", a &** 9)
  say("4: ", a.powChecked(8))
  say("5: ", I8(-2) ** I8(7))
  say("6: ", 2 ** -1)
  say("7: ", (-1) ** -3)
  say("8: ", 0.powChecked(-1))
}
```

```text
0: 1024
1: 512
2: 128
3: 0
4: err(overflow)
5: -128
6: 0
7: -1
8: err(divisionByZero)
```

- `a ** b` is `a` to the power `b`, both of one type. It traps where the
  result does not fit, as `*` does; `a &** b`, which is also
  `a.powNocheck(b)`, wraps around instead, as `&*` does.
- `a.powChecked(b)` is `.ok(a ** b)`, or `.err(.overflow)` where `**`
  would trap.
- `a **= b` is `a = a ** b`, and `a &**= b` is `a = a &** b`.
- A power below 0 is what `/` makes of it, `1 / a ** -b`: 1 of 1, 1 or -1
  of -1, and 0 of any other number. Of 0 it is a division by zero, which
  traps with `&**` too and is `.err(.divisionByZero)`. `0 ** 0` is 1.
- `**` binds tighter than `*` and groups to the right; `-` before a value
  binds tighter still, so `-2 ** 2` is 4.

### pow, with a modulus

```typescript
let main() {
  say("0: ", pow(2, 10))
  say("1: ", pow(2, 10, mod: 1000))
  say("2: ", pow(2, 1000000, mod: 1000000007))
  say("3: ", U8::pow(7, 200, mod: 251))
  say("4: ", pow(-2, 3, mod: 5))
  say("5: ", pow(38, -1, mod: 97))
}
```

```text
0: 1024
1: 24
2: 235042059
3: 20
4: 2
5: 23
```

- `pow(base, exponent)` is `base ** exponent`, and so is
  `T::pow(base, exponent)` of an integer type `T`. The arguments may be
  named: `pow(base: 2, exponent: 10)`.
- With a `mod` it is that power modulo `mod`, as Python's `pow` is: it
  is worked out without the power itself, which need not fit. The name
  is the one in a ≡ b mod m.
- The result then has the sign of `mod`, as Python's has and `%` has
  not: it is from 0 up to a `mod` above 0, so `pow(-2, 3, mod: 5)`
  is 2, where `(-2) ** 3 % 5` is -3.
- A negative `exponent` with a `mod` takes the inverse of `base`
  modulo `mod` to the power: `pow(38, -1, mod: 97)` is 23, since
  38 * 23 is 1 modulo 97. Where `base` has no inverse, it traps as a
  division by zero does.
- A `mod` of 0 is none, and the same as leaving it out. The least
  value of a signed type traps as a `mod`, as its `abs()` does.
- The top-level `pow` is this one when its first argument is an integer
  or it names an argument, and the [floats'](FloatingPoint.md) otherwise.

## Quotient and remainder at once

```typescript
let main() {
  let d = 17.quotRem(5)
  say("0: ", d.quot)
  say("1: ", d.rem)
  say("2: ", (-17).quotRem(5))
  let (q, r) = U8(200).quotRem(7)
  say("3: ", q + r)
}
```

```text
0: 3
1: 2
2: (-3, -2)
3: 32
```

`n.quotRem(d)` is the [tuple](Tuple.md) `(quot: n / d, rem: n % d)`, as
C's `div` gives: the quotient rounded toward zero, and the remainder with
the sign of `n`. It traps where `/` does.

With the module [`rational`](../modules/rational.md), `n.over(d)` is the
fraction itself, `(1/3)`, and with [`prime`](../modules/prime.md) `n.isPrime`
tells whether an integer is prime.

## Traps

| Operation        | Traps when                                             |
| ---------------- | ------------------------------------------------------ |
| `a + b`, `a - b`, `a * b`, `-a` | the result does not fit the type        |
| `a / b`, `a % b` | `b` is zero, or `a` is the least of a signed type and `b` is -1 |
| `a &/ b`         | `b` is zero                                            |
| `a ** b`         | the result does not fit, or `a` is 0 and `b` below 0   |
| `a &** b`        | `a` is 0 and `b` below 0                               |
| `pow(a, b, mod: m)` | `a` has no inverse modulo `m` and `b` is below 0, or `m` is the least of a signed type |
| `n.quotRem(d)`   | as `n / d`                                             |
| `x.abs()`        | `x` is the least of a signed type                      |
| `I64(x)`, `U8(x)` and the others | `x` does not fit the type, or is `nan` |
| `I64(text)`, `U8(text)` and the others | the text is not an integer of the type |
| `n.toText(radix: r)`, `I64::parse(s, radix: r)` | `r` is not from 2 to 36 |

`&+`, `&-` and `&*`, the shifts and the bitwise operators never trap.
