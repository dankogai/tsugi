# Result

`Result<T, E>` is the answer of something that may fail: `Ok(x)` with an
`x` of type `T`, or `Err(e)` with an `e` of type `E` that says why. It is
an ordinary union, declared for every program:

```
union Result<T, E> { Ok(T), Err(E) }
```

An [optional](Optional.md) says that a value may be missing; a `Result`
also says why, with an `E` of the program's choosing: a message, an `enum`
of what can go wrong, or a struct with the details.

```tsugi
fn divide(a: I64, b: I64): Result<I64, Bytes> {
  if b == 0 { Err("division by zero") } else { Ok(a / b) }
}

fn main() {
  say(divide(7, 2))
  say(divide(7, 0))
  match divide(9, 3) {
    Ok(n) => say("got " ++ n.text()),
    Err(why) => say("failed: " ++ why),
  }
  if let Err(why) = divide(1, 0) { say(why) }
  say(divide(8, 2) == Ok(4))
}
```

```text
Ok(3)
Err(division by zero)
got 3
division by zero
true
```

- `Result<T, E>` is `Equatable` when both `T` and `E` are, and `Printable`
  likewise, as `Ok(x)` or `Err(e)`.
- A `match` on one is covered by an `Ok` arm and an `Err` arm.

## `try`

In a function that itself returns a `Result`, `try e` is the `x` of an
`Ok(x)`, and an `Err(e)` is returned from the function at once.

```tsugi
enum Problem { Empty, NotANumber, TooBig }

fn read(s: Bytes): Result<I64, Problem> {
  if s.count == 0 { return Err(Empty) }
  if let n = Int64::parse(s) { Ok(n) } else { Err(NotANumber) }
}

fn small(s: Bytes): Result<I64, Problem> {
  let n = try read(s)
  if n > 100 { return Err(TooBig) }
  Ok(n)
}

fn sum(a: Bytes, b: Bytes): Result<I64, Problem> {
  Ok(try small(a) + try small(b))
}

fn main() {
  say(sum("40", "2"))
  say(sum("40", "two"))
  say(sum("", "2"))
  say(sum("400", "2"))
}
```

```text
Ok(42)
Err(NotANumber)
Err(Empty)
Err(TooBig)
```

- The function around a `try` must return a `Result` with the same `E`;
  what its `T` is does not matter. Nothing is converted.
- It applies to what follows it as a unary operator does: `try f(x) + 1`
  is `(try f(x)) + 1`, and each call that may fail gets its own `try`.
- An `enum` implements `Equatable` and `Printable` from the start, which
  is what lets the results above be printed.

## Nothing to return

What may fail but has nothing to give back returns `Result<Unit, E>`, and
succeeds with `Ok(())`. As a statement, `try` keeps nothing of a success.

```tsugi
fn check(n: I64): Result<Unit, Bytes> {
  if n < 0 { return Err("negative") }
  Ok(())
}

fn both(a: I64, b: I64): Result<Unit, Bytes> {
  try check(a)
  try check(b)
  Ok(())
}

fn main() {
  say(both(1, 2))
  say(both(1, -2))
}
```

```text
Ok(())
Err(negative)
```

## Files

`readFile(path)` is a `Result<Bytes, FileError>` and `writeFile(path, data)`
a `Result<Unit, FileError>`.

```
union FileError { NotFound, Denied, IsDirectory, NoSpace, Other(I64) }
```

| Value         | Prints as                   |
| ------------- | --------------------------- |
| `NotFound`    | `no such file or directory` |
| `Denied`      | `permission denied`         |
| `IsDirectory` | `is a directory`            |
| `NoSpace`     | `no space left`             |
| `Other(n)`    | `error n`                   |

`FileError` is `Equatable` and `Printable`, so
`readFile(path) == Err(NotFound)` and `say(why)` work, and `match` tells
the reasons apart. The [reference](reference.md#standard-library) says
when each one is given.
