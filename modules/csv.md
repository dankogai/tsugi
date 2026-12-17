# CSV

The module `csv` reads and writes rows of fields, separated by commas, as
[RFC 4180](https://www.rfc-editor.org/rfc/rfc4180) has them.

```typescript
use { CSV } from './modules/csv.tsugi'

let text = "name,age\nDan,30\n\"Lee, Ann\",25\n"
say("0: ", CSV::parse(text))
match CSV::records(text) {
  .ok(records) => {
    for r in records { say("1: ", r["name"]!, " is ", r["age"]!) }
  },
  .err(why) => say("1: ", why),
}
print(CSV::write([["word", "said"], ["a,b", "say \"hi\""]]))
```

```text
0: ok([["name", "age"], ["Dan", "30"], ["Lee, Ann", "25"]])
1: Dan is 30
1: Lee, Ann is 25
word,said
"a,b","say ""hi"""
```

## Reading

| Written                             | Is                                                |
| ----------------------------------- | ------------------------------------------------- |
| `CSV::parse(text)`                  | a `Result<[[Text]], CSVError>`: the rows, each an array of its fields |
| `CSV::records(text)`                | a `Result<[[Text:Text]], CSVError>`: a map for each row after the first, whose fields are the names |
| `CSV::parse(text, separator: '\t')` | fields between tabs, TSV, or between any other byte; so of `records` |

- A row ends with a line feed, a carriage return, or the second and then the
  first. After the last row there may be none.
- A field in double quotes may hold separators, line ends and quotes, each of
  those written twice: `"say ""hi"""`.
- A field is a [`Text`](../documents/Text.md), with its blanks as they are.
  Nothing is made a number: `I64(r["age"]!)` does that.
- An empty line is a row of no fields, `[]`.
- Rows need not be of one length. In `records`, a field for which there is no
  name is left out, and so is a name for which there is no field.

## What can be wrong

| `CSVError`                  | Where                                              | As text                              |
| --------------------------- | -------------------------------------------------- | ------------------------------------ |
| `.unclosedQuote(line: n)`   | a field in quotes that begins on line `n` has no end | `line 3: a quote is not closed`    |
| `.textAfterQuote(line: n)`  | after a closing quote there is neither a separator nor a line end | `line 1: text after a closing quote` |

```typescript
use { CSV, CSVError } from './modules/csv.tsugi'

say("0: ", CSV::parse("a,b\n1,\"two"))
say("1: ", CSV::parse("\"a\"b"))
say("2: ", CSV::parse("a\tb\n1\t2", separator: '\t'))
say("3: ", CSV::records("name,age\nDan,30,tall\nBob"))
```

```text
0: err(line 2: a quote is not closed)
1: err(line 1: text after a closing quote)
2: ok([["a", "b"], ["1", "2"]])
3: ok([["name": "Dan", "age": "30"], ["name": "Bob"]])
```

## Writing

| Written                              | Is                                                |
| ------------------------------------ | ------------------------------------------------- |
| `CSV::write(rows)`                   | the `Text` of `rows`, an `[[Text]]`, each row ended by a line feed |
| `CSV::write(rows, crlf: true)`       | each ended by a carriage return and a line feed, as RFC 4180 asks |
| `CSV::write(rows, separator: '\t')`  | with tabs between the fields                      |

- A field is quoted where it holds the separator, a quote or a line end, and
  otherwise not.
- `CSV::parse(CSV::write(rows))` is `.ok(rows)`.

## See also

- [`JSON.md`](../documents/JSON.md) and [`SION.md`](../documents/SION.md), for
  what is more than rows
- [`Result.md`](../documents/Result.md)
