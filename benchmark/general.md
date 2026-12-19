# General tasks

How fast tsugi is at what programs do every day, calling functions,
working on floats and structs, making and dropping objects, sorting,
counting words and reading JSON, against C, Swift, JavaScript and
Python. Each task is a program in [general/](general/) for each
language, and [general.ts](general.ts) builds them, runs them and
prints the table below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env general.ts
```

It needs `deno`, `wasmtime`, `clang`, `swiftc`, `node` and `uv` with a
CPython, and takes about three and a half minutes, most of it Python's
and tsugi's own. What it builds goes in `../.build/general/`. Names of
tasks after it run those alone, `--ways=c,wasmtime,v8` those ways alone
(`swift`, `js` and `python` are the others), and `--runs=1` each once.

## The tasks

| Task | Does | Prints |
| --- | --- | --- |
| `fib` | `fib(38)`, each number the sum of two calls | the number |
| `nbody` | the Sun and the four outer planets, 10^6 steps of 0.01 days, as in the Computer Language Benchmarks Game | the energy before and after, to 9 decimals |
| `binarytrees` | complete binary trees of depth 4 to 16 made, walked and dropped, and one of 17, as in the Benchmarks Game | how many nodes each walk met |
| `sort` | 10^6 numbers of 32 bits sorted by the language's own sort | the least, the middle and the greatest, and `h = h * 31 + x` of them all modulo 2^32 |
| `wordcount` | 2 * 10^6 words of one to three syllables joined by spaces into 10 MB of text, split at the spaces and counted in the language's map | how many words, how many different ones, and the ten most frequent, the more frequent first and then by their bytes |
| `json` | 10^5 records, `{"id": 7, "name": "kanoha", "tags": ["su"], "score": 912, "pos": {"x": 3, "y": 140}}`, written as JSON, read back, walked all the way down and written again | the length of both texts, and how many objects, arrays, keys, strings and numbers the walk met, the length of the strings and the sum of the numbers |

- Every program makes its own input, with the same generator:
  `x = x * 1664525 + 1013904223` modulo 2^32, from 42, each language's
  way to wrap around. There are no files to read.
- Every way must print the very same bytes, or `general.ts` stops and
  says which differ.
- Each is written as one would write it in that language, with its own
  library: `qsort`, `Array.prototype.sort` with a function that compares,
  `list.sort()`, `[UInt32].sort()` and tsugi's `xs.sort()`; `split`,
  a `Map`, a `dict`, a `Dictionary` and a `Dict`; `JSON`, `json`,
  Foundation's `JSONSerialization` and tsugi's `JSON`.
- C has no map and no JSON, so `wordcount.c` has a hash table of its own,
  and `json.c` a reader and a writer of its own, which is what JSON is
  but for `\u` escapes past ASCII.
- A tree of tsugi's is a `recursive union` whose leaf, `.leaf`, holds
  nothing and so is made once, as the trees of OCaml and Haskell are in
  the Benchmarks Game. The others make every leaf, as their own entries
  there do: tsugi makes half as many objects.
- `JSONSerialization` keeps no order of keys, so Swift writes the keys
  of an object in an order of its own. The text is as long.
- `fib(38)` rather than `fib(32)`, so that C takes a tenth of a second.
  Most tasks take C from 50 to 300 milliseconds; larger ones would take
  Python and tsugi's `json` too long to run five times.

## How it is measured

Each task is run six ways:

| Way | Is |
| --- | --- |
| C | `TASK.c` built by `clang -O2` |
| tsugi in wasmtime | `TASK.tsugi` built by `bin/tsugi build`, in `wasmtime run -O gc-heap-initial-size=268435456`, as `bin/tsugi run` runs a program |
| tsugi in V8 | the same wasm in the process of `general.ts`, which is Deno's V8, with [host/tsugi.js](../host/tsugi.js) |
| Swift | `TASK.swift` built by `swiftc -O` |
| JS | `TASK.js` in `node` |
| Python | `TASK.py` in the CPython that `uv run --no-project python` runs, with `-P` |

Each runs once first, which is not timed, and then five times. The
quickest of the five counts, less the quickest of a program that does
nothing, `empty.*`, run the same way: what starting a program costs. The
number after a time is how many times C's time it is.

| Task | What | C |  | tsugi in wasmtime |  | tsugi in V8 |  | Swift |  | JS |  | Python |  |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fib | `fib(38)`, by two calls for each: function calls | 122 ms | 1.0x | 433 ms | 3.5x | 263 ms | 2.2x | 156 ms | 1.3x | 387 ms | 3.2x | 3.00 s | 25x |
| nbody | five bodies, 10^6 steps: float arithmetic, struct fields | 49 ms | 1.0x | 1.10 s | 22x | 287 ms | 5.8x | 114 ms | 2.3x | 72 ms | 1.5x | 3.67 s | 75x |
| binarytrees | trees of depth 16 made and thrown away: allocation | 293 ms | 1.0x | 142 ms | 0.5x | 50 ms | 0.2x | 511 ms | 1.7x | 145 ms | 0.5x | 2.23 s | 7.6x |
| sort | 10^6 integers of 32 bits sorted by the standard sort | 99 ms | 1.0x | 813 ms | 8.2x | 161 ms | 1.6x | 114 ms | 1.1x | 424 ms | 4.3x | 613 ms | 6.2x |
| wordcount | 2 * 10^6 words joined, split and counted in a map | 48 ms | 1.0x | 742 ms | 16x | 402 ms | 8.4x | 457 ms | 9.6x | 424 ms | 8.9x | 1.78 s | 37x |
| json | 10^5 records written as JSON, read, walked, written again | 238 ms | 1.0x | 8.53 s | 36x | 1.76 s | 7.4x | 969 ms | 4.1x | 97 ms | 0.4x | 843 ms | 3.5x |

Starting a program that does nothing: 1.93 ms C, 4.99 ms tsugi in
wasmtime, 0.12 ms tsugi in V8, 2.05 ms Swift, 32 ms JS, 15 ms Python.

Measured on an Apple M1 with:

- C: Apple clang version 21.0.0 (clang-2100.5.3.3)
- tsugi in wasmtime: tsugi 0.4.2 (5ddf74b, with `splitted` and `joined`
  made faster), wasmtime 51.0.0
- tsugi in V8: Deno 2.9.9 (V8 15.8.62.23-rusty)
- Swift: Apple Swift version 6.4.4 (swiftlang-6.4.4.3.6 clang-2100.5.3.3)
- JS: Node v26.15.0
- Python: Python 3.15.2

Times of one run and the next differ by as much as a fifth: an earlier
run had `fib` at 150 ms in C and 540 ms in wasmtime.

## What the numbers say

- The same wasm runs 1.6 to 5 times faster in V8 than in wasmtime. V8
  puts small functions in place where they are called, and wasmtime
  calls them, as the [SIMD](README.md#simd) numbers show: in tsugi `+`
  and `-` of integers, which check for overflow, are such functions,
  and so is the function that `sort` compares with. wasmtime's other
  collector, `-C collector=copying`, changes nothing: it is not the
  garbage collector.
- In V8, tsugi is about 2 times C's time at calls and sorting, `fib`
  and `sort`, and faster than Node at both: its types are known before
  it runs. In wasmtime it is 3.5 and 8.2 times.
- `nbody` is 6 times C's time in V8 and 22 in wasmtime, where JS is 1.5
  and Swift 2.3. Each body is a struct, a value, in an array of the
  collector's, and each `bodies[i].vx -= ...` goes through both; why
  that is so much slower than a field of a JavaScript object is not
  measured here.
- `binarytrees` is where tsugi is fastest of all, at half C's time in
  wasmtime and a fifth in V8. It makes half as many objects, see above,
  and a collector that drops a young tree all at once costs less than
  `malloc` and `free` a node at a time. A tree of a `recursive struct`
  with two optional children, which makes every node as the others do,
  takes 0.37 s in wasmtime, 1.3 times C's.
- `wordcount` is 8.4 times C's time in V8, as Swift and Node are, and
  16 in wasmtime. It was 11 and 39 until `Bytes.splitted` and `joined`
  were made faster. `splitted` looked for each separator with
  `findFrom`, which gave an optional for each piece and compared a byte
  at a time through a function: 0.98 s in wasmtime for these two million
  words, and 0.24 now, as long as a loop written by hand. `joined` put
  the parts together by halves, a `++` for each, and took 0.23 s; it
  makes Bytes of the whole length once now and copies each part into
  them, in 0.04.
- `json` is where tsugi is slowest, 7.4 times C's time in V8 and 36 in
  wasmtime, and most of that is the standard library rather than the
  code made of the program. A float written as text takes some 3
  microseconds, a whole number too, and `JSON::stringify` writes every
  number so: an array of 400,000 numbers takes 1.8 s to write, and one
  of as many strings 0.07. The document has 400,001 numbers, and is
  written twice. JavaScript's `JSON` is the engine's own code, and takes
  less than half of C's time with its small reader and writer.
- Without the larger heap that `bin/tsugi run` gives a program, wasmtime
  begins with a small one and the program waits while it grows:
  `wordcount` takes 2.2 s rather than 0.74, `json` 9.2 rather than 8.6,
  `binarytrees` 0.21 rather than 0.14.
- Starting a program costs wasmtime 5 ms and V8, in the process that is
  already running, an eighth of a millisecond. Node takes 32 ms and
  Python 15 to start, which the times above leave out.
- Python is 3.5 to 75 times C's time; its own JSON and sort are C, which
  is why those two are its nearest.
