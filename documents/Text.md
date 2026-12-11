# Text

A `Text` is text that knows about Unicode. It is a sequence of
characters, and a character is what a reader takes for one: a grapheme
cluster, however many code points and bytes it is made of.

```typescript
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
with nothing assumed about what they mean. A `Text` is kept as UTF-8
that is always valid, and it is never changed once made.

`String` is another name of the same type, for those who know it by
that one: `let s:String = "x"` is a `Text`, `String(42)` makes one, and
the compiler says `Text` of either. `Text` is the name that goes with
`.text()`, which every [`Printable`](trait.md) value has, and which
gives one.

```typescript
let shout(s:String):Text { s.upper() ++ "!" }

let main() {
  let a:Text = "tsugi"
  let b:String = shout(a)
  say((b, String(42) == 42.text()))
}
```

```text
(TSUGI!, true)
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
result is a Text.

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Printable {
  let .text():Text { `(${.x}, ${.y})` }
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

The element of a Text is a `Character`: one grapheme cluster, as
[Unicode Standard Annex #29](https://unicode.org/reports/tr29/) defines
it, for Unicode 18.0.

```typescript
let show(s:Text) {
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
| `c.string`         | `Text`       | the Text of that one character  |

A Character is `Equatable`, `Comparable`, `Hashable` and `Printable`, as
a Text is. There is no literal for one: `"é".first` is a `Character?`.

## Views

A Text can be looked at as three things.

| Written        | Is                                   | Elements    |
| -------------- | ------------------------------------ | ----------- |
| `s` itself     | its characters                       | `Character` |
| `s.codepoints` | its code points                      | `U32`       |
| `s.bytes`      | its UTF-8, in `Bytes` of their own   | `Byte`      |

```typescript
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

- `s.count` counts characters, and walks the Text to do it, every
  time. `s.codepoints.count` and `s.bytes.count` are cheaper, and
  `s.isEmpty` costs nothing.
- `s.codepoints` is a [sequence](Sequence.md) of `U32`, worked out as it
  is walked; `.array()` makes an array of it.
- `s.bytes` is a copy. Changing it does not change the Text, which
  nothing does.
- There is no view of UTF-16.

## Making one

| Written                       | Result     | Is                                         |
| ----------------------------- | ---------- | ------------------------------------------ |
| `"..."` and a template        | `Text`     | what is written                            |
| `Text(x)`                     | `Text`     | `x.text()`, of `x` that is `Printable`     |
| `Text(characters)`            | `Text`     | a sequence of `Character`, joined          |
| `Text::fromUTF8(bytes)`       | `Text?`    | the Text of that UTF-8, or `nil`           |
| `Text::fromCodePoints(us)`    | `Text?`    | the Text of a sequence of `U32`, or `nil`  |
| `a ++ b`                      | `Text`     | one after the other                        |

```typescript
let main() {
  say(Text(42) ++ "!")
  say(Text("日本語".shift()))
  say(Text("naïve".filter { $0.bytes.count == 1 }))
  say(Text::fromUTF8('caf\xc3\xa9'))
  say(Text::fromUTF8('caf\xc3'))
  say(Text::fromCodePoints([U32(0x6b21), U32(0x1f600)]))
  say(Text::fromCodePoints([U32(0xd800)]))
  say(Text('plain ASCII'))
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
plain ASCII
```

- `Text(x)` is `x.text()`, which every `Printable` type gives as a
  Text. Of Bytes, that is only for ASCII: a byte past `~`, 0x7e,
  traps, as Bytes need not be UTF-8. `Text::fromUTF8(bytes)` makes a
  Text of any UTF-8, and gives `nil` for what is not;
  [`bytes.escape()`](Bytes.md#escapes) makes any Bytes ASCII.
- UTF-8 here is the strict kind: no code point in a longer form than it
  needs, no surrogate, nothing past U+10FFFF.
- `Text(s)` of a Text is that Text, and of its characters, the
  same. So `Text(s.shift())`, `Text(s.filter(keep))` and
  `Text(s.lazy.map(f))` are how the functions of a sequence get back
  to a Text.
- `a ++ b` joins two Texts, and only those: `"a" ++ 'b'` is an error.
  `s ++= t` is `s = s ++ t`.
- A Text is `Printable`, and its `text()` is itself: `say` writes its
  UTF-8, and a template takes it as it is.

## Comparing

```typescript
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

- Two Texts are equal when their code points are the same ones. Nothing
  is normalized: `é` as one code point and `e` with an accent after it
  look alike and are not equal, but their
  [`.normalize()`](#normalization-and-case) are.
- `<` orders by code point, which is the order of the UTF-8 bytes.
- A Text is `Hashable`: a key of a [map](Map.md), an element of a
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
  say((answer("yes"), answer("はい"), answer("いいえ"), answer("maybe")))
  say((route("GET", "/"), route("GET", "/a"), route("PUT", "/")))
  say(match "caf\u{e9}" {
    "cafe\u{301}" => "with an accent after",
    "café" => "one code point",
    _ => "neither",
  })
}
```

```text
(some(true), some(true), some(false), nil)
(home, page /a, refused)
one code point
```

- The literal is one in quotes, `"yes"` or `"""yes"""`, with the
  [escapes](#literals) it takes anywhere. A [template](#templates) with
  a `${...}` in it is no pattern: it is worked out, not written.
- Equal is what `==` says, so nothing is normalized here either.
- A `match` on a Text always needs a catch-all arm, `_` or a name: no
  list of literals has every Text in it.
- Arms are tried in order, each compared in turn. It nests, in a tuple's
  pattern or a choice's, and `if let` takes it as it takes any pattern.
- A Text literal matches a Text only, and a
  [`Bytes` literal](Bytes.md#a-pattern) `Bytes` only:
  `match "yes" { 'yes' => ... }` is an error.

## A sequence

A Text is a `Sequence<Character>`, so it has everything
[a sequence has](Sequence.md#what-every-sequence-has).

```typescript
let main() {
  let s = "tsugi 次"
  say(s.first)
  say(s.prefix(2))
  say(Text(s.shift(6)))
  say(s.filter { $0.bytes.count > 1 })
  say(s.enumerated().prefix(2))
  var reversed = ""
  for ch in s { reversed = ch.string ++ reversed }
  say(reversed)
  say(Text(s.lazy.filter { $0.string != " " }))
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

`s[n]` is the character at place `n`, and `s[m..<n]` the Text of the
characters at the places of a [range](Range.md). A place is counted in
characters, from zero.

```typescript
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

- `s[n]` is a `Character`, and `s[m..<n]` and `s[m...n]` are Texts, new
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
- A Text is not changed: `s[0] = c` is an error.
- The views are not indexed. `s.bytes` is `Bytes`, which is, by byte:
  `s.bytes[0]`.

## Normalization and case

```typescript
let main() {
  let s = "e\u{301} ﬁ 가"
  say(s.codepoints.count)
  say(s.normalize().codepoints.count)
  say(s.normalize(form: .nfd).codepoints.count)
  say(s.normalize(form: .nfkc))
  say("é" == "e\u{301}")
  say("é".normalize() == "e\u{301}".normalize())
  say("㌀".normalize(form: .nfkc))
  say("Straße".upper())
  say("ΣΊΣΥΦΟΣ".lower())
  say("Straße".fold() == "STRASSE".fold())
  say("İstanbul".lower())
  say("İstanbul".lower(language: 'tr'))
  say("istanbul".upper(language: 'tr'))
  say("ǆemal’s ΌΣΟΣ ﬁle, they're 1st".title())
  say("élan vital".ucfirst())
  say("ÉLAN".lcfirst())
  say("e\u{301}x".graphemes)
}
```

```text
6
5
7
é fi 가
false
true
アパート
STRASSE
σίσυφος
true
i̇stanbul
istanbul
İSTANBUL
ǅemal’s Όσος File, They're 1st
Élan vital
éLAN
[é, x]
```

| Written                | Is                                                          |
| ---------------------- | ----------------------------------------------------------- |
| `s.normalize()`        | `s` in normal form C, its characters composed                |
| `s.normalize(form: f)` | in the form `f`: `.nfc`, `.nfd`, `.nfkc` or `.nfkd`          |
| `s.upper()`            | `s` in its upper case, by the full case mappings            |
| `s.lower()`            | and in its lower                                            |
| `s.fold()`             | and by the full case folding                                |
| `s.title()`            | each word in title case: its first letter, the rest small   |
| `s.ucfirst()`          | its first code point in title case, as Perl's `ucfirst`     |
| `s.lcfirst()`          | its first code point in the lower case, as Perl's `lcfirst` |
| `s.upper(language: l)` | in the language `l`: `'tr'`, `'az'` or `'lt'` change it; so with the others above |
| `s.graphemes`          | its characters, each a Text of its own, in an array         |

- The forms are those of
  [Unicode Standard Annex #15](https://www.unicode.org/reports/tr15/),
  the four choices of `enum NormalForm`. `.nfd` takes each character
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
  `s.fold() == t.fold()` compares two Texts whatever their case,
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

## Trimming, padding, repeating and reversing

```typescript
let main() {
  say(`[${"\u{3000} 次 \u{a0}\n".trim()}]`)
  say(`[${"  hello  ".trimStart()}]`)
  say(`[${"  hello  ".trimEnd()}]`)
  say("7".padStart(3, with: "0"))
  say("abc".padEnd(7, with: "-="))
  say("次".padStart(3))
  say("🇯🇵".repeat(3))
  say("naïve 👨‍👩‍👧".reversed())
}
```

```text
[次]
[hello  ]
[  hello]
007
abc-=-=
  次
🇯🇵🇯🇵🇯🇵
👨‍👩‍👧 evïan
```

| Written                     | Is                                                       |
| --------------------------- | -------------------------------------------------------- |
| `s.trim()`                  | without the white space at either end                     |
| `s.trimStart()` `s.trimEnd()` | without that at the start, or at the end               |
| `s.padStart(n, with: f)`    | `n` characters long, the characters of `f` before it, over and over; `f` is a space unless it says |
| `s.padEnd(n, with: f)`      | and after it                                             |
| `s.repeat(n)`               | `s` `n` times over                                       |
| `s.reversed()`              | its characters the other way round                       |
| `s.sorted(by: f)`           | its characters in the order `f` says                     |
| `s.splitted(separator: sep)` | the pieces of `s` between each `sep`, a `[Text]`         |
| `parts.joined(separator: sep)` | the Texts `parts` with `sep` between each two            |
| `s.reverse()` `s.sort(by: f)` | the same as `reversed` and `sorted`, changing `s` in place |

- The names are JavaScript's. A name in the past tense gives a new
  Text; the same name in the present tense changes `s` itself, as
  [for any sequence](Sequence.md#in-order).
- White space is a character whose code points are all White_Space: the
  space, the tab, the line ends, the no-break space U+00A0, the
  ideographic space U+3000 and the rest. A space with an accent on it is
  one character, and not white space.
- `padStart` and `padEnd` count characters: an `é` written as `e` and an
  accent is one. A Text that long already, or a fill that is empty,
  comes back as it is.
- `repeat` with a negative count traps.
- `reversed` keeps each character whole: `é` keeps its accent, and a flag
  stays one flag. `sorted` compares characters as `<` does.

## Code points

A code point is a `U32`, as `s.codepoints` gives it, and these are what the
Unicode Character Database knows of it.

```typescript
let main() {
  let e = "é".codepoints.array()[0]
  say(e)
  say(e.name)
  say(e.category)
  say(e.upper)
  say(e.decomposition.codepoints)
  say(U32(0xfb01).compatibility)
  say(U32(0x301).combining)
  for c in "a中ア😀".codepoints {
    say(`${c.name}: ${c.category} ${c.script} ${c.isLetter}`)
  }
  say(U32(0xac00).name)
  say(U32(0x20).hasProperty('White_Space'))
}
```

```text
233
LATIN SMALL LETTER E WITH ACUTE
Ll
201
[101, 769]
fi
230
LATIN SMALL LETTER A: Ll Latin true
CJK UNIFIED IDEOGRAPH-4E2D: Lo Han true
KATAKANA LETTER A: Lo Katakana true
GRINNING FACE: So Common false
HANGUL SYLLABLE GA
true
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
  say(s.escape())
  say(s.escape().unescape() == .some(s))
  say("\\u{6B21}\\u{1F600}".unescape())
  say("\\q".unescape())
  say("café & 次".encodeURIComponent())
  say("caf%C3%A9%20%26".decodeURIComponent())
  say("%E6%AC".decodeURIComponent())
}
```

```text
tab\t\"quoted\" caf\u{00e9} \u{01f600}
true
some(次😀)
nil
caf%C3%A9%20%26%20%E6%AC%A1
some(café &)
nil
```

- `s.escape()` is `s` as a [literal](literals.md#texts-and-unicode) writes it,
  without the quotes, in printable ASCII alone. `\n`, `\t`, `\r`, `\0`,
  `\\`, `\'` and `\"` stand for what they escape. Any other control
  character, and each code point past U+007E, is `\u{XXXX}` in four
  lower-case hex digits, or `\u{XXXXXX}` in six past U+FFFF. A `` ` ``
  and a `$` are left as they are, so what it gives is ready for `"..."`
  but not for a template.
- `s.unescape()` is the Text that a literal with `s` between its quotes
  would be, as a `Text?`: each escape a literal has is what it stands
  for, `` \` ``, `\$` and `\u{H}` of one to six hex digits in either case
  among them, and everything else is itself. A `\` that begins no escape,
  a `\u{...}` that is a surrogate or past U+10FFFF, and a `\` at the end
  give `nil`. `s.escape().unescape()` is always `s`.
- `s.encodeURIComponent()` and `s.decodeURIComponent()` are
  JavaScript's: the first keeps the letters, the digits and `-_.!~*'()`,
  and writes every other byte of the UTF-8 as `%` and two hex digits in
  upper case; the second reads each `%` and two hex digits, in either
  case, as a byte, and gives `nil` where a `%` lacks its digits or the
  bytes are not UTF-8. `+` is itself both ways.
  [`Bytes`](Bytes.md#percent-encoding) has `toPercent()`, which encodes
  `!*'()` too.

## What a Text does not have

- A way of keeping where a character is, so that going back there is
  free.
- Searching and splitting, but for what a [`RegExp`](RegExp.md) does:
  `/é/.test(s)`, `/\s+/.splitted(s)`.
- A literal for a `Character`.
- Literals in stage0.

The rules are stated in full in the [reference](reference.md#texts).
