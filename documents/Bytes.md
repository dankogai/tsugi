# Bytes

`Bytes` is a sequence of bytes, each an integer from 0 to 255. It is also
what text is: a literal in double quotes is the UTF-8 bytes of what was
written. There is no `String` yet; the name is reserved for a type that
knows about Unicode.

```tsugi
let main() {
  let s = "tsugi"
  say(s.count)
  say(s[0])
  say(s.slice(1, 3))
  say(s ++ " " ++ "次")
  say("次".count)
  var shout = bytes([72, 105])
  shout[1] = 73
  shout ++= "!"
  say(shout)
  for b in "abc" { print(b - 96) }
  say("")
  say("tab\there, quote \", byte \x41")
}
```

```text
5
116
su
tsugi 次
3
HI!
123
tab	here, quote ", byte A
```

- `s.count` is the number of bytes, not of characters: `"次"` is three.
- `s[i]` is the byte at `i` as an `Int64`, counted from zero. `s[i] = v`
  stores one.
- `s.slice(a, b)` is a new `Bytes` of the bytes from `a` up to but not
  including `b`.
- `a ++ b` joins two into a new one, and `a ++= b` is `a = a ++ b`.
- `bytes(xs)` makes one of an array of integers.
- `for b in s` gives each byte in turn.

## Escapes

| Escape | Byte                |
| ------ | ------------------- |
| `\n`   | 10, line feed       |
| `\t`   | 9, tab              |
| `\r`   | 13, carriage return |
| `\0`   | 0                   |
| `\\`   | a backslash         |
| `\"`   | a double quote      |
| `\xNN` | the byte `NN`, hex  |

A literal cannot span lines.

## Text

These functions work on bytes: nothing here knows about UTF-8 or about
upper and lower case.

| Function               | Result    | Does                                              |
| ---------------------- | --------- | ------------------------------------------------- |
| `s.startsWith(part)`   | `Bool`    | whether `s` begins with `part`                    |
| `s.endsWith(part)`     | `Bool`    | whether `s` ends with `part`                      |
| `s.find(part)`         | `I64?`    | the index where `part` first appears in `s`       |
| `s.findFrom(part, i)`  | `I64?`    | the same, looking only at index `i` and after     |
| `s.split(sep)`         | `[Bytes]` | the pieces of `s` between each `sep`              |
| `s.lines()`            | `[Bytes]` | the lines of `s`, without their line ends         |
| `sep.join(parts)`      | `Bytes`   | `parts` one after another with `sep` between them |
| `s.trim()`             | `Bytes`   | `s` without the white space at either end         |

```tsugi
let main() {
  let line = "  name = tsugi  "
  let parts = line.trim().split(" = ")
  say(parts)
  say(parts[0].startsWith("na"))
  say(line.find("="))
  say(line.find("?"))
  say(line.findFrom(" ", 3))
  say(", ".join(["a", "b", "c"]))
  say(",a,".split(","))
  say("one\ntwo\r\nthree\n".lines())
}
```

```text
[name, tsugi]
true
some(7)
nil
some(6)
a, b, c
[, a, ]
[one, two, three]
```

- An empty `part` is at the start, at the end, and found wherever the
  search begins. A negative `i` counts as 0.
- `split` always gives one more piece than there are separators, so pieces
  may be empty. An empty `sep` separates nothing: the result is `[s]`.
- `lines` ends a line at each `\n` and also drops a `\r` just before it.
  Text that ends in `\n` has no empty line after it.
- White space for `trim` is the space and bytes 9 to 13.

## Text and other types

```tsugi
let main() {
  let n = 42
  say("n is " ++ n.text())
  say("pi is about " ++ 3.14.text())
  say("ready: " ++ true.text())
  say(Int64::parse("42") ?? 0)
  say(F64("2.5e3"))
}
```

```text
n is 42
pi is about 3.1400000000000001
ready: true
42
2500
```

Everything `Printable` has `x.text()`, which is what `say(x)` writes.
[`Int64::parse`](Integers.md) and [`F64(text)`](FloatingPoint.md) read
numbers back.

## Comparing

```tsugi
let main() {
  let a = "pear"
  let b = "pear"
  say(a == b)
  say(a === b)
  say("apple" < "pear")
  say("pea" < "pear")
  let c = a
  c[0] = 98
  say(a)
  say(a === c)
}
```

```text
true
false
true
true
bear
true
```

- `==` holds when the bytes are the same, and `<` compares byte by byte,
  a prefix coming first.
- `Bytes` is a **reference**: binding one to another name does not copy
  it, and a store through one name is seen through the other, as `a` and
  `c` show. `===` asks whether two are the very same object.
- `Bytes` is `Hashable`, so it can be the key of a [map](Map.md). One that
  is a key must not be changed while it is in the map.
- There are no patterns for `Bytes`: a value of it cannot be matched on.

## Traps

| Operation       | Traps when                                 |
| --------------- | ------------------------------------------ |
| `s[i]`          | `i` is negative or not less than `s.count` |
| `s[i] = v`      | the same, or `v` is not in 0..255          |
| `s.slice(a, b)` | not `0 <= a <= b <= s.count`               |
| `bytes(xs)`     | an element is not in 0..255                |
