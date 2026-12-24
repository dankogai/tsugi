# HashTrieDict and HashTrieSet

The module `hashTrie` has hash tries: maps and sets of `Hashable` keys whose
copies share what they have in common, after `TreeDictionary` and `TreeSet` of
Apple's [swift-collections](https://github.com/apple/swift-collections). They
are CHAMP tries, the Compressed Hash-Array Mapped Prefix-trees of Michael
Steindorfer and Jurgen Vinju.

```typescript
use { HashTrieDict, HashTrieSet } from './modules/hashTrie.tsugi'

var today = HashTrieDict<Text, I64>()
today["tea"] = 3
today.set("coffee", 5)
let yesterday = today
today["coffee"] = 6
today["water"] = 1
say("0: ", today.count, " ", today["coffee"], " ", today["milk"])
say("1: ", yesterday.count, " ", yesterday["coffee"], " ", yesterday["water"])
say("2: ", today.toDict() == ["tea": 3, "coffee": 6, "water": 1])
let s = HashTrieSet(elements: [1, 2, 3])
say("3: ", (s | HashTrieSet(elements: [3, 4])).count, " ", s.has(2))
```

```text
0: 3 some(6) nil
1: 2 some(5) nil
2: true
3: 4 true
```

A trie is a tree of nodes of 32 places. The hash of a key, five bits at a time,
says its place in each node on the way down: a key is in the first node where
no other key has its place, and keys that share a place go to a node below.

- No node is changed once it is made. A change makes the few nodes on the way
  to its key anew, and shares the rest. So a copy costs nothing, and two
  copies that are changed apart still share all they have in common, as
  `today` and `yesterday` above do.
- The shape is that of the keys alone, however they came in: a node keeps its
  entries apart from the nodes below it, and a key that is left alone in a
  node below is brought back up. So two tries of the same keys are alike, and
  hand them out in the same order.
- That order is the order of their hashes, which is no order to count on. Where
  an order is wanted, a [crit-bit tree](critBitTree.md) keeps one.
- Past the last level, when the 64 bits of the hash are used up, keys whose
  hashes are the same are kept in a list, and told apart by `==`.

## Making one

| Written                                 | Is                                         |
| --------------------------------------- | ------------------------------------------ |
| `HashTrieDict<K, V>()`                  | an empty map                               |
| `HashTrieDict(entries: m)`              | the entries of `m`: a `[K:V]`, or any sequence of `(key:K, value:V)` |
| `HashTrieSet<T>()`                      | an empty set                               |
| `HashTrieSet(elements: xs)`             | the elements of any sequence `xs`          |

The keys are what those of a [`[K:V]`](../documents/Dict.md#keys) are:
`Hashable`, and so `Equatable`.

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
| `t.keys()`           | the keys, a `HashTrieSet<K>`                              |
| `t.values()`         | the values, `[V]`                                         |
| `t <\| u`, `t \|> u` | both, with the value of `u` or of `t` for a key of both   |
| `t.merged(u, f)`, `t.merge(u, f)` | both, with `f(k, v, w)` for a key of both    |
| `t == u`             | whether they have the same keys with equal values         |
| `t.toDict()`         | the same entries in a `[K:V]`                             |

- `t[k] = v` is `t[k] = .some(v)`, as is any
  [assignment](../documents/Optional.md#where-one-is-wanted) of a `V` to a `V?`.
- A map is a [sequence](../documents/Sequence.md) of `(key:K, value:V)`, and
  `Textable` as a `[K:V]` is, `["a": 1]`; `Equatable` when its values are,
  and `Hashable` when they are that.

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
| `s.union(t)`, `s \| t`, `s + t` | the elements of either                         |
| `s.intersection(t)`, `s & t` | those of both                                     |
| `s.difference(t)`, `s - t` | those of `s` that `t` does not have                 |
| `s.symmetricDifference(t)`, `s ~ t` | those of one but not both                  |
| `s.isSubset(t)`      | whether `t` has every element of `s`                      |
| `s.toSet()`          | the same elements in a `[T:]`                             |

A set is a sequence of its elements, `Equatable`, `Hashable`, so a set may hold
sets, and `Textable`, `[1:, 2:]`.

## Copies

```typescript
use { HashTrieDict } from './modules/hashTrie.tsugi'

var t = HashTrieDict<I64, I64>()
for i in 0 ..< 1000 { t.set(i, i * i) }
var versions = [t]
for i in 0 ..< 3 {
  t.remove(i)
  t.set(1000 + i, 0)
  versions.push(t)
}
say("0: ", versions.map { $0.count }, " ", versions.map { $0.has(0) })
say("1: ", versions[0][1001], " ", versions[3][1001])
```

```text
0: [1000, 1000, 1000, 1000] [true, false, false, false]
1: nil some(0)
```

Each of `versions` is a map of its own, and all four share nearly every node.

## How long it takes

Of a map of `n` keys:

| Of                       | Takes                                                    |
| ------------------------ | -------------------------------------------------------- |
| `t[k]`, `has`            | a hash of `k`, about log₃₂ `n` steps, and one `==`        |
| `set`, `remove`          | the same, and that many small nodes made anew            |
| a copy                   | nothing                                                  |
| `count`                  | 1                                                        |

A `[K:V]` finds a key faster, in one step. A trie is for many copies of a map
that change a little each: the versions of a state, an undo, what was before.
