# JSON

A `JSON` is a value of [JSON](https://www.json.org/)'s: `null`, `true`
or `false`, a number, a string, an array, or an object. It is read from
text, reached into with `[]`, changed the same way, and written back.

```typescript
let main() {
  var json = JSON::parse("{\"name\": \"tsugi\", \"tags\": [\"wasm\"]}")
  say(json["name"])
  say(json["tags"][0].string ?? "none")
  json["tags"][1] = .string("wasi")
  json["stars"] = .number(42.0)
  say(json)
  say(json["tags"][5].error)
}
```

```text
"tsugi"
wasm
{"name":"tsugi","tags":["wasm","wasi"],"stars":42}
some(indexOutOfRange(5))
```

It is part of the [standard library](Toplevel.md), with
[`SION`](SION.md), which has more kinds of value. What
[`fetch`](Promise.md) brings back is read with it:
`answer.json()` is `JSON::parse(answer.body)`.

```typescript
async let main() {
  match await fetch('https://example.com/data.json') {
    .ok(answer) => say(answer.json()["title"].string ?? "untitled"),
    .err(why) => say(why),
  }
}
```

## The kinds

`JSON` is a [union](union.md), and a value is made by naming its choice:

| Choice             | Is                                | In JSON's text |
| ------------------ | --------------------------------- | -------------- |
| `nil`              | nothing                           | `null`         |
| `.bool(Bool)`      | `true` or `false`                 | `true`         |
| `.number(F64)`     | a number                          | `1.5`          |
| `.string(Text)`    | text                              | `"text"`       |
| `.array([JSON])`   | values in a row                   | `[1, 2]`       |
| `.object([Text:JSON])` | a value for each key              | `{"a": 1}`     |
| `.error(JSONError)` | what went wrong: see below       | `null`         |

```typescript
let main() {
  let json:JSON = .object([
    "id": .number(7.0),
    "tags": .array([.string("a"), nil, .bool(true)]),
  ])
  say(json)
  match json["id"] {
    .number(n) => say(n + 1.0),
    _ => say("not a number"),
  }
}
```

```text
{"id":7,"tags":["a",null,true]}
8
```

There is one kind of number, a [`Float64`](FloatingPoint.md), as in
JavaScript: `JSON::parse("1")` is `.number(1.0)`, and is written back as
`1`. A number is written as `say` writes a float, in up to seventeen
digits, so that it reads back to the same one; `nan` and the infinities,
which JSON does not have, are written `null`.

## Written in the program

Where a JSON is wanted, what is written out is one, with no choice
named:

| Written                 | Is                                         |
| ----------------------- | ------------------------------------------ |
| a number, `7` or `-2.5` | a `.number`, an integer as the float it is |
| `true`, `false`         | a `.bool`                                  |
| `"text"`, or a template | a `.string`                                |
| `[a, b]`, `[]`          | an `.array`, of each item as a JSON        |
| `[key: value]`, `[:]`   | an `.object`, of each value as a JSON      |
| `nil`                   | `nil`                                      |

```typescript
let twice(json:JSON):JSON { [json, json] }

let main() {
  let name = "tsugi"
  var json:JSON = [
    "id": 7,
    "tags": ["a", nil, true],
    "about": ["name": .string(name), "note": `made of ${name}`],
  ]
  say(json)
  json["id"] = 8
  json["more"] = [1.5, [:]]
  say(json)
  say((json["id"] == 8, json["tags"][0] == "a", twice(1)))
}
```

```text
{"id":7,"tags":["a",null,true],"about":{"name":"tsugi","note":"made of tsugi"}}
{"id":8,"tags":["a",null,true],"about":{"name":"tsugi","note":"made of tsugi"},"more":[1.5,{}]}
(true, true, [1,1])
```

- A JSON is wanted where the type says so: a variable or a field
  declared `JSON`, a parameter, what a function returns, an item of a
  `[JSON]`, what is assigned to `json[key]`, and the other side of `==`.
- Only what is written out is made one. `name` above is a variable that
  holds a Text, so its choice is named, `.string(name)`; the template
  beside it is written out, and needs none.
- A `JSON?` does not want a JSON: `let j:JSON? = 1` is an error, and
  `.some(1)` is written.
- The compilers do this by calling `JSON::fromIntegerLiteral(7)` and
  the like, which [any type may
  have](literals.md#a-type-made-of-what-is-written-out).

## Reading

| Written                 | Is                                           |
| ----------------------- | -------------------------------------------- |
| `JSON::parse(text)`     | the value that `text` is, as in JavaScript   |
| `JSON(string: text)`    | the same                                     |
| `JSON::fromString(text)` | the same                                    |
| `answer.json()`         | the body of a `Response`, read               |

- The text is a `Text` or [`Bytes`](Bytes.md).
- It is JSON as [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259)
  has it, and nothing more: no comments, no comma after the last value,
  no quotes but `"`.
- Reading does not fail: text that is not JSON is an `.error` whose
  `.syntax` says where, in bytes from the start, and why.
- An object keeps its keys in the order of the text. A key given twice
  has the last value.
- A `\u` escape of half a pair, and bytes that are not UTF-8, come out
  as U+FFFD.
- Arrays and objects may be 512 deep, one in another.

```typescript
let main() {
  say(JSON::parse("[1, 2.5, \"three\", null]"))
  say(JSON(string: '{"bytes": true}'))
  say(JSON::parse("[1, 2").error)
  say(JSON::parse("{'a': 1}").error)
}
```

```text
[1,2.5,"three",null]
{"bytes":true}
some(syntax(5: expected `,` or `]`))
some(syntax(1: expected a key in quotes))
```

## Reaching in

`json[i]` is the value at `i` of an array, and `json[key]` the value of
a key of an object. Neither fails either: where there is no such value
the result is an `.error`, and a subscript of an `.error` is that same
`.error`, so a long way in can be written without a check at each step,
and looked at once at the end.

```typescript
let main() {
  let json = JSON::parse("{\"a\": [{\"b\": 1}, {\"b\": 2}]}")
  say(json["a"][1]["b"])
  say(json["a"][2]["b"].error)
  say(json["x"]["y"][0].error)
  say(json["a"]["b"].error)
  say(json["a"][0]["b"]["c"].error)
}
```

```text
2
some(indexOutOfRange(2))
some(keyNonexistent("x"))
some(notSubscriptable(Array))
some(notSubscriptable(Number))
```

What a value holds is asked by kind. Each of these is `nil` for a value
of another kind:

| Written        | Type              | Is                                      |
| -------------- | ----------------- | --------------------------------------- |
| `json.bool`    | `Bool?`           | the `Bool`                              |
| `json.number`  | `Float64?`        | the number                              |
| `json.int`     | `Int64?`          | the number, if it is whole and fits     |
| `json.string`  | `Text?`           | the text                                |
| `json.array`   | `[JSON]?`         | the values of an array                  |
| `json.object`  | `[Text:JSON]?`    | the keys and values of an object        |
| `json.error`   | `JSONError?`      | what went wrong                         |
| `json.isNil`   | `Bool`            | whether it is `null`                    |
| `json.kind`    | `Text`            | `Null`, `Bool`, `Number`, `String`, `Array`, `Object` or `Error` |
| `json.count`   | `Int64`           | how many values an array or an object holds; 0 for the rest |

```typescript
let main() {
  let json = JSON::parse("{\"n\": 3, \"x\": 2.5, \"list\": [1, 2, 3]}")
  say((json["n"].int, json["x"].int, json["x"].number, json["n"].string))
  say((json.kind, json.count, json["list"].kind, json["list"].count))
  var sum = 0.0
  for item in json["list"].array ?? [] { sum += item.number ?? 0.0 }
  say(sum)
  for (key, value) in json.object ?? [:] { say((key, value.kind)) }
}
```

```text
(some(3), nil, some(2.5), nil)
(Object, 3, Array, 3)
6
(n, Number)
(x, Number)
(list, Array)
```

A `JSONError` is one of four:

| Choice                      | Says                                         |
| --------------------------- | -------------------------------------------- |
| `.syntax(Text)`             | the text is not JSON: where and why          |
| `.indexOutOfRange(Int64)`   | the array is not that long                   |
| `.keyNonexistent(Text)`     | the object has no such key                   |
| `.notSubscriptable(Text)`   | the value has no `[]` of that sort: its kind |

## Changing

`json[i] = value` and `json[key] = value` assign, to a `var`.

- An array grows to hold index `i`, with `null` before it.
- An object gets the key if it has none.
- What is `null`, or the `.error` of a value that was not there, becomes
  an array or an object first: `json["a"]["b"][0] = x` makes all three if
  it has to.
- A value of another kind, a number or a string, is left as it is: the
  assignment does nothing.
- `json.removing(key)` is the object without the key.
- A value is not changed into one of another kind: the variable, or the
  place it is at, is assigned the new one, `json = .array([])` or
  `json["count"] = nil`.

```typescript
let main() {
  var json:JSON = nil
  json["user"]["name"] = .string("ada")
  json["user"]["langs"][1] = .string("tsugi")
  json["count"] = .number((json["count"].number ?? 0.0) + 1.0)
  say(json)
  json["count"]["x"] = .bool(true)
  say(json["count"])
  say(json.removing("user"))
}
```

```text
{"user":{"name":"ada","langs":[null,"tsugi"]},"count":1}
1
{"count":1}
```

## Writing

| Written                           | Is                                      |
| --------------------------------- | --------------------------------------- |
| `JSON::stringify(json)`           | its text on one line, as a `Text`       |
| `JSON::stringify(json, space: 2)` | spread out, two spaces a level          |
| `json.text()`                     | `JSON::stringify(json)`                 |

`say(json)` and `` `${json}` `` write the same text, as for every
[`Printable`](trait.md#the-standard-traits) type. An `.error` is written
`null`: ask for `.error` to see it.

```typescript
let main() {
  let json = JSON::parse("{\"a\": [1, {\"b\": null}], \"c\": \"\\u00e9\\n\"}")
  say(JSON::stringify(json))
  say(JSON::stringify(json, space: 2))
}
```

```text
{"a":[1,{"b":null}],"c":"é\n"}
{
  "a": [
    1,
    {
      "b": null
    }
  ],
  "c": "é\n"
}
```

## Equality

Two values are `==` when they are of one kind and hold the same: arrays
in the same order, objects whatever the order of their keys.

```typescript
let main() {
  let a = JSON::parse("{\"x\": 1, \"y\": [1, 2]}")
  let b = JSON::parse("{\"y\": [1, 2], \"x\": 1.0}")
  say(a == b)
  say(a["y"] == JSON::parse("[2, 1]"))
  say(a["z"] == nil)
}
```

```text
true
false
false
```

## Keys in order

An object keeps its keys in the order they were set, and they are
written in that order. `json.sorted()` is the value with the keys of
every object in it in order, that of their code points, and
`json.sorted(by:)` in the order that a function of two keys gives.

```typescript
let main() {
  let json = JSON::parse("{\"b\": 1, \"a\": {\"z\": null, \"y\": 2}, \"B\": 3}")
  say(json.sorted())
  say(json.sorted(by: { k0, k1 in k0.lower() < k1.lower() }))
  say(json)
}
```

```text
{"B":3,"a":{"y":2,"z":null},"b":1}
{"a":{"y":2,"z":null},"b":1,"B":3}
{"b":1,"a":{"z":null,"y":2},"B":3}
```

## Walking

A JSON is a [sequence](Sequence.md) of its keys with their values. Of
an array each `key` is the place of an item, as a `.number`, and of an
object it is the name, as a `.string`, in the order they were set. Any
other value is an empty one.

```typescript
let main() {
  let json = JSON::parse("{\"name\": \"tsugi\", \"tags\": [\"wasm\", null]}")
  for (key, value) in json { say((key, value)) }
  for (key, value) in json["tags"] { say((key.int ?? -1, value)) }
  say(json.map({ $0.key.string ?? "" }))
  say(json["tags"].filter({ !$0.value.isNil }).count)
}
```

```text
("name", "tsugi")
("tags", ["wasm",null])
(0, "wasm")
(1, null)
[name, tags]
1
```

It is one level at a time, and `json.count`, `json.array` and
`json.sorted()` are still a JSON's own.

## To the bottom

`json.walk(visit, collect)` and `json.walked(visit:, collect:)` walk a
JSON all the way down, as [a SION's](SION.md#to-the-bottom) do: `visit`
is given what is no array and no object, and `collect` each of those
after the values in it, with itself, its keys each with what was made
of its value, and its depth. `walk` makes one value of any type, and
`walked` a JSON, where a function left out leaves things as they are.

```typescript
let main() {
  let json = JSON::parse("{\"a\": [1, 2.5, {\"b\": null}], \"c\": 4}")
  say(json.walk({ _ in 1 }, { node, pairs, depth in
    pairs.reduce(0) { $0 + $1.value }
  }))
  say(json.walked(visit: {
    if let x = $0.number { .number(x * 2.0) } else { $0 }
  }))
  say(json.walked(collect: { node, pairs, depth in
    node.rebuilt(pairs.filter { !$0.value.isNil })
  }))
}
```

```text
4
{"a":[2,5,{"b":null}],"c":8}
{"a":[1,2.5,{}],"c":4}
```

## What it does not have

- No integers apart from floats, and no keys but strings:
  [`SION`](SION.md) has both, and `json.toSION()` and `JSON(sion: value)`
  go between the two.
- No bytes of its own: `json.toSION().toCBOR()` and `.toMsgPack()` are
  [a SION's](SION.md#messagepack-and-cbor).
- No YAML, TOML or property list of its own either:
  `json.toSION().toYAML()` and `SION(toml: text).toJSON()` go
  [by way of a SION](SION.md#yaml-property-lists-and-toml).
- Nothing here stops the program: a wrong step is an `.error`, where
  an array's `[i]` would trap.
