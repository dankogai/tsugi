# General tasks

How fast tsugi is at what programs do every day, calling functions,
working on floats and structs, making and dropping objects, sorting,
counting words, reading JSON, sieving, working on arrays of floats and on
small arrays, building a string and searching with regular expressions,
against C, Swift, Go, Rust, JavaScript and Python. Each task is a program
in [general/](general/) for each language, and [general.ts](general.ts)
builds them, runs them and prints the table below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env general.ts
```

It needs `deno`, `wasmtime`, `clang`, `swiftc`, `go`, `rustc`, `node`
and `uv` with a CPython, and takes about five and a half minutes, most
of it Python's and tsugi's own. What it builds goes in
`../.build/general/`. Names of tasks after it run those alone,
`--ways=c,wasmtime,v8` those ways alone (`swift`, `go`, `rust`, `js` and
`python` are the others), and `--runs=1` each once.

## The tasks

Each task, what it works at, what it does and what it prints:

- `fib`, function calls: `fib(38)`, each number the sum of two calls.
  It prints the number.
- `nbody`, float arithmetic and fields of structs: the Sun and the four
  outer planets, 10^6 steps of 0.01 days, as in the Computer Language
  Benchmarks Game. It prints the energy before and after, to 9 decimals.
- `binarytrees`, making objects and dropping them: complete binary trees
  of depth 4 to 16 made, walked and dropped, and one of 17, as in the
  Benchmarks Game. It prints how many nodes each walk met.
- `sort`, the standard sort: 10^6 numbers of 32 bits sorted by the
  language's own sort. It prints the least, the middle and the greatest,
  and `h = h * 31 + x` of them all modulo 2^32.
- `wordcount`, splitting text and a map: 2 * 10^6 words of one to three
  syllables joined by spaces into 10 MB of text, split at the spaces and
  counted in the language's map. It prints how many words, how many
  different ones, and the ten most frequent, the more frequent first and
  then by their bytes.
- `json`, the standard JSON: 10^5 records, `{"id": 7, "name": "kanoha",
  "tags": ["su"], "score": 912, "pos": {"x": 3, "y": 140}}`, written as
  JSON, read back, walked all the way down and written again. It prints
  the length of both texts, and how many objects, arrays, keys, strings
  and numbers the walk met, the length of the strings and the sum of the
  numbers.
- `sieve`, loops over an array: the primes below 5 * 10^7 by the sieve of
  Eratosthenes, over an array of flags. It prints how many there are and
  the greatest.
- `spectralnorm`, floats in arrays and integer arithmetic: the spectral
  norm of the Benchmarks Game's matrix cut to 1000 by 1000, by ten steps
  of the power method. It prints the norm, to 9 decimals.
- `mandelbrot`, floats in a loop: which of 1000 by 1000 points from
  -1.5 - i to 0.5 + i stay within 2 for 50 steps of `z * z + c`, as in the
  Benchmarks Game. It prints how many do, and `h = h * 31 + b` modulo 2^32
  of the bytes of the bitmap.
- `fannkuch`, small arrays: every permutation of 1 to 10 flipped as in the
  Benchmarks Game's fannkuch-redux. It prints its checksum and the most
  flips.
- `stringbuild`, building a string: 10^6 numbers from the generator, each
  written in decimal with a comma after it, into one string. It prints
  its length and last 32 bytes.
- `regex`, regular expressions: a text of 2 * 10^5 words made as
  `wordcount`'s, 1 MB, searched by three patterns, and `(su|me)(no|ha)`
  replaced by `$2-$1`. It prints how many matches each pattern has, and
  the length and first 40 bytes of the text replaced.

- Every program makes its own input, with the same generator:
  `x = x * 1664525 + 1013904223` modulo 2^32, from 42, each language's
  way to wrap around. There are no files to read.
- Every way must print the very same bytes, or `general.ts` stops and
  says which differ.
- Each is written as one would write it in that language, with its own
  library: `qsort`, `Array.prototype.sort` with a function that compares,
  `list.sort()`, `[UInt32].sort()`, Go's `slices.Sort`, Rust's
  `sort_unstable` and tsugi's `xs.sort()`; `split`, a `Map`, a `dict`, a
  `Dictionary`, a Go `map`, a `HashMap` and a `Dict`; `JSON`, `json`,
  Foundation's `JSONSerialization`, Go's `encoding/json` and tsugi's
  `JSON`; POSIX's `regex.h`, `RegExp`, `re`, Swift's `Regex`, Go's
  `regexp` and tsugi's `RegExp`.
- Rust is built by `rustc` alone, as `cargo build --release` would build
  it, with its standard library and no crates. That has no JSON and no
  regular expressions, so `json.rs` has a reader and a writer of its own
  as `json.c` does, and `regex.rs` calls POSIX's `regex.h`, C's, through
  Rust's foreign functions.
- Go writes the keys of an object in the order of their bytes, and
  `json.go` builds its records of `map[string]any`, as the scripts build
  theirs, not of structs. The text is as long.
- `stringbuild` grows a string as each language does: C a buffer of its
  own that it doubles, Swift and JS by `+=`, Go a `strings.Builder`,
  Rust a `String` by `write!`, tsugi by `++=`, and Python
  by putting the parts in a list and joining them once: its `+=` took
  184 s here.
- Python's `sieve` crosses out by slices, `composite[i * i :: i] = ...`,
  and counts with `bytearray.count`: loops of C's, as one would write it.
- `mandelbrot.c` makes each product a statement of its own, so that
  clang does not fuse a multiplication and an addition, rounding once
  where the others round twice, and find other points in the set.
  `mandelbrot.go` makes each a `float64(...)`, which Go does not fuse
  either.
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

Each task is run eight ways:

| Way | Is |
| --- | --- |
| C | `TASK.c` built by `clang -O2` |
| tsugi in wasmtime | `TASK.tsugi` built by `bin/tsugi build`, in `wasmtime run -O gc-heap-initial-size=268435456`, as `bin/tsugi run` runs a program |
| tsugi in V8 | the same wasm in the process of `general.ts`, which is Deno's V8, with [host/tsugi.js](../host/tsugi.js) |
| Swift | `TASK.swift` built by `swiftc -O` |
| Go | `TASK.go` built by `go build` |
| Rust | `TASK.rs` built by `rustc --edition=2024 -C opt-level=3`, as `cargo build --release` builds |
| JS | `TASK.js` in `node` |
| Python | `TASK.py` in the CPython that `uv run --no-project python` runs, with `-P` |

Each runs once first, which is not timed, and then five times. The
quickest of the five counts, less the quickest of a program that does
nothing, `empty.*`, run the same way: what starting a program costs. C's
column is its time, and each other column how many times C's time that
way took.

| Task | C | tsugi in wasmtime | tsugi in V8 | Swift | Go | Rust | JS | Python |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fib | 116 ms | 2.3x | 1.0x | 1.3x | 1.1x | 1.0x | 3.2x | 26x |
| nbody | 46 ms | 10x | 4.1x | 2.4x | 1.1x | 0.5x | 1.6x | 79x |
| binarytrees | 288 ms | 0.4x | 0.2x | 1.8x | 0.6x | 1.2x | 0.4x | 7.4x |
| sort | 90 ms | 7.3x | 1.9x | 1.2x | 0.8x | 0.1x | 4.5x | 6.3x |
| wordcount | 44 ms | 15x | 8.7x | 10x | 2.0x | 1.3x | 9.8x | 39x |
| json | 218 ms | 16x | 3.5x | 4.3x | 1.8x | 0.7x | 0.4x | 3.8x |
| sieve | 220 ms | 3.4x | 2.8x | 1.8x | 1.0x | 1.0x | 1.3x | 1.1x |
| spectralnorm | 47 ms | 3.7x | 1.7x | 1.2x | 1.0x | 0.7x | 1.6x | 81x |
| mandelbrot | 58 ms | 1.1x | 1.1x | 1.0x | 1.0x | 1.0x | 1.1x | 102x |
| fannkuch | 148 ms | 5.7x | 2.1x | 1.2x | 1.1x | 1.1x | 1.4x | 23x |
| stringbuild | 50 ms | 5.3x | 4.2x | 1.0x | 0.5x | 0.3x | 2.3x | 4.1x |
| regex | 74 ms | 7.9x | 4.2x | 3.4x | 1.3x | 1.0x | 0.3x | 2.4x |

Starting a program that does nothing: 3.79 ms C, 4.96 ms tsugi in
wasmtime, 0.11 ms tsugi in V8, 3.25 ms Swift, 4.36 ms Go, 4.08 ms Rust,
30 ms JS, 13 ms Python.

Measured on an Apple M1 with:

- C: Apple clang version 21.0.0 (clang-2100.5.3.3)
- tsugi in wasmtime: tsugi 0.4.2 (59597c2 and Int64 arithmetic
  checked in place), wasmtime 51.0.0
- tsugi in V8: Deno 2.9.9 (V8 15.8.62.23-rusty)
- Swift: Apple Swift version 6.4.4 (swiftlang-6.4.4.3.6 clang-2100.5.3.3)
- Go: go version go1.27.5 darwin/arm64
- Rust: rustc 1.100.1 (20ddd0171 2026-11-25) (built from a source tarball)
- JS: Node v26.15.0
- Python: Python 3.15.2

Go and Rust were timed in a run of their own, and each of their times is
divided by C's in that run, which were within a tenth of these.

Times of one run and the next differ by as much as a fifth: an earlier
run had `fib` at 150 ms in C and 540 ms in wasmtime.

## What the numbers say

- The same wasm runs 1 to 5 times faster in V8 than in wasmtime. V8
  puts small functions in place where they are called, and wasmtime
  calls them, as the [SIMD](README.md#simd) numbers show: the function
  that `sort` compares with is such a function. wasmtime's other
  collector, `-C collector=copying`, changes nothing: it is not the
  garbage collector. Nor does its own inlining, `-C inlining=y`, help:
  `nbody` takes twice as long with it.
- `+`, `-` and `*` of Int64s, which trap where the result does not fit,
  were each a call of a function of the runtime's, until they were
  worked out where they are written: a sum with a number that is written
  out is checked by comparing the result alone, and a product calls the
  runtime only where one of the two is not an Int32. In wasmtime that
  took `spectralnorm` from 9.2 times C's time to 3.7, `fib` from 3.6 to
  2.3, `mandelbrot` from 2.5 to 1.1, `fannkuch` from 7.2 to 5.7 and
  `sieve` from 4.2 to 3.4; in V8 `fib` from 2.2 to 1.0, as fast as C,
  and `spectralnorm` from 2.3 to 1.7. The compiler is 1.4% larger and
  builds itself as fast.
- In V8, tsugi is as fast as C at calls, `fib`, and 1.9 times at `sort`,
  faster than Node at both: its types are known before it runs. In
  wasmtime it is 2.3 and 7.3 times.
- `nbody` is 4.1 times C's time in V8 and 10 in wasmtime, where JS is
  1.6, Swift 2.4 and Go 1.1. Each body is a struct, a value, in an array
  of the collector's, and each `bodies[i].vx -= ...` goes through both.
  It was 6.3 and 22 until that took fewer calls: it was six, making the
  array and the Body ones that nothing else holds and getting the Body
  three times, and is one now, and reading `a[i]` is no call at all.
- `binarytrees` is where tsugi is fastest of all, at half C's time in
  wasmtime and a fifth in V8. It makes half as many objects, see above,
  and a collector that drops a young tree all at once costs less than
  `malloc` and `free` a node at a time. A tree of a `recursive struct`
  with two optional children, which makes every node as the others do,
  takes 0.37 s in wasmtime, 1.3 times C's.
- `wordcount` is 8.7 times C's time in V8, as Swift and Node are, and
  15 in wasmtime; Go is 2.0 and Rust 1.3. It was 11 and 39 until
  `Bytes.splitted` and `joined` were made faster. `splitted` looked for
  each separator with `findFrom`, which gave an optional for each piece
  and compared a byte at a time through a function: 0.98 s in wasmtime
  for these two million words, and 0.24 now, as long as a loop written
  by hand. `joined` put the parts together by halves, a `++` for each,
  and took 0.23 s; it makes Bytes of the whole length once now and
  copies each part into them, in 0.04.
- `json` is 3.5 times C's time in V8, less than Swift's 4.3, and 16 in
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
- At floats in loops tsugi is as fast as JS: `mandelbrot` 1.1 times
  C's time in both engines, as Node is, and `spectralnorm` 1.7 in V8 and
  3.7 in wasmtime, where Node is 1.6. `spectralnorm` calls `a(i, j)`
  4 * 10^7 times, which works out the element with integer `+` and `*`,
  and wasmtime makes a call of each.
- `fannkuch`, small arrays read and written in place, is 2.1 times C's
  time in V8, where Node is 1.4 and Swift 1.2, and 5.7 in wasmtime.
- `sieve` is 2.8 times C's time in V8 and 3.4 in wasmtime. It was 4.8
  and 23 until `for` over a stride was made faster:
  `for j in (i * i ..< n).stride(by: i)` called the stride's iterator, a
  closure, for each integer, and took 6.06 s in wasmtime. A stride of
  Int64 is counted through now as an array is, in 0.86 s, as long as a
  `while` loop. Python is as fast as C here: its slices cross out in
  loops of C's own.
- `stringbuild` is 4.2 times C's time in V8 and 5.3 in wasmtime, where
  Swift is as fast as C and Node 2.3. Each number is made `Text`, and
  its Bytes are put after the rest by `++=`. That made new Bytes of the
  whole each time, and 400,000 numbers took 24 s, until a variable given
  more by `++=` was made to keep room at the end of its bytes to grow
  into: 0.10 s now.
- `regex` is 4.2 times C's time in V8 and 7.9 in wasmtime, near Swift's
  `Regex`, 3.4. tsugi's `RegExp` backtracks and in its default mode
  reads characters, not bytes. Node, whose engine compiles a pattern to
  machine code, takes a third of the time of C with `regex.h`.
- Go takes from half of C's time to twice it, and Rust from a tenth to
  1.3 times. Rust's `sort_unstable` takes a tenth of the time of C's
  `qsort`, which calls a function to compare each pair; its `nbody` and
  `json` are faster than C's too. Both build a string in less time than
  C, whose buffer is grown by `realloc`, and Go makes trees in less, as
  a collector does: in wasmtime tsugi takes two thirds of Go's time
  there.
- Without the larger heap that `bin/tsugi run` gives a program, wasmtime
  begins with a small one and the program waits while it grows:
  `wordcount` takes 2.2 s rather than 0.74, `json` 4.3 rather than 3.8,
  `binarytrees` 0.21 rather than 0.14.
- Starting a program costs wasmtime 5 ms and V8, in the process that is
  already running, a ninth of a millisecond. Node takes 30 ms and
  Python 13 to start, which the times above leave out.
- Python is 1.1 to 102 times C's time; its own JSON, sort, slices and
  `re` are C, which is why those are its nearest.
