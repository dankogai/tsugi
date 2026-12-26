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
| push | 8.56 ns | 29.8 ns | 3.5x | 7.09 ns | 29.6 ns | 4.2x | 6.61 ns | 29.6 ns | 4.5x |
| iterate | 2.01 ns | 18.9 ns | 9.4x | 1.93 ns | 18.4 ns | 9.5x | 1.94 ns | 18.5 ns | 9.5x |
| front | 1.16 µs | 23.1 ns | 0.02x | 101 µs | 23.1 ns | 0.0002x | 10.2 ms | 23.0 ns | 0.000002x |
| queue | 25.1 ns | 36.5 ns | 1.5x | 1.15 µs | 106 ns | 0.09x | 161 µs | 73.8 ns | 0.0005x |
| stack | 12.5 ns | 2.45 µs | 196x | 12.5 ns | 159 µs | 12721x | 12.5 ns | 16.2 ms | 1298553x |
| read | 3.99 ns | 295 ns | 74x | 3.99 ns | 79.7 µs | 20001x | 4.42 ns | 6.92 ms | 1567094x |
| write | 4.52 ns | 866 ns | 192x | 4.52 ns | 82.5 µs | 18232x | 4.52 ns | 7.91 ms | 1748178x |
| middle | 1.16 µs | 1.70 µs | 1.5x | 99.6 µs | 235 µs | 2.4x | 10.0 ms | 17.4 ms | 1.7x |
| slice | 44.9 ns | 450 ns | 10x | 2.49 µs | 62.5 µs | 25x | 259 µs | 25.2 ms | 97x |
| copy-unshift | 1.25 µs | 21.2 ns | 0.02x | 114 µs | 21.2 ns | 0.0002x | 11.7 ms | 21.1 ns | 0.000002x |
| copy-push | 166 ns | 1.01 µs | 6.1x | 14.2 µs | 99.4 µs | 7.0x | 1.51 ms | 12.6 ms | 8.3x |
| sort | 84.6 ns | 212 ns | 2.5x | 131 ns | 312 ns | 2.4x | 177 ns | 418 ns | 2.4x |

## In V8

| Work | `[T]`, 100 | `LinkedList<T>` | | `[T]`, 10000 | `LinkedList<T>` | | `[T]`, 1000000 | `LinkedList<T>` | |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| push | 3.59 ns | 14.0 ns | 3.9x | 4.30 ns | 16.4 ns | 3.8x | 3.88 ns | 149 ns | 38x |
| iterate | 0.93 ns | 5.65 ns | 6.0x | 0.84 ns | 6.05 ns | 7.2x | 0.84 ns | 6.75 ns | 8.0x |
| front | 534 ns | 19.1 ns | 0.04x | 47.9 µs | 19.6 ns | 0.0004x | 5.38 ms | 20.0 ns | 0.000004x |
| queue | 20.5 ns | 147 ns | 7.2x | 1.13 µs | 137 ns | 0.1x | 160 µs | 134 ns | 0.0008x |
| stack | 4.47 ns | 946 ns | 212x | 4.41 ns | 119 µs | 27011x | 4.47 ns | 131 ms | 29304204x |
| read | 1.55 ns | 126 ns | 81x | 1.55 ns | 16.6 µs | 10713x | 2.06 ns | 1.88 ms | 911805x |
| write | 1.91 ns | 496 ns | 260x | 1.94 ns | 59.6 µs | 30752x | 1.94 ns | 59.4 ms | 30650683x |
| middle | 534 ns | 961 ns | 1.8x | 48.8 µs | 107 µs | 2.2x | 4.88 ms | 141 ms | 29x |
| slice | 50.5 ns | 202 ns | 4.0x | 3.30 µs | 25.4 µs | 7.7x | 207 µs | 2.87 ms | 14x |
| copy-unshift | 671 ns | 13.4 ns | 0.02x | 82.0 µs | 13.4 ns | 0.0002x | 7.75 ms | 15.0 ns | 0.000002x |
| copy-push | 160 ns | 626 ns | 3.9x | 36.1 µs | 66.4 µs | 1.8x | 2.38 ms | 120 ms | 51x |
| sort | 35.4 ns | 70.8 ns | 2.0x | 57.8 ns | 102 ns | 1.8x | 85.0 ns | 270 ns | 3.2x |

An element of 1000000 takes 8 bytes in a `[T]` and 88 in a `LinkedList<T>`, in
V8.

The quickest of 3 runs; tsugi 0.6.3 with what is new in 0.6.4, wasmtime
52.0.0, Deno 2.9.10 (V8 15.8.62.23-rusty), on Apple M1.

## What the numbers say

- The front is the list's. `unshift` and `shift` take it 20 ns however long it
  is, where the array moves all that it has: 50 times as fast at 100 elements
  in wasmtime, and some 440,000 times at 1000000.
- So is a copy that is given one more at the front, for the same reason: the
  two lists share every cell but one, and the array is copied whole.
- As a queue the array is the faster at 100 elements, by 1.5 to 7 times. Its
  `shift` moves the rest a place down, quickly, and is overtaken before 10000.
- All that goes to a place is the array's. `xs[i]` takes it 2 to 4 ns, and the
  list a walk, of 6 to 16 ns a cell in wasmtime: 74 times as long at 100, and a
  million and a half times at 1000000. `write` makes the cells before the place
  anew as well.
- A list is a stack at its front and not at its end. `pop` has to walk to the
  last but one, and the `push` after it finds a cell there already, which other
  lists may count, and so makes all of them anew. That is the worst of the
  table, 16 ms in wasmtime and 131 ms in V8 at 1000000, against 12.5 and 4.5 ns.
- `copy-push` is slow for the same reason: only the first copy that is given one
  more at the end can go on from the last cell they share, and each of the rest
  makes cells of its own.
- In the middle neither is good. The array moves what comes after the place, and
  the list walks to it and makes what comes before it anew: 1.5 to 2.4 times as
  long in wasmtime, and in V8 up to 29 times.
- What walks from end to end, the list does in 6 to 10 times the array's time:
  a `for` asks it for each element through an `Iterator`, and reads an array's
  straight. `push` takes some 4 times as long, for a cell each, and `sort`
  2 to 3 times, as it sorts an array and makes a list of that.
- In V8 a million cells are more than its collector takes lightly, and what
  makes them all, `push`, `copy-push`, `middle` and `write`, takes several times
  as long for each as with 10000.
- An element takes 11 times the memory: a cell, the element in a box of its own
  and two links, against 8 bytes.

So a `[T]` is the one to take, unless elements come and go at the front, or
many versions of one list are kept that differ there.
