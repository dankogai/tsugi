# Text

A `Text` is text that knows about Unicode. It is a sequence of
graphemes, and a grapheme is what a reader takes for one letter: a
grapheme cluster of Unicode, however many code points and bytes it is made
of. It is not called a character, which in other languages is a byte, a
UTF-16 unit or a code point.

```typescript
let main() {
  let family = "👨‍👩‍👧"
  say("0: ", family)
  say("1: ", family.count)
  say("2: ", family.codePoints.count)
  say("3: ", family.bytes.count)

  let name = "世界"
  say("4: ", `こんにちは、${name}！ ${name.count} graphemes`)
  for ch in "né🇯🇵" { print(`[${ch}]`) }
  say("")
  say("5: ", name[1])
  say("6: ", "tsugi 次"[0..<5])
}
```

```text
0: 👨‍👩‍👧
1: 1
2: 5
3: 18
4: こんにちは、世界！ 2 graphemes
[n][é][🇯🇵]
5: 界
6: tsugi
```

Words are a `Text`. [`Bytes`](Bytes.md), in single quotes, are for bytes:
what is in a file or on the wire, with nothing assumed about what it means.
A `Text` is kept as UTF-8 that is always valid, and it is never changed once
made: like a string of JavaScript's it is one value, not an array of
graphemes. Whatever is done to a variable of it gives the variable another.

`String` is another name of the same type, for those who know it by
that one: `let s:String = "x"` is a `Text`, `String(42)` makes one, and
the compiler says `Text` of either. `Text` is the name that goes with
`.toText()`, which every [`Textable`](trait.md) value has, and which
gives one.

```typescript
let shout(s:String):Text { s.uppercased() ++ "!" }

let main() {
  let a:Text = "tsugi"
  let b:String = shout(a)
  say((b, String(42) == 42.toText()))
}
```

```text
("TSUGI!", true)
```

## stage0

The `Text` type is part of the core library, so both compilers have it.
The literals are not: `"..."` and templates are read by the compiler
written in tsugi, `bin/tsugi`, and stage0 stops at the first `"` or
backtick. Its world is ASCII. A program that stage0 must compile makes
its strings of Bytes: `Text('tea')` of ASCII, and
`Text::fromUTF8('caf\xc3\xa9')` of anything else, as the compiler's
own source does.

## Literals

| Written       | Is                                                   |
| ------------- | ---------------------------------------------------- |
| `"text"`      | a Text, on one line                                  |
| `"""text"""`  | a Text that may run over several lines               |
| `` `text` ``  | a template: a Text with values in it, `${value}`     |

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
  `\u{DFFF}`, and anything past `\u{10FFFF}` is an error: a Text cannot
  hold it.
- There is no `\x`: a byte alone is not text. `"\xe9"` is an error that
  points to `"\u{e9}"`.
- A control character is always an escape, but a line end in `"""` and
  in a template.
- A file that is not UTF-8 between the quotes does not compile.
- `"""` ends at the next `"""`, and a `\` at the end of a line joins it
  to the next, as in [`'''`](Bytes.md#escapes).

```typescript
let main() {
  say("0: ", "tab\there, \"quoted\", back\\slash")
  say("1: ", "\u{e9}\u{6B21}\u{1F600}")
  say("2: ", "e\u{301}".count)
  say("3: ", """one
two \
still two""")
}
```

```text
0: tab	here, "quoted", back\slash
1: é次😀
2: 1
3: one
two still two
```

## Templates

Between backticks, `${value}` is replaced by the text of the value: its
`toText()`, so anything [`Textable`](trait.md) can stand there. The
result is a Text.

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Textable {
  let .toText():Text { `(${.x}, ${.y})` }
}

let main() {
  let n = 42
  let who = "世界"
  say("0: ", `n is ${n}, twice ${n * 2}`)
  say("1: ", `${who} has ${who.count} graphemes`)
  say("2: ", `a point ${Point(1, 2)} and an array ${[n, n + 1]}`)
  say("3: ", `nested: ${`inner ${n + 1}`}`)
  say("4: ", `cost: \$${n}, and ${'Bytes'} too`)
}
```

```text
0: n is 42, twice 84
1: 世界 has 2 graphemes
2: a point (1, 2) and an array [42, 43]
3: nested: inner 43
4: cost: $42, and Bytes too
```

- Any expression goes in `${...}`: a call, a closure, braces of its own,
  another template.
- A `$` not followed by `{` is itself, and `\$` is a `$` before a `{`.
- A template may run over several lines, each line end being part of
  the text.
- Only templates are worked out. `"${n}"` is those four graphemes.

## Graphemes

The element of a Text is a `Grapheme`: one grapheme cluster, as
[Unicode Standard Annex #29](https://unicode.org/reports/tr29/) defines
it, for Unicode 18.0.

```typescript
let show(s:Text) {
  let sizes = s.map { $0.codePoints.count }
  say(`${s}: ${s.count} graphemes, of ${sizes} code points`)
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
café: 4 graphemes, of [1, 1, 1, 1] code points
café: 4 graphemes, of [1, 1, 1, 2] code points
👍🏽: 1 graphemes, of [2] code points
🇯🇵🇺🇸: 2 graphemes, of [2, 2] code points
각: 1 graphemes, of [1] code points
각: 1 graphemes, of [3] code points
क्ष: 1 graphemes, of [3] code points
a
b: 3 graphemes, of [1, 2, 1] code points
```

| Of a Grapheme `c`  | Result       | Is                              |
| ------------------ | ------------ | ------------------------------- |
| `c.codePoints`     | `CodePoints` | its code points                 |
| `c.bytes`          | `Bytes`      | its UTF-8                       |
| `c.string`         | `Text`       | the Text of that one grapheme   |

A Grapheme is `Equatable`, `Comparable`, `Hashable` and `Textable`, as
a Text is.

A Text literal of one grapheme is a `Grapheme` where one is wanted, and
`Grapheme("é")` is one anywhere. Where a Text is wanted, a Grapheme is the
Text of it.

```typescript
let vowel(c:Grapheme):Bool {
  match c { "a" | "e" | "i" | "o" | "u" => true, _ => false }
}

let main() {
  let s = "naïve"
  var counts:[Grapheme:I64] = [:]
  for c in s { counts[c] = (counts[c] ?? 0) + 1 }
  say("0: ", s[0] == "n", " ", counts["a"])
  say("1: ", s.filter { !vowel($0) })
  say("2: ", s[0].string.uppercased() ++ s[1...] ++ s[4])
  say("3: ", s.includes(s[2]), " ", s.splitted(s[2]))
}
```

```text
0: true some(1)
1: ["n", "ï", "v"]
2: Naïvee
3: true ["na", "ve"]
```

- A literal of any other length is an error where a `Grapheme` is wanted.
  Beside one in `c == "ab"`, or in the other side of an `if`, it is a Text,
  and `c` is the Text of it.
- A Text that is not written out is never made a `Grapheme`, as it may be of
  any length: `t[0]` and `t.first` take one from it.
- Only a value becomes a Text so. A `[Grapheme]` is no `[Text]`: that is
  `cs.map { $0.string }`. A function of a Text's own is asked of the Text:
  `c.string.uppercased()`.

## Views

A Text can be looked at as three things.

| Written        | Is                                   | Elements    |
| -------------- | ------------------------------------ | ----------- |
| `s` itself     | its graphemes                        | `Grapheme`  |
| `s.codePoints` | its code points                      | `U32`       |
| `s.bytes`      | its UTF-8, in `Bytes` of their own   | `Byte`      |

```typescript
let main() {
  let s = "naïve 👍🏽"
  say("0: ", s.count)
  say("1: ", s.codePoints.count)
  say("2: ", s.bytes.count)
  say("3: ", s.codePoints)
  say("4: ", s.codePoints.map { $0 > 0x7f })
  say("5: ", s.bytes.prefix(4).map { $0.u8 })
}
```

```text
0: 7
1: 8
2: 15
3: [110, 97, 239, 118, 101, 32, 128077, 127997]
4: [false, false, true, false, false, false, true, true]
5: [110, 97, 195, 175]
```

- `s.count` counts graphemes, and walks the Text to do it once: a Text
  keeps how many it has. `s.bytes.count` costs nothing even then, nor does
  `s.isEmpty`.
- `s.codePoints` is a [sequence](Sequence.md) of `U32`, worked out as it
  is walked; `.toArray()` makes an array of it.
- `s.bytes` is a copy. Changing it does not change the Text, which
  nothing does.
- There is no view of UTF-16.

## Making one

| Written                       | Result     | Is                                         |
| ----------------------------- | ---------- | ------------------------------------------ |
| `"..."` and a template        | `Text`     | what is written                            |
| `Text(x)`                     | `Text`     | `x.toText()`, of `x` that is `Textable`    |
| `Text(graphemes)`             | `Text`     | a sequence of `Grapheme`, joined           |
| `Text::fromUTF8(bytes)`       | `Text?`    | the Text of that UTF-8, or `nil`           |
| `Text::fromCodePoints(u, v)`  | `Text?`    | the Text of those code points, or `nil`    |
| `a ++ b`                      | `Text`     | one after the other                        |

```typescript
let main() {
  say("0: ", Text(42) ++ "!")
  say("1: ", "日本語"[1...])
  say("2: ", Text("naïve".filter { $0.bytes.count == 1 }))
  say("3: ", Text::fromUTF8('caf\xc3\xa9'))
  say("4: ", Text::fromUTF8('caf\xc3'))
  say("5: ", Text::fromCodePoints(0x6b21, 0x1f600))
  say("6: ", Text::fromCodePoints(0xd800))
  say("7: ", Text('plain ASCII'))
}
```

```text
0: 42!
1: 本語
2: nave
3: some("café")
4: nil
5: some("次😀")
6: nil
7: plain ASCII
```

- `Text(x)` is `x.toText()`, which every `Textable` type gives as a
  Text. Of Bytes, that is only for ASCII: a byte past `~`, 0x7e,
  traps, as Bytes need not be UTF-8. `Text::fromUTF8(bytes)` makes a
  Text of any UTF-8, and gives `nil` for what is not;
  [`bytes.escaped()`](Bytes.md#escapes) makes any Bytes ASCII.
- `Text::fromCodePoints` takes any number of `U32`, or one sequence of
  them: `Text::fromCodePoints(s.codePoints)`, `Text::fromCodePoints(65 ... 90)`
  and `Text::fromCodePoints(...us, 0x301)`. It gives `nil` if one is a
  surrogate or past U+10FFFF, and an empty Text for none.
- UTF-8 here is the strict kind: no code point in a longer form than it
  needs, no surrogate, nothing past U+10FFFF.
- `Text(s)` of a Text is that Text, and of its graphemes, the
  same. So `Text(s.filter(keep))` and `Text(s.lazy.map(f))` are how the
  functions of a sequence get back to a Text.
- `a ++ b` joins two Texts, and only those: `"a" ++ 'b'` is an error.
  `s ++= t` is `s = s ++ t`, and quick however long `s` is, a variable, a
  field or an element: a Text that a loop makes piece by piece takes time by
  its length. Whatever else holds what `s` was still does.
- A Text is `Textable`, and its `toText()` is itself: `say` writes its
  UTF-8, and a template takes it as it is.

## Comparing

```typescript
let main() {
  say("0: ", "café" == "caf\u{e9}")
  say("1: ", "café" == "cafe\u{301}")
  say("2: ", "abc" < "abd")
  say("3: ", "Z" < "a")
  say("4: ", "z" < "é")
  let ages = ["次": 2, "tsugi": 5]
  say("5: ", ages["次"])
}
```

```text
0: true
1: false
2: true
3: true
4: true
5: some(2)
```

- Two Texts are equal when their code points are the same ones. Nothing
  is normalized: `é` as one code point and `e` with an accent after it
  look alike and are not equal, but their
  [`.normalized()`](#normalization-and-case) are.
- `<` orders by code point, which is the order of the UTF-8 bytes.
- A Text is `Hashable`: a key of a [map](Dict.md), an element of a
  [set](Set.md).

## A pattern

A Text literal is a pattern in `match`: the Text that is equal to it
fits.

```typescript
let answer(s:Text):Bool? {
  match s {
    "yes" => true
    "はい" => true
    "no" => false
    "いいえ" => false
    _ => nil
  }
}

let route(method:Text, path:Text):Text {
  match (method, path) {
    ("GET", "/") => "home"
    ("GET", p) => `page ${p}`
    ("POST", _) => "form"
    (_, _) => "refused"
  }
}

let main() {
  say("0: ", (answer("yes"), answer("はい"), answer("いいえ"), answer("maybe")))
  say("1: ", (route("GET", "/"), route("GET", "/a"), route("PUT", "/")))
  say("2: ", match "caf\u{e9}" {
    "cafe\u{301}" => "with an accent after",
    "café" => "one code point",
    _ => "neither",
  })
}
```

```text
0: (some(true), some(true), some(false), nil)
1: ("home", "page /a", "refused")
2: one code point
```

- The literal is one in quotes, `"yes"` or `"""yes"""`, with the
  [escapes](#literals) it takes anywhere. A [template](#templates) with
  a `${...}` in it is no pattern: it is worked out, not written.
- Equal is what `==` says, so nothing is normalized here either.
- A `match` on a Text always needs a catch-all arm, `_` or a name: no
  list of literals has every Text in it.
- Arms are tried in order, each compared in turn. It nests, in a tuple's
  pattern or a choice's, and `if let` takes it as it takes any pattern.
- One of a single grapheme matches a [`Grapheme`](#graphemes) as well, and so
  does a [range](Range.md#graphemes) of two, `"a"..."z"`.
- A Text literal matches no Bytes, and a
  [`Bytes` literal](Bytes.md#a-pattern) `Bytes` only:
  `match "yes" { 'yes' => ... }` is an error.

## A sequence

A Text is a `Sequence<Grapheme>`, so it has everything
[a sequence has](Sequence.md#what-every-sequence-has).

```typescript
let main() {
  let s = "tsugi 次"
  say("0: ", s.first)
  say("1: ", s.prefix(2))
  say("2: ", s[6...])
  say("3: ", s.filter { $0.bytes.count > 1 })
  say("4: ", s.enumerated().prefix(2))
  var reversed = ""
  for ch in s { reversed = ch.string ++ reversed }
  say("5: ", reversed)
  say("6: ", Text(s.lazy.filter { $0.string != " " }))
}
```

```text
0: some("t")
1: ["t", "s"]
2: 次
3: ["次"]
4: [(0, "t"), (1, "s")]
5: 次 igust
6: tsugi次
```

## Places and slices

`s[n]` is the grapheme at place `n`, and `s[m..<n]` the Text of the
graphemes at the places of a [range](Range.md). A place is counted in
graphemes, from zero, or from the end if it is below zero: `s[-1]` is
the last.

```typescript
let main() {
  let s = "naïve 👨‍👩‍👧 café"
  say("0: ", s.count)
  say("1: ", s[2])
  say("2: ", s[6])
  say("3: ", s[6].codePoints.count)
  say("4: ", s[-1])
  say("5: ", s[0..<5])
  say("6: ", s[8...11])
  say("7: ", s[8...11] == "café")
  let word = 0..<5
  say("8: ", `${s[word]} has ${s[word].count} graphemes`)
  say("9: ", "🇯🇵🇺🇸"[1])
  say("10: ", "abc"[1..<1].isEmpty)
  say("11: ", s[6...])
  say("12: ", s[..<5])
}
```

```text
0: 12
1: ï
2: 👨‍👩‍👧
3: 5
4: é
5: naïve
6: café
7: true
8: naïve has 5 graphemes
9: 🇺🇸
10: true
11: 👨‍👩‍👧 café
12: naïve
```

- `s[n]` is a `Grapheme`, and `s[m..<n]` and `s[m...n]` are Texts, new
  ones.
- The place is an `Int64`, and the range one of `Int64`, a literal or a
  value: `s[word]`.
- A place must be there. `s[n]` traps unless `-s.count <= n < s.count`, and
  `s[m..<n]` unless `0 <= m <= n <= s.count`, as with an
  [array](Array.md).
- A range with [one end](Range.md#one-end) takes the rest: `s[n...]` is
  from place `n` on, and `s[..<n]` the first `n` graphemes.
- An end below zero counts from the last place, as an index does:
  `s[..< -1]` is all but the last grapheme.
- A grapheme is as many bytes as it is, so finding a place means walking
  to it. A Text keeps the place it was last asked for, and walks on from
  there: a loop over `s[i]` for every `i`, or over `s[i ..< i + 3]`, goes
  through `s` once. A place before that is walked to from the start, so
  going backward is slow in a long Text, and `s.toArray()` is what to go
  about in at random. Where every grapheme is one byte, as in ASCII, any
  place is found at once.
- A Text is not changed: `s[0] = c` is an error.
- The views are not indexed. `s.bytes` is `Bytes`, which is, by byte:
  `s.bytes[0]`.

## Normalization and case

```typescript
let main() {
  let s = "e\u{301} ﬁ 가"
  say("0: ", s.codePoints.count)
  say("1: ", s.normalized().codePoints.count)
  say("2: ", s.normalized(form: .nfd).codePoints.count)
  say("3: ", s.normalized(form: .nfkc))
  say("4: ", "é" == "e\u{301}")
  say("5: ", "é".normalized() == "e\u{301}".normalized())
  say("6: ", "㌀".normalized(form: .nfkc))
  say("7: ", "Straße".uppercased())
  say("8: ", "ΣΊΣΥΦΟΣ".lowercased())
  say("9: ", "Straße".folded() == "STRASSE".folded())
  say("10: ", "İstanbul".lowercased())
  say("11: ", "İstanbul".lowercased(language: 'tr'))
  say("12: ", "istanbul".uppercased(language: 'tr'))
  say("13: ", "ǆemal’s ΌΣΟΣ ﬁle, they're 1st".titled())
  say("14: ", "élan vital".ucfirsted())
  say("15: ", "ÉLAN".lcfirsted())
  say("16: ", "e\u{301}x".graphemes)
}
```

```text
0: 6
1: 5
2: 7
3: é fi 가
4: false
5: true
6: アパート
7: STRASSE
8: σίσυφος
9: true
10: i̇stanbul
11: istanbul
12: İSTANBUL
13: ǅemal’s Όσος File, They're 1st
14: Élan vital
15: éLAN
16: ["é", "x"]
```

| Written                     | Is                                                          |
| --------------------------- | ----------------------------------------------------------- |
| `s.normalized()`            | `s` in normal form C, its graphemes composed                |
| `s.normalized(form: f)`     | in the form `f`: `.nfc`, `.nfd`, `.nfkc` or `.nfkd`         |
| `s.uppercased()`            | `s` in its upper case, by the full case mappings            |
| `s.lowercased()`            | and in its lower                                            |
| `s.folded()`                | and by the full case folding                                |
| `s.titled()`                | each word in title case: its first letter, the rest small   |
| `s.ucfirsted()`             | its first code point in title case, as Perl's `ucfirst`     |
| `s.lcfirsted()`             | its first code point in the lower case, as Perl's `lcfirst` |
| `s.uppercased(language: l)` | in the language `l`: `'tr'`, `'az'` or `'lt'` change it; so with the others above |
| `c.uppercased()` `c.lowercased()` | of a `Grapheme`, a `Text`: `"ß"` gives `"SS"`          |
| `s.graphemes`               | its graphemes in an array, a `[Grapheme]`                   |

- The forms are those of
  [Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/),
  the four choices of `enum NormalForm`. `.nfd` takes each grapheme
  apart, `é` into `e` and a combining acute, and puts the marks in their
  canonical order; `.nfc` takes it apart and puts it together again. `.nfkd`
  and `.nfkc` take apart the compatibility forms too: `ﬁ` becomes `fi`,
  `㌀` `アパート` and `①` `1`.
- Hangul syllables are taken apart and put together by arithmetic. The
  database's NormalizationTest.txt passes whole.
- Text that is all ASCII is in every form, and comes back at once.
- The case mappings are the full ones, of UnicodeData.txt and
  SpecialCasing.txt, which may make one code point more: `ß` is `SS` in
  capitals, `ﬁ` `FI`. The folding is the full one of CaseFolding.txt, so
  `s.folded() == t.folded()` compares two Texts whatever their case,
  `Straße` and `STRASSE` too.
- A capital sigma is a final `ς` in the lower case where a word ends, the
  context SpecialCasing.txt calls Final_Sigma: after a cased letter, and
  before none, passing over what is case-ignorable, such as an
  apostrophe.
- `language` is a tag such as `'tr'` or `'tr-TR'`; only what comes
  before a `-` or `_` counts, in either case. In Turkish and Azeri, `i`
  is `İ` in capitals and `I` is `ı` in small letters, both ways, and
  `fold` follows; in Lithuanian, an `i` keeps its dot under an accent
  above. Any other language, or none, takes only the mappings that hold
  in every language. It is in `Bytes`, as `.category` is.
- A code point's own [`.upper`](#code-points) and the rest map one code
  point to one, as UnicodeData.txt alone does.
- The title case is what a letter is at the start of a word. It is the
  capital but for a few: the digraph `ǆ` is `Ǆ` in capitals and `ǅ` in
  title case, and `ß` is `Ss`, `ﬁ` `Fi`.
- For `title()`, a word begins with a letter, a mark or a number that
  comes after none, passing over what is case-ignorable as the final
  sigma does: `they're` is `They're`, and `1st` stays as it is. The first
  code point of a word goes to the title case and the rest to the lower,
  so a word in capitals is not kept: `wORLD` is `World`.
- `ucfirst()` and `lcfirst()` change the first code point alone, whatever
  it is, and leave the rest as it is.
- The mappings agree with ICU's, which JavaScript's `toUpperCase` and
  `toLocaleLowerCase` are, and the folding and the title case with
  Python's `casefold` and `title`, but for where `title` begins a word.

## Trimming, padding and repeating

```typescript
let main() {
  say("0: ", `[${"\u{3000} 次 \u{a0}\n".trimmed()}]`)
  say("1: ", `[${"  hello  ".trimmedStart()}]`)
  say("2: ", `[${"  hello  ".trimmedEnd()}]`)
  say("3: ", "7".paddedStart(3, with: "0"))
  say("4: ", "abc".paddedEnd(7, with: "-="))
  say("5: ", "次".paddedStart(3))
  say("6: ", "🇯🇵".repeated(3))
  say("7: ", Text("naïve 👨‍👩‍👧".toArray().reversed()))
}
```

```text
0: [次]
1: [hello  ]
2: [  hello]
3: 007
4: abc-=-=
5:   次
6: 🇯🇵🇯🇵🇯🇵
7: 👨‍👩‍👧 evïan
```

| Written                     | Is                                                       |
| --------------------------- | -------------------------------------------------------- |
| `s.trimmed()`                  | without the white space at either end                     |
| `s.trimmedStart()` `s.trimmedEnd()` | without that at the start, or at the end               |
| `s.paddedStart(n, with: f)`    | `n` graphemes long, the graphemes of `f` before it, over and over; `f` is a space unless it says |
| `s.paddedEnd(n, with: f)`      | and after it                                             |
| `s.repeated(n)`               | `s` `n` times over                                       |
| `s.min` `s.max`             | its least and its greatest grapheme, a `Grapheme?`       |
| `s.startsWith(t)` `s.endsWith(t)` | whether `s` begins or ends with the Text `t`       |
| `s.includes(t)`             | whether `t` is anywhere in `s`                           |
| `s.indexOf(t)`              | the place of the first `t` in `s`, an `I64?`             |
| `s.indexOf(t, from: n)`     | the same, of those at the place `n` or later             |
| `s.lastIndexOf(t)`          | the place of the last                                    |
| `s.splitted(separator: sep)` | the pieces of `s` between each `sep`, a `Text` or a `RegExp`: a `[Text]` |
| `s.lines()`                 | the lines of `s`, without their line ends: a `[Text]`    |
| `parts.joined(separator: sep)` | the Texts `parts` with `sep` between each two, or with nothing if it is left out |
| `s.sliced(a, b)`            | the graphemes at `a ..< b`, as `s[a ..< b]`              |

- The names are JavaScript's, in the past tense, since each gives a new
  Text and leaves `s` as it is.
- A line ends in a line feed, with or without a carriage return before it, and
  one at the end begins no line after it, as with [`Bytes`](Bytes.md#text).
- `s[0].uppercased() ++ s[1...]` puts the first grapheme in capitals.
- White space is a grapheme whose code points are all White_Space: the
  space, the tab, the line ends, the no-break space U+00A0, the
  ideographic space U+3000 and the rest. A space with an accent on it is
  one grapheme, and not white space.
- `padStart` and `padEnd` count graphemes: an `é` written as `e` and an
  accent is one. A Text that long already, or a fill that is empty,
  comes back as it is.
- `repeat` with a negative count traps.
- A Text is no array, so it has no `push`, `reversed`, `sorted`, `shuffled`
  or `splice`. `s.toArray()` makes one of its graphemes, and `Text(cs)` joins
  them again: `Text(s.toArray().reversed())` keeps each grapheme whole, `é`
  its accent, and a flag one flag.

## Changing in place

The same name in the present tense, a command, gives a `var` the new Text:
`s.trim()` is `s = s.trimmed()`. The Text it had is as it was, wherever else
it is held.

```typescript
let main() {
  var s = "  hello  "
  s.trim()
  s.uppercase()
  say("0: ", s)
  s.slice(0, 3)
  s.padEnd(5, with: ".")
  say("1: ", s, " ", s.lowercased(), " ", s)
  s.replaceAll(/\./, with: "!")
  say("2: ", s, " ", s.replaced(/!/, with: "?"))
}
```

```text
0: HELLO
1: HEL.. hel.. HEL..
2: HEL!! HEL?!
```

| Changes `s`                                 | Gives a new Text                      |
| ------------------------------------------- | ------------------------------------- |
| `s.trim()` `s.trimStart()` `s.trimEnd()`    | `trimmed` `trimmedStart` `trimmedEnd` |
| `s.padStart(n)` `s.padEnd(n)` `s.repeat(n)` | `paddedStart` `paddedEnd` `repeated`  |
| `s.uppercase()` `s.lowercase()`             | `uppercased` `lowercased`             |
| `s.title()` `s.fold()`                      | `titled` `folded`                     |
| `s.ucfirst()` `s.lcfirst()`                 | `ucfirsted` `lcfirsted`               |
| `s.normalize()`                             | `normalized`                          |
| `s.slice(a, b)`                             | `sliced`, `s[a ..< b]`                |
| `s.escape()`                                | `escaped`                             |
| `s.replace(part, with: t)` `s.replaceAll(part, with: t)` | `replaced` `replacedAll`: the first `part`, or every one, replaced by `t` |
| `s.replaceWith(re, f)` `s.replaceAllWith(re, f)` | `replacedWith` `replacedAllWith`: by [what `f` gives](RegExp.md#replacing) for the match |

- Each takes what the other of its pair does, and gives nothing:
  `let t = s.trim()` is an error, which says to write `trimmed`. There is none
  for `unescaped`, which may be `nil`.
- `part` is a `Text`, found as whole graphemes, or a
  [`RegExp`](RegExp.md#replacing). What takes the place of a `Text` is `t` as
  it is written, and of a match, `t` with its `$&`, `$1` and so on read.
- On a `let`, or on what a call gives, a command is an error, which says
  the other name: `` `trimmed` gives a new one ``.

## Searching

```typescript
let main() {
  let s = "a→b→c, cafe\u{301}"
  say("0: ", s.startsWith("a→"), " ", s.endsWith("c"))
  say("1: ", s.includes("b→c"), " ", s.includes("c→b"))
  say("2: ", s.indexOf("→"), " ", s.indexOf("→", from: 2), " ", s.indexOf("x"))
  say("3: ", s.lastIndexOf("→"))
  say("4: ", s.splitted("→"), " ", "a1b22".splitted(/\d+/))
  say("5: ", s.includes("e"), " ", s.bytes.indexOf('e') != nil)
  say("6: ", s.includes("é"), " ", s.normalized().includes("é"))
  if let i = s.indexOf(", ") { say("7: ", s[..<i]) }
}
```

```text
0: true false
1: true false
2: some(1) some(3) nil
3: some(3)
4: ["a", "b", "c, café"] ["a", "b", ""]
5: false true
6: false true
7: a→b→c
```

- What is found is whole graphemes. The last one of `s` is an `e` and an
  accent, so there is no `e` in it, though there is in its `bytes`; nor is
  one person found in a family of three. A [`RegExp`](RegExp.md) matches
  by graphemes too.
- The texts are compared as they are written. An `é` of one code point and
  one of two are different, as they are to `==`: [normalize](#normalization-and-case)
  both first where either may come.
- A place is counted in graphemes, so `s[i]` and `s[i...]` take it.
- An empty `t` is at the start, at the end and at every place between, but
  an empty `sep` separates nothing.

## Code points

A code point is a `U32`, as `s.codePoints` gives it, and these are what the
Unicode Character Database knows of it.

```typescript
let main() {
  let e = "é".codePoints.toArray()[0]
  say("0: ", e)
  say("1: ", e.name)
  say("2: ", e.category)
  say("3: ", e.upper)
  say("4: ", e.decomposition.codePoints)
  say("5: ", U32(0xfb01).compatibility)
  say("6: ", U32(0x301).combining)
  for c in "a中ア😀".codePoints {
    say("7: ", `${c.name}: ${c.category} ${c.script} ${c.isLetter}`)
  }
  say("8: ", U32(0xac00).name)
  say("9: ", U32(0x20).hasProperty('White_Space'))
}
```

```text
0: 233
1: LATIN SMALL LETTER E WITH ACUTE
2: Ll
3: 201
4: [101, 769]
5: fi
6: 230
7: LATIN SMALL LETTER A: Ll Latin true
7: CJK UNIFIED IDEOGRAPH-4E2D: Lo Han true
7: KATAKANA LETTER A: Lo Katakana true
7: GRINNING FACE: So Common false
8: HANGUL SYLLABLE GA
9: true
```

| On a `U32`          | Is                                                                 |
| ------------------- | ------------------------------------------------------------------ |
| `.name`             | its name, a `Text`: `LATIN SMALL LETTER E WITH ACUTE`; empty where it has none |
| `.category`         | its general category, two letters in `Bytes`: `Lu`, `Ll`, `Nd`, `Zs`, `So` |
| `.isLetter` `.isMark` `.isNumber` `.isPunctuation` `.isSymbol` `.isSpace` | whether that category begins with L, M, N, P, S or Z |
| `.combining`        | its canonical combining class, an `I64`: 0 for a starter, 230 for an acute |
| `.upper` `.lower` `.fold` `.title` | the simple case mappings, a `U32`: itself where there is none |
| `.decomposition`    | its canonical decomposition, as `.nfd` takes it apart, a `Text`; empty where it has none |
| `.compatibility`    | that with the compatibility decompositions too, as `.nfkd` does    |
| `.script`           | its script, by its long name in `Bytes`: `Latin`, `Han`, `Common`, `Unknown` |
| `.hasProperty(name)` | whether it has the binary property `name`, by its name or alias, as `\p{...}` takes them: `'White_Space'`, `'Emoji'`, `'Alpha'`; false for a name there is none of |

- The names of Hangul syllables, and of the CJK, Tangut, Khitan, Nushu
  and other ideographs named by a rule, are made by that rule:
  `CJK UNIFIED IDEOGRAPH-4E2D`, `HANGUL SYLLABLE GA`. Control characters
  have none.
- A surrogate has the category `Cs` and no name. A number past U+10FFFF
  has the category `Cn`, no name and no script, and its case is itself.
- `.hasProperty` and `.script` read the tables that a RegExp's
  [`\p{...}`](RegExp.md) reads.
- The tables are made from the Unicode Character Database, version 18.0,
  by `deno task unicode`; a program carries only those it uses. The
  names take the most room, some 330 KB.

## Escaping, and URIs

```typescript
let main() {
  let s = "tab\t\"quoted\" café 😀"
  say("0: ", s.escaped())
  say("1: ", s.escaped().unescaped() == .some(s))
  say("2: ", "\\u{6B21}\\u{1F600}".unescaped())
  say("3: ", "\\q".unescaped())
  say("4: ", "café & 次".encodeURIComponent())
  say("5: ", "caf%C3%A9%20%26".decodeURIComponent())
  say("6: ", "%E6%AC".decodeURIComponent())
}
```

```text
0: tab\t\"quoted\" caf\u{00e9} \u{01f600}
1: true
2: some("次😀")
3: nil
4: caf%C3%A9%20%26%20%E6%AC%A1
5: some("café &")
6: nil
```

- `s.escaped()` is `s` as a [literal](literals.md#texts-and-unicode) writes it,
  without the quotes, in printable ASCII alone. `\n`, `\t`, `\r`, `\0`,
  `\\`, `\'` and `\"` stand for what they escape. Any other control
  grapheme, and each code point past U+007E, is `\u{XXXX}` in four
  lower-case hex digits, or `\u{XXXXXX}` in six past U+FFFF. A `` ` ``
  and a `$` are left as they are, so what it gives is ready for `"..."`
  but not for a template.
- `s.unescaped()` is the Text that a literal with `s` between its quotes
  would be, as a `Text?`: each escape a literal has is what it stands
  for, `` \` ``, `\$` and `\u{H}` of one to six hex digits in either case
  among them, and everything else is itself. A `\` that begins no escape,
  a `\u{...}` that is a surrogate or past U+10FFFF, and a `\` at the end
  give `nil`. `s.escaped().unescaped()` is always `s`.
- `s.encodeURIComponent()` and `s.decodeURIComponent()` are
  JavaScript's: the first keeps the letters, the digits and `-_.!~*'()`,
  and writes every other byte of the UTF-8 as `%` and two hex digits in
  upper case; the second reads each `%` and two hex digits, in either
  case, as a byte, and gives `nil` where a `%` lacks its digits or the
  bytes are not UTF-8. `+` is itself both ways.
  [`Bytes`](Bytes.md#percent-encoding) has `toPercent()`, which encodes
  `!*'()` too.

## What a Text does not have

- A way of keeping where a grapheme is, so that going back there is
  free.
- Literals in stage0.

The rules are stated in full in the [reference](reference.md#texts).
