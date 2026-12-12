# Optional

`T?`, or `Option<T>`, is a `T` that may be missing: `.some(x)` with an `x`
of type `T`, or `nil`. It is an ordinary [union](union.md), declared for
every program:

```ts
union Option<T> { .some(T), nil }
```

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { .some(n / 2) } else { nil }
}

let main() {
  say("0: ", half(10))
  say("1: ", half(7))
  say("2: ", half(7) ?? -1)
  if let h = half(10) { say("3: ", 'half is ' ++ h.text().bytes) }
  if let .some(h) = half(7) { say("4: ", h) } else { say("5: ", 'odd') }
  let words = match half(4) {
    .some(2) => 'two',
    .some(n) => n.text().bytes,
    nil => 'nothing',
  }
  say("6: ", words)
  say("7: ", half(4) == .some(2))
  say("8: ", half(3) == nil)
  say("9: ", half(3) === nil)
}
```

```text
0: some(5)
1: nil
2: -1
3: half is 5
5: odd
6: two
7: true
8: true
9: true
```

| Written                         | Does                                                   |
| ------------------------------- | ------------------------------------------------------ |
| `.some(x)` `nil`                | makes one, where a `T?` is wanted                      |
| `Option.some(x)` `Option.nil`   | makes one anywhere                                     |
| `c ? x : nil`                   | [makes one](#one-or-nil): `.some(x)` if `c`, or else `nil` |
| `match e { p => x, _ => nil }`  | [makes one](#one-or-nil) likewise                      |
| `e ?? other`                    | the `x` of `.some(x)`, or else `other`                 |
| `if let name = e { ... }`       | runs with `name` as the `x` of `.some(x)`              |
| `if let .some(p) = e { ... } else { ... }` | the same with any pattern `p`, and an `else` |
| `if var name = e { ... }`       | the same, with `name` a `var`                          |
| `if let _ = e { ... }`          | runs if `e` is a `.some`, whose `x` gets no name       |
| `match e { .some(p) => ..., nil => ... }` | one arm or the other                         |
| `try e`                         | the `x` of `.some(x)`; a `nil` is returned from the function instead |

- `??` works out its right side only when the left is `nil`, and groups
  right to left: `a ?? b ?? 0`. As in Swift, it binds tighter than a
  comparison, so `x ?? 0 == 0` is `(x ?? 0) == 0`.
- An optional is never used as its value without one of these: `half(10) + 1`
  is an error. Nor is it a condition: write `x != nil`.
- `T?` is `Equatable` when `T` is and `Printable` likewise, as `nil` or
  `some(x)`.
- `?` applies to the type just before it, so `(A):R?` returns an
  optional `R`, and `[T]?` is an optional array where `[T?]` is an array
  of optionals.
- `x === nil` is true of any empty optional.

## `nil`

`nil` is the empty choice of `Option`: wherever a `T?` is wanted, as a
declared type, a parameter, a returned value, the other side of `==` or a
pattern for an optional, `nil` is the empty optional of that type.

```typescript
let find(xs:[I64], x:I64):I64? {
  for i in 0 ..< xs.count {
    if xs[i] == x { return .some(i) }
  }
  nil
}

let show(x:I64?):Bytes {
  match x {
    .some(v) => 'at ' ++ v.text().bytes,
    nil => 'nowhere',
  }
}

let main() {
  say("0: ", show(find([5, 6], 6)))
  say("1: ", show(find([5, 6], 7)))
  var x:I64? = nil
  say("2: ", x == nil)
  x = .some(1)
  say("3: ", x != nil)
  let n = nil
  say("4: ", n)
  say("5: ", Nil.name)
}
```

```text
0: at 1
1: nowhere
2: true
3: true
4: nil
5: Nil
```

Where nothing asks for an optional, `nil` is the one value of the standard
type `Nil`, as `nil` is of Python's `NoneType`. `let n = nil` therefore
makes a `Nil`, which is not an optional and does not become one later:
give the variable its type, `let n:I64? = nil`, or say whose `nil` it
is, `let n = Option.nil`.

- `Nil` is `Equatable`, `Comparable`, `Hashable` and `Printable`: `nil`
  equals `nil`, and prints as `nil`.
- A union of your own may have a `nil` among its choices too; `nil` is
  then that choice wherever the union is wanted. See [union.md](union.md).
- `nil` is a keyword, so it cannot name a variable.

## `try`

In a function that itself returns an optional, `try e` is the value of
`e` if there is one, and otherwise returns `nil` at once.

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { .some(n / 2) } else { nil }
}

let quarter(n:I64):I64? {
  let h = try half(n)
  half(h)
}

let main() {
  say("0: ", quarter(12))
  say("1: ", quarter(6))
  say("2: ", quarter(5))
}
```

```text
0: some(3)
1: nil
2: nil
```

`try` on an optional needs a function that returns an optional; it does
not turn a `nil` into the `.err` of a [`Result`](Result.md).

## One or `nil`

```typescript
let grade(n:I64):Bytes? { n > 89 ? 'a' : n > 79 ? 'b' : nil }

let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let word(n:I64):Bytes? {
  match n { 1 => 'one', 2 => 'two', _ => nil }
}

let main() {
  let n = 7
  let big = n > 5 ? n : nil
  let small:U8? = n < 5 ? 255 : nil
  say("0: ", (big, small, I64?.name))
  say("1: ", (grade(95), grade(85), grade(5)))
  say("2: ", (half(10), half(3), word(2), word(7)))
  let known:I64? = .some(1)
  say("3: ", n > 5 ? known : nil)
}
```

```text
0: (some(7), nil, Int64?)
1: (some(a), some(b), nil)
2: (some(5), nil, some(two), nil)
3: some(1)
```

- Where one side of `cond ? a : b` is `nil` as it is written, the other
  is put in `.some(...)` and the whole is an optional: `n > 5 ? n : nil`
  is `n > 5 ? .some(n) : nil`. The `nil` may be on either side.
- An `if` with an `else` is the same thing, and so does the same: what
  the other block ends in is put in `.some(...)`.
- So does a `match`: beside an arm that is `nil`, the other arms are put
  in `.some(...)`. `if let x = e { ... } else { nil }` is a `match`, and
  does it too.
- A row of them with a `nil` anywhere in it is an optional,
  `a ? x : b ? y : nil`, and so is one of these in another.
- A side that is an optional already is left as it is, `known` above,
  and so is one of a [union](union.md) with a `nil` of its own, unless
  an optional of it is wanted.
- What is wanted of the whole is wanted of each side: `255` above is a
  `U8`.
- Only a `nil` that is written out does this. `c ? 1 : known` is an
  error still, as `let n:I64? = 1` is: a value is not made an optional
  by being beside one, or by being wanted as one. Nor does `e ?? nil`
  make one.
- In an [`async` function](Promise.md) a side or an arm may `await`:
  `c ? await f() : nil`.

## Where optionals come from

| Written               | Is       | `nil` when                 |
| --------------------- | -------- | -------------------------- |
| `m[k]` on a map       | `V?`     | `m` has no key `k`         |
| `s.find(part)`        | `I64?`   | `part` is not in `s`       |
| `Int64::parse(s)`     | `I64?`   | `s` is not an integer      |
| `readLine()`          | `Bytes?` | there is no more input     |
