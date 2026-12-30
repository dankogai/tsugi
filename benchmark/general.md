# General tasks

How fast tsugi is at what programs do every day, calling functions,
working on floats and structs, making and dropping objects, sorting,
counting words, reading JSON, sieving, working on arrays of floats and on
small arrays, building a string and searching with regular expressions,
against C, Swift, Go, Rust, JavaScript, Python, Ruby and Perl. Each task
is a program in [general/](general/) for each language, and
[general.ts](general.ts) builds them, runs them and prints the table
below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env general.ts
```

It needs `deno`, `wasmtime`, `clang`, `swiftc`, `go`, `rustc`, `node`,
`uv` with a CPython, `ruby` and `perl`, and takes about sixteen minutes,
most of it Perl's, Ruby's and Python's. It takes
[tsugi-native](https://github.com/dankogai/tsugi-native) from a checkout
beside tsugi's, or the command that `TSUGI_NATIVE` names, and leaves it out
if there is none. What it builds goes in
`../.build/general/`. Names of tasks after it run those alone,
`--ways=c,wasmtime,v8` those ways alone (`native`, `swift`, `go`, `rust`,
`js`, `python`, `ruby` and `perl` are the others), and `--runs=1` each once.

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
  `sort_unstable`, Ruby's `sort!`, Perl's `sort { $a <=> $b }` and
  tsugi's `xs.sort()`; `split`, a `Map`, a `dict`, a `Dictionary`, a Go
  `map`, a `HashMap`, a Ruby `Hash`, a Perl hash and a `Dict`; `JSON`,
  `json`, Foundation's `JSONSerialization`, Go's `encoding/json`, Ruby's
  `json`, Perl's `JSON::PP` and tsugi's `JSON`; POSIX's `regex.h`,
  `RegExp`, `re`, Swift's `Regex`, Go's `regexp`, Ruby's `Regexp`, Perl's
  own and tsugi's `RegExp`.
- Ruby and Perl use what comes with them alone. Ruby runs without YJIT,
  which is not on unless asked for. Perl's `JSON::PP` is written in
  Perl, and writes the keys of an object in the order of Perl's hash,
  which is its own: the text is as long. `JSON::XS`, written in C, does
  not come with Perl.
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
  Rust a `String` by `write!`, Ruby by `<<`, Perl by `.=`, tsugi by
  `++=`, and Python
  by putting the parts in a list and joining them once: its `+=` took
  184 s here.
- Python's `sieve` crosses out by slices, `composite[i * i :: i] = ...`,
  and counts with `bytearray.count`: loops of C's, as one would write it.
  Ruby and Perl have no such slices, and cross out a byte of a string at
  a time, by `setbyte` and by `vec`, and count with `count` and `tr`.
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
  Python, Ruby and Perl too long to run five times.

## How it is measured

Each task is run eleven ways:

| Way | Is |
| --- | --- |
| C | `TASK.c` built by `clang -O2` |
| tsugi in wasmtime | `TASK.tsugi` built by `bin/tsugi build`, in `wasmtime run -O gc-heap-initial-size=1073741824`, as `bin/tsugi run` runs a program |
| tsugi in V8 | the same wasm in the process of `general.ts`, which is Deno's V8, with [host/tsugi.js](../host/tsugi.js) |
| tsugi native | the same wasm made a program by [tsugi-native](https://github.com/dankogai/tsugi-native), by way of C and `clang -O2` |
| Swift | `TASK.swift` built by `swiftc -O` |
| Go | `TASK.go` built by `go build` |
| Rust | `TASK.rs` built by `rustc --edition=2024 -C opt-level=3`, as `cargo build --release` builds |
| JS | `TASK.js` in `node` |
| Python | `TASK.py` in the CPython that `uv run --no-project python` runs, with `-P` |
| Ruby | `TASK.rb` in `ruby` |
| Perl | `TASK.pl` in `perl` |

Each runs once first, which is not timed, and then five times. The
quickest of the five counts, less the quickest of a program that does
nothing, `empty.*`, run the same way: what starting a program costs. C's
column is its time, and each other column how many times C's time that
way took.

| Task | C | tsugi in wasmtime | tsugi in V8 | tsugi native | Swift | Go | Rust | JS | Python | Ruby | Perl |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| fib | 120 ms | 2.3x | 1.0x | 1.3x | 1.3x | 1.1x | 1.0x | 3.2x | 25x | 28x | 121x |
| nbody | 48 ms | 3.7x | 1.8x | 3.4x | 2.3x | 1.1x | 0.6x | 1.5x | 75x | 128x | 154x |
| binarytrees | 289 ms | 0.4x | 0.1x | 0.2x | 1.8x | 0.6x | 1.2x | 0.4x | 7.3x | 6.5x | 14x |
| sort | 91 ms | 3.1x | 1.5x | 1.3x | 1.2x | 0.8x | 0.2x | 4.2x | 6.1x | 2.6x | 4.3x |
| wordcount | 46 ms | 7.4x | 7.2x | 5.2x | 9.6x | 2.0x | 1.3x | 8.7x | 36x | 32x | 32x |
| json | 224 ms | 2.2x | 1.2x | 1.1x | 4.3x | 1.7x | 0.7x | 0.4x | 3.7x | 1.6x | 36x |
| sieve | 208 ms | 2.2x | 1.6x | 1.3x | 1.8x | 1.1x | 1.0x | 1.3x | 0.9x | 24x | 64x |
| spectralnorm | 49 ms | 3.5x | 1.6x | 1.8x | 1.0x | 1.0x | 0.8x | 1.5x | 79x | 94x | 166x |
| mandelbrot | 58 ms | 1.1x | 1.1x | 1.0x | 1.0x | 1.0x | 1.0x | 1.1x | 100x | 52x | 65x |
| fannkuch | 149 ms | 2.4x | 1.4x | 1.5x | 1.2x | 1.1x | 1.1x | 1.4x | 22x | 52x | 62x |
| stringbuild | 51 ms | 1.7x | 1.4x | 0.9x | 1.0x | 0.5x | 0.3x | 2.2x | 3.9x | 3.6x | 3.0x |
| regex | 74 ms | 1.4x | 0.7x | 0.6x | 3.4x | 1.3x | 1.0x | 0.3x | 2.3x | 1.7x | 1.9x |

Starting a program that does nothing: 1.88 ms C, 4.52 ms tsugi in
wasmtime, 0.12 ms tsugi in V8, 3.0 ms tsugi native, 1.94 ms Swift, 2.63 ms
Go, 2.42 ms Rust, 29 ms JS, 13 ms Python, 33 ms Ruby, 48 ms Perl.

Measured on an Apple M1 with:

- C: Apple clang version 21.0.0 (clang-2100.5.3.3)
- tsugi in wasmtime: tsugi 0.5.0, just before its release, wasmtime 51.0.0
- tsugi in V8: Deno 2.9.9 (V8 15.8.62.23-rusty)
- tsugi native: tsugi-native f0ea475 with the same clang, and tsugi 0.7
- Swift: Apple Swift version 6.4.4 (swiftlang-6.4.4.3.6 clang-2100.5.3.3)
- Go: go version go1.27.5 darwin/arm64
- Rust: rustc 1.100.1 (20ddd0171 2026-11-25) (built from a source tarball)
- JS: Node v26.15.0
- Python: Python 3.15.2
- Ruby: ruby 4.0.10 (2026-11-19 revision a704b7cd95) +PRISM
  [arm64-darwin25]
- Perl: Perl v5.44.0

All of them were timed in one run, but for tsugi native, which was timed on
2026-12-30 in another, against C's time in that. The wasm there was of a later
tsugi: [compilers.md](compilers.md) has what wasmtime took with it, and more
of how wasmtime, V8 and native compare. The table before it was put together
from several, with tsugi 0.4.2, and no number of tsugi's is more than 0.3 from what
it was there.

Times of one run and the next differ by as much as a fifth: an earlier
run had `fib` at 150 ms in C and 540 ms in wasmtime. V8 runs every task
in one process, and what one leaves behind can slow the next: `sieve`
takes 4.7 times C's time in V8 right after `json`, when no other way
runs between them, and 2.6 otherwise.

## What the numbers say

- The same wasm runs 1 to 4 times faster in V8 than in wasmtime. V8
  puts small functions in place where they are called, and wasmtime
  calls them, as the [SIMD](README.md#simd) numbers show: the function
  that `sort` compares with is such a function. wasmtime's other
  collector, `-C collector=copying`, changes nothing: it is not the
  garbage collector. Nor does its own inlining, `-C inlining=y`, help:
  `nbody` takes twice as long with it.
- Made native, tsugi takes 1.3 times C's time in the mean of the tasks,
  where it takes 2.1 in wasmtime and 1.2 in V8. A C compiler puts small functions in place
  as V8 does. V8 is the fastest of the three at `fib`, `nbody`,
  `binarytrees`, `spectralnorm` and `fannkuch`, and native at the others.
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
- In V8, tsugi is as fast as C at calls, `fib`, and 1.5 times at `sort`,
  faster than Node at both: its types are known before it runs. In
  wasmtime it is 2.3 and 3.1 times. `sort` was 1.9 and 7.2 until core's
  sort, given the default `{ $0 < $1 }`, was made to call it by name
  rather than through its closure, 2 * 10^7 times: wasmtime took longer
  over those calls than over all the rest.
- `nbody` is 1.8 times C's time in V8 and 3.7 in wasmtime, where JS is
  1.5, Swift 2.3 and Go 1.1. Each body is a struct, a value, in an array
  of the collector's, and each `bodies[i].vx -= ...` goes through both.
  It was 6.3 and 22 until that took fewer calls: it was six, making the
  array and the Body ones that nothing else holds and getting the Body
  three times, and became one, and reading `a[i]` no call at all. It
  was 4.1 and 9.9 until the array, a top-level variable, was made so
  once before a loop that runs no code of the program's, `bodies[i]`
  once before the loop over `j`, and `bodies[j]` once for the three
  statements that change it, none by a call; and `.sqrt()` was made
  the instruction it is.
- `binarytrees` is where tsugi is fastest of all, at 0.4 of C's time in
  wasmtime and 0.1 in V8. It makes half as many objects, see above,
  and a collector that drops a young tree all at once costs less than
  `malloc` and `free` a node at a time. A tree of a `recursive struct`
  with two optional children, which makes every node as the others do,
  takes 0.37 s in wasmtime, 1.3 times C's.
- `wordcount` is 7.2 times C's time in V8 and 7.4 in wasmtime, where
  Node is 8.7 and Swift 9.6, Go 2.0 and Rust 1.3. It was 11 and 39 until
  `Bytes.splitted` and `joined` were made faster. `splitted` looked for
  each separator with `findFrom`, which gave an optional for each piece
  and compared a byte at a time through a function: 0.98 s in wasmtime
  for these two million words, and 0.24 now, as long as a loop written
  by hand. `joined` put the parts together by halves, a `++` for each,
  and took 0.23 s; it makes Bytes of the whole length once now and
  copies each part into them, in 0.04. It was then 8.8 and 10 until
  `counts[w] = (counts[w] ?? 0) + 1` was made to look for `w` once
  rather than twice, hashing it and comparing its bytes each time, and
  `counts[w] ?? 0` to make no optional there; and `next() >> 16`, a
  shift by a count written out, made one instruction rather than a call
  that works out Swift's smart shift. Counting the words took 0.19 s in
  wasmtime, and takes 0.11. It was then 7.6 and 7.9 until a word found
  again had its count put where it is, `counts` no longer given to
  `mapPut` in a box made for each, and `joined` made its Bytes full of
  a separator of one byte, which then needs no copying: 0.37 s in
  wasmtime, and 0.34 now. The rest is making two million words of Bytes
  and splitting them out again, each piece an array of its own, which
  wasmtime takes some 5 ns to make: no one thing costs much more than
  another.
- `json` is 1.2 times C's time in V8, where Swift is 4.3, and 2.2 in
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
- `json` was then 3.5 times C's time in V8 and 16 in wasmtime, where
  most of the time was the collector's. Every object read made a `Dict`
  of five keys, each with a table of 16 slots made anew as it grew, and
  a `for` over a map called a closure for each entry and made a tuple
  of it. A map of eight entries or fewer has no table now and looks for
  a key among its hashes; `JSON::parse` makes each object of its keys
  and values at the end, at once, and cuts out a string with no escape
  at once; a map written out with its keys is made at once too, and
  `for (k, v) in m` counts through the entries where they are; a `Text`
  written out is made once; and a whole number is written by its digits.
  That and the larger heap, below, took it to 2.1 and 4.8.
- `json` was then 2.1 times C's time in V8 and 4.8 in wasmtime, where
  again half of the time was the collector's: the run made some 1.4 GiB,
  more than the heap of 1 GiB, and one collection took 0.4 s. An array
  of Byte kept each byte in eight, and the 8 MB written made some 130 MB
  of arrays as it grew. An array of Bool, Byte or an integer of fewer
  than 64 bits keeps each in as many bytes as it has now; a number of 15
  digits or fewer is read without cutting it out and reading it the
  long way; and `true`, `false`, `null`, `Infinity` and `NaN` are no
  longer made for each number to be compared with. The run makes 0.9
  GiB now, which needs no collection: 1.2 and 2.2 now.
- At floats in loops tsugi is as fast as JS: `mandelbrot` 1.1 times
  C's time in both engines, as Node is, and `spectralnorm` 1.6 in V8 and
  3.5 in wasmtime, where Node is 1.5. `spectralnorm` calls `a(i, j)`
  4 * 10^7 times, which works out the element with integer `+` and `*`,
  and wasmtime makes a call of each.
- `fannkuch`, small arrays read and written in place, is 1.4 times C's
  time in V8, as Node is, where Swift is 1.2, and 2.4 in wasmtime. It
  was 2.1 and 5.7 until `a[i] = v` was put in place, not a call of the
  runtime's, and a loop that only indexes a local Array was made to ask
  once, before it, whether anything else holds it, not at each
  `a[i] = v`. That test, and the copy it may make, kept wasmtime from
  keeping the array where it was from one write to the next.
- `sieve` is 1.6 times C's time in V8 and 2.2 in wasmtime. It was 4.8
  and 23 until `for` over a stride was made faster:
  `for j in (i * i ..< n).stride(by: i)` called the stride's iterator, a
  closure, for each integer, and took 6.06 s in wasmtime. A stride of
  Int64 is counted through now as an array is, in 0.86 s, as long as a
  `while` loop. It was then 2.6 and 3.5 until an array of Bool was made
  to keep each in a byte, not in four: the 5 * 10^7 flags take 50 MB.
  Python is as fast as C here: its slices cross out in loops of C's
  own.
- `stringbuild` is 1.4 times C's time in V8 and 1.7 in wasmtime, where
  Swift is as fast as C and Node 2.2. Each number is made `Text`, and
  its Bytes are put after the rest by `++=`. That made new Bytes of the
  whole each time, and 400,000 numbers took 24 s, until a variable given
  more by `++=` was made to keep room at the end of its bytes to grow
  into. It was then 4.2 and 5.9 until a number in decimal was made to
  have its digits written into Bytes of its own length by the runtime,
  rather than pushed one by one into an array, each after a call that
  divides, and the array reversed and copied; and digits with no sign
  or prefix to go before them were no longer copied again.
- `regex` is 0.7 times C's time in V8 and 1.4 in wasmtime, where Swift's
  `Regex` is 3.4. tsugi's `RegExp` backtracks and in its default mode
  reads characters, not bytes. It was 4.2 and 8.2 until a search was
  made to try only where the first byte is one that a match can begin
  with, which most patterns say, and to read text that is ASCII with no
  CR before a LF a byte a unit, with no table of where each of a million
  units begins made for each search; and to make no new arrays for each
  place it tries. Node, whose engine compiles a pattern to machine code,
  takes a third of the time of C with `regex.h`.
- Go takes from half of C's time to twice it, and Rust from a fifth to
  1.3 times. Rust's `sort_unstable` takes a fifth of the time of C's
  `qsort`, which calls a function to compare each pair; its `nbody` and
  `json` are faster than C's too. Both build a string in less time than
  C, whose buffer is grown by `realloc`, and Go makes trees in less, as
  a collector does: in wasmtime tsugi takes two thirds of Go's time
  there.
- `bin/tsugi run` begins a program with a heap of 1 GiB.
  wasmtime's own collector makes a heap larger only when what
  is asked for does not fit after collecting, and a program that keeps
  near half of its heap collects again and again, each time for little.
  `json` takes 4.1 s with wasmtime's small heap to begin with, 3.6 with
  256 MiB, which `bin/tsugi run` gave until now, and 1.1 with 1 GiB;
  `wordcount` 2.1, 0.68 and 0.51; `binarytrees` 0.23, 0.17 and 0.17. A
  program that makes little takes 23 MB rather than 10.
- Starting a program costs wasmtime 5 ms and V8, in the process that is
  already running, a ninth of a millisecond. Node takes 29 ms, Python
  13, Ruby 33 and Perl 48 to start, which the times above leave out.
- Python is 0.9 to 100 times C's time; its own JSON, sort, slices and
  `re` are C, which is why those are its nearest.
- Ruby is 1.6 to 128 times C's time, and Perl 1.9 to 166. Where the
  work is the library's, written in C, they are near C and faster than
  tsugi in wasmtime: Ruby's `json` 1.6 and `sort` 2.6; at `regex`, 1.7
  and 1.9, they are near it, and at `stringbuild`, 3.6 and 3.0, slower.
  Where it is the
  language's own, calls and arithmetic, they are as slow as Python or
  slower: Ruby 28 at `fib` and 128 at `nbody`, Perl 121 and 154. Perl's
  `JSON::PP`, written in Perl, takes 36 times C's time.
