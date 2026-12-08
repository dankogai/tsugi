# Array

`[T]`, or `Array<T>`, is a sequence of values of one type that can grow at
its end.

```tsugi
let main() {
  var xs = [10, 20, 30]
  say(xs)
  say(xs.count)
  say(xs[0] + xs[2])
  xs[1] = 25
  xs.push(40)
  say(xs)
  say(xs.pop())
  say(xs.slice(1, 3))
  say(xs ++ [1, 2])
  let squares = array(5) { i in i * i }
  say(squares)
  let none:[Bytes] = []
  say(none.count)
}
```

```text
[10, 20, 30]
3
40
[10, 25, 30, 40]
40
[25, 30]
[10, 25, 30, 1, 2]
[0, 1, 4, 9, 16]
0
```

| Written          | Result  | Does                                                    |
| ---------------- | ------- | ------------------------------------------------------- |
| `[a, b, c]`      | `[T]`   | a new array; all elements of one type                   |
| `[]`             | `[T]`   | a new empty array; the context must say which `T`       |
| `array(n, f)`    | `[T]`   | `[f(0), f(1), ..., f(n-1)]`, computed in that order     |
| `xs.count`       | `Int64` | the number of elements; no `()`                         |
| `xs[i]`          | `T`     | the element at `i`, counted from zero                   |
| `xs[i] = x`      |         | stores `x` at `i`                                       |
| `xs.push(x)`     |         | adds `x` at the end                                     |
| `xs.pop()`       | `T`     | removes the last element and returns it                 |
| `xs.slice(a, b)` | `[T]`   | a new array of elements `a` up to but not including `b` |
| `xs[a ..< b]`, `xs[a ... b]` | `[T]` | the same, by a [range](Range.md#a-slice) |
| `xs ++ ys`       | `[T]`   | a new array of the elements of both                     |
| `xs.reverse()`   |         | turns the array round, in place                         |
| `xs.sort(by: f)` |         | sorts it in place: `f(a, b)` is whether `a` goes first  |

- An array is a [sequence](Sequence.md), with all that every sequence
  has: `xs.reversed()` and `xs.sorted(by: f)` are new arrays, and
  `xs.splitted(separator: x)` and `parts.joined(separator: sep)` are
  [there too](Sequence.md#in-order).

- An array is changed only through a `var`: `push`, `pop`, `xs[i] = x`,
  `reverse` and `sort` are errors on a `let`. `let ys = xs` cannot
  change the array, but it sees what `xs` does to it: both are the same
  array. See [`let` and `var`](reference.md#let-and-var).
- `xs.count` cannot be assigned to; use `push` and `pop`.
- An array of arrays is `[[T]]`, and `[T]?` is an optional array where
  `[T?]` is an array of optionals.

## Loops

```tsugi
let main() {
  let names = ['ada', 'bob']
  for name in names { say(name) }
  for i in 0 ..< names.count { say(i.text() ++ ': ' ++ names[i]) }
  let pairs = [('x', 1), ('y', 2)]
  for (key, value) in pairs { say(key ++ '=' ++ value.text()) }
  var queue = [3]
  for n in queue {
    if n > 0 { queue.push(n - 1) }
  }
  say(queue)
}
```

```text
ada
bob
0: ada
1: bob
x=1
y=2
[3, 2, 1, 0]
```

`for x in xs` works out `xs` once and reads `xs.count` before every turn,
so items pushed during the loop are visited too.

## A reference

```tsugi
let fill(var xs:[I64]) { xs.push(99) }

let main() {
  let a = [1, 2]
  var b = a
  fill(var b)
  say(a)
  say(a === b)
  say(a == [1, 2, 99])
  say(a === [1, 2, 99])
  var copy = a.slice(0, a.count)
  copy.push(0)
  say(a.count)
}
```

```text
[1, 2, 99]
true
true
false
3
```

An array is a **reference**. Binding one to another name, passing it, or
storing it does not copy it, and a change through one name is seen through
all of them. `xs.slice(0, xs.count)` is a copy. `===` asks whether two are
the very same array.

## Comparing and printing

```tsugi
let main() {
  say([1, 2] == [1, 2])
  say([1, 2] < [1, 3])
  say([1, 2] < [1, 2, 0])
  say([['a'], ['b', 'c']])
  let seen = [[1, 2]: 'first']
  say(seen[[1, 2]])
}
```

```text
true
true
true
[[a], [b, c]]
some(first)
```

`[T]` is `Equatable`, `Comparable`, `Printable` and `Hashable` when `T`
is: equal when the length and elements are, ordered element by element
with a prefix coming first, and printed as `[a, b, c]`. An array that is
the key of a [map](Map.md) must not be changed while it is in the map.

## A sequence

An array is a [sequence](Sequence.md) of its elements, so it has `map`,
`filter`, `reduce` and `flatMap`. Each gives a new array, or for
`reduce` one value.

```tsugi
let main() {
  let xs = [3, 1, 4, 1, 5]
  say(xs.map { $0 * 2 })
  say(xs.filter { $0 > 1 })
  say(xs.reduce(0) { $0 + $1 })
  say(xs.flatMap { [$0, $0] })
  say(Set(xs))
}
```

```text
[6, 2, 8, 2, 10]
[3, 4, 5]
14
[3, 3, 1, 1, 4, 4, 1, 1, 5, 5]
Set([3, 1, 4, 5])
```

## Functions of your own

`extend Array<T>` gives every array a function. The long name is what
`extend` takes.

```tsugi
extend Array<T> {
  let .last():T? {
    if .count == 0 { nil } else { .some(self[.count - 1]) }
  }
}

let sum(xs:I64...):I64 {
  var total = 0
  for x in xs { total += x }
  total
}

let main() {
  say([1, 2, 3].last())
  let none:[I64] = []
  say(none.last())
  say(sum(1, 2, 3))
}
```

```text
some(3)
nil
6
```

A variadic parameter, `xs:I64...`, is an array of the arguments given.

## Traps

| Operation        | Traps when                                  |
| ---------------- | ------------------------------------------- |
| `xs[i]`, `xs[i] = x` | `i` is negative or not less than `xs.count` |
| `xs.pop()`       | `xs` is empty                               |
| `xs.slice(a, b)`, `xs[a ..< b]` | not `0 <= a <= b <= xs.count` |
| `array(n, f)`    | `n` is negative or larger than 2³¹ - 1      |
