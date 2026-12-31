# Tuple

`(A, B)` is a tuple: a value made of two to eight others, each of a type
of its own. A tuple type is not declared; it is there once it is written.

```typescript
let divide(a:I64, b:I64):(quotient:I64, remainder:I64) {
  (a / b, a % b)
}

let main() {
  let pair = (1, "one")
  say("0: ", pair)
  say("1: ", pair.0)
  say("2: ", pair.1)
  let entry = (name: "tsugi", value: 42)
  say("3: ", entry.value)
  say("4: ", entry.1)
  let d = divide(17, 5)
  say("5: ", d.quotient)
  say("6: ", d.remainder)
  let nested = ((1, 2), 3)
  say("7: ", nested.0.1)
  let step = (by: 2, next: { (n:I64) in n + 2 })
  say("8: ", step.next(40))
}
```

```text
0: (1, "one")
1: 1
2: one
3: 42
4: 42
5: 3
6: 2
7: 2
8: 42
```

- `t.0`, `t.1` and so on are the members, counted from zero, and `t.0.1`
  is a member of a member.
- Members may have names: `(name: a, other: b)`. Every member is named or
  none is. A named member is also `t.name`, and where it is a function,
  `t.name(x)` calls it.
- The names are no part of the type: `(x:T, y:U)` is the type `(T, U)`,
  and a value written with other names, or none, is a value of it. A
  member can be reached by a name where the type of the value was written
  with it, as the result of `divide` is.
- A member of a `var` can be assigned to and changed, as a field can:
  `t.0 = 1`, `t.name += 1`, `t.1.push(2)`. A tuple is a value, so another that
  was made from it stays as it was.
- `()` is not a tuple but nothing, the value and its type, and `(x)` is just
  `x`.

## Taking one apart

```typescript
let main() {
  let (a, b) = (1, "one")
  say("0: ", b ++ " is " ++ a.toText())
  let ((x, y), _) = ((3, 4), "unused")
  say("1: ", x * y)
  var first = "left"
  var second = "right"
  (first, second) = (second, first)
  say("2: ", first ++ " " ++ second)
  let pairs = [("x", 1), ("y", 2)]
  for (key, value) in pairs { say("3: ", key ++ "=" ++ value.toText()) }
}
```

```text
0: one is 1
1: 12
2: right left
3: x=1
3: y=2
```

- `let (a, b) = t` and `var (a, b) = t` declare a variable for each
  member; `_` in place of a name declares none, and parentheses nest.
  At the top of a file it declares [top-level
  variables](reference.md#top-level-variables), and after `export` each of
  them is exported.
- `(a, b) = t` assigns each member to what stands in its place. The right
  side is worked out whole before anything is assigned, so
  `(x, y) = (y, x)` swaps `x` and `y`. A number written there is of the type
  of what it is assigned to: `(xs[0], y) = (4, 5)` where `xs` is a `[U8]`.
- `for (a, b) in xs` takes each tuple of an array apart.
- `{ ((a, b)) in a + b }` takes apart the tuple that a closure
  [is given](Function.md#a-parameter-taken-apart).

## Patterns

```typescript
let both(a:I64?, b:I64?):I64 {
  match (a, b) {
    (.some(x), .some(y)) => x + y,
    (.some(x), nil) => x,
    (nil, .some(y)) => y,
    (nil, nil) => 0,
  }
}

let main() {
  say("0: ", both(.some(1), .some(2)))
  say("1: ", both(nil, .some(2)))
  say("2: ", both(nil, nil))
  let found:(I64, Text)? = .some((7, "seven"))
  if let (n, name) = found {
    say("3: ", name ++ ": " ++ n.toText())
  }
}
```

```text
0: 3
1: 2
2: 0
3: seven: 7
```

`(p, q)` is a pattern in `match` and `if let`. One made only of names and
`_` fits every tuple. Without the arm `(nil, nil)` above, the compiler says
so: `` `match` does not cover `(nil, nil)` ``. A tuple pattern has no names
for its members. After `if let` it may be of a tuple in an
[optional](Optional.md#taking-apart-what-is-in-it), as `found` is; in a `match`
that is `.some((n, name))`.

## Comparing and printing

```typescript
let main() {
  say("0: ", (1, "a") == (1, "a"))
  say("1: ", (1, "a") < (1, "b"))
  say("2: ", (1, 9) < (2, 0))
  let t = (1, 2)
  say("3: ", t === t)
  say("4: ", t === (1, 2))
  let grid = [(0, 0): "origin"]
  say("5: ", grid[(0, 0)])
  say("6: ", (x:I64, y:Text).name)
}
```

```text
0: true
1: true
2: true
3: true
4: false
5: some("origin")
6: (Int64, Text)
```

A tuple is `Textable`, `Equatable`, `Comparable` and `Hashable` when all
its members are. It is printed as `(1, one)`, without names, and ordered
by its first member, then its second, and so on.
