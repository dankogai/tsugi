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
| small | 200000 | steps of arithmetic on 127 bits | 10 ms | 31 ms | 3.0x | 89 ms | 8.7x | 266 ms | 26.1x |
| collatz | 2000 | the steps down from 2 ** n - 1 | 1.16 ms | 5.71 ms | 4.9x | 27 ms | 22.9x | 84 ms | 72.2x |
| factorial | 3000 | n! | 0.96 ms | 1.19 ms | 1.2x | 7.67 ms | 8.0x | 28 ms | 29.1x |
| fibonacci | 50000 | the nth, by additions | 16 ms | 16 ms | 1.0x | 82 ms | 5.1x | 330 ms | 20.6x |
| power | 200000 | 3 ** n | 1.25 ms | 1.31 ms | 1.0x | 25 ms | 20.1x | 87 ms | 70.0x |
| multiply | 2000 | 50 products of n bits by n bits | 0.09 ms | 0.11 ms | 1.3x | 0.55 ms | 6.3x | 1.86 ms | 21.6x |
| multiply | 100000 | 50 products of n bits by n bits | 21 ms | 21 ms | 1.0x | 307 ms | 14.7x | 1049 ms | 50.2x |
| square | 100000 | 50 squares of n bits | 17 ms | 17 ms | 1.0x | 299 ms | 18.0x | 1078 ms | 65.0x |
| divide | 2000 | 50 quotients of 2n bits by n bits | 0.20 ms | 0.22 ms | 1.1x | 0.76 ms | 3.9x | 3.17 ms | 16.2x |
| divide | 50000 | 50 quotients of 2n bits by n bits | 22 ms | 24 ms | 1.1x | 311 ms | 14.1x | 1251 ms | 56.5x |
| modpow | 1024 | 5 powers modulo n bits | 4.91 ms | 4.37 ms | 0.9x | 57 ms | 11.5x | 207 ms | 42.1x |
| modpow | 2048 | 5 powers modulo n bits | 27 ms | 27 ms | 1.0x | 349 ms | 13.0x | 1272 ms | 47.3x |
| text | 50000 | n bits as decimal text, 5 times | 2.80 ms | 3.06 ms | 1.1x | 37 ms | 13.1x | 47 ms | 16.9x |
| parse | 50000 | decimal text of n bits read, 5 times | 1.61 ms | 3.37 ms | 2.1x | 21 ms | 12.9x | 54 ms | 33.8x |

Starting a program that does nothing: 0.14 ms in V8, 0.14 ms with `--js`, 5.75 ms in wasmtime.

Measured on an Apple M1 with Deno 2.9.8 (V8 15.0) and wasmtime 51.0.0.

What the numbers say:

- With its own `BigInt`, tsugi takes 4 to 23 times as long as the
  engine does in the same engine. Under wasmtime the same wasm takes 3
  or 4 times as long again for most of the work.
- That gap is least where the numbers are small and the work is mostly
  making them, `small`, `fibonacci` and `factorial`, at 5 to 9 times.
  It is widest for large products, `power`, `square` and `multiply` of
  100000 bits, at 15 to 20 times, where the engine has limbs twice as
  wide and methods past Karatsuba's; and for `collatz`, at 23, where
  every `x & 1` makes the two's complement of the whole number.
- Built with `--js`, tsugi takes the engine's own time wherever the
  numbers are large: from 0.9 to 1.3 times, which is the noise of the
  measuring. That is 4 to 20 times faster than its own `BigInt`.
- Where the numbers are small it gains less. Every operation is a call
  out of the module and makes a struct to hold what comes back, so
  `small` takes 3 times the engine's time and `collatz` 5, which is
  still 3 to 5 times faster than tsugi's own.
- `parse` at 2 times copies the text through the memory, a byte at a
  time, before the engine reads it.
- `modpow` is fair to all: JavaScript has no power with a modulus, so
  `bigint.js` squares and multiplies, as tsugi's `pow` does, and as the
  host does for `--js`.
- Nothing changes under wasmtime: a program built with `--js` does not
  run there, and one built without is as it was.
