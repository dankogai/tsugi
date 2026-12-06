# Sequence

A `Sequence<Element>` is anything whose elements can be walked over, one
after another. Arrays, maps and sets are sequences, and so is any type of
your own that says how.

```tsugi
let main() {
  let xs = [1, 2, 3, 4]
  say(xs.map { $0 * $0 })
  say(xs.filter { $0 % 2 == 0 })
  say(xs.reduce(0) { $0 + $1 })
  say(xs.flatMap { [$0, $0 * 10] })
  say(xs.filter { $0 > 1 }.map { $0.text() }.reduce('') { $0 ++ $1 })
}
```

```text
[1, 4, 9, 16]
[2, 4]
10
[1, 10, 2, 20, 3, 30, 4, 40]
234
```

## What every sequence has

| Function             | Result        | Is                                             |
| -------------------- | ------------- | ---------------------------------------------- |
| `s.map(f)`           | `[U]`         | what `f` makes of each element, in order       |
| `s.filter(keep)`     | `[Element]`   | the elements `keep` says `true` to, in order   |
| `s.reduce(start, f)` | `A`           | `f(f(f(start, a), b), c)` for `a`, `b`, `c`    |
| `s.flatMap(f)`       | `[U]`         | the elements of every sequence `f` makes       |
| `s.iterator()`       | `Iterator<Element>` | a new walk over the elements             |

- The first four always give an array, or for `reduce` whatever `start`
  is, never a map or a set.
- `f` in `flatMap` may make any sequence: an array, a set, another
  sequence of your own.
- They are written once, for the trait, in an
  [extension of it](trait.md#extending-a-trait): a type only has to give
  `iterator`.

## The trait and the iterator

```
struct Iterator<Element> { .step:():Element? }
trait Sequence<Element> { let .iterator():Iterator<Element> }
```

An `Iterator` is one walk. Each call of `next` hands out the element that
follows, and `nil` when none is left. A sequence gives a new iterator
each time it is asked, so two walks never disturb each other.

```tsugi
let main() {
  let it = ['a', 'b'].iterator()
  say(it.next())
  say(it.next())
  say(it.next())
  let again = [1, 2, 3].iterator()
  say(again.next())
  // What is left of a walk is a sequence too.
  say(again.map { $0 * 10 })
}
```

```text
some(a)
some(b)
nil
some(1)
[20, 30]
```

## The standard sequences

| Type        | Its elements                                              |
| ----------- | --------------------------------------------------------- |
| `[T]`       | each `T`, from the first                                  |
| `[K:V]`     | each `(key:K, value:V)`, in the order the keys were set   |
| `Set<T>`    | each `T`, in the order they were put in                   |
| `Bytes`     | each [`Byte`](Bytes.md#byte)                              |
| `Iterator<T>` | what is left of the walk                                |

```tsugi
let main() {
  let stock = ['apples': 3, 'pears': 0, 'plums': 12]
  say(stock.filter { $0.value > 0 }.map { $0.key })
  say(stock.reduce(0) { sum, each in sum + each.value })
  say(Set([3, 1, 3]).map { $0 + 1 })
}
```

```text
[apples, plums]
15
[4, 2]
```

## A sequence of your own

A type is a sequence once it has `iterator`. An `Iterator` is made from a
function that hands out the next element each time it is called; what it
must remember between calls it keeps in something it can change, such as
a one-element array.

```tsugi
struct Countdown { .from:I64 }

extend Countdown:Sequence<I64> {
  let .iterator():Iterator<I64> {
    let left = [.from]
    Iterator({
      if left[0] <= 0 { return nil }
      left[0] -= 1
      .some(left[0] + 1)
    })
  }
}

let main() {
  let c = Countdown(4)
  say(c.map { $0 * 2 })
  say(c.filter { $0 % 2 == 1 })
  say(c.reduce('') { $0 ++ $1.text() })
  say(c.flatMap { n in Countdown(n) })
}
```

```text
[8, 6, 4, 2]
[3, 1]
4321
[4, 3, 2, 1, 3, 2, 1, 2, 1, 1]
```

## `for`

`for` goes over any sequence. `break`, `continue` and the names of loops
work as in any other loop.

```tsugi
struct Countdown { .from:I64 }

extend Countdown:Sequence<I64> {
  let .iterator():Iterator<I64> {
    let left = [.from]
    Iterator({
      if left[0] <= 0 { return nil }
      left[0] -= 1
      .some(left[0] + 1)
    })
  }
}

let main() {
  for n in Countdown(3) { say(n) }
  for (name, age) in ['ada': 36, 'bob': 41] {
    say(name ++ ' is ' ++ age.text())
  }
  for x in Set([2, 7, 2]) {
    if x == 2 { continue }
    say(x)
  }
}
```

```text
3
2
1
ada is 36
bob is 41
7
```

The loop asks for one iterator and takes what `next` hands out until it
is `nil`. Over an array or `Bytes` it counts along instead, which comes
to the same elements.

## Functions over any sequence

A bound says what the sequence holds, with a type or with another type
parameter.

```tsugi
let total<S:Sequence<I64>>(s:S):I64 { s.reduce(0) { $0 + $1 } }

let count<E, S:Sequence<E>>(s:S):I64 { s.reduce(0) { n, x in n + 1 } }

let main() {
  say(total([1, 2, 3]))
  say(total(Set([5, 5, 6])))
  say(count(['a': 1, 'b': 2]))
  say(count('a b c'.split(' ')))
}
```

```text
6
11
2
3
```

## What a sequence does not have

- `map` and the others are not lazy: they build their whole array at
  once. A sequence itself may be: one made by
  [`sequence(first:next:)` or `sequence(state:next:)`](Toplevel.md#sequence)
  works out each element as it is asked for.
- No `prefix` or `first`: to take the beginning of a sequence without an
  end, walk it with `for` and `break`.

The rules are stated in full in the
[reference](reference.md#sequences).
