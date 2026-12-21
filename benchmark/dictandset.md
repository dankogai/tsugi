# Maps and sets

How the maps and sets of the modules
[critBitTree](../modules/critBitTree.md) and
[hashTrie](../modules/hashTrie.md) do against the built-in
[`[K:V]`](../documents/Dict.md) and [`[K:]`](../documents/Set.md).
[dictandset.tsugi](dictandset.tsugi) does the work, and
[dictandset.ts](dictandset.ts) builds it, runs it and prints the tables
below.

```sh
cd benchmark
deno run --config ../stage0/deno.json --allow-read --allow-write \
  --allow-run --allow-env dictandset.ts
```

It needs `deno` and `wasmtime`, and takes about ten minutes. A number
after it is how many keys, 10^6 if none, and another how many runs, 3 if
none.

Each number is how many times the built-in one's time, or memory, that
is: `2.0x` is twice as long, or twice as large. The work, on keys of
`Int64` and of `Text`:

- `insert`: 10^6 keys put in an empty one, in an order that looks random.
- `lookup`: each key looked up once, in another order.
- `miss`: 10^6 keys looked up that are not there.
- `iterate`: ten walks through all of it.
- `copy`: 100 copies of the whole, each given one new key.
- `remove`: each key taken out.
- `memory`: the bytes that are alive when it holds the 10^6 keys, less
  those before. The `Text` of a key is not counted, as the program holds
  it too. It is of V8 alone, which can be made to collect and then asked
  how much is left; `wasmtime run` does not say.

A `–` is what is not known: memory in wasmtime, and a time in V8 of less
than a millisecond, which is one tick of its clock.

## Dict

| Keys | Work | `CBTDict` wasmtime | `CBTDict` V8 | `CBADict` wasmtime | `CBADict` V8 | `HashTrieDict` wasmtime | `HashTrieDict` V8 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 8.1x | 8.1x | 5.3x | 4.1x | 13x | 12x |
| Int64 | lookup | 11x | 14x | 7.6x | 5.9x | 7.0x | 5.7x |
| Int64 | miss | 18x | 17x | 9.8x | 7.8x | 3.8x | 4.5x |
| Int64 | iterate | 29x | 33x | 89x | 116x | 24x | 22x |
| Int64 | copy | 0.00004x | – | 1.0x | 0.9x | 0.00004x | – |
| Int64 | remove | 19x | 14x | 19x | 11x | 30x | 22x |
| Int64 | memory | – | 1.3x | – | 0.7x | – | 1.6x |
| Text | insert | 11x | 8.3x | 8.0x | 4.3x | 13x | 11x |
| Text | lookup | 6.0x | 5.5x | 4.7x | 3.2x | 2.9x | 4.4x |
| Text | miss | 5.5x | 7.7x | 7.8x | 9.1x | 2.3x | 4.6x |
| Text | iterate | 61x | 75x | 110x | 150x | 52x | 49x |
| Text | copy | 0.00004x | – | 1.0x | 1.0x | 0.00004x | – |
| Text | remove | 11x | 5.5x | 10x | 5.0x | 13x | 8.1x |
| Text | memory | – | 1.3x | – | 0.7x | – | 1.6x |

## Set

| Keys | Work | `CBTSet` wasmtime | `CBTSet` V8 | `CBASet` wasmtime | `CBASet` V8 | `HashTrieSet` wasmtime | `HashTrieSet` V8 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 7.6x | 7.0x | 4.8x | 3.5x | 12x | 10x |
| Int64 | lookup | 15x | 20x | 8.5x | 8.5x | 7.5x | 9.1x |
| Int64 | miss | 19x | 24x | 11x | 12x | 4.6x | 6.9x |
| Int64 | iterate | 42x | 36x | 66x | 79x | 37x | 26x |
| Int64 | copy | 0.00007x | – | 1.3x | 1.3x | 0.00005x | – |
| Int64 | remove | 20x | 18x | 19x | 14x | 30x | 28x |
| Int64 | memory | – | 1.5x | – | 0.7x | – | 1.7x |
| Text | insert | 9.0x | 7.9x | 6.5x | 4.1x | 10x | 10x |
| Text | lookup | 5.9x | 6.2x | 4.7x | 3.3x | 2.8x | 4.9x |
| Text | miss | 5.9x | 8.2x | 8.4x | 9.1x | 2.6x | 4.8x |
| Text | iterate | 53x | 37x | 59x | 50x | 42x | 25x |
| Text | copy | 0.00005x | – | 1.0x | 1.2x | 0.00006x | – |
| Text | remove | 9.9x | 7.5x | 10x | 6.6x | 12x | 11x |
| Text | memory | – | 1.5x | – | 0.7x | – | 1.7x |

n = 1000000, the quickest of 3 runs; tsugi 0.4.2 (5b8ce37), wasmtime
51.0.0, Deno 2.9.9 (V8 15.8.62.23-rusty), on Apple M1.

## What the numbers say

- The built-in ones put in, look up and take out a key 2 to 30 times as
  fast as the modules, and are walked 22 to 150 times as fast: they are
  core's own arrays, hashed by core, and a `for` over one is a loop over
  those arrays.
- A copy that is changed is where `CBTDict`, `HashTrieDict` and their
  sets win, some 20,000 times as fast: they share their nodes, and make
  anew only those on the way to the new key. A `[K:V]`, a `[K:]` and a
  `CBADict` copy their arrays.
- `CBADict` and `CBASet` take the least memory, less than the built-in
  ones; those that share their nodes take the most.
- `HashTrieDict` misses the quickest of the three, as a key that is not
  there is found out in a node or two. It puts in and takes out the
  slowest, making a few nodes of 32 places each time.
- `CBADict` puts in and looks up faster than `CBTDict`, but its keys are
  the slowest to walk, 1.8 to 3.5 times as long as a `CBTDict`'s. They
  come in out of order here, and so do their slots and branches in its
  arrays: a walk reads here and there, and waits on the memory. A
  `CBASet` gives its keys alone, and comes nearer. Keys that come in in
  order are read straight through.
