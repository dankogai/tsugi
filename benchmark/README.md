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
| small | 200000 | steps of arithmetic on 127 bits | 9.91 ms | 28 ms | 2.9x | 82 ms | 8.3x | 254 ms | 25.6x |
| collatz | 2000 | the steps down from 2 ** n - 1 | 1.15 ms | 5.32 ms | 4.6x | 25 ms | 21.8x | 78 ms | 67.9x |
| factorial | 3000 | n! | 0.76 ms | 0.92 ms | 1.2x | 6.90 ms | 9.1x | 24 ms | 32.1x |
| fibonacci | 50000 | the nth, by additions | 15 ms | 15 ms | 1.0x | 78 ms | 5.2x | 318 ms | 21.2x |
| power | 200000 | 3 ** n | 1.26 ms | 1.23 ms | 1.0x | 23 ms | 18.4x | 83 ms | 65.9x |
| multiply | 2000 | 50 products of n bits by n bits | 0.08 ms | 0.06 ms | 0.7x | 0.49 ms | 5.8x | 1.54 ms | 18.2x |
| multiply | 100000 | 50 products of n bits by n bits | 20 ms | 20 ms | 1.0x | 293 ms | 14.7x | 1000 ms | 50.1x |
| square | 100000 | 50 squares of n bits | 16 ms | 16 ms | 1.0x | 286 ms | 17.9x | 1029 ms | 64.3x |
| divide | 2000 | 50 quotients of 2n bits by n bits | 0.17 ms | 0.16 ms | 0.9x | 0.63 ms | 3.6x | 2.51 ms | 14.5x |
| divide | 50000 | 50 quotients of 2n bits by n bits | 18 ms | 18 ms | 1.0x | 288 ms | 15.7x | 1123 ms | 61.3x |
| modpow | 1024 | 5 powers modulo n bits | 3.50 ms | 3.40 ms | 1.0x | 48 ms | 13.7x | 176 ms | 50.3x |
| modpow | 2048 | 5 powers modulo n bits | 23 ms | 23 ms | 1.0x | 331 ms | 14.1x | 1221 ms | 52.0x |
| text | 50000 | n bits as decimal text, 5 times | 2.73 ms | 2.86 ms | 1.0x | 35 ms | 12.8x | 45 ms | 16.6x |
| parse | 50000 | decimal text of n bits read, 5 times | 1.54 ms | 3.22 ms | 2.1x | 20 ms | 12.8x | 52 ms | 33.7x |

Starting a program that does nothing: 0.17 ms in V8, 0.15 ms with `--js`, 5.10 ms in wasmtime.

Measured on an Apple M1 with Deno 2.9.8 (V8 15.0) and wasmtime 51.0.0.

What the numbers say:

- With its own `BigInt`, tsugi takes 4 to 22 times as long as the
  engine does in the same engine. Under wasmtime the same wasm takes 3
  or 4 times as long again for most of the work.
- That gap is least where the numbers are small and the work is mostly
  making them, `small`, `fibonacci` and `factorial`, at 5 to 9 times.
  It is widest for large products, `power`, `square` and `multiply` of
  100000 bits, at 15 to 18 times, where the engine has limbs twice as
  wide and methods past Karatsuba's; and for `collatz`, at 22, where
  every `x & 1` makes the two's complement of the whole number.
- Built with `--js`, tsugi takes the engine's own time wherever the
  numbers are large: from 0.7 to 1.2 times, which is the noise of the
  measuring. That is 4 to 18 times faster than its own `BigInt`.
- Where the numbers are small it gains less. Every operation is a call
  out of the module, and so is each number written beside a `BigInt`,
  the `1` of `x & 1`, so `small` takes 3 times the engine's time and
  `collatz` 5, which is still 3 to 5 times faster than tsugi's own. The
  `BigInt` is the engine's value itself, with no struct around it: a
  run with one was 7 to 10 percent slower at these two.
- `parse` at 2 times copies the text through the memory, a byte at a
  time, before the engine reads it.
- `modpow` is fair to all: JavaScript has no power with a modulus, so
  `bigint.js` squares and multiplies, as tsugi's `pow` does, and as the
  host does for `--js`.
- Nothing changes under wasmtime: a program built with `--js` does not
  run there, and one built without is as it was.
