# SION

A `SION` is a value of [SION](https://dankogai.github.io/SION/)'s, a
format that holds what [JSON](JSON.md) holds and more: integers apart
from floats, dates, bytes, and a dictionary whose keys are any value.
Its text looks like a literal of Swift's, or of tsugi's: square brackets
for arrays and dictionaries alike.

```typescript
let main() {
  var sion = SION::parse(`["name": "tsugi", "pi": 0x1.921fb54442d18p+1]`)
  say("0: ", sion["name"])
  say("1: ", sion["pi"].float ?? 0.0)
  sion["tags"][0] = "wasm"
  sion[42] = true
  say("2: ", sion)
  say("3: ", sion["tags"][5].error)
}
```

```text
0: "tsugi"
1: 3.141592653589793
2: ["name":"tsugi","pi":0x1.921fb54442d18p+1,"tags":["wasm"],42:true]
3: some(indexOutOfRange(5))
```

It is part of the [standard library](Toplevel.md), and works as
[`JSON`](JSON.md) does: read from text, reached into and changed with
`[]`, written back, and never failing on the way.

## The kinds

`SION` is a [union](union.md), and a value is made by naming its choice:

| Choice                | Is                              | In SION's text       |
| --------------------- | ------------------------------- | -------------------- |
| `nil`                 | nothing                         | `nil`                |
| `.bool(Bool)`         | `true` or `false`               | `true`               |
| `.int(I64)`           | an integer                      | `42`                 |
| `.float(F64)`         | a float                         | `0x1.8p+1`           |
| `.date(Date)`         | a [`Date`](Date.md), written as its seconds | `.Date(0x1p+30)` |
| `.text(Text)`         | text                            | `"text"`             |
| `.data(Bytes)`        | bytes                           | `.Data("aGk=")`      |
| `.ext(Bytes)`         | an item of MessagePack's or CBOR's, as it was | `.Ext("1AEC")` |
| `.array([SION])`      | values in a row                 | `[1, 2]`             |
| `.dict([SION:SION])`  | a value for each key            | `["a": 1]`, `[:]`    |
| `.error(SIONError)`   | what went wrong                 | `nil`                |

`.string` and `.dictionary` are `.text` and `.dict` by their names until
0.3.1, SION's own: they make and match the same values. So are
`sion.string` and `sion.dictionary`, below.

```typescript
let main() {
  let sion:SION = .dict([
    .text("id"): .int(7),
    .int(7): .array([.float(1.5), nil, .data('hi')]),
    nil: .date(Date(0.0)),
  ])
  say("0: ", sion)
  match sion["id"] {
    .int(n) => say("1: ", n + 1),
    _ => say("2: ", "not an integer"),
  }
}
```

```text
0: ["id":7,7:[0x1.8p0,nil,.Data("aGk=")],nil:.Date(0x0p0)]
1: 8
```

- An integer is not the float of the same value: `.int(1) != .float(1.0)`.
- A float is written in hexadecimal, `0x1.8p+1` for 3.0, which loses
  nothing and reads back to the same bits; `nan`, `inf` and `-inf` are
  written so.
- A `.date` holds a [`Date`](Date.md), and is written as its seconds
  since the start of 1970: `.Date(0x1p+30)` is `2004-01-10T13:37:04Z`.
- An `.ext` holds what a SION has no kind for, in the bytes it came in:
  see [MessagePack and CBOR](#messagepack-and-cbor).

## Written in the program

Where a SION is wanted, what is written out is one, with no choice
named:

| Written                 | Is                                               |
| ----------------------- | ------------------------------------------------ |
| a number with no point  | an `.int`                                        |
| a number with one       | a `.float`                                       |
| `true`, `false`         | a `.bool`                                        |
| `"text"`, or a template | a `.text`                                        |
| `'bytes'`               | a `.data`                                        |
| `[a, b]`, `[]`          | an `.array`, of each item as a SION              |
| `[key: value]`, `[:]`   | a `.dict`, of each key and value as a SION       |
| `nil`                   | `nil`                                            |

```typescript
let main() {
  var sion:SION = [
    "name": "tsugi",
    "sizes": [1, 2.5, -3],
    7: ["raw": 'bytes', true: nil],
  ]
  say("0: ", sion)
  sion["more"] = [[:], []]
  say("1: ", sion)
  say("2: ", (sion["name"] == "tsugi", sion["sizes"][1] == 2.5, sion[7].count))
}
```

```text
0: ["name":"tsugi","sizes":[1,0x1.4p+1,-3],7:["raw":.Data("Ynl0ZXM="),true:nil]]
1: ["name":"tsugi","sizes":[1,0x1.4p+1,-3],7:["raw":.Data("Ynl0ZXM="),true:nil],"more":[[:],[]]]
2: (true, true, 2)
```

- A SION is wanted where the type says so: a variable or a field
  declared `SION`, a parameter, what a function returns, an item of a
  `[SION]`, what is assigned to `sion[key]`, and the other side of `==`.
- Only what is written out is made one: a variable that holds a number
  is the number, and its choice is named, `.int(n)`. A date has no
  literal, and is `.date(d)`.
- Where a `SION?` is wanted, so is a SION: `let s:SION? = 1` is
  `.some(1)`. A `nil` there is that of the optional, no SION at all.
- Between the brackets of `sion[key]` a key is an integer, a Text or a
  SION as it is written, and nothing is made of it: a key of another
  kind is named, `sion[SION.bool(true)]`.
- The compilers do this by calling `SION::fromIntegerLiteral(1)` and
  the like, which [any type may
  have](literals.md#a-type-made-of-what-is-written-out).

## Reading

| Written                  | Is                                 |
| ------------------------ | ---------------------------------- |
| `SION::parse(text)`      | the value that `text` is           |
| `SION(string: text)`     | the same                           |
| `SION(text: text)`       | the same                           |
| `SION::fromString(text)` | the same                           |

- The text is a `Text` or [`Bytes`](Bytes.md).
- An integer is written in decimal, or after `0x`, `0o` or `0b`. A
  number with a point, an exponent, or `p` and a power of two is a
  float; so is an integer too large for an `Int64`.
- A string is in double quotes, with the escapes of JSON and `\0` and
  `\u{1f600}` besides.
- `//` begins a comment, to the end of its line, and `/* */` is one too.
- The commas between values may be left out.
- [JSON](JSON.md#reading) is read too, and [JSON5](https://json5.org/)
  with it: an object, `{"a": 1}` or `{a: 1}`, is a dictionary whose keys
  are texts, `null` is `nil`, a string may be in `'`, and `Infinity`,
  `NaN` and numbers such as `.5`, `5.` and `+1` are read as JSON5 has
  them. What is written is SION alone.
- Reading does not fail: text that is not SION is an `.error` whose
  `.syntax` says where, in bytes from the start, and why.

```typescript
let main() {
  say("0: ", SION::parse("[42, 0x2a, 0b101010, 42.0, 4.2e1]"))
  say("1: ", SION::parse("""\
["k": 1 // one
 "l": [true nil] ]
"""))
  say("2: ", SION(string: "[:]").kind)
  say("3: ", SION::parse("[1: 2, 3]").error)
  say("4: ", SION(text: `{name: 'tsugi', "list": [1, .5, null,],}`))
}
```

```text
0: [42,42,42,0x1.5p+5,0x1.5p+5]
1: ["k":1,"l":[true,nil]]
2: Dictionary
3: some(syntax(8: expected `:` after a key))
4: ["name":"tsugi","list":[1,0x1p-1,nil]]
```

## Reaching in

`sion[key]` is the value of a key in a dictionary, where the key is a
`Text` or any `SION`; `sion[i]`, with an integer, is the value at `i`
of an array, or of the key `i` in a dictionary. Where there is no such
value the result is an `.error`, and a subscript of an `.error` is that
same `.error`.

```typescript
let main() {
  let sion = SION::parse(`["a": [["b": 1], ["b": 2]], 3: "three"]`)
  say("0: ", sion["a"][1]["b"])
  say("1: ", sion[3])
  let key:SION = .int(3)
  say("2: ", sion[key])
  say("3: ", sion["a"][2]["b"].error)
  say("4: ", sion["x"]["y"].error)
  say("5: ", sion[3][0].error)
}
```

```text
0: 2
1: "three"
2: "three"
3: some(indexOutOfRange(2))
4: some(keyNonexistent("x"))
5: some(notSubscriptable(String))
```

What a value holds is asked by kind. Each of these is `nil` for a value
of another kind:

| Written           | Type            | Is                                    |
| ----------------- | --------------- | ------------------------------------- |
| `sion.bool`       | `Bool?`         | the `Bool`                            |
| `sion.int`        | `Int64?`        | the integer                           |
| `sion.float`      | `Float64?`      | the float                             |
| `sion.number`     | `Float64?`      | the integer or the float, as a float  |
| `sion.date`       | `Date?`         | the [`Date`](Date.md)                 |
| `sion.text`       | `Text?`         | the text                              |
| `sion.data`       | `Bytes?`        | the bytes of a `.data`                |
| `sion.ext`        | `Bytes?`        | the bytes of an `.ext`                |
| `sion.array`      | `[SION]?`       | the values of an array                |
| `sion.dict`       | `[SION:SION]?`  | the keys and values of a dictionary   |
| `sion.error`      | `SIONError?`    | what went wrong                       |
| `sion.isNil`      | `Bool`          | whether it is `nil`                   |
| `sion.kind`       | `Text`          | the name of its kind, `Int` or `Dictionary` |
| `sion.count`      | `Int64`         | how many values an array or a dictionary holds |

A `SIONError` is one of five, as a [`JSONError`](JSON.md#reaching-in)
is: `.syntax`, `.indexOutOfRange`, `.keyNonexistent`, which holds the
key as SION writes it, `.notSubscriptable` and
[`.notArithmetic`](#arithmetic).

## Changing

`sion[key] = value` and `sion[i] = value` assign, to a `var`.

- An array grows to hold index `i`, with `nil` before it. `sion[-1]` is
  its last value, and one before its first is not assigned to.
- A dictionary gets the key if it has none; `sion[i] = value` of a
  dictionary sets the key `i`.
- What is `nil`, or the `.error` of a value that was not there, becomes
  a dictionary or an array first.
- A value of another kind is left as it is.
- `sion.removing(key)` is the dictionary without the key, a `SION`.
- A value is not changed into one of another kind: the variable, or the
  place it is at, is assigned the new one, `sion = .int(1)` or
  `sion["count"] = nil`.

```typescript
let main() {
  var sion:SION = nil
  sion["user"]["name"] = "ada"
  sion["user"]["born"] = .date(Date(year: 1815, month: 12, day: 10))
  sion["primes"][2] = 5
  say("0: ", sion)
  let user:SION = .text("user")
  say("1: ", sion.removing(user))
}
```

```text
0: ["user":["name":"ada","born":.Date(-0x1.21c815p+32)],"primes":[nil,nil,5]]
1: ["primes":[nil,nil,5]]
```

## Arithmetic

`+`, `-`, `*`, `/`, `%` and `**`, and `-` and `+` before a value, work on
the numbers of a SION, and so do `+=` and the others: what is in a
SION is counted where it is.

```typescript
let main() {
  var sion = SION(text: `["count": 7, "rate": 0.5, "name": "ada"]`)
  sion["count"] += 1
  sion["rate"] *= sion["count"]
  say("0: ", sion)
  say("1: ", (sion["count"] / 3, sion["count"] % 3, sion["count"] / 3.0))
  let most:SION = 9223372036854775807
  say("2: ", (most + 1, sion["count"] / 0, -sion["rate"]))
  say("3: ", (sion["name"] + 1).error)
  say("4: ", (sion["none"] * 2).error)
}
```

```text
0: ["count":8,"rate":0x1p+2,"name":"ada"]
1: (2, 2, 0x1.5555555555555p+1)
2: (0x1p+63, inf, -0x1p+2)
3: some(notArithmetic(String))
4: some(keyNonexistent("none"))
```

- Of two `.int`s it is as of two `Int64`s: `8 / 3` is 2 and `8 % 3` is
  2. Where those would trap, at a division by zero or a result too
  large, it is worked out in floats instead, as reading too large an
  integer makes a float.
- With a `.float` on either side it is of floats.
- A number beside a SION is made one, written out or not: `sion + 1`,
  `sion * 0.5`, `n - sion` of an `Int64` `n`.
- Any other kind, `nil` and a `.text` among them, is not added: the
  result is `.error(.notArithmetic(kind))`, of the first that is not a
  number. An `.error` is handed on, as `[]` hands it on, and nothing
  stops the program.
- `+` adds numbers only, as it does everywhere in tsugi. Texts are
  joined by `++`, which a SION does not have:
  `.text((a.text ?? "") ++ (b.text ?? ""))`.

## Writing

| Written                           | Is                                    |
| --------------------------------- | ------------------------------------- |
| `SION::stringify(sion)`           | its text on one line, as a `Text`     |
| `SION::stringify(sion, space: 2)` | spread out, two spaces a level        |
| `sion.toText()`                   | `SION::stringify(sion)`               |
| `sion.toText(space: 2)`           | `SION::stringify(sion, space: 2)`     |

`say(sion)` writes the same text. An `.error` is written `nil`.

```typescript
let main() {
  let sion = SION::parse(`["a": [1, 1.0, [:]], 2: .Data("aGk=")]`)
  say("0: ", SION::stringify(sion))
  say("1: ", sion.toText(space: 2))
}
```

```text
0: ["a":[1,0x1p0,[:]],2:.Data("aGk=")]
1: [
  "a": [
    1,
    0x1p0,
    [:]
  ],
  2: .Data("aGk=")
]
```

## Equality and keys

Two values are `==` when they are of one kind and hold the same: arrays
in the same order, dictionaries whatever the order of their keys. A
`SION` is [`Hashable`](Dict.md), which is what lets one be a key, of a
dictionary of its own or of any [map](Dict.md). A float of `0.0` and one of
`-0.0` are two keys, though they are `==`, as
[float keys](Dict.md#float-keys) are.

```typescript
let main() {
  say(
    "0: ",
    SION::parse(`["x": 1, "y": 2]`) == SION::parse(`["y": 2, "x": 1]`),
  )
  say("1: ", SION::parse("1") == SION::parse("1.0"))
  var seen:[SION:Text] = [:]
  seen[SION::parse("[1, 2]")] = "a pair"
  say("2: ", seen[SION::parse("[1,2]")])
}
```

```text
0: true
1: false
2: some("a pair")
```

## Keys in order

A dictionary keeps its keys in the order they were set, and that is the
order they are written in. `sion.sorted()` is the value with the keys of
every dictionary in it in order, however deep, so whatever writes it
then, `toText()`, `toYAML()` or `toCBOR()`, writes them so.
`sorted(by:)` takes the order from a function of two keys, which says
whether the first is before the second.

```typescript
let main() {
  let sion = SION::parse(`["b": 1, 2.5: 4, "a": ["z": nil, 9: 3, 10: 2]]`)
  say("0: ", sion.sorted())
  say("1: ", sion.sorted(by: { k0, k1 in k0 > k1 }))
  print(sion.sorted().toYAML())
  say("2: ", sion)
}
```

```text
0: [0x1.4p+1:4,"a":[9:3,10:2,"z":nil],"b":1]
1: ["b":1,"a":["z":nil,10:2,9:3],0x1.4p+1:4]
2.5: 4
a:
  9: 3
  10: 2
  z: ~
b: 1
2: ["b":1,0x1.4p+1:4,"a":["z":nil,9:3,10:2]]
```

The order with no function given is that of `<`, which a `SION` has
with any other: it is [`Comparable`](trait.md). Values are in order by
kind first, `nil`, then `false` and `true`, numbers, dates, strings,
data, exts, arrays and dictionaries, and by value within a kind. An
integer and a float are numbers both, in the order of what they count;
strings are in the order of their UTF-8, which is that of their code
points; arrays by the first item that differs.

```typescript
let main() {
  let mixed = SION::parse(`["b", 2, [1], nil, 1.5, "B", true, [:], -1]`)
  say("0: ", (mixed.array ?? []).sorted(by: { $0 < $1 }))
  say("1: ", SION.int(2) < SION.float(2.5))
}
```

```text
0: [nil, true, -1, 0x1.8p0, 2, "B", "b", [1], [:]]
1: true
```

## Walking

A SION is a [sequence](Sequence.md) of its keys with their values:

| Of             | Each `key` is             | Each `value` is  |
| -------------- | ------------------------- | ---------------- |
| an array       | the place, as an `.int`   | the item there   |
| a dictionary   | the key, in the order set | what it holds    |
| any other kind | nothing: it is empty      |                  |

So `for (key, value) in sion` walks one level of it, and what every
sequence has, `map`, `filter`, `reduce`, `first`, `lazy`, it has.

```typescript
let leaves(sion:SION, at:Text):[Text] {
  if sion.first == nil { return [`${at} = ${sion}`] }
  sion.flatMap({ leaves($0.value, `${at}/${$0.key}`) })
}

let main() {
  let sion = SION::parse(`["name": "tsugi", "tags": ["wasm", nil], 7: true]`)
  for (key, value) in sion { say("0: ", (key, value)) }
  for (key, value) in sion["tags"] { say("1: ", (key, value)) }
  say("2: ", sion.map({ $0.key }))
  say("3: ", sion.filter({ $0.value.text != nil }).count)
  for pair in sion["name"] { say("4: ", pair) }
  for line in leaves(sion, "") { say("5: ", line) }
}
```

```text
0: ("name", "tsugi")
0: ("tags", ["wasm",nil])
0: (7, true)
1: (0, "wasm")
1: (1, nil)
2: ["name", "tags", 7]
3: 1
5: /"name" = "tsugi"
5: /"tags"/0 = "wasm"
5: /"tags"/1 = nil
5: /7 = true
```

- It is one level at a time: to go to the bottom, a function calls
  itself on each `value`, as `leaves` does, or [`walk`](#to-the-bottom)
  does it.
- `sion.count`, `sion.array` and `sion.sorted()` are still a SION's
  own, not the sequence's: the count of its items, the array if it is
  one, and [the value with its keys in order](#keys-in-order).

## To the bottom

Two functions walk a SION all the way down, as
[swift-sion](https://github.com/dankogai/swift-sion)'s `walk` does:

| Written                         | Is                                             |
| ------------------------------- | ---------------------------------------------- |
| `sion.walk(visit, collect)`     | one value of any type, made of the whole       |
| `sion.walked(visit:, collect:)` | a SION again, with either function or both     |
| `sion.isIterable`               | whether it is an array or a dictionary         |
| `sion.rebuilt(pairs)`           | an array or a dictionary, as it is, of `pairs` |

What is no array and no dictionary is given to `visit`, which makes a
value of it. An array or a dictionary is walked first, each value in
it, and then given to `collect` with three things: itself, its keys
each with what the walk made of its value, and its depth, 0 at the top.
So `collect` always sees what is below it already done.

```typescript
let main() {
  let sion = SION::parse(`["a": [1, 2.5, ["b": nil]], "c": 4]`)
  // How many values that hold no others, and how deep it goes.
  say("0: ", sion.walk({ _ in 1 }, { node, pairs, depth in
    pairs.reduce(0) { $0 + $1.value }
  }))
  say("1: ", sion.walk({ _ in 0 }, { node, pairs, depth in
    pairs.reduce(depth) { if $1.value > $0 { $1.value } else { $0 } }
  }))
  // Each integer ten times itself.
  say(
    "2: ",
    sion.walked(visit: { if let n = $0.int { .int(n * 10) } else { $0 } }),
  )
  // Without what is nil, at any depth.
  say("3: ", sion.walked(collect: { node, pairs, depth in
    node.rebuilt(pairs.filter { !$0.value.isNil })
  }))
  // No deeper than one level.
  say("4: ", sion.walked(collect: { node, pairs, depth in
    if depth < 1 { node.rebuilt(pairs) } else { .text("...") }
  }))
}
```

```text
0: 4
1: 2
2: ["a":[10,0x1.4p+1,["b":nil]],"c":40]
3: ["a":[1,0x1.4p+1,[:]],"c":4]
4: ["a":"...","c":4]
```

- `walk` makes a value of any one type, so both functions are needed:
  what `visit` gives and what `collect` gives are of that type.
- `walked` makes a SION, so each has something to fall back on: with no
  `visit` a value stays as it is, and with no `collect` an array or a
  dictionary is rebuilt of what was made of its values, which is what
  `node.rebuilt(pairs)` does. `sion.walked()` is `sion`.
- `rebuilt` of an array takes the values of the pairs in their order,
  whatever their keys; of a dictionary, the keys with the values.
- A third argument is the depth to begin at, where 0 is not it:
  `sion.walk(visit, collect, 1)`.

## To JSON and back

| Written              | Is                                             |
| -------------------- | ---------------------------------------------- |
| `sion.toJSON()`      | the value as a [`JSON`](JSON.md)               |
| `JSON(sion: sion)`   | the same                                       |
| `json.toSION()`      | a `JSON` as a `SION`                           |
| `SION(json: json)`   | the same                                       |

- To JSON, an integer, a float and a date are numbers; bytes are a
  string of their Base64; and a key that is not a string is the text of
  what it is.
- From JSON, a number is an integer if it is a whole one that fits an
  `Int64`, and otherwise a float.

```typescript
let main() {
  let sion = SION::parse(`["n": 1, "x": 1.5, 2: .Data("aGk="), nil: nil]`)
  say("0: ", sion.toJSON())
  say("1: ", JSON::parse(`{"a": [1, 1.5, 1e300]}`).toSION())
}
```

```text
0: {"n":1,"x":1.5,"2":"aGk=","nil":null}
1: ["a":[1,0x1.8p0,0x1.7e43c8800759cp+996]]
```

## MessagePack and CBOR

A SION is written as bytes in either of two formats, and read back:

| Written                 | Is                                           |
| ----------------------- | -------------------------------------------- |
| `sion.toMsgPack()`      | the value in [MessagePack](https://msgpack.org/), as `Bytes` |
| `SION(msgPack: bytes)`  | the value that the bytes are, or an `.error` |
| `sion.toCBOR()`         | the value in [CBOR](https://cbor.io/), as `Bytes` |
| `SION(cbor: bytes)`     | the value that the bytes are, or an `.error` |

```typescript
let main() {
  let sion = SION::parse(`["id": 7, "tags": ["a", nil], 1.5: true]`)
  let packed = sion.toMsgPack()
  say("0: ", (packed.count, packed.toHex()))
  say("1: ", SION(msgPack: packed) == sion)
  let coded = sion.toCBOR()
  say("2: ", (coded.count, coded.toHex()))
  say("3: ", SION(cbor: coded))
  say("4: ", SION(cbor: 'not CBOR').error)
}
```

```text
0: (24, '83a2696407a47461677392a161c0cb3ff8000000000000c3')
1: true
2: (18, 'a3626964076474616773826161f6f93e00f5')
3: ["id":7,"tags":["a",nil],0x1.8p0:true]
4: some(syntax(1: the bytes end before the value does))
```

Each kind has its place in both:

| SION            | MessagePack                    | CBOR                           |
| --------------- | ------------------------------ | ------------------------------ |
| `nil`           | nil                            | null                           |
| `.bool`         | true, false                    | true, false                    |
| `.int`          | the shortest integer           | the shortest integer           |
| `.float`        | float 64                       | the shortest float that loses nothing |
| `.date`         | timestamp, the ext of type -1  | tag 1 and the seconds          |
| `.text`         | str                            | text string                    |
| `.data`         | bin                            | byte string                    |
| `.array`        | array                          | array                          |
| `.dict`         | map, in the order of its keys  | map, in the order of its keys  |
| `.error`        | nil                            | null                           |

What a format has and a SION has no kind for is read as an `.ext`, which
holds the bytes of that one item as they were, what begins it included:

- of MessagePack, an ext of any type but the timestamp, and a `uint 64`
  too large for an `Int64`;
- of CBOR, an integer too large or too small for an `Int64`, `undefined`
  and the other simple values, and whatever is tagged, the tag and what
  it holds, but for tag 1, which is a `.date`, tag 0 around a string
  that is a date in ISO 8601, which is one too, and tag 55799, which
  only says that CBOR follows.

An `.ext` is written back as it is, to the format it was read from, so
nothing of it is lost on the way through. To the other format, and
wherever its bytes are not such an item, it is written as plain bytes: a
bin, or a byte string.

```typescript
let main() {
  // 2 to the 64th, a bignum of CBOR's: tag 2 and nine bytes.
  let big = SION(cbor: Bytes(hex: 'c249010000000000000000') ?? '')
  say("0: ", (big.kind, big))
  say("1: ", big.toCBOR().toHex())
  say("2: ", big.toMsgPack().toHex())
  // An ext of MessagePack's, of type 5, and a date.
  let both = SION(msgPack: Bytes(hex: '92d40507d6ff00000e10') ?? '')
  say("3: ", both)
  say("4: ", both.toMsgPack().toHex())
}
```

```text
0: ("Ext", .Ext("wkkBAAAAAAAAAAA="))
1: c249010000000000000000
2: c40bc249010000000000000000
3: [.Ext("1AUH"),.Date(0x1.c2p+11)]
4: 92d40507d6ff00000e10
```

- Reading does not fail: bytes that are not of the format are an
  `.error` whose `.syntax` says where and why, and so are bytes that go
  on after the value, and a string that is not UTF-8.
- What is read is not always written back byte for byte, though it is
  the same value: a float32, a string of CBOR's that came in pieces, or
  a date that came as text under tag 0, is written the one way this page
  says.
- A [`Date`](Date.md) keeps its seconds as a `Float64`, which holds the
  nanoseconds of a timestamp only to a quarter of a microsecond, for the
  dates of this century. A date that is not finite is `nil` in
  MessagePack.
- A [`JSON`](JSON.md) goes by way of a SION: `json.toSION().toCBOR()`,
  and `SION(cbor: bytes).toJSON()`, where an `.ext` is a string of its
  Base64.

## Protocol Buffers

A dictionary is written as a message of
[Protocol Buffers](https://protobuf.dev/), and read back, with no schema:
its keys are the numbers of the fields, as `protoc --decode_raw` shows
them.

| Written                 | Is                                           |
| ----------------------- | -------------------------------------------- |
| `sion.toProtobuf()`     | the dictionary as a message, as `Bytes`      |
| `SION(protobuf: bytes)` | the message that the bytes are, or an `.error` |

```typescript
let main() {
  let sion:SION = [1: 150, 2: "testing", 3: [1, 2, 3], 4: [1: 1.5, 2: "a"]]
  let wire = sion.toProtobuf()
  say("0: ", wire.toHex())
  say("1: ", SION(protobuf: wire) == sion)
  say("2: ", SION(protobuf: Bytes(hex: '0a03616263') ?? ''))
  // A message whose bytes are text too: field 4, 65, is " A".
  let inner:SION = [1: [4: 65]]
  say("3: ", SION(protobuf: inner.toProtobuf()))
  say("4: ", SION(protobuf: Bytes(hex: '0896') ?? '').error)
}
```

```text
0: 089601120774657374696e67180118021803220c09000000000000f83f120161
1: true
2: [1:"abc"]
3: [1:" A"]
4: some(syntax(2: the bytes end inside a varint))
```

The wire says only how a field is carried, not what it is, so each kind
is written one way, and read back as the wire allows:

| SION            | Written as                          | Read back as     |
| --------------- | ----------------------------------- | ---------------- |
| `nil`           | nothing: the field is left out      |                  |
| `.bool`         | a varint, 0 or 1                    | `.int`           |
| `.int`          | a varint, as `int64`: a negative one in ten bytes | `.int` |
| `.float`        | 64 bits, as `double`                | `.float`         |
| `.date`         | a message, as Google's `Timestamp`: field 1 the seconds, field 2 the nanoseconds | a dictionary |
| `.text`         | its bytes, with their length        | see below        |
| `.data`, `.ext` | its bytes, with their length        | see below        |
| `.array`        | its field, once for each item       | `.array`         |
| `.dict`         | a message, with its length          | see below        |
| `.error`        | nothing                             |                  |

- Only a dictionary is a message. `toProtobuf()` of any other value is
  empty bytes, and in a dictionary a key that is not an `.int` from 1 to
  536,870,911 is left out, with its value. So are `nil` and an array in
  an array, which the wire has no way to hold.
- What has a length is read as a `.text` where it is UTF-8 with no
  control characters but tabs and line breaks; else as a message, where
  it is one whole; else as `.data`. A message whose bytes are text too
  is read as a string, as `3:` shows, and empty bytes as `""`.
- A field that comes more than once is an `.array` of its values, in
  the order they came; one that comes once is its value. A packed
  repeated field, numbers one after another with one length, is read as
  a message or as data, whichever its bytes are.
- 32 bits, a `float` or a `fixed32`, are read as a `.float`, and so are
  64, a `double` or a `fixed64`: what was written as a float is read
  back as one. An integer of `sint32` or `sint64`, as zigzag, is read as
  the varint it was written as.
- Reading fails, with an `.error` that says where and why, at bytes
  that end inside a field, a field numbered 0, a group, which protobuf
  no longer has, or a wire type of 6 or 7.

## YAML, property lists and TOML

A SION is written as text in three more formats, and read back:

| Written                | Is                                            |
| ---------------------- | --------------------------------------------- |
| `sion.toYAML()`        | the value in [YAML](https://yaml.org/), as a `Text` |
| `SION(yaml: text)`     | the value that the text is, or an `.error`    |
| `sion.toXML()`         | the value as a property list in XML           |
| `SION(xml: text)`      | the value that the text is, or an `.error`    |
| `sion.toTOML()`        | the value in [TOML](https://toml.io/)         |
| `SION(toml: text)`     | the value that the text is, or an `.error`    |

`sion.toPropertyList()` and `SION(propertyList: text)` are `toXML` and
`SION(xml:)` under the name of what the XML is. A property list has a
binary form too, which only Apple's own programs read: it is not here.

```typescript
let main() {
  let sion = SION(yaml: """\
name: tsugi
tags: [wasm, wasi]
built: 2026-12-11
""")
  say("0: ", sion)
  print(sion.toYAML())
  print(sion.toTOML())
  print(sion.toXML())
  say("1: ", SION(xml: sion.toXML()) == sion)
  say("2: ", SION(toml: "name = 'tsugi'\n[built]\nday = 2026-12-11\n"))
  say("3: ", SION(yaml: "a: [1, 2").error)
}
```

```text
0: ["name":"tsugi","tags":["wasm","wasi"],"built":.Date(0x1.ac6cf4p+30)]
name: tsugi
tags:
  - wasm
  - wasi
built: 2026-12-11T00:00:00Z
name = "tsugi"
tags = ["wasm", "wasi"]
built = 2026-12-11T00:00:00Z
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>name</key>
	<string>tsugi</string>
	<key>tags</key>
	<array>
		<string>wasm</string>
		<string>wasi</string>
	</array>
	<key>built</key>
	<date>2026-12-11T00:00:00Z</date>
</dict>
</plist>
1: true
2: ["name":"tsugi","built":["day":.Date(0x1.ac6cf4p+30)]]
3: some(syntax(8: expected `,` or `]`))
```

Each kind has its place in the three, or the nearest there is:

| SION          | YAML                    | Property list         | TOML                     |
| ------------- | ----------------------- | --------------------- | ------------------------ |
| `nil`         | `~`                     | left out              | left out                 |
| `.bool`       | `true`, `false`         | `<true/>`, `<false/>` | `true`, `false`          |
| `.int`        | an integer              | `<integer>`           | an integer               |
| `.float`      | a float, `.inf`, `.nan` | `<real>`              | a float, `inf`, `nan`    |
| `.date`       | a timestamp             | `<date>`, in whole seconds | a date-time in UTC  |
| `.text`       | plain, or in `"`        | `<string>`            | a string in `"`          |
| `.data`       | `!!binary`, in Base64   | `<data>`              | a string of its Base64   |
| `.ext`        | `!ext`, in Base64       | `<data>`              | a string of its Base64   |
| `.array`      | a sequence, in lines    | `<array>`             | an array, or `[[tables]]` |
| `.dict`       | a mapping, in lines     | `<dict>`              | a table                  |
| `.error`      | `~`                     | left out              | left out                 |

- YAML keeps every kind, and a key of any kind, so what is written is
  read back as the same value. A string is written plain where a reader
  takes it for the same string, and in quotes where it would be taken
  for something else: `"true"`, `"42"`, `"2026-12-11"`, `"a: b"`.
- A property list and TOML have no `nil`: an entry of a dictionary whose
  value is `nil` is left out, and a `nil` in an array, or alone, is an
  empty string. So is an `.error`, and a date that the calendar does not
  reach.
- Their keys are strings: a key of another kind is written as its text
  in SION, `1` or `[1,2]`.
- TOML is of a dictionary only: of any other value, `toTOML()` is the
  empty text. In it the plain values come first, then the dictionaries
  as `[tables]`, and an array of nothing but dictionaries as
  `[[tables]]`.

### Reading YAML

What is read is one document of YAML 1.2, with its core schema:

- mappings and sequences in lines, by their indentation, and in `{}` and
  `[]`, which is where JSON is YAML too; a key of any kind, after `?`
  where it is not on one line;
- scalars plain, in `'` and in `"` with its escapes, and as blocks after
  `|` and `>`, with `+`, `-` and a digit for the indentation;
- `&name` and `*name`: an alias is a copy of the value, and `<<` merges
  the mapping, or the mappings, after it into the one it is in;
- the tags `!!str`, `!!int`, `!!float`, `!!bool`, `!!null`, `!!binary`,
  which is a `.data`, and `!!timestamp`; `!ext` is an `.ext`, and any
  other tag is passed over;
- comments, `%` directives, `---` and `...`.

A plain scalar is `nil` if it is `~`, `null` or nothing; a `.bool` if it
is `true` or `false`; an `.int` in decimal, or after `0x` or `0o`; a
`.float` with a point or an exponent, and `.inf` and `.nan`; a `.date`
if it is a day of the calendar in ISO 8601, with a time or not; and a
`.text` otherwise. `yes`, `no`, `on` and `off` are strings, as YAML
1.2 has them, though they are written in quotes for the readers that
still take them for truths.

```typescript
let main() {
  let yaml = """\
base: &base
  os: linux
  jobs: 2
test:
  <<: *base
  jobs: 8
  run: |
    make
    make test
"""
  var sion = SION(yaml: yaml)
  say(sion["test"])
  sion["test"]["when"] = .date(Date(year: 2026, month: 12, day: 11))
  sion["test"]["yes"] = "yes"
  sion["test"][1] = .data('\x01\x02')
  print(sion["test"].toYAML())
}
```

```text
["os":"linux","jobs":8,"run":"make\nmake test\n"]
os: linux
jobs: 8
run: "make\nmake test\n"
when: 2026-12-11T00:00:00Z
"yes": "yes"
1: !!binary "AQI="
```

Not read: a second document in the same text, which is an `.error`, as
is a tab where a line is indented, and an alias of what it is inside.

### Reading a property list

The text is `<plist>` around one value, with or without the `<?xml` and
`<!DOCTYPE` lines before it, or the value alone. The elements are those
of Apple's: `<dict>` with a `<key>` before each value, `<array>`,
`<string>`, `<integer>`, `<real>`, `<true/>`, `<false/>`, `<date>` and
`<data>`. `&lt;`, `&#38;` and the like are read, and so is
`<![CDATA[...]]>`; comments are passed over. Any other element is an
`.error`: this reads property lists, not XML at large.

### Reading TOML

What is read is TOML 1.0: keys plain, in quotes and with dots; the four
kinds of strings; integers with `_`, and after `0x`, `0o` and `0b`;
floats, `inf` and `nan`; arrays over several lines; tables in `{}`,
under `[name]`, and in arrays under `[[name]]`.

```typescript
let main() {
  let toml = """\
title = "tsugi"

[made]
of = "wasm"

[[stage]]
name = "stage0"
in = "TypeScript"

[[stage]]
name = "compiler"
in = "tsugi"
"""
  let sion = SION(toml: toml)
  say("0: ", sion)
  say("1: ", sion["stage"][1]["in"])
  say("2: ", sion.toTOML() == toml)
  say("3: ", SION(toml: "a = 1\na = 2").error)
}
```

```text
0: ["title":"tsugi","made":["of":"wasm"],"stage":[["name":"stage0","in":"TypeScript"],["name":"compiler","in":"tsugi"]]]
1: "tsugi"
2: true
3: some(syntax(6: a key that is given twice))
```

A date-time is a `.date`: one with no offset, and a date with no time,
are taken to be in UTC. A time with no date, `07:32:00`, has no kind in
a SION, and is kept as a `.text`. A key given twice is an `.error`.

## What it does not have

- No property list in its binary form, and of YAML one document to a
  text.
- No schema for Protocol Buffers: the names and the types of the fields
  of a `.proto` file are not read.
- No sorting of keys by itself: they are written in the order they were
  set, in text and in bytes, unless the value is
  [`sorted()`](#keys-in-order) first.
