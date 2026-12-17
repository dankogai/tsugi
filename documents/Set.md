# Set

`[T:]`, or `Set<T>`, holds values of type `T`, each at most once. It is
written as a [map](Map.md) whose values are left out: `[3:, 1:]`.

```typescript
let main() {
  var seen = [3:, 1:, 3:, 2:, 1:]
  say("0: ", seen)
  say("1: ", seen.count)
  say("2: ", seen.has(2))
  say("3: ", seen.has(7))
  say("4: ", seen.insert(7))
  say("5: ", seen.insert(7))
  say("6: ", seen.remove(1))
  say("7: ", seen.remove(1))
  say("8: ", seen)
  let empty:[Bytes:] = [:]
  say("9: ", empty.count)
}
```

```text
0: [3:, 1:, 2:]
1: 3
2: true
3: false
4: true
5: false
6: true
7: false
8: [3:, 2:, 7:]
9: 0
```

| Written              | Result    | Does                                              |
| -------------------- | --------- | ------------------------------------------------- |
| `[a:, b:]`, `Set(a, b)` | `[T:]` | a new set of those values                         |
| `[...xs:]`, `Set(...xs)` | `[T:]` | a new set of the elements of the sequence `xs`   |
| `[:]`, `Set<T>()`    | `[T:]`    | a new empty set                                   |
| `s.count`            | `Int64`   | how many elements there are                       |
| `s.has(x)`           | `Bool`    | whether `x` is an element                         |
| `s.insert(x)`        | `Bool`    | puts `x` in; `true` if it was not there           |
| `s.remove(x)`        | `Bool`    | takes `x` out; `true` if it was there             |
| `s.union(t)`         | `[T:]`    | the elements of either; also `s \| t`             |
| `s.intersection(t)`  | `[T:]`    | the elements of both; also `s & t`                |
| `s.difference(t)`    | `[T:]`    | those of `s` that `t` does not have; also `s ~ t` |
| `s.isSubset(t)`      | `Bool`    | whether `t` has every element of `s`              |
| `s.mapped(v)`        | `[T:V]`   | a new [map](#a-map-of-the-elements) of each element to `v` |
| `s.mapped { f }`     | `[T:V]`   | a new map of each element `x` to `f(x)`           |

- The elements are what the keys of a [map](Map.md) may be: types that
  are `Hashable`, and so `Equatable`.
- A set keeps the order its elements were first put in, which is the
  order it prints them and hands them out.
- A set is a value, like an array: `insert` and `remove` change the set
  of the variable they are called on, and no other name of it.
  `union`, `intersection` and `difference` make a new one.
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
  say("3: ", [3:, 4:].isSubset(a))
  say("4: ", b.isSubset(a))
  say("5: ", [1:, 2:] == [2:, 1:])
}
```

```text
0: [1:, 2:, 3:, 4:, 5:]
1: [3:, 4:]
2: [1:, 2:]
3: true
4: false
5: true
```

Two sets are equal when they have the same elements, in whatever order
they were put in.

## A map of the elements

`s.mapped(v)` is a [map](Map.md) whose keys are the elements, in their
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
`a.difference(b)`. They bind as they do on integers, `&` tighter than
the other two, and `|=`, `&=` and `~=` put the result back.

```typescript
let main() {
  let a = [1:, 2:, 3:, 4:]
  let b = [3:, 4:, 5:]
  say("0: ", a | b)
  say("1: ", a & b)
  say("2: ", a ~ b)
  say("3: ", b ~ a)
  say("4: ", (a ~ b) | (b ~ a))
  var seen = Set<I64>()
  seen |= a
  seen ~= [1:, 2:]
  say("5: ", seen)
}
```

```text
0: [1:, 2:, 3:, 4:, 5:]
1: [3:, 4:]
2: [1:, 2:]
3: [5:]
4: [1:, 2:, 5:]
5: [3:, 4:]
```

The operators are only another way to write the three functions, so
they work on any type of yours that has a `union`, an `intersection` or
a `difference`.

## A sequence

A set is a [sequence](Sequence.md) of its elements, so it has `map`,
`filter`, `reduce` and `flatMap`, which give arrays.

```typescript
let main() {
  let words = Set(...'the cat saw the other cat'.splitted(' '))
  say("0: ", words)
  say("1: ", words.count)
  say("2: ", words.map { $0.count })
  say("3: ", words.filter { $0.count > 3 })
  say("4: ", Set(...words.map { $0.count }))
}
```

```text
0: ['the':, 'cat':, 'saw':, 'other':]
1: 4
2: [3, 3, 3, 5]
3: ['other']
4: [3:, 5:]
```

`for x in s` goes over the elements in the same order.

## What a set does not have

- No literal of its own: a set is made from an array.
- No operator for the elements of one or the other but not both:
  `a ~ b` is the difference, so that is `(a ~ b) | (b ~ a)`.
- A set is not `Hashable`, so there are no sets of sets.

The rules are stated in full in the [reference](reference.md#sets).
