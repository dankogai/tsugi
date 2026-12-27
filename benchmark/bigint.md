# BigInt

How fast tsugi's [`BigInt`](../documents/BigInt.md) is against the integers
of JavaScript, Python and Ruby, which have any size too. The work is a
program for each, [bigint.tsugi](bigint.tsugi), [bigint.js](bigint.js),
[bigint.py](bigint.py) and [bigint.rb](bigint.rb), and
[bigint.ts](bigint.ts) runs them and prints the table below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run bigint.ts
```

It needs `deno`, `wasmtime`, `uv` with a CPython, and `ruby`, and takes
about 40 seconds. Names of work after it run that alone, and `--ms` writes
the milliseconds as well.

## The work

Each piece of work has a size, `n`:

- `small`: `n` steps of `x = (x * x + i) % m`, where `m` has 127 bits.
- `collatz`: the steps from `2 ** n - 1` down to 1, halving an even number
  and tripling an odd one and adding 1.
- `factorial`: `n!`, by `n` products.
- `fibonacci`: the `n`th Fibonacci number, by `n` additions.
- `power`: `3 ** n`, by each language's `**`.
- `multiply`: products of two numbers of `n` bits, 50 of 100000 bits and
  2500 of 2000.
- `square`: 50 squares of a number of `n` bits.
- `divide`: quotients of a number of `2n` bits by one of `n`, 50 by 50000
  bits and 1250 by 2000.
- `modpow`: 5 powers modulo a number of `n` bits, with exponents of `n`
  bits, as RSA has them. JavaScript has no power with a modulus, so
  `bigint.js` squares and multiplies, as tsugi's `pow` does and as the
  host does for `--js`. `bigint.py` and `bigint.rb` do the same, and leave
  alone the `pow` with a modulus that Python and Ruby have.
- `text`: a number of `n` bits as decimal text, 5 times.
- `parse`: the decimal text of a number of `n` bits read, 5 times.

Every way must say the same number, or `bigint.ts` stops and says which
differs.

## How it is measured

Each piece of work is run six ways:

| Way | Is |
| --- | --- |
| JS | `bigint.js` in Deno: the `BigInt` of the engine, V8 |
| tsugi `--js` | the wasm made of `bigint.tsugi` with `--js`, in the same Deno: tsugi, with the engine's `BigInt` |
| tsugi in V8 | the wasm made without `--js`, in the same Deno: tsugi's own `BigInt` |
| tsugi in wasmtime | that wasm in `wasmtime run` |
| Python | `bigint.py` in the CPython that `uv run --no-project python` runs |
| Ruby | `bigint.rb` in `ruby` |

The quickest of five runs counts. JS, Python and Ruby time the work alone,
inside the program; the wasm's times are less what it takes to start a
program that does nothing. The table says how many times JS's time each
way took: less is faster.

| Work | n | JS | tsugi `--js` | tsugi in V8 | tsugi in wasmtime | Python | Ruby |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| small | 200000 | 1.0x | 2.0x | 7.2x | 21x | 5.0x | 6.4x |
| collatz | 2000 | 1.0x | 2.6x | 17x | 45x | 3.0x | 5.2x |
| factorial | 3000 | 1.0x | 1.1x | 8.2x | 20x | 3.4x | 3.2x |
| fibonacci | 50000 | 1.0x | 1.0x | 5.4x | 13x | 2.1x | 2.5x |
| power | 200000 | 1.0x | 1.0x | 19x | 42x | 4.9x | 2.8x |
| multiply | 2000 | 1.0x | 1.0x | 8.2x | 18x | 4.5x | 3.8x |
| multiply | 100000 | 1.0x | 1.0x | 15x | 33x | 7.0x | 4.2x |
| square | 100000 | 1.0x | 1.0x | 18x | 39x | 6.7x | 3.6x |
| divide | 2000 | 1.0x | 1.0x | 3.4x | 7.6x | 3.5x | 3.3x |
| divide | 50000 | 1.0x | 1.0x | 13x | 28x | 5.2x | 15x |
| modpow | 1024 | 1.0x | 1.0x | 13x | 29x | 9.5x | 6.5x |
| modpow | 2048 | 1.0x | 1.0x | 13x | 29x | 9.4x | 7.9x |
| text | 50000 | 1.0x | 1.1x | 13x | 15x | 3.3x | 2.9x |
| parse | 50000 | 1.0x | 2.1x | 13x | 24x | 4.1x | 2.9x |

Measured on an Apple M1 with:

- JS, tsugi `--js` and tsugi in V8: Deno 2.9.10 (V8 15.8.62.23-rusty)
- tsugi: 0.7.0
- tsugi in wasmtime: wasmtime 52.0.0
- Python: Python 3.15.2
- Ruby: ruby 4.0.10 (2026-11-19 revision a704b7cd95) +PRISM
  [arm64-darwin25], built without GMP

The table is of the first of two runs, one after the other with nothing
heavy beside them. No number of the second is 4% away from it.

## What the numbers say

- Built with `--js`, tsugi takes the engine's own time, 1.0 or 1.1 times,
  at all but three. That is 3 to 20 times faster than its own `BigInt` in
  the same engine, and it is faster than Python and Ruby at all of this
  work: 1.2 to 10 times as fast as Python, and 1.4 to 15 as Ruby.
- The three are `small`, at 2.0, and `collatz`, at 2.6, where the numbers
  are small and every operation is a call out of the module; and `parse`,
  at 2.1, which copies the text through the memory before the engine
  reads it.
- With its own `BigInt`, which is written in tsugi, tsugi in V8 takes 3 to
  19 times as long as the engine, whose `BigInt` is native code. That one
  has limbs of 64 bits, where tsugi's have 32, and faster methods for
  large numbers.
- The integers of Python and Ruby are written in C, and are faster than
  tsugi's own `BigInt` in V8 at most of this. It is as fast as both at
  `divide` of 2000 bits, and faster than Ruby at `divide` of 50000. It
  takes 1.1 to 1.4 times their time at `small`, and 1.3 to 2.0 at
  `modpow`.
- It is furthest from Python at `collatz`, 5.7 times its time, where every
  `x & 1` makes the two's complement of the whole number, and from Ruby at
  `power`, 6.7 times.
- A square costs JavaScript, Python and Ruby 20 to 31% less than a product
  of the same size. It costs tsugi's own `BigInt` 3% less, which has no
  method of its own for one.
- Ruby's quotients fall behind as they grow: 3.3 times the engine's time
  at 2000 bits, and 15 at 50000. Ruby can be built with GMP, a library for
  large numbers; this one is not, and one that is may do otherwise.
- Under wasmtime the wasm with tsugi's own `BigInt` takes 2 to 3 times as
  long as in V8 for all but `text`, at 1.1, and so 8 to 45 times as long
  as the engine's. A program built with `--js` does not run there.
