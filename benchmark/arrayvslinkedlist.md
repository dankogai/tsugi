# `[T]` and `LinkedList<T>`

How the [`LinkedList<T>`](../modules/linkedlist.md) of the module linkedlist
does against the built-in [`[T]`](../documents/Array.md).
[arrayvslinkedlist.tsugi](arrayvslinkedlist.tsugi) does the work, and
[arrayvslinkedlist.ts](arrayvslinkedlist.ts) builds it, runs it and prints the
tables below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env arrayvslinkedlist.ts
```

It needs `deno` and `wasmtime`, and takes about a minute. A number after it is
how many runs, 3 if none, and those after that how many elements.

Each time is that of one operation on 100, 10000 or 1000000 elements of
`Int64`, and the number after the two is how many times the array's the list's
is: `2.0x` is twice as long, and `0.02x` a fiftieth.

- `push`: one element put at the end, of all that make a new one.
- `iterate`: one element of a `for` through all of it.
- `front`: `unshift(x)`, then `shift()`.
- `queue`: `push(x)`, then `shift()`.
- `stack`: `push(x)`, then `pop()`.
- `read`: `xs[i]`, at places that look random.
- `write`: `xs[i] = x`, at such places.
- `middle`: one element put in at half the way by `splice`, and the one after
  it taken out.
- `slice`: `xs[a ..< b]`, the middle half.
- `copy-unshift`: `var copy = xs`, and then `copy.unshift(x)`.
- `copy-push`: `var copy = xs`, and then `copy.push(x)`.
- `sort`: one element of `xs.sorted()`.

## In wasmtime

| Work | `[T]`, 100 | `LinkedList<T>` | | `[T]`, 10000 | `LinkedList<T>` | | `[T]`, 1000000 | `LinkedList<T>` | |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| push | 9.15 ns | 31.9 ns | 3.5x | 7.53 ns | 31.3 ns | 4.2x | 7.10 ns | 31.6 ns | 4.4x |
| iterate | 2.14 ns | 20.5 ns | 9.6x | 2.04 ns | 19.7 ns | 9.6x | 2.06 ns | 19.8 ns | 9.6x |
| front | 205 ns | 24.6 ns | 0.1x | 13.7 µs | 24.7 ns | 0.002x | 1.52 ms | 24.1 ns | 0.00002x |
| queue | 26.5 ns | 39.0 ns | 1.5x | 1.23 µs | 49.8 ns | 0.04x | 174 µs | 60.5 ns | 0.0003x |
| stack | 13.5 ns | 1.75 µs | 129x | 13.2 ns | 173 µs | 13128x | 13.4 ns | 18.3 ms | 1368681x |
| read | 4.23 ns | 312 ns | 74x | 4.24 ns | 81.3 µs | 19162x | 9.23 ns | 7.37 ms | 798465x |
| write | 4.79 ns | 1.07 µs | 223x | 4.78 ns | 87.4 µs | 18288x | 4.88 ns | 8.74 ms | 1790924x |
| middle | 432 ns | 1.78 µs | 4.1x | 31.8 µs | 168 µs | 5.3x | 3.15 ms | 20.0 ms | 6.4x |
| slice | 47.3 ns | 480 ns | 10x | 2.71 µs | 64.7 µs | 24x | 303 µs | 8.94 ms | 30x |
| copy-unshift | 229 ns | 22.7 ns | 0.1x | 18.3 µs | 21.4 ns | 0.001x | 2.02 ms | 22.6 ns | 0.00001x |
| copy-push | 180 ns | 1.10 µs | 6.1x | 15.3 µs | 370 µs | 24x | 1.70 ms | 14.2 ms | 8.3x |
| sort | 90.2 ns | 191 ns | 2.1x | 140 ns | 305 ns | 2.2x | 189 ns | 421 ns | 2.2x |

## In V8

| Work | `[T]`, 100 | `LinkedList<T>` | | `[T]`, 10000 | `LinkedList<T>` | | `[T]`, 1000000 | `LinkedList<T>` | |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| push | 3.89 ns | 15.6 ns | 4.0x | 5.66 ns | 21.1 ns | 3.7x | 4.50 ns | 156 ns | 35x |
| iterate | 0.99 ns | 6.26 ns | 6.3x | 1.17 ns | 7.81 ns | 6.7x | 0.97 ns | 7.88 ns | 8.1x |
| front | 195 ns | 21.5 ns | 0.1x | 14.4 µs | 25.3 ns | 0.002x | 2.94 ms | 22.4 ns | 0.000008x |
| queue | 21.9 ns | 149 ns | 6.8x | 1.62 µs | 153 ns | 0.09x | 195 µs | 156 ns | 0.0008x |
| stack | 4.71 ns | 1.04 µs | 220x | 5.48 ns | 148 µs | 27069x | 5.36 ns | 137 ms | 25538651x |
| read | 1.64 ns | 134 ns | 81x | 1.97 ns | 19.0 µs | 9681x | 3.99 ns | 2.16 ms | 539936x |
| write | 2.03 ns | 542 ns | 267x | 2.44 ns | 75.2 µs | 30770x | 2.09 ns | 62.6 ms | 30019218x |
| middle | 511 ns | 1.07 µs | 2.1x | 28.8 µs | 137 µs | 4.7x | 4.50 ms | 119 ms | 26x |
| slice | 49.6 ns | 397 ns | 8.0x | 4.03 µs | 28.8 µs | 7.2x | 242 µs | 3.25 ms | 13x |
| copy-unshift | 214 ns | 21.5 ns | 0.1x | 16.8 µs | 17.6 ns | 0.001x | 3.69 ms | 19.1 ns | 0.000005x |
| copy-push | 164 ns | 885 ns | 5.4x | 46.9 µs | 78.1 µs | 1.7x | 3.38 ms | 122 ms | 36x |
| sort | 39.1 ns | 84.2 ns | 2.2x | 73.4 ns | 100 ns | 1.4x | 97.0 ns | 287 ns | 3.0x |

An element of 1000000 takes 8 bytes in a `[T]` and 88 in a `LinkedList<T>`, in
V8.

The quickest of 3 runs; tsugi 0.6.4 with what is new in 0.6.5, wasmtime
52.0.0, Deno 2.9.10 (V8 15.8.62.23-rusty), on Apple M1.

## What the numbers say

- The front is the list's. `unshift` and `shift` take it 20 ns however long it
  is, where the array moves all that it has: 8 times as fast at 100 elements
  in wasmtime, and some 60,000 times at 1000000. Before 0.6.5 the array took
  5 to 7 times as long over it as it does now.
- So is a copy that is given one more at the front, for the same reason: the
  two lists share every cell but one, and the array is copied whole.
- As a queue the array is the faster at 100 elements, by 1.5 to 7 times. Its
  `shift` moves the rest a place down, quickly, and is overtaken before 10000.
- All that goes to a place is the array's. `xs[i]` takes it 2 to 9 ns, and the
  list a walk, of 6 to 15 ns a cell in wasmtime: 74 times as long at 100, and
  800,000 times at 1000000. `write` makes the cells before the place
  anew as well.
- A list is a stack at its front and not at its end. `pop` has to walk to the
  last but one, and the `push` after it finds a cell there already, which other
  lists may count, and so makes all of them anew. That is the worst of the
  table, 18 ms in wasmtime and 137 ms in V8 at 1000000, against 13 and 5 ns.
- `copy-push` is slow for the same reason: only the first copy that is given one
  more at the end can go on from the last cell they share, and each of the rest
  makes cells of its own.
- In the middle neither is good. The array moves what comes after the place, and
  the list walks to it and makes what comes before it anew: 4 to 6 times as
  long in wasmtime, and in V8 2 to 26 times.
- What walks from end to end, the list does in 6 to 10 times the array's time:
  a `for` asks it for each element through an `Iterator`, and reads an array's
  straight. `push` takes some 4 times as long, for a cell each, and `sort`
  up to 3 times, as it sorts an array and makes a list of that.
- In V8 a million cells are more than its collector takes lightly, and what
  makes them all, `push`, `copy-push`, `middle` and `write`, takes several times
  as long for each as with 10000.
- An element takes 11 times the memory: a cell, the element in a box of its own
  and two links, against 8 bytes.

So a `[T]` is the one to take, unless elements come and go at the front, or
many versions of one list are kept that differ there.
