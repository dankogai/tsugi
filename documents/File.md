# File

A `File` is an open file, read and written in pieces. It is for what is too
large to hold at once: an `.iso`, a movie, the weights of a language model. The
file may have any size, in any engine; only the piece is in memory.

For a file that does fit, [`readFile` and `writeFile`](Toplevel.md#files) are
all it takes.

```typescript
let work():Result<(), FileError> {
  let f = try File::create('notes.bin')
  try f.write('hello')
  try f.write(', world')
  try f.write('J', at: 0)
  say("0: ", f.count)
  say("1: ", try f.read(at: 0, count: 5))
  say("2: ", try f.read(at: 7))
  say("3: ", try f.read(at: 10, count: 100))
  f.close()
}

let main() {
  say("4: ", work())
  say("5: ", readFile('notes.bin'))
}
```

```text
0: 12
1: Jello
2: world
3: ld
4: ok(())
5: ok('Jello, world')
```

## Opening one

| Written                          | Is                                           |
| -------------------------------- | -------------------------------------------- |
| `File::open(path)`               | the file at `path`, to be read               |
| `File::open(path, writing: true)` | the same, to be written too, as it is       |
| `File::create(path)`             | an empty file at `path`, in place of what was there, to be written and read |

Each is a `Result<File, FileError>`, as `readFile` is a `Result`:
[Result.md](Result.md#files) has the reasons. A path is found as that of
`readFile` is, and is a `Text` or `Bytes`, as is the `data` that is written.

## What it has

| Written                    | Result                     | Is                          |
| -------------------------- | -------------------------- | --------------------------- |
| `f.count`                  | `I64`                      | how many bytes it has now   |
| `f.read(at: i, count: n)`  | `Result<Bytes, FileError>` | the `n` bytes from the place `i`, or fewer if it ends before that |
| `f.chunks(size: n)`        | `Lazy<Result<Bytes, FileError>>` | all of it in order, [`n` bytes at a time](#piece-by-piece) |
| `f.lines()`                | `Lazy<Result<Bytes, FileError>>` | [its lines](#line-by-line), without their ends |
| `f.read(at: i, into: w)`   | `Result<I64, FileError>`   | how many bytes went into a [`Buffer`](Buffer.md#from-a-file), which is faster |
| `f.write(data)`            | `Result<(), FileError>`    | `data`, after all there is  |
| `f.write(data, at: i)`     | `Result<(), FileError>`    | `data` from the place `i`, over what is there |
| `f.write(from: w, at: i)`  | `Result<(), FileError>`    | the elements of a `Buffer`, there or after all there is |
| `f.close()`                | `Result<(), FileError>`    | lets go of it               |

- A file has no place of its own that a `read` moves on: each says where.
  Without `at:` it is from the start, and without `count:` to the end.
- At the end of the file and after it there is nothing to read: `.ok('')`, and
  no error.
- To write past the end makes the file longer, with zeros in between, which
  most systems keep without using the disk.
- What `write` wrote has been handed to the host when it returns.
- To write to a file that was opened only to be read is `.err(.denied)`.
- A copy of a `File` is the same open file: `let g = f` opens nothing, and once
  `g` is closed `f` is too.
- `say(f)` writes `File(open)` or `File(closed)`.
- A program that ends closes its files. One that opens many closes each when it
  is done with it, for a host lets a program have only so many open at once.

These are mistakes in the program, and stop it: a file that is used after it was
closed (to close it again does nothing), a place or a count below zero, chunks
of no bytes, and a piece too large for an array, which ends at about 1 GiB. A
larger piece goes into a [`Buffer`](Buffer.md), up to nearly 4 GiB.

## Piece by piece

`f.chunks(size: n)` is the file from its first byte to its last, `n` bytes at a
time, and what is left at the end:

```typescript
let work():Result<(), FileError> {
  let f = try File::create('digits.txt')
  try f.write('3.14159265')
  for page in f.chunks(size: 4) { say("0: ", try page) }
  for page in f.chunks() { say("1: ", page) }
  f.close()
}

let main() { say("2: ", work()) }
```

```text
0: 3.14
0: 1592
0: 65
1: ok('3.14159265')
2: ok(())
```

- Each is read when the loop comes to it, so one is in memory at a time, and
  what a `break` leaves is not read.
- Each is a `Result`, for a disk may fail halfway: `try page` is its bytes, or
  else returns the failure. One that failed is the last.
- `f.chunks()` takes 1 MiB at a time, which is large enough to be fast. The name
  may be left out: `f.chunks(0x10_0000)`.
- It is a [`Lazy`](Sequence.md), so `map`, `filter` and the rest work, and each
  walk begins at the start of the file.

### Line by line

`f.lines()` is the lines of a text file, as `s.lines()` is [those of
Bytes](Bytes.md#text): each without the newline at its end, or the carriage
return and the newline.

```typescript
let work():Result<(), FileError> {
  let f = try File::create('log.txt')
  try f.write('start\nerror: no disk\r\nerror: no paper\nend')
  for line in f.lines() {
    if (try line).startsWith('error') { say("0: ", try line) }
  }
  say("1: ", f.lines().prefix(1).toArray())
  f.close()
}

let main() { say("2: ", work()) }
```

```text
0: error: no disk
0: error: no paper
1: [ok('start')]
2: ok(())
```

- The file is read 1 MiB at a time, as the loop comes to it, so a log of any
  size takes no more memory than that and its longest line.
- What is said above of the pieces holds for the lines: each is a `Result`, one
  that failed is the last, and each walk begins at the start of the file.

### By places

What goes by places, or not in order, takes `read`. This is the same walk with a
place for each piece:

```typescript
let mib = 1 << 20

// Copies a file of any size.
let copy(from:Bytes, to:Bytes):Result<I64, FileError> {
  let source = try File::open(from)
  let target = try File::create(to)
  for at in (0 ..< source.count).stride(by: mib) {
    try target.write(try source.read(at: at, count: mib), at: at)
  }
  let n = target.count
  try source.close()
  try target.close()
  .ok(n)
}

let main() {
  say("0: ", writeFile('a.bin', array(3_000_000) { Byte($0 % 251) }))
  say("1: ", copy('a.bin', to: 'b.bin'))
  say("2: ", readFile('a.bin') == readFile('b.bin'))
  say("3: ", copy('none', to: 'c.bin'))
}
```

```text
0: ok(())
1: ok(3000000)
2: true
3: err(no such file or directory)
```

A place is an `I64`, so it goes past 4 GiB as it goes anywhere else. This writes
the two ends of a file of 5 GiB:

```typescript
let work():Result<(), FileError> {
  let f = try File::create('large.bin')
  try f.write('begin')
  try f.write('end', at: 5 * (1 << 30) - 3)
  say("0: ", f.count)
  say("1: ", f.read(at: f.count - 5))
  // Empty again, so that nothing is left of it.
  try (try File::create('large.bin')).close()
  f.close()
}

let main() { say("2: ", work()) }
```

```text
0: 5368709120
1: ok('\0\0end')
2: ok(())
```

## Beside a file

`readDirectory`, `fileInfo`, `removeFile`, `makeDirectory` and `removeDirectory`
take a path and no `File`: they are in [Toplevel.md](Toplevel.md#files).

## Where it runs

- Under WASI, and in Deno, Node and Bun by [`bin/tsugi-js`](../host/README.md),
  it is an open file of the system's.
- A host of your own may have an `open` for it. One that has only `readFile` and
  `writeFile`, as the one in memory that the browser uses, works too, but it is
  asked for the whole file at each piece.
- A [library](library.md) built with `--lib --js` has no files:
  `File::open` gives an `.err`.
