# Set

`[T:]`, or `Set<T>`, holds values of type `T`, each at most once. It is
written as a [map](Dict.md) whose values are left out: `[3:, 1:]`.

```typescript
let main() {
  var seen = [3:, 1:, 3:, 2:, 1:]
  say("0: ", seen)
  say("1: ", seen.count)
  say("2: ", seen.has(2))
  say("3: ", seen.has(7))
  seen.push(7)
  seen.insert(7)
  seen.remove(1)
  say("4: ", seen)
  say("5: ", seen.pushed(8, 9), " ", seen.removed(2), " ", seen)
  let empty:[Text:] = [:]
  say("6: ", empty.count)
}
```

```text
0: [3:, 1:, 2:]
1: 3
2: true
3: false
4: [3:, 2:, 7:]
5: [3:, 2:, 7:, 8:, 9:] [3:, 7:] [3:, 2:, 7:]
6: 0
```

| Written              | Result    | Does                                              |
| -------------------- | --------- | ------------------------------------------------- |
| `[a:, b:]`, `Set(a, b)` | `[T:]` | a new set of those values                         |
| `[...xs:]`, `Set(...xs)` | `[T:]` | a new set of the elements of the sequence `xs`   |
| `[:]`, `Set<T>()`    | `[T:]`    | a new empty set                                   |
| `s.count`            | `Int64`   | how many elements there are                       |
| `s.has(x)`           | `Bool`    | whether `x` is an element                         |
| `s.push(x)`          |           | puts `x` in, if it is not there; several too      |
| `s.insert(x)`        |           | the same as `s.push(x)`                           |
| `s.remove(x)`        |           | takes `x` out, if it is there                     |
| `s.pushed(xs...)`    | `[T:]`    | a new set with `xs` in; also `s.inserted(xs...)`  |
| `s.removed(x)`       | `[T:]`    | a new set without `x`                             |
| `s.pick()`           | `T?`      | takes one out, chosen at random, and gives it     |
| `s.union(t)`         | `[T:]`    | the elements of either; also `s \| t` and `s + t` |
| `s.intersection(t)`  | `[T:]`    | the elements of both; also `s & t`                |
| `s.difference(t)`    | `[T:]`    | those of `s` that `t` does not have; also `s - t` |
| `s.symmetricDifference(t)` | `[T:]` | those of one but not both; also `s ~ t`     |
| `s.isSubset(t)`      | `Bool`    | whether `t` has every element of `s`              |
| `s.mapped(v)`        | `[T:V]`   | a new [map](#a-map-of-the-elements) of each element to `v` |
| `s.mapped { f }`     | `[T:V]`   | a new map of each element `x` to `f(x)`           |

- The elements are what the keys of a [map](Dict.md) may be: types that
  are `Hashable`, and so `Equatable`.
- A set keeps the order its elements were first put in, which is the
  order it prints them and hands them out.
- A set is a value, like an array: `push` and `remove` change the set
  of the variable they are called on, and no other name of it.
  `union`, `intersection`, `difference` and `symmetricDifference` make
  a new one. What changes a set gives nothing, but for `pick`: whether
  `x` was there is `s.has(x)`, asked before.
- A set is `Hashable` when its elements are, so a set may hold
  [sets](#sets-of-sets) and be the key of a map.
- `[:]` is an empty set where one is wanted, as in `let s:[I64:] = [:]`, and
  an empty map where a map is. Where nothing says which, write `Set<I64>()`.
- Every element has its colon, the last and the only one too: `[1:, 2]` is an
  error, and `[1]` is an array.

## A set of what another sequence holds

`...` [spreads](Function.md#spreading-a-sequence) a sequence, so that its
elements are those of the set. Without it the sequence itself is the one
element:

```typescript
let main() {
  let xs = [3, 1, 3]
  say("0: ", [...xs:])
  say("1: ", [xs:])
  say("2: ", [0:, ...xs:, ...5 ... 6:])
  say("3: ", Set(...xs) == [1:, 3:])
  let halves = [...xs.map { $0 / 2 }:]
  say("4: ", halves, " ", [I64:].name)
}
```

```text
0: [3:, 1:]
1: [[3, 1, 3]:]
2: [0:, 3:, 1:, 5:, 6:]
3: true
4: [1:, 0:] [Int64:]
```

- `Set(xs)`, where `xs` is an array, is an error. It was the set of the
  elements of `xs` before 0.2.0, and what it looks like is `[xs:]`. Where the
  type says that the elements are arrays, as `Set<[I64]>(xs)` does, it is
  that set.

## Putting sets together

```typescript
let main() {
  let a = [1:, 2:, 3:, 4:]
  let b = [3:, 4:, 5:]
  say("0: ", a.union(b))
  say("1: ", a.intersection(b))
  say("2: ", a.difference(b))
  say("3: ", a.symmetricDifference(b))
  say("4: ", [3:, 4:].isSubset(a))
  say("5: ", b.isSubset(a))
  say("6: ", [1:, 2:] == [2:, 1:])
}
```

```text
0: [1:, 2:, 3:, 4:, 5:]
1: [3:, 4:]
2: [1:, 2:]
3: [1:, 2:, 5:]
4: true
5: false
6: true
```

The symmetric difference has the elements of `a` that `b` lacks, in their
order, and then those of `b` that `a` lacks.

Two sets are equal when they have the same elements, in whatever order
they were put in.

## A map of the elements

`s.mapped(v)` is a [map](Dict.md) whose keys are the elements, in their
order, each with the value `v`: a count of each to begin with, or a flag.
Given a function, it is called with each element, and the value is what it
gives.

```typescript
let main() {
  let beasts = ["rhino":, "camel":, "snake":]
  var seen = beasts.mapped(0)
  seen["snake"]! += 1
  say("0: ", seen)
  say("1: ", beasts.mapped(value: false))
  say("2: ", beasts.mapped { $0.count })
}
```

```text
0: ["rhino": 0, "camel": 0, "snake": 1]
1: ["rhino": false, "camel": false, "snake": false]
2: ["rhino": 5, "camel": 5, "snake": 5]
```

`s.mapped(v)` and `s.mapped(value: v)` are the same. Where what is given is
a function, a closure or a name of one, each element has what it gives:
the value of every key is then never the function itself. An `async`
closure gives a [promise](Promise.md) for each, which may be awaited:
`s.mapped(async { await fetch($0) })`.

## Operators

`a | b` is `a.union(b)`, `a & b` is `a.intersection(b)` and `a ~ b` is
`a.symmetricDifference(b)`, as of the bits of integers: or, and, and
exclusive or. `a - b` is `a.difference(b)`, and `a + b` is `a | b` again,
beside it. They bind as they do on integers, `&` tighter than the other
four, and `|=`, `&=`, `~=`, `-=` and `+=` put the result back.

```typescript
let main() {
  let a = [1:, 2:, 3:, 4:]
  let b = [3:, 4:, 5:]
  say("0: ", a | b)
  say("1: ", a & b)
  say("2: ", a ~ b)
  say("3: ", a - b)
  say("4: ", b - a)
  say("5: ", a + b == a | b)
  say("6: ", a ~ b == (a - b) | (b - a))
  var seen:[I64:] = [:]
  seen += a
  seen -= [1:, 2:]
  seen ~= [4:, 6:]
  say("7: ", seen)
}
```

```text
0: [1:, 2:, 3:, 4:, 5:]
1: [3:, 4:]
2: [1:, 2:, 5:]
3: [1:, 2:]
4: [5:]
5: true
6: true
7: [3:, 6:]
```

The operators are only another way to write the functions, so `|`, `&`
and `~` work on any type of yours that has a `union`, an `intersection`
or a `symmetricDifference`, and `+` and `-` on one that has a `plus` or a
`minus`.

## Sets of sets

A set is [`Hashable`](Dict.md#keys) when its elements are, and so is a map
when its keys and values are, as an array is when its elements are. Equal
sets have equal hashes, in whatever order their elements were put in, so a
set of sets holds each set once:

```typescript
let main() {
  let sets = [[1:, 2:]:, [2:, 1:]:, [3:]:]
  say("0: ", sets)
  say("1: ", sets.has([2:, 1:]))
  var named = [[1:, 2:]: "pair"]
  named[[3:]] = "one"
  say("2: ", named[[2:, 1:]])
  say("3: ", [[1: "a"]:, [1: "a"]:].count)
}
```

```text
0: [[1:, 2:]:, [3:]:]
1: true
2: some("pair")
3: 1
```

A set may hold sets of its own type, without end, by an alias that names
itself: `recursive typealias VI = [VI:]` is a von Neumann number, the set of those
before it. [type.md](type.md#typealias) has it.

## A sequence

A set is a [sequence](Sequence.md) of its elements, so it has `map`,
`filter`, `reduce` and `flatMap`, which give arrays. It is a
[`Collection`](Sequence.md#collection) too, and `s.at(0)` is the first.

```typescript
let main() {
  let words = Set(..."the cat saw the other cat".splitted(" "))
  say("0: ", words)
  say("1: ", words.count)
  say("2: ", words.map { $0.count })
  say("3: ", words.filter { $0.count > 3 })
  say("4: ", Set(...words.map { $0.count }))
}
```

```text
0: ["the":, "cat":, "saw":, "other":]
1: 4
2: [3, 3, 3, 5]
3: ["other"]
4: [3:, 5:]
```

`for x in s` goes over the elements in the same order.

The rules are stated in full in the [reference](reference.md#sets).
