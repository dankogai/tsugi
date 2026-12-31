# Dict

`[K:V]`, or `Dict<K, V>`, holds keys of type `K`, each with a value of
type `V`.

`Map<K, V>`, `Dictionary<K, V>` and `Hash<K, V>` are other names of the
same type: `Map` was its name until 0.3.1, and the others are for those
who know it by Swift's name or by Perl's and Ruby's. `Dict` is its name,
and the one the compiler writes; `Map` would be read beside `.map()`,
which every sequence has, as `Dict` is not. JavaScript's `Object` is not
one: an object is more than a dictionary.

```typescript
let main() {
  var d:Dictionary<Text, I64> = ["ada": 36]
  let h:Hash<Text, I64> = d
  let m:Map<Text, I64> = d
  d["bob"] = 41
  say("0: ", d, " ", h, " ", m)
  say("1: ", Hash<Text, I64>.name)
}
```

```text
0: ["ada": 36, "bob": 41] ["ada": 36] ["ada": 36]
1: [Text:Int64]
```

```typescript
let main() {
  var ages = ["ada": 36, "bob": 41]
  ages["cy"] = 29
  ages["ada"] = 37
  say("0: ", ages)
  say("1: ", ages.count)
  say("2: ", ages["bob"])
  say("3: ", ages["dee"])
  say("4: ", ages["dee"] ?? 0)
  if let age = ages["cy"] { say("5: ", "cy is " ++ age.toText()) }
  say("6: ", ages.has("ada"))
  ages.remove("bob")
  say("7: ", ages.has("bob"), " ", ages.removed("ada"))
  say("8: ", ages.keys())
  say("9: ", ages.values())
  let empty:[I64:Bool] = [:]
  say("10: ", empty.count)
}
```

```text
0: ["ada": 37, "bob": 41, "cy": 29]
1: 3
2: some(41)
3: nil
4: 0
5: cy is 29
6: true
7: false ["cy": 29]
8: ["ada":, "cy":]
9: [37, 29]
10: 0
```

| Written        | Type     | Does                                                    |
| -------------- | -------- | ------------------------------------------------------- |
| `[k: v, k: v]` | `[K:V]` | a new map; a key written twice keeps its last value     |
| `[...m, k: v]` | `[K:V]` | a new map of the entries of `m` and of `k: v`           |
| `Dict(...ps)`  | `[K:V]` | a new map of the pairs `ps`, each a `(K, V)`; also `Dict((k, v), (k, v))` |
| `[:]`          | `[K:V]` | a new empty map; the context must say which `K` and `V` |
| `m[k]`         | `V?`     | `.some(v)` if `m` has the key `k`, else `nil`           |
| `m[k] = v`     |          | sets the value of `k`, adding the key if it is new      |
| `m[k] = o`     |          | of a `V?`: sets the value if there is one, and takes the key out if not |
| `m[k] ??= v`   |          | adds the key with the value `v`, if it is not there     |
| `m.count`      | `Int64`  | the number of keys                                      |
| `m.has(k)`     | `Bool`   | whether `m` has the key                                 |
| `m.remove(k)`  |          | takes the key out, if it is there                       |
| `m.removed(k)` | `[K:V]`  | a new map without the key                               |
| `m.pick()`     | `(key:K, value:V)?` | takes an entry out, chosen at random, and gives it |
| `m <\| n`     | `[K:V]` | [both](#merging), with the value of `n` for a key of both |
| `m \|> n`     | `[K:V]` | both, with the value of `m` for a key of both           |
| `m.merged(n, f)` | `[K:V]` | both, with `f(k, v, w)` for a key of both             |
| `m.merge(n, f)` |        | the same, changing `m`                                  |
| `m.mapValues(f)` | `[K:U]` | the same keys, each with `f(v)` for its value `v`     |
| `m == n`       | `Bool`   | whether they have the same keys with equal values       |
| `m.keys()`     | `[K:]`   | a new [set](Set.md) of the keys, in their order         |
| `m.values()`   | `[V]`    | a new array of the values, in the order of their keys   |

- `m[k]` is an [optional](Optional.md), since the key may not be there.
  `??` gives a value to use instead, `if let` runs only when it is, `m[k]?.f()`
  asks for more of it, and `m[k]!` is for a key that is sure to be there.
  Both change it in the map: `m[k]!.push(x)`, `m[k]! += 1`.
- `m[k] = nil` is `m.remove(k)`, and `m[k] = n[k]` leaves `m` without the key if
  `n` is. Where `nil` is a value of the map, as in a `[K:I64?]`, it is one
  here too, and the key stays: `m.remove(k)` takes that out.
- Keys are kept in the order they were first set. Setting the value of a
  key that is there does not move it; removing it and setting it again
  does.
- A map is a **value**, like an array: binding it to another name gives
  a copy, made when one of them is changed, and `m[k] = v` changes the
  map of `m` alone.
- `...m` in a map is every entry of `m`, where it stands: in
  `[...defaults, ...given]` a key of both has the value of `given`. Two maps
  in brackets alone, `[...a, ...b]`, are a map too. In an array, or as the
  arguments of a call, the pairs of a map are `...m.toArray()`.
- `Dict(...ps)` makes a map of any sequence of pairs: an array of them, two
  sequences that are [`zip`ped](Sequence.md), what a `map` gives, or the
  `filter` of another map. Of a key that comes twice it keeps the last value.
  `Dict(ps)`, without the `...`, is an error, as `Set(xs)` is.

```typescript
let main() {
  let names = ["ada", "bob", "cy"]
  let ages = Dict(...names.zip([36, 41, 29]))
  say("0: ", ages)
  say("1: ", Dict(...ages.filter { $0.value > 30 }))
  say("2: ", Dict(...ages.map { ((k, v)) in (v, k) }))
  say("3: ", Dict((1, "one"), (2, "two"))[2])
}
```

```text
0: ["ada": 36, "bob": 41, "cy": 29]
1: ["ada": 36, "bob": 41]
2: [36: "ada", 41: "bob", 29: "cy"]
3: some("two")
```

- A map whose values are left out, `["ada":, "bob":]`, is a [set](Set.md).
- `[K:V]` is `Textable` when `K` and `V` are, as `[k: v, k: v]`,
  `Equatable` when `V` is, and `Hashable`, so a key itself, when `V` is.
  The order of the keys makes no difference to `==` or to the hash.

## Merging

`m <| n` is a new map of the entries of both. Where a key is in both, the
arrow comes from the map whose value it is: `<|` takes that of the right
one, and `|>` that of the left.

```typescript
let main() {
  let defaults = ["host": "localhost", "port": "80"]
  let given = ["port": "8080", "user": "ada"]
  say("0: ", defaults <| given)
  say("1: ", given |> defaults)
  var options = given
  options |>= ["user": "nobody", "log": "off"]
  say("2: ", options)
  let monday = ["tea": 3, "coffee": 5]
  let tuesday = ["coffee": 2, "water": 1]
  say("3: ", monday.merged(tuesday) { key, a, b in a + b })
  var week = monday
  week.merge(tuesday) { key, a, b in a + b }
  week.merge(["tea": 0])
  say("4: ", week)
  say("5: ", monday)
  say("6: ", defaults <| given == given |> defaults)
}
```

```text
0: ["host": "localhost", "port": "8080", "user": "ada"]
1: ["port": "8080", "user": "ada", "host": "localhost"]
2: ["port": "8080", "user": "ada", "log": "off"]
3: ["tea": 3, "coffee": 7, "water": 1]
4: ["tea": 0, "coffee": 7, "water": 1]
5: ["tea": 3, "coffee": 5]
6: true
```

- The keys of the left map come first, where they were, and then those that
  only the right one has. So `m <| n` is `[...m, ...n]`, and `m |>= n` adds
  what is missing in `m` and moves nothing.
- Neither map is changed. `m <|= n` is `m = m <| n`, and `m |>= n` is
  `m = m |> n`.
- `merged` and `merge` ask their function only of a key that both maps have:
  of the key, the value of `m` and that of `n`. It may be left out, or
  named, `resolver:`. Without it they are `<|` and `<|=`.
- `merge` changes the map where it is, where `<|=` makes a new one: it is the
  one for adding little to a large map, again and again.
- The operators bind as `++` does, and group to the left:
  `defaults <| file <| arguments`.
- There is no `|` of two maps, which reads as though the sides were alike, as
  those of a [set](Set.md) are.
- A type of your own may have `<|` and `|>` too, as
  [an operator's function](operators.md#your-own-operators).

## Loops

A `for` goes over a map's keys with their values, in the order the keys
were first set. Each is a tuple, `(key:K, value:V)`, which the loop can
take apart.

```typescript
let main() {
  let stock = ["apples": 3, "pears": 0, "plums": 12]
  for (name, n) in stock {
    if n > 0 { say("0: ", name ++ ": " ++ n.toText()) }
  }
  for each in stock { say("1: ", each.key) }
  var total = 0
  for n in stock.values() { total += n }
  say("2: ", total)
}
```

```text
0: apples: 3
0: plums: 12
1: apples
1: pears
1: plums
2: 15
```

`m.keys()` is a new [set](Set.md), and `m.values()` a new array, so the
map can be changed inside a loop over one of them. The keys are a set as
the keys of a map are: each is there once. `m.keys().toArray()` is them as an
array.

## A sequence

A map is a [sequence](Sequence.md) of its keys with their values, each a
tuple `(key:K, value:V)`, so it has `map`, `filter`, `reduce` and
`flatMap`. They give arrays; `m.mapValues(f)` gives a map, of the same keys in
the same order, where `f` is given each value alone. It is a [`Collection`](Sequence.md#collection)
too: `m.at(0)` is the first of them, by its place and not by a key, and
`m.last` the last.

`m.first` is the entry whose key was set first, found at once however many were
removed before it. So a map is a queue whose entries can be found by key as
well: `if m.count > 1000 { m.remove(m.first!.key) }` drops the oldest, and
`m.remove(k)` before `m[k] = v` makes `k` the newest. `m.keys()` makes a set, so
`m.first?.key` is a better way to the first key than `m.keys().first`.

```typescript
let main() {
  let stock = ["apples": 3, "pears": 0, "plums": 12]
  say("0: ", stock.map { $0.key ++ ": " ++ $0.value.toText() })
  say("1: ", stock.filter { $0.value > 0 }.map { $0.key })
  say("2: ", stock.reduce(0) { sum, each in sum + each.value })
  say("3: ", stock.mapValues { $0 * 2 })
}
```

```text
0: ["apples: 3", "pears: 0", "plums: 12"]
1: ["apples", "plums"]
2: 15
3: ["apples": 6, "pears": 0, "plums": 24]
```

## Counting things

```typescript
let main() {
  var counts:[Text:I64] = [:]
  for word in "the cat and the hat and the bat".splitted(" ") {
    counts[word] = (counts[word] ?? 0) + 1
  }
  say(counts)
}
```

```text
["the": 3, "cat": 1, "and": 2, "hat": 1, "bat": 1]
```

## Keys

A key type must implement the standard trait `Hashable`, which refines
`Equatable`:

```ts
trait Hashable: Equatable { get .hashValue:I64 }
```

`Int64`, `Bool`, `Text` and `Bytes` do, `[T]`, a [set](Set.md#sets-of-sets),
`[T:]`, an optional and a range when `T` does, a map when its values do,
a `Result` and a tuple when all their members do, `JSON`, `SION`, and the
floats, as [below](#float-keys). A type of your own can, by giving itself
the [property](reference.md#properties) `hashValue`:

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Equatable {
  let .equals(b:Point):Bool { .x == b.x && .y == b.y }
}

extend Point:Hashable {
  get .hashValue:I64 { .x * 31 + .y }
}

let main() {
  var names = [Point(0, 0): "origin"]
  names[Point(1, 0)] = "east"
  say("0: ", names[Point(0, 0)])
  say("1: ", names[Point(5, 5)])
  let grid = [(0, 0): "origin", (1, 0): "east"]
  say("2: ", grid[(1, 0)])
}
```

```text
0: some("origin")
1: nil
2: some("east")
```

- Equal keys must have equal hashes. A hash says nothing without `==`,
  so a type is made `Hashable` only once it is `Equatable`: an
  `extend Point:Hashable` alone is an error.
- `Hashable` is a type too, and a `[Hashable:Text]` has keys of many types: see
  [trait.md](trait.md#equal-and-as-a-key).
- So `K:Hashable` is all a generic function asks of a key, and it has
  `==` with it:

```typescript
let tally<K:Hashable>(xs:[K]):[K:I64] {
  var counts:[K:I64] = [:]
  for x in xs { counts[x] = (counts[x] ?? 0) + 1 }
  counts
}

let main() {
  say("0: ", tally(["a", "b", "a"]))
  say("1: ", tally([(1, 2), (1, 2), (2, 1)]))
}
```

```text
0: ["a": 2, "b": 1]
1: [(1, 2): 2, (2, 1): 1]
```

- A key that is itself mutable, such as an array or a struct, must not be
  changed while it is in a map.

### Float keys

Two keys are one when their hashes are the same and they are `==`, or
neither is `==` to itself. The hash of a float is its bits, with one for
every NaN, so `0.0` and `-0.0` are two keys, though they are `==`, and
every NaN is one, though none is `==` to itself. A float key is written
with its sign:

```typescript
let main() {
  let nan = 0.0 / 0.0
  var m:[F64:Text] = [:]
  m[0.0] = "zero"
  m[-0.0] = "minus zero"
  m[nan] = "one NaN"
  m[-nan] = "the same NaN"
  say("0: ", m)
  say("1: ", m[-0.0], " ", m[nan])
  say("2: ", Set(1.5, -1.5, 0.0, nan))
}
```

```text
0: [+0.0: "zero", -0.0: "minus zero", nan: "the same NaN"]
1: some("minus zero") some("the same NaN")
2: [+1.5:, -1.5:, +0.0:, nan:]
```

A float in a key is hashed so too: a `SION` or a `JSON` of a number, a
`Date` and a `Duration` of `0.0` and of `-0.0` are two keys, and of any
NaN one.
