# Map

`[K:V]`, or `Map<K, V>`, holds keys of type `K`, each with a value of
type `V`.

```typescript
let main() {
  var ages = ['ada': 36, 'bob': 41]
  ages['cy'] = 29
  ages['ada'] = 37
  say(ages)
  say(ages.count)
  say(ages['bob'])
  say(ages['dee'])
  say(ages['dee'] ?? 0)
  if let age = ages['cy'] { say('cy is ' ++ age.text().bytes) }
  say(ages.has('ada'))
  say(ages.remove('bob'))
  say(ages.remove('bob'))
  say(ages.keys())
  say(ages.values())
  let empty:[I64:Bool] = [:]
  say(empty.count)
}
```

```text
[ada: 37, bob: 41, cy: 29]
3
some(41)
nil
0
cy is 29
true
true
false
[ada, cy]
[37, 29]
0
```

| Written        | Type     | Does                                                    |
| -------------- | -------- | ------------------------------------------------------- |
| `[k: v, k: v]` | `[K:V]` | a new map; a key written twice keeps its last value     |
| `[:]`          | `[K:V]` | a new empty map; the context must say which `K` and `V` |
| `m[k]`         | `V?`     | `.some(v)` if `m` has the key `k`, else `nil`           |
| `m[k] = v`     |          | sets the value of `k`, adding the key if it is new      |
| `m.count`      | `Int64`  | the number of keys                                      |
| `m.has(k)`     | `Bool`   | whether `m` has the key                                 |
| `m.remove(k)`  | `Bool`   | takes the key out; whether it was there                 |
| `m.keys()`     | `[K]`    | a new array of the keys                                 |
| `m.values()`   | `[V]`    | a new array of the values, in the order of their keys   |

- `m[k]` is an [optional](Optional.md), since the key may not be there.
  `??` gives a value to use instead, and `if let` runs only when it is.
- Keys are kept in the order they were first set. Setting the value of a
  key that is there does not move it; removing it and setting it again
  does.
- A map is a **value**, like an array: binding it to another name gives
  a copy, made when one of them is changed, and `m[k] = v` changes the
  map of `m` alone.
- `[K:V]` is `Printable` when `K` and `V` are, as `[k: v, k: v]`.

## Loops

A `for` goes over a map's keys with their values, in the order the keys
were first set. Each is a tuple, `(key:K, value:V)`, which the loop can
take apart.

```typescript
let main() {
  let stock = ['apples': 3, 'pears': 0, 'plums': 12]
  for (name, n) in stock {
    if n > 0 { say(name ++ ': ' ++ n.text().bytes) }
  }
  for each in stock { say(each.key) }
  var total = 0
  for n in stock.values() { total += n }
  say(total)
}
```

```text
apples: 3
plums: 12
apples
pears
plums
15
```

`m.keys()` and `m.values()` are new arrays, so the map can be changed
inside a loop over one of them.

## A sequence

A map is a [sequence](Sequence.md) of its keys with their values, each a
tuple `(key:K, value:V)`, so it has `map`, `filter`, `reduce` and
`flatMap`. They give arrays.

```typescript
let main() {
  let stock = ['apples': 3, 'pears': 0, 'plums': 12]
  say(stock.map { $0.key ++ ': ' ++ $0.value.text().bytes })
  say(stock.filter { $0.value > 0 }.map { $0.key })
  say(stock.reduce(0) { sum, each in sum + each.value })
}
```

```text
[apples: 3, pears: 0, plums: 12]
[apples, plums]
15
```

## Counting things

```typescript
let main() {
  var counts:[Bytes:I64] = [:]
  for word in 'the cat and the hat and the bat'.splitted(' ') {
    counts[word] = (counts[word] ?? 0) + 1
  }
  say(counts)
}
```

```text
[the: 3, cat: 1, and: 2, hat: 1, bat: 1]
```

## Keys

A key type must implement the standard trait `Hashable`, which refines
`Equatable`:

```ts
trait Hashable: Equatable { let .hashValue:I64 }
```

`Int64`, `Bool` and `Bytes` do, `[T]` when `T` does, and a tuple when all
its members do. The floats do not. A type of your own can, by giving
itself the [property](reference.md#properties) `hashValue`:

```typescript
struct Point { .x:I64, .y:I64 }

extend Point:Equatable {
  let .equals(b:Point):Bool { .x == b.x && .y == b.y }
}

extend Point:Hashable {
  let .hashValue:I64 { .x * 31 + .y }
}

let main() {
  var names = [Point(0, 0): 'origin']
  names[Point(1, 0)] = 'east'
  say(names[Point(0, 0)])
  say(names[Point(5, 5)])
  let grid = [(0, 0): 'origin', (1, 0): 'east']
  say(grid[(1, 0)])
}
```

```text
some(origin)
nil
some(east)
```

- Equal keys must have equal hashes. A hash says nothing without `==`,
  so a type is made `Hashable` only once it is `Equatable`: an
  `extend Point:Hashable` alone is an error.
- So `K:Hashable` is all a generic function asks of a key, and it has
  `==` with it:

```typescript
let tally<K:Hashable>(xs:[K]):[K:I64] {
  var counts:[K:I64] = [:]
  for x in xs { counts[x] = (counts[x] ?? 0) + 1 }
  counts
}

let main() {
  say(tally(['a', 'b', 'a']))
  say(tally([(1, 2), (1, 2), (2, 1)]))
}
```

```text
[a: 2, b: 1]
[(1, 2): 2, (2, 1): 1]
```

- A key that is itself mutable, such as an array or a struct, must not be
  changed while it is in a map.
