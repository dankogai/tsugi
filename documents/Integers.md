# Integers

`Int64`, or `I64`, is a signed integer of 64 bits: every whole number from
-2⁶³ to 2⁶³ - 1. It is the only integer type so far.

`I64` and `Int64` are one type under two names, and can be mixed freely.
The compiler's messages use the long one. There is no `Int`; a size is
always stated.

## Arithmetic

```tsugi
let main() {
  say(7 / 2)
  say(-7 / 2)
  say(7 % 2)
  say(-7 % 2)
  say(0xff)
  say(9223372036854775807 + 1)
}
```

```text
3
-3
1
-1
255
-9223372036854775808
```

- Literals are decimal or, after `0x`, hexadecimal.
- Division drops the fraction, rounding toward zero. The remainder `%` has
  the sign of the left operand.
- A sum, difference or product that does not fit wraps around, as the last
  line shows. Dividing by zero traps.
- `&`, `|`, `^` and `~` work on the 64 bits, and `<<` and `>>` shift them.
  `>>` keeps the sign: `-1024 >> 3` is `-128`. A shift is by its amount
  modulo 64.
- The smallest integer, -9223372036854775808, cannot be written as a literal,
  since `9223372036854775808` alone is too large. Write
  `-9223372036854775807 - 1`.

## Bits

```tsugi
let main() {
  say(0xf0 & 0x3c)
  say(0xf0 | 0x0f)
  say(0xff ^ 0x0f)
  say(~0)
  say(1 << 10)
  say(-1024 >> 3)
  let x = 6
  say(x & 1 == 0)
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
```

- The bitwise operators bind as they do in Swift, not as in C: `x & 1 == 0`
  is `(x & 1) == 0`.
- `>>` fills with the sign bit. There is no shift that fills with zeros.

## Comparing, counting and matching

```tsugi
let kind(n:I64):Bytes {
  match n {
    0 => "none",
    1 => "one",
    -1 => "owed",
    _ => "many",
  }
}

let main() {
  say(3 < 5)
  say(3 == 3 && 3 !== 4)
  var total = 0
  for i in 1 ... 10 { total += i }
  say(total)
  for i in 0 ..< 3 { print(i) }
  say("")
  say(kind(1))
  say(kind(-1))
  say(kind(7))
}
```

```text
true
true
55
012
one
owed
many
```

- `==`, `!=`, `<`, `<=`, `>` and `>=` are the machine's own. `===` on
  integers is the same as `==`.
- `for i in a ..< b` counts from `a` up to but not `b`, and `a ... b`
  includes `b`.
- An integer literal, with or without `-`, is a pattern. A `match` on an
  integer needs a catch-all arm.
- An `Int64` is `Hashable`, so it can be the key of a [map](Map.md).

## To and from other types

```tsugi
let main() {
  let n = 42
  say(n.text() ++ "!")
  say(F64(n) / 5.0)
  say(I64(8.75))
  say(I64(-8.75))
  say(Int64::parse("42"))
  say(Int64::parse("-0x2a"))
  say(Int64::parse("42 apples"))
  say(Int64::parse(""))
  say(Int64::parse("12") ?? 0)
}
```

```text
42!
8.4000000000000004
8
-8
some(42)
some(-42)
nil
nil
12
```

- Nothing converts a number behind your back: `1 + 2.0` is an error.
  `F64(n)` and `F32(n)` give the nearest float; `I64(x)` drops the
  fraction of a float, rounding toward zero. See
  [FloatingPoint.md](FloatingPoint.md).
- `n.text()` is the integer in decimal, which is also what `say(n)`
  writes.
- `Int64::parse(s)` is the integer that all of `s` is, as an `I64?`: an
  optional `+` or `-`, then decimal digits, or `0x` and hex digits.
  Anything else gives `nil`, including white space, an empty `s`, and a
  number outside `Int64`. It is a function of the type, so it is written
  with the long name.

## Traps

| Operation        | Traps when                                             |
| ---------------- | ------------------------------------------------------ |
| `a / b`, `a % b` | `b` is zero; for `/`, also if the quotient does not fit |
| `I64(x)`         | `x` is `nan` or its integer part does not fit          |

Addition, subtraction and multiplication never trap: they wrap around.
