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
| fib | `fib(38)`, by two calls for each: function calls | 126 ms | 1.0x | 444 ms | 3.5x | 268 ms | 2.1x | 158 ms | 1.3x | 396 ms | 3.1x | 3.04 s | 24x |
| nbody | five bodies, 10^6 steps: float arithmetic, struct fields | 50 ms | 1.0x | 1.10 s | 22x | 311 ms | 6.2x | 116 ms | 2.3x | 73 ms | 1.5x | 3.66 s | 73x |
| binarytrees | trees of depth 16 made and thrown away: allocation | 291 ms | 1.0x | 144 ms | 0.5x | 50 ms | 0.2x | 507 ms | 1.7x | 122 ms | 0.4x | 2.16 s | 7.4x |
| sort | 10^6 integers of 32 bits sorted by the standard sort | 92 ms | 1.0x | 795 ms | 8.6x | 158 ms | 1.7x | 113 ms | 1.2x | 398 ms | 4.3x | 585 ms | 6.4x |
| wordcount | 2 * 10^6 words joined, split and counted in a map | 47 ms | 1.0x | 712 ms | 15x | 387 ms | 8.3x | 444 ms | 9.5x | 407 ms | 8.7x | 1.70 s | 36x |
| json | 10^5 records written as JSON, read, walked, written again | 222 ms | 1.0x | 3.73 s | 17x | 739 ms | 3.3x | 945 ms | 4.2x | 91 ms | 0.4x | 825 ms | 3.7x |

Starting a program that does nothing: 1.96 ms C, 5.05 ms tsugi in
wasmtime, 0.10 ms tsugi in V8, 1.97 ms Swift, 32 ms JS, 14 ms Python.

Measured on an Apple M1 with:

- C: Apple clang version 21.0.0 (clang-2100.5.3.3)
- tsugi in wasmtime: tsugi 0.4.2 (4e1db03, with a float as text made
  faster), wasmtime 51.0.0
- tsugi in V8: Deno 2.9.9 (V8 15.8.62.23-rusty)
- Swift: Apple Swift version 6.4.4 (swiftlang-6.4.4.3.6 clang-2100.5.3.3)
- JS: Node v26.15.0
- Python: Python 3.15.2

Times of one run and the next differ by as much as a fifth: an earlier
run had `fib` at 150 ms in C and 540 ms in wasmtime.

## What the numbers say

- The same wasm runs 1.7 to 5 times faster in V8 than in wasmtime. V8
  puts small functions in place where they are called, and wasmtime
  calls them, as the [SIMD](README.md#simd) numbers show: in tsugi `+`
  and `-` of integers, which check for overflow, are such functions,
  and so is the function that `sort` compares with. wasmtime's other
  collector, `-C collector=copying`, changes nothing: it is not the
  garbage collector.
- In V8, tsugi is about 2 times C's time at calls and sorting, `fib`
  and `sort`, and faster than Node at both: its types are known before
  it runs. In wasmtime it is 3.5 and 8.6 times.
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
- `wordcount` is 8.3 times C's time in V8, as Swift and Node are, and
  15 in wasmtime. It was 11 and 39 until `Bytes.splitted` and `joined`
  were made faster. `splitted` looked for each separator with
  `findFrom`, which gave an optional for each piece and compared a byte
  at a time through a function: 0.98 s in wasmtime for these two million
  words, and 0.24 now, as long as a loop written by hand. `joined` put
  the parts together by halves, a `++` for each, and took 0.23 s; it
  makes Bytes of the whole length once now and copies each part into
  them, in 0.04.
- `json` is 3.3 times C's time in V8, less than Swift's 4.2, and 17 in
  wasmtime. It was 7.4 and 36 until a float as text was made faster.
  Each was written by the long way, of exact decimal digits of 2^e
  multiplied out in limbs, some 3 microseconds for `1.0` too, and the
  document has 400,001 numbers, written twice: an array of 400,000
  numbers took 1.8 s to write, and one of as many strings 0.07. A float
  that 15 digits or fewer write takes a quicker way now, 0.19 s for that
  array; one of 17 digits, as 1/3, still takes the long way, some 3
  microseconds. JavaScript's `JSON` is the engine's own code, and takes
  less than half of C's time with its small reader and writer.
- Without the larger heap that `bin/tsugi run` gives a program, wasmtime
  begins with a small one and the program waits while it grows:
  `wordcount` takes 2.2 s rather than 0.74, `json` 4.3 rather than 3.8,
  `binarytrees` 0.21 rather than 0.14.
- Starting a program costs wasmtime 5 ms and V8, in the process that is
  already running, a tenth of a millisecond. Node takes 32 ms and
  Python 14 to start, which the times above leave out.
- Python is 3.7 to 73 times C's time; its own JSON and sort are C, which
  is why those two are its nearest.
