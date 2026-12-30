# Benchmarks

How fast tsugi is at something, measured against something else.

| File                         | Is                                             |
| ---------------------------- | ---------------------------------------------- |
| [bigint.tsugi](bigint.tsugi) | work for [`BigInt`](../documents/BigInt.md): `bigint.wasm NAME N` does the work `NAME` at the size `N` |
| [bigint.js](bigint.js), [bigint.py](bigint.py), [bigint.rb](bigint.rb) | the same work with the integers of JavaScript, Python and Ruby |
| [bigint.ts](bigint.ts)       | runs them all, tsugi's with each `BigInt`, checks that they say the same, and prints the table of [bigint.md](bigint.md) |
| [bigint.md](bigint.md)       | how tsugi's [`BigInt`](#bigint) does against those |
| [simd.tsugi](simd.tsugi)     | work for the [vectors](../documents/Vector.md): `simd.wasm WORK SHAPE WAY N` does the work `WORK` on as many numbers as a vector of `SHAPE` holds, one at a time or in the vector |
| [simd.ts](simd.ts)           | runs it both ways, checks that they say the same, and prints the table under [SIMD](#simd) |
| [general/](general/)         | twelve general tasks, each in tsugi, C, Swift, Go, Rust, JavaScript, Python, Ruby and Perl: `TASK.tsugi`, `TASK.c`, `TASK.swift`, `TASK.go`, `TASK.rs`, `TASK.js`, `TASK.py`, `TASK.rb` and `TASK.pl`, and `empty.*`, which does nothing |
| [general.ts](general.ts)     | builds and runs them all, checks that they say the same, and prints the table of [general.md](general.md) |
| [general.md](general.md)     | how tsugi does at [general tasks](#general-tasks) against those languages |
| [compilers.ts](compilers.ts) | builds those tasks and tsugi's compiler once and runs them in wasmtime, in V8 and as native programs, and prints how long each took, its memory, and what it took to make |
| [compilers.md](compilers.md) | how [wasmtime, V8 and native](#wasmtime-v8-and-native) do against each other |
| [dictandset.tsugi](dictandset.tsugi) | work for the maps and sets of [critBitTree](../modules/critBitTree.md) and [hashTrie](../modules/hashTrie.md) and the built-in ones: `dictandset.wasm N RUNS [memory]` |
| [dictandset.ts](dictandset.ts) | builds it, runs it in wasmtime and V8, checks that every kind says the same, and prints the tables of [dictandset.md](dictandset.md) |
| [arrayvslinkedlist.tsugi](arrayvslinkedlist.tsugi) | work for the [`LinkedList<T>`](../modules/linkedlist.md) and the built-in `[T]`: `arrayvslinkedlist.wasm RUNS N...` |
| [arrayvslinkedlist.ts](arrayvslinkedlist.ts) | builds it, runs it in wasmtime and V8, checks that both say the same, and prints the tables of [arrayvslinkedlist.md](arrayvslinkedlist.md) |
| [arrayvslinkedlist.md](arrayvslinkedlist.md) | how those [two](arrayvslinkedlist.md) do against each other |
| [dictandset.md](dictandset.md) | how those [maps and sets](dictandset.md) do against each other |

## BigInt

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run bigint.ts
```

Arithmetic on integers of any size, eleven kinds of it, with tsugi's own
`BigInt`, the one that a program built with `--js` has, and those of
JavaScript, Python and Ruby. It takes about 40 seconds.
[bigint.md](bigint.md) has the table, the machine, and what the numbers
say: with `--js`, tsugi takes the JavaScript engine's own time at most of
it, and is faster than Python and Ruby at all of it; its own `BigInt`
takes 3 to 19 times the engine's time in V8, and is slower than Python's
and Ruby's at most of it.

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
Go, Rust, JavaScript, Python, Ruby and Perl, and tsugi run in
wasmtime, in V8 and as a native program. It takes about sixteen minutes.
[general.md](general.md) has the table, the machine, and what the
numbers say: in V8, tsugi takes as long as C at calls, 1.6 times C's
time at sorting, less than C at making trees and at regular
expressions, 1.1 to 1.7 at floats in loops, 1.2 at JSON, 1.4 at
building a string, 1.7 at a sieve, 1.8 at floats in structs and 7.5 at
words; wasmtime takes 1 to 4 times as long as V8. Made native, tsugi takes
1.3 times C's time in the mean.

## wasmtime, V8 and native

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env compilers.ts
```

The same wasm in wasmtime, in V8 and made a native program by
[tsugi-native](https://github.com/dankogai/tsugi-native): the twelve general
tasks and tsugi's own compiler. [compilers.md](compilers.md) has the tables:
native is 1.8 times as fast as wasmtime and about as fast as V8 once that is
warm, and wants a C compiler to make it.
