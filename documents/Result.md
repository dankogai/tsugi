# Result

`Result<T, E>` is the answer of something that may fail: `.ok(x)` with an
`x` of type `T`, or `.err(e)` with an `e` of type `E` that says why. It is
an ordinary [union](union.md), declared for every program:

```ts
union Result<T, E> { .ok(T), .err(E) }
```

An [optional](Optional.md) says that a value may be missing; a `Result`
also says why, with an `E` of the program's choosing: a message, an `enum`
of what can go wrong, or a struct with the details.

```typescript
let divide(a:I64, b:I64):Result<I64, Bytes> {
  if b == 0 { .err('division by zero') } else { .ok(a / b) }
}

let main() {
  say("0: ", divide(7, 2))
  say("1: ", divide(7, 0))
  match divide(9, 3) {
    .ok(n) => say("2: ", 'got ' ++ n.text().bytes),
    .err(why) => say("3: ", 'failed: ' ++ why),
  }
  if let .err(why) = divide(1, 0) { say("4: ", why) }
  say("5: ", divide(8, 2) == .ok(4))
}
```

```text
0: ok(3)
1: err('division by zero')
2: got 3
4: division by zero
5: true
```

- `Result<T, E>` is `Equatable` when both `T` and `E` are, `Hashable`
  likewise, and `Printable`, as `ok(x)` or `err(e)`.
- A `match` on one is covered by an `.ok` arm and an `.err` arm.
- Where no `Result` is wanted yet, say whose choice it is:
  `Result.ok(1)`.

## `try`

In a function that itself returns a `Result`, `try e` is the `x` of an
`.ok(x)`, and an `.err(e)` is returned from the function at once.

```typescript
enum Problem { .empty, .notANumber, .tooBig }

let read(s:Bytes):Result<I64, Problem> {
  if s.count == 0 { return .err(.empty) }
  if let n = Int64::parse(s) { .ok(n) } else { .err(.notANumber) }
}

let small(s:Bytes):Result<I64, Problem> {
  let n = try read(s)
  if n > 100 { return .err(.tooBig) }
  .ok(n)
}

let sum(a:Bytes, b:Bytes):Result<I64, Problem> {
  .ok(try small(a) + try small(b))
}

let main() {
  say("0: ", sum('40', '2'))
  say("1: ", sum('40', 'two'))
  say("2: ", sum('', '2'))
  say("3: ", sum('400', '2'))
}
```

```text
0: ok(42)
1: err(notANumber)
2: err(empty)
3: err(tooBig)
```

- The function around a `try` must return a `Result` with the same `E`;
  what its `T` is does not matter. Nothing is converted.
- It applies to what follows it as a unary operator does: `try f(x) + 1`
  is `(try f(x)) + 1`, and each call that may fail gets its own `try`.
- An `enum` implements `Equatable` and `Printable` from the start, which
  is what lets the results above be printed.

## Nothing to return

What may fail but has nothing to give back returns `Result<Unit, E>`, and
succeeds with `.ok(())`. As a statement, `try` keeps nothing of a success.

```typescript
let check(n:I64):Result<Unit, Bytes> {
  if n < 0 { return .err('negative') }
  .ok(())
}

let both(a:I64, b:I64):Result<Unit, Bytes> {
  try check(a)
  try check(b)
  .ok(())
}

let main() {
  say("0: ", both(1, 2))
  say("1: ", both(1, -2))
}
```

```text
0: ok(())
1: err('negative')
```

## Files

`readFile(path)` is a `Result<Bytes, FileError>` and `writeFile(path, data)`
a `Result<Unit, FileError>`.

```ts
union FileError { .notFound, .denied, .isDirectory, .noSpace, .other(I64) }
```

| Value         | Prints as                   |
| ------------- | --------------------------- |
| `.notFound`    | `no such file or directory` |
| `.denied`      | `permission denied`         |
| `.isDirectory` | `is a directory`            |
| `.noSpace`     | `no space left`             |
| `.other(n)`    | `error n`                   |

`FileError` is `Equatable` and `Printable`, so
`readFile(path) == .err(.notFound)` and `say(why)` work, and `match` tells
the reasons apart. The [reference](reference.md#standard-library) says
when each one is given.
