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
| push | 8.40 ns | 29.1 ns | 3.5x | 11.5 ns | 74.2 ns | 6.5x | 8.22 ns | 41.4 ns | 5.0x |
| iterate | 2.02 ns | 18.9 ns | 9.3x | 1.88 ns | 18.4 ns | 9.8x | 1.92 ns | 18.5 ns | 9.6x |
| front | 14.6 ns | 22.6 ns | 1.6x | 24.2 ns | 28.6 ns | 1.2x | 22.9 ns | 29.6 ns | 1.3x |
| queue | 12.5 ns | 35.1 ns | 2.8x | 12.3 ns | 82.4 ns | 6.7x | 12.5 ns | 88.2 ns | 7.0x |
| stack | 12.2 ns | 2.38 µs | 195x | 12.0 ns | 348 µs | 29018x | 12.2 ns | 18.8 ms | 1541554x |
| read | 4.00 ns | 291 ns | 73x | 4.01 ns | 33.0 µs | 8250x | 4.52 ns | 31.8 ms | 7032492x |
| write | 4.47 ns | 865 ns | 194x | 4.44 ns | 174 µs | 39073x | 4.48 ns | 12.2 ms | 2713476x |
| middle | 392 ns | 1.83 µs | 4.7x | 90.4 µs | 211 µs | 2.3x | 8.64 ms | 18.4 ms | 2.1x |
| slice | 43.4 ns | 442 ns | 10x | 5.07 µs | 54.7 µs | 11x | 254 µs | 6.48 ms | 25x |
| copy-unshift | 217 ns | 61.2 ns | 0.3x | 17.1 µs | 71.4 ns | 0.004x | 5.26 ms | 22.8 ns | 0.000004x |
| copy-push | 155 ns | 1.01 µs | 6.5x | 42.1 µs | 192 µs | 4.6x | 1.71 ms | 16.9 ms | 9.9x |
| sort | 46.4 ns | 191 ns | 4.1x | 106 ns | 297 ns | 2.8x | 154 ns | 392 ns | 2.5x |

## In V8

| Work | `[T]`, 100 | `LinkedList<T>` | | `[T]`, 10000 | `LinkedList<T>` | | `[T]`, 1000000 | `LinkedList<T>` | |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| push | 3.59 ns | 12.8 ns | 3.6x | 4.20 ns | 15.6 ns | 3.7x | 4.00 ns | 143 ns | 36x |
| iterate | 0.95 ns | 4.96 ns | 5.2x | 0.88 ns | 5.18 ns | 5.9x | 0.88 ns | 6.00 ns | 6.9x |
| front | 7.75 ns | 15.3 ns | 2.0x | 7.39 ns | 16.5 ns | 2.2x | 7.87 ns | 16.2 ns | 2.1x |
| queue | 4.29 ns | 166 ns | 39x | 4.23 ns | 139 ns | 33x | 4.29 ns | 164 ns | 38x |
| stack | 4.29 ns | 961 ns | 224x | 4.29 ns | 121 µs | 28217x | 4.29 ns | 123 ms | 28661077x |
| read | 1.61 ns | 122 ns | 76x | 1.61 ns | 16.4 µs | 10164x | 2.06 ns | 1.94 ms | 942199x |
| write | 1.91 ns | 496 ns | 260x | 1.91 ns | 61.5 µs | 32256x | 1.91 ns | 60.0 ms | 31457280x |
| middle | 458 ns | 977 ns | 2.1x | 23.4 µs | 109 µs | 4.7x | 4.50 ms | 112 ms | 25x |
| slice | 44.8 ns | 202 ns | 4.5x | 3.17 µs | 23.9 µs | 7.5x | 398 µs | 2.81 ms | 7.1x |
| copy-unshift | 175 ns | 13.6 ns | 0.08x | 41.0 µs | 14.3 ns | 0.0003x | 3.38 ms | 16.2 ns | 0.000005x |
| copy-push | 153 ns | 626 ns | 4.1x | 17.6 µs | 69.3 µs | 3.9x | 2.69 ms | 122 ms | 45x |
| sort | 21.4 ns | 53.7 ns | 2.5x | 46.9 ns | 89.1 ns | 1.9x | 81.0 ns | 263 ns | 3.2x |

An element of 1000000 takes 8 bytes in a `[T]` and 88 in a `LinkedList<T>`, in
V8.

The quickest of 5 runs; tsugi 0.7.12 with what is new in 0.7.13, wasmtime
52.0.0, Deno 2.9.10 (V8 15.8.62.23-rusty), on Apple M1.

## What the numbers say

- The front is both's. Until 0.7.13 it was the list's alone: `unshift` and
  `shift` moved all that the array has, 1.5 ms at 1000000. An array that is
  shifted keeps where it begins now, with room before it, and takes 15 to 25 ns
  over the two however long it is, as the list does.
- As a queue the array is the faster at any size, by 3 to 7 times in wasmtime
  and more than 30 in V8. Before, its `shift` was overtaken before 10000.
- A copy that is given one more at the front is the list's: the two lists share
  every cell but one, and the array is copied whole.
- All that goes to a place is the array's. `xs[i]` takes it 2 to 5 ns, and the
  list a walk, of 6 ns a cell in wasmtime and ten times that once the cells are
  more than fit in the cache: 73 times as long at 100, and millions of times at
  1000000. `write` makes the cells before the place anew as well.
- A list is a stack at its front and not at its end. `pop` has to walk to the
  last but one, and the `push` after it finds a cell there already, which other
  lists may count, and so makes all of them anew. That is the worst of the
  table, 19 ms in wasmtime and 123 ms in V8 at 1000000, against 12 and 4 ns.
- `copy-push` is slow for the same reason: only the first copy that is given one
  more at the end can go on from the last cell they share, and each of the rest
  makes cells of its own.
- In the middle neither is good. The array moves what comes after the place, and
  the list walks to it and makes what comes before it anew: 2 to 5 times as
  long in wasmtime, and in V8 2 to 25 times.
- What walks from end to end, the list does in 5 to 10 times the array's time:
  a `for` asks it for each element through an `Iterator`, and reads an array's
  straight. `push` takes 4 to 7 times as long, for a cell each, and `sort`
  2 to 4 times, as it sorts an array and makes a list of that.
- In V8 a million cells are more than its collector takes lightly, and what
  makes them all, `push`, `copy-push`, `middle` and `write`, takes several times
  as long for each as with 10000.
- An element takes 11 times the memory: a cell, the element in a box of its own
  and two links, against 8 bytes.

So a `[T]` is the one to take, unless many versions of one list are kept that
differ at the front.
