# LinkedList

The module `linkedlist` has `LinkedList<T>`, a linked list that works as a
[`[T]`](../documents/Array.md) does: a value, with the same functions, whose
copies change apart. One is put before the first element, or the first taken
out, as quickly however long the list is, and a copy costs nothing.

```typescript
use { LinkedList } from './modules/linkedlist.tsugi'

var xs = LinkedList(elements: [2, 3])
xs.unshift(1)
let ys = xs
xs.push(4, 5)
say("0: ", xs, " ", ys)
say("1: ", xs.shift(), " ", xs.pop(), " ", xs, " ", xs.count)
xs[0] = 20
say("2: ", xs[0], " ", xs[-1], " ", xs.at(9), " ", ys)
say("3: ", xs.map { $0 * 2 }, " ", xs.sorted(), " ", xs == ys)
for x in ys { say("4: ", x) }
```

```text
0: [1, 2, 3, 4, 5] [1, 2, 3]
1: 1 5 [2, 3, 4] 3
2: 20 4 nil [1, 2, 3]
3: [40, 6, 8] [3, 4, 20] false
4: 1
4: 2
4: 3
```

## Making one

| Written                     | Is                                                 |
| --------------------------- | -------------------------------------------------- |
| `LinkedList<T>()`           | an empty list                                      |
| `LinkedList(elements: xs)`  | the elements of any sequence `xs`: a `[T]`, a range, another list |

`xs.toArray()` is a `[T]` of the same elements, and `[...xs]` one too.

## What a list has

| Written                               | Does                                     |
| ------------------------------------- | ---------------------------------------- |
| `xs.count` `xs.isEmpty`               | how many there are, and whether none     |
| `xs.first` `xs.last`                  | `T?`: the first and the last, or `nil`   |
| `xs[i]` `xs[-i]` `xs[i] = x`          | the element at `i`, or `i` from the end  |
| `xs.at(i)`                            | `T?`: the same, or `nil` if there is none |
| `xs[a ..< b]` `xs.sliced(a, b)`       | those at the places, a list              |
| `xs[a ..< b] = ys`                    | puts a list, of any length, in their place |
| `xs ++ ys` `xs ++= ys`                | a list of both, one after the other      |
| `xs.push(x...)` `xs.pop()`            | puts elements at the end, and takes the last out |
| `xs.unshift(x...)` `xs.shift()`       | puts them before the first, and takes the first out |
| `xs.splice(i, n, x...)`               | takes `n` out from `i`, and puts others there |
| `xs.slice(a, b)` `xs.reverse()` `xs.sort()` `xs.sort(by: f)` `xs.shuffle()` | changes it as it does a `[T]` |
| `pushed` `unshifted` `spliced` `reversed` `sorted` `shuffled` | the same as a new list |
| `xs.picked()` `xs.pick()`             | `T?`: one chosen at random, and takes it out |
| `xs.find(f)` `xs.findIndex(f)` `xs.findLast(f)` `xs.findLastIndex(f)` | the first or the last that `f` is true of, and its place |
| `xs.indexOf(x)` `xs.lastIndexOf(x)` `xs.includes(x)` | where one equal to `x` is, and whether |

- It is a [sequence](../documents/Sequence.md), and has what they all have.
  `map`, `filter`, `prefix` and the like give a `[T]`, as they do of any.
- It is no [`Collection`](../documents/Sequence.md#collection), which gives the
  element at any place without a walk to it.
- It is `Equatable`, `Comparable`, `Hashable` and `Textable` where `T` is, and
  reads as a `[T]` does.
- `xs ++ ys` makes no cell anew where nothing comes after the last of `xs`
  yet, and otherwise those of `xs` alone.
- A place that is not there ends the program, as `die` does, where `xs[i]` of a
  `[T]` [traps](../documents/Array.md).

## The cells

```ts
export struct LinkedCell<T> { .element:T, .next:Self^? = nil }

export struct LinkedList<T> {
  .head:LinkedCell<T>^? = nil,
  .tail:LinkedCell<T>^? = nil,
  .count:I64 = 0,
}
```

A cell is no `recursive struct`: its `.next` is a [link](../documents/Link.md),
and holds no cell.

Lists share their cells. What lets them is that the element of a cell is never
changed, and its `.next` set once at most, so that from any cell on the way is
the same for good.

- `var ys = xs` shares them all, `xs[a ..< b]` those of the slice, and
  `ys.unshift(x)` makes one cell, before those of both.
- `ys.push(x)` sets the `.next` of the last cell, and `xs`, which is `count`
  cells and no more, does not see it. If the last cell has another after it by
  then, `ys` makes cells of its own first. So the first of two copies to be
  pushed to takes one step, and the second as many as it is long.
- `xs[i] = x`, `xs[a ..< b] = ys` and `xs.splice(i, n)` make the cells before
  the place anew, and share those after it.
- So whoever goes from cell to cell by hand goes `count` cells and not until
  `.next` is `nil`, and changes none of them: that would change every list that
  shares it.

## How long it takes

Of a list of `n` elements:

| Of                                          | Takes                          |
| ------------------------------------------- | ------------------------------ |
| `count`, `first`, `last`, a copy            | 1                              |
| `unshift(x)`, `shift()`                     | 1                              |
| `push(x)`                                   | 1, or `n` if another list goes on from the last cell |
| `xs[i]`, `xs[i] = x`, `splice(i, 1, x)`     | `i`                            |
| `pop()`                                     | `n`, to find the last but one; and so does the `push` after it |

[The benchmark](../benchmark/arrayvslinkedlist.md) has the times. A `[T]` is
walked 6 to 10 times as fast, finds any place at once, and takes a small part of
the memory. A list is for elements that come and go at the front, a stack or a
queue, and for many versions of one that differ there.
