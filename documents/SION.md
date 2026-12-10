# SION

A `SION` is a value of [SION](https://dankogai.github.io/SION/)'s, a
format that holds what [JSON](JSON.md) holds and more: integers apart
from floats, dates, bytes, and a dictionary whose keys are any value.
Its text looks like a literal of Swift's, or of tsugi's: square brackets
for arrays and dictionaries alike.

```tsugi
let main() {
  var sion = SION::parse("[\"name\": \"tsugi\", \"pi\": 0x1.921fb54442d18p+1]")
  say(sion["name"])
  say(sion["pi"].float ?? 0.0)
  sion["tags"][0] = .string("wasm")
  sion[42] = .bool(true)
  say(sion)
  say(sion["tags"][5].error)
}
```

```text
"tsugi"
3.1415926535897931
["name":"tsugi","pi":0x1.921fb54442d18p+1,"tags":["wasm"],42:true]
some(indexOutOfRange(5))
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
| `.date(F64)`          | seconds since the start of 1970 | `.Date(0x1p+30)`     |
| `.string(String)`     | text                            | `"text"`             |
| `.data(Bytes)`        | bytes                           | `.Data("aGk=")`      |
| `.ext(Bytes)`         | bytes that are the writer's own | `.Ext("1w==")`       |
| `.array([SION])`      | values in a row                 | `[1, 2]`             |
| `.dictionary([SION:SION])` | a value for each key       | `["a": 1]`, `[:]`    |
| `.error(SIONError)`   | what went wrong                 | `nil`                |

```tsugi
let main() {
  let sion:SION = .dictionary([
    .string("id"): .int(7),
    .int(7): .array([.float(1.5), nil, .data('hi')]),
    nil: .date(0.0),
  ])
  say(sion)
  match sion["id"] {
    .int(n) => say(n + 1),
    _ => say("not an integer"),
  }
}
```

```text
["id":7,7:[0x1.8p0,nil,.Data("aGk=")],nil:.Date(0x0p0)]
8
```

- An integer is not the float of the same value: `.int(1) != .float(1.0)`.
- A float is written in hexadecimal, `0x1.8p+1` for 3.0, which loses
  nothing and reads back to the same bits; `nan`, `inf` and `-inf` are
  written so.
- There is no type for a date yet, so a `.date` holds its seconds; and
  `.ext` holds the bytes of [MessagePack](https://msgpack.org/)'s
  extension type, which SION was made to carry.

## Reading

| Written                  | Is                                 |
| ------------------------ | ---------------------------------- |
| `SION::parse(text)`      | the value that `text` is           |
| `SION(string: text)`     | the same                           |
| `SION::fromString(text)` | the same                           |

- The text is a `String` or [`Bytes`](Bytes.md).
- An integer is written in decimal, or after `0x`, `0o` or `0b`. A
  number with a point, an exponent, or `p` and a power of two is a
  float; so is an integer too large for an `Int64`.
- A string is in double quotes, with the escapes of JSON and `\0` and
  `\u{1f600}` besides.
- `//` begins a comment, to the end of its line.
- The commas between values may be left out.
- Reading does not fail: text that is not SION is an `.error` whose
  `.syntax` says where, in bytes from the start, and why.

```tsugi
let main() {
  say(SION::parse("[42, 0x2a, 0b101010, 42.0, 4.2e1]"))
  say(SION::parse("[\"k\": 1 // one\n \"l\": [true nil] ]"))
  say(SION(string: '[:]').kind)
  say(SION::parse("[1: 2, 3]").error)
}
```

```text
[42,42,42,0x1.5p+5,0x1.5p+5]
["k":1,"l":[true,nil]]
Dictionary
some(syntax(8: expected `:` after a key))
```

## Reaching in

`sion[key]` is the value of a key in a dictionary, where the key is a
`String` or any `SION`; `sion[i]`, with an integer, is the value at `i`
of an array, or of the key `i` in a dictionary. Where there is no such
value the result is an `.error`, and a subscript of an `.error` is that
same `.error`.

```tsugi
let main() {
  let sion = SION::parse("[\"a\": [[\"b\": 1], [\"b\": 2]], 3: \"three\"]")
  say(sion["a"][1]["b"])
  say(sion[3])
  let key:SION = .int(3)
  say(sion[key])
  say(sion["a"][2]["b"].error)
  say(sion["x"]["y"].error)
  say(sion[3][0].error)
}
```

```text
2
"three"
"three"
some(indexOutOfRange(2))
some(keyNonexistent("x"))
some(notSubscriptable(String))
```

What a value holds is asked by kind. Each of these is `nil` for a value
of another kind:

| Written           | Type            | Is                                    |
| ----------------- | --------------- | ------------------------------------- |
| `sion.bool`       | `Bool?`         | the `Bool`                            |
| `sion.int`        | `Int64?`        | the integer                           |
| `sion.float`      | `Float64?`      | the float                             |
| `sion.number`     | `Float64?`      | the integer or the float, as a float  |
| `sion.date`       | `Float64?`      | the seconds of a date                 |
| `sion.string`     | `String?`       | the text                              |
| `sion.data`       | `Bytes?`        | the bytes of a `.data`                |
| `sion.ext`        | `Bytes?`        | the bytes of an `.ext`                |
| `sion.array`      | `[SION]?`       | the values of an array                |
| `sion.dictionary` | `[SION:SION]?`  | the keys and values of a dictionary   |
| `sion.error`      | `SIONError?`    | what went wrong                       |
| `sion.isNil`      | `Bool`          | whether it is `nil`                   |
| `sion.kind`       | `String`        | the name of its kind, `Int` or `Dictionary` |
| `sion.count`      | `Int64`         | how many values an array or a dictionary holds |

A `SIONError` is one of four, as a [`JSONError`](JSON.md#reaching-in)
is: `.syntax`, `.indexOutOfRange`, `.keyNonexistent`, which holds the
key as SION writes it, and `.notSubscriptable`.

## Changing

`sion[key] = value` and `sion[i] = value` assign, to a `var`.

- An array grows to hold index `i`, with `nil` before it.
- A dictionary gets the key if it has none; `sion[i] = value` of a
  dictionary sets the key `i`.
- What is `nil`, or the `.error` of a value that was not there, becomes
  a dictionary or an array first.
- A value of another kind is left as it is.
- `sion.removing(key)` is the dictionary without the key, a `SION`.
- A value is not changed into one of another kind: the variable, or the
  place it is at, is assigned the new one, `sion = .int(1)` or
  `sion["count"] = nil`.

```tsugi
let main() {
  var sion:SION = nil
  sion["user"]["name"] = .string("ada")
  sion["user"]["born"] = .date(-4861296000.0)
  sion["primes"][2] = .int(5)
  say(sion)
  let user:SION = .string("user")
  say(sion.removing(user))
}
```

```text
["user":["name":"ada","born":.Date(-0x1.21c17d8p+32)],"primes":[nil,nil,5]]
["primes":[nil,nil,5]]
```

## Writing

| Written                           | Is                                    |
| --------------------------------- | ------------------------------------- |
| `SION::stringify(sion)`           | its text on one line, as a `String`   |
| `SION::stringify(sion, space: 2)` | spread out, two spaces a level        |
| `sion.text()`                     | `SION::stringify(sion)`               |

`say(sion)` writes the same text. An `.error` is written `nil`.

```tsugi
let main() {
  let sion = SION::parse("[\"a\": [1, 1.0, [:]], 2: .Data(\"aGk=\")]")
  say(SION::stringify(sion))
  say(SION::stringify(sion, space: 2))
}
```

```text
["a":[1,0x1p0,[:]],2:.Data("aGk=")]
[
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
`SION` is [`Hashable`](Map.md), which is what lets one be a key, of a
dictionary of its own or of any [map](Map.md).

```tsugi
let main() {
  say(SION::parse("[\"x\": 1, \"y\": 2]") == SION::parse("[\"y\": 2, \"x\": 1]"))
  say(SION::parse("1") == SION::parse("1.0"))
  var seen:[SION:Bytes] = [:]
  seen[SION::parse("[1, 2]")] = 'a pair'
  say(seen[SION::parse("[1,2]")])
}
```

```text
true
false
some(a pair)
```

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

```tsugi
let main() {
  let sion = SION::parse("[\"n\": 1, \"x\": 1.5, 2: .Data(\"aGk=\"), nil: nil]")
  say(sion.toJSON())
  say(JSON::parse("{\"a\": [1, 1.5, 1e300]}").toSION())
}
```

```text
{"n":1,"x":1.5,"2":"aGk=","nil":null}
["a":[1,0x1.8p0,0x1.7e43c8800759cp+996]]
```

## What it does not have

- No conversion from a number or a string written in the program:
  `.int(1)` and `.string("x")` are written out.
- No MessagePack, which SION maps to one for one, and no YAML or
  property list.
- No sorting of keys: they are written in the order they were set.
