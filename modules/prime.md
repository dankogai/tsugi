# Prime

The module `prime` gives every integer, of each [integer
type](../documents/Integers.md) and [`BigInt`](../documents/BigInt.md), the
test of whether it is prime, and the primes beside it; and each type its primes
in order.

```typescript
use prime from './modules/prime.tsugi'

say("0: ", 97.isPrime, " ", 91.isPrime, " ", U8(251).isPrime)
say("1: ", 100.nextPrime, " ", 100.prevPrime, " ", 2.prevPrime)
say("2: ", I64::primes().prefix(10).toArray())
say("3: ", ((1n << 521) - 1).isPrime)
let big = (1n << 200).nextPrime
say("4: 2 ** 200 + ", big - (1n << 200), ", ", big.isSurelyPrime)
```

```text
0: true false true
1: 101 some(97) nil
2: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
3: true
4: 2 ** 200 + 235n, (isPrime: true, isProbable: true)
```

`use prime from ...` is what brings these in. Nothing is called by the name
`prime`: the functions are the integers' own.

## What there is

| Written             | Is                                                                    |
| ------------------- | --------------------------------------------------------------------- |
| `n.isPrime`         | whether `n` is prime; 0, 1 and what is below are not                  |
| `n.isSurelyPrime`   | a `Primality`: `.isPrime`, and `.isProbable` where that is not proven |
| `n.isProbablePrime` | whether it passes the Baillie-PSW test, and nothing more              |
| `n.nextPrime`       | the least prime above `n`                                             |
| `n.prevPrime`       | the greatest prime below `n`, or `nil` of 2 and what is below         |
| `N::primes()`       | the primes of the type `N` in order: a `Lazy<N>`                      |
| `N::primes(from: n)` | those from `n` up, `n` itself if it is one                           |

- All but `primes` are properties, read without `()`.
- `n.nextPrime` is of the type of `n`, and traps where the next one does not
  fit: `I8(127).nextPrime` would be 131. A `BigInt`'s always fits.
- `-5.nextPrime` is `-(5.nextPrime)`, -7; `(-5).nextPrime` is 2.

## The primes in order

`N::primes(from: n)` begins with the least prime that is no less than `n`, and
`N::primes()` with 2. Either ends with the greatest prime of the type, but for
those of `BigInt`, which do not end. It is a
[`Lazy`](../documents/Sequence.md#lazy), so nothing is worked out before it is
asked for, and each walk begins anew.

```typescript
use prime from './modules/prime.tsugi'

for p in U8::primes(from: 235) { say("0: ", p) }
say("1: ", U16::primes().toArray().count)
say("2: ", I64::primes().prefix(while: { $0 < 40 }).toArray())

// Primes two apart, the first five pairs of them.
say("3: ", I64::primes().filter({ ($0 + 2).isPrime }).prefix(5).toArray())

// What a number is made of.
let factors(n:I64):[I64] {
  var (rest, out) = (n, [])
  for p in I64::primes() {
    if p * p > rest { break }
    while rest % p == 0 {
      out.push(p)
      rest = rest / p
    }
  }
  if rest > 1 { out.push(rest) }
  out
}
say("4: ", factors(2026), " ", factors(720), " ", factors(1000003))
```

```text
0: 239
0: 241
0: 251
1: 6542
2: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]
3: [3, 5, 11, 17, 29]
4: [2, 1013] [2, 2, 2, 2, 3, 3, 5] [1000003]
```

## How sure it is

| `n`                                              | Tested by                                     | `true` is |
| ------------------------------------------------ | --------------------------------------------- | --------- |
| below 2^64                                       | Miller and Rabin's test to seven bases that Jim Sinclair found, four below 3,215,031,751 | proven |
| one less than a power of 2, `(1n << p) - 1`      | Lucas and Lehmer's                            | proven    |
| below 3,317,044,064,679,887,385,961,981          | Miller and Rabin's to the 13 primes up to 41, [A014233](https://oeis.org/A014233) | proven |
| any other                                        | Baillie-PSW: Miller and Rabin's to base 2, and a Lucas test with Selfridge's parameters | probable |

- `false` is proven, always.
- No composite number is known to pass the Baillie-PSW test, and none below
  2^64 does, but nobody has proven that there is none. So `n.isPrime` is a
  `Bool` that is `true` of a number that passes, and `n.isSurelyPrime` tells
  whether that is all there is to say: `(isPrime: true, isProbable: true)`.
- `n.nextPrime` and `n.prevPrime` test each odd number in turn in the same ways,
  past 2^64 by Baillie-PSW.
- The bases are the same each time, so somebody may look for a number that
  passes: **do not take a number from a stranger for a prime by this**, as a key
  exchange has to. Nor does it take the same time for every number.

The answers were compared with sympy's, for 2,684 lines of numbers of 2 to 300
bits and their neighbours.

## See also

- [`Integers.md`](../documents/Integers.md) and
  [`BigInt.md`](../documents/BigInt.md), which has `pow(a, b, m)`
- [swift-bignum](https://github.com/dankogai/swift-bignum) and
  [kelvin](https://github.com/dankogai/kelvin), whose tests these are
