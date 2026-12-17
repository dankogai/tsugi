# SemanticVersion

The module `semanticVersion` has the version numbers of [Semantic Versioning
2.0.0](https://semver.org), such as `1.2.3-beta.2+build.7`: read, put in order
and counted up.

```typescript
use { SemanticVersion } from './modules/semanticVersion.tsugi'

let v = SemanticVersion::parse("1.2.3-beta.2+build.7")!
say("0: ", v.major, " ", v.prerelease, " ", v.build, " ", v.isPrerelease)
say("1: ", v < SemanticVersion(major: 1, minor: 2, patch: 3))
say("2: ", v.nextPatch(), " ", v.nextMinor(), " ", v.nextMajor())
say("3: ", SemanticVersion::parse("1.2"), " ", SemanticVersion::parse("v1.2.3"))
```

```text
0: 1 ["beta", "2"] ["build", "7"] true
1: true
2: 1.2.3 1.3.0 2.0.0
3: nil nil
```

## Making one

| Written                                         | Is                                                   |
| ----------------------------------------------- | ---------------------------------------------------- |
| `SemanticVersion::parse(text)`                  | a `SemanticVersion?`, `nil` for what semver.org does not allow |
| `SemanticVersion(major: 1, minor: 2, patch: 3)` | 1.2.3                                                |
| `SemanticVersion(major: 1, minor: 2, patch: 3, prerelease: ["rc", "1"], build: ["7"])` | 1.2.3-rc.1+7 |

- `parse` takes the whole of the text and nothing else: three numbers without
  leading zeros, so neither `1.2`, `v1.2.3` nor `01.2.3`; then perhaps a `-`
  and identifiers joined by dots, and perhaps a `+` and more of them. An
  identifier is of ASCII letters, digits and `-`. One after the `-` that is all
  digits has no leading zeros either.
- A number that does not fit an `I64` is `nil` as well.
- What is made of its numbers is not looked at: `major: -1` is as you say.

## What it has

| Written                          | Is                                                       |
| -------------------------------- | -------------------------------------------------------- |
| `v.major` `v.minor` `v.patch`    | its numbers, `I64`                                       |
| `v.prerelease`                   | the identifiers after the `-`, `[Text]`: `["beta", "2"]` |
| `v.build`                        | those after the `+`                                      |
| `v.isPrerelease`                 | whether there are any after a `-`                        |
| `v.nextMajor()` `v.nextMinor()` `v.nextPatch()` | the next version, with neither of the two |
| `` `${v}` ``                     | the version as it is written                             |

- The next version is what npm's `version` makes it. A version before a release
  is followed by that release, if it is one of the kind asked for:
  `1.3.0-beta`'s `nextMinor()` is `1.3.0`, and that of `1.2.3-beta` is `1.3.0`
  too, as 1.2.3 is no new minor version.

## In order

Versions are `Comparable` by their precedence, so `<`, `sorted()` and the rest
are as semver.org says: by the three numbers; then one before a release comes
before the release; and two of those go by their identifiers, one after the
other, numbers as numbers and before words.

```typescript
use { SemanticVersion } from './modules/semanticVersion.tsugi'

let given = [
  "1.0.0", "1.0.0-rc.1", "1.0.0-beta.11", "1.0.0-beta.2", "0.9.10",
  "1.0.0-alpha",
]
say("0: ", given.map({ SemanticVersion::parse($0)! }).sorted())
let a = SemanticVersion::parse("1.0.0+a")
say("1: ", a == SemanticVersion::parse("1.0.0+b"))

// Whether the version `have` will do where `need` is asked for, as npm's `^`.
let suits(have:SemanticVersion, need:SemanticVersion):Bool {
  !(have < need) && have.major == need.major && !have.isPrerelease
}
let need = SemanticVersion(major: 1, minor: 4, patch: 0)
for t in ["1.3.9", "1.4.0", "1.12.1", "2.0.0"] {
  say("2: ", t, " ", suits(SemanticVersion::parse(t)!, need))
}
```

```text
0: [0.9.10, 1.0.0-alpha, 1.0.0-beta.2, 1.0.0-beta.11, 1.0.0-rc.1, 1.0.0]
1: true
2: 1.3.9 false
2: 1.4.0 true
2: 1.12.1 true
2: 2.0.0 false
```

- **The build does not count**: two versions that differ only after the `+` are
  equal.
- A `SemanticVersion` is not `Hashable`, so it is no key of a map; its text is.

## See also

- [`Sys.md`](../documents/Sys.md): `Sys::version`, the version of tsugi
