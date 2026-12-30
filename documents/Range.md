# Range

A `Range<I>` is the integers from one to another, as a value. It is a type
of its own: a range is kept in a variable, handed to a function, walked,
and asked what is in it. A range may be of [`Byte`s](#bytes) too,
`'a'...'z'`, and of [floats](#floats), `0.0 ... 1.0`, which is not walked.

```typescript
let main() {
  let upTo = 1..<5
  let through = 1...5
  say("0: ", upTo)
  say("1: ", through)
  say("2: ", upTo.toArray())
  say("3: ", through.toArray())
  say("4: ", through.count)
  say("5: ", through.map { $0 * $0 })
  for i in -1 ... +1 { print(i) }
  say("")
  let xs = [10, 20, 30, 40, 50]
  say("6: ", xs[1..<3])
}
```

```text
0: 1..<5
1: 1...5
2: [1, 2, 3, 4]
3: [1, 2, 3, 4, 5]
4: 5
5: [1, 4, 9, 16, 25]
-101
6: [20, 30]
```

## Literals

| Written           | Is                                              |
| ----------------- | ----------------------------------------------- |
| `first...last`    | from `first` through `last`, which is included  |
| `first..<finish`  | from `first` up to `finish`, which is not       |

- The two ends are any expressions, of one integer type. A sign is fine
  at either: `-1 ... +1`, `-3 ..< -1`.
- Spaces around the dots are as you like, so long as both sides agree:
  `0..<n` and `0 ..< n` are the same. With a sign after it, the dots need
  a space, `... -1`, or the end parentheses, `...(-1)`, since `...-` would be
  one operator, as in Swift.
- `..<` and `...` bind tighter than a comparison and looser than
  arithmetic, so `n - 1...n + 1` is `(n - 1)...(n + 1)`, and
  `1..<n == 1..<3` compares two ranges.
- They do not chain: `1..<2...3` is an error.
- One end may be [left out](#one-end): `first...`, `...last` and
  `..<finish`.

```typescript
let main() {
  let n = 3
  say("0: ", -1 ... +1)
  say("1: ", (-3 ..< -1).toArray())
  say("2: ", (n - 1...n + 1).toArray())
  say("3: ", 1..<n == 1..<3)
  say("4: ", 1..<3 == 1...2)
}
```

```text
0: -1...1
1: [-3, -2]
2: [2, 3, 4]
3: true
4: false
```

The last line is `false`. Two ranges are equal when they are written
alike: the same ends, and the same kind. `1..<3` and `1...2` hold the same
integers and are not equal.

## Integers

A range is of integers, of [`Byte`s](#bytes) or of
[`Grapheme`s](#graphemes), and of nothing else:
`1.0..<2.0` is an error. Any integer type will do.

```typescript
let main() {
  let small = U8(250)...U8(255)
  say("0: ", small.toArray())
  let signed:Range<I8> = -128 ... -126
  say("1: ", signed.toArray())
  let high:U8 = 3
  say("2: ", (0..<high).toArray())
  say("3: ", (I64::max - 1...I64::max).toArray())
  say("4: ", (U64::max - 2 ..< U64::max).count)
}
```

```text
0: [250, 251, 252, 253, 254, 255]
1: [-128, -127, -126]
2: [0, 1, 2]
3: [9223372036854775806, 9223372036854775807]
4: 2
```

- With nothing else to go on the ends are `Int64`, as any integer literal
  is. A literal takes the type of the other end, `0..<high`, or of what
  the range is wanted as, `let r:Range<I8> = ...`.
- The two ends are of the same type: `U8(1)..<I8(2)` is an error.
- A range can reach the greatest integer of its type. `250...255` of
  `U8` is walked without ever working out 256.

## What a range has

| Written          | Result    | Is                                           |
| ---------------- | --------- | -------------------------------------------- |
| `r.lowerBound`   | `I`       | where it begins                              |
| `r.upperBound`   | `I`       | where it ends                                |
| `r.closed`       | `Bool`    | whether `upperBound` is in it: `...` or `..<` |
| `r.count`        | `Int64`   | how many integers are in it, or `Int64::max` if there are more |
| `r.isEmpty`      | `Bool`    | whether there are none                       |
| `r.has(x)`       | `Bool`    | whether `x` is one of them                   |
| `r.stride(by: n)` | `Stride<I>` | every `n`th of them: [a step](#a-step)    |

```typescript
let main() {
  let r = -1 ... +1
  say("0: ", r.lowerBound)
  say("1: ", r.upperBound)
  say("2: ", r.closed)
  say("3: ", r.count)
  say("4: ", r.has(1))
  say("5: ", r.has(2))
  say("6: ", (3..<3).isEmpty)
  say("7: ", (3...3).isEmpty)
  say("8: ", (5..<1).toArray())
  say("9: ", (5...1).count)
}
```

```text
0: -1
1: 1
2: true
3: 3
4: true
5: false
6: true
7: false
8: []
9: 0
```

- A range whose end comes before its start is empty. Writing one is not
  an error, and walking it does nothing.
- `count` and `has` are worked out from the two ends, without a walk.
- A range is `Textable`, as it is written, and `Equatable` and
  `Hashable` where its integers are.
- `Range(first, last, closed)` makes one as any struct is made, which is
  what the two literals do.

## One end

A range may be written with one end. The other is then as far as the
type goes: its greatest integer, or its least.

| Written      | Is                                   | Of `Int64`, the same as |
| ------------ | ------------------------------------ | ----------------------- |
| `first...`   | from `first` on                      | `first...I64::max`      |
| `...last`    | everything through `last`            | `I64::min...last`       |
| `..<finish`  | everything before `finish`           | `I64::min..<finish`     |

```typescript
let main() {
  let xs = [10, 20, 30, 40, 50]
  say("0: ", xs[2...])
  say("1: ", xs[...2])
  say("2: ", xs[..<2])
  say("3: ", "hello, world"[7...])
  let from = 3...
  say("4: ", from.prefix(3))
  say("5: ", from.has(1000000))
  say("6: ", (...3).has(-1000000))
  say("7: ", (1...).lazy.map { $0 * $0 }.prefix(4).toArray())
  for i in 7... {
    if i > 9 { break }
    print(i)
  }
  say("")
  say("8: ", (U8(253)...).toArray())
  say("9: ", (..<U8(3)).toArray())
  say("10: ", (3...) == 3...I64::max)
  say("11: ", from)
}
```

```text
0: [30, 40, 50]
1: [10, 20, 30]
2: [10, 20]
3: world
4: [3, 4, 5]
5: true
6: true
7: [1, 4, 9, 16]
789
8: [253, 254, 255]
9: [0, 1, 2]
10: true
11: 3...9223372036854775807
```

- It is a `Range` like any other, of the type of the end that is
  written: nothing about it says that an end was left out. So it prints
  with both, as the last line shows.
- `...b` is a [spread](Function.md#spreading-a-sequence) among the arguments
  of a call and in the brackets of an array, a map or a set, so a range with
  no start is in parentheses there: `say((...3))`, `[(...3)]`.
- As an index it means what it looks like: `xs[n...]` goes through the
  last place and `xs[..<n]` begins at the first, wherever those are.
  That is the rule for any range of `Int64` that begins at `I64::min`
  or ends through `I64::max`.
- `first...` ends where an expression can: before `)`, `]`, `}`, a
  comma, the `{` of a `for`, or the end of the line. Anywhere else the
  `...` goes on to the other end, so `a... + 1` is `a...(+1)`.
- There is no `first..<`: it would be `first...` less one integer.
- Walking `first...` to its end takes as long as it sounds. Take what is
  wanted with `prefix`, `lazy`, or a `break`.

## A sequence

A range is a `Sequence<I>`, so it has everything
[a sequence has](Sequence.md#what-every-sequence-has), and a `for` takes
one. It is a [`Collection`](Sequence.md#collection) too, and so is a stride:
`(1...9).at(4)` is `some(5)`, and `picked()` of a range takes no longer for a
long one.

```typescript
let total(r:Range<I64>):I64 { r.reduce(0) { $0 + $1 } }

let main() {
  say("0: ", total(1...100))
  say("1: ", (1...10).filter { $0 % 3 == 0 })
  say("2: ", (1...3).first)
  say("3: ", (1...5)[2...])
  say("4: ", (1...3).zip(4...6))
  say("5: ", (1...1000000).lazy.map { $0 * 2 }.prefix(3).toArray())
  let countdown = 0..<3
  for i in countdown { print(i) }
  say("")
  for i in U8(254)...U8(255) { print(i) }
  say("")
}
```

```text
0: 5050
1: [3, 6, 9]
2: some(1)
3: [3, 4, 5]
4: [(1, 4), (2, 5), (3, 6)]
5: [2, 4, 6]
012
254255
```

`for i in a ..< b` with the range written there, of `Int64`, makes no
range at all: it counts. Any other is walked as a sequence is.

## A step

`r.stride(by: n)` is every `n`th integer of the range `r`. With `n` more
than zero it begins at the first and goes up; with `n` less than zero it
begins at the last and goes down.

```typescript
let main() {
  say("0: ", (0..<10).stride(by: 2).toArray())
  say("1: ", (0...10).stride(by: 5).toArray())
  say("2: ", (0..<10).stride(by: 3).toArray())
  say("3: ", (0..<10).stride(by: -2).toArray())
  say("4: ", (1...10).stride(by: -1).toArray())
  for i in (1...3).stride(by: -1) { print(i) }
  say("")
  let evens = (0..<10).stride(by: 2)
  say("5: ", evens)
  say("6: ", evens.count)
  say("7: ", evens.map { $0 * $0 })
  say("8: ", (0...).stride(by: 1000).prefix(3))
  say("9: ", (U8(0)...).stride(by: 100).toArray())
  say("10: ", (10...1).stride(by: -1).toArray())
}
```

```text
0: [0, 2, 4, 6, 8]
1: [0, 5, 10]
2: [0, 3, 6, 9]
3: [9, 7, 5, 3, 1]
4: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
321
5: (0..<10).stride(by: 2)
6: 5
7: [0, 4, 16, 36, 64]
8: [0, 1000, 2000]
9: [0, 100, 200]
10: []
```

- The result is a `Stride<I>`, a sequence of its own, with `range` and
  `step` for what it was made of, and a `count` and an `isEmpty` that
  cost no walk.
- The step is an `Int64`, whatever the range is of.
- Going down begins at the last integer that is in the range: 9 for
  `0..<10`. So `(0..<10).stride(by: -2)` is the odd ones, and not
  `(0..<10).stride(by: 2)` backwards.
- A countdown is the range it counts through, walked down:
  `(1...10).stride(by: -1)`. `10...1` is empty, as the last line shows,
  and stays so at any step.
- A step past the end is fine, `(0..<10).stride(by: 100)` being `[0]`. A
  step of zero goes nowhere, and traps.
- No step is taken past the last integer, so a stride to the greatest
  of a type, `(U8(0)...).stride(by: 100)`, is safe.

## A slice

As an index, a range takes the elements at its places: `a[m..<n]` is a
new array of `a[m]` up to but not `a[n]`, and `a[m...n]` includes `a[n]`.
[`Bytes`](Bytes.md) are sliced the same way. A slice of a `var` can be
[assigned to and changed](Array.md#in-the-middle): `a[m..<n].sort()`.

```typescript
let main() {
  let xs = [10, 20, 30, 40, 50]
  let n = 3
  say("0: ", xs[1..<n])
  say("1: ", xs[1...n])
  say("2: ", xs[n..<xs.count])
  say("3: ", xs[2..<2])
  let middle = 1..<4
  say("4: ", xs[middle])
  let text = "hello, world"
  say("5: ", text[0..<5])
  say("6: ", text[7...11])
  var ys = xs[0...1]
  ys.push(99)
  say("7: ", ys)
  say("8: ", xs)
  say("9: ", xs[1 ... -2], " ", xs[..< -1], " ", xs.sliced(2, -1))
}
```

```text
0: [20, 30]
1: [20, 30, 40]
2: [40, 50]
3: []
4: [20, 30, 40]
5: hello
6: world
7: [10, 20, 99]
8: [10, 20, 30, 40, 50]
9: [20, 30, 40] [10, 20, 30, 40] [30, 40]
```

- `xs[m..<n]` is `xs.sliced(m, n)`: a copy, so changing it does not change
  `xs`.
- The range is of `Int64`, as an index is, and it may be a value as well
  as a literal: `xs[middle]`.
- The places must be there: `xs[m..<n]` traps unless
  `0 <= m <= n <= xs.count`. An empty range takes an empty slice, and
  still traps if it begins outside.
- An end below zero counts from the last place, as [an index](Array.md)
  does: `xs[m ... -n]` is `xs[m...xs.count - n]`, so `xs[... -1]` is all of
  `xs` and `xs[..< -1]` all but the last. It traps if `xs` is too short for
  it. A start is not counted so: one below zero traps.
- Only as an index does such a range mean that. By itself `2 ... -2` is empty,
  as any whose end comes before its start.
- With [one end](#one-end) a slice takes the rest: `xs[n...]` is from
  place `n` through the last, and `xs[..<n]` and `xs[...n]` begin at the
  first. `xs[...]` is all of `xs`.
- `xs[m..<n] = ys` puts the elements of `ys` in the place of those, however
  many there are of each: see [Array.md](Array.md#in-the-middle).
- A [`Text`](Text.md#places-and-slices) is sliced too, by places
  counted in graphemes: `s[m..<n]` is a Text.
- A map is not sliced: its brackets take a key.

## A pattern

A range is a pattern in `match`, which an integer fits if it is in the
range. One end may be left out here too.

```typescript
let sign(n:I64):Text {
  match n {
    ..<0 => "negative"
    0 => "zero"
    1... => "positive"
  }
}

let grade(score:U8):Text {
  match score {
    90...100 => "A"
    80..<90 => "B"
    70..<80 => "C"
    ...69 => "F"
    _ => "?"
  }
}

let main() {
  for n in [-5, 0, 7] { print(sign(n) ++ " ") }
  say("")
  for s in [U8(100), 85, 70, 3, 101] { print(grade(s)) }
  say("")
  let at = (3, 12)
  say("0: ", match at {
    (0..<10, 0..<10) => "near",
    (_, 10...) => "far down",
    _ => "far",
  })
  let found:I64? = .some(2)
  say("1: ", match found {
    .some(1...3) => "a few",
    .some(_) => "more",
    nil => "none",
  })
}
```

```text
negative zero positive 
ABCF?
0: far down
1: a few
```

- The ends are integer literals, with `-` before them or not, and are of
  the type matched: a `U8` above, so `0...300` would be an error.
- A range with no integer in it, `5...1` or `0..<0`, is an error: it
  could match nothing.
- Range patterns nest, inside a tuple's or a choice's pattern.
- A `match` on an integer whose arms leave no integer of the type out
  needs no `_`, as `sign` above does not: `..<0`, `0` and `1...` cover
  every `Int64`. One that does leave some out is an error that names the
  least of them: without the arm `0`, `` `match` does not cover `0` ``.
  `grade` leaves out 70 to 255 of a `U8`, and so has its `_`.
- Only the arms' own integers and ranges count toward that; one inside a
  tuple or a choice, as `(0..<10, _)` or `.some(1...3)`, does not.
- Arms are tried in order, so a range may overlap one before it. One that
  those before it leave nothing of is an error.
- A range pattern is written, not computed: `0...m` is an error, with
  `m` a name. Use `if` for that, or `r.has(x)`.

## Bytes

A range may be of [`Byte`s](Bytes.md#byte), from one to another by their
numbers. Its ends are [literals of one byte](Bytes.md#byte), or Bytes
that something else gave.

```typescript
let kind(b:Byte):Text {
  match b {
    'a'...'z' => "lower"
    'A'...'Z' => "upper"
    '0'...'9' => "digit"
    ...' ' => "blank"
    _ => "other"
  }
}

let half(b:Byte):Text {
  match b {
    ..<'\x80' => "ASCII"
    '\x80'... => "past it"
  }
}

let main() {
  let lower = 'a'...'z'
  say("0: ", (lower, lower.count, lower.has('q'), lower.has('Q')))
  for b in 'a'..<'e' { print(b) }
  say("")
  say("1: ", lower.stride(by: 5).map { $0 })
  let s = 'Tsugi 5'
  say("2: ", s.map { kind($0) })
  say("3: ", (s[1]...'z', (s[1]...'z').count, half(s[0]), half('\x9f')))
  let rest:Range<Byte> = 'x'...
  say("4: ", (rest.count, Byte::max.u8))
}
```

```text
0: (a...z, 26, true, false)
abcd
1: afkpuz
2: ["upper", "lower", "lower", "lower", "lower", "blank", "digit"]
3: (s...z, 8, "ASCII", "past it")
4: (136, 255)
```

- An end written as a literal makes the range one of Bytes, and each end
  must then be one `Byte`: `'a'...'zz'` and `'a'...122` are errors. There
  is no range of `Bytes`.
- It has what a range of integers has: `count`, `has(b)`, `isEmpty`, its
  bounds, `stride(by: n)`, and it is a `Sequence<Byte>`. A range with one
  end stops at `Byte::max`, `'\xff'`, or starts at `Byte::min`, `'\0'`.
- As a pattern it matches a `Byte` only, and its ends are literals of one
  byte. A `match` whose arms leave no `Byte` out needs no `_`, as `half`
  above does not; one that leaves some out names the least, as it is
  written: `` `match` does not cover `'{'` ``.
- What a range can be of is [`Strideable`](trait.md#the-number-traits):
  it has `x.advanced(by: n)` and `x.distance(to: y)`, `T::max` and
  `T::min`. The integer types and `Byte` are.
- A literal alone is still `Bytes`: `'a'.advanced(by: 1)` is an error.
  Say what it is, `Byte('a').advanced(by: 1)` or `let a:Byte = 'a'`, or
  take it from a range or a `Bytes`.

## Graphemes

A range may be of [`Grapheme`s](Text.md#graphemes), and has every one that is
ordered between its ends. It can be asked what it has, and cannot be walked.

```typescript
let kind(c:Grapheme):Text {
  match c {
    "a"..."z" | "A"..."Z" => "letter"
    "0"..."9" => "digit"
    "ぁ"..."ん" => "hiragana"
    _ => "other"
  }
}

let main() {
  let early = "a"..."m"
  say("0: ", (early, early.has("c"), early.has("z")))
  say("1: ", "tsugi".filter { early.has($0) })
  say("2: ", "t9ぎ!".map { kind($0) })
  say("3: ", ("a"..."z").has("é"), " ", ("e"..."f").has("e\u{301}"))
}
```

```text
0: (a...m, true, false)
1: ["g", "i"]
2: ["letter", "digit", "hiragana", "other"]
3: false true
```

- An end written as a `Text` literal makes the range one of Graphemes, and
  each end must then be one: `"a"..."zz"` is an error. There is no range of
  `Text`.
- Graphemes are ordered by their code points, as [Texts](Text.md) are: `"é"`
  written as one code point comes after `"z"`, and as an `e` with an accent
  after it, between `"e"` and `"f"`.
- There is no step from one Grapheme to the next. So the range has `has(c)`,
  `includes(c)`, `isEmpty`, `closed` and its bounds, but no `count`, and a
  `for` over it is an error. As a value it is written with both ends.
- As a pattern it matches a `Grapheme` only, with one end or two. No arms
  have every `Grapheme` in them, so a `match` needs a `_`.

## Floats

A range may be of floats, and has every one that is between its ends. It is for
asking, as a value and as a pattern:

```typescript
let kind(bmi:F64):Text {
  match bmi {
    ..<18.5 => "thin",
    18.5 ..< 25.0 => "fit",
    25.0... => "heavy",
    _ => "no number",
  }
}

let main() {
  let share = 0.0 ... 1.0
  say("0: ", share.has(0.25), " ", share.has(1.0), " ", share.has(1.5))
  say("1: ", [17.0, 18.5, 30.0, F64::nan].map(kind))
  say("2: ", [0.2, 0.7, 0.9].filter { (0.5...).has($0) })
}
```

```text
0: true true false
1: ["thin", "fit", "heavy", "no number"]
2: [0.7, 0.9]
```

- There is no step from one float to the next. So the range has `has(x)`,
  `includes(x)`, `isEmpty`, `closed` and its bounds, but no `count`, and a `for`
  over it is an error. To walk by tenths, walk integers:
  `for i in 0 ... 10 { let x = F64(i) / 10.0 }`.
- `a...` ends with the infinity, which is in it, and `...b` and `..<b` begin
  with the one below zero.
- A `nan` is in no range, and a range with one for an end is empty.
- The ends of a pattern are float literals, `-` before them or not. Since a
  `nan` fits no range, a `match` on a float always needs a `_`, or a name.

## What a range does not have

- Ends of other types: of `BigInt`s, Texts or dates.

The rules are stated in full in the [reference](reference.md#ranges).
