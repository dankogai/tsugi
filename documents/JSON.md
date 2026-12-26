# JSON

A `JSON` is a value of [JSON](https://www.json.org/)'s: `null`, `true`
or `false`, a number, a string, an array, or an object. It is read from
text, reached into with `[]`, changed the same way, and written back.

```typescript
let main() {
  var json = JSON::parse(`{"name": "tsugi", "tags": ["wasm"]}`)
  say("0: ", json["name"])
  say("1: ", json["tags"][0].text ?? "none")
  json["tags"][1] = "wasi"
  json["stars"] = 42
  say("2: ", json)
  say("3: ", json["tags"][5].error)
}
```

```text
0: "tsugi"
1: wasm
2: {"name":"tsugi","tags":["wasm","wasi"],"stars":42}
3: some(indexOutOfRange(5))
```

It is part of the [standard library](Toplevel.md), with
[`SION`](SION.md), which has more kinds of value. What
[`fetch`](Promise.md) brings back is read with it:
`answer.toJSON()` is `JSON::parse(answer.body)`.

```typescript
async let main() {
  match await fetch("https://example.com/data.json") {
    .ok(answer) => say(answer.toJSON()["title"].text ?? "untitled"),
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
| `.text(Text)`      | text                              | `"text"`       |
| `.array([JSON])`   | values in a row                   | `[1, 2]`       |
| `.dict([Text:JSON])` | a value for each key              | `{"a": 1}`     |
| `.error(JSONError)` | what went wrong: see below       | `null`         |

`.string` and `.object` are `.text` and `.dict` by their names until
0.3.1, JSON's own: they make and match the same values. So are
`json.string` and `json.object`, below.

```typescript
let main() {
  let json:JSON = .dict([
    "id": .number(7.0),
    "tags": .array([.text("a"), nil, .bool(true)]),
  ])
  say("0: ", json)
  match json["id"] {
    .number(n) => say("1: ", n + 1.0),
    _ => say("2: ", "not a number"),
  }
}
```

```text
0: {"id":7,"tags":["a",null,true]}
1: 8.0
```

There is one kind of number, a [`Float64`](FloatingPoint.md), as in
JavaScript: `JSON::parse("1")` is `.number(1.0)`, and is written back as
`1`. A number is written as `say` writes a float, in the fewest digits
that read back to the same one, but with no `.0` where it has no fraction,
as JavaScript's `JSON.stringify` has it; `nan` and the infinities, which JSON
does not have, are written `null`.

## Written in the program

Where a JSON is wanted, what is written out is one, with no choice
named:

| Written                 | Is                                         |
| ----------------------- | ------------------------------------------ |
| a number, `7` or `-2.5` | a `.number`, an integer as the float it is |
| `true`, `false`         | a `.bool`                                  |
| `"text"`, or a template | a `.text`                                  |
| `[a, b]`, `[]`          | an `.array`, of each item as a JSON        |
| `[key: value]`, `[:]`   | a `.dict`, of each value as a JSON         |
| `nil`                   | `nil`                                      |

```typescript
let twice(json:JSON):JSON { [json, json] }

let main() {
  let name = "tsugi"
  var json:JSON = [
    "id": 7,
    "tags": ["a", nil, true],
    "about": ["name": .text(name), "note": `made of ${name}`],
  ]
  say("0: ", json)
  json["id"] = 8
  json["more"] = [1.5, [:]]
  say("1: ", json)
  say("2: ", (json["id"] == 8, json["tags"][0] == "a", twice(1)))
}
```

```text
0: {"id":7,"tags":["a",null,true],"about":{"name":"tsugi","note":"made of tsugi"}}
1: {"id":8,"tags":["a",null,true],"about":{"name":"tsugi","note":"made of tsugi"},"more":[1.5,{}]}
2: (true, true, [1,1])
```

- A JSON is wanted where the type says so: a variable or a field
  declared `JSON`, a parameter, what a function returns, an item of a
  `[JSON]`, what is assigned to `json[key]`, and the other side of `==`.
- Only what is written out is made one. `name` above is a variable that
  holds a Text, so its choice is named, `.text(name)`; the template
  beside it is written out, and needs none.
- Where a `JSON?` is wanted, so is a JSON: `let j:JSON? = 1` is
  `.some(1)`. A `nil` there is that of the optional, no JSON at all.
- The compilers do this by calling `JSON::fromIntegerLiteral(7)` and
  the like, which [any type may
  have](literals.md#a-type-made-of-what-is-written-out).

## Reading

| Written                           | Is                                         |
| --------------------------------- | ------------------------------------------ |
| `JSON::parse(text)`               | the value that `text` is, as in JavaScript |
| `JSON::parse(text, strict: true)` | the same, of JSON alone                    |
| `JSON(string: text)`              | the same                                   |
| `JSON(text: text)`                | the same                                   |
| `JSON::fromString(text)`          | the same                                   |
| `answer.toJSON()`                 | the body of a `Response`, read             |

- The text is a `Text` or [`Bytes`](Bytes.md).
- It is JSON as [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259)
  has it, or [JSON5](https://json5.org/), which a program is given by
  people more than JSON is: be liberal in what you take, as Postel's law
  has it. So comments, `//` and `/* */`, are passed; there may be a
  comma after the last value; a key may be a name without quotes,
  `{name: 1}`; a string may be in `'`, with JSON5's escapes; and a
  number may begin with `+` or a point, end with a point, be in
  hexadecimal after `0x`, or be `Infinity` or `NaN`.
- `strict: true` takes JSON alone, as JavaScript's `JSON.parse` does,
  for a program that must turn away what is not: what is JSON5's is a
  syntax error. Its spaces are a space, a tab and the breaks of lines;
  a number may not begin with `0` but for `0` itself, nor a string have
  a control character in it. A byte order mark at the start is passed.
- What is written is JSON alone, whatever was read: be conservative in
  what you give.
- Reading does not fail: text that is not JSON is an `.error` whose
  `.syntax` says where, in bytes from the start, and why.
- An object keeps its keys in the order of the text. A key given twice
  has the last value.
- A `\u` escape of half a pair, and bytes that are not UTF-8, come out
  as U+FFFD.
- Arrays and objects may be 512 deep, one in another.

```typescript
let main() {
  say("0: ", JSON::parse(`[1, 2.5, "three", null]`))
  say("1: ", JSON(string: '{"bytes": true}'))
  say("2: ", JSON::parse("[1, 2").error)
  say("3: ", JSON::parse("{1: 2}").error)
  let five = """
// JSON5: what people write
{
  name: 'tsugi',     // a key without quotes, a string in '
  version: +0.3,
  mask: 0xff,
  tags: ["wasm", "wasi",],
}
"""
  say("4: ", JSON(text: five))
  say("5: ", JSON::parse(five, strict: true).error)
}
```

```text
0: [1,2.5,"three",null]
1: {"bytes":true}
2: some(syntax(5: expected `,` or `]`))
3: some(syntax(1: expected a key))
4: {"name":"tsugi","version":0.3,"mask":255,"tags":["wasm","wasi"]}
5: some(syntax(1: expected a value))
```

## Reaching in

`json[i]` is the value at `i` of an array, and `json[key]` the value of
a key of an object. Neither fails either: where there is no such value
the result is an `.error`, and a subscript of an `.error` is that same
`.error`, so a long way in can be written without a check at each step,
and looked at once at the end. An index below 0 counts from the end, as
of an array: `json[-1]` is the last value.

```typescript
let main() {
  let json = JSON::parse(`{"a": [{"b": 1}, {"b": 2}]}`)
  say("0: ", json["a"][1]["b"])
  say("1: ", json["a"][2]["b"].error)
  say("2: ", json["x"]["y"][0].error)
  say("3: ", json["a"]["b"].error)
  say("4: ", json["a"][0]["b"]["c"].error)
  say("5: ", json["a"][-1]["b"])
}
```

```text
0: 2
1: some(indexOutOfRange(2))
2: some(keyNonexistent("x"))
3: some(notSubscriptable(Array))
4: some(notSubscriptable(Number))
5: 2
```

What a value holds is asked by kind. Each of these is `nil` for a value
of another kind:

| Written        | Type              | Is                                      |
| -------------- | ----------------- | --------------------------------------- |
| `json.bool`    | `Bool?`           | the `Bool`                              |
| `json.number`  | `Float64?`        | the number                              |
| `json.int`     | `Int64?`          | the number, if it is whole and fits     |
| `json.text`    | `Text?`           | the text                                |
| `json.array`   | `[JSON]?`         | the values of an array                  |
| `json.dict`    | `[Text:JSON]?`    | the keys and values of an object        |
| `json.error`   | `JSONError?`      | what went wrong                         |
| `json.isNil`   | `Bool`            | whether it is `null`                    |
| `json.kind`    | `Text`            | `Null`, `Bool`, `Number`, `String`, `Array`, `Object` or `Error` |
| `json.count`   | `Int64`           | how many values an array or an object holds; 0 for the rest |

```typescript
let main() {
  let json = JSON::parse(`{"n": 3, "x": 2.5, "list": [1, 2, 3]}`)
  say("0: ", (json["n"].int, json["x"].int, json["x"].number, json["n"].text))
  say("1: ", (json.kind, json.count, json["list"].kind, json["list"].count))
  var sum = 0.0
  for item in json["list"].array ?? [] { sum += item.number ?? 0.0 }
  say("2: ", sum)
  for (key, value) in json.dict ?? [:] { say("3: ", (key, value.kind)) }
}
```

```text
0: (some(3), nil, some(2.5), nil)
1: ("Object", 3, "Array", 3)
2: 6.0
3: ("n", "Number")
3: ("x", "Number")
3: ("list", "Array")
```

A `JSONError` is one of five:

| Choice                      | Says                                         |
| --------------------------- | -------------------------------------------- |
| `.syntax(Text)`             | the text is not JSON: where and why          |
| `.indexOutOfRange(Int64)`   | the array is not that long                   |
| `.keyNonexistent(Text)`     | the object has no such key                   |
| `.notSubscriptable(Text)`   | the value has no `[]` of that sort: its kind |
| `.notArithmetic(Text)`      | the value is no number: its kind, see [Arithmetic](#arithmetic) |

## Changing

`json[i] = value` and `json[key] = value` assign, to a `var`.

- An array grows to hold index `i`, with `null` before it. One that is
  before its first, `json[-3]` of two values, is not assigned to.
- An object gets the key if it has none.
- What is `null`, or the `.error` of a value that was not there, becomes
  an array or an object first: `json["a"]["b"][0] = x` makes all three if
  it has to.
- A value of another kind, a number or a string, is left as it is: the
  assignment does nothing.
- `json.removed(key)` is the object without the key.
- A value is not changed into one of another kind: the variable, or the
  place it is at, is assigned the new one, `json = .array([])` or
  `json["count"] = nil`.

```typescript
let main() {
  var json:JSON = nil
  json["user"]["name"] = "ada"
  json["user"]["langs"][1] = "tsugi"
  json["count"] = 0
  json["count"] += 1
  say("0: ", json)
  json["count"]["x"] = true
  say("1: ", json["count"])
  say("2: ", json.removed("user"))
}
```

```text
0: {"user":{"name":"ada","langs":[null,"tsugi"]},"count":1}
1: 1
2: {"count":1}
```

## Arithmetic

`+`, `-`, `*`, `/`, `%` and `**`, and `-` and `+` before a value, work on
the numbers of a JSON, and so do `+=` and the others.

```typescript
let main() {
  var json = JSON(text: `{"count": 7, "rate": 0.5, "name": "ada"}`)
  json["count"] += 1
  json["rate"] *= json["count"]
  say("0: ", json)
  say("1: ", (json["count"] / 3, json["count"] % 3, json["rate"] ** 2))
  say("2: ", (json["name"] + 1).error)
}
```

```text
0: {"count":8,"rate":4,"name":"ada"}
1: (2.6666666666666665, 2, 16)
2: some(notArithmetic(String))
```

- A number is a float, so it is worked out as floats are: `1 / 0` is
  infinite, which JSON writes `null`.
- A number beside a JSON is made one, written out or not: `json + 1`,
  `json * x` of a `Float64` `x`.
- Any other kind is not added: the result is
  `.error(.notArithmetic(kind))`, of the first that is not a number. An
  `.error` is handed on, and nothing stops the program. `+` does not
  join strings.

## Writing

| Written                           | Is                                      |
| --------------------------------- | --------------------------------------- |
| `JSON::stringify(json)`           | its text on one line, as a `Text`       |
| `JSON::stringify(json, space: 2)` | spread out, two spaces a level          |
| `json.toText()`                   | `JSON::stringify(json)`                 |
| `json.toText(space: 2)`           | `JSON::stringify(json, space: 2)`       |

`say(json)` and `` `${json}` `` write the same text, as for every
[`Textable`](trait.md#the-standard-traits) type. An `.error` is written
`null`: ask for `.error` to see it.

```typescript
let main() {
  let json = JSON::parse(`{"a": [1, {"b": null}], "c": "\\u00e9\\n"}`)
  say("0: ", JSON::stringify(json))
  say("1: ", json.toText(space: 2))
}
```

```text
0: {"a":[1,{"b":null}],"c":"é\n"}
1: {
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
in the same order, objects whatever the order of their keys. A `JSON` is
[`Hashable`](Dict.md#keys) as well, so one can be the key of a map or an
element of a set: equal ones are one key, but for a number of `0.0` and
one of `-0.0`, which are two, as [float keys](Dict.md#float-keys) are.

```typescript
let main() {
  let a = JSON::parse(`{"x": 1, "y": [1, 2]}`)
  let b = JSON::parse(`{"y": [1, 2], "x": 1.0}`)
  say("0: ", a == b)
  say("1: ", a["y"] == JSON::parse("[2, 1]"))
  say("2: ", a["z"] == nil)
}
```

```text
0: true
1: false
2: false
```

## Keys in order

An object keeps its keys in the order they were set, and they are
written in that order. `json.sorted()` is the value with the keys of
every object in it in order, that of their code points, and
`json.sorted(by:)` in the order that a function of two keys gives.

```typescript
let main() {
  let json = JSON::parse(`{"b": 1, "a": {"z": null, "y": 2}, "B": 3}`)
  say("0: ", json.sorted())
  say("1: ", json.sorted(by: { k0, k1 in k0.lowercased() < k1.lowercased() }))
  say("2: ", json)
}
```

```text
0: {"B":3,"a":{"y":2,"z":null},"b":1}
1: {"a":{"y":2,"z":null},"b":1,"B":3}
2: {"b":1,"a":{"z":null,"y":2},"B":3}
```

## Walking

A JSON is a [sequence](Sequence.md) of its keys with their values. Of
an array each `key` is the place of an item, as a `.number`, and of an
object it is the name, as a `.text`, in the order they were set. Any
other value is an empty one.

```typescript
let main() {
  let json = JSON::parse(`{"name": "tsugi", "tags": ["wasm", null]}`)
  for (key, value) in json { say("0: ", (key, value)) }
  for (key, value) in json["tags"] { say("1: ", (key.int ?? -1, value)) }
  say("2: ", json.map({ $0.key.text ?? "" }))
  say("3: ", json["tags"].filter({ !$0.value.isNil }).count)
}
```

```text
0: ("name", "tsugi")
0: ("tags", ["wasm",null])
1: (0, "wasm")
1: (1, null)
2: ["name", "tags"]
3: 1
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
  let json = JSON::parse(`{"a": [1, 2.5, {"b": null}], "c": 4}`)
  say("0: ", json.walk({ _ in 1 }, { node, pairs, depth in
    pairs.reduce(0) { $0 + $1.value }
  }))
  say("1: ", json.walked(visit: {
    if let x = $0.number { .number(x * 2.0) } else { $0 }
  }))
  say("2: ", json.walked(collect: { node, pairs, depth in
    node.rebuilt(pairs.filter { !$0.value.isNil })
  }))
}
```

```text
0: 4
1: {"a":[2,5,{"b":null}],"c":8}
2: {"a":[1,2.5,{}],"c":4}
```

## What it does not have

- No integers apart from floats, and no keys but strings:
  [`SION`](SION.md) has both, and `json.toSION()` and `JSON(sion: value)`
  go between the two.
- No bytes of its own: `json.toSION().toCBOR()` and `.toMsgPack()` are
  [a SION's](SION.md#messagepack-and-cbor), and so is
  [`.toProtobuf()`](SION.md#protocol-buffers).
- No YAML, TOML or property list of its own either:
  `json.toSION().toYAML()` and `SION(toml: text).toJSON()` go
  [by way of a SION](SION.md#yaml-property-lists-and-toml).
- Nothing here stops the program: a wrong step is an `.error`, where
  an array's `[i]` would trap.
