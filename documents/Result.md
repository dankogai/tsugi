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
let divide(a:I64, b:I64):Result<I64, Text> {
  if b == 0 { .err("division by zero") } else { .ok(a / b) }
}

let main() {
  say("0: ", divide(7, 2))
  say("1: ", divide(7, 0))
  match divide(9, 3) {
    .ok(n) => say("2: ", "got " ++ n.toText()),
    .err(why) => say("3: ", "failed: " ++ why),
  }
  if let .err(why) = divide(1, 0) { say("4: ", why) }
  say("5: ", divide(8, 2) == .ok(4))
}
```

```text
0: ok(3)
1: err("division by zero")
2: got 3
4: division by zero
5: true
```

- `Result<T, E>` is `Equatable` when both `T` and `E` are, `Hashable`
  likewise, and `Textable`, as `ok(x)` or `err(e)`.
- A `match` on one is covered by an `.ok` arm and an `.err` arm.
- Where no `Result` is wanted yet, say whose choice it is:
  `Result.ok(1)`.

## `try`

In a function that itself returns a `Result`, `try e` is the `x` of an
`.ok(x)`, and an `.err(e)` is returned from the function at once.

```typescript
enum Problem { .empty, .notANumber, .tooBig }

let read(s:Text):Result<I64, Problem> {
  if s.count == 0 { return .err(.empty) }
  if let n = Int64::parse(s.bytes) { .ok(n) } else { .err(.notANumber) }
}

let small(s:Text):Result<I64, Problem> {
  let n = try read(s)
  if n > 100 { return .err(.tooBig) }
  .ok(n)
}

let sum(a:Text, b:Text):Result<I64, Problem> {
  .ok(try small(a) + try small(b))
}

let main() {
  say("0: ", sum("40", "2"))
  say("1: ", sum("40", "two"))
  say("2: ", sum("", "2"))
  say("3: ", sum("400", "2"))
}
```

```text
0: ok(42)
1: err(notANumber)
2: err(empty)
3: err(tooBig)
```

- The function around a `try` must return a `Result` with the same `E`;
  what its `T` is does not matter. Nothing is converted. A
  [`T?`](Optional.md#with-a-reason-okor) becomes one that fits with
  `try e.ok(or: .empty)`.
- At the top of a file, in no function, `try` is of a `Result` whose `E` can be
  written, and an `.err` [ends the program](Toplevel.md#try-at-the-top).
- It applies to what follows it as a unary operator does: `try f(x) + 1`
  is `(try f(x)) + 1`, and each call that may fail gets its own `try`.
- An `enum` implements `Equatable` and `Textable` from the start, which
  is what lets the results above be printed.

## `map` and `flatMap`

As those of an [optional](Optional.md#map-and-flatmap), and two that do the
same with what went wrong. Their names are Swift's.

| Written              | `f`                  | Of `.ok(x)`  | Of `.err(e)`  |
| -------------------- | -------------------- | ------------ | ------------- |
| `r.map(f)`           | `(T):U`              | `.ok(f(x))`  | `.err(e)`     |
| `r.flatMap(f)`       | `(T):Result<U, E>`   | `f(x)`       | `.err(e)`     |
| `r.mapError(f)`      | `(E):F`              | `.ok(x)`     | `.err(f(e))`  |
| `r.flatMapError(f)`  | `(E):Result<T, F>`   | `.ok(x)`     | `f(e)`        |

```typescript
let read(s:Text):Result<I64, Text> {
  if let n = Int64::parse(s.bytes) { .ok(n) } else { .err("not a number") }
}

let small(n:I64):Result<I64, Text> {
  if n > 100 { .err("too big") } else { .ok(n) }
}

let main() {
  say("0: ", (read("42").map({ $0 * 2 }), read("x").map({ $0 * 2 })))
  say("1: ", (read("42").flatMap(small), read("400").flatMap(small)))
  say("2: ", read("x").mapError({ $0.count }))
  say("3: ", read("x").flatMapError({ _ in read("0") }))
}
```

```text
0: (ok(84), err("not a number"))
1: (ok(42), err("too big"))
2: err(12)
3: ok(0)
```

- With `.ok` and `flatMap` a `Result` is a monad, by the same three laws.
- `try` wants one `E` of a whole function: `try r.mapError(f)` gives an
  `r` that has another the one that is wanted.

## As an optional

`r.value` is the value as a [`T?`](Optional.md), `nil` of an `.err(e)`. It is for
where the reason does not matter, and gives a `Result` what an optional has,
`??`, `if let` and a `flatMap` that leaves out what is not there.

```typescript
let read(s:Text):Result<I64, Text> {
  if let n = I64::parse(s) { .ok(n) } else { .err("not a number: " ++ s) }
}

let main() {
  let rs = ["1", "x", "3"].map(read)
  say("0: ", rs.flatMap { $0.value })
  say("1: ", rs[1].value ?? 0)
  if let n = rs[2].value, n > 2 { say("2: ", n) }
}
```

```text
0: [1, 3]
1: 0
2: 3
```

- `r.value!` is the value for certain. Where there is none it stops the program
  with what went wrong, if the error is `Textable`:
  ``main.tsugi line 6: `!` found an error: disk full``.

## Not to be dropped

A `Result` as a statement of its own is an error: what failed there would fail
without a word. One of these says what is to be done of it:

| Written                             | If it failed                            |
| ----------------------------------- | --------------------------------------- |
| `try writeFile(path, data)`         | the function returns the `.err(e)`, and [at the top of a file](Toplevel.md#try-at-the-top) the program ends with it |
| `writeFile(path, data).value!`      | the program stops with the error        |
| `let _ = writeFile(path, data)`     | it goes on, and nobody hears of it      |

- The same holds of the last value of a function, a closure or a branch that
  gives nothing: `for path in paths { removeFile(path) }` is an error too.
- What a `Promise` of a `Result` comes to is dropped with the promise. `await`
  it, and it is a `Result` like any other.

## Nothing to return

What may fail but has nothing to give back returns `Result<(), E>`, and
succeeds with `.ok(())`. As a statement, `try` keeps nothing of a success, and
in a pattern `.ok` alone is enough.

```typescript
let check(n:I64):Result<(), Text> {
  if n < 0 { return .err("negative") }
  .ok(())
}

let both(a:I64, b:I64):Result<(), Text> {
  try check(a)
  try check(b)
  .ok(())
}

let main() {
  say("0: ", both(1, 2))
  say("1: ", both(1, -2))
  match both(-1, 2) {
    .ok => say("2: fine")
    .err(why) => say("2: ", why)
  }
}
```

```text
0: ok(())
1: err("negative")
2: negative
```

## Files

`readFile(path)` is a `Result<Bytes, FileError>` and `writeFile(path, data)`
a `Result<(), FileError>`. So is what opens, reads and writes a
[`File`](File.md) in pieces.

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

`FileError` is `Equatable` and `Textable`, so
`readFile(path) == .err(.notFound)` and `say(why)` work, and `match` tells
the reasons apart. The [reference](reference.md#standard-library) says
when each one is given.
