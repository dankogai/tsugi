# Random

Each number type, and `Bool`, has a `random` of its own, and an array can
be shuffled. They draw on the host's random bytes, or on a stream,
`Random::stream(seed: n)`, which the same seed always makes the same.

```typescript
let main() {
  let dice = Random::stream(seed: 2026)
  say("0: ", (0 ..< 10).map { n in I64::random(1 ... 6, using: dice) })
  say("1: ", Bool::random(using: dice), " ", U8::random(using: dice))
  say("2: ", F64::random(using: dice))
  say("3: ", F64::random(from: -1.0, to: 1.0, using: dice))
  var cards = ["A", "K", "Q", "J", "10"]
  cards.shuffle(using: dice)
  say("4: ", cards, " ", cards.picked(using: dice))
  say("5: ", (1 ... 5).shuffled(using: Random::stream(seed: 1)))
  say("6: ", Random::stream(seed: 1).lazy.prefix(2).toArray())
  // Without a stream, from the host's random bytes.
  let roll = I64::random(1 ... 6)
  say("7: ", roll >= 1 && roll <= 6, " ", random() < 1.0)
}
```

```text
0: [6, 1, 3, 3, 3, 1, 5, 4, 6, 1]
1: true 14
2: 0.47480811617064256
3: 0.4984158877332161
4: ["10", "Q", "A", "J", "K"] some("10")
5: [2, 4, 5, 1, 3]
6: [-5480124913605472059, -8846382939111011094]
7: true true
```

## What is random

| Written                              | Is                                                   |
| ------------------------------------ | ---------------------------------------------------- |
| `Bool::random()`                     | `true` or `false`, a coin tossed                     |
| `I64::random()`                      | any `Int64`, and so of each integer type, `I8` to `U64` |
| `I64::random(1 ... 6)`               | one of the integers of the range                     |
| `F64::random()`                      | a number from 0 up to but not 1, and so `F32::random()` |
| `F64::random(from: a, to: b)`        | a number from `a` up to but not `b`                  |
| `random()`                           | `F64::random()`, as JavaScript's `Math.random()`     |
| `xs.shuffle()`                       | puts the array's elements in an order chosen at random |
| `s.shuffled()`                       | a new array of a sequence's elements in such an order |
| `s.picked()`                         | one of a sequence's elements, or `nil` if it has none |
| `xs.pick()`                          | the same of an array, a set or a map, and takes it out |

- Each takes `using: stream` last, and draws on the stream instead of
  the host.
- Every value they can give is as likely as every other: every integer
  of the range, both sides of the coin, every order of the elements, and
  every one of the evenly spaced numbers that a float's significand
  holds between 0 and 1, 2⁵³ of them for a `Float64` and 2²⁴ for a
  `Float32`.
- The range of an integer is any [range](Range.md) of its type: `a ..< b`,
  `a ... b`, `a...` and `...b`. An empty one traps. Without one it is
  the whole type, from `T::min` to `T::max`.
- `from: a, to: b` of a float is `a + (b - a) * F64::random()`, drawn
  again in the rare case that rounding makes it `b`. It traps unless `a`
  is less than `b` and `b - a` is finite.
- An integer of a range is made of the fewest bits that can hold it,
  drawn again where they come to more than the range holds, less than
  half of the times, and never of a remainder, which would make some
  integers more likely than others.
- `random(1 ... 6)` takes the range without a name: `in` is a word of the
  language, and cannot be the name of a parameter.
- `shuffle` is Fisher and Yates's, from the last place down. As `sort`
  and `sorted` are, `shuffle` changes a `var` array and `shuffled` makes a
  new one, of any sequence. So `pick` takes the element it gives out of
  the array, which `picked` leaves as it is: cards are dealt by `pick`.
- `BigInt` has no `random`, as it has no ranges.

## The host

Without a stream, each draws 64 bits from WASI's `random_get`, which asks
the host for bytes fit for a key. Nothing about them can be foretold, and
there is no seed to set: a program that needs its numbers again makes a
stream with a seed.

## Random and its streams

```typescript
struct Random { .state:RandomState^? = nil }
```

`Random` is what each `random` draws on, given as `using:`, and the type
that what is random comes under. `Random()` is the host's random bytes
themselves, what `using:` is when it is left out.
`Random::stream(seed: n)` is a stream of Int64s, one after another, by
xoshiro256**, the generator of Blackman and Vigna: four words of state,
turned over by shifts, rotations and exclusive ors, which passes the
suites of tests of randomness, BigCrush and PractRand. It needs no
multiplication of 128 bits, which WebAssembly lacks, as PCG would.

| Written                       | Is                                                  |
| ----------------------------- | --------------------------------------------------- |
| `Random::stream(seed: n)`     | the stream of the `Int64` seed `n`                  |
| `Random::stream()`            | a stream of a seed from the host's random bytes     |
| `Random()`                    | the host's random bytes themselves                  |
| `g.next()`                    | its next `Int64`                                    |
| `g.lazy`                      | its `Int64`s, one after another for ever: a `Lazy<I64>` |
| `T::random(..., using: g)`    | what `T::random(...)` is, drawn on `g`              |

- The same seed makes the same numbers on any machine and any host,
  compiled to WASI or with `--js`, and in a [`World`](World.md): it is all
  arithmetic of integers. SplitMix64 turns the seed into the four words,
  as xoshiro's makers advise, and they are never all 0.
- `say(g)` writes which it is, `Random()` or `Random(stream)`.
- `Random::stream()` takes its seed, 64 bits, from the host: a stream
  that is not the same twice, and quicker than the host's bytes.
- The copies of a stream share its state: `let h = g` and a function
  given `g` draw on the one stream, and what one draws the others do not
  draw again. So `using: g` changes `g`, though `g` is a `let`.
- `g.lazy` is endless: `prefix`, `prefix(while:)` or a `break` ends a
  walk over it. Each walk draws on the stream.
- An integer, a `Bool` or a float takes one `Int64` from the stream,
  and another each time its bits are drawn again.

## Traps

| Operation                               | Traps when                                   |
| --------------------------------------- | -------------------------------------------- |
| `T::random(range)`                      | the range is empty                           |
| `F64::random(from: a, to: b)`, `F32::random(from: a, to: b)` | `a` is not less than `b`, or `b - a` is not finite |
