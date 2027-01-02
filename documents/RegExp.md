# RegExp

A `RegExp` is a regular expression, in the syntax of PCRE (Perl's), with
its own engine. It matches a `Text` or `Bytes`, and in its default
mode it reads text as graphemes, as `Text` does: `.` is a whole
grapheme, however many code points make it.

```typescript
let main() {
  let s = "café ne\u{301}e 🇯🇵 ok"
  say("0: ", /caf./.test(s))
  if let m = /(\X) (\w+)$/.exec(s) {
    say("1: ", m.text)
    say("2: ", m[1] ?? "")
  }
  for m in /./.matchAll("né🇯🇵") { say("3: ", `${m.index}: ${m.text}`) }
  say("4: ", /\s+/.splitted(s))
  say("5: ", /(\w+)@(\w+)/.replaceAll("me@here you@there", with: "$2 at $1"))
}
```

```text
0: true
1: 🇯🇵 ok
2: 🇯🇵
3: 0: n
3: 1: é
3: 2: 🇯🇵
4: ["café", "née", "🇯🇵", "ok"]
5: here at me there at you
```

## Literals

`/pattern/switches` is a `RegExp`. The pattern is checked when the
program is compiled, and a mistake in it is a compile error:

```ts
let main() { say(/a{3,2}/) }
```

```text
x.tsugi:1:18: error: the counts of `{3,2}` are out of order
```

A `/` starts a literal where a value is wanted: at the start of an
expression, after an operator, `(`, `[`, `{`, `,`, `:` or `=`, and after a
keyword such as `return`. After a value (a name, a number, `)`, `]`, `}`,
the `^` of a link, `self`, `true`, `false`, `nil`) it divides, so
`a / b / c` and `r^ / 2` are still arithmetic. A literal ends at the next
`/` that is not escaped and not in a `[...]` class, and on its own line:
`\/` is a `/` in the pattern.

A literal is made once, the first time it runs, and kept.

stage0 reads only ASCII in a literal; write `\x{e9}` for `é` there.

## Making one at run time

`RegExp(source)` and `RegExp(source, switches)` compile a pattern while the
program runs. Each may be a `Text` or `Bytes`, and the result is a
`Result<RegExp, Bytes>`, the error saying what is wrong:

```typescript
let main() {
  let word = "caf"
  if let .ok(re) = RegExp(word ++ "é", "i") { say("0: ", re.test("CAFé")) }
  match RegExp("(ab") {
    .ok(re) => say("1: ", re),
    .err(why) => say("2: ", why),
  }
}
```

```text
0: true
2: `(` is not closed
```

## Switches

| Switch | Does                                                              |
| ------ | ----------------------------------------------------------------- |
| `i`    | case is ignored, as Unicode folds it; see [Case](#case)         |
| `m`    | `^` and `$` match at the start and end of every line              |
| `s`    | `.` matches a line end too                                        |
| `x`    | white space and `#` comments in the pattern are ignored           |
| `xx`   | as `x`, and spaces and tabs in a class are ignored too            |
| `n`    | `( )` does not capture; only a named group does                   |
| `b`    | bytes mode: a unit is a byte                                      |
| `u`    | Unicode mode, the default: a unit is a grapheme                   |

`b` and `u` cannot both be on, and any other letter is an error. There is
no `g`: `matchAll` and `replaceAll` ask for
[every match](#every-match-and-no-g).
Inside a pattern `(?i)`, `(?-i)` and `(?i:...)` switch `i`, `m`, `s`, `x`,
`xx` and `n` for what follows, or for the group, and `(?-x)` turns off
`xx` too. Four more can only be switched inside a pattern:

| Switch         | Does                                                       |
| -------------- | ---------------------------------------------------------- |
| `(?^)`         | turns off `i`, `m`, `n`, `r`, `s`, `x` and `xx`; letters after the `^` turn those on again: `(?^i)` |
| `(?J)`         | groups of different numbers may share a name; see [Names shared by groups](#names-shared-by-groups) |
| `(?r)`         | with `i`, ASCII and what is past it never match each other; see [Case](#case) |
| `(?aD)` `(?aS)` `(?aW)` `(?aP)` `(?aT)` `(?a)` | in `(*UCP)`, `\d`, `\s`, `\w` and `\b`, the POSIX classes, or `[:digit:]` and `[:xdigit:]` alone, are of ASCII again; `(?a)` is all of them; see [Settings](#settings) |

A pattern may also begin with settings in PCRE's way, such as `(*UCP)`:
see [Settings](#settings).

## Graphemes and bytes

In Unicode mode, the default, the unit of matching is a grapheme, a
grapheme cluster of Unicode, as `Text` counts them. `.` is one grapheme (other
than a line end, unless `s` is on), and so is `\X`, which is there for
the patterns of other languages and matches a line end too. A literal
grapheme matches only a whole grapheme, so `/e/` does not match the
first half of `e` with an accent after it, and `/e\x{301}/` matches it.
`"\r\n"` is one grapheme and one line end.

A class (`[a-z]`, `\w`, `[[:alpha:]]`) looks at the first code point of a
grapheme.

A `Bytes` matched in Unicode mode is read as UTF-8, a byte that is not
part of a grapheme standing for itself, as `Text(bs)` reads it.

In bytes mode, `/.../b`, the unit is a byte: `.` is one byte, `\xff` is the
byte 255, and a `Text` is matched as its UTF-8.

```typescript
let main() {
  say("0: ", /^.$/.test("🇯🇵"))
  say("1: ", /^.$/b.test("🇯🇵"))
  say("2: ", /e/.test("e\u{301}"))
  say("3: ", /\xc3/b.test("é"))
}
```

```text
0: true
1: false
2: false
3: true
```

## What a pattern can hold

| Form                       | Matches                                                   |
| -------------------------- | --------------------------------------------------------- |
| `a` `\.` `\x41` `\x{e9}` `\o{101}` `\101` `\cI` | that code point                      |
| `\t` `\n` `\r` `\f` `\e` `\a` | tab, line feed, return, form feed, escape and bell |
| `\N{U+e9}`                 | the code point of that number, in Unicode mode            |
| `\Q...\E`                  | the text between, all of it as itself                     |
| `.`                        | any one unit but a line end, unless `s` is on             |
| `\X`                       | any one unit                                              |
| `\C`                       | any one byte, in bytes mode only                          |
| `\N`                       | any one unit but a line end                               |
| `\R`                       | a line end: `\r\n`, `\n`, `\r`, and the other Unicode ones; see [Settings](#settings) |
| `[abc]` `[^abc]` `[a-z]`   | one of these, none of these, one in this range            |
| `(?[[a-z] - [aeiou]])`     | a class made of others; see [Classes with set operations](#classes-with-set-operations) |
| `\d` `\w` `\s`             | an ASCII digit, one of a word (`[A-Za-z0-9_]`) or white space; of Unicode with `(*UCP)`, and `\p` is for the others |
| `\D` `\W` `\S`             | any other                                                 |
| `\h` `\v` `\H` `\V`        | horizontal or vertical white space of Unicode, or not     |
| `[[:alpha:]]` `[[:^digit:]]` | a POSIX class, of ASCII, or of Unicode with `(*UCP)`: `alnum` `alpha` `ascii` `blank` `cntrl` `digit` `graph` `lower` `print` `punct` `space` `upper` `word` `xdigit` |
| `xy` `x\|y`                | `x` then `y`; `x` or else `y`                             |
| `x*` `x+` `x?` `x{n}` `x{n,}` `x{n,m}` `x{,m}` | repeats, as many as can be; a count is at most 65535 |
| `x*?` `x+?` ... `x{n,m}?`  | as few as can be                                          |
| `x*+` `x++` ... `x{n,m}+`  | as many as can be, and never fewer                        |
| `(x)`                      | a group, captured                                         |
| `(?<name>x)` `(?'name'x)` `(?P<name>x)` | a group, captured with a name               |
| `(?:x)`                    | a group, not captured                                     |
| `(?>x)`                    | an atomic group: once matched, never tried another way    |
| `(?\|x\|y)`                | a group whose choices number their groups alike; see [Branch reset](#branch-reset) |
| `\1` `\g1` `\g{1}` `\g{-1}` | what group 1, or the last group before, matched          |
| `\k<name>` `\k'name'` `\k{name}` `\g{name}` `(?P=name)` | what the named group matched |
| `(?=x)` `(?!x)`            | `x` follows, or does not                                  |
| `(?<=x)` `(?<!x)`          | `x` comes before, or does not; each choice of `x` must have a limit to its length, and one of more than one length is at most 255 long |
| `(*pla:x)` `(*nla:x)` `(*plb:x)` `(*nlb:x)` `(*atomic:x)` | `(?=x)`, `(?!x)`, `(?<=x)`, `(?<!x)` and `(?>x)`, by PCRE's other names; the long names, such as `(*positive_lookahead:x)`, too |
| `(?*x)` `(?<*x)` `(*napla:x)` `(*naplb:x)` | a lookahead or lookbehind that can be backtracked into, to try another way of matching `x` |
| `(*sr:x)` `(*asr:x)`       | `x`, if what it matches is of one script; see [Script runs](#script-runs) |
| `(*scs:(1)x)` `(*scan_substring:(1)x)` | nothing, if `x` matches from the start of what group 1 matched; see [Scanning what a group matched](#scanning-what-a-group-matched) |
| `\p{name}` `\pL` `\P{name}` `\p{^name}` | a unit whose first code point has the property, or not; see [Properties](#properties) |
| `(?R)` `(?1)` `(?+1)` `(?-1)` `(?&name)` `(?P>name)` `\g<1>` `\g<name>` | what the whole pattern or a group would match, matched again here; `(?1(2))` keeps what group 2 matches in it; see [Calls](#calls) |
| `(?(1)x\|y)` `(?(<name>)x\|y)` `(?(R)x\|y)` `(?(?=z)x\|y)` `(?(DEFINE)x)` `(?(VERSION>=10.49)x\|y)` | `x` if a condition holds, else `y`; see [Conditions](#conditions) |
| `^` `$`                    | the start, and the end or before a last line end; with `m`, of any line |
| `\A` `\z` `\Z`             | the start, the end, and the end or before a last line end |
| `\b` `\B`                  | between a `\w` and a `\W` (or the ends), or not           |
| `[[:<:]]` `[[:>:]]`        | the start of a word, `\b(?=\w)`, and its end, `\b(?<=\w)` |
| `\G`                       | where the search began                                    |
| `\K`                       | the match starts here, what came before still being needed |
| `(*FAIL)` `(*ACCEPT)` `(*COMMIT)` `(*PRUNE)` `(*SKIP)` `(*THEN)` `(*MARK:name)` | verbs, which steer the backtracking; see [Verbs](#verbs) |
| `(?C1)` `(?C"text")`       | nothing, but a function of the program's may be called here; see [Callouts](#callouts) |
| `(?#...)`                  | a comment                                                 |

This is the syntax of PCRE2 10.49, the latest. `\x` must be followed by
a hex digit or `{`, as from 10.45. There are no properties whose values
are text, such as `Name` or `Lowercase_Mapping`: a property is a set of
code points. Each such is an error, so a pattern that uses one will not
quietly match something else. Nor are there what are options of PCRE2's
API rather than of its syntax,
such as automatic callouts or the classes of `PCRE2_ALT_EXTENDED_CLASS`,
`[a-z--[aeiou]]`.

A lookbehind is tried from as many units back as each of its choices is
long. A choice that may be of more than one length, such as `a{1,3}` or
`ab?`, is tried from each, the longest first, as PCRE2 has it; but
one without a limit, such as `a+`, is an error.

```typescript
let main() {
  for m in /(?<=\$\d{1,3})\d/.matchAll("$1234 5678") { say(m.text) }
}
```

```text
2
3
4
```

All is of Unicode 18.0: what a grapheme is, the properties
and the folding of case.

## Properties

`\p{name}` matches a unit whose first code point has the property `name`,
and `\P{name}` or `\p{^name}` one whose first does not. A name of one
letter needs no braces: `\pL`. Names are compared as Unicode says, ignoring
case, spaces, `_` and `-`, so `\p{Lu}`, `\p{uppercase letter}` and
`\p{UPPERCASE_LETTER}` are one.

| Name                                  | Is                                                     |
| ------------------------------------- | ------------------------------------------------------ |
| `Lu`, `Uppercase_Letter`, `L`, `Letter`, `LC` or `L&` ... | a general category, or a group of them (`L`, `M`, `N`, `P`, `S`, `Z`, `C`, `LC`) |
| `gc=Lu`, `General_Category=Lu`        | the same                                               |
| `Greek`, `Grek`, `Han` ...            | a script, by its Script_Extensions: `\p{Hiragana}` matches `ー`, which both kana share |
| `sc=Greek`, `Script=Greek`            | a script, by Script alone                              |
| `scx=Greek`, `Script_Extensions=Greek` | a script, by Script_Extensions                        |
| `bc=AL`, `Bidi_Class=Arabic_Letter`   | a property with values, which needs its name and `=` or `:`: Bidi_Class (`bc`), Bidi_Paired_Bracket_Type (`bpt`), Line_Break (`lb`), East_Asian_Width (`ea`), Grapheme_Cluster_Break (`GCB`), Word_Break (`WB`), Sentence_Break (`SB`), Vertical_Orientation (`vo`), Indic_Syllabic_Category (`InSC`), Indic_Positional_Category (`InPC`), Indic_Conjunct_Break (`InCB`), Hangul_Syllable_Type (`hst`), Canonical_Combining_Class (`ccc`, by number or name), Decomposition_Type (`dt`), the quick checks of normalization (`NFC_QC`, `NFD_QC`, `NFKC_QC`, `NFKD_QC`), Joining_Type (`jt`), Joining_Group (`jg`), Numeric_Type (`nt`), Block (`blk`) and Age (`age`) |
| `nv=5`, `nv=1/2`, `Numeric_Value=0.5` | the code points of that numeric value, compared as a number, so that `0.5` is `1/2`; `nv=NaN` is those of none. In a literal, write `1\/2` |
| `blk=ASCII`, `Block=Basic_Latin`, `InBasicLatin` | a block; with `In` before its name, it needs no `blk=` |
| `age=6.1`, `Age=V6_1`                 | the code points assigned in that version of Unicode    |
| `in=6.1`, `Present_In=6.1`            | those assigned in that version or one before it        |
| `Alphabetic`, `White_Space`, `Emoji`, `ID_Start` ... | a binary property, by its long or short name: every one of the UCD that a property is made of, from `ASCII_Hex_Digit` to `XID_Start` |
| `Any`, `ASCII`                        | any code point, or one below 128                       |
| `Xan`, `Xwd`, `Xps`, `Xsp`, `Xuc`     | PCRE's own: a letter or number; those, a mark that takes no space and punctuation that joins, as `\w` in `(*UCP)`; white space (both); and what may be written as a universal character name |

A code point that the file of a property does not list has the value the
file gives in its `@missing` lines: an unassigned code point in the Hebrew
block is `bc=R`, and one in no block `blk=No_Block`. These properties are
not in PCRE2, which has `\p{bc=...}` alone of them; Perl and ICU have
them by these names.

A property is the same whether or not case is ignored, but for `Lu`,
`Ll` and `Lt`, which with `i` are each `LC`, as from PCRE2 10.45:
`/\p{Lu}/i` matches `a` too, but `/\P{Lu}/i` matches no letter that has
case, and `/\p{Uppercase}/i` only capitals. In bytes mode a byte is taken
for the code point of its number.

```typescript
let main() {
  if let m = /\p{L}+/.exec("1 αβγ!") { say("0: ", m.text) }
  say("1: ", /\p{Greek}/.test("abc"))
  if let m = /[\p{Han}\p{Hiragana}]+/.exec("その漢字とかな") { say("2: ", m.text) }
  for m in /\p{ea=H}+/.matchAll("ｶﾅ and カナ") { say("3: ", m.text) }
  say("4: ", /^\p{lb=ID}+$/.test("漢字"))
  say("5: ", /^\p{InHiragana}+$/.test("ひらがな"))
  say("6: ", /^\p{age=6.1}$/.test("😀"))
  say("7: ", /^\p{in=6.0}$/.test("😀"))
}
```

```text
0: αβγ
1: false
2: その漢字とかな
3: ｶﾅ
4: true
5: true
6: true
7: false
```

## Case

With `i`, a letter matches whatever folds as it does, by Unicode's full
case folding: `/straße/i` matches `STRASSE`, `/ΣΑΣ/i` matches `σας`, and
`/k/i` matches the Kelvin sign `K`. A unit of the text may match more than
one of the pattern, or one of the pattern more than one of the text, so
long as both fold alike. A class takes in what folds as one of its own
(`[a-z]` with `i` has the Kelvin sign too), but not by way of an escape:
`\d`, `\w`, `\s` and `\p{...}` mean the same with `i` or without it,
`\p{Lu}`, `\p{Ll}` and `\p{Lt}` aside (see [Properties](#properties)).

With `(?r)` as well, what is ASCII and what is not never match each
other: `/(?ir)k/` does not match the Kelvin sign, nor `/(?ir)s/` the long
`ſ`, nor `/(?ir)ss/` `ß`; `ß` and `ẞ` still match each other. A code point
that is not ASCII and folds to one that is, or to text with one in it,
folds then by its simple folding if that is not ASCII, and if it is, not
at all.

```typescript
let main() {
  say("0: ", /k/i.test("K"))
  say("1: ", /(?r)k/i.test("K"))
  say("2: ", /(?r)straße/i.test("STRASSE"))
  say("3: ", /(?r)straße/i.test("STRAẞE"))
}
```

```text
0: true
1: false
2: false
3: true
```

`(*CASELESS_RESTRICT)` at the start of a pattern is `(?r)` for all of it.
`(*TURKISH_CASING)` at the start folds case as Turkish and Azeri do: `i`
and `İ` match each other, and `I` and `ı`, but `i` and `I` do not. It
cannot be on with `(?r)`, nor in bytes mode.

```typescript
let main() {
  say("0: ", /(*TURKISH_CASING)İSTANBUL/i.test("istanbul"))
  say("1: ", /(*TURKISH_CASING)ISPARTA/i.test("ısparta"))
  say("2: ", /(*TURKISH_CASING)ISPARTA/i.test("isparta"))
}
```

```text
0: true
1: true
2: false
```

In bytes mode case is folded for ASCII letters only.

## Calls

`(?1)` matches what group 1 would, here: the pattern of the group is run
again, not the text it matched matched again, as `\1` does. `(?R)` or `(?0)`
does it for the whole pattern, so a pattern can match what nests:

```typescript
let main() {
  let balanced = /\((?:[^()]|(?R))*\)/
  for m in balanced.matchAll("a(b(c)d)e(f)(") { say("0: ", m.text) }
  say("1: ", /^((.)(?1)\2|.?)$/.test("racecar"))
}
```

```text
0: (b(c)d)
0: (f)
1: true
```

`(?+1)` calls the next group to be opened, and `(?-1)` the last opened;
`(?&name)`, `(?P>name)` and `\g<name>` call a group by name, and `\g<1>`,
`\g'1'`, `\g<+1>` and `\g<-1>` are other ways to write a call by number.
A call may be backtracked into. When it ends, the groups are as they were
before it: what they matched inside it is forgotten, but for the groups a
list after the group says to keep, as in `(?1(2,<name>))`. The list is of
numbers, `+n` and `-n` counted from the call, and `<name>` or `'name'`;
`(?R(1))`, `(?&name(1))` and `(?P>name(1))` take one too, and `\g<1>`
does not. A call of a group at the place where a call of it is already
under way fails, so `(?R)` alone matches nothing rather than nothing for
ever.

```typescript
let main() {
  let day = /(?<day>(?<short>Sat|Sun)day)?(?&day(<short>)),\k<short>/
  say("0: ", day.test("Sunday,Sun"))
  say("1: ", day.test("Sunday,Sat"))
  say(
    "2: ",
    /(?<day>(?<short>Sat|Sun)day)?(?&day),\k<short>/.test("Sunday,Sun"),
  )
}
```

```text
0: true
1: false
2: false
```

## Conditions

`(?(c)yes|no)` matches `yes` if the condition `c` holds and `no` if not;
without `|no` it matches nothing if not. The condition is one of:

| Condition                    | Holds if                                         |
| ---------------------------- | ------------------------------------------------ |
| `1`, `+1`, `-1`              | the group has matched                            |
| `<name>`, `'name'`, `name`   | the named group has matched                      |
| `R`                          | a call is under way                              |
| `R1`, `R&name`               | the latest call under way is of that group       |
| `?=x`, `?!x`, `?<=x`, `?<!x` | that lookahead or lookbehind holds               |
| `?C1`, `?C"text"` and one of those | the lookaround holds, after a callout, which is made first; see [Callouts](#callouts) |
| `VERSION>=10.4`, `VERSION=10.49` | the syntax is that of this version of PCRE2 (`=`), or of a later one (`>=`): it is that of 10.49. The part after the `.` is one or two digits, or none |
| `DEFINE`                     | never: its groups are there only to be called    |

```typescript
let main() {
  for m in /(\()?\d+(?(1)\))/.matchAll("(12) 34 (56") { say("0: ", m.text) }
  let ip = /(?(DEFINE)(?<n>25[0-5]|2[0-4]\d|1?\d?\d))^(?&n)(\.(?&n)){3}$/
  say("1: ", ip.test("192.168.1.255"))
  say("2: ", ip.test("192.168.1.256"))
}
```

```text
0: (12)
0: 34
0: 56
1: true
2: false
```

## Branch reset

In `(?|x|y)` each choice numbers its groups from the same number, so that
one group has what matched whichever choice matched. The groups after it
are numbered from the most that any choice has. Groups of one number may
share a name, but not have two.

```typescript
let main() {
  let date = /(?|(\d+)年(\d+)月|(\d+)\/(\d+))/
  for s in ["2026年12月", "2026/12"] {
    if let m = date.exec(s) { say(m.captures) }
  }
}
```

```text
[some("2026年12月"), some("2026"), some("12")]
[some("2026/12"), some("2026"), some("12")]
```

## Classes with set operations

`(?[...])` is a class made of others, as Perl has it: classes in `[...]`,
escapes such as `\d`, `\p{Greek}` and `\x{e9}`, and POSIX classes such as
`[:alpha:]`, joined by

| Operator     | Gives what is                         |
| ------------ | ------------------------------------- |
| `!x`         | not in `x`                            |
| `x & y`      | in both                               |
| `x \| y` `x + y` | in either                       |
| `x - y`      | in `x` but not in `y`                 |
| `x ^ y`      | in one but not both                   |

`!` goes first, then `&`, and the others from left to right; parentheses
group. Spaces and tabs are passed over, inside the classes too, as with
`xx`. A code point on its own is an error: it goes in a class, `[a]`.

```typescript
let main() {
  for m in /(?[ [a-z] - [aeiou] ])+/.matchAll("strength") { say("0: ", m.text) }
  if let m = /(?[ \p{Greek} & \p{Ll} ])+/.exec("ΑΒγδ") { say("1: ", m.text) }
  if let m = /(?[ !(\d | [a-c]) & [0-z] ])+/.exec("1ab;cd") {
    say("2: ", m.text)
  }
}
```

```text
0: str
0: ngth
1: γδ
2: ;
```

## Scanning what a group matched

`(*scs:(1)x)`, or `(*scan_substring:(1)x)`, matches nothing, as a
lookahead does, if `x` matches from the start of what group 1 matched, and
fails if group 1 has not matched. While `x` matches there, the end of what
group 1 matched is the end of the text, for `$`, `\z` and `\b`; it may
look back before the start. The list may have more groups than one, as a
call's does, and the first of them that has matched is the one scanned.
It may be backtracked into, as `(*napla:x)` may.

```typescript
let main() {
  // A word, and then a word that starts as that one does.
  let echo = /(\w+) (\w+)(*scs:(2)\1)/
  say("0: ", echo.test("cat catalog"))
  say("1: ", echo.test("dog catalog"))
  // Words of four letters with an `x` in them.
  for m in /\b(\w{4})\b(*scs:(1).*x)/.matchAll("taxi box next six text") {
    say("2: ", m.text)
  }
}
```

```text
0: true
1: false
2: taxi
2: next
2: text
```

## Names shared by groups

After `(?J)` groups of different numbers may have one name, which is how
to name what any of several choices matched. `(?J)` lasts as a switch
does, to the end of the group it is in, and `(?-J)` turns it off. With
more groups than one of a name:

- `\k<name>` matches what the first of them that has matched did, as if
  the others were not there; if none has, it fails;
- `(?&name)` calls the first of them;
- `(?(<name>)...)` holds if any of them has matched, and `(?(R&name)...)`
  if the latest call is of any of them;
- `m.named[name]` and `${name}` are the first of them that matched.

```typescript
let main() {
  let re = /(?J)(?:(?<y>\d{4})-\d\d|\d\d\/(?<y>\d{4}))/
  for s in ["2026-12", "12/2026"] {
    if let m = re.exec(s) { say("0: ", m.named['y'] ?? "") }
  }
  say("1: ", re.replaceAll("2026-12 and 01/2027", with: "${y}"))
}
```

```text
0: 2026
0: 2026
1: 2026 and 2027
```

## Verbs

A verb matches nothing. It acts when the match fails after it and goes
back to it, and then gives up on more than the choice it is in:

| Verb                     | When gone back to                                            |
| ------------------------ | ------------------------------------------------------------ |
| `(*FAIL)` `(*F)`         | fails at once, as `(?!)` does                                 |
| `(*ACCEPT)`              | ends the match at once, there, closing the groups it is in   |
| `(*COMMIT)`              | the search fails: no match here, and none further on         |
| `(*PRUNE)`               | the match fails here, and the search goes on a unit further  |
| `(*SKIP)`                | the match fails here, and the search goes on where `(*SKIP)` was |
| `(*SKIP:name)`           | as `(*SKIP)`, from where the latest `(*MARK:name)` was; with no such mark, nothing |
| `(*THEN)`                | the next choice of the nearest `\|` it is in is tried; in none, as `(*PRUNE)` |
| `(*MARK:name)` `(*:name)` | nothing; the match tells the name of the last one it passed |

`(*ACCEPT)` acts when it is reached, not when it is gone back to.
`(*PRUNE:name)`, `(*THEN:name)`, `(*COMMIT:name)`, `(*ACCEPT:name)` and
`(*FAIL:name)` leave a mark as `(*MARK:name)` does, which `(*SKIP:name)`
does not look for. A `Match` has the name of the last mark in `mark`.

In a call, `(*ACCEPT)` ends the call, and `(*COMMIT)`, `(*PRUNE)`,
`(*SKIP)` and `(*THEN)` make it fail, unless for `(*THEN)` the `|` is in
the group called. In a lookaround that is negative, they make it hold;
`(*THEN)` never acts beyond a lookaround. In a lookaround or `(*scs:...)`,
`(*ACCEPT)` ends that, which then holds. This is as PCRE2 has it. The
search tries every place in turn, as PCRE2 does with `(*NO_START_OPT)`, so
`/(*COMMIT)abc/` does not match `"xabc"`: it fails at 0, for good.

```typescript
let main() {
  say("0: ", /a+(*COMMIT)b/.test("aaac aab"))
  say("1: ", /a+b/.test("aaac aab"))
  for m in /a+(*SKIP)b/.matchAll("aaacaab") { say("2: ", m.text) }
  if let m = /a(*THEN)b|ac/.exec("ac") { say("3: ", m.text) }
  if let m = /(*MARK:x)a|(*MARK:y)b/.exec("b") { say("4: ", m.mark ?? '') }
}
```

```text
0: false
1: true
2: aab
3: ac
4: y
```

## Settings

A pattern may begin with settings, each in its own `(*...)`:

| Setting                  | Does                                                         |
| ------------------------ | ------------------------------------------------------------ |
| `(*UCP)`                 | `\d`, `\w`, `\s`, `\b` and POSIX classes are of Unicode      |
| `(*NOTEMPTY)`            | an empty match is none                                       |
| `(*NOTEMPTY_ATSTART)`    | an empty match where the search begins is none              |
| `(*LIMIT_MATCH=n)`       | a search gives up after going back `n` times; see [The engine](#the-engine) |
| `(*LF)` `(*CR)` `(*CRLF)` `(*ANYCRLF)` `(*ANY)` `(*NUL)` | what ends a line, for `.`, `\N`, `^`, `$` and `\Z`: `\n`, the default; `\r`; `\r\n`; any of those three; any of Unicode's; or `\0` |
| `(*BSR_ANYCRLF)` `(*BSR_UNICODE)` | `\R` is `\r\n`, `\n` or `\r`; or any of Unicode's, the default |
| `(*UTF)`                 | nothing, Unicode mode being the default; an error with `b`  |
| `(*CASELESS_RESTRICT)` `(*TURKISH_CASING)` | `(?r)` for all of the pattern, or case folded as Turkish does; see [Case](#case) |
| `(*NO_AUTO_POSSESS)` `(*NO_DOTSTAR_ANCHOR)` `(*NO_JIT)` `(*NO_START_OPT)` `(*LIMIT_DEPTH=n)` `(*LIMIT_HEAP=n)` | nothing: they change how PCRE2 goes about a match, and this engine does none of that |

A setting anywhere else is an error. In Unicode mode `"\r\n"` is one
grapheme, which ends a line by any of the settings but `(*NUL)`.

In `(*UCP)`, `\d` is `\p{Nd}`; `\w` a letter, a number, a mark that takes
no space or punctuation that joins (`\p{L}`, `\p{N}`, `\p{Mn}`, `\p{Pc}`),
and `\b` is between one of those and another; and `\s` is `\p{Z}`, `\h`
or `\v`. The POSIX classes are those of PCRE2: `[[:alpha:]]` is `\p{L}`,
`[[:digit:]]` `\p{Nd}`, `[[:punct:]]` `\p{P}` and the symbols below 256,
and so on. Inside the pattern, `(?aD)` makes `\d` of ASCII again,
`(?aS)` `\s`, `(?aW)` `\w` and `\b`, `(?aP)` the POSIX classes, and
`(?aT)` `[:digit:]` and `[:xdigit:]` alone; `(?a)` is all of them, and
`(?-aD)` and the others turn them off. Without `(*UCP)` they change
nothing.

```typescript
let words(re:RegExp, s:Text):[Text] {
  var out:[Text] = []
  for m in re.matchAll(s) { out.push(m.text) }
  out
}

let main() {
  let s = "naïve ２０２６"
  say("0: ", words(/\w+/, s))
  say("1: ", words(/(*UCP)\w+/, s))
  say("2: ", words(/(*UCP)\d+/, s))
  say("3: ", words(/(*UCP)(?aW)\w+/, s))
  say("4: ", words(/(*NOTEMPTY)x*/, "axxb"))
  say("5: ", words(/(*CRLF)^\w/m, "a\nb\r\nc"))
}
```

```text
0: ["na", "ve"]
1: ["naïve", "２０２６"]
2: ["２０２６"]
3: ["na", "ve"]
4: ["xx"]
5: ["a", "c"]
```

## Script runs

`(*sr:x)`, or `(*script_run:x)`, matches what `x` does if all of it is of
one script. A code point of Common or Inherited, such as a space or an
accent, may be with any; Han may be with Hiragana and Katakana, with
Hangul, or with Bopomofo, as Japanese, Korean and Chinese mix them; and
the decimal digits must be of one set of ten. A code point's scripts are its
Script_Extensions. If not, it may be tried another way: `(*asr:x)`, or
`(*atomic_script_run:x)`, is not. Such a check catches a name spelt with
a letter of another script that looks the same.

```typescript
let main() {
  say("0: ", /^(*sr:\p{L}+)$/.test("paypal"))
  say("1: ", /^(*sr:\p{L}+)$/.test("pаypal"))
  say("2: ", /^(*sr:\p{L}+)$/.test("東京とトウキョウ"))
  if let m = /(*sr:\d+)/.exec("12٣٤") { say("3: ", m.text) }
}
```

```text
0: true
1: false
2: true
3: 12
```

## Callouts

`(?C1)` is a callout: a place where a function of the program is called,
with what the match is doing there. `(?C)` is `(?C0)`, and the number is
at most 255. In place of a number there may be text, between two of
`` ` `` `'` `"` `^` `%` `#` `$`, or between `{` and `}`; the delimiter
that ends it, written twice, is itself: `(?C"say ""hi""")`.

A callout does nothing until `re.callout(f)` makes a `RegExp` whose
callouts call `f`. `f` is given a `Callout`, and what it gives back says
how to go on: `0` as if nothing had happened, more than `0` as if the
pattern failed here, so that it backtracks, and less than `0` by ending
the search, with no match. `re` is not changed, and the two are `==`.

| Field        | Type                | Is                                               |
| ------------ | ------------------- | ------------------------------------------------ |
| `.number`    | `I64`               | the callout's number, `0` if it has text         |
| `.text`      | `Bytes`             | its text, empty if it has a number               |
| `.index`     | `I64`               | where the match is                               |
| `.start`     | `I64`               | where the try at a match began                   |
| `.captures`  | `[Range<I64>?]`     | where each group has matched so far: `[0]` from where the match begins to `.index`, `nil` a group that has not |
| `.mark`      | `Bytes?`            | the name of the last mark passed; see [Verbs](#verbs) |

Places count units, as those of a `Match` do. The function may be a
closure that keeps what it learns, in an array or a map, since it cannot
change a `var`.

```typescript
let main() {
  var tried:[I64] = []
  let re = /\w+(?C1)!/.callout({ c in
    tried.push(c.index)
    0
  })
  say("0: ", re.test("ab!"))
  say("1: ", tried)
  // Only the words that begin with a capital: the closure has the text.
  let s = "Hello world, and Tsugi"
  let capital = /\b(\w+)(?C"cap")/.callout({ c in
    let at = c.captures[1] ?? (0..<0)
    if /^\p{Lu}/.test(s[at]) { 0 } else { 1 }
  })
  for m in capital.matchAll(s) { say("2: ", m.text) }
}
```

```text
0: true
1: [2]
2: Hello
2: Tsugi
```

## Using one

| Function                 | Result         | Does                                                   |
| ------------------------ | -------------- | ------------------------------------------------------ |
| `re.test(s)`             | `Bool`         | whether `re` matches anywhere in `s`                   |
| `re.exec(s)`             | `Match<T>?`    | the first match, or `nil`                              |
| `re.matchAll(s)`         | `[Match<T>]`   | every match, left to right, none overlapping           |
| `re.replace(s, with: t)` | `T`            | `s` with its first match replaced by `t`               |
| `re.replaceAll(s, with: t)` | `T`         | `s` with every match replaced by `t`                   |
| `re.replaceWith(s, f)`   | `T`            | `s` with its first match `m` replaced by `f(m)`        |
| `re.replaceAllWith(s, f)` | `T`           | `s` with every match `m` replaced by `f(m)`            |
| `re.splitted(s)`         | `[T]`          | the pieces of `s` between the matches                  |
| `re.callout(f)`          | `RegExp`       | `re`, its callouts calling `f`; see [Callouts](#callouts) |
| `re.source`              | `Bytes`        | the pattern                                            |
| `re.switches`            | `Bytes`        | the switches                                           |

`T` is the type of `s`, `Text` or `Bytes`, and what comes back is of the
same type. A `RegExp` prints as `/source/switches`, and two are `==` when
their sources and switches are; it is `Hashable` too.

After an empty match the next search starts one unit on, so
`/x*/.matchAll("axb")` finds an empty match at 0, `x` at 1, and empty
matches at 2 and 3.

`splitted` gives one more piece than there are matches; the groups of a match
are not among the pieces. An empty match at the very start or end of `s`
does not split it.

```typescript
let main() {
  say("0: ", /\s*,\s*/.splitted("a , b,c,, d"))
  if let .ok(empty) = RegExp("") { say("1: ", empty.splitted("abc")) }
  say("2: ", /-/.splitted("-a-"))
}
```

```text
0: ["a", "b", "c", "", "d"]
1: ["a", "b", "c"]
2: ["", "a", ""]
```

### Every match, and no `g`

JavaScript and Perl ask for every match with a switch, `/x/g`. Here the name of
the function asks:

| For              | The first match          | Every match                  |
| ---------------- | ------------------------ | ---------------------------- |
| what matched     | `re.exec(s)`             | `re.matchAll(s)`             |
| another in place | `s.replaced(re, with: t)` | `s.replacedAll(re, with: t)` |

```typescript
let main() {
  let word = /\w+/
  for m in word.matchAll("one two") { say("0: ", m.index, " ", m.text) }
  say("1: ", "one two".replaced(word, with: "<$&>"))
  say("2: ", "one two".replacedAll(word, with: "<$&>"))
  say("3: ", word.test("one"), " ", word.test("one"))
}
```

```text
0: 0 one
0: 4 two
1: <one> two
2: <one> <two>
3: true true
```

- The other switches say what the pattern matches, and `g` does not: it says how
  many matches are wanted, which is not for the pattern to know.
- A `RegExp` is a value and remembers nothing. One of JavaScript's with a `g`
  keeps the place where it stopped, its `lastIndex`, so that the same `test` of
  the same text is `true` and then `false`.
- What comes back is always of one type: a `Match<T>?` from `exec`, and a
  `[Match<T>]`, each with its groups, from `matchAll`. `s.match(re)` of
  JavaScript gives a match, or with a `g` texts without their groups.

### `Match<T>`

| Field       | Type           | Is                                                         |
| ----------- | -------------- | ---------------------------------------------------------- |
| `.text`     | `T`            | what matched                                               |
| `.index`    | `I64`          | where it starts                                            |
| `.range`    | `Range<I64>`   | where it starts and ends                                   |
| `.captures` | `[T?]`         | the groups: `[0]` is the whole match, `nil` a group that took no part |
| `.named`    | `[Bytes:T]`    | the named groups that took part, by name                   |
| `.mark`     | `Bytes?`       | the name of the last mark it passed; see [Verbs](#verbs)   |
| `.input`    | `T`            | the text that was searched                                 |

`m[1]` is `m.captures[1]`, what the first group matched, and `m["year"]` is
`m.named["year"]`, what the group of that name did. Both are a `T?`, `nil` if
the group took no part. `m[n]` traps where the pattern has no group `n`, and
`m["none"]` is `nil`.

Places count units: graphemes in Unicode mode, so that `s[m.range]` of a
`Text` is the match, and bytes in bytes mode.

A `Match` is printed, and compared, as a struct is. `.input` is left out of what
is printed, as it may be long. `re.exec(s) == nil` says that there is no match,
as `!re.test(s)` does.

```typescript
let main() {
  let s = "née 2026-12-07"
  if let m = /(?<y>\d+)-(?<m>\d+)-(\d+)?/.exec(s) {
    say("0: ", m.index)
    say("1: ", m.range)
    say("2: ", s[m.range])
    say("3: ", m["y"]! ++ "/" ++ m[2]!)
    say("4: ", m.captures)
  }
  say("5: ", /é+/.exec(s))
}
```

```text
0: 4
1: 4..<14
2: 2026-12-07
3: 2026/12
4: [some("2026-12-07"), some("2026"), some("12"), some("07")]
5: some(Match(text: "é", index: 1, range: 1..<2, captures: [some("é")], named: [:], mark: nil))
```

### Replacing

In the text that replaces a match:

| Write                 | For                                          |
| --------------------- | -------------------------------------------- |
| `$&` `$0`             | the whole match                              |
| `$1` ... `$99`        | a group; two digits if there are that many groups |
| `${1}`                | a group, when a digit follows                |
| `${name}` `$<name>`   | a named group                                |
| `$+`                  | the group of the highest number that took part |
| `` $` `` `$'`         | the text before the match, and after it      |
| `$_`                  | all of the text                              |
| `$*MARK` `${*MARK}`   | the name of the last mark; see [Verbs](#verbs) |
| `$$`                  | a `$`                                        |

A group that took no part is empty, and a `$` that is none of these is
itself.

A `Text` has the same by its own name: `s.replaced(re, with: t)` is
`re.replace(s, with: t)`, and `s.replacedAll` its `replaceAll`;
`s.replace(re, with: t)` and `s.replaceAll` [change a `var`](Text.md#changing-in-place);
and `s.splitted(re)` is `re.splitted(s)`. A `Text` may stand for `re` in each.
What is called on the `RegExp` changes nothing, and gives a new text.

```typescript
let main() {
  let re = /(?<w>\w+)@(\w+)/
  say("0: ", re.replaceAll("me@here you@there", with: "$2:${w}"))
  say("1: ", /o/.replace("foo", with: "[$&]"))
  say("2: ", /o/.replaceAll("foo", with: "$$"))
}
```

```text
0: here:me there:you
1: f[o]o
2: f$$
```

`replaceWith` and `replaceAllWith` take a function in place of the text:
each match is replaced by what the function gives for it, a `Match<T>`,
as it is, with no `$` in it read. The function chooses them by itself, so
`re.replaceAll(s) { ... }` is the same. By the `Text`, `s.replacedAll(re) { ... }`
gives a new one, and `s.replaceAll(re) { ... }` changes a `var`.

```typescript
let main() {
  let prices = "tea $3, cake $12"
  say("0: ", /\$(\d+)/.replaceAllWith(prices, { m in
    let n = Int64::parse((m[1] ?? "0").bytes) ?? 0
    "$" ++ (n * 2).toText()
  }))
  say("1: ", /\w+/.replaceWith("hello world", { m in "<" ++ m.text ++ ">" }))
  say("2: ", "a1b22".replacedAll(/\d+/) { m in "<" ++ m.text ++ ">" })
}
```

```text
0: tea $6, cake $24
1: <hello> world
2: a<1>b<22>
```

## The engine

Matching is by backtracking, as in PCRE and Perl, over a small program the
pattern is compiled to. It tries the choices of `|` in order and repeats
greedily unless told otherwise, so the first match found is the one Perl
would find. Like those engines it can take very long on a pattern such as
`(a*)*b` against many `a`s with no `b`; an atomic group or a possessive
repeat is how to stop it trying again.

As PCRE2 does, a search gives up when it has gone back 10,000,000 times:
the program stops, with a message on standard error, as it does on an
index out of range. `(*LIMIT_MATCH=n)` at the start of the pattern sets
another limit.
