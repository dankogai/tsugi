# Maps and sets

How fast the maps and sets of the modules
[critBitTree](../modules/critBitTree.md) and
[hashTrie](../modules/hashTrie.md) are against the built-in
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

## The work

Each kind of map, `[K:V]`, `CBTDict`, `CBADict` and `HashTrieDict`, and
each kind of set, `[K:]`, `CBTSet`, `CBASet` and `HashTrieSet`, does the
same work, written alike but for the type, on keys of `Int64` and of
`Text`:

- `insert`: 10^6 keys put in an empty one, each with its number, in an
  order that looks random: `i * 2654435761` modulo 2^32, and `"k"` and
  that number for the `Text` keys.
- `lookup`: each key looked up once, in another order.
- `miss`: 10^6 keys looked up that are not there.
- `iterate`: ten walks through every key, summing the values of a map,
  counting the elements of a set.
- `copy`: 100 copies of the whole, each given one new key. A copy of a
  `[K:V]`, a `[K:]` or a `CBADict` copies its arrays when it is changed;
  one of a `CBTDict` or a `HashTrieDict` shares its nodes, and makes anew
  only those on the way to the new key.
- `remove`: each key taken out, in the order of `lookup`.

- Each piece of work says a number, a count or a sum, and every kind must
  say what the built-in one says, in both ways, or `dictandset.ts` stops.
- The program reads the clock, `Date::now()`, before and after each
  piece of work, and the quickest of the runs counts. In V8 that clock
  ticks in whole milliseconds, which is why the work is as large as it
  is; a time that is less than one tick is `< 1 ms`.
- The number after a time is how many times the built-in one's it is.
- `wasmtime` is `wasmtime run`, with the heap that `bin/tsugi run` gives
  it; `V8` is the same wasm in Deno, with `host/tsugi.js`.

## Dict in wasmtime

| Keys | Work | `Dict` | `CBTDict` |  | `CBADict` |  | `HashTrieDict` |  |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 187 ms | 1178 ms | 6.3x | 818 ms | 4.4x | 1899 ms | 10.2x |
| Int64 | lookup | 76 ms | 746 ms | 9.9x | 497 ms | 6.6x | 425 ms | 5.6x |
| Int64 | miss | 47 ms | 762 ms | 16.2x | 488 ms | 10.4x | 165 ms | 3.5x |
| Int64 | iterate | 33 ms | 903 ms | 27.2x | 2864 ms | 86.8x | 847 ms | 25.6x |
| Int64 | copy | 4284 ms | 0.160 ms | 0.00004x | 4883 ms | 1.1x | 0.174 ms | 0.00004x |
| Int64 | remove | 66 ms | 1211 ms | 18.3x | 1218 ms | 18.4x | 1925 ms | 29.1x |
| Text | insert | 243 ms | 1941 ms | 8.0x | 1332 ms | 5.5x | 2174 ms | 9.0x |
| Text | lookup | 198 ms | 1123 ms | 5.7x | 982 ms | 4.9x | 569 ms | 2.9x |
| Text | miss | 131 ms | 730 ms | 5.6x | 977 ms | 7.5x | 293 ms | 2.2x |
| Text | iterate | 33 ms | 1972 ms | 59.9x | 3507 ms | 106.3x | 1681 ms | 51.0x |
| Text | copy | 4794 ms | 0.192 ms | 0.00004x | 5153 ms | 1.1x | 0.223 ms | 0.00005x |
| Text | remove | 195 ms | 1907 ms | 9.8x | 1949 ms | 10.0x | 2340 ms | 12.0x |

## Set in wasmtime

| Keys | Work | `Set` | `CBTSet` |  | `CBASet` |  | `HashTrieSet` |  |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 222 ms | 1227 ms | 5.5x | 759 ms | 3.4x | 1817 ms | 8.2x |
| Int64 | lookup | 59 ms | 785 ms | 13.2x | 517 ms | 8.7x | 466 ms | 7.9x |
| Int64 | miss | 39 ms | 817 ms | 20.9x | 493 ms | 12.6x | 205 ms | 5.3x |
| Int64 | iterate | 572 ms | 1278 ms | 2.2x | 1968 ms | 3.4x | 1113 ms | 1.9x |
| Int64 | copy | 4253 ms | 0.155 ms | 0.00004x | 4406 ms | 1.0x | 0.178 ms | 0.00004x |
| Int64 | remove | 67 ms | 1375 ms | 20.5x | 1263 ms | 18.8x | 1918 ms | 28.6x |
| Text | insert | 212 ms | 1774 ms | 8.4x | 1278 ms | 6.0x | 2059 ms | 9.7x |
| Text | lookup | 192 ms | 1128 ms | 5.9x | 909 ms | 4.7x | 539 ms | 2.8x |
| Text | miss | 127 ms | 708 ms | 5.6x | 949 ms | 7.5x | 317 ms | 2.5x |
| Text | iterate | 622 ms | 2274 ms | 3.7x | 2709 ms | 4.4x | 1906 ms | 3.1x |
| Text | copy | 4078 ms | 0.190 ms | 0.00005x | 5174 ms | 1.3x | 0.219 ms | 0.00005x |
| Text | remove | 195 ms | 1871 ms | 9.6x | 1896 ms | 9.7x | 2285 ms | 11.7x |

## Dict in V8

| Keys | Work | `Dict` | `CBTDict` |  | `CBADict` |  | `HashTrieDict` |  |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 87 ms | 704 ms | 8.1x | 357 ms | 4.1x | 1088 ms | 12.5x |
| Int64 | lookup | 43 ms | 588 ms | 13.7x | 257 ms | 6.0x | 251 ms | 5.8x |
| Int64 | miss | 25 ms | 421 ms | 16.8x | 193 ms | 7.7x | 114 ms | 4.6x |
| Int64 | iterate | 13 ms | 427 ms | 32.8x | 1513 ms | 116.4x | 288 ms | 22.2x |
| Int64 | copy | 1804 ms | < 1 ms | – | 1998 ms | 1.1x | < 1 ms | – |
| Int64 | remove | 54 ms | 738 ms | 13.7x | 564 ms | 10.4x | 1174 ms | 21.7x |
| Text | insert | 121 ms | 1054 ms | 8.7x | 541 ms | 4.5x | 1418 ms | 11.7x |
| Text | lookup | 147 ms | 827 ms | 5.6x | 488 ms | 3.3x | 702 ms | 4.8x |
| Text | miss | 71 ms | 517 ms | 7.3x | 626 ms | 8.8x | 285 ms | 4.0x |
| Text | iterate | 13 ms | 976 ms | 75.1x | 1960 ms | 150.8x | 647 ms | 49.8x |
| Text | copy | 2174 ms | < 1 ms | – | 2200 ms | 1.0x | < 1 ms | – |
| Text | remove | 190 ms | 1079 ms | 5.7x | 974 ms | 5.1x | 1580 ms | 8.3x |

## Set in V8

| Keys | Work | `Set` | `CBTSet` |  | `CBASet` |  | `HashTrieSet` |  |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Int64 | insert | 109 ms | 695 ms | 6.4x | 354 ms | 3.2x | 1068 ms | 9.8x |
| Int64 | lookup | 31 ms | 579 ms | 18.7x | 254 ms | 8.2x | 257 ms | 8.3x |
| Int64 | miss | 18 ms | 431 ms | 23.9x | 196 ms | 10.9x | 115 ms | 6.4x |
| Int64 | iterate | 105 ms | 465 ms | 4.4x | 1014 ms | 9.7x | 325 ms | 3.1x |
| Int64 | copy | 1460 ms | < 1 ms | – | 1668 ms | 1.1x | < 1 ms | – |
| Int64 | remove | 41 ms | 722 ms | 17.6x | 549 ms | 13.4x | 1146 ms | 28.0x |
| Text | insert | 136 ms | 1066 ms | 7.8x | 542 ms | 4.0x | 1379 ms | 10.1x |
| Text | lookup | 144 ms | 886 ms | 6.2x | 473 ms | 3.3x | 843 ms | 5.9x |
| Text | miss | 68 ms | 550 ms | 8.1x | 605 ms | 8.9x | 487 ms | 7.2x |
| Text | iterate | 142 ms | 1138 ms | 8.0x | 1483 ms | 10.4x | 772 ms | 5.4x |
| Text | copy | 1775 ms | < 1 ms | – | 2038 ms | 1.1x | < 1 ms | – |
| Text | remove | 148 ms | 1111 ms | 7.5x | 963 ms | 6.5x | 1569 ms | 10.6x |

n = 1000000, the quickest of 3 runs; tsugi 0.4.2 (0b6907a),
wasmtime 51.0.0, Deno 2.9.9 (V8 15.8.62.23-rusty), on an Apple
M1.

## What the numbers say

- The built-in ones are the quickest at what a hash table is for: they
  put in, look up and take out a key 2 to 30 times as fast as any of the
  three modules, as they are core's own arrays, hashed by core.
- A copy that is changed is where the modules that share their nodes
  win: a `CBTDict` or a `HashTrieDict` and their sets make a changed copy
  of 10^6 keys in about two microseconds, where a `[K:V]` and a
  `CBADict` copy every array, about 40 milliseconds a copy in wasmtime.
- `HashTrieDict` misses the quickest of the three by far, as a key that
  is not there is found out in a node or two, and looks up the quickest
  in wasmtime; it puts in and takes out the slowest, making a few nodes
  of 32 places each time.
- `CBADict` puts in and looks up faster than `CBTDict`, with fewer and
  larger pieces to follow, and takes out about as fast; but it walks its
  keys the slowest of all, 1.2 to 3.5 times as long as a `CBTDict`. The
  keys here come in out of order, and so do their slots and branches in
  its arrays: a walk reads the arrays here and there, and waits on the
  memory at most steps. A `CBASet` gives its keys alone, and comes
  nearest. Keys that come in in order are read straight through, as
  they lie, which these are not.
- The built-in `[K:]` walks its elements 8 to 19 times as long as a
  `[K:V]` walks its entries: the checker makes a `for` over a `[K:V]` a
  loop over its arrays, and leaves one over a `[K:]`, which is a struct
  of a `[K:Bool]`, to the iterator of a `Sequence`.
- V8 runs each kind about twice as fast as wasmtime.
