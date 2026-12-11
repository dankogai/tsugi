# Set

A `Set<T>` holds values of type `T`, each at most once.

```typescript
let main() {
  var seen = Set([3, 1, 3, 2, 1])
  say(seen)
  say(seen.count)
  say(seen.has(2))
  say(seen.has(7))
  say(seen.insert(7))
  say(seen.insert(7))
  say(seen.remove(1))
  say(seen.remove(1))
  say(seen)
  let empty = Set<Bytes>()
  say(empty.count)
}
```

```text
Set([3, 1, 2])
3
true
false
true
false
true
false
Set([3, 2, 7])
0
```

| Written              | Result    | Does                                              |
| -------------------- | --------- | ------------------------------------------------- |
| `Set(xs)`            | `Set<T>`  | a new set of the elements of the array `xs`       |
| `Set<T>()`           | `Set<T>`  | a new empty set                                   |
| `s.count`            | `Int64`   | how many elements there are                       |
| `s.has(x)`           | `Bool`    | whether `x` is an element                         |
| `s.insert(x)`        | `Bool`    | puts `x` in; `true` if it was not there           |
| `s.remove(x)`        | `Bool`    | takes `x` out; `true` if it was there             |
| `s.union(t)`         | `Set<T>`  | the elements of either; also `s \| t`             |
| `s.intersection(t)`  | `Set<T>`  | the elements of both; also `s & t`                |
| `s.difference(t)`    | `Set<T>`  | those of `s` that `t` does not have; also `s ~ t` |
| `s.isSubset(t)`      | `Bool`    | whether `t` has every element of `s`              |

- The elements are what the keys of a [map](Map.md) may be: types that
  are `Hashable`, and so `Equatable`.
- A set keeps the order its elements were first put in, which is the
  order it prints them and hands them out.
- A set is a value, like an array: `insert` and `remove` change the set
  of the variable they are called on, and no other name of it.
  `union`, `intersection` and `difference` make a new one.
- `Set([])` needs the context to say what it holds:
  `let s:Set<I64> = Set([])`, or `Set<I64>()`.

## Putting sets together

```typescript
let main() {
  let a = Set([1, 2, 3, 4])
  let b = Set([3, 4, 5])
  say(a.union(b))
  say(a.intersection(b))
  say(a.difference(b))
  say(Set([3, 4]).isSubset(a))
  say(b.isSubset(a))
  say(Set([1, 2]) == Set([2, 1]))
}
```

```text
Set([1, 2, 3, 4, 5])
Set([3, 4])
Set([1, 2])
true
false
true
```

Two sets are equal when they have the same elements, in whatever order
they were put in.

## Operators

`a | b` is `a.union(b)`, `a & b` is `a.intersection(b)` and `a ~ b` is
`a.difference(b)`. They bind as they do on integers, `&` tighter than
the other two, and `|=`, `&=` and `~=` put the result back.

```typescript
let main() {
  let a = Set([1, 2, 3, 4])
  let b = Set([3, 4, 5])
  say(a | b)
  say(a & b)
  say(a ~ b)
  say(b ~ a)
  say((a ~ b) | (b ~ a))
  var seen = Set<I64>()
  seen |= a
  seen ~= Set([1, 2])
  say(seen)
}
```

```text
Set([1, 2, 3, 4, 5])
Set([3, 4])
Set([1, 2])
Set([5])
Set([1, 2, 5])
Set([3, 4])
```

The operators are only another way to write the three functions, so
they work on any type of yours that has a `union`, an `intersection` or
a `difference`.

## A sequence

A set is a [sequence](Sequence.md) of its elements, so it has `map`,
`filter`, `reduce` and `flatMap`, which give arrays.

```typescript
let main() {
  let words = Set('the cat saw the other cat'.splitted(' '))
  say(words)
  say(words.count)
  say(words.map { $0.count })
  say(words.filter { $0.count > 3 })
  say(Set(words.map { $0.count }))
}
```

```text
Set([the, cat, saw, other])
4
[3, 3, 3, 5]
[other]
Set([3, 5])
```

`for x in s` goes over the elements in the same order.

## What a set does not have

- No literal of its own: a set is made from an array.
- No operator for the elements of one or the other but not both:
  `a ~ b` is the difference, so that is `(a ~ b) | (b ~ a)`.
- A set is not `Hashable`, so there are no sets of sets.

The rules are stated in full in the [reference](reference.md#sets).
