# Array

`[T]`, or `Array<T>`, is a sequence of values of one type that can grow at
its end, and be changed and searched anywhere.

```typescript
let main() {
  var xs = [10, 20, 30]
  say("0: ", xs)
  say("1: ", xs.count)
  say("2: ", xs[0] + xs[2])
  xs[1] = 25
  xs.push(40)
  say("3: ", xs)
  say("4: ", xs.pop())
  say("5: ", xs.sliced(1, 3))
  say("6: ", xs ++ [1, 2])
  let squares = array(5) { i in i * i }
  say("7: ", squares)
  let none:[Text] = []
  say("8: ", none.count)
}
```

```text
0: [10, 20, 30]
1: 3
2: 40
3: [10, 25, 30, 40]
4: 40
5: [25, 30]
6: [10, 25, 30, 1, 2]
7: [0, 1, 4, 9, 16]
8: 0
```

| Written          | Result  | Does                                                    |
| ---------------- | ------- | ------------------------------------------------------- |
| `[a, b, c]`      | `[T]`   | a new array; all elements of one type                   |
| `[]`             | `[T]`   | a new empty array; the context must say which `T`       |
| `array(n, f)`    | `[T]`   | `[f(0), f(1), ..., f(n-1)]`, computed in that order     |
| `xs.count`       | `Int64` | the number of elements; no `()`                         |
| `xs[i]`          | `T`     | the element at `i`, counted from zero                   |
| `xs[-i]`         | `T`     | the element at `i` from the end: `xs[-1]` is the last   |
| `xs[i] = x`      |         | stores `x` at `i`, or at `-i` from the end              |
| `xs.push(x)`     |         | adds `x` at the end                                     |
| `xs.push(ys...)` |         | adds several, as `xs.push(1, 2)` or `xs.push(...ys)`    |
| `xs.pop()`       | `T`     | removes the last element and returns it                 |
| `xs.shift()`     | `T`     | removes the first element and returns it                |
| `xs.sliced(a, b)` | `[T]`  | a new array of elements `a` up to but not including `b` |
| `xs[a ..< b]`, `xs[a ... b]` | `[T]` | the same, by a [range](Range.md#a-slice) |
| `xs.slice(a, b)` |         | leaves only those elements in `xs`, in place            |
| `xs.pushed(ys...)` | `[T]` | a new array with `ys` at the end                        |
| `xs ++ ys`       | `[T]`   | a new array of the elements of both                     |
| `xs.reverse()`   |         | turns the array round, in place                         |
| `xs.sort(by: f)` |         | sorts it in place: `f(a, b)` is whether `a` goes first  |
| `xs.sort()`      |         | sorts it in place from the least up, if `T:Comparable` |
| `xs.shuffle()`   |         | puts it in an order chosen at random, in place: see [Random.md](Random.md) |
| `xs.picked()`    | `T?`    | one of the elements, chosen at random, or `nil`         |
| `xs.pick()`      | `T?`    | the same, and takes it out                              |
| `xs.splice(i, n, ys...)` |  | takes `n` elements from `i` out, and puts `ys` in their place: [below](#in-the-middle) |
| `xs[a ..< b] = ys` |       | puts the elements of `ys` in the place of the slice, as many as they are |
| `xs.unshift(ys...)` |      | puts `ys` before the first element                      |
| `xs.indexOf(x)`  | `Int64?` | the index of the first element equal to `x`, or `nil`  |
| `xs.includes(x)` | `Bool`  | whether an element is equal to `x`                      |
| `xs.find(f)`     | `T?`    | the first element of which `f` is true, or `nil`        |
| `xs.at(i)`       | `T?`    | the element at `i`, or `nil` where `xs[i]` would trap   |

- An array is a [sequence](Sequence.md) and a
  [`Collection`](Sequence.md#collection), with all that every sequence has:
  `xs.reversed()` and `xs.sorted(by: f)` are new arrays, and
  `xs.sorted()`, `xs.min`, `xs.max`, `xs.splitted(separator: x)` and
  `parts.joined(separator: sep)` are [there too](Sequence.md#in-order).
  So are `xs.first` and `xs.last`, each `nil` if there is none, `xs.isEmpty`,
  and `xs.indices`, the places in it: `for i in xs.indices { xs[i] *= 2 }`.
- A name that is a command changes the array, and one that says what it
  gives makes a new one and leaves the array as it is: `push` and
  `pushed`, `slice` and `sliced`, `sort` and `sorted`. So it is for
  [every sequence](Sequence.md#in-order). A command gives nothing, but for
  `pop`, `shift` and `pick`, which give the element they take out; and what
  gives a new array is an error where the new one is not used.
- `[Byte]` is [`Bytes`](Bytes.md), with functions of its own besides these.
- An index below 0 counts from the end, so `xs[-1]` is
  `xs[xs.count - 1]`, wherever `xs[i]` can stand: `xs[-1] = x`,
  `xs[-1] += 1`, `xs[-1].name = "a"`. It is counted before the value is worked
  out: `xs[-1] = f()` changes the element that was the last before `f` was
  called. One before the first, `xs[-xs.count - 1]`, traps as one past the last
  does.
- So does the end of a slice: `xs.sliced(1, -1)` and `xs[1 ..< -1]` are all but
  the first and the last, and `xs[2 ... -2]` is `xs[2...xs.count - 2]`. Its
  start does not, and `xs.sliced(-2, 3)` traps. See [Range](Range.md#a-slice).
- An array is changed only through a `var`: `push`, `pop`, `xs[i] = x`,
  `slice`, `splice`, `shift`, `unshift`, `reverse`, `sort` and `pick` are
  errors on a `let`, which say what gives a new array instead. `let ys = xs`
  is a copy: what `xs` does after is not seen through `ys`. See
  [`let` and `var`](reference.md#let-and-var).
- `xs.count` cannot be assigned to; use `push` and `pop`.
- An array of arrays is `[[T]]`, and `[T]?` is an optional array where
  `[T?]` is an array of optionals.

## In the middle

As JavaScript's, `splice` changes an array anywhere, and the array is
searched for an element, or for one that a function is true of.

```typescript
let main() {
  var xs = [10, 20, 30, 40]
  say("0: ", xs[1 ... 2], " ", xs.spliced(1, 2))
  xs.splice(1, 2)
  xs.splice(1, 0, 21, 22)
  say("1: ", xs)
  xs.unshift(0)
  say("2: ", xs)
  say("3: ", xs.indexOf(22), " ", xs.indexOf(99), " ", xs.includes(40))
  let ys = [3, 1, 4, 1, 5]
  say("4: ", ys.lastIndexOf(1), " ", ys.find { $0 > 3 })
  say("5: ", ys.findIndex { $0 > 3 }, " ", ys.findLast { $0 < 4 })
  say("6: ", ys.findLastIndex { $0 > 9 })
  xs[1 ..< 3] = [7, 8, 9]
  say("7: ", xs)
  xs[...1] = []
  say("8: ", xs)
  xs[1 ...].reverse()
  xs[0 ..< 2].push(5)
  say("9: ", xs)
}
```

```text
0: [20, 30] [10, 40]
1: [10, 21, 22, 40]
2: [0, 10, 21, 22, 40]
3: some(3) nil true
4: some(3) some(4)
5: some(2) some(1)
6: nil
7: [0, 7, 8, 9, 22, 40]
8: [8, 9, 22, 40]
9: [8, 40, 5, 22, 9]
```

- `xs[a ..< b] = ys` puts the elements of `ys`, an array, in the place of
  those of the [slice](Range.md#a-slice), and there may be more or fewer of
  them: `xs[a ..< b] = []` takes them out, and `xs[a ..< a] = ys` puts `ys`
  before the element at `a`. It traps where `xs[a ..< b]` does.
- What changes an array changes a slice of one where it is:
  `xs[a ..< b].sort()` puts those elements in order and leaves the others, and
  `xs[a ..< b][0] = x` assigns the first of them. The slice is taken out,
  changed, and put back with `xs[a ..< b] = ys`, so after a `push` or a `pop`
  the array is longer or shorter.
- `xs.splice(i, n, ys...)` takes the `n` elements from `i` out and puts the
  `ys` in their place: `xs.splice(i, 0, x)` puts `x` before the element at
  `i`, and `xs.splice(i, 1)` takes that one out. It traps unless all of them
  are there, where JavaScript's would count from the end or stop at it.
  JavaScript's also gives those it took, which here are `xs[i ..< i + n]`,
  asked before.
- `xs.unshift(ys...)` puts the `ys` before the first element, in their
  order, and `xs.shift()` takes the first out and gives it, as `xs.pop()`
  does the last. Either traps if there is none. All four of `push`, `pop`,
  `unshift` and `shift` take as long of a long array as of a short one, so an
  array is a queue: `queue.push(x)`, then `queue.shift()`. What `splice` does
  in the middle moves the elements after it.
- `xs.spliced(i, n, ys...)`, `xs.unshifted(ys...)` and `xs.pushed(ys...)`
  are what the array would then be, as a new one. `pop` and `shift` have no
  such name: the element is `xs.last` or `xs.first`, and the rest
  `xs[..< -1]` or `xs[1...]`.
- `xs.indexOf(x)` and `xs.lastIndexOf(x)` are the index of the first and
  of the last element equal to `x`, and `xs.includes(x)` whether there is
  one: of an array whose elements are `Equatable`. Where JavaScript's
  give -1, these give `nil`. Every
  [`Collection`](Sequence.md#collection) has them, and those that follow.
- `xs.find(f)` and `xs.findLast(f)` are the first and the last element
  of which `f` is true, and `xs.findIndex(f)` and `xs.findLastIndex(f)`
  their indexes, each `nil` if there is none.

## Loops

```typescript
let main() {
  let names = ["ada", "bob"]
  for name in names { say("0: ", name) }
  for i in 0 ..< names.count {
    say("1: ", i.toText() ++ ": " ++ names[i])
  }
  let pairs = [("x", 1), ("y", 2)]
  for (key, value) in pairs { say("2: ", key ++ "=" ++ value.toText()) }
  var queue = [3]
  for n in queue {
    if n > 0 { queue.push(n - 1) }
  }
  say("3: ", queue)
}
```

```text
0: ada
0: bob
1: 0: ada
1: 1: bob
2: x=1
2: y=2
3: [3, 2]
```

`for x in xs` goes over `xs` as it was when the loop began: the loop has
a copy, so what is pushed during it is not visited.

## A value

```typescript
let fill(var xs:[I64]) { xs.push(99) }

let main() {
  let a = [1, 2]
  var b = a
  say("0: ", a === b)
  fill(var b)
  say("1: ", a)
  say("2: ", b)
  say("3: ", a === b)
}
```

```text
0: true
1: [1, 2]
2: [1, 2, 99]
3: false
```

An array is a **value**. Binding it to another name, passing it, or
storing it gives a copy, and a change through one name is not seen
through another. The copy is made only when it is needed: until one of
them is changed, `a` and `b` hold the very same array, as `===` says, and
the change copies it first. An array that nothing else holds is changed
where it is. What is meant to be shared is held through a
[link](Link.md), `[I64]^`.

## Comparing and printing

```typescript
let main() {
  say("0: ", [1, 2] == [1, 2])
  say("1: ", [1, 2] < [1, 3])
  say("2: ", [1, 2] < [1, 2, 0])
  say("3: ", [["a"], ["b", "c"]])
  let seen = [[1, 2]: "first"]
  say("4: ", seen[[1, 2]])
}
```

```text
0: true
1: true
2: true
3: [["a"], ["b", "c"]]
4: some("first")
```

`[T]` is `Equatable`, `Comparable`, `Textable` and `Hashable` when `T`
is: equal when the length and elements are, ordered element by element
with a prefix coming first, and printed as `[a, b, c]`. A `Text` in it is
printed between double quotes and `Bytes` between single quotes, as a
program writes them: `["a b", "c"]` and `[['a'], ['b', 'c']]`. An array
that is the key of a [map](Dict.md) must not be changed while it is in the
map.

## A sequence

An array is a [sequence](Sequence.md) of its elements, so it has `map`,
`filter`, `reduce` and `flatMap`. Each gives a new array, or for
`reduce` one value.

```typescript
let main() {
  let xs = [3, 1, 4, 1, 5]
  say("0: ", xs.map { $0 * 2 })
  say("1: ", xs.filter { $0 > 1 })
  say("2: ", xs.reduce(0) { $0 + $1 })
  say("3: ", xs.flatMap { [$0, $0] })
  say("4: ", [...xs:])
}
```

```text
0: [6, 2, 8, 2, 10]
1: [3, 4, 5]
2: 14
3: [3, 3, 1, 1, 4, 4, 1, 1, 5, 5]
4: [3:, 1:, 4:, 5:]
```

## Functions of your own

`extend [T]` gives every array a function, and `extend [Byte]` gives
[`Bytes`](Bytes.md) one. Where `T` has to have a bound, the long name takes it:
`extend Array<T:Comparable>`.

```typescript
extend [T] {
  let .middle():T? {
    if .isEmpty { nil } else { self[.count / 2] }
  }
}

let sum(xs:I64...):I64 {
  var total = 0
  for x in xs { total += x }
  total
}

let main() {
  say("0: ", [1, 2, 3].middle())
  let none:[I64] = []
  say("1: ", none.middle())
  say("2: ", sum(1, 2, 3))
}
```

```text
0: some(2)
1: nil
2: 6
```

A variadic parameter, `xs:I64...`, is an array of the arguments given.

## Spreading

`...xs` among the elements of an array is each of the elements of `xs`, an
array or any other [sequence](Sequence.md) but a map:

```typescript
let sum(xs:I64...):I64 { xs.reduce(0) { $0 + $1 } }

let main() {
  let xs = [3, 1, 4]
  say("0: ", [0, ...xs, 5])
  say("1: ", [...xs, ...xs])
  say("2: ", [...1 ... 3, ...[7:, 7:, 8:]])
  say("3: ", sum(...xs), " ", sum(1, ...xs, 2))
  var ys = [...xs]
  ys.push(9)
  say("4: ", xs, ys)
}
```

```text
0: [0, 3, 1, 4, 5]
1: [3, 1, 4, 3, 1, 4]
2: [1, 2, 3, 7, 8]
3: 8 11
4: [3, 1, 4][3, 1, 4, 9]
```

`let ys = [...xs]` is `let ys = xs`: an array is a value, and needs no
copying by hand. [Function.md](Function.md#spreading-a-sequence) has the rest
about `...xs`.

## Traps

| Operation        | Traps when                                  |
| ---------------- | ------------------------------------------- |
| `xs[i]`, `xs[i] = x` | not `-xs.count <= i < xs.count`             |
| `xs.pop()`       | `xs` is empty                               |
| `xs.sliced(a, b)`, `xs[a ..< b]`, `xs[a ..< b] = ys` | not `0 <= a <= b <= xs.count`, with `xs.count` added to a `b` below 0 |
| `xs.splice(i, n, ys...)` | not `0 <= i <= i + n <= xs.count` |
| `array(n, f)`    | `n` is negative or [too large](reference.md#how-large-an-array-is) |
| `xs.push(x)`, `xs ++ ys`, `xs ++= ys` | there would be [too many](reference.md#how-large-an-array-is) |
