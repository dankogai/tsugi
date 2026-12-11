# Tuple

`(A, B)` is a tuple: a value made of two to eight others, each of a type
of its own. A tuple type is not declared; it is there once it is written.

```typescript
let divide(a:I64, b:I64):(quotient:I64, remainder:I64) {
  (a / b, a % b)
}

let main() {
  let pair = (1, 'one')
  say(pair)
  say(pair.0)
  say(pair.1)
  let entry = (name: 'tsugi', value: 42)
  say(entry.value)
  say(entry.1)
  let d = divide(17, 5)
  say(d.quotient)
  say(d.remainder)
  let nested = ((1, 2), 3)
  say(nested.0.1)
}
```

```text
(1, one)
1
one
42
42
3
2
2
```

- `t.0`, `t.1` and so on are the members, counted from zero, and `t.0.1`
  is a member of a member.
- Members may have names: `(name: a, other: b)`. Every member is named or
  none is. A named member is also `t.name`.
- The names are no part of the type: `(x:T, y:U)` is the type `(T, U)`,
  and a value written with other names, or none, is a value of it. A
  member can be reached by a name where the type of the value was written
  with it, as the result of `divide` is.
- A member cannot be assigned to: `t.0 = 1` is an error.
- `()` is not a tuple but `Unit`, and `(x)` is just `x`.

## Taking one apart

```typescript
let main() {
  let (a, b) = (1, 'one')
  say(b ++ ' is ' ++ a.text().bytes)
  let ((x, y), _) = ((3, 4), 'unused')
  say(x * y)
  var first = 'left'
  var second = 'right'
  (first, second) = (second, first)
  say(first ++ ' ' ++ second)
  let pairs = [('x', 1), ('y', 2)]
  for (key, value) in pairs { say(key ++ '=' ++ value.text().bytes) }
}
```

```text
one is 1
12
right left
x=1
y=2
```

- `let (a, b) = t` and `var (a, b) = t` declare a variable for each
  member; `_` in place of a name declares none, and parentheses nest.
- `(a, b) = t` assigns each member to what stands in its place. The right
  side is worked out whole before anything is assigned, so
  `(x, y) = (y, x)` swaps `x` and `y`.
- `for (a, b) in xs` takes each tuple of an array apart.

## Patterns

```typescript
let both(a:I64?, b:I64?):I64 {
  match (a, b) {
    (.some(x), .some(y)) => x + y,
    (.some(x), nil) => x,
    (nil, .some(y)) => y,
    _ => 0,
  }
}

let main() {
  say(both(.some(1), .some(2)))
  say(both(nil, .some(2)))
  say(both(nil, nil))
  let found:(I64, Bytes)? = .some((7, 'seven'))
  if let .some((n, name)) = found { say(name ++ ': ' ++ n.text().bytes) }
}
```

```text
3
2
0
seven: 7
```

`(p, q)` is a pattern in `match` and `if let`. One made only of names and
`_` fits every tuple; any other `match` on a tuple needs a catch-all arm.
A tuple pattern has no names for its members.

## Comparing and printing

```typescript
let main() {
  say((1, 'a') == (1, 'a'))
  say((1, 'a') < (1, 'b'))
  say((1, 9) < (2, 0))
  let t = (1, 2)
  say(t === t)
  say(t === (1, 2))
  let grid = [(0, 0): 'origin']
  say(grid[(0, 0)])
  say((x:I64, y:Bytes).name)
}
```

```text
true
true
true
true
false
some(origin)
(Int64, Bytes)
```

A tuple is `Printable`, `Equatable`, `Comparable` and `Hashable` when all
its members are. It is printed as `(1, one)`, without names, and ordered
by its first member, then its second, and so on.
