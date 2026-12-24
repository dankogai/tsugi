# Literals

A literal is a value written out in the source. This page lists every kind; the
page for each type says what can be done with the value.

| Kind     | Examples                       | Type                                        |
| -------- | ------------------------------ | ------------------------------------------- |
| integer  | `42` `0xff` `0o17` `0b101`     | [`Int64`](Integers.md), or the integer type wanted |
| float    | `1.5` `1e9` `2.5e-3` `0x1.8p3` | [`Float64`, or `Float32`](FloatingPoint.md) |
| Bool     | `true` `false`, and `0` `1` where one is wanted | [`Bool`](Bool.md#a-bit)    |
| nil      | `nil`                          | [`T?`, or `Nil`](Optional.md#nil)           |
| text     | `"text"` `"""text"""` `` `n is ${n}` `` | [`Text`](Text.md)                           |
| bytes    | `'bytes'` `'''bytes'''`        | [`Bytes`](Bytes.md)                         |
| one byte | `'a'` `'\t'` `'\x9f'`          | [`Byte`](Bytes.md#byte), where one is wanted |
| array    | `[1, 2, 3]` `[]` `[...xs, 4]`  | [`[T]`](Array.md)                           |
| map      | `["a": 1, "b": 2]` `[:]` `[...m, "c": 3]` | [`[K:V]`](Dict.md)                          |
| set      | `[3:, 1:]` `[:]`               | [`[T:]`](Set.md)                            |
| tuple    | `(1, "one")` `(x: 1, y: 2)`    | [`(A, B)`](Tuple.md)                        |
| nothing  | `()`                           | `()`                                        |
| function | `{ x in x + 1 }` `{ $0 + 1 }`  | [`(A):R`](Function.md)                      |
| regexp   | `/a+b?/` `/\w+/i`             | [`RegExp`](RegExp.md)                       |

## Numbers

```typescript
let main() {
  say("0: ", 42)
  say("1: ", 0xff)
  say("2: ", 0o17)
  say("3: ", 0b101)
  say("4: ", -5)
  say("5: ", 9_223_372_036_854_775_807)
  say("6: ", 1_000_000)
  say("7: ", 0xffff_ffff)
  say("8: ", 1.5)
  say("9: ", 6.02e23)
  say("10: ", 2.5e-3)
  say("11: ", 0x1.8p3)
  let single:F32 = 0.1
  say("12: ", single)
  say("13: ", 0.1)
}
```

```text
0: 42
1: 255
2: 15
3: 5
4: -5
5: 9223372036854775807
6: 1000000
7: 4294967295
8: 1.5
9: 6.02e+23
10: 0.0025
11: 12.0
12: 0.1
13: 0.1
```

- An integer is decimal or, after `0x`, `0o` or `0b`, hexadecimal, octal
  or binary; the letter may be a capital. The largest is
  9223372036854775807; one more is an error. Octal and binary write
  integers only: `0o1.5` is an error, and only a [hex
  float](FloatingPoint.md) is a float in another base.
- A minus sign is not part of a number: `-5` is the operator `-` applied to `5`.
  The smallest integer is written `-9223372036854775808` all the same,
  though the number after its `-` is an error alone.
- A float has a point with a digit on both sides, an exponent after `e`, or
  both: `1.5`, `1e9`, `2.5e-3`. `1.` and `.5` are not floats.
- A hex float is hex digits with an optional point, then `p` and a power of two
  in decimal: `0x1.8p3` is 1.5 × 2³. The `p` is required. It names a float
  exactly.
- A float literal is a `Float32` where one is wanted and a `Float64` where
  nothing says. It is rounded once to the nearest float of that type, a tie
  going to the even one, and one too large for the type is an error. So
  `single` above is not the `Float64` `0.1`, though each is written `0.1`:
  `F64(single)` is 0.10000000149011612.
- A `_` may stand between two digits, to group them: `1_000_000`,
  `0xffff_ffff`, `0b1010_1010`, `6.022_140_76e23`, `1e1_0`. It changes
  nothing. It goes between digits only, so `1_`, `1_.5`, `1e_5` and
  `0x_ff` are errors.
- An integer with `n` right after it, `42n`, `0xffn` or `0b101n`, is a
  [`BigInt`](BigInt.md), of as many digits as are written.
- A zero before decimal digits means nothing, `017` is seventeen, and no
  other suffix picks a type.

## Bool and text

```typescript
let main() {
  say("0: ", true)
  say("1: ", false)
  say("2: ", "plain text")
  say("3: ", "a tab\tand \"quotes\"")
  say("4: ", 'bytes: \x41\x42')
  say("5: ", '\xe6\xac\xa1'.count)
  say("6: ", "".count)
}
```

```text
0: true
1: false
2: plain text
3: a tab	and "quotes"
4: bytes: AB
5: 3
6: 0
```

Double quotes are a [`Text`](Text.md#literals), and backticks a Text with
values in it, `` `n is ${n}` ``. What is in single quotes is `Bytes`: only
printable ASCII stands for itself, and anything else is an escape. `'''`
begins one of several lines, and nothing inside is worked out: join pieces
with `++`. [Bytes.md](Bytes.md#escapes) has the rules.

| Escape | Byte                |
| ------ | ------------------- |
| `\n`   | 10, line feed       |
| `\t`   | 9, tab              |
| `\r`   | 13, carriage return |
| `\0`   | 0                   |
| `\\`   | a backslash         |
| `\'`   | a single quote      |
| `\"`   | a double quote      |
| `\xNN` | the byte `NN`, hex  |

## Texts and Unicode

```typescript
let main() {
  say("0: ", "café, 次, 😀")
  say("1: ", "caf\u{e9}, \u{6B21}, \u{1F600}")
  say("2: ", "café".bytes.count)
  let n = 3
  say("3: ", `n is ${n}, \`quoted\`, \$5`)
  say("4: ", "tab\t次\n".escaped())
}
```

```text
0: café, 次, 😀
1: café, 次, 😀
2: 5
3: n is 3, `quoted`, $5
4: tab\t\u{6b21}\n
```

Text in double quotes is a [`Text`](Text.md): Unicode text, held as
its UTF-8. Anything that is UTF-8 stands for itself between the quotes,
`"é"`, `"次"` and `"😀"` among them; a control character, `\` and the
quote that would end the literal are written as escapes. `"""` begins
one of several lines, and backticks a template, a Text with the text of
values in it, `` `n is ${n}` ``.

| Escape          | Code point                                      |
| --------------- | ----------------------------------------------- |
| `\n`            | 10, line feed                                   |
| `\t`            | 9, tab                                          |
| `\r`            | 13, carriage return                             |
| `\0`            | 0                                               |
| `\\`            | a backslash                                     |
| `\'`            | a single quote                                  |
| `\"`            | a double quote                                  |
| `` \` ``        | a backtick                                      |
| `\$`            | a dollar sign                                   |
| `\u{H}`         | the code point `H`, one to six hex digits       |

- `\u{...}` takes one to six hex digits, in either case: `\u{e9}`,
  `\u{00E9}` and `\u{0000e9}` are all `é`. A surrogate, `\u{D800}` to
  `\u{DFFF}`, and anything past `\u{10FFFF}` are errors: a Text holds
  only code points that UTF-8 can.
- There is no `\x` in a Text: a byte alone is not text. `"\xe9"` is an
  error that points to `"\u{e9}"`.
- A control character is always an escape, but a line end in `"""` and
  in a template.
- `` \` `` and `\$` are needed only in a template, and mean the same
  everywhere.
- `s.escaped()` writes a Text the way a literal does, with `\u{...}` for
  each code point past U+007E, and `s.unescaped()` reads it back: see
  [Text.md](Text.md#escaping-and-uris).
- stage0 has no Text literals: they are read by the compiler written in
  tsugi alone. See [Text.md](Text.md#stage0).

## Regular expressions

`/pattern/switches` is a [`RegExp`](RegExp.md), checked when the program
is compiled. A `/` begins one where a value is wanted, and divides after a
value, so `a / b` is still division.

```typescript
let main() {
  if let m = /(\d+)-(\d+)/.exec("10-20") { say("0: ", m.captures) }
  say("1: ", /hello/i.test("Hello"))
  say("2: ", /./b)
}
```

```text
0: [some("10-20"), some("10"), some("20")]
1: true
2: /./b
```

## Arrays, maps and tuples

```typescript
let main() {
  say("0: ", [1, 2, 3])
  say("1: ", [[1], [2, 3]])
  say("2: ", ["one": 1, "two": 2])
  say("3: ", (1, "one"))
  say("4: ", (name: "tsugi", value: 42).value)
  let none:[I64] = []
  let empty:[Text:I64] = [:]
  say("5: ", none.count + empty.count)
  let trailing = [
    1,
    2,
  ]
  say("6: ", trailing)
}
```

```text
0: [1, 2, 3]
1: [[1], [2, 3]]
2: ["one": 1, "two": 2]
3: (1, "one")
4: 42
5: 0
6: [1, 2]
```

- All elements of an array are of one type, as are all keys of a map and all its
  values. A key written twice keeps its last value.
- `[]` and `[:]` have nothing to say what they hold, so the context must: a
  declared type, a parameter, a field.
- A tuple has two to eight members. `(x)` is just `x`, and `()` is the one value
  of the type `()`.
- A comma may follow the last item, so a list can be written a line each.
- The values are worked out from left to right.

## Functions

```typescript
let apply(f:(I64):I64, x:I64):I64 { f(x) }

let main() {
  let double = { (x:I64) in x * 2 }
  say("0: ", double(21))
  say("1: ", apply({ x in x + 1 }, 41))
  let base = 40
  say("2: ", apply({ x in x + base }, 2))
}
```

```text
0: 42
1: 42
2: 42
```

`{ x, y in body }` is a function value, and so is `{ $0 + $1 }`, whose
parameters have no names. A parameter's type comes from the context, or is
written: `{ (x:I64, y:I64):I64 in body }`. The body may use the variables
around it. See [Function.md](Function.md).

## Values that are not literals

A struct and a choice of a union are made by name, not by a
literal form: `Point(1, 2)`, `Point { x: 1, y: 2 }`, `.some(1)`. See
[struct.md](struct.md) and [union.md](union.md). `nil` is the one exception: it is the empty optional
where an optional is wanted, and otherwise the value of
[`Nil`](Optional.md#nil).

## A type made of what is written out

A literal is of its own type: `1` is an integer and `"a"` a Text. Where
another type is wanted, and that type has the function for it, the
literal is given to that function and is what it makes:

| Written                                    | The function           | Takes      |
| ------------------------------------------ | ---------------------- | ---------- |
| a number with no point: `7`, `-7`, `1 + 2` | `::fromIntegerLiteral` | an integer |
| a number with one: `2.5`, `-0.5`           | `::fromFloatLiteral`   | a float    |
| one with an `n`: `7n`, `-7n`, `1n + 2n`   | `::fromBigIntLiteral`  | a `BigInt` |
| `true`, `false`                            | `::fromBoolLiteral`    | a `Bool`   |
| `"text"`, or a template                    | `::fromTextLiteral`    | a `Text`   |
| `'bytes'`                                  | `::fromBytesLiteral`   | `Bytes`    |
| `[a, b]`, `[]`                             | `::fromArrayLiteral`   | an array   |
| `[key: value]`, `[:]`                      | `::fromMapLiteral`     | a map      |

[`JSON`](JSON.md#written-in-the-program) and
[`SION`](SION.md#written-in-the-program) have them, so
`let j:JSON = ["a": [1, true]]` is a JSON. [`BigInt`](BigInt.md) and
`GaussianInt` have the one for an integer, `let x:BigInt = 1`, and
[`Complex`](Complex.md) the one for a float, `let z:Complex<F64> = 1.5`.
A type of the program's own has them by declaring them:

```typescript
union Money { .cents(I64) }

extend Money {
  let ::fromIntegerLiteral(n:I64):Money { .cents(n * 100) }
  let ::fromFloatLiteral(x:F64):Money { .cents(I64(x * 100.0)) }
  let ::fromArrayLiteral(items:[Money]):Money { .cents(total(items)) }
}

let total(of:[Money]):I64 {
  of.reduce(0) { sum, each in sum + match each { .cents(n) => n } }
}

let main() {
  let price:Money = 3
  say("0: ", total([price, 2.5, [1, 1]]))
  say("1: ", total([Money(integerLiteral: 1)]))
}
```

```text
0: 750
1: 100
```

- A type is wanted where it is written or known: the type a variable
  or a field is declared with, a parameter's, what a function returns,
  the other side of `==`, and what is assigned to.
- The literal is then what the function's parameter wants. So the items
  of `[a, b]` are wanted as the items of that array, and what is written
  inside is made the same way, as deep as it goes.
- Only what is written out is made: a variable that holds a number is
  the number, and `let n = 1; let m:Money = n` is an error.
- Where the type has parameters, the literal is of the type they make
  the function take: `1.5` where a `Complex<F32>` is wanted is a
  `Float32`.
- Where an optional of the type is wanted, so is the type:
  `let m:Money? = 3` is `.some(3)`, as `let n:I64? = 3` is. A `nil` there
  is that of the optional.
- The functions are functions like any other, and
  `Money(integerLiteral: 1)` is `Money::fromIntegerLiteral(1)`, [as
  with any label](reference.md#structs).
