# Benchmarks

How fast tsugi is at something, measured against something else.

| File                         | Is                                             |
| ---------------------------- | ---------------------------------------------- |
| [bigint.tsugi](bigint.tsugi) | work for [`BigInt`](../documents/BigInt.md): `bigint.wasm NAME N` does the work `NAME` at the size `N` |
| [bigint.js](bigint.js)       | the same work with the `BigInt` of the JavaScript engine |
| [run.ts](run.ts)             | runs both, the first with each `BigInt`, checks that they say the same, and prints the table below |

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write --allow-run=wasmtime run.ts
```

It needs `deno` and `wasmtime`, and takes about half a minute.

## BigInt

tsugi's `BigInt` is written in tsugi: limbs of 32 bits in an array of the
garbage collector's, a product a limb at a time and by Karatsuba's
method, a quotient by Knuth's algorithm D. A JavaScript engine's is
native code over limbs of 64 bits, with faster methods for large
numbers, and a program built with `--js` has that one in place of
tsugi's. Each piece of work is run four ways:

- **JS**: `bigint.js` in Deno, which is the engine's own `BigInt`;
- **tsugi `--js`**: the wasm that tsugi makes of `bigint.tsugi` with
  `--js`, in the same Deno: tsugi, with the engine's `BigInt`;
- **tsugi in V8**: the wasm it makes without, with tsugi's own `BigInt`,
  in the same Deno;
- **tsugi in wasmtime**: that wasm in `wasmtime run`.

The quickest of five runs counts, and the wasm's times are less what it
takes to start a program that does nothing. The number after a time is
how many times the time of JS it is.

| Work | n | What | JS | tsugi `--js` | | tsugi in V8 | | tsugi in wasmtime | |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| small | 200000 | steps of arithmetic on 127 bits | 10 ms | 19 ms | 1.8x | 81 ms | 7.9x | 263 ms | 25.6x |
| collatz | 2000 | the steps down from 2 ** n - 1 | 1.19 ms | 3.45 ms | 2.9x | 26 ms | 22.1x | 81 ms | 68.4x |
| factorial | 3000 | n! | 0.77 ms | 0.83 ms | 1.1x | 7.04 ms | 9.1x | 26 ms | 33.2x |
| fibonacci | 50000 | the nth, by additions | 16 ms | 16 ms | 1.0x | 80 ms | 4.9x | 326 ms | 19.8x |
| power | 200000 | 3 ** n | 1.25 ms | 1.23 ms | 1.0x | 24 ms | 19.2x | 86 ms | 68.6x |
| multiply | 2000 | 50 products of n bits by n bits | 0.09 ms | 0.02 ms | 0.3x | 0.50 ms | 5.8x | 1.98 ms | 23.1x |
| multiply | 100000 | 50 products of n bits by n bits | 21 ms | 21 ms | 1.0x | 309 ms | 15.0x | 1050 ms | 50.8x |
| square | 100000 | 50 squares of n bits | 17 ms | 16 ms | 1.0x | 297 ms | 17.8x | 1065 ms | 63.7x |
| divide | 2000 | 50 quotients of 2n bits by n bits | 0.18 ms | 0.11 ms | 0.6x | 0.70 ms | 3.9x | 4.56 ms | 25.2x |
| divide | 50000 | 50 quotients of 2n bits by n bits | 19 ms | 19 ms | 1.0x | 296 ms | 15.7x | 1154 ms | 61.2x |
| modpow | 1024 | 5 powers modulo n bits | 3.75 ms | 3.58 ms | 1.0x | 50 ms | 13.4x | 182 ms | 48.5x |
| modpow | 2048 | 5 powers modulo n bits | 24 ms | 24 ms | 1.0x | 346 ms | 14.2x | 1257 ms | 51.4x |
| text | 50000 | n bits as decimal text, 5 times | 2.86 ms | 2.99 ms | 1.0x | 37 ms | 12.8x | 48 ms | 16.6x |
| parse | 50000 | decimal text of n bits read, 5 times | 1.66 ms | 3.56 ms | 2.1x | 21 ms | 12.4x | 54 ms | 32.4x |

Starting a program that does nothing: 0.20 ms in V8, 0.20 ms with `--js`, 5.81 ms in wasmtime.

Measured on an Apple M1 with Deno 2.9.8 (V8 15.0) and wasmtime 51.0.0.

What the numbers say:

- With its own `BigInt`, tsugi takes 4 to 22 times as long as the
  engine does in the same engine. Under wasmtime the same wasm takes 3
  or 4 times as long again for most of the work.
- That gap is least where the numbers are small and the work is mostly
  making them, `small`, `fibonacci` and `factorial`, at 5 to 9 times.
  It is widest for large products, `power`, `square` and `multiply` of
  100000 bits, at 15 to 19 times, where the engine has limbs twice as
  wide and methods past Karatsuba's; and for `collatz`, at 22, where
  every `x & 1` makes the two's complement of the whole number.
- Built with `--js`, tsugi takes the engine's own time wherever the
  numbers are large: 1.0 or 1.1 times. That is 5 to 19 times faster
  than its own `BigInt`. A time of a fifth of a millisecond or less,
  `multiply` and `divide` of 2000 bits, is within what starting the
  program varies by, and the number after it says nothing.
- Where the numbers are small it gains less, since every operation is a
  call out of the module: `small` takes 1.8 times the engine's time and
  `collatz` 2.9, which is 4 and 8 times faster than tsugi's own. Three
  things brought those down from 3 and 5 times. The `BigInt` is the
  engine's value itself, with no struct around it. A number written
  out, `42n` or the `1` of `x & 1`, is made once and kept. And a
  division does not ask first whether it is by zero: the host says so.
- `parse` at 2 times copies the text through the memory, a byte at a
  time, before the engine reads it.
- `modpow` is fair to all: JavaScript has no power with a modulus, so
  `bigint.js` squares and multiplies, as tsugi's `pow` does, and as the
  host does for `--js`.
- Nothing changes under wasmtime: a program built with `--js` does not
  run there, and one built without is as it was.
