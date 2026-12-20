# General tasks

How fast tsugi is at what programs do every day, calling functions,
working on floats and structs, making and dropping objects, sorting,
counting words, reading JSON, sieving, working on arrays of floats and on
small arrays, building a string and searching with regular expressions,
against C, Swift, JavaScript and Python. Each task is a program in
[general/](general/) for each language, and [general.ts](general.ts)
builds them, runs them and prints the table below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env general.ts
```

It needs `deno`, `wasmtime`, `clang`, `swiftc`, `node` and `uv` with a
CPython, and takes about five and a half minutes, most of it Python's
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
| `sieve` | the primes below 5 * 10^7 by the sieve of Eratosthenes, over an array of flags | how many there are and the greatest |
| `spectralnorm` | the spectral norm of the Benchmarks Game's matrix cut to 1000 by 1000, by ten steps of the power method | the norm, to 9 decimals |
| `mandelbrot` | which of 1000 by 1000 points from -1.5 - i to 0.5 + i stay within 2 for 50 steps of `z * z + c`, as in the Benchmarks Game | how many do, and `h = h * 31 + b` modulo 2^32 of the bytes of the bitmap |
| `fannkuch` | every permutation of 1 to 10 flipped as in the Benchmarks Game's fannkuch-redux | its checksum and the most flips |
| `stringbuild` | 10^6 numbers from the generator, each written in decimal with a comma after it, into one string | its length and last 32 bytes |
| `regex` | a text of 2 * 10^5 words made as `wordcount`'s, 1 MB, searched by three patterns, and `(su\|me)(no\|ha)` replaced by `$2-$1` | how many matches each pattern has, and the length and first 40 bytes of the text replaced |

- Every program makes its own input, with the same generator:
  `x = x * 1664525 + 1013904223` modulo 2^32, from 42, each language's
  way to wrap around. There are no files to read.
- Every way must print the very same bytes, or `general.ts` stops and
  says which differ.
- Each is written as one would write it in that language, with its own
  library: `qsort`, `Array.prototype.sort` with a function that compares,
  `list.sort()`, `[UInt32].sort()` and tsugi's `xs.sort()`; `split`,
  a `Map`, a `dict`, a `Dictionary` and a `Dict`; `JSON`, `json`,
  Foundation's `JSONSerialization` and tsugi's `JSON`; POSIX's
  `regex.h`, `RegExp`, `re`, Swift's `Regex` and tsugi's `RegExp`.
- `stringbuild` grows a string as each language does: C a buffer of its
  own that it doubles, Swift and JS by `+=`, tsugi by `++=`, and Python
  by putting the parts in a list and joining them once: its `+=` took
  184 s here.
- Python's `sieve` crosses out by slices, `composite[i * i :: i] = ...`,
  and counts with `bytearray.count`: loops of C's, as one would write it.
- `mandelbrot.c` makes each product a statement of its own, so that
  clang does not fuse a multiplication and an addition, rounding once
  where the others round twice, and find other points in the set.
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
nothing, `empty.*`, run the same way: what starting a program costs. C's
column is its time, and each other column how many times C's time that
way took.

| Task | What | C | tsugi in wasmtime | tsugi in V8 | Swift | JS | Python |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| fib | `fib(38)`, by two calls for each: function calls | 122 ms | 3.5x | 2.2x | 1.3x | 3.2x | 24x |
| nbody | five bodies, 10^6 steps: float arithmetic, struct fields | 48 ms | 9.9x | 4.1x | 2.3x | 1.5x | 75x |
| binarytrees | trees of depth 16 made and thrown away: allocation | 289 ms | 0.5x | 0.2x | 1.7x | 0.4x | 7.3x |
| sort | 10^6 integers of 32 bits sorted by the standard sort | 90 ms | 7.7x | 1.8x | 1.2x | 4.3x | 6.2x |
| wordcount | 2 * 10^6 words joined, split and counted in a map | 46 ms | 15x | 8.3x | 9.7x | 8.9x | 36x |
| json | 10^5 records written as JSON, read, walked, written again | 221 ms | 16x | 3.3x | 4.3x | 0.4x | 3.8x |
| sieve | primes below 5 * 10^7 by the sieve of Eratosthenes: loops | 200 ms | 4.2x | 2.7x | 1.9x | 1.4x | 1.0x |
| spectralnorm | a matrix of 1000 by 1000, ten steps: floats in arrays | 49 ms | 8.7x | 2.1x | 1.0x | 1.5x | 79x |
| mandelbrot | 10^6 points, up to 50 steps of z * z + c: floats | 58 ms | 2.4x | 1.1x | 1.0x | 1.1x | 99x |
| fannkuch | every permutation of 10 numbers flipped: small arrays | 149 ms | 7.0x | 2.1x | 1.2x | 1.4x | 22x |
| stringbuild | 10^6 numbers written as text into one string | 49 ms | 5.7x | 4.7x | 1.0x | 2.2x | 4.0x |
| regex | 1 MB of words: three patterns counted, one replaced | 75 ms | 8.7x | 4.1x | 3.4x | 0.3x | 2.3x |

Starting a program that does nothing: 1.84 ms C, 4.92 ms tsugi in
wasmtime, 0.12 ms tsugi in V8, 1.87 ms Swift, 30 ms JS, 14 ms Python.

Measured on an Apple M1 with:

- C: Apple clang version 21.0.0 (clang-2100.5.3.3)
- tsugi in wasmtime: tsugi 0.4.2 (e366b5b), wasmtime 51.0.0
- tsugi in V8: Deno 2.9.9 (V8 15.8.62.23-rusty)
- Swift: Apple Swift version 6.4.4 (swiftlang-6.4.4.3.6 clang-2100.5.3.3)
- JS: Node v26.15.0
- Python: Python 3.15.2

Times of one run and the next differ by as much as a fifth: an earlier
run had `fib` at 150 ms in C and 540 ms in wasmtime.

## What the numbers say

- The same wasm runs 1.2 to 5 times faster in V8 than in wasmtime. V8
  puts small functions in place where they are called, and wasmtime
  calls them, as the [SIMD](README.md#simd) numbers show: in tsugi `+`
  and `-` of integers, which check for overflow, are such functions,
  and so is the function that `sort` compares with. wasmtime's other
  collector, `-C collector=copying`, changes nothing: it is not the
  garbage collector. Nor does its own inlining, `-C inlining=y`, help:
  `nbody` takes twice as long with it.
- In V8, tsugi is about 2 times C's time at calls and sorting, `fib`
  and `sort`, and faster than Node at both: its types are known before
  it runs. In wasmtime it is 3.5 and 7.7 times.
- `nbody` is 4.1 times C's time in V8 and 9.9 in wasmtime, where JS is
  1.5 and Swift 2.3. Each body is a struct, a value, in an array of the
  collector's, and each `bodies[i].vx -= ...` goes through both. It was
  6.3 and 22 until that took fewer calls: it was six, making the array
  and the Body ones that nothing else holds and getting the Body three
  times, and is one now, and reading `a[i]` is no call at all.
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
- `json` is 3.3 times C's time in V8, less than Swift's 4.3, and 16 in
  wasmtime. It was 7.4 and 36 until a float as text was made faster.
  Each was written by the long way, of exact decimal digits of 2^e
  multiplied out in limbs, some 3 microseconds for `1.0` too, and the
  document has 400,001 numbers, written twice: an array of 400,000
  numbers took 1.8 s to write, and one of as many strings 0.07. A float
  that 15 digits or fewer write takes a quicker way now, 0.15 s for that
  array, and one of 17 digits, as 1/3, Grisu3's, under a microsecond;
  the long way is left for the one in two hundred or so of which Grisu3
  cannot be sure. JavaScript's `JSON` is the engine's own code, and takes
  less than half of C's time with its small reader and writer.
- At floats in loops tsugi is as fast as JS in V8: `mandelbrot` 1.1
  times C's time, as Node and Swift are, and `spectralnorm` 2.1, where
  Node is 1.5. In wasmtime they are 2.4 and 8.7: `mandelbrot` calls no
  function in its loop, and `spectralnorm` calls `a(i, j)` 4 * 10^7
  times, which works out the element with integer `+` and `*`, calls too.
- `fannkuch`, small arrays read and written in place, is 2.1 times C's
  time in V8, where Node is 1.4 and Swift 1.2, and 7 in wasmtime.
- `sieve` is 2.7 times C's time in V8 and 4.2 in wasmtime, in a run of
  its own after `for` over a stride was made faster. It was 4.8 and 23:
  `for j in (i * i ..< n).stride(by: i)` called the stride's iterator, a
  closure, for each integer, and took 6.06 s in wasmtime. A stride of
  Int64 is counted through now as an array is, in 0.86 s, as long as a
  `while` loop. Python is as fast as C here: its slices cross out in
  loops of C's own.
- `stringbuild` is 4.7 times C's time in V8 and 5.7 in wasmtime, where
  Swift is as fast as C and Node 2.2, in a run of its own after `++=`
  was made faster. Each number is made `Text`, and its Bytes are put
  after the rest by `++=`. That made new Bytes of the whole each time,
  and 400,000 numbers took 24 s, until a variable given more by `++=`
  was made to keep room at the end of its bytes to grow into: 0.10 s
  now.
- `regex` is 4.1 times C's time in V8 and 8.7 in wasmtime, near Swift's
  `Regex`, 3.4. tsugi's `RegExp` backtracks and in its default mode
  reads characters, not bytes. Node, whose engine compiles a pattern to
  machine code, takes a third of the time of C with `regex.h`.
- Without the larger heap that `bin/tsugi run` gives a program, wasmtime
  begins with a small one and the program waits while it grows:
  `wordcount` takes 2.2 s rather than 0.74, `json` 4.3 rather than 3.8,
  `binarytrees` 0.21 rather than 0.14.
- Starting a program costs wasmtime 5 ms and V8, in the process that is
  already running, a ninth of a millisecond. Node takes 32 ms and
  Python 14 to start, which the times above leave out.
- Python is 1 to 99 times C's time; its own JSON, sort, slices and
  `re` are C, which is why those are its nearest.
