# Benchmarks

How fast tsugi is at something, measured against something else.

| File                         | Is                                             |
| ---------------------------- | ---------------------------------------------- |
| [bigint.tsugi](bigint.tsugi) | work for [`BigInt`](../documents/BigInt.md): `bigint.wasm NAME N` does the work `NAME` at the size `N` |
| [bigint.js](bigint.js)       | the same work with the `BigInt` of the JavaScript engine |
| [run.ts](run.ts)             | runs both, checks that they say the same, and prints the table below |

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
numbers. Each piece of work is run three ways:

- **JS**: `bigint.js` in Deno, which is the engine's own `BigInt`;
- **tsugi in V8**: the wasm that tsugi makes of `bigint.tsugi`, in the
  same Deno;
- **tsugi in wasmtime**: the same wasm in `wasmtime run`.

The quickest of five runs counts, and the wasm's times are less what it
takes to start a program that does nothing. The number after a time is
how many times the time of JS it is.

| Work | n | What | JS | tsugi in V8 | | tsugi in wasmtime | |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| small | 200000 | steps of arithmetic on 127 bits | 9.91 ms | 81 ms | 8.1x | 252 ms | 25.4x |
| collatz | 2000 | the steps down from 2 ** n - 1 | 1.18 ms | 25 ms | 21.1x | 78 ms | 65.9x |
| factorial | 3000 | n! | 0.76 ms | 6.88 ms | 9.1x | 24 ms | 32.2x |
| fibonacci | 50000 | the nth, by additions | 15 ms | 77 ms | 5.2x | 316 ms | 21.3x |
| power | 200000 | 3 ** n | 1.22 ms | 23 ms | 19.0x | 83 ms | 67.6x |
| multiply | 2000 | 50 products of n bits by n bits | 0.08 ms | 0.51 ms | 6.1x | 1.93 ms | 23.3x |
| multiply | 100000 | 50 products of n bits by n bits | 20 ms | 293 ms | 14.7x | 996 ms | 49.9x |
| square | 100000 | 50 squares of n bits | 16 ms | 285 ms | 17.8x | 1024 ms | 64.2x |
| divide | 2000 | 50 quotients of 2n bits by n bits | 0.17 ms | 0.62 ms | 3.6x | 2.43 ms | 14.2x |
| divide | 50000 | 50 quotients of 2n bits by n bits | 18 ms | 288 ms | 15.7x | 1117 ms | 61.0x |
| modpow | 1024 | 5 powers modulo n bits | 3.50 ms | 48 ms | 13.8x | 175 ms | 49.9x |
| modpow | 2048 | 5 powers modulo n bits | 23 ms | 330 ms | 14.2x | 1212 ms | 52.0x |
| text | 50000 | n bits as decimal text, 5 times | 2.74 ms | 35 ms | 12.8x | 45 ms | 16.5x |
| parse | 50000 | decimal text of n bits read, 5 times | 1.56 ms | 20 ms | 12.6x | 52 ms | 33.0x |

Starting a program that does nothing: 0.18 ms in V8, 4.75 ms in wasmtime.

Measured on an Apple M1 with Deno 2.9.8 (V8 15.0) and wasmtime 51.0.0.

What the numbers say:

- In the same engine tsugi's `BigInt` takes 4 to 21 times as long as
  the engine's own. Under wasmtime the same wasm takes 3 or 4 times as
  long again for most of the work.
- The gap is least where the numbers are small and the work is mostly
  making them, `small`, `fibonacci` and `factorial`, at 5 to 9 times.
- It is widest for large products, `power`, `square` and `multiply` of
  100000 bits, at 15 to 19 times, where the engine has limbs twice as
  wide and methods past Karatsuba's; and for `collatz`, at 21, where
  every `x & 1` makes the two's complement of the whole number.
- `modpow` is fair to both: JavaScript has no power with a modulus, so
  `bigint.js` squares and multiplies as tsugi's `pow` does.
- So a back end that hands `BigInt` to a JavaScript engine would make it
  some 4 to 21 times faster there, and change nothing under wasmtime.
