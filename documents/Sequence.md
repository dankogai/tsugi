# Sequence

A `Sequence<Element>` is anything whose elements can be walked over, one
after another. Arrays, maps and sets are sequences, and so is any type of
your own that says how.

```typescript
let main() {
  let xs = [1, 2, 3, 4]
  say("0: ", xs.map { $0 * $0 })
  say("1: ", xs.filter { $0 % 2 == 0 })
  say("2: ", xs.reduce(0) { $0 + $1 })
  say("3: ", xs.flatMap { [$0, $0 * 10] })
  say(
    "4: ",
    xs.filter { $0 > 1 }.map { $0.toText() }.reduce("") { $0 ++ $1 },
  )
}
```

```text
0: [1, 4, 9, 16]
1: [2, 4]
2: 10
3: [1, 10, 2, 20, 3, 30, 4, 40]
4: 234
```

## What every sequence has

| Function             | Result        | Is                                             |
| -------------------- | ------------- | ---------------------------------------------- |
| `s.map(f)`           | `[U]`         | what `f` makes of each element, in order       |
| `s.filter(keep)`     | `[Element]`   | the elements `keep` says `true` to, in order   |
| `s.reduce(start, f)` | `A`           | `f(f(f(start, a), b), c)` for `a`, `b`, `c`    |
| `s.reduce(f)`        | `Element?`    | `f(f(a, b), c)`, from the first element on, and `nil` if there is none |
| `s.reduce(into: start, f)` | `A`     | `start` after `f` has changed it for each element |
| `s.flatMap(f)`       | `[U]`         | the elements of every sequence `f` makes, or what is in every optional |
| `s.prefix(n)`        | `[Element]`   | the first `n` elements, or all if fewer        |
| `s.prefix(while: keep)` | `[Element]` | the elements before the first that `keep` says `false` to |
| `s.chunks(size: n)`  | `[[Element]]` | the elements `n` at a time, and what is left   |
| `s.first`            | `Element?`    | the first element, `nil` if there is none      |
| `s.last`             | `Element?`    | the last element, `nil` if there is none       |
| `s.isEmpty`          | `Bool`        | whether there is none                          |
| `s[1...]` `s[a ..< b]` | `[Element]` | the elements at those [places](Range.md#a-slice) |
| `s.sliced(a, b)`     | `[Element]`   | the same as `s[a ..< b]`                       |
| `s.pushed(xs...)`    | `[Element]`   | the elements and then `xs`                     |
| `s.unshifted(xs...)` | `[Element]`   | `xs` and then the elements                     |
| `s.spliced(i, n, xs...)` | `[Element]` | the elements with `xs` in the place of the `n` from `i` |
| `s.picked()`         | `Element?`    | one of them, chosen [at random](Random.md), or `nil` |
| `s.zip(other)`       | `[(Element, U)]` | each element with the one at its place in `other` |
| `s.enumerated()`     | `[(offset:I64, element:Element)]` | each element with its place, from 0 |
| `s.toArray()`        | `[Element]`   | every element                                  |
| `s.every(cond)`      | `Bool`        | whether `cond` says `true` to every element    |
| `s.some(cond)`       | `Bool`        | whether `cond` says `true` to an element       |
| `s.find(cond)`       | `Element?`    | the first element `cond` says `true` to, or `nil` |
| `s.includes(x)`      | `Bool`        | whether an element is equal to `x`, if they are `Equatable` |
| `s.reversed()`       | `[Element]`   | the elements, the last first                   |
| `s.sorted(by: f)`    | `[Element]`   | the elements in the order `f` says, [below](#in-order) |
| `s.min(by: f)` `s.max(by: f)` | `Element?` | the least and the greatest in that order |
| `s.grouped(by: f)`   | `[K:[Element]]` | the elements in groups, [by what `f` gives](#in-groups) |
| `s.partitioned(by: f)` | `([Element], [Element])` | those `f` is `true` of, and [the others](#in-groups) |
| `s.lazy`             | `Lazy<Element>` | the same elements, [worked on lazily](#lazy) |
| `s.iterator()`       | `Iterator<Element>` | a new walk over the elements             |

- `map`, `filter` and `flatMap` always give an array, and `reduce`
  whatever `start` is, never a map or a set. Its `f` may be an
  [operator](Function.md#an-operator-as-a-function): `xs.reduce(0, +)`.
- `reduce(f)`, with no `start`, begins with the first element, and so gives a
  value of the elements' type, or `nil` for no elements: `xs.reduce(+)`, and
  `xs.reduce { $0.count < $1.count ? $1 : $0 }` for the longest.
- `reduce(into:)` is for what would be costly to make anew for each
  element, an array or a map: its `f` is given what has been made so far
  as a [`var` parameter](Function.md#var-parameters), changes it, and
  gives nothing back. It is Swift's, and the function `reduceInto`.
- `prefix` asks for no more than `n` elements, so it can be asked of a
  sequence without an end. So can `prefix(while:)`, if `keep` ever says
  `false`, and `first` and `isEmpty`, which ask for one.
- `last` walks to the end, and `picked` makes an array to pick from, but of a
  [`Collection`](#collection), as an array, a map, a set and a range are: it
  gives the element at any place at once.
- The names are JavaScript's where it has one. But nothing here changes
  the sequence it is asked of, and so what JavaScript calls by a command,
  `push` or `splice`, is `pushed` and `spliced`: the command itself changes
  an array [in place](#in-order).
- `s[1...]` is every element but the first. It traps, as `sliced` does, if
  the places are not all there: `s[1...]` of no elements has none to leave
  out. A map has `m[k]` of its own, and so has `Text` and `Bytes`, whose
  slices are `Text` and `Bytes`.
- `zip` ends with the shorter of the two, and `other` may be any
  sequence.
- `every`, `some`, `find` and `includes` are JavaScript's: `every` of no
  elements is `true`, and `some` of none `false`. Each stops at the first
  element that settles it, so `(1...).lazy.map { $0 * $0 }.find { $0 > 50 }` is
  `some(64)`, though the sequence has no end.
- `f` in `flatMap` may make any sequence: an array, a set, another
  sequence of your own. It may also give a `U?`, and what is `nil` is then
  left out: `["1", "x", "3"].flatMap { I64::parse($0) }` is `[1, 3]`, and
  `xs.flatMap { $0 }` the values of a `[T?]`. Swift calls that `compactMap`.
- They are written once, for the trait, in an
  [extension of it](trait.md#extending-a-trait): a type only has to give
  `iterator`.

```typescript
let main() {
  let xs = [3, 1, 4, 1, 5]
  say("0: ", xs.first, " ", xs.last, " ", xs.isEmpty)
  say("1: ", xs[1...])
  say("2: ", xs.pushed(9, 2), " ", xs.unshifted(0))
  say("3: ", xs.prefix(while: { $0 != 4 }))
  say("4: ", xs.zip("abc"))
  for (i, x) in xs.enumerated() {
    if i % 2 == 0 { print(x) }
  }
  say("")
  // Each element with the one after it.
  say("5: ", xs.zip(xs[1...]).map { $0.1 - $0.0 })
  // How many there are of each.
  let none:[I64:I64] = [:]
  say("6: ", xs.reduce(into: none) { (var count, x) in
    count[x] = (count[x] ?? 0) + 1
  })
  say("7: ", xs.reduce(into: 0) { $0 += $1 })
}
```

```text
0: some(3) some(5) false
1: [1, 4, 1, 5]
2: [3, 1, 4, 1, 5, 9, 2] [0, 3, 1, 4, 1, 5]
3: [3, 1]
4: [(3, "a"), (1, "b"), (4, "c")]
345
5: [-2, 3, -3, 4]
6: [3: 1, 1: 2, 4: 1, 5: 1]
7: 14
```

## In groups

`s.grouped(by: f)` is a map of arrays: `f` gives a key for each element, of any
`Hashable` type, and under each key are the elements it was given for. Keys and
elements stay in the order they came. `s.partitioned(by: f)` is for two groups,
as a tuple: the elements that `f` is `true` of, and the others. The name `by` may
be left out of both.

```typescript
let main() {
  let words = ["to", "be", "or", "not", "a", "bee"]
  let byLength = words.grouped { $0.count }
  say("0: ", byLength)
  say("1: ", byLength[2] ?? [], " ", byLength[9] ?? [])
  // How many there are of each.
  say("2: ", byLength.mapValues { $0.count })
  let (even, odd) = (1 ... 9).partitioned { $0 % 2 == 0 }
  say("3: ", even, " ", odd)
}
```

```text
0: [2: ["to", "be", "or"], 3: ["not", "bee"], 1: ["a"]]
1: ["to", "be", "or"] []
2: [2: 3, 3: 2, 1: 1]
3: [2, 4, 6, 8] [1, 3, 5, 7, 9]
```

## In order

`sorted(by: f)` puts the elements in the order that `f` says: `f(a, b)`
is whether `a` goes before `b`. Elements of which neither goes before the
other keep the order they had, so sorting by one thing after sorting by
another keeps the first order among equals. Where the elements are
`Comparable`, `sorted()` puts them from the least up, and `min` and
`max` are the least and the greatest. The name `by` may be left out:
`people.sorted { $0.age < $1.age }` is `people.sorted(by: { ... })`, and so
are `sort`, `min` and `max`.

A name in the past tense gives a new value and leaves the sequence as it
was; the same name in the present tense, a command, changes the sequence
itself, in place, and so is declared `var` and called only on a `var`. An
array has both of each, and so [`Bytes`](Bytes.md#in-place), and
[sets](Set.md), [maps](Dict.md) and [`Text`](Text.md#changing-in-place) both
of theirs. Any other sequence but a `Text` has the past tense, which gives an
array. A command gives nothing, but for `pop`, `shift` and `pick`, and a new
value that is not used is an error:

| Gives a new one         | Changes it in place | Is                              |
| ----------------------- | ------------------- | ------------------------------- |
| `s.reversed()`          | `s.reverse()`       | the last first                  |
| `s.sorted(by: f)`       | `s.sort(by: f)`     | in the order `f` says           |
| `s.sorted()`            | `s.sort()`          | from the least up               |
| `s.shuffled()`          | `s.shuffle()`       | in an order chosen [at random](Random.md) |
| `s.sliced(a, b)`        | `s.slice(a, b)`     | the elements at `a ..< b` alone |
| `s.pushed(xs...)`       | `s.push(xs...)`     | with `xs` at the end            |
| `s.unshifted(xs...)`    | `s.unshift(xs...)`  | with `xs` before the first      |
| `s.spliced(i, n, xs...)` | `s.splice(i, n, xs...)` | with `xs` in the place of `n` from `i` |
| `s.picked()`            | `s.pick()`          | one element, chosen at random; `pick` takes it out |
| `s.first` `s[1...]`     | `s.shift()`         | the first, and the rest; `shift` gives the first |
| `s.last` `s[..< -1]`    | `s.pop()`           | the last, and the rest; `pop` gives the last |
| `s.min` `s.max`         |                     | the least and the greatest element, or `nil` |
| `s.min(by: f)` `s.max(by: f)` |               | the same in the order `f` says  |
| `parts.joined(separator: sep)` |              | `parts` with `sep` between each two |
| `parts.joined()`        |                     | `parts` one after another       |
| `s.splitted(separator: sep)` |                | the pieces between each `sep`   |

- Of `Bytes`, a `[Byte]`, they give `Bytes`. A `Text` is no array, and has
  none of these but `sliced` and `slice`, `min`, `max` and `splitted`:
  `Text(s.toArray().sorted())` is one of its graphemes in order.
- `sorted()`, `sort()`, `min` and `max` are of a sequence whose
  elements are `Comparable`, as numbers, graphemes, `Bytes`, `Text`s
  and arrays of them are, and go by `<`. `sorted(by:)`, `sort(by:)`,
  `min(by:)` and `max(by:)` are of any.
- `min` and `max` are the first of the least or the greatest where more
  than one is, and `nil` if there are no elements. They are properties,
  as `first` is, and walk every element. With `by:` they are functions,
  `minBy` and `maxBy`, and `by` is what `sorted` takes: the oldest is
  `people.max(by: { $0.age < $1.age })`.
- `s.sorted(by: f)` is the function `sortedBy`, as `s.prefix(while: f)`
  is `prefixWhile`; `sorted` takes a `by` too, which is `{ $0 < $1 }`
  if left out. A closure after the call has no name, so
  `s.sorted { $0 > $1 }` is `sorted`, and asks the elements to be
  `Comparable`: of any others write `by:`. The same is so of `sort`.
- `joined` is of any sequence whose elements are
  [`Joinable`](#joinable), `Bytes`, `Text`s or arrays: an array of
  them, a set, a lazy sequence. It gives one of the same kind as the
  elements. Without a `sep` there is nothing between them:
  `["a", "b"].joined()` is `"ab"`. That is of `Bytes`, `Text`s, graphemes
  and arrays; of a type of your own, say what is between.
- `splitted` is of `Bytes` and of a `Text`, where `sep` is a piece of
  text, and of any other sequence whose elements are `Equatable`, where
  `sep` is one element and the pieces are arrays. There is always one
  more piece than there are separators, so some may be empty.
- Both are written once, for the trait, in an
  [extension with a bound](trait.md#extensions-with-bounds):
  `extend Sequence<Element:Equatable> { let .splitted ... }`. An array
  has the two of its own as well, which count along it in place of
  walking it, and are quicker.
- `joined` and `splitted` have no present tense: what they give is of
  another type than what they are asked of.

```typescript
let main() {
  let xs = [3, 1, 4, 1, 5]
  say("0: ", xs.sorted(by: { a, b in a < b }))
  say("1: ", xs.reversed())
  say("2: ", xs.every { $0 > 0 })
  say("3: ", xs.some { $0 > 4 })
  say("4: ", xs.splitted(separator: 1))
  var ys = [2, 7, 1]
  ys.sort(by: { a, b in a > b })
  say("5: ", ys)
  let words = "the cat sat".splitted(separator: " ")
  say("6: ", words.reversed().joined(separator: " "))
  say("7: ", [[1, 2], [3]].joined(separator: [0]))
  say("8: ", Text("héllo".toArray().sorted { $0 < $1 }))
  // Sorted by length, and the words of one length as they were.
  say("9: ", "to be or not to be".splitted(" ").sorted(by: { a, b in
    a.count < b.count
  }))
  say("10: ", (1 ... 7).splitted(separator: 4))
  say("11: ", ["b":, "a":, "b":].joined(separator: "+"))
  say("12: ", xs.sorted(), " ", xs.min, " ", xs.max)
  say("13: ", (1 ..< 5).sorted { $0 > $1 }, " ", "tsugi".max)
  var zs = [2.5, -1.0, 0.5]
  zs.sort()
  say("14: ", zs, " ", ["kiwi":, "fig":].min, " ", xs.filter { $0 > 5 }.max)
  let fruits = ["fig", "kiwi", "plum"]
  say("15: ", fruits.max(by: { $0.count < $1.count }))
}
```

```text
0: [1, 1, 3, 4, 5]
1: [5, 1, 4, 1, 3]
2: true
3: true
4: [[3], [4], [5]]
5: [7, 2, 1]
6: sat cat the
7: [1, 2, 0, 3]
8: hlloé
9: ["to", "be", "or", "to", "be", "not"]
10: [[1, 2, 3], [5, 6, 7]]
11: b+a
12: [1, 1, 3, 4, 5] some(1) some(5)
13: [4, 3, 2, 1] some("u")
14: [-1.0, 0.5, 2.5] some("fig") nil
15: some("kiwi")
```

### `Joinable`

```ts
trait Joinable {
  let .between(parts:[Self]):Self
}
```

`sep.between(parts)` is `parts` with `sep` between each two, which is
what `parts.joined(separator: sep)` gives. `Bytes`, `Text` and every
array are `Joinable`; a type of your own that is can be joined too.

## The trait and the iterator

```ts
struct Iterator<Element> { .step:():Element? }
trait Sequence<Element> { let .iterator():Iterator<Element> }
```

An `Iterator` is one walk. Each call of `next` hands out the element that
follows, and `nil` when none is left. A sequence gives a new iterator
each time it is asked, so two walks never disturb each other.

```typescript
let main() {
  let it = ["a", "b"].iterator()
  say("0: ", it.next())
  say("1: ", it.next())
  say("2: ", it.next())
  let again = [1, 2, 3].iterator()
  say("3: ", again.next())
  // What is left of a walk is a sequence too.
  say("4: ", again.map { $0 * 10 })
}
```

```text
0: some("a")
1: some("b")
2: nil
3: some(1)
4: [20, 30]
```

## The standard sequences

A [`Text`](Text.md) is one too, of its graphemes, and its
`codePoints` another, of `U32`.

| Type        | Its elements                                              |
| ----------- | --------------------------------------------------------- |
| `[T]`       | each `T`, from the first                                  |
| `[K:V]`     | each `(key:K, value:V)`, in the order the keys were set   |
| `[T:]`      | each `T`, in the order they were put in                   |
| [`Range<I>`](Range.md) | each integer, from the first                   |
| [`Stride<I>`](Range.md#a-step) | every `n`th integer of a range         |
| `Bytes`     | each [`Byte`](Bytes.md#byte)                              |
| [`Buffer<T>`](Buffer.md) | each `T`, from the first                     |
| `Iterator<T>` | what is left of the walk                                |
| [`JSON`](JSON.md#walking), [`SION`](SION.md#walking) | each `(key, value)` of an array or of an object |

```typescript
let main() {
  let stock = ["apples": 3, "pears": 0, "plums": 12]
  say("0: ", stock.filter { $0.value > 0 }.map { $0.key })
  say("1: ", stock.reduce(0) { sum, each in sum + each.value })
  say("2: ", [3:, 1:, 3:].map { $0 + 1 })
}
```

```text
0: ["apples", "plums"]
1: 15
2: [4, 2]
```

## Collection

```ts
trait Collection<Element>: Sequence<Element> {
  get .count:I64
  let .at(i:I64):Element?
}
```

A `Collection` is a sequence that can be looked into at any place: it says how
many elements it has, and `c.at(i)` is the one at place `i` without a walk to
it. The first is at 0 and the last at -1, as JavaScript's `at` has it, and
where there is none it is `nil`, not a trap.

```typescript
let middle<C:Collection<E>, E>(c:C):E? { c.at(c.count / 2) }

let main() {
  let stock = ["apples": 3, "pears": 0, "plums": 12]
  say("0: ", [10, 20, 30].at(1), " ", [10, 20, 30].at(-1), " ", [10].at(5))
  say("1: ", stock.at(0), " ", stock.last)
  say("2: ", middle([10, 20, 30]), " ", middle(stock), " ", middle(1 ... 9))
  say("3: ", (1 ... 1000000000000).at(-2))
}
```

```text
0: some(20) some(30) nil
1: some(("apples", 3)) some(("plums", 12))
2: some(20) some(("pears", 0)) some(5)
3: some(999999999999)
```

- An array, `Bytes`, a `Buffer`, a map, a set, a range, a stride of one and the
  `bits` of an integer are Collections. What `iterator()` and `lazy` give are
  not, as they are walks, nor is a `Text`, whose graphemes are of many lengths:
  its `s[n]` [walks to the place](Text.md#places-and-slices).
- The places of a map are those its keys were first set in, and its `m[k]` is
  still by the key. After keys have been [removed](Dict.md), `at` passes over
  the places they had, until the map next grows.
- Every Collection has all that a sequence has, and `last`, `isEmpty` and
  `picked` of its own that neither walk nor make an array.
- `c.indices` is its places, the range `0 ..< c.count`: `for i in xs.indices`
  counts through them.
- It can be searched for a place, as an array is: `c.indexOf(x)` and
  `c.lastIndexOf(x)` of `Equatable` elements, and `c.findIndex(f)`,
  `c.findLast(f)` and `c.findLastIndex(f)` of any, each `nil` if there is none.
  Of a range `indexOf` is worked out and not walked for:
  `(1 ... 1000000000000).indexOf(999999999999)` is `some(999999999998)`.
- A type of your own is one with a `count` and an `at`, and an extension for
  [`Sequence`](#a-sequence-of-your-own) as well, of the same `Element`. A
  Collection [refines](trait.md#refining-a-trait) it, and a function that
  takes any sequence takes a Collection.

```typescript
// The same few elements, over and over.
struct Ring<T> { .xs:[T], .count:I64 }

extend Ring<T>:Collection<T> {
  let .at(i:I64):T? {
    let n = if i < 0 { i + .count } else { i }
    if n < 0 || n >= .count { nil } else { .some(.xs[n % .xs.count]) }
  }
}

extend Ring<T>:Sequence<T> {
  let .iterator():Iterator<T> {
    let ring = self
    var i = [-1]
    Iterator({
      i[0] += 1
      ring.at(i[0])
    })
  }
}

let main() {
  let r = Ring(["a", "b", "c"], 5)
  say("0: ", r.last, " ", r.isEmpty, " ", r.toArray())
}
```

```text
0: some("b") false ["a", "b", "c", "a", "b"]
```

## A sequence of your own

A type is a sequence once it has `iterator`. An `Iterator` is made from a
function that hands out the next element each time it is called; what it
must remember between calls it keeps in something it can change, such as
a one-element array.

```typescript
struct Countdown { .from:I64 }

extend Countdown:Sequence<I64> {
  let .iterator():Iterator<I64> {
    var left = [.from]
    Iterator({
      if left[0] <= 0 { return nil }
      left[0] -= 1
      .some(left[0] + 1)
    })
  }
}

let main() {
  let c = Countdown(4)
  say("0: ", c.map { $0 * 2 })
  say("1: ", c.filter { $0 % 2 == 1 })
  say("2: ", c.reduce("") { $0 ++ $1.toText() })
  say("3: ", c.flatMap { n in Countdown(n) })
}
```

```text
0: [8, 6, 4, 2]
1: [3, 1]
2: 4321
3: [4, 3, 2, 1, 3, 2, 1, 2, 1, 1]
```

## `for`

`for` goes over any sequence. `break`, `continue` and the names of loops
work as in [any other loop](flowcontrol.md#for).

```typescript
struct Countdown { .from:I64 }

extend Countdown:Sequence<I64> {
  let .iterator():Iterator<I64> {
    var left = [.from]
    Iterator({
      if left[0] <= 0 { return nil }
      left[0] -= 1
      .some(left[0] + 1)
    })
  }
}

let main() {
  for n in Countdown(3) { say("0: ", n) }
  for (name, age) in ["ada": 36, "bob": 41] {
    say("1: ", name ++ " is " ++ age.toText())
  }
  for x in [2:, 7:, 2:] {
    if x == 2 { continue }
    say("2: ", x)
  }
}
```

```text
0: 3
0: 2
0: 1
1: ada is 36
1: bob is 41
2: 7
```

The loop asks for one iterator and takes what `next` hands out until it
is `nil`. Over an array or `Bytes` it counts along instead, which comes
to the same elements.

## Functions over any sequence

A bound says what the sequence holds, with a type or with another type
parameter.

```typescript
let total<S:Sequence<I64>>(s:S):I64 { s.reduce(0) { $0 + $1 } }

let count<E, S:Sequence<E>>(s:S):I64 { s.reduce(0) { n, x in n + 1 } }

let main() {
  say("0: ", total([1, 2, 3]))
  say("1: ", total([5:, 5:, 6:]))
  say("2: ", count(["a": 1, "b": 2]))
  say("3: ", count("a b c".splitted(" ")))
}
```

```text
0: 6
1: 11
2: 2
3: 3
```

`Sequence<I64>` is a type too, of [any of them](trait.md#with-parameters), and
so is `Collection<I64>`: an array can hold a range beside a set, and a function
take one without a type parameter.

```typescript
let total(xs:Sequence<I64>):I64 { xs.reduce(0, +) }

let kept:[Sequence<I64>] = [[1, 2], 1 ... 4, [5:, 6:]]
say("0: ", kept.map { total($0) }, " ", total([7, 8]))
let c:Collection<I64> = 3 ..< 9
say("1: ", c.count, " ", c.last)
```

```text
0: [3, 10, 11] 15
1: 6 some(8)
```

## `lazy`

`map` and `filter` build their whole array at once. After `.lazy` they do
not: they give another sequence, and call their function for an element
only when a walk comes to it.

```typescript
let main() {
  let xs = [1, 2, 3, 4, 5, 6]
  let squares = xs.lazy.map { n in
    print("<" ++ n.toText() ++ ">")
    n * n
  }
  say("nothing yet")
  for s in squares {
    if s > 5 { break }
    say(s)
  }
  say(squares.filter { $0 % 2 == 0 }.prefix(1).toArray())
}
```

```text
nothing yet
<1>1
<2>4
<3><1><2>[4]
```

| Function             | Result            | Is                                        |
| -------------------- | ----------------- | ----------------------------------------- |
| `l.map(f)`           | `Lazy<U>`         | what `f` makes of each element            |
| `l.filter(keep)`     | `Lazy<Element>`   | the elements `keep` says `true` to        |
| `l.prefix(n)`        | `Lazy<Element>`   | the first `n` elements                    |
| `l.prefix(while: keep)` | `Lazy<Element>` | the elements before the first `false`    |
| `l.chunks(size: n)`  | `Lazy<[Element]>` | the elements `n` at a time, and what is left |
| `l[n...]`            | `Lazy<Element>`   | every element but the first `n`           |
| `l[a ..< b]` `l.sliced(a, b)` | `Lazy<Element>` | the elements at those places       |
| `l.zip(other)`       | `Lazy<(Element, U)>` | each element with one of `other`       |
| `l.enumerated()`     | `Lazy<(offset:I64, element:Element)>` | each element with its place |
| `l.lazy`             | `Lazy<Element>`   | `l` itself                                |

- A `Lazy<Element>` is a `Sequence<Element>`: `for` walks it, and
  `reduce`, `flatMap` and `toArray` end the chain with a value.
  `toArray()` is how a lazy sequence becomes an array.
- `map`, `filter`, `prefix`, `zip` and the like have no past tense, as in
  Swift: they are the names those functions have everywhere, and never
  change a sequence.
- A slice of a lazy sequence is lazy, and traps only when an element is
  asked for that is not there. Its end cannot count from the end, which is
  not known: `l[1 ... -2]` traps.
- Laziness is what lets a chain begin with a sequence that has no end:

  ```typescript
  let main() {
    let naturals = sequence(first: 1) { $0 + 1 }
    let sevens = naturals.lazy.filter { $0 % 7 == 0 }.map { $0 * $0 }
    say(sevens.prefix(4).toArray())
  }
  ```

  ```text
  [49, 196, 441, 784]
  ```

  It has to end with a `prefix`, or in a loop that leaves: `toArray()` and
  `reduce` of `sevens` itself would never return.
- Nothing is kept. Each walk does the work again, and sees the array or
  the map as it then is; a function that prints, prints at every walk.
- Over an `Iterator`, such as `sequence` gives, there is one walk: what
  one has taken the next will not see.

## What a sequence does not have

- No lazy `flatMap` yet, and no `pop` of a sequence that is not an array.

The rules are stated in full in the
[reference](reference.md#sequences).
