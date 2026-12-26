# Benchmarks

How fast tsugi is at something, measured against something else.

| File                         | Is                                             |
| ---------------------------- | ---------------------------------------------- |
| [bigint.tsugi](bigint.tsugi) | work for [`BigInt`](../documents/BigInt.md): `bigint.wasm NAME N` does the work `NAME` at the size `N` |
| [bigint.js](bigint.js)       | the same work with the `BigInt` of the JavaScript engine |
| [run.ts](run.ts)             | runs both, the first with each `BigInt`, checks that they say the same, and prints the table below |
| [simd.tsugi](simd.tsugi)     | work for the [vectors](../documents/Vector.md): `simd.wasm WORK SHAPE WAY N` does the work `WORK` on as many numbers as a vector of `SHAPE` holds, one at a time or in the vector |
| [simd.ts](simd.ts)           | runs it both ways, checks that they say the same, and prints the table under [SIMD](#simd) |
| [general/](general/)         | twelve general tasks, each in tsugi, C, Swift, Go, Rust, JavaScript, Python, Ruby and Perl: `TASK.tsugi`, `TASK.c`, `TASK.swift`, `TASK.go`, `TASK.rs`, `TASK.js`, `TASK.py`, `TASK.rb` and `TASK.pl`, and `empty.*`, which does nothing |
| [general.ts](general.ts)     | builds and runs them all, checks that they say the same, and prints the table of [general.md](general.md) |
| [general.md](general.md)     | how tsugi does at [general tasks](#general-tasks) against those languages |
| [dictandset.tsugi](dictandset.tsugi) | work for the maps and sets of [critBitTree](../modules/critBitTree.md) and [hashTrie](../modules/hashTrie.md) and the built-in ones: `dictandset.wasm N RUNS [memory]` |
| [dictandset.ts](dictandset.ts) | builds it, runs it in wasmtime and V8, checks that every kind says the same, and prints the tables of [dictandset.md](dictandset.md) |
| [arrayvslinkedlist.tsugi](arrayvslinkedlist.tsugi) | work for the [`LinkedList<T>`](../modules/linkedlist.md) and the built-in `[T]`: `arrayvslinkedlist.wasm RUNS N...` |
| [arrayvslinkedlist.ts](arrayvslinkedlist.ts) | builds it, runs it in wasmtime and V8, checks that both say the same, and prints the tables of [arrayvslinkedlist.md](arrayvslinkedlist.md) |
| [arrayvslinkedlist.md](arrayvslinkedlist.md) | how those [two](arrayvslinkedlist.md) do against each other |
| [dictandset.md](dictandset.md) | how those [maps and sets](dictandset.md) do against each other |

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

## SIMD

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write --allow-run=wasmtime simd.ts
```

It takes about twenty seconds.

A [vector](../documents/Vector.md) of 128 bits holds two `Int64`s, four
`Int32`s and so on, and one instruction works on all of them. Each piece
of work here is done both ways on the same numbers: **scalar** keeps
each number in a variable of its own, two `I64`s for `VI64x2`, and
works on them one at a time in the same loop; **vector** keeps them in
one vector. Each step of the loop is

- **wrap**: `x = x &* a &+ b`, which wraps around;
- **check**: `x = x + a - a`, which would trap if it did not fit;
- **float**: `x = x * a + b`, of floats.

Each is ten million steps, run in V8, in this process, and in wasmtime.
The quickest of five runs counts, less what it takes to start a program
that does nothing. The number after the two times is how many times
faster the vector is.

| Work | Numbers | V8 scalar | V8 vector | | wasmtime scalar | wasmtime vector | |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| wrap | 2 `I64` / `VI64x2` | 17 ms | 61 ms | 0.3x | 16 ms | 62 ms | 0.3x |
| check | 2 `I64` / `VI64x2` | 21 ms | 30 ms | 0.7x | 51 ms | 113 ms | 0.4x |
| wrap | 4 `I32` / `VI32x4` | 46 ms | 15 ms | 3.0x | 21 ms | 26 ms | 0.8x |
| check | 4 `I32` / `VI32x4` | 46 ms | 29 ms | 1.6x | 102 ms | 113 ms | 0.9x |
| wrap | 8 `I16` / `VI16x8` | 62 ms | 15 ms | 4.1x | 42 ms | 27 ms | 1.6x |
| check | 8 `I16` / `VI16x8` | 87 ms | 29 ms | 3.1x | 200 ms | 113 ms | 1.8x |
| wrap | 16 `I8` / `VI8x16` | 108 ms | 36 ms | 3.0x | 83 ms | 48 ms | 1.7x |
| check | 16 `I8` / `VI8x16` | 171 ms | 29 ms | 6.0x | 395 ms | 114 ms | 3.5x |
| float | 2 `F64` / `VF64x2` | 36 ms | 36 ms | 1.0x | 37 ms | 37 ms | 1.0x |
| float | 4 `F32` / `VF32x4` | 36 ms | 36 ms | 1.0x | 37 ms | 37 ms | 1.0x |

Starting a program that does nothing: 0.24 ms in V8, 6.95 ms in wasmtime.

Measured on an Apple M1 with Deno 2.9.8 (V8 15.0) and wasmtime 51.0.0.

What the numbers say:

- A vector pays where there are many lanes and its work is the
  machine's: eight `Int16`s are 3 to 4 times faster in V8 and 1.6 to
  1.8 times in wasmtime, sixteen `Int8`s 3 to 6 times and 1.7 to 3.5.
  A step on a vector takes about the same time whatever its shape; a
  step on the numbers one at a time takes longer the more of them there
  are, and longer still for a size smaller than 64 bits, which is
  wrapped or checked once more after each operation.
- Two `Int64`s gain nothing. The M1 has no instruction that multiplies
  lanes of 64 bits, so `&*` of a `VI64x2` is put together out of
  several, 3 to 4 times slower than two multiplications of numbers.
- WebAssembly multiplies no bytes, so `&*` of sixteen `Int8`s is three
  instructions: two that multiply eight bytes each into lanes of
  sixteen bits, and one that takes the low byte of each. It is 3 times
  faster than the numbers in V8; done lane by lane, as at first, it was
  2.6 times slower.
- `+` and `-` of integers are functions of core.tsugi, which V8 puts in
  place and wasmtime calls. A call costs a vector more than it costs a
  number, for the vectors are saved and loaded around it, and so
  `check` in wasmtime is no faster for four `Int32`s and slower for two
  `Int64`s.
- `float` is no faster either way. Each step waits for the one before,
  and the two numbers wait side by side as the one vector does: what
  is measured is how long a multiplication and an addition take, not
  how many can be done at once. Work on many numbers at once, such as
  arrays of them, is where a vector of floats would tell.

## General tasks

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env general.ts
```

Twelve tasks that programs do every day, `fib`, `nbody`, `binarytrees`,
`sort`, `wordcount`, `json`, `sieve`, `spectralnorm`, `mandelbrot`,
`fannkuch`, `stringbuild` and `regex`, each written in tsugi, C, Swift,
Go, Rust, JavaScript, Python, Ruby and Perl, and tsugi run both in
wasmtime and in V8. It takes about sixteen minutes.
[general.md](general.md) has the table, the machine, and what the
numbers say: in V8, tsugi takes as long as C at calls, 1.6 times C's
time at sorting, less than C at making trees and at regular
expressions, 1.1 to 1.7 at floats in loops, 1.2 at JSON, 1.4 at
building a string, 1.7 at a sieve, 1.8 at floats in structs and 7.5 at
words; wasmtime takes 1 to 4 times as long as V8.
