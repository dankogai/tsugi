# wasmtime, V8 and native

A program in tsugi is built into one `.wasm`, and something else makes
machine code of it: wasmtime or V8, a JavaScript engine's, each time that it
is run, or [tsugi-native](https://github.com/dankogai/tsugi-native) once,
beforehand, by way of C and the C compiler of the machine. This is how the
three do with the same tasks, those of [general.md](general.md).

| | wasmtime | V8 | native |
| --- | --- | --- | --- |
| What runs a program | `bin/tsugi run` | `bin/tsugi-js`, or a page | the program itself |
| What has to be there | wasmtime, 60 MB | Deno, Node, Bun or a browser | nothing; a C compiler to make it |
| When the machine code is made | before it runs, and kept | while it runs, better where it runs most | once |
| Who collects the garbage | wasmtime | V8 | a small collector of tsugi-native's |
| `--js`, `fetch` | no | yes | no |
| A sandbox around it | yes | yes | no |

## In short

- **native** is 1.8 times as fast as wasmtime, and starts the soonest, in 3 ms.
  It wants a C compiler, and 40 seconds of it for the largest program there is.
- **V8** makes code as fast as a C compiler's, once it is warm. It takes some
  20 ms to start, and a short program ends before it is warm.
- **wasmtime** starts in 6 ms and makes its code 7 to 50 times as fast as a C
  compiler does. That code takes nearly twice as long to run.

## The tasks

How many times C's time each takes, less what it takes to start:

| Task | C | wasmtime | V8 | native, clang | native, GCC |
| --- | ---: | ---: | ---: | ---: | ---: |
| fib | 122 ms | 2.3x | 1.0x | 1.3x | 1.1x |
| nbody | 50 ms | 5.7x | 1.8x | 3.4x | 1.7x |
| binarytrees | 292 ms | 0.4x | 0.1x | 0.2x | 0.2x |
| sort | 93 ms | 2.8x | 1.5x | 1.3x | 1.4x |
| wordcount | 48 ms | 8.7x | 7.2x | 5.2x | 5.3x |
| json | 227 ms | 2.0x | 1.2x | 1.1x | 1.1x |
| sieve | 215 ms | 2.1x | 1.6x | 1.3x | 1.3x |
| spectralnorm | 50 ms | 3.6x | 1.6x | 1.8x | 1.7x |
| mandelbrot | 60 ms | 1.1x | 1.1x | 1.0x | 1.0x |
| fannkuch | 151 ms | 2.9x | 1.4x | 1.5x | 1.5x |
| stringbuild | 52 ms | 1.9x | 1.4x | 0.9x | 0.9x |
| regex | 76 ms | 1.5x | 0.7x | 0.6x | 0.6x |
| geometric mean | 1 | 2.3x | 1.2x | 1.3x | 1.2x |

V8's column is that of [general.md](general.md), from another run, with the
wasm of tsugi 0.5.0; the rest are from one run, with that of 0.7. Where the wasm
has changed between them the two cannot be laid side by side: `nbody` took
wasmtime 3.7 times C's time in that run and 5.7 in this, `wordcount` 7.4 and 8.7
and `fannkuch` 2.4 and 2.9. The others are within 0.3.

The first and the last of these came with 0.5.3, where `xs[-1]` began to count
from the end: an index past the end was then moved, and wasmtime no longer knew
`bodies[i]` for the same place each time. Since the version after 0.7.13 one
that cannot be below zero, as that of a `for` from 0, is left as it is. Under
wasmtime 52, `nbody` took 188 ms with 0.5.2, 292 with 0.7.13 and 186 with that,
and `fannkuch`, most of whose indices are `var`s, 383, 451 and 426. `wordcount`
took longer from 0.5.4 on, where `Bytes` became a `[Byte]`.

V8 is warm there: it runs each task again and again in one process, and the
quickest counts. In a process of its own each time, start and all, two of the
tasks took this many times native's time, once each and on a busy machine:

| Task | wasmtime | V8 |
| --- | ---: | ---: |
| regex | 2.4x | 2.3x |
| mandelbrot | 1.1x | 2.7x |

## Starting

A program that prints one line takes 3.0 ms native, 2.7 with GCC, and 6.3 in
wasmtime, which had its code made beforehand. One that does nothing takes some
20 ms in a Deno of its own, and 0.12 in one that is running already.

## tsugi's compiler

The largest program there is in tsugi, 4.3 MB of wasm:

| | wasmtime | native |
| --- | ---: | ---: |
| building itself | 4.5 s | 3.1 s |
| building a hello | 0.42 s | 0.37 s |

V8 was timed beside them once, on a busy machine, where building itself took V8
4.5 s, native 4.6 and wasmtime 6.6, and the smallest program 0.82 s, 0.56 and
0.66. All three made `bootstrap/tsugi.wasm`, byte for byte.

## Memory

The most that each took, as macOS counts it:

| Program | wasmtime | V8 | native |
| --- | ---: | ---: | ---: |
| one that does nothing | 2.5 MB | 12 MB | 1.0 MB |
| mandelbrot | 2.8 MB | 12 MB | 1.2 MB |
| regex | 49 MB | 75 MB | 35 MB |
| the compiler, building itself | 1.5 GB | 1.2 GB | 1.6 GB |

wasmtime is told to begin with a heap of 1 GiB, and of 1.5 for the compiler, and
collects when that is full. native collects when a program has made six times
what it kept the last time, between 32 MB and 1 GB.

## Making the machine code

All of it at once, on a busy machine, so what counts is how many times longer
one takes than another:

| Program | wasm | wasmtime | native, clang | native, GCC | wasmtime's code | native program |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| one that does nothing | 59 bytes | 34 ms | 0.23 s | 0.36 s | 49 KB | 34 KB |
| mandelbrot | 5 KB | 14 ms | 0.34 s | 0.57 s | 73 KB | 36 KB |
| regex | 327 KB | 0.13 s | 4.8 s | 8.6 s | 1.2 MB | 541 KB |
| the compiler | 4.3 MB | 1.3 s | 64 s | 95 s | 14 MB | 7.7 MB |

On a quiet machine clang takes 40 seconds for the compiler. V8 has no such
number: it makes quick code of each function when it is first called, and better
code of those that run much, while the program goes on.

wasmtime's code needs wasmtime to run, and a native program nothing.

## What the numbers say

- wasmtime calls small functions that V8 and C compilers put in place where they
  are called, which is much of why it takes longer. Where nothing is
  called, `mandelbrot`, all of them are as fast as C.
- native and V8 come out about even. V8 is ahead at `fib`, `nbody`,
  `spectralnorm`, by a little at `fannkuch`, and at `binarytrees`, whose trees
  die young, which V8's collector is made for. native is ahead at the other
  seven, the most at `wordcount` and `stringbuild`.
- GCC and clang differ at one task: `nbody` takes GCC's program half as long as
  clang's. GCC takes 1.5 to 1.8 times as long to make a program.
- native is faster than the C at `binarytrees`, `stringbuild` and `regex`. The C
  there is another program, with `malloc` and `regex.h`.

## How it was measured

On an Apple M1, on 2026-12-30 and 31. Each task and the compiler ran several
times, on a quiet machine, and the quickest counts, but for what is said above
to have been timed on a busy one. All printed the same bytes. These numbers were
put together from runs made for other reasons.

- wasmtime 52.0.0, with the tasks compiled ahead
- V8: Deno 2.9.9 for the tasks, and 2.9.10 for the rest (both V8 15.8.62.23)
- native: tsugi-native f0ea475, with Apple clang 21.0.0 and GCC 15.3.0, `-O2`
- C: the same clang, `-O2`

[compilers.ts](compilers.ts) takes all of them anew in one run, each a process
of its own, V8 too:

```sh
cd benchmark
TSUGI_NATIVE=../../tsugi-native/bin/tsugi-native \
  deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env compilers.ts
```

It needs `deno`, `wasmtime` and tsugi-native, already built, and takes a few
minutes, most of them the C compilers' over tsugi's compiler. `GCC=gcc` names
the GCC to use, if it is not `gcc-15`.
