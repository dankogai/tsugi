# Buffer

A `Buffer<T>` is one large block of numbers, side by side in memory: the samples
of a sound, the pixels of a picture, the weights of a language model. It holds
up to nearly 4 GiB, in every engine, where an [array](Array.md) ends at about 1
GiB.

An array is what to use otherwise. It is a value, it grows, it holds anything,
and nobody has to give it back.

```typescript
let main() {
  let w = Buffer<F32>(1_000_000)
  w[5] = 0.5
  w[-1] = 2.0
  say("0: ", w.count, ' ', w[5], ' ', w[0])
  say("1: ", w.reduce(0.0) { $0 + F64($1) })
  say("2: ", w[4 ..< 7])
  w.fill(1.0)
  say("3: ", w.every { $0 == 1.0 })
  w.free()
  say("4: ", w.count)
}
```

```text
0: 1000000 0.5 0.0
1: 2.5
2: [0.0, 0.5, 0.0]
3: true
4: 0
```

## Making one

| Written             | Is                                                       |
| ------------------- | -------------------------------------------------------- |
| `Buffer<T>(n)`      | a `Buffer<T>` of `n` elements, each 0; it traps where there is no room, and says how much was asked for |
| `Buffer<T>::of(n)`  | the same as a `Buffer<T>?`, `nil` where there is no room |

`T` is one of these, which are `Storable`: the integers `I8` to `I64` and `U8`
to `U64`, `F32`, `F64`, `Byte`, and the six [vectors](Vector.md). Each takes the
bytes that its name says. A struct, a `Text` or a `BigInt` is none, and neither
is a `Bool`. A function that takes a Buffer of any of them says so:
`let sum<T:Storable & Numeric>(w:Buffer<T>):T`.

A Buffer has the number of elements that it was made with, and does not grow.

## What it has

| Written                    | Is                                                |
| -------------------------- | ------------------------------------------------- |
| `w.count`                  | how many elements it has                          |
| `w[i]`, `w[i] = x`         | the element at `i`, counted from the end below 0  |
| `w[a ..< b]`               | those elements in an array, a copy                |
| `w[a ..< b] = xs`          | puts the elements of an array there, as many      |
| `w.toArray()`              | all of them in an array                           |
| `w.fill(x)`                | makes every element `x`                           |
| `w.fill(x, part: a ..< b)` | makes those `x`                                   |
| `w.copy(from: v)`          | copies the elements of `v`, a `Buffer<T>` too, over the first ones |
| `w.copy(from: v, part: a ..< b, at: i)` | copies those of `v` over the ones from `i` on; `v` may be `w` |
| `w.vector(at: i)`          | the elements from `i` on, [in a vector](#in-vectors) |
| `w.setVector(v, at: i)`    | puts the lanes of a vector there                  |
| `w.free()`                 | [gives the memory back](#giving-it-back)          |

It is a [`Collection<T>`](Sequence.md#collection), so `for`, `map`, `filter`,
`find`, `indexOf`, `reduce`, `sorted()` and the rest work, and what they make is
an array.
`fill` and `copy` are far faster than a loop: they are the instructions that
WebAssembly has for this.

A place that is not there stops the program, as that of an array does. So does
an array of another length in `w[a ..< b] = xs`.

## It is shared

A copy of a Buffer is the same block, as that of a [link](Link.md) is the same
cell. What one changes, all see, and a function may change the Buffer that it is
given. So a `let` is enough to write into one, and no function takes it as
`var`.

```typescript
let double(w:Buffer<I32>) {
  for i in 0 ..< w.count { w[i] *= 2 }
}

let main() {
  let a = Buffer<I32>(3)
  a[0 ..< 3] = [1, 2, 3]
  let b = a
  double(b)
  say("0: ", a.toArray())
  var part = a[0 ..< 2]
  part[0] = 100
  say("1: ", part, a.toArray())
}
```

```text
0: [2, 4, 6]
1: [100, 4][2, 4, 6]
```

To have two, copy one: `let c = Buffer<I32>(a.count)`, then `c.copy(from: a)`.
Two Buffers are not compared by `==`; their arrays are. `say(a)` writes how many
elements it has, `Buffer(3)`, as they may be a thousand million, and
`say(a.toArray())` writes them. So a struct that holds a Buffer can be printed.

## Giving it back

`w.free()` gives the memory back, for the next Buffer. A Buffer that is not
freed lasts as long as the program, also when nothing has it any more:
WebAssembly does not tell a program when a value is gone. So one that is made
once needs no `free`, and one that is made again and again does.

A freed Buffer has no elements, and neither have its copies. Any use of an
element stops the program, so what is there next is never read by mistake. To
free it again does nothing.

```typescript
let main() {
  var most = 0
  for size in [300_000_000, 100, 200_000_000] {
    let w = Buffer<Byte>(size)
    w[0] = 'a'
    most = max(most, w.count)
    w.free()
  }
  say("0: ", most)
  let w = Buffer<Byte>(3)
  let same = w
  w.free()
  say("1: ", same.count, same.at(0))
  say("2: ", Buffer<F64>::of(1 << 40).map { $0.count })
}
```

```text
0: 300000000
1: 0nil
2: nil
```

What was given back is not returned to the system while the program runs. All
the Buffers of a program are in one memory of 4 GiB, less 64 KiB that the host
uses.

## From a file

A [`File`](File.md) is read right into a Buffer and written from one, with no
array in between. Under wasmtime, and in the JavaScript engines too, that is
several times as fast as `f.read(at: i, count: n)`.

| Written                    | Result                   | Is                       |
| -------------------------- | ------------------------ | ------------------------ |
| `f.read(at: i, into: w)`   | `Result<I64, FileError>` | fills `w` from the place `i` of the file, and says how many bytes there were |
| `f.write(from: w, at: i)`  | `Result<(), FileError>`  | writes all of `w` there, or after all there is without `at:` |

Both take `part: a ..< b`, the elements to read into or to write. `at:` counts
the bytes of the file, and so does what `read` gives: fewer than the Buffer has
room for where the file ends before that, and the elements after them stay as
they were.

```typescript
let work():Result<(), FileError> {
  let f = try File::create('weights.bin')
  let w = Buffer<F32>(1000)
  for i in 0 ..< w.count { w[i] = F32(i) / 2.0 }
  try f.write(from: w)
  say("0: ", f.count)

  let some = Buffer<F32>(4)
  say("1: ", try f.read(at: 400, into: some), some.toArray())
  say("2: ", try f.read(at: 3992, into: some), some.toArray())
  f.close()
}

let main() { say("3: ", work()) }
```

```text
0: 4000
1: 16[50.0, 50.5, 51.0, 51.5]
2: 8[499.0, 499.5, 51.0, 51.5]
3: ok(())
```

An element of several bytes has its lowest first, as in nearly every file of
weights or samples (little-endian).

## In vectors

`w.vector(at: i)` takes the elements from `i` on in one [vector](Vector.md), 4
of a `Buffer<F32>`, and `w.setVector(v, at: i)` puts one there. Each is one
instruction and the check that all of its lanes are in the Buffer. `i` may be
any place, and counts from the start. The vector is the one whose lanes are of
the Buffer's type, and there is none for unsigned numbers or a `Byte`.

```typescript
let dot(a:Buffer<F32>, b:Buffer<F32>):F32 {
  var four = VF32x4(repeating: 0.0)
  var i = 0
  while i + 4 <= a.count {
    let x = a.vector(at: i)
    four += x * b.vector(at: i)
    i += 4
  }
  var sum = four.0 + four.1 + four.2 + four.3
  while i < a.count {
    sum += a[i] * b[i]
    i += 1
  }
  sum
}

let main() {
  let a = Buffer<F32>(10)
  let b = Buffer<F32>(10)
  for i in 0 ..< 10 { a[i] = F32(i) }
  b.fill(2.0)
  say("0: ", dot(a, b))
}
```

```text
0: 90.0
```

## Where it runs

- Everywhere, in the memory of 32 bits that every engine has. `eval` has it too,
  in the memory of the program that calls it.
- In Deno, Node and Bun a loop over a Buffer takes the time of one over an
  array. Under wasmtime it takes up to twice that, and in vectors less.
- A program that uses no Buffer is the same with it in the language, to the
  byte.
- A program with a type `Buffer` of its own keeps it.