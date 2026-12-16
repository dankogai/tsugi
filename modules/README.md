# modules

Modules that are not the standard library: small, of use, and examples of
how a module is written. Each is a file named in lower case, with a page of the
same name that tells of it.
[module.md](../documents/module.md) tells how a module is used and written.

| Module                                           | Page                                     | Is                                         |
| ------------------------------------------------ | ---------------------------------------- | ------------------------------------------ |
| [`bignum.tsugi`](bignum.tsugi)                   | [`BigFloat`](bignum.md)                  | floating-point numbers of any precision    |
| [`csv.tsugi`](csv.tsugi)                         | [`CSV`](csv.md)                          | rows of fields, read and written, RFC 4180 |
| [`prime.tsugi`](prime.tsugi)                     | [`n.isPrime`](prime.md)                  | whether an integer is prime, and the primes beside it |
| [`rational.tsugi`](rational.tsugi)               | [`Rational` and `BigRat`](rational.md)   | fractions of any integer type              |
| [`semanticVersion.tsugi`](semanticVersion.tsugi) | [`SemanticVersion`](semanticVersion.md)  | version numbers, read, ordered and bumped  |

From a program at the root of a checkout:

```typescript
use { CSV } from './modules/csv.tsugi'
```

and from anywhere, fetched once into `.tsugi/` and held by `tsugi.lock`, with
whatever modules it uses itself:

```typescript
use { SemanticVersion } from 'https://raw.githubusercontent.com/dankogai/tsugi/main/modules/semanticVersion.tsugi'
```

They are written with `Text` literals, so they are for the compiler in
tsugi, `bin/tsugi`, and not for stage0. Their tests are
`compiler/tests/string/module_*.tsugi`, which `bootstrap/test.sh` runs.

`rational`, `bignum` and `prime` follow Dan Kogai's
[swift-bignum](https://github.com/dankogai/swift-bignum) and
[kelvin](https://github.com/dankogai/kelvin).
