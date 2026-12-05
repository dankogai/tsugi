# Numbers

tsugi has two number types, and each says its size in its name.

| Type      | Short name | What it is                                      |
| --------- | ---------- | ----------------------------------------------- |
| `Int64`   | `I64`      | a signed 64-bit integer                         |
| `Float64` | `F64`      | an IEEE 754 binary64 floating-point number      |

The short name is an alias: `I64` and `Int64` are the same type, and can be
mixed freely. The compiler's messages use the long names. There is no `Int`
or `Float`; a size is always stated.

## Integers

```tsugi
fn main() {
  print(7 / 2)
  print(-7 / 2)
  print(7 % 2)
  print(-7 % 2)
  print(0xff)
  print(9223372036854775807 + 1)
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

## Floats

```tsugi
fn main() {
  print(0.1 + 0.2)
  print(1.0 / 3.0)
  print(1e23)
  print(0x1.8p1)
  print(1.0 / 0.0)
  print(-1.0 / 0.0)
  print(0.0 / 0.0)
  print(0.1 + 0.2 == 0.3)
}
```

```text
0.30000000000000004
0.33333333333333331
9.9999999999999992e+22
3
inf
-inf
nan
false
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

The operators are `+ - * /`, the comparisons, and `==`/`!=`. There is no `%`
for floats. Arithmetic follows IEEE 754: it never traps, and yields `inf`,
`-inf` or `nan` where the mathematics has no finite answer. `nan` is not
equal to anything, itself included, which makes `x != x` the test for it.

## The two do not mix

```
print(1 + 2.0)   // error: operand of `+` must be Int64, found Float64
```

Nothing converts a number behind your back. Convert explicitly, by writing
the type you want as if it were a function:

```tsugi
fn main() {
  let n = 7
  let x = F64(n) / 2.0
  print(x)
  print(I64(x))
  print(I64(-3.99))
  print(Float64(9007199254740993))
}
```

```text
3.5
3
-3
9007199254740992
```

- `F64(n)` gives the float nearest to the integer `n`. Integers beyond 2⁵³
  are not all floats, as the last line shows.
- `I64(x)` drops the fraction, rounding toward zero. It traps if `x` is
  `nan`, or too large or too small for an `Int64`.

## Floats as text

A float has two written forms: decimal, which is what `print` gives, and
hexadecimal, which is what `.hex()` gives. `F64(text)` reads either.

```tsugi
fn main() {
  let x = 0.1
  print(x)
  print(x.hex())
  print(F64("0.1") == x)
  print(F64("0.10000000000000001") == x)
  print(F64(x.hex()) == x)
}
```

```text
0.10000000000000001
+0x1.999999999999ap-4
true
true
true
```

### Decimal: `print(x)`

`print` writes a float exactly as C's `printf("%.17g", x)` does.

- Seventeen significant digits, correctly rounded, with trailing zeros
  dropped. Seventeen is the number that guarantees no two different floats
  are written the same, so the text can always be read back to the very same
  float.
- If the decimal exponent is from -4 to 16 the number is written plainly;
  otherwise it is written with `e`, a signed exponent of at least two digits.
- A minus sign for negative numbers, including negative zero; no plus sign.

| Value                  | Printed                   |
| ---------------------- | ------------------------- |
| `1.0`                  | `1`                       |
| `0.1`                  | `0.10000000000000001`     |
| `100000.0`             | `100000`                  |
| `1e16`                 | `10000000000000000`       |
| `1e17`                 | `1e+17`                   |
| `0.0001`               | `0.0001`                  |
| `0.00001`              | `1.0000000000000001e-05`  |
| `1e23`                 | `9.9999999999999992e+22`  |
| `-0.0`                 | `-0`                      |
| the largest float      | `1.7976931348623157e+308` |
| the smallest above 0   | `4.9406564584124654e-324` |
| `1.0 / 0.0`            | `inf`                     |
| `-1.0 / 0.0`           | `-inf`                    |
| `0.0 / 0.0`            | `nan`                     |

The digits are honest rather than pretty: `0.1` is not exactly one tenth, and
seventeen digits show it. Printing the shortest text that reads back, `0.1`,
is not done yet.

### Hexadecimal: `x.hex()`

`x.hex()` is a `Bytes` holding the float as a hex float. Nothing is rounded;
the digits are the bits.

- The value always has a sign, `+` or `-`.
- Then `0x1.` and the fraction in up to 13 hex digits, trailing zeros
  dropped, and the point dropped with them if none remain. Zero and the
  subnormal numbers start with `0x0` instead of `0x1`.
- Then `p` and the power of two in decimal. The exponent has a sign too,
  unless it is zero, which is written just `p0`.

| Value                  | `.hex()`                        |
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

`.hex()` binds tighter than a minus sign, so write `(-1.0).hex()`, not
`-1.0.hex()`.

`x.bits()` is the same 64 bits as an `Int64`: `(1.0).bits()` is
`4607182418800017408`, which is `0x3ff0000000000000`.

### `nan`

A NaN is written `nan` in both forms, never with a sign, whatever its bits.

### Reading: `F64(text)`

`F64(text)` reads a number from `Bytes` the way C's `strtod` does. It accepts,
in order:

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

```tsugi
fn main() {
  print(F64("  42"))
  print(F64("3.25 metres"))
  print(F64("-1e-3"))
  print(F64("0x1.8p1"))
  print(F64("-Infinity"))
  print(F64("9007199254740993"))
  print(F64("1e400"))
  print(F64("metres"))
}
```

```text
42
3.25
-0.001
3
-inf
9007199254740992
inf
nan
```

Because both written forms identify one float and reading is exact, a float
survives the trip to text and back unchanged, through either form.
