# modules

Modules that are not the standard library: small, of use, and examples of
how a module is written. Each is a file named in lower case that exports
types named with a capital. [module.md](../documents/module.md#the-modules-in-modules)
shows them at work.

| File                                           | Exports           | Is                                         |
| ---------------------------------------------- | ----------------- | ------------------------------------------ |
| [`csv.tsugi`](csv.tsugi)                       | `CSV`, `CSVError` | rows of fields, read and written, RFC 4180 |
| [`semanticVersion.tsugi`](semanticVersion.tsugi) | `SemanticVersion` | version numbers, read, ordered and bumped  |

From a program at the root of a checkout:

```typescript
use { CSV } from './modules/csv.tsugi'
```

and from anywhere, fetched once into `.tsugi/` and held by `tsugi.lock`:

```typescript
use { SemanticVersion } from 'https://raw.githubusercontent.com/dankogai/tsugi/main/modules/semanticVersion.tsugi'
```

They are written with `Text` literals, so they are for the compiler in
tsugi, `bin/tsugi`, and not for stage0. Their tests are
`compiler/tests/string/module_*.tsugi`, which `bootstrap/test.sh` runs.

## CSV

| Written                                  | Is                                                             |
| ---------------------------------------- | -------------------------------------------------------------- |
| `CSV::parse(text)`                       | a `Result<[[Text]], CSVError>`: the rows, each of its fields   |
| `CSV::parse(text, separator: '\t')`      | the same of TSV, or of fields between any other byte           |
| `CSV::records(text)`                     | a `Result<[[Text:Text]], CSVError>`: the rows after the first, from the names in it |
| `CSV::write(rows)`                       | the text of `rows`, quoting the fields that need it            |
| `CSV::write(rows, crlf: true)`           | with each line ended by a carriage return and a line feed      |
| `CSVError`                               | `.unclosedQuote(line:)` or `.textAfterQuote(line:)`, Printable |

## SemanticVersion

| Written                                    | Is                                                          |
| ------------------------------------------ | ----------------------------------------------------------- |
| `SemanticVersion::parse("1.2.3-rc.1+b.7")` | a `SemanticVersion?`, `nil` for what semver.org does not allow |
| `SemanticVersion(major: 1, minor: 2, patch: 3)` | one made of its numbers; `prerelease:` and `build:` are `[]` |
| `.major` `.minor` `.patch`                 | its numbers, `I64`                                          |
| `.prerelease` `.build`                     | the identifiers after the `-` and after the `+`, `[Text]`   |
| `v.isPrerelease`                           | whether it has identifiers after a `-`                      |
| `v < w`, `v == w`, `vs.sorted()`           | by precedence: `1.0.0-rc.1 < 1.0.0`, and the build does not count |
| `v.nextMajor()` `v.nextMinor()` `v.nextPatch()` | the next version, as npm's `version` makes it          |
| `` `${v}` ``                               | as it is written                                            |
