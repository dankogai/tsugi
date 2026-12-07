# RegExp

A `RegExp` is a regular expression, in the syntax of PCRE (Perl's), with
its own engine. It matches a `String` or `Bytes`, and in its default
mode it reads text as characters, as `String` does: `.` is a whole
character, however many code points make it.

```tsugi
let main() {
  let s = "café ne\u{301}e 🇯🇵 ok"
  say(/caf./.test(s))
  if let m = /(\X) (\w+)$/.exec(s) {
    say(m.text)
    say(m.captures[1] ?? "")
  }
  for m in /./.matchAll("né🇯🇵") { say(`${m.index}: ${m.text}`) }
  say(/\s+/.split(s))
  say(/(\w+)@(\w+)/.replaceAll("me@here you@there", with: "$2 at $1"))
}
```

```text
true
🇯🇵 ok
🇯🇵
0: n
1: é
2: 🇯🇵
[café, née, 🇯🇵, ok]
here at me there at you
```

## Literals

`/pattern/switches` is a `RegExp`. The pattern is checked when the
program is compiled, and a mistake in it is a compile error:

```
let main() { say(/a{3,2}/) }
```

```text
x.tsugi:1:18: error: the counts of `{3,2}` are out of order
```

A `/` starts a literal where a value is wanted: at the start of an
expression, after an operator, `(`, `[`, `{`, `,`, `:` or `=`, and after a
keyword such as `return`. After a value (a name, a number, `)`, `]`, `}`,
`self`, `true`, `false`, `nil`) it divides, so `a / b / c` is still
arithmetic. A literal ends at the next `/` that is not escaped and not in
a `[...]` class, and on its own line: `\/` is a `/` in the pattern.

A literal is made once, the first time it runs, and kept.

stage0 reads only ASCII in a literal; write `\x{e9}` for `é` there.

## Making one at run time

`RegExp(source)` and `RegExp(source, switches)` compile a pattern while the
program runs. Each may be a `String` or `Bytes`, and the result is a
`Result<RegExp, Bytes>`, the error saying what is wrong:

```tsugi
let main() {
  let word = "caf"
  if let .ok(re) = RegExp(word ++ "é", "i") { say(re.test("CAFé")) }
  match RegExp('(ab') {
    .ok(re) => say(re),
    .err(why) => say(why),
  }
}
```

```text
true
`(` is not closed
```

## Switches

| Switch | Does                                                              |
| ------ | ----------------------------------------------------------------- |
| `i`    | case is ignored; for now only of the ASCII letters               |
| `m`    | `^` and `$` match at the start and end of every line              |
| `s`    | `.` matches a line end too                                        |
| `x`    | white space and `#` comments in the pattern are ignored           |
| `n`    | `( )` does not capture; only a named group does                   |
| `b`    | bytes mode: a unit is a byte                                      |
| `u`    | Unicode mode, the default: a unit is a character                  |

`b` and `u` cannot both be on, and any other letter is an error. There is
no `g`: `matchAll` and `replaceAll` are how to ask for every match.
Inside a pattern `(?i)`, `(?-i)` and `(?i:...)` switch `i`, `m`, `s`, `x`
and `n` for what follows, or for the group.

## Characters and bytes

In Unicode mode, the default, the unit of matching is a character: a
grapheme cluster, as `String` counts them. `.` is one character (other
than a line end, unless `s` is on), and so is `\X`, which is there for
the patterns of other languages and matches a line end too. A literal
character matches only a whole character, so `/e/` does not match the
first half of `e` with an accent after it, and `/e\x{301}/` matches it.
`"\r\n"` is one character and one line end.

A class (`[a-z]`, `\w`, `[[:alpha:]]`) looks at the first code point of a
character.

A `Bytes` matched in Unicode mode is read as UTF-8, a byte that is not
part of a character standing for itself, as `String(bs)` reads it.

In bytes mode, `/.../b`, the unit is a byte: `.` is one byte, `\xff` is the
byte 255, and a `String` is matched as its UTF-8.

```tsugi
let main() {
  say(/^.$/.test("🇯🇵"))
  say(/^.$/b.test("🇯🇵"))
  say(/e/.test("e\u{301}"))
  say(/\xc3/b.test("é"))
}
```

```text
true
false
false
true
```

## What a pattern can hold

| Form                       | Matches                                                   |
| -------------------------- | --------------------------------------------------------- |
| `a` `\.` `\x41` `\x{e9}` `\o{101}` `\101` `\cI` | that character                       |
| `\t` `\n` `\r` `\f` `\e` `\a` | tab, line feed, return, form feed, escape and bell |
| `\Q...\E`                  | the text between, every character as itself               |
| `.`                        | any one unit but a line end, unless `s` is on             |
| `\X`                       | any one unit                                              |
| `\N`                       | any one unit but a line end                               |
| `\R`                       | a line end: `\r\n`, `\n`, `\r`, and the other Unicode ones |
| `[abc]` `[^abc]` `[a-z]`   | one of these, none of these, one in this range            |
| `\d` `\w` `\s`             | an ASCII digit, word character (`[A-Za-z0-9_]`) or white space |
| `\D` `\W` `\S`             | any other                                                 |
| `\h` `\v` `\H` `\V`        | horizontal or vertical white space of Unicode, or not     |
| `[[:alpha:]]` `[[:^digit:]]` | a POSIX class, of ASCII: `alnum` `alpha` `ascii` `blank` `cntrl` `digit` `graph` `lower` `print` `punct` `space` `upper` `word` `xdigit` |
| `xy` `x\|y`                | `x` then `y`; `x` or else `y`                             |
| `x*` `x+` `x?` `x{n}` `x{n,}` `x{n,m}` `x{,m}` | repeats, as many as can be; a count is at most 65535 |
| `x*?` `x+?` ... `x{n,m}?`  | as few as can be                                          |
| `x*+` `x++` ... `x{n,m}+`  | as many as can be, and never fewer                        |
| `(x)`                      | a group, captured                                         |
| `(?<name>x)` `(?'name'x)` `(?P<name>x)` | a group, captured with a name               |
| `(?:x)`                    | a group, not captured                                     |
| `(?>x)`                    | an atomic group: once matched, never tried another way    |
| `\1` `\g1` `\g{1}` `\g{-1}` | what group 1, or the last group before, matched          |
| `\k<name>` `\k'name'` `\k{name}` `\g{name}` `(?P=name)` | what the named group matched |
| `(?=x)` `(?!x)`            | `x` follows, or does not                                  |
| `(?<=x)` `(?<!x)`          | `x` comes before, or does not; `x` must be of a fixed length, each of its choices |
| `^` `$`                    | the start, and the end or before a last line end; with `m`, of any line |
| `\A` `\z` `\Z`             | the start, the end, and the end or before a last line end |
| `\b` `\B`                  | between a `\w` and a `\W` (or the ends), or not           |
| `\G`                       | where the search began                                    |
| `\K`                       | the match starts here, what came before still being needed |
| `(?#...)`                  | a comment                                                 |

Not yet: `\p{...}` and `\P{...}`, case ignored beyond ASCII, recursion
(`(?R)`, `(?1)`), conditions (`(?(1)...)`), `(?|...)` and verbs such as
`(*FAIL)`. Each is an error that says so, so a pattern that uses one will
not quietly match something else.

## Using one

| Function                 | Result         | Does                                                   |
| ------------------------ | -------------- | ------------------------------------------------------ |
| `re.test(s)`             | `Bool`         | whether `re` matches anywhere in `s`                   |
| `re.exec(s)`             | `Match<T>?`    | the first match, or `nil`                              |
| `re.matchAll(s)`         | `[Match<T>]`   | every match, left to right, none overlapping           |
| `re.replace(s, with: t)` | `T`            | `s` with its first match replaced by `t`               |
| `re.replaceAll(s, with: t)` | `T`         | `s` with every match replaced by `t`                   |
| `re.split(s)`            | `[T]`          | the pieces of `s` between the matches                  |
| `re.source`              | `Bytes`        | the pattern                                            |
| `re.switches`            | `Bytes`        | the switches                                           |

`T` is the type of `s`, `String` or `Bytes`, and what comes back is of the
same type. A `RegExp` prints as `/source/switches`, and two are `==` when
their sources and switches are.

After an empty match the next search starts one unit on, so
`/x*/.matchAll("axb")` finds an empty match at 0, `x` at 1, and empty
matches at 2 and 3.

`split` gives one more piece than there are matches; the groups of a match
are not among the pieces. An empty match at the very start or end of `s`
does not split it.

```tsugi
let main() {
  say(/\s*,\s*/.split("a , b,c,, d"))
  if let .ok(empty) = RegExp("") { say(empty.split("abc")) }
  say(/-/.split("-a-"))
}
```

```text
[a, b, c, , d]
[a, b, c]
[, a, ]
```

### `Match<T>`

| Field       | Type           | Is                                                         |
| ----------- | -------------- | ---------------------------------------------------------- |
| `.text`     | `T`            | what matched                                               |
| `.index`    | `I64`          | where it starts                                            |
| `.range`    | `Range<I64>`   | where it starts and ends                                   |
| `.captures` | `[T?]`         | the groups: `[0]` is the whole match, `nil` a group that took no part |
| `.named`    | `[Bytes:T]`    | the named groups that took part, by name                   |
| `.input`    | `T`            | the text that was searched                                 |

Places count units: characters in Unicode mode, so that `s[m.range]` of a
`String` is the match, and bytes in bytes mode.

```tsugi
let main() {
  let s = "née 2026-12-07"
  if let m = /(?<y>\d+)-(?<m>\d+)-(\d+)?/.exec(s) {
    say(m.index)
    say(m.range)
    say(s[m.range])
    say(m.named['y'] ?? "")
    say(m.captures)
  }
}
```

```text
4
4..<14
2026-12-07
2026
[some(2026-12-07), some(2026), some(12), some(07)]
```

### Replacing

In the text that replaces a match:

| Write                 | For                                          |
| --------------------- | -------------------------------------------- |
| `$&` `$0`             | the whole match                              |
| `$1` ... `$99`        | a group; two digits if there are that many groups |
| `${1}`                | a group, when a digit follows                |
| `${name}` `$<name>`   | a named group                                |
| `$$`                  | a `$`                                        |

A group that took no part is empty, and a `$` that is none of these is
itself.

```tsugi
let main() {
  let re = /(?<w>\w+)@(\w+)/
  say(re.replaceAll("me@here you@there", with: "$2:${w}"))
  say(/o/.replace("foo", with: "[$&]"))
  say(/o/.replaceAll("foo", with: "$$"))
}
```

```text
here:me there:you
f[o]o
f$$
```

## The engine

Matching is by backtracking, as in PCRE and Perl, over a small program the
pattern is compiled to. It tries the choices of `|` in order and repeats
greedily unless told otherwise, so the first match found is the one Perl
would find. Like those engines it can take very long on a pattern such as
`(a*)*b` against many `a`s with no `b`; an atomic group or a possessive
repeat is how to stop it trying again.
