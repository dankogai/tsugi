# String

A `String` is text that knows about Unicode. It is a sequence of
characters, and a character is what a reader takes for one: a grapheme
cluster, however many code points and bytes it is made of.

```tsugi
let main() {
  let family = "👨‍👩‍👧"
  say(family)
  say(family.count)
  say(family.codepoints.count)
  say(family.bytes.count)

  let name = "世界"
  say(`こんにちは、${name}！ ${name.count} characters`)
  for ch in "né🇯🇵" { print(`[${ch}]`) }
  say("")
  say(name[1])
  say("tsugi 次"[0..<5])
}
```

```text
👨‍👩‍👧
1
5
18
こんにちは、世界！ 2 characters
[n][é][🇯🇵]
界
tsugi
```

[`Bytes`](Bytes.md) is the other kind of text: bytes, in single quotes,
with nothing assumed about what they mean. A `String` is kept as UTF-8
that is always valid, and it is never changed once made.

## stage0

The `String` type is part of the core library, so both compilers have it.
The literals are not: `"..."` and templates are read by the compiler
written in tsugi, `bin/tsugi`, and stage0 stops at the first `"` or
backtick. Its world is ASCII. A program that stage0 must compile makes
its strings of Bytes, `String('caf\xc3\xa9')`, as the compiler's own
source does.

## Literals

| Written       | Is                                                   |
| ------------- | ---------------------------------------------------- |
| `"text"`      | a String, on one line                                |
| `"""text"""`  | a String that may run over several lines             |
| `` `text` ``  | a template: a String with values in it, `${value}`   |

Between the quotes anything that is UTF-8 stands for itself: `"次"`,
`"é"`, `"😀"`. What does not is written as an escape.

| Escape      | Is                                              |
| ----------- | ----------------------------------------------- |
| `\n`        | a line feed                                     |
| `\t`        | a tab                                           |
| `\r`        | a carriage return                               |
| `\0`        | the code point 0                                |
| `\\`        | a backslash                                     |
| `\"` `\'`   | a quote                                         |
| `` \` ``    | a backtick                                      |
| `\$`        | a dollar sign                                   |
| `\u{1F600}` | the code point with that number, in hex         |

- `\u{...}` takes one to six hex digits. A surrogate, `\u{D800}` to
  `\u{DFFF}`, and anything past `\u{10FFFF}` is an error: a String cannot
  hold it.
- There is no `\x`: a byte alone is not text. `"\xe9"` is an error that
  points to `"\u{e9}"`.
- A control character is always an escape, but a line end in `"""` and
  in a template.
- A file that is not UTF-8 between the quotes does not compile.
- `"""` ends at the next `"""`, and a `\` at the end of a line joins it
  to the next, as in [`'''`](Bytes.md#escapes).

```tsugi
let main() {
  say("tab\there, \"quoted\", back\\slash")
  say("\u{e9}\u{6B21}\u{1F600}")
  say("e\u{301}".count)
  say("""one
two \
still two""")
}
```

```text
tab	here, "quoted", back\slash
é次😀
1
one
two still two
```

## Templates

Between backticks, `${value}` is replaced by the text of the value: its
`text()`, so anything [`Printable`](trait.md) can stand there. The
result is a String.

```tsugi
struct Point { .x:I64, .y:I64 }

extend Point:Printable {
  let .text():Bytes { '(' ++ .x.text() ++ ', ' ++ .y.text() ++ ')' }
}

let main() {
  let n = 42
  let who = "世界"
  say(`n is ${n}, twice ${n * 2}`)
  say(`${who} has ${who.count} characters`)
  say(`a point ${Point(1, 2)} and an array ${[n, n + 1]}`)
  say(`nested: ${`inner ${n + 1}`}`)
  say(`cost: \$${n}, and ${'Bytes'} too`)
}
```

```text
n is 42, twice 84
世界 has 2 characters
a point (1, 2) and an array [42, 43]
nested: inner 43
cost: $42, and Bytes too
```

- Any expression goes in `${...}`: a call, a closure, braces of its own,
  another template.
- A `$` not followed by `{` is itself, and `\$` is a `$` before a `{`.
- A template may run over several lines, each line end being part of
  the text.
- Only templates are worked out. `"${n}"` is those four characters.

## Characters

The element of a String is a `Character`: one grapheme cluster, as
[Unicode Standard Annex #29](https://unicode.org/reports/tr29/) defines
it, for Unicode 18.0.

```tsugi
let show(s:String) {
  let sizes = s.map { $0.codepoints.count }
  say(`${s}: ${s.count} characters, of ${sizes} code points`)
}

let main() {
  show("café")
  show("cafe\u{301}")
  show("👍🏽")
  show("🇯🇵🇺🇸")
  show("각")
  show("\u{1100}\u{1161}\u{11A8}")
  show("क्ष")
  show("a\r\nb")
}
```

```text
café: 4 characters, of [1, 1, 1, 1] code points
café: 4 characters, of [1, 1, 1, 2] code points
👍🏽: 1 characters, of [2] code points
🇯🇵🇺🇸: 2 characters, of [2, 2] code points
각: 1 characters, of [1] code points
각: 1 characters, of [3] code points
क्ष: 1 characters, of [3] code points
a
b: 3 characters, of [1, 2, 1] code points
```

| Of a Character `c` | Result       | Is                              |
| ------------------ | ------------ | ------------------------------- |
| `c.codepoints`     | `CodePoints` | its code points                 |
| `c.bytes`          | `Bytes`      | its UTF-8                       |
| `c.string`         | `String`     | the String of that one character |

A Character is `Equatable`, `Comparable`, `Hashable` and `Printable`, as
a String is. There is no literal for one: `"é".first` is a `Character?`.

## Views

A String can be looked at as three things.

| Written        | Is                                   | Elements    |
| -------------- | ------------------------------------ | ----------- |
| `s` itself     | its characters                       | `Character` |
| `s.codepoints` | its code points                      | `U32`       |
| `s.bytes`      | its UTF-8, in `Bytes` of their own   | `Byte`      |

```tsugi
let main() {
  let s = "naïve 👍🏽"
  say(s.count)
  say(s.codepoints.count)
  say(s.bytes.count)
  say(s.codepoints)
  say(s.codepoints.map { $0 > 0x7f })
  say(s.bytes.prefix(4).map { $0.u8 })
}
```

```text
7
8
15
[110, 97, 239, 118, 101, 32, 128077, 127997]
[false, false, true, false, false, false, true, true]
[110, 97, 195, 175]
```

- `s.count` counts characters, and walks the String to do it, every
  time. `s.codepoints.count` and `s.bytes.count` are cheaper, and
  `s.isEmpty` costs nothing.
- `s.codepoints` is a [sequence](Sequence.md) of `U32`, worked out as it
  is walked; `.array()` makes an array of it.
- `s.bytes` is a copy. Changing it does not change the String, which
  nothing does.
- There is no view of UTF-16.

## Making one

| Written                       | Result     | Is                                         |
| ----------------------------- | ---------- | ------------------------------------------ |
| `"..."` and a template        | `String`   | what is written                            |
| `String(x)`                   | `String`   | the text of `x`, which is `Printable`      |
| `String(characters)`          | `String`   | a sequence of `Character`, joined          |
| `String::fromUTF8(bytes)`     | `String?`  | the String of that UTF-8, or `nil`         |
| `String::fromCodePoints(us)`  | `String?`  | the String of a sequence of `U32`, or `nil` |
| `a ++ b`                      | `String`   | one after the other                        |

```tsugi
let main() {
  say(String(42) ++ "!")
  say(String("日本語".shift()))
  say(String("naïve".filter { $0.bytes.count == 1 }))
  say(String::fromUTF8('caf\xc3\xa9'))
  say(String::fromUTF8('caf\xc3'))
  say(String::fromCodePoints([U32(0x6b21), U32(0x1f600)]))
  say(String::fromCodePoints([U32(0xd800)]))
  say(String('caf\xc3').codepoints)
}
```

```text
42!
本語
nave
some(café)
nil
some(次😀)
nil
[99, 97, 102, 65533]
```

- `String(x)` never fails. Where the text of `x` is not UTF-8, as Bytes
  may not be, each byte that belongs to no code point becomes U+FFFD, the
  replacement character. `String::fromUTF8` gives `nil` instead.
- UTF-8 here is the strict kind: no code point in a longer form than it
  needs, no surrogate, nothing past U+10FFFF.
- `String(s)` of a String is that String, and of its characters, the
  same. So `String(s.shift())`, `String(s.filter(keep))` and
  `String(s.lazy.map(f))` are how the functions of a sequence get back
  to a String.
- `a ++ b` joins two Strings, and only those: `"a" ++ 'b'` is an error.
  `s ++= t` is `s = s ++ t`.
- A String is `Printable`, and its `text()` is its UTF-8: that is what
  `say` writes, and what a template takes.

## Comparing

```tsugi
let main() {
  say("café" == "caf\u{e9}")
  say("café" == "cafe\u{301}")
  say("abc" < "abd")
  say("Z" < "a")
  say("z" < "é")
  let ages = ["次": 2, "tsugi": 5]
  say(ages["次"])
}
```

```text
true
false
true
true
true
some(2)
```

- Two Strings are equal when their code points are the same ones. Nothing
  is normalized: `é` as one code point and `e` with an accent after it
  look alike and are not equal.
- `<` orders by code point, which is the order of the UTF-8 bytes.
- A String is `Hashable`: a key of a [map](Map.md), an element of a
  [set](Set.md).

## A sequence

A String is a `Sequence<Character>`, so it has everything
[a sequence has](Sequence.md#what-every-sequence-has).

```tsugi
let main() {
  let s = "tsugi 次"
  say(s.first)
  say(s.prefix(2))
  say(String(s.shift(6)))
  say(s.filter { $0.bytes.count > 1 })
  say(s.enumerated().prefix(2))
  var reversed = ""
  for ch in s { reversed = ch.string ++ reversed }
  say(reversed)
  say(String(s.lazy.filter { $0.string != " " }))
}
```

```text
some(t)
[t, s]
次
[次]
[(0, t), (1, s)]
次 igust
tsugi次
```

## Places and slices

`s[n]` is the character at place `n`, and `s[m..<n]` the String of the
characters at the places of a [range](Range.md). A place is counted in
characters, from zero.

```tsugi
let main() {
  let s = "naïve 👨‍👩‍👧 café"
  say(s.count)
  say(s[2])
  say(s[6])
  say(s[6].codepoints.count)
  say(s[s.count - 1])
  say(s[0..<5])
  say(s[8...11])
  say(s[8...11] == "café")
  let word = 0..<5
  say(`${s[word]} has ${s[word].count} characters`)
  say("🇯🇵🇺🇸"[1])
  say("abc"[1..<1].isEmpty)
  say(s[6...])
  say(s[..<5])
}
```

```text
12
ï
👨‍👩‍👧
5
é
naïve
café
true
naïve has 5 characters
🇺🇸
true
👨‍👩‍👧 café
naïve
```

- `s[n]` is a `Character`, and `s[m..<n]` and `s[m...n]` are Strings, new
  ones.
- The place is an `Int64`, and the range one of `Int64`, a literal or a
  value: `s[word]`.
- A place must be there. `s[n]` traps unless `0 <= n < s.count`, and
  `s[m..<n]` unless `0 <= m <= n <= s.count`, as with an
  [array](Array.md).
- A range with [one end](Range.md#one-end) takes the rest: `s[n...]` is
  from place `n` on, and `s[..<n]` the first `n` characters.
- Finding a place means walking from the start: a character is as many
  bytes as it is. `s[n]` costs as much as `n` characters do, so a loop
  over `s[i]` for every `i` is slow where `for ch in s` is not.
- A String is not changed: `s[0] = c` is an error.
- The views are not indexed. `s.bytes` is `Bytes`, which is, by byte:
  `s.bytes[0]`.

## What a String does not have

- A way of keeping where a character is, so that going back there is
  free.
- Searching, splitting, trimming, and upper and lower case, but for
  what a [`RegExp`](RegExp.md) does: `/é/.test(s)`, `/\s+/.split(s)`.
- Normalization, and so equality that sees `é` and `e` with an accent
  as one.
- A literal for a `Character`, and patterns that are String literals.
- Literals in stage0.

The rules are stated in full in the [reference](reference.md#strings).
