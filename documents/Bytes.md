# Bytes

`Bytes` is another name of `[Byte]`, an [array](Array.md) of [`Byte`s](#byte),
as a `Uint8Array` is in JavaScript: what is in a file or on the wire, before
anything is assumed about what it means. A literal in single quotes,
`'bytes'`, is the bytes that were written. For words there is
[`Text`](Text.md), in double quotes, which knows about Unicode.

```typescript
let main() {
  let s = 'tsugi'
  say("0: ", s.count)
  say("1: ", s[0])
  say("2: ", s.sliced(1, 3))
  say("3: ", (s ++ ' ' ++ '\xe6\xac\xa1').escaped())
  say("4: ", '\xe6\xac\xa1'.count)
  var shout:Bytes = [72, 105].map { Byte($0) }
  shout[1] = 'I'
  shout.push('!')
  shout ++= '?'
  say("5: ", shout)
  for b in 'abc' { print(b.u8 - 96) }
  say('')
  say("6: ", 'tab\there, quote ", byte \x41')
}
```

```text
0: 5
1: t
2: su
3: tsugi \xe6\xac\xa1
4: 3
5: HI!?
123
6: tab	here, quote ", byte A
```

- `s.count` is the number of bytes, not of graphemes: `'\xe6\xac\xa1'` is three.
- `s[i]` is the `Byte` at `i`, counted from zero, and `s[-1]` the last:
  an index below 0 counts from the end, as of an
  [array](Array.md).
- **All that an array has, Bytes have**: `s[i] = v`, `s.push(b)`, `s.pop()`,
  `s.shift()`, `s.splice(a, b)`, `s.sort()` and the rest of
  [Array](Array.md) change a `var`, and a copy of it is a value of its own.
  An array worked out byte by byte is Bytes: `let s:Bytes = xs` needs
  nothing said of a `[Byte]`, and `['a', 'b'] == 'ab'` there.
- `s.sliced(a, b)` is a new `Bytes` of the bytes from `a` up to but not
  including `b`, and so is `s[a ..< b]`, with a
  [range](Range.md#a-slice); `s[a ... b]` includes `b`. A `b` below 0
  counts from the end: `s.sliced(1, -1)`.
- `a ++ b` joins two into a new one, and `a ++= b` is `a = a ++ b`.
  A `var`, or a field or an element of one, that is given more by `++=` keeps
  room at its end to grow into, so that Bytes built a piece at a time take as
  long as the pieces, not the square of the whole.
- Bytes differ from other arrays in how they are written: `say('ab')` is
  `ab`, not `[a, b]`, and in what they have besides: all that is below.
- `for b in s` gives each byte in turn. `Bytes` is a
  [sequence](Sequence.md) of its bytes, so it has `map`, `filter`,
  `reduce` and `flatMap` too: `'abc'.map { $0.u8 - 96 }` is a `[U8]`,
  `[1, 2, 3]`.

## Byte

A `Byte` is one element of a `Bytes`. It is not a number: it prints as
the ASCII it stands for, and there is no arithmetic on it. Its
number is `b.u8`, a [`U8`](Integers.md#other-sizes), and `n.byte` is the
byte of a `U8`. It is written as a literal of one byte, `'a'`, where a
`Byte` is wanted.

```typescript
let upper(s:Bytes):Bytes {
  s.map { b in if b >= 'a' && b <= 'z' { (b.u8 - 32).byte } else { b } }
}

let kind(b:Byte):Bytes {
  match b {
    ' ' => 'a space',
    '\n' => 'a new line',
    '\x9f' => 'past ASCII',
    _ => 'another',
  }
}

let main() {
  let s = 'tsugi'
  say("0: ", s[0])
  say("1: ", s[0].u8)
  say("2: ", s[0].u8.byte)
  say("3: ", s.map { $0 })
  say("4: ", s.map { $0.u8 })
  say("5: ", s[0] == 't')
  say("6: ", s[0] < s[1])
  say("7: ", Byte(65))
  say("8: ", I64(s[0]) + 1)
  say("9: ", upper(s))
  say("10: ", (s[0].u8.bits, s[0].u8.bits[2]))
  var n = Byte(65).u8
  n.bits[1].flip()
  n.bits[5] = true
  say("11: ", n.byte)
  let tab:Byte = '\t'
  var word:[Byte] = ['o', 'k']
  word.push('!')
  say("12: ", (tab.u8, word, kind(' '), kind(s[1])))
  say("13: ", ('a'.count, 'a'[0] == 'a'))
  say("14: ", (Byte('a'), Byte('a').advanced(by: 2), Byte('a') == s[0]))
}
```

```text
0: t
1: 116
2: t
3: tsugi
4: [116, 115, 117, 103, 105]
5: true
6: false
7: A
8: 117
9: TSUGI
10: ([false, false, true, false, true, true, true, false], true)
11: c
12: (9, 'ok!', 'a space', 'another')
13: (1, true)
14: (97, 99, false)
```

| Written    | Result  | Does                                                |
| ---------- | ------- | --------------------------------------------------- |
| `b.u8`     | `UInt8` | the number of the byte, 0 to 255                    |
| `n.byte`   | `Byte`  | the byte whose number is `n`, a `UInt8`             |
| `Byte(n)`  | `Byte`  | the same of any integer; traps unless 0 to 255      |
| `Byte('a')` | `Byte` | the byte that a literal of one byte is              |
| `I64(b)`   | `Int64` | the number as any integer type: `U8(b)`, `U32(b)`   |
| `b.toText()` | `Text`  | the one byte, which is also what `say(b)` writes; ASCII only |
| `b.u8.bits` | `Bits<UInt8>` | the eight bits of its number as Bools, the lowest first |

- A `Byte` is `Equatable`, `Comparable`, `Hashable` and `Textable`, so
  bytes can be compared, sorted, and be the keys of a map or the
  elements of a set.
- A literal of one byte is a `Byte` where one is wanted: in
  `let b:Byte = 'a'`, beside a `Byte` in `b == 'a'` and `'a' <= b`, as an
  argument, an element of a `[Byte]`, a key or a field. It takes the
  [escapes](#escapes) a `Bytes` takes: `'\t'`, `'\x9f'`, `'\''`. Where
  nothing wants a `Byte` it is the `Bytes` it always was: `'a'.count` is
  1, and `'a'[0]` is its byte, as `Byte(97)` is.
- `Byte('a')` says it outright, where nothing else does: a `Byte` to
  call a function of, `Byte('a').advanced(by: 1)`, or the only argument
  of a generic function, `after(Byte('a'))`. It takes a literal, of one
  byte: `Byte(s)` of a `Bytes` that is not written there is an error.
- Among the arguments of a generic function a literal of one byte takes
  the type of an argument after it, as a number written out does:
  `same('t', b)` with `b` a `Byte` compares two Bytes. See the
  [reference](reference.md#type-inference).
- One byte it must be: `let b:Byte = 'ab'` is an error, and so are `''`
  and what is past ASCII written as itself, which is more than one
  byte.
- It is a pattern too: `match b { 'a' => ..., '\n' => ..., _ => ... }`.
  On a `Byte` it is that `Byte`, and on a `Bytes` the
  [Bytes of one byte](#a-pattern). A `match` on a `Byte` needs its
  catch-all unless ranges cover the rest.
- `'a'...'z'` is a [range of Bytes](Range.md#bytes), a value and a
  pattern: `('a'...'z').has(b)`, `for b in 'a'...'z'`,
  `match b { '0'...'9' => ..., _ => ... }`.
- A `Byte` is no integer: it has no arithmetic, and no `bits` of its
  own. Its number has them, as
  [every integer](Integers.md#one-by-one) has: `b.u8.bits[i]` is the
  one worth 2^i, with `i` from 0 to 7. To change one, change the
  number and make a `Byte` of it: `var n = b.u8`, `n.bits[5] = true`,
  `n.byte`.
- Any byte can be held, not only those of ASCII: `'\xe6\xac\xa1'[0].u8` is 230.
  But only ASCII is text: `say(b)` of a byte past `~`, 0x7e, traps, as
  it does for [Bytes](#text-and-other-types).

## Escapes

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

- Between the quotes only printable ASCII stands for itself, the space
  to `~`. Every other byte is written as an escape: a tab is `\t`, and
  `次` is `'\xe6\xac\xa1'`, its three bytes of UTF-8. There is no `\u`.
- A `"` needs no escape, and a `'` is `\'`.
- `'''` begins a literal of several lines, which ends at the next `'''`.
  Each line end in it is one byte, 10, and a `\` at the end of a line
  joins it to the next. One or two `'` in it are themselves.
- `"..."` and `"""..."""` are a [`Text`](Text.md), not Bytes.
  `Text::fromUTF8(bytes)` makes one of Bytes, and `s.bytes` gives the
  Bytes of one.
- `bs.escaped()` writes Bytes as a literal would, with `\xNN` for a byte
  that is not printable ASCII, and `bs.unescaped()` reads that back, as a
  `Bytes?` that is `nil` for an escape that is not one of these.

```typescript
let main() {
  say("0: ", 'tab\t\xe6\xac\xa1\n'.escaped())
  say("1: ", 'tab\\t\\x41!'.unescaped())
  say("2: ", '\\q'.unescaped())
  say("3: ", 'it\'s "quoted"')
  say("4: ", '\xe6\xac\xa1'.count)
  let poem = '''roses are red
  violets are 'blue'
'''
  print(poem)
  say("5: ", poem.lines())
  say("6: ", '''joined \
to this''')
}
```

```text
0: tab\t\xe6\xac\xa1\n
1: some('tab\tA!')
2: nil
3: it's "quoted"
4: 3
roses are red
  violets are 'blue'
5: ['roses are red', '  violets are \'blue\'']
6: joined to this
```

## Text

These functions work on bytes: nothing here knows about UTF-8 or about
upper and lower case. A [`RegExp`](RegExp.md) matches `Bytes` too, as
graphemes in UTF-8 or, with `/.../b`, as bytes.

| Function                 | Result    | Does                                            |
| ------------------------ | --------- | ----------------------------------------------- |
| `s.startsWith(part)`     | `Bool`    | whether `s` begins with `part`                  |
| `s.endsWith(part)`       | `Bool`    | whether `s` ends with `part`                    |
| `s.includes(part)`       | `Bool`    | whether `part` is anywhere in `s`               |
| `s.indexOf(part)`        | `I64?`    | the index where `part` first appears in `s`     |
| `s.indexOf(part, from: i)` | `I64?`  | the same, looking only at index `i` and after   |
| `s.lastIndexOf(part)`    | `I64?`    | the index where it last appears                 |
| `s.splitted(separator: sep)` | `[Bytes]` | the pieces of `s` between each `sep`        |
| `s.lines()`              | `[Bytes]` | the lines of `s`, without their line ends       |
| `parts.joined(separator: sep)` | `Bytes` | `parts` one after another with `sep` between them, or with nothing if it is left out |
| `s.trimmed()`               | `Bytes`   | `s` without the white space at either end       |
| `s.reversed()`           | `Bytes`   | the bytes of `s`, the last first                |
| `s.sorted(by: f)`        | `Bytes`   | the bytes of `s` in the order `f` says          |
| `s.sorted()`             | `Bytes`   | the bytes of `s` from the least up              |

- `separator:` may be left out: `s.splitted(',')`.
- `part` and `sep` are Bytes or a `Byte`: `s.indexOf('=')`, and
  `s.indexOf(b)` of a `Byte` `b`.
- `sorted` is as for [any sequence](Sequence.md#in-order):
  `f(a, b)` is whether `a` goes before `b`. `s.min` and `s.max` are a
  `Byte?`.

```typescript
let main() {
  let line = '  name = tsugi  '
  let parts = line.trimmed().splitted(' = ')
  say("0: ", parts)
  say("1: ", parts[0].startsWith('na'))
  say("2: ", line.indexOf('='))
  say("3: ", line.indexOf('?'))
  say("4: ", line.indexOf(' ', from: 3))
  say("5: ", ['a', 'b', 'c'].joined(separator: ', '))
  say("6: ", ',a,'.splitted(','))
  say("7: ", 'one\ntwo\r\nthree\n'.lines())
}
```

```text
0: ['name', 'tsugi']
1: true
2: some(7)
3: nil
4: some(6)
5: a, b, c
6: ['', 'a', '']
7: ['one', 'two', 'three']
```

- An empty `part` is at the start, at the end, and found wherever the
  search begins. A negative `i` counts as 0.
- `split` always gives one more piece than there are separators, so pieces
  may be empty. An empty `sep` separates nothing: the result is `[s]`.
- `lines` ends a line at each `\n` and also drops a `\r` just before it.
  Text that ends in `\n` has no empty line after it.
- White space for `trimmed` is the space and bytes 9 to 13.

## In place

Each of `trimmed`, `reversed`, `sorted`, `sliced`, `escaped` and the others
of an array has a command beside it, which changes a `var`: `s.trim()`,
`s.reverse()`, `s.sort()`, `s.sort(by: f)`, `s.slice(a, b)`, `s.escape()`.
There is none for `unescaped`, which may be `nil`.

```typescript
let main() {
  var s = ' c,a,b '
  s.trim()
  s.reverse()
  say("0: ", s, " ", s.sliced(0, 3), " ", s)
  s.slice(0, 3)
  say("1: ", s)
}
```

```text
0: b,a,c b,a b,a,c
1: b,a
```

## Text and other types

```typescript
let main() {
  let n = 42
  say("0: ", 'n is ' ++ n.toText().bytes)
  say("1: ", 'pi is about ' ++ 3.14.toText().bytes)
  say("2: ", 'ready: ' ++ true.toText().bytes)
  say("3: ", Int64::parse('42') ?? 0)
  say("4: ", F64('2.5e3'))
}
```

```text
0: n is 42
1: pi is about 3.14
2: ready: true
3: 42
4: 2500.0
```

Everything `Textable` has `x.toText()`, a [`Text`](Text.md), which is
what `say(x)` writes; `x.toText().bytes` is its UTF-8, to join to Bytes.
[`I64(text)`](Integers.md#to-and-from-other-types),
[`F64(text)`](FloatingPoint.md#reading-f64text) and the like read numbers
back, and [`Int64::parse`](Integers.md) and
[`F64::parse`](FloatingPoint.md#or-nil-f64parsetext) one that may not be there.

Bytes need not be UTF-8, so the text of Bytes is only for ASCII: `say`,
`print`, `bs.toText()` and `Text(bs)` trap on a byte past `~`, 0x7e.
Write such Bytes as `bs.escaped()`, or make a Text of their UTF-8 with
`Text::fromUTF8(bs)`.

```typescript
let main() {
  let word = 'caf\xc3\xa9'
  say("0: ", word.escaped())
  say("1: ", Text::fromUTF8(word) ?? "")
}
```

```text
0: caf\xc3\xa9
1: café
```

## Base64

```typescript
let main() {
  say("0: ", 'hi?'.toBase64())
  say("1: ", 'hi?'.toBase64(urlsafe: true))
  say("2: ", 'hi'.toBase64(padding: true))
  say("3: ", Bytes(base64: 'aGk_'))
  say("4: ", Bytes::fromBase64('aGk='))
  say("5: ", Bytes(base64: 'aGk'))
  say("6: ", Bytes(base64: 'a'))
}
```

```text
0: aGk/
1: aGk_
2: aGk=
3: some('hi?')
4: some('hi')
5: some('hi')
6: nil
```

- `bs.toBase64(urlsafe: false, padding: false)` is `bs` in base64. With
  `urlsafe: true` it uses `-` and `_` for `+` and `/`, as URLs and file
  names want; with `padding: true` it ends in the `=` that make it a
  multiple of four bytes.
- `Bytes(base64: s)`, the same as `Bytes::fromBase64(s)`, is the Bytes
  that `s` is the base64 of, as a `Bytes?`. It reads either alphabet,
  with the `=` at the end or without. Anything else gives `nil`: a
  byte of neither alphabet, white space and line ends among them,
  `=` anywhere but at the end, the wrong number of them, or a lone digit
  left over at the end.

## Hex

```typescript
let main() {
  say("0: ", 'hi?'.toHex())
  say("1: ", 'hi?'.toHex(uppercase: true))
  say("2: ", Bytes(hex: '68693f'))
  say("3: ", Bytes::fromHex('6A6b'))
  say("4: ", Bytes(hex: '686'))
}
```

```text
0: 68693f
1: 68693F
2: some('hi?')
3: some('jk')
4: nil
```

- `bs.toHex(uppercase: false)` is `bs` in hex, two digits to a byte, in
  lower case unless `uppercase: true`.
- `Bytes(hex: s)`, the same as `Bytes::fromHex(s)`, is the Bytes that `s`
  is the hex of, as a `Bytes?`, its digits in either case. Anything else
  gives `nil`: an odd number of digits, a byte that is not a hex
  digit, white space among them, and a `0x` in front.

## Numbers

The head of an `.iso`, a sound or a picture has numbers in it, each some bytes
long. `T(bytes: b, at: i)`, the same as `T::fromBytes(b, at: i)`, is the number
that the bytes from the place `i` on are, and `n.toBytes()` is the bytes of a
number:

```typescript
let main() {
  let head = 'RIFF\x24\x08\0\0WAVE'
  say("0: ", U32(bytes: head, at: 4))
  say("1: ", U32::fromBytes(head, at: 4, bigEndian: true))
  say("2: ", U16(2084).toBytes().toHex())
  say("2: ", U16(2084).toBytes(bigEndian: true).toHex())
  say("3: ", F32(bytes: '\0\0\xc0\x3f'))
  let data = 'WAVE' ++ U32(16).toBytes() ++ I16(-2).toBytes()
  say("4: ", data.count, " ", I16(bytes: data, at: 8))
}
```

```text
0: 2084
1: 604504064
2: 2408
2: 0824
3: 1.5
4: 10 -2
```

- `T` is a type that a [`Buffer`](Buffer.md#making-one) can hold: `I8` to `I64`,
  `U8` to `U64`, `F32`, `F64`, `Byte` or a vector. It takes the bytes that its
  name says, 4 for a `U32`, and those after them are left alone.
- The lowest byte comes first, as most files and nearly every machine have it.
  With `bigEndian: true` the highest does, as in what goes over a network, a
  PNG or a Java class. In a vector that is so of each lane.
- `at:` is 0 if it is left out. A place where not all of the bytes are there
  [traps](#traps).
- In a function of a `T:Storable`, which is any such type, write `n.toBytes()`
  and `T::fromBytes(b, at: i, bigEndian: false)`, with every argument.
- For many numbers of one type, [read the file into a
  `Buffer`](Buffer.md#from-a-file), which copies nothing one by one.

## Percent-encoding

```typescript
let main() {
  say("0: ", 'a b&c=d/e'.toPercent())
  say("1: ", '100%'.toPercent())
  say("2: ", '/my docs/a b.txt'.toPercent(keep: '/'))
  say("3: ", Bytes(percent: 'a%20b%2fc'))
  say("4: ", Bytes::fromPercent('plain+text'))
  say("5: ", Bytes(percent: '100%'))
}
```

```text
0: a%20b%26c%3Dd%2Fe
1: 100%25
2: /my%20docs/a%20b.txt
3: some('a b/c')
4: some('plain+text')
5: nil
```

- `bs.toPercent()` is `bs` as a URL may hold it: the letters, the digits,
  `-`, `.`, `_` and `~` stay as they are, and every other byte, `/` and a
  space among them, is `%` and its two hex digits in upper case.
  `bs.toPercent(keep: k)` leaves each byte of `k` as it is too: `'/'` for
  a path, whose slashes separate its parts.
- `Bytes(percent: s)`, the same as `Bytes::fromPercent(s)`, is the Bytes
  that `s` encodes, as a `Bytes?`: each `%` and the two hex digits after
  it, in either case, is the byte they are, and every other byte is
  itself, `+` too. A `%` without two hex digits after it gives `nil`.

## Comparing

```typescript
let main() {
  let a = 'pear'
  let b = 'pear'
  say("0: ", a == b)
  say("1: ", a === b)
  say("2: ", 'apple' < 'pear')
  say("3: ", 'pea' < 'pear')
  let c = a
  say("4: ", a === c)
}
```

```text
0: true
1: true
2: true
3: true
4: true
```

- `==` holds when the bytes are the same, and `<` compares byte by byte,
  a prefix coming first.
- Binding Bytes to another name makes no copy until one of them is changed:
  `a` and `c` are the very same object, which is what `===` asks. A literal
  is made once, so that `a` and `b` are the same one too.
- `Bytes` is `Hashable`, so it can be the key of a [map](Dict.md).

## A pattern

A `Bytes` literal is a pattern in `match`: the Bytes that are equal to
it, as `==` has it, fit.

```typescript
let answer(s:Bytes):Bool? {
  match s {
    'yes' => true
    'y' => true
    'no' => false
    '' => false
    _ => nil
  }
}

let route(method:Bytes, path:Bytes):Bytes {
  match (method, path) {
    ('GET', '/') => 'home'
    ('GET', p) => 'page ' ++ p
    ('POST', _) => 'form'
    (_, _) => 'refused'
  }
}

let main() {
  say("0: ", (answer('yes'), answer('y'), answer(''), answer('maybe')))
  say("1: ", (route('GET', '/'), route('GET', '/a'), route('PUT', '/')))
  let found:Bytes? = .some('k')
  say("2: ", match found {
    .some('k') => 'the key',
    .some(_) => 'another',
    nil => 'none',
  })
}
```

```text
0: (some(true), some(true), some(false), nil)
1: ('home', 'page /a', 'refused')
2: the key
```

- The literal is of any length, `''` too, and takes the
  [escapes](#escapes) a literal takes anywhere.
- A `match` on `Bytes` always needs a catch-all arm, `_` or a name: no
  list of literals has every `Bytes` in it.
- Arms are tried in order, each compared in turn. A second one that is equal
  to one before it is never reached, which is an error.
- It nests, in a tuple's pattern or a choice's, and `if let` takes it as
  it takes any pattern.
- What is matched says what a literal of one byte is: on a `Byte` it is
  that [`Byte`](#byte), and there a literal of another length is an
  error; on `Bytes` it is the Bytes of one byte. A
  [range](Range.md#bytes), `'a'...'z'`, matches a `Byte` only.
- A [`Text`](Text.md#a-pattern) is matched by a Text literal, `"yes"`,
  in the same way, and not by a `Bytes` literal.

## Traps

| Operation       | Traps when                                 |
| --------------- | ------------------------------------------ |
| `s[i]`          | not `-s.count <= i < s.count`              |
| `s.sliced(a, b)`, `s[a ..< b]` | not `0 <= a <= b <= s.count`, with `s.count` added to a `b` below 0 |
| `U32(bytes: s, at: i)` and the like | `i` is below 0, or `s` has not all of the bytes from `i` on |
| `say(s)`, `s.toText()`, `Text(s)` | a byte of `s` is past `~`, 0x7e            |
