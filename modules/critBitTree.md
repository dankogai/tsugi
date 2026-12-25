# CBTDict, CBTSet, CBADict and CBASet

The module `critBitTree` has crit-bit trees: maps and sets that keep their keys
in order, after Dan Kogai's
[swift-critbittree](https://github.com/dankogai/swift-critbittree). A key is
found by its bits, a few steps down a binary tree, and compared once.

```typescript
use { CBTDict, CBTSet } from './modules/critBitTree.tsugi'

var stock = CBTDict<Text, I64>()
stock["pears"] = 0
stock["apples"] = 3
stock.set("apricots", 12)
say("0: ", stock, " ", stock.count)
say("1: ", stock["apples"], " ", stock["figs"], " ", stock.has("pears"))
say("2: ", stock.withPrefix("ap"), " ", stock.first, " ", stock.last)
let before = stock
stock["pears"] = nil
say("3: ", stock, " ", before)
say("4: ", CBTSet(elements: [3, -1, 300, 0]), " ", CBTSet(elements: [0.5, -2.0]))
```

```text
0: ["apples": 3, "apricots": 12, "pears": 0] 3
1: some(3) nil true
2: ["apples": 3, "apricots": 12] some(("apples", 3)) some(("pears", 0))
3: ["apples": 3, "apricots": 12] ["apples": 3, "apricots": 12, "pears": 0]
4: [-1:, 0:, 3:, 300:] [-2.0:, 0.5:]
```

There are two of each, as there are in Swift:

| Type                | Is                                                         |
| ------------------- | ---------------------------------------------------------- |
| `CBTDict<K, V>`     | a map, a tree of nodes                                     |
| `CBTSet<T>`         | a set, the same                                            |
| `CBADict<K, V>`     | a map, the same tree in arrays                             |
| `CBASet<T>`         | a set, the same                                            |

- The nodes of a `CBTDict` are never changed once they are made. A change
  makes the nodes from the root to its key anew, and shares the rest. So a copy
  costs nothing, and two copies that are changed apart still share what they
  have in common. `withPrefix` shares the nodes it gives.
- A `CBADict` keeps its keys and values in arrays, in the order they came in,
  with the branches beside them. It puts keys in and looks them up faster, as
  it has fewer, larger pieces to follow; but a copy that is changed copies the
  arrays whole, as an array is copied, and its keys remember the order they
  came in, `insertionOrder()`.
- A `CBADict` walks its keys slower than a `CBTDict` where they came in out of
  order, as the walk then goes from place to place all over its arrays. Where
  each came in after all those before it, as from another map, a walk reads
  the arrays straight through.

## Making one

| Written                                 | Is                                         |
| --------------------------------------- | ------------------------------------------ |
| `CBTDict<K, V>()`, `CBADict<K, V>()`     | an empty map                               |
| `CBTDict(entries: m)`                   | the entries of `m`: a `[K:V]`, or any sequence of `(key:K, value:V)` |
| `CBTSet<T>()`, `CBASet<T>()`             | an empty set                               |
| `CBTSet(elements: xs)`                  | the elements of any sequence `xs`          |

## Keys

A key is a `CritBitKey`. Its bits are its order: the keys are kept, and handed
out, the least first.

| Key                        | Its order                                          |
| -------------------------- | -------------------------------------------------- |
| `I64` and the other integers | that of the numbers                              |
| `F64` and `F32`            | IEEE 754's total order: `-inf` ... `-0.0`, `+0.0` ... `inf`, and every NaN last |
| `Bool`                     | `false`, then `true`                               |
| `Bytes`                    | by byte, and a key before those that go on from it: `'a'`, `'a\0'`, `'ab'`, `'b'` |
| `Text`                     | that of its UTF-8, which is that of the code points |

- Two keys are one when no bit of them differs. So `0.0` and `-0.0` are two
  keys; and every NaN has the same bits, the greatest, whatever its sign and
  payload, so it is one key, as in a
  [`[K:V]`](../documents/Dict.md#float-keys). The sign of a NaN that is worked
  out, as `0.0 / 0.0` is, is the machine's, and would put it first on one and
  last on another.
- A type of your own is a key when it says what its bits are:

```ts
trait CritBitKey: Equatable {
  // How many bits it has; past them every bit is 0.
  get .critBitCount:I64
  // The bit at the place `at`, from 0, the most significant first.
  let .critBit(at:I64):Bool
  // The first place where its bits and those of `b` differ, or `nil`.
  let .firstDifferingBit(b:Self):I64?
}
```

```typescript
use { CBTSet, CritBitKey } from './modules/critBitTree.tsugi'

// A day of the year, in the order of the calendar.
struct Day { .month:I64, .day:I64 }

extend Day {
  get .bits:I64 { .month * 32 + .day }
}

extend Day:CritBitKey {
  get .critBitCount:I64 { 64 }
  let .critBit(at:I64):Bool { .bits.critBit(at) }
  let .firstDifferingBit(b:Day):I64? { .bits.firstDifferingBit(b.bits) }
}

let days = CBTSet(elements: [Day(12, 25), Day(1, 1), Day(7, 4)])
say("0: ", days.map { `${$0.month}/${$0.day}` })
```

```text
0: ["1/1", "7/4", "12/25"]
```

## What a map has

| Written              | Is                                                        |
| -------------------- | --------------------------------------------------------- |
| `t[k]`               | `V?`: `.some(v)` if the key is there, else `nil`          |
| `t[k] = v`           | sets the value of `k`, adding the key if it is new        |
| `t[k] = nil`         | takes the key out                                         |
| `t.set(k, v)`        | sets it too                                               |
| `t.remove(k)`        | takes it out, if it is there                              |
| `t.removed(k)`       | a new one without it                                      |
| `t.pick()`           | takes out an entry at random, and gives it: `(key:K, value:V)?` |
| `t.has(k)`           | whether the key is there                                  |
| `t.count`, `t.isEmpty` | how many keys, and whether none                         |
| `t.first`, `t.last`  | the entry of the least key and of the greatest, `(key:K, value:V)?` |
| `t.withPrefix(p)`    | the entries whose keys begin with `p`: `t.withPrefix("ap")` |
| `t.keys()`           | the keys, a set of the same kind                          |
| `t.values()`         | the values, `[V]`, in the order of the keys               |
| `t <\| u`, `t \|> u` | both, with the value of `u` or of `t` for a key of both   |
| `t.merged(u, f)`, `t.merge(u, f)` | both, with `f(k, v, w)` for a key of both    |
| `t == u`             | whether they have the same keys with equal values         |
| `t.toDict()`         | the same entries in a `[K:V]`, in the order of the keys   |
| `t.insertionOrder()` | of a `CBADict`, the entries in the order their keys came in |

- `t[k] = v` is `t[k] = .some(v)`, as is any
  [assignment](../documents/Optional.md#where-one-is-wanted) of a `V` to a `V?`.
- A map is a [sequence](../documents/Sequence.md) of `(key:K, value:V)`, in
  the order of the keys: it goes in a `for`, and has `map`, `filter` and the
  rest.
- It is `Textable` as a `[K:V]` is, `["a": 1]`, and `Equatable` when its
  values are.

## What a set has

| Written              | Is                                                        |
| -------------------- | --------------------------------------------------------- |
| `s.has(x)`           | whether `x` is an element                                 |
| `s.push(x)`, `s.insert(x)` | puts `x` in, if it is not there                     |
| `s.pushed(x)`, `s.inserted(x)` | a new one with `x` in it                        |
| `s.remove(x)`        | takes `x` out, if it is there                             |
| `s.removed(x)`       | a new one without it                                      |
| `s.pick()`           | takes out an element at random, and gives it: `T?`        |
| `s.count`, `s.isEmpty` | how many, and whether none                              |
| `s.first`, `s.last`  | the least and the greatest, `T?`                          |
| `s.withPrefix(p)`    | the elements that begin with `p`                          |
| `s.union(t)`, `s \| t`, `s + t` | the elements of either                         |
| `s.intersection(t)`, `s & t` | those of both                                     |
| `s.difference(t)`, `s - t` | those of `s` that `t` does not have                 |
| `s.symmetricDifference(t)`, `s ~ t` | those of one but not both                  |
| `s.isSubset(t)`      | whether `t` has every element of `s`                      |
| `s.toSet()`          | the same elements in a `[T:]`, in their order             |
| `s.insertionOrder()` | of a `CBASet`, the elements in the order they came in     |

A set is a sequence of its elements, in order; `Equatable`, `Hashable` when its
elements are, and `Textable`, `[1:, 2:]`.

## In arrays

```typescript
use { CBADict, CBASet } from './modules/critBitTree.tsugi'

var t = CBADict<Text, I64>()
t["pears"] = 0
t["apples"] = 3
t["figs"] = 5
t.remove("pears")
t["pears"] = 1
say("0: ", t)
say("1: ", t.insertionOrder().map { $0.key })
let s = CBASet(elements: [5, 1, 3])
say("2: ", s, " ", s.insertionOrder())
```

```text
0: ["apples": 3, "figs": 5, "pears": 1]
1: ["apples", "figs", "pears"]
2: [1:, 3:, 5:] [5, 1, 3]
```

- Its keys are in slots, in the order they came in. A key that is set again
  keeps its slot; one that is taken out leaves its slot empty, and its branch
  unused.
- When the empty slots outnumber the keys, the arrays are made anew of the keys
  that are left, in their order, so they never hold more than twice as many as
  there are keys.

## How long it takes

Of a map of `n` keys of `b` bits:

| Of                              | `CBTDict`             | `CBADict`               |
| ------------------------------- | --------------------- | ----------------------- |
| `t[k]`, `has`                   | under `b` steps, and one comparison | the same  |
| `set`, `remove`                 | the same, and that many nodes made anew | the same, the arrays copied first if another holds them |
| a copy                          | nothing               | nothing, until either changes |
| `withPrefix`                    | the length of the prefix | that, and the entries it gives |
| `count`                         | 1                     | 1                       |

A key is compared with the one its bits lead to, and so once: a long `Text` key
is read once, not at every step, as it is in a tree that compares keys.
