# modules

Modules that are not the standard library: small, of use, and examples of
how a module is written. Each is a file named in lower case that exports
types named with a capital. [module.md](../documents/module.md#the-modules-in-modules)
shows them at work.

| File                                           | Exports           | Is                                         |
| ---------------------------------------------- | ----------------- | ------------------------------------------ |
| [`bignum.tsugi`](bignum.tsugi)                 | `BigFloat`        | floating-point numbers of any precision    |
| [`csv.tsugi`](csv.tsugi)                       | `CSV`, `CSVError` | rows of fields, read and written, RFC 4180 |
| [`prime.tsugi`](prime.tsugi)                   | `Primality`, and `n.isPrime` of every integer | whether an integer is prime, and the primes beside it |
| [`rational.tsugi`](rational.tsugi)             | `Rational`, `BigRat`, and `n.over(d)` of every integer | fractions of any integer type |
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

## Rational

`Rational<I>` is `num / den`, two integers of one type, `I`. `BigRat` is
`Rational<BigInt>`, which holds a fraction of any size and is a
`FloatingPoint`: whatever takes a float type takes it.

| Written                          | Is                                                          |
| -------------------------------- | ----------------------------------------------------------- |
| `n.over(d)`                      | `n / d` in lowest terms, with the sign in the numerator: `6.over(-4)` is `(-3/2)` |
| `1.over(0)`, `0.over(0)`         | an infinity, `(1/0)`, and nan, `(0/0)`                      |
| `Rational(num: n, den: d)`       | the two as they are; `==`, `<` and hashes go by value all the same |
| `.num` `.den` `.whole`           | the two parts, and the number without its fraction          |
| `x + y` `-` `*` `/` `%`          | exactly; beside an integer too, `x + 1`. Where a part does not fit `I`, it traps |
| `x == y`, `x < y`                | exactly, with no product that could fail to fit             |
| `x.floor()` `.ceil()` `.trunc()` `.round()` | a whole number, of the same type                 |
| `x.f64`, `x.bigRat`              | the nearest `F64`, and the same number as a `BigRat`        |
| `x.isNaN` `.isInfinite` `.isFinite` `.isZero` `.signum` | what it is                           |

and of a `BigRat`:

| Written                          | Is                                                          |
| -------------------------------- | ----------------------------------------------------------- |
| `BigRat(text: "0.1")`            | `(1n/10n)`: the number written, exactly, or nan. `"1/3"`, `"1.5e-3"` and `"0x1.8p1"` are read too |
| `BigRat::parse(text)`            | a `BigRat?`, `nil` for what is no number                    |
| `BigRat(f64: 0.1)`               | a `F64` exactly, `(3602879701896397n/36028797018963968n)`   |
| `sqrt(x)`, `sin(x)`, `atan2(y, x)`, ... | all the functions of a `FloatingPoint`: exactly where a root or a power is rational, and else the nearest of `precision` bits |
| `x.sqrt(precision: 256)`         | to as many bits, and so are the others of one number        |
| `x.pow(to: y, precision: 256)`, `y.atan2(over: x, precision: 256)` | and those of two          |
| `x.round(precision: 24)`         | the nearest with so many significant bits                   |
| `BigRat::pi`, `BigRat::piTo(256)`, `BigRat::ln2To(256)` | pi, to `precision` or as many bits, and the natural logarithm of 2 |

`precision` is a variable of the module, 128 at first:
`rational.precision = 256` after `use rational from './modules/rational.tsugi'`.

- `x ** n` of a whole `n` is exact while it comes to 65,536 bits or fewer,
  and `x.power(n)` always.
- There is one 0, without a sign, and nan equals nothing. `a <= b` is
  `!(b < a)`, as of every type of a program's, so it is true with a nan.
- No finite `BigRat` is the greatest or the least above 0, so
  `BigRat::greatestFiniteMagnitude` is the infinity and the least ones 0.

## BigFloat

A `BigFloat` is `mantissa * 2 ** scale`, of a `BigInt` and an `I64`. It is a
`FloatingPoint`, so whatever takes a float type takes it. `bignum.tsugi` uses
`rational.tsugi`, which must be beside it.

| Written                          | Is                                                          |
| -------------------------------- | ----------------------------------------------------------- |
| `let x:BigFloat = 2`, `= 0.5`    | a number written out; `0.1` is the nearest `F64` to a tenth |
| `BigFloat(text: "0.1")`          | the nearest to a tenth of `BigFloat::precision` bits, or nan. `BigFloat::parse(text)` is a `BigFloat?` |
| `BigFloat(f64: x)`, `BigFloat(bigInt: n)`, `BigFloat(bigRat: r)` | made of other numbers: the first two exactly |
| `BigFloat::precision = 256`      | the significant bits of what is rounded, 128 unless it is set |
| `x + y` `-` `*` `%`              | exactly, however many bits that takes                       |
| `x / y`, `sqrt(x)`, `sin(x)`, `x ** y`, ... | the nearest of `BigFloat::precision` bits        |
| `x.sqrt(precision: 64)`, `x.divided(by: y, precision: 64)` | the same to as many bits, as of a `BigRat` |
| `x.round(precision: 24)`         | the nearest with so many significant bits                   |
| `x.shifted(by: n)`               | `x * 2 ** n`                                                |
| `x.f64` `x.bigRat` `x.whole`     | the nearest `F64`, the same as a `BigRat`, and without its fraction |
| `x.signum` `x.exponent` `x.significand` | three whole numbers that make it, `signum * significand * 2 ** exponent` |
| `` `${x}` ``, `x.hex`            | the fewest digits that read back as it, `1.41421356237309504880168872420969807857`; and exactly, `+0x1.8p+1` |

- After many products, `x.round(precision: 128)` drops the bits that are of no
  more use: each product has those of both its factors.
- There is one 0, without a sign, and nan equals nothing. `a <= b` is
  `!(b < a)`, so it is true with a nan.
- Past 2^(2^61) a number is an infinity, and one over that 0. The sine of an
  angle past 2^65536 is nan.

## Prime

| Written                | Is                                                                    |
| ---------------------- | --------------------------------------------------------------------- |
| `n.isPrime`            | whether `n` is prime, for `n` of any integer type or a `BigInt`       |
| `n.isSurelyPrime`      | a `Primality`: `.isPrime`, and `.isProbable` where that is not proven |
| `n.isProbablePrime`    | the Baillie-PSW test alone                                            |
| `n.nextPrime`          | the least prime above `n`; it traps where none fits the type          |
| `n.prevPrime`          | the greatest below `n`, or `nil`                                      |
| `I64::primes`          | the primes of a type in order, a `Lazy`: `for p in U8::primes`        |

- The answer is proven below 3,317,044,064,679,887,385,961,981 and for a
  number one less than a power of 2, and so is each `false`. Any other `true`
  has passed the Baillie-PSW test, which no composite is known to pass.
- The tests use the same bases each time, so they are not for a number that
  an adversary chose.

`rational.tsugi`, `bignum.tsugi` and `prime.tsugi` follow Dan Kogai's
[swift-bignum](https://github.com/dankogai/swift-bignum) and
[kelvin](https://github.com/dankogai/kelvin).
