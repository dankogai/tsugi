# Flow control

What runs, how often, and when it stops.

```typescript
let main() {
  for n in 1 ... 5 {
    let word = match (n % 3 == 0, n % 5 == 0) {
      (true, _) => "Fizz",
      (_, true) => "Buzz",
      _ => n.toText(),
    }
    if n < 5 { print(word, ", ") } else { say(word) }
  }
}
```

```text
1, 2, Fizz, 4, Buzz
```

| Written                              | Does                                               |
| ------------------------------------ | -------------------------------------------------- |
| `if c { a } else { b }`              | [one or the other](#if), and is its value          |
| `if let x = e { a } else { b }`      | `a` with [what is in `e`](#a-value-that-may-be-missing), if anything is |
| `if c, let x = e, d { a }`           | `a` if [all of them](#more-than-one-condition) hold |
| `c ? a : b`                          | [the same](#c--a--b) as an operator                |
| `match e { p => a, q => b }`         | [the first arm that fits](#match), and is its value |
| `for x in xs { body }`               | `body` for [each element](#for)                    |
| `while c { body }`                   | `body` again and again [while `c` holds](#while)   |
| `while let x = e { body }`           | the same while [there is a value](#while)          |
| `break` `continue`                   | [leaves](#break-and-continue) a loop, or goes on to its next turn |
| `return e`                           | [leaves](#return) a function with the value `e`    |
| `try e`                              | [leaves](#what-may-fail) it if `e` failed          |
| `exit(n)` `die(message: m)`          | [ends the program](#ending-the-program)            |

- The braces are never left out, and a condition needs no parentheses:
  `if n > 2 { ... }`.
- A condition is a `Bool`, or a `0` or a `1` written out, which [are its two
  values](Bool.md) too. An `Int64` is not true for being other than 0, nor an
  array for having elements: write `n != 0` and `!xs.isEmpty`.
- What is declared inside braces is known only there.

## `if`

An `if` with an `else` is a value: that of the branch taken, which is what its
block ends in. Both branches are of one type; beside a `nil`, the other is made
an [optional](Optional.md#one-or-nil).

```typescript
let size(n:I64):Text {
  if n < 10 {
    "small"
  } else if n < 100 {
    "medium"
  } else {
    "large"
  }
}

let main() {
  say("0: ", size(5), " ", size(50), " ", size(500))
  let n = 7
  let half = if n % 2 == 0 {
    n / 2
  } else {
    say("1: ", n, " is odd")
    (n - 1) / 2
  }
  say("2: ", half)
  if half > 2 { say("3: ", "more than two") }
}
```

```text
0: small medium large
1: 7 is odd
2: 3
3: more than two
```

Without an `else` it has no value to give when the condition fails, so it gives
none at all, and is for what it does. Where a value is wanted, that is an error:

```typescript
let size(n:I64):Text {
  if n < 10 { "small" }
}
let main() { say(size(5)) }
```

```text
main.tsugi:2:3: error: this `if` has no `else`, so it gives no value
```

A branch that never comes to its end fits any type, so
`let n = if ok { x } else { return 0 }` is an `x` or [leaves](#return).

### `c ? a : b`

`c ? a : b` is `if c { a } else { b }`, for what is short:
`say(n == 1 ? "1 file" : "files")`. It groups to the right, as an `else if`
does. [operators.md](operators.md#choosing) has the rest.

### A value that may be missing

`if let x = e` asks whether an [optional](Optional.md) has a value, and gives it
a name in the block. `if var x = e` makes that a variable. The `else` is for a
`nil`.

```typescript
let main() {
  let ages = ["ann": 31, "bob": 27]
  if let age = ages["ann"] { say("0: ", age + 1) }
  if let age = ages["cy"] { say(age) } else { say("1: ", "no cy") }
  let bob = ages["bob"]
  if let bob { say("2: ", bob) }
}
```

```text
0: 32
1: no cy
2: 27
```

- `if let bob` is short for `if let bob = bob`.
- A tuple or a struct in an optional is
  [taken apart](Optional.md#taking-apart-what-is-in-it) at once:
  `if let (name, age) = found { ... }`.
- Any [pattern](#patterns) may stand there: `if let .err(e) = r { ... }`. It is
  a `match` of one arm, with the `else` for all the others.
- One that fits whatever comes, as `if let (a, b) = (1, 2)`, is an error, for
  there is nothing to ask: `let (a, b) = (1, 2)` takes the two.
- Often no `if` is needed: `ages["cy"] ?? 0` has a value for when there is none,
  and `ages["cy"]?.toText()` asks only what is there.

### More than one condition

With a comma between them, conditions are tried from the left, and all have to
hold. Each knows the names of those before it, which `&&` cannot give.

```typescript
let main() {
  let ages = ["ann": 31, "bob": 27]
  if let a = ages["ann"], let b = ages["bob"], a > b {
    say("0: ", "ann is ", a - b, " older")
  }
  if ages.count > 1, let c = ages["cy"] {
    say(c)
  } else {
    say("1: ", "too few, or no cy")
  }
}
```

```text
0: ann is 4 older
1: too few, or no cy
```

`while` takes them too. [Optional.md](Optional.md#more-than-one-condition) has
the finer points.

## `match`

A `match` compares a value with one pattern after another and takes the first
arm that fits. It is a value as an `if` is, and no arm falls through to the
next.

```typescript
union Shape {
  .circle(r:F64),
  .rect(w:F64, h:F64),
  .empty,
}

let area(s:Shape):F64 {
  match s {
    .circle(r) => F64::pi * r * r,
    .rect(w, h) => w * h,
    .empty => 0.0,
  }
}

let kind(n:I64):Text {
  match n {
    0 => "zero",
    2 | 3 | 5 | 7 => "a small prime",
    1 ... 9 => "a digit",
    _ if n % 2 == 0 => "even",
    _ => {
      let size = n < 0 ? "negative" : "large"
      `${size} and odd`
    }
  }
}

let main() {
  say("0: ", area(.rect(w: 2.0, h: 3.5)), " ", area(.empty))
  for n in [0, 7, 8, 10, -3] { say("1: ", kind(n)) }
}
```

```text
0: 7.0 0.0
1: zero
1: a small prime
1: a digit
1: even
1: negative and odd
```

### Patterns

| Pattern                      | Fits                                             |
| ---------------------------- | ------------------------------------------------ |
| `_`                          | anything                                         |
| `name` `var name`            | anything, and gives it the name                  |
| `42` `1.5` `true` `"yes"` `'yes'` | that value                                  |
| `1...9` `10...` `..<0.5` `"a"..."z"` | what is in that [range](Range.md): an integer, a float, a `Byte` or a `Grapheme` |
| `nil` `.some(p)`             | an [optional](Optional.md)                       |
| `.choice` `.choice(p, q)`    | that choice of a [union](union.md#taking-one-apart), whatever is in it, or with fields that fit |
| `Point(p, q)` `Point(x: p)`  | a [struct](struct.md#taking-one-apart) whose fields fit |
| `(p, q)`                     | a [tuple](Tuple.md) whose members fit            |
| `p \| q`                     | what either fits                                 |

- They nest: `.some((0, name))` is a pattern.
- There are none of arrays. Use a guard, `xs if xs.count == 2`.
- The [reference](reference.md#patterns) has every rule.

### Every value has an arm

Some arm must fit whatever the value may be, and the compiler sees to it. It
names one that was left out:

```typescript
enum Light { .red, .yellow, .green }

let next(l:Light):Light {
  match l {
    .red => .green,
    .green => .yellow,
  }
}
let main() { say(next(.red)) }
```

```text
main.tsugi:4:3: error: `match` does not cover `.yellow`
```

- So a choice added to a union is asked for at each `match` that lacks it. An
  arm `_` would hide that, and is best kept for what has too many values to
  name, as an `Int64` and a `Text` have.
- An arm that nothing can reach is an error too.
- An arm with a guard, `p if c => ...`, is taken if `c` holds as well. It covers
  nothing for certain, so another has to come after it.
- An arm that is to do nothing is `_ => {}`.
- An arm may be an assignment, with no braces: `"+" => sum += n`.
- What may be missing is matched as it is: `match words.first { "a" => ...,
  nil => ..., _ => ... }`. See
  [Optional.md](Optional.md#taking-apart-what-is-in-it).

## `for`

`for x in xs` takes the elements of a [sequence](Sequence.md) one at a time.

```typescript
let main() {
  for name in ["ann", "bob"] { say("0: ", name) }
  for i in 0 ..< 3 { say("1: ", i) }
  for i in (1 ... 3).reversed() { say("2: ", i) }
  for c in "hé!" { say("3: ", c) }
  for (key, value) in ["one": 1, "two": 2] { say("4: ", key, " is ", value) }
  for (i, name) in ["ann", "bob"].enumerated() { say("5: ", i, " ", name) }
}
```

```text
0: ann
0: bob
1: 0
1: 1
1: 2
2: 3
2: 2
2: 1
3: h
3: é
3: !
4: one is 1
4: two is 2
5: 0 ann
5: 1 bob
```

- `a ..< b` stops before `b`, and `a ... b` includes it. If there is nothing
  between them, as in `5 ..< 3`, the body never runs. `a ...` has no end, and
  something has to [leave](#break-and-continue) the loop.
- There is no step. For every third, `for i in 0 ..< n { let k = i * 3 ... }`,
  or a [`while`](#while).
- An array, `Bytes`, a map, a set, a `Text`, a range and an iterator are all
  sequences, and so is any type of yours with an
  [`iterator`](Sequence.md#a-sequence-of-your-own).
- `(key, value)` takes a tuple [apart](Tuple.md), and
  `for Point(x, y) in ps` a struct.
- `x` is a new `let` each time round. `for var x in xs` makes it a `var`, and
  changes the copy: the elements of `xs` stay as they are. To change those, go
  by place: `for i in 0 ..< xs.count { xs[i] *= 2 }`.
- `xs` is worked out once, before the first turn. What is pushed to it in the
  loop is not visited:

```typescript
let main() {
  var xs = [1, 2]
  for x in xs { xs.push(x * 10) }
  say("0: ", xs)
  for i in 0 ..< xs.count { xs[i] += 1 }
  say("1: ", xs)
}
```

```text
0: [1, 2, 10, 20]
1: [2, 3, 11, 21]
```

To make one value out of many, a function often says it better than a loop
does: `xs.map { $0 * 2 }`, `xs.filter { $0 > 0 }`, `xs.reduce(0) { $0 + $1 }`,
`xs.some { $0 < 0 }`. See [Sequence.md](Sequence.md#what-every-sequence-has).

## `while`

`while` asks its condition before each turn. `while let` goes on for as long as
there is a value.

```typescript
let main() {
  var n = 27
  var steps = 0
  while n != 1 {
    n = n % 2 == 0 ? n / 2 : 3 * n + 1
    steps += 1
  }
  say("0: ", steps)
  var todo = ["wash", "dry"]
  while let job = todo.first {
    todo.shift()
    say("1: ", job)
    if job == "dry" { todo.push("fold") }
  }
  var k = 0
  while true {
    k += 1
    if k * k > 50 { break }
  }
  say("2: ", k)
}
```

```text
0: 111
1: wash
1: dry
1: fold
2: 8
```

- A loop that is to run at least once asks at its end:
  `while true { ...; if !c { break } }`.
- Loops have no value. A `while true` that no `break` leaves never ends, so it
  fits where any type is wanted, and a function may end in one.
- `while true` is written out: there is no word for it alone.

## `break` and `continue`

`break` leaves the loop it is in, and `continue` goes on to the next turn. With
loops inside loops they mean the innermost, or the one whose name they give.

```typescript
let main() {
  let rows = [[3, 8, 5], [4, 0, 6], [7, 9, 2]]
  rows: for (r, row) in rows.enumerated() {
    for (c, x) in row.enumerated() {
      if x == 0 {
        say("0: ", "row ", r, " has a 0 at ", c)
        continue rows
      }
      if x == 9 { break rows }
      say("1: ", x)
    }
  }
}
```

```text
1: 3
1: 8
1: 5
1: 4
0: row 1 has a 0 at 1
1: 7
```

- The name of a loop stands before it with a colon. It is no variable, so `rows`
  can be both.
- They are of loops alone. In the arm of a `match` a `break` leaves the loop
  around it.
- They do not reach out of a closure: a `break` in `xs.map { ... }` is outside
  of any loop.

## `return`

`return e` leaves a function with the value `e`. Turning the odd cases away
first keeps the rest unindented:

```typescript
let initials(name:Text?):Text {
  let name = name ?? return "nobody"
  if name.isEmpty { return "?" }
  name.splitted(" ").map { $0.prefix(1).joined() }.joined()
}

let main() {
  say("0: ", initials("Ada Lovelace"))
  say("1: ", initials(nil), " ", initials(""))
}
```

```text
0: AL
1: nobody ?
```

- `e ?? return x` is what other languages have a `guard` for: the value goes on
  with a name, and a `nil` leaves.
- `return`, `break`, `continue`, `exit(n)` and `die` give no value and never
  come back, so they fit wherever a value of any type is wanted: after a `??`,
  in a branch, in an arm.
- In a closure, `return` leaves the closure, and not the function it is written
  in. To leave that from the midst of a sequence, use a `for`.
- A function whose result is `()` leaves with `return` alone.

### With `return` or without

The value of a function is what its body ends in, so a `return` there may be
left out. These pages do leave it out, but that is a matter of taste, and
whoever likes to see where a function ends may write every one of them:

```typescript
let grade(score:I64):Text {
  if score >= 80 { return "A" }
  if score >= 60 { return "B" }
  return "C"
}

let grade2(score:I64):Text {
  if score >= 80 { "A" } else if score >= 60 { "B" } else { "C" }
}

let largest(xs:[I64]):I64? {
  var best = xs.first ?? return nil
  for x in xs { if x > best { best = x } }
  return best
}

let main() {
  let scores = [95, 70, 40]
  say("0: ", scores.map(grade), " ", scores.map(grade2))
  say("1: ", largest(scores), " ", largest([]))
  say("2: ", scores.filter { score in return score >= 60 })
}
```

```text
0: ["A", "B", "C"] ["A", "B", "C"]
1: some(95) nil
2: [95, 70]
```

- `return` works the same in a function, in a `get`, in a function of a type
  and in a closure.
- Either way a function says what it gives after its parameters, the `:Text` of
  `grade`. One that does not gives nothing. `return x * 2` in it, or `x * 2` at
  its end, is an error that says what to write; what a call at its end gives is
  let go.
- It leaves the function, not the block that it is in. So where an `if` or a
  `match` gives a value to a `let`, a branch ends in the value alone:
  `let n = if ok { 1 } else { 2 }`.
- An `if` without an `else` gives no value. `if ok { return 1 }` therefore
  wants something after it, `return 2` or just `2`.
- [return.tsugi](../examples/return.tsugi) writes a number of functions both
  ways.

## What may fail

There are no exceptions. A function that may fail gives a
[`Result`](Result.md) or an [optional](Optional.md), and its caller sees that in
its type. `try e` is the value if there is one, and otherwise returns the
failure from the function it is in:

```typescript
let sum(a:Text, b:Text):I64? {
  let x = try I64::parse(a)
  let y = try I64::parse(b)
  x + y
}

let main() {
  say("0: ", sum("40", "2"))
  say("1: ", sum("40", "two"))
  match readFile('no such file') {
    .ok(data) => say(data.count),
    .err(_) => say("2: ", "cannot read it"),
  }
}
```

```text
0: some(42)
1: nil
2: cannot read it
```

Outside of a function there is nothing to return from. There a `try` that fails
[ends the program](Toplevel.md#try-at-the-top) and says why, and so does a
`main` that returns an `.err`.

A mistake in the program, as an index out of range or a division by zero, is no
such failure. It [stops the program](reference.md#traps), and nothing catches
that.

## Waiting

In an `async` function `await` waits for a [`Promise`](Promise.md), and all of
the above goes on around it: in a branch, in a loop, in a condition. It
cannot be in the guard of an arm, nor in any condition of an `if` or a `while`
but the first.

## Ending the program

`exit(n)` ends the program with the status `n`. `die(status: n, message: m)`
writes `m`, and where it was called, before it does. Otherwise a program ends
with its last statement, and its `main` if it has one. See
[Toplevel.md](Toplevel.md#warn-and-die).

## Written otherwise elsewhere

| Elsewhere                          | In tsugi                                       |
| ---------------------------------- | ---------------------------------------------- |
| `switch`, `case`, `when`           | `match`, without a `break` after each arm      |
| `elif`, `elsif`                    | `else if`                                      |
| `unless c`, `until c`              | `if !c`, `while !c`                            |
| `for (i = 0; i < n; i++)`          | `for i in 0 ..< n`                             |
| `for x in xs where c`              | `for x in xs.filter { c }`, or an `if` in the loop |
| `xs.forEach(f)`                    | `for x in xs { f(x) }`                         |
| `do { ... } while (c)`             | `while true { ...; if !c { break } }`          |
| `loop { ... }`                     | `while true { ... }`                           |
| `guard let x = e else { return }`  | `let x = e ?? return`                          |
| `throw`, `catch`                   | a `Result`, and `match` or `try`               |
| `defer`, `finally`                 | nothing: what is to be done last is written last |
| `goto`                             | nothing                                        |

A block alone, `{ ... }`, is a [closure](Function.md#closures) and does nothing
until it is called: `{ let a = 2; a * a }()` is 4.
