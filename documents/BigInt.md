# BigInt

A `BigInt` is an integer of any size: its arithmetic never overflows. One
is written with an `n` after its digits, `42n`, as in JavaScript. It is
known in every program, with no `use`.

```typescript
let factorial(n:BigInt):BigInt {
  if n < 2 { 1n } else { n * factorial(n - 1) }
}

let main() {
  say(2n ** 100n)
  say(factorial(30n))
  say(9223372036854775807n + 1)
  say(0xffff_ffff_ffff_ffff_ffffn)
  say(0o7777n + 0b1n)
  say(123_456_789_012_345_678_901_234_567_890n % 97)
}
```

```text
1267650600228229401496703205376n
265252859812191058636308480000000n
9223372036854775808n
1208925819614629174706175n
4096n
52n
```

- A literal is an integer literal with `n` right after it: decimal or,
  after `0x`, `0o` or `0b`, hexadecimal, octal or binary, of as many
  digits as it takes, with `_` between digits. `1.5n` and `1e9n` are
  errors.
- A minus sign is not part of it: `-42n` is `-` applied to `42n`.
- It is no pattern of a `match` and no end of a range.

## Arithmetic

```typescript
let main() {
  let a = 123456789012345678901234567890n
  let b = -987654321n
  say(a + b)
  say(a - b)
  say(a * b)
  say(a / b)
  say(a % b)
  say(a.quotRem(b))
  say(-a)
  say(b.abs())
  say([a.signum, b.signum, 0n.signum])
  say(a > b && b < 0)
  say([a, b, 0n].sorted(by: { x, y in x < y }))
}
```

```text
123456789012345678900246913569n
123456789012345678902222222211n
-121932631124828532112482853211126352690n
-124999998873437499901n
574845669n
(-124999998873437499901n, 574845669n)
-123456789012345678901234567890n
987654321n
[1, -1, 0]
true
[-987654321n, 0n, 123456789012345678901234567890n]
```

- `/` drops the fraction and `%` has the sign of the number divided, as
  with [the other integers](Integers.md#arithmetic). `n.quotRem(d)` is
  both at once, `(quot:, rem:)`.
- Nothing overflows, so there is no `&+`, `&-`, `&*` or `&**`.
- `==`, `!=`, `<`, `<=`, `>` and `>=` compare, and a `BigInt` is a key of
  a [map](Map.md) and an element of a [set](Set.md). `===` is `==`: the
  same number, as it is of the other numbers.
- `x.signum` is -1, 0 or 1, and `x.isZero` whether it is 0.

## With other numbers

```typescript
let main() {
  let x = 2n ** 64n
  say(x + 1)
  say(1 - x)
  say(x ** 2)
  say(x == 0)
  say(x > 18446744073709551615n)
  let n = 5
  say(x * BigInt(n))
  var total = 0n
  for i in 1 ... 30 { total += BigInt(i) * BigInt(i) }
  say(total)
}
```

```text
18446744073709551617n
-18446744073709551615n
340282366920938463463374607431768211456n
false
true
92233720368547758080n
9455n
```

- A number written out beside a `BigInt` is made one: `x + 1`, `1 - x`,
  `x ** 2`, `x == 0`, `x & 0xff`. It is an `Int64` first, so one past
  9223372036854775807 takes its own `n`.
- A number in a variable is not: `x * n` of an `Int64` `n` is an error,
  and `x * BigInt(n)` says what is meant.
- An integer written out where a `BigInt` is wanted is one too:
  `let x:BigInt = 1`, an argument, an item of a `[BigInt]`. It is made
  by `BigInt::fromIntegerLiteral`, [as any type's literal
  is](literals.md#a-type-made-of-what-is-written-out), and is an
  `Int64` first here as well.

## Powers

```typescript
let main() {
  say(3n ** 100n)
  say((-2n) ** 63n)
  say(2n ** -1n)
  say(pow(3n, 100n))
  say(pow(3n, 100n, 1_000_000_007n))
  say(pow(base: 3n, exponent: -1n, mod: 7n))
  say(BigInt::pow(4n, 13n, 497n))
  // Fermat's test: 2 ** (p - 1) is 1 modulo a prime p.
  let p = 2n ** 127n - 1
  say(pow(2n, p - 1, p))
}
```

```text
515377520732011331036461129765621272702107522001n
-9223372036854775808n
0n
515377520732011331036461129765621272702107522001n
886041711n
5n
445n
1n
```

- `a ** b` binds and groups as it does for
  [the other integers](Integers.md#powers), and a power below 0 is what
  `/` makes of it: 0, but for a base of 1 or -1.
- `pow(a, b)` is `a ** b`, and `pow(a, b, m)` is that power modulo `m`
  with the sign of `m`, as [`pow` of the other
  integers](Integers.md#pow-with-a-modulus) is and Python's is. It never
  works the whole power out, so the exponent may be of any size. With an
  exponent below 0 it is a power of the inverse of `a` modulo `m`.
  `BigInt::pow` is the same function.

## Bits

```typescript
let main() {
  let x = 2n ** 100n
  say(x & (x - 1))
  say((x - 1) & 0xff)
  say(x | 1)
  say(x ~ (x | 1))
  say(~x)
  say(-1n & x)
  say(1n << 100 == x)
  say(x >> 98)
  say(-5n >> 1)
  say(x.bitWidth)
}
```

```text
0n
255n
1267650600228229401496703205377n
1n
-1267650600228229401496703205377n
1267650600228229401496703205376n
true
4n
-3n
101
```

- `&`, `|`, `~` and prefix `~` work on the bits of the number in two's
  complement, with as many bits as it takes: a negative number has ones
  all the way up, so `-1n & x` is `x`.
- `x << n` and `x >> n` shift by an `Int64` `n`, not by a `BigInt`. `>>`
  goes toward the lower integer, as it does for an `Int64`: `-5n >> 1` is
  -3. A negative `n` shifts the other way. There is no `&<<` or `&>>`.
- `x.bitWidth` is the number of bits the size of `x` takes, without its
  sign: 0 for 0, and 101 for 2¹⁰⁰.

### One by one

`x.bits` is the bits of `x` as [Bools](Bool.md#a-bit), the lowest first,
as [an integer's](Integers.md#one-by-one) are.

```typescript
let main() {
  var x = 5n
  say((x.bits, x.bits.count, x.bits[0], x.bits[1], x.bits[200]))
  x.bits[1] = true
  x.bits[0].flip()
  say(x)
  x.bits[100] = 1
  say((x == 2n ** 100n + 6, x.bits.count))
  x.bits[100].flip()
  say((x, x.bits))
  let m = -8n
  say((m.bits, m.bits[2], m.bits[3], m.bits[200]))
  var ones = 0
  for bit in (2n ** 100n - 1).bits { ones += I64(bit) }
  say(ones)
}
```

```text
([true, false, true], 3, true, false, false)
6n
(true, 101)
(6n, [false, true, true])
([false, false, false, true], false, true, true)
100
```

- `x.bits[i]` reads the bit worth 2^i, `x.bits[i] = true` sets it in
  `x`, and `x.bits[i].flip()` turns it over, as for an integer.
- There are `x.bitWidth` of them, as many as the size of `x` takes: 3 of
  `5n`, none of `0n`. They are what a `for` goes through.
- It has no last bit, though: past them every bit is that of its sign,
  `false` of a positive number and `true` of a negative one, as in an
  integer of any width. Reading one never traps, and setting one makes
  the number as long as it takes; clearing its highest makes it shorter.
  Only an index below 0 **traps**.

## To and from other types

```typescript
let main() {
  let most:U64 = 18446744073709551615
  say(BigInt(42))
  say(BigInt(most) + 1)
  say(BigInt(-1.5e30))
  say(BigInt(2.9))
  say(I64(2n ** 62n))
  say(U8(255n))
  say((2n ** 64n + 5).i64)
  say(F64(2n ** 100n))
  say(F64(9007199254740993n))
  say(F64(10n ** 400n))
}
```

```text
42n
18446744073709551616n
-1499999999999999889089448902656n
2n
4611686018427387904
255
5
1.2676506002282294e+30
9007199254740992
inf
```

- `BigInt(n)` takes an integer of any type, and `BigInt(x)` a `Float64`
  without its fraction. A float that is `nan` or an infinity traps.
- `I64(x)`, `U8(x)` and the others are the same number in that type, and
  trap if it does not fit. `x.i64` never traps: it is the lowest 64 bits,
  so it wraps around.
- `F64(x)`, or `x.f64`, is the nearest `Float64`, a tie going to the even
  one, and an infinity past the greatest.

## As text

```typescript
let main() {
  let x = 2n ** 70n - 1
  say(x)
  say(x.text(radix: 16))
  say(x.text(radix: 36))
  say(x.text(sign: true))
  say(x.hex)
  say((-255n).bin)
  say(BigInt::parse('1180591620717411303423n'))
  say(BigInt::parse('1180591620717411303423'))
  say(BigInt::parse('-0xffn'))
  say(BigInt::parse('12 apples'))
  say(BigInt(x.text()) == x)
  say(BigInt(x.hex) == x)
  say(BigInt(x.bin) == x)
  say(BigInt('42') + 1)
}
```

```text
1180591620717411303423n
3fffffffffffffffff
6x5kxtvuwilukf
+1180591620717411303423n
+0x3fffffffffffffffffn
-0b11111111n
some(1180591620717411303423n)
some(1180591620717411303423n)
some(-255n)
nil
true
true
true
43n
```

- `x.text()` is the number in decimal with the `n` that its literal ends
  in, `42n`, and is what `say(x)` writes. So the text says that it is a
  `BigInt`, and read back it is the number it was.
- `x.text(radix: r, sign: s, prefix: p)`, `x.hex`, `x.oct` and `x.bin`
  are as they are [for an `Int64`](Integers.md#in-other-bases), and end
  in `n` too where the number is in decimal or after `0x`, `0o` or `0b`.
  The digits of another base alone, `x.text(radix: 16)`, have none: from
  base 24 up `n` is a digit.
- `BigInt::parse(s)` is the integer that all of `s` is, as a `BigInt?`:
  an optional sign, then decimal digits, or `0x`, `0o` or `0b` and
  digits of that base, however many, and then the `n` or none. Anything
  else gives `nil`.
- `BigInt(text)` is the integer itself, of a `Text` or `Bytes`, read as
  `parse` reads it: `BigInt(x.text())` is `x` for every `x`, and so are
  `BigInt(x.hex)`, `BigInt(x.oct)` and `BigInt(x.bin)`. Text that is no
  integer has none to be, and traps; `parse` is for text that may not be
  one.

## Everything it has

| Written                  | Result    | Is                                    |
| ------------------------ | --------- | ------------------------------------- |
| `42n`, `0x2an`, `0o52n`, `0b101010n` | `BigInt` | a literal                  |
| `BigInt(n)`              | `BigInt`  | an integer of any type, or a `Float64` without its fraction |
| `BigInt(text)`           | `BigInt`  | the integer that a `Text` or `Bytes` is, or a trap |
| `a + b`, `a - b`, `a * b` | `BigInt` | the sum, the difference, the product  |
| `a / b`, `a % b`         | `BigInt`  | the quotient without its fraction, and the remainder |
| `a.quotRem(b)`           | `(quot:BigInt, rem:BigInt)` | both                |
| `-a`, `+a`, `a.abs()`    | `BigInt`  | the other sign, the same, and without one |
| `a ** b`                 | `BigInt`  | the power                             |
| `pow(a, b)`, `pow(a, b, m)`, `BigInt::pow(a, b, m)` | `BigInt` | the power, and the power modulo `m` |
| `a == b`, `a < b` and the rest | `Bool` | how they compare                   |
| `a & b`, `a \| b`, `a ~ b`, `~a` | `BigInt` | and, or, exclusive or, and not, bit by bit |
| `a << n`, `a >> n`       | `BigInt`  | shifted by `n`, an `Int64`            |
| `a.signum`               | `Int64`   | -1, 0 or 1                            |
| `a.isZero`               | `Bool`    | whether it is 0                       |
| `a.bitWidth`             | `Int64`   | the bits its size takes               |
| `a.bits`                 | `Bits<BigInt>` | [its bits](#one-by-one) as Bools, the lowest first; `a.bits[i]` is read, set and flipped |
| `I64(a)`, `U8(a)` and the others | that type | the same number, or a trap    |
| `a.i64`                  | `Int64`   | its lowest 64 bits                    |
| `F64(a)`, `a.f64`        | `Float64` | the nearest float                     |
| `a.text()`, `a.text(radix: r)`, `a.hex`, `a.oct`, `a.bin` | `Text`    | as text                               |
| `BigInt::parse(s)`       | `BigInt?` | the integer that `s`, a `Bytes`, is, with its `n` or without |
| `a.hashValue`            | `Int64`   | what a map keeps it by                |

## Traits

`BigInt` is `Arithmetic`, `Numeric`, `Integer`, `SignedInteger`,
`BinaryInteger`, `Equatable`, `Comparable`, `Hashable` and `Printable`,
so a function of any of those takes one:

```typescript
let sum<T:Numeric>(xs:[T], zero:T):T {
  var total = zero
  for x in xs { total = total + x }
  total
}

let odd<T:Integer>(x:T):Bool { x % T::fromI64(2) != T::fromI64(0) }

let main() {
  say(sum([1n, 2n ** 64n, 3n], 0n))
  var seen:[BigInt:Bytes] = [:]
  seen[2n ** 80n] = 'large'
  say(seen[1208925819614629174706176n] ?? 'none')
  say(Set([1n, 2n, 1n]).count)
  say((odd(2n ** 64n + 1n), odd(7), odd(U8(8))))
}
```

```text
18446744073709551620n
large
2
(true, true, false)
```

It is an [`Integer`](trait.md#the-number-traits) as `Int64` is, and not
a `FixedWidthInteger`, which asks for a greatest and a least value and
for arithmetic that wraps around: a function of `T:FixedWidthInteger`
does not take one.

## Traps

| Operation               | Traps when                                      |
| ----------------------- | ----------------------------------------------- |
| `a / b`, `a % b`, `a.quotRem(b)` | `b` is 0                               |
| `a ** b`                | `a` is 0 and `b` below 0, or `b` is past an `Int64` and `a` is not 0, 1 or -1 |
| `pow(a, b, m)`          | `a` has no inverse modulo `m` and `b` is below 0 |
| `BigInt(x)`             | `x`, a float, is `nan` or an infinity           |
| `BigInt(text)`          | the text is not an integer                      |
| `I64(a)`, `U8(a)` and the others | `a` does not fit the type              |
| `a.text(radix: r)`      | `r` is not from 2 to 36                         |

Nothing else does, short of running out of memory.

## How it is made

A `BigInt` is a struct of core: a sign and the limbs of its size, 32 bits
each. The arithmetic is tsugi's own: a product is worked out a limb at a
time and, of large numbers, by Karatsuba's three products of halves; a
quotient by Knuth's algorithm D; and text a chunk of digits at a time.
The product of two numbers of a few thousand digits is quick; text, and
the quotient of two numbers of many thousands, take time that grows with
the square of their size.

### By a JavaScript engine

A JavaScript engine has a `BigInt` of its own, in native code, and it is
several times faster than tsugi's: [benchmark](../benchmark/README.md)
has the numbers. A program built with `--js` uses it:

```sh
bin/tsugi build --js program.tsugi   # write program.wasm
bin/tsugi-js program.wasm            # run it, in Deno, Node or Bun
bin/tsugi run --js program.tsugi     # or both at once, writing nothing
```

- Nothing in the program changes. Every operation gives what it gives
  with tsugi's own `BigInt`, traps where it traps, and hashes to the
  same number, so a `Map` is in the same order. The tests of `BigInt`
  are run both ways and must print the same.
- A `BigInt` is then a value of the engine's, held as it is, with
  nothing of tsugi's around it; and its arithmetic,
  comparing, bits, shifts, text and `parse` are functions the module
  imports from its host, under the module name `bigint`. An `Int64`
  crosses as it is, and text through the memory.
- So such a module runs only where the host has those functions.
  `bin/tsugi-js` is that host, on Deno, Node or Bun, and
  [`host/`](../host/README.md) has it for a browser too: it is WASI
  as far as tsugi uses it, and the engine's `BigInt`. wasmtime, or any
  host of WASI alone, does not run it. A program with no `BigInt` in it
  imports nothing more, and runs anywhere.
- Without `--js` nothing is different: the `BigInt` is tsugi's own and
  the module needs WASI alone.
- With `eval`, the program a `World` runs is interpreted, and its
  `BigInt` is tsugi's own either way.

The gain is for large numbers, where the engine's take a tenth of the
time or less. Each operation is a call out of the module, so many small
ones gain less: they take about twice the engine's own time. A number
that is written out, `42n` or the `1` of `x + 1`, is made once, the
first time it is come to.
