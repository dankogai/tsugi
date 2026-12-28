# Vector

`VI32x4` is a vector of 128 bits: four `Int32`s side by side, which one
instruction works on together, as the SIMD of WebAssembly does. There is
one for each shape that WebAssembly has:

| Type     | Lanes                 |
| -------- | --------------------- |
| `VI8x16` | sixteen `Int8`s       |
| `VI16x8` | eight `Int16`s        |
| `VI32x4` | four `Int32`s         |
| `VI64x2` | two `Int64`s          |
| `VF32x4` | four `Float32`s       |
| `VF64x2` | two `Float64`s        |

A vector is made and read as a tuple is, of its lanes:

```typescript
let main() {
  let v = VI32x4(0xde, 0xad, 0xbe, 0xef)
  say("0: ", v)
  say("1: ", v.0, " ", v.3)
  let w = VI32x4(repeating: 2)
  say("2: ", w)
  say("3: ", v + w)
  say("4: ", v * w - v)
  say("5: ", VF64x2(1.5, -2.25) * VF64x2(repeating: 2.0))
  say("6: ", VI64x2::zero)
}
```

```text
0: (222, 173, 190, 239)
1: 222 239
2: (2, 2, 2, 2)
3: (224, 175, 192, 241)
4: (222, 173, 190, 239)
5: (3.0, -4.5)
6: (0, 0)
```

- `VI32x4(a, b, c, d)` is a vector of its lanes, given in order, each of
  the type of a lane; a number written out takes that type, as it does
  where an `Int32` is wanted. `VI32x4(repeating: x)` has `x` in every
  lane, and `VI32x4::zero` has 0.
- `v.0`, `v.1` and so on are the lanes, counted from zero, each a number
  of the lanes' type. A lane cannot be assigned to: `v.0 = 1` is an
  error, as it is of a tuple. Make a new vector instead.
- A vector is a value, as a number is. It is kept in a variable, an
  array, a struct, an optional or a closure as any value is.
- It is printed as a tuple of its lanes, `(222, 173, 190, 239)`. Every
  vector is `Equatable` and `Textable`, and a vector of integers is
  `Hashable` too, so it can be the key of a map. None is `Comparable`.

A vector is taken out of a [`Buffer`](Buffer.md#in-vectors) of its lanes, and
put back, by one instruction: `let v:VF32x4 = w.vector(at: i)` and
`w.setVector(v, at: i)`. An array of numbers gives its elements one by one.

## Arithmetic

Every operator that a lane's number has, a vector has, and it does to
each lane what the operator does to that number:

```typescript
let main() {
  let v = VI8x16(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16)
  let ten = VI8x16(repeating: 10)
  say("0: ", v &* ten)
  say("1: ", v / VI8x16(repeating: 4), " ", v % VI8x16(repeating: 4))
  say("2: ", v << 3, " ", -v >> 1)
  say("3: ", v & VI8x16(repeating: 1), " ", ~v)
  say("4: ", v == v, " ", v != ten)
}
```

```text
0: (10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, -126, -116, -106, -96)
1: (0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4) (1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0)
2: (8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120, -128) (-1, -1, -2, -2, -3, -3, -4, -4, -5, -5, -6, -6, -7, -7, -8, -8)
3: (1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0) (-2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14, -15, -16, -17)
4: true true
```

- Of integers, `+`, `-`, `*`, `/`, `%` and `-v` trap where a lane does
  not fit or is divided by zero, as they do of its number; `&+`, `&-`,
  `&*` and `&/` wrap around. `v * ten` above would trap: 130 is no
  `Int8`.
- `&`, `|`, `~` and `~v` are of the bits of every lane. `v << n`,
  `v >> n`, `v &<< n` and `v &>> n` shift every lane by the same `n`,
  of the lanes' type, as the four shift one number: `<<` and `>>` the
  other way by a negative `n`, and past every bit by too great a one;
  `&<<` and `&>>` by `n` modulo the bits of a lane.
- Of floats, `+`, `-`, `*`, `/`, `%` and `-v` are those of a lane's
  float. A float vector has no `&+` and no bits.
- `a == b` is true where every lane of `a` equals that of `b`, so a
  vector with a `nan` in it is not equal to itself. `a === b` is true
  where every lane is identical, the same bits or both `nan`.
- The two sides are always of one type: `v + 1` is an error, and
  `v + VI32x4(repeating: 1)` is what it means.

## What is one instruction

Each operator that WebAssembly has for the shape is one instruction:
`&+`, `&-`, `&*`, `&`, `|`, `~`, `~v`, `&<<` and `&>>` of integers, and
`+`, `-`, `*`, `/` and `-v` of floats. WebAssembly multiplies no bytes,
so `&*` and `*` of a `VI8x16` are a few instructions: the bytes are
multiplied into lanes of sixteen bits, which hold every product, and
the low byte of each is the answer. `*` also narrows them to bytes the
other way, which keeps a product that does not fit at the least or the
greatest byte, and traps where the two differ. `*` of a `VI16x8` is
done the same way in lanes of 32 bits, beside `&*`, which is its one
instruction, and `*` of a `VI32x4` in lanes of 64 bits. No instruction
narrows those, so the wrapped Int32s are widened again instead, and
`*` traps where they differ from the products. The rest are worked out
in core.tsugi:

- `+`, `-` and `-v` of integers are the instruction that wraps around,
  and a few more that see whether a lane's sign came out wrong.
- `*` of `Int64`s, `/`, `%` and `&/`, and `%` of floats
  are worked out lane by lane, for WebAssembly divides no integers.
- `<<` and `>>` are `&<<` and `&>>` once the count is seen to.

[benchmark/README.md](../benchmark/README.md#simd) measures what that
comes to against numbers one at a time.
