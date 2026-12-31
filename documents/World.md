# World

A `World` evaluates tsugi while a program runs. `w.eval(source)` checks the
source and runs it, and its answer is a `Result<Value, Text>`: `.ok` with
the value of the last statement, or `.err` with what went wrong. What the
source declares stays in the World for the next `eval`.

```typescript
let main() {
  var w = World()
  say("0: ", w.eval("42.0 + 0.195"))
  say("1: ", w.eval("let double(n:I64):I64 { n * 2 }"))
  say("2: ", w.eval("double(21)"))
  say("3: ", w.eval("double(1.5)"))
  say("4: ", w.eval("[1, 2, 3].map { double($0) }"))
  if let .ok(.int(n)) = w.eval("double(3) + 1") { say("5: ", n * 10) }
}
```

```text
0: ok(42.195)
1: ok(())
2: ok(42)
3: err("1:8: argument 1 of `double` must be Int64, found Float64")
4: ok([2, 4, 6])
5: 70
```

The source is tsugi, checked as strictly as any program: `"42 + .195"` is
an error, because `.195` is no float and an Int64 does not add to one.

## At a glance

| Name               | Result                   | Does                                         |
| ------------------ | ------------------------ | -------------------------------------------- |
| `World()`          | `World`                  | a world with nothing in it but the standard library |
| `w.eval(source)`   | `Result<Value, Text>`    | checks `source`, a `Text`, and runs it in `w` |
| `w.fetch(source)`  | `Promise<Result<[Text], Text>>` | fetches the modules `source` [uses by URL](#modules-by-url) and are not there |
| `global`           | `World`                  | the world the program has from the start     |
| `eval(source)`     | `Result<Value, Text>`    | `global.eval(source)`                        |

## A piece of source

What `eval` takes is what the top of a file may hold: declarations of
functions, types, traits, extensions and variables, and statements, in any
order. They are added to the World's program, and its statements and the
initializers of its variables run in the order they are written.

- The answer is the value of the last statement, if the source ends in
  one, of whatever type it is; `()` if it ends in a declaration.
- Everything declared stays: a later `eval` in the same World can call the
  function, read and assign the variable, use the type.
- A name cannot be declared twice in one World, any more than in one
  program.
- What the source prints, it prints, as the program itself would.
- Each World is a program of its own. `World()` makes a new one; `global`
  is one that every file of the program shares, and `eval(source)` is
  `global.eval(source)`.
- `eval` changes the World, which keeps what it declares, so it is
  declared `var .eval`: a World is kept in a `var` to be given source,
  `var w = World()`.

```typescript
let main() {
  var w = World()
  say("0: ", w.eval("var count = 0"))
  say("1: ", w.eval("for i in 1 ... 4 { count += i }; count"))
  say("2: ", w.eval("struct Point { .x:I64, .y:I64 }"))
  say("3: ", w.eval("let p = Point { x: count, y: 2 }"))
  say("4: ", w.eval("say(p.x * p.y); p"))
  var fresh = World()
  say("5: ", fresh.eval("count"))
  say("6: ", eval("let shared = 5"))
  say("7: ", global.eval("shared * 2"))
}
```

```text
0: ok(())
1: ok(10)
2: ok(())
3: ok(())
20
4: ok(Point(x: 10, y: 2))
5: err("1:1: unknown variable `count`")
6: ok(())
7: ok(10)
```

## `Value`

The value of a program that a World runs is a `Value`, one of:

| Choice                          | For                                              |
| ------------------------------- | ------------------------------------------------ |
| `.int(I64)`                     | an integer of any type, and a `Byte`              |
| `.uint(U64)`                    | a `U64` that no `I64` holds, past `I64::max` |
| `.float(F64)`, `.float32(F32)`  | a float                                          |
| `.bool(Bool)`                   | a `Bool`                                         |
| `.bytes(Bytes)`                 | `Bytes`                                          |
| `.string(Text)`                 | a `Text`                                         |
| `.unit`                         | `()`                                             |
| `.array([Value])`               | an array                                         |
| `.map(keys:[Value], values:[Value])` | a map, its keys in the order they were set  |
| `.set([Value])`                 | a set                                            |
| `.record(of:Bytes, fields:[Value], names:[Bytes] = [], shown:Text? = nil)` | a struct or a tuple, its fields in the order declared |
| `.choice(of:Bytes, name:Bytes, fields:[Value], names:[Bytes] = [], shown:Text? = nil)` | a choice of a union or an `enum` |
| `.function(...)`                | a function                                       |

`of` is the full name of the type and `name` that of the choice: `Point`,
`STD::Option` as `core.Option`, `core.Option.some`. `names` are the
labels of the fields, those of a struct and of a choice declared with
them, and empty for a tuple and the rest. `shown` is what a value is written
as if its type has a `toText` of its own, as a `Date` does. A pattern may leave
them out, as the one below does, since they have a default.

```typescript
let main() {
  for source in [`(1, "one")`, `["a": 1]`, "Option.some(2.5)", "{ (x:I64) in x }"] {
    match eval(source) {
      .ok(.record(of, fields)) => say(
        "0: ",
        `a record of ${of}, ${fields.count} fields`,
      ),
      .ok(.choice(_, name, fields)) => say(
        "1: ",
        `the choice ${name} of ${fields[0]}`,
      ),
      .ok(v) => say("2: ", v),
      .err(why) => say("3: ", why),
    }
  }
}
```

```text
0: a record of core.Tuple2, 2 fields
2: ["a": 1]
1: the choice core.Option.some of 2.5
2: <function>
```

- `Value` is `Textable`, as `say` would show what it stands for: `42`,
  `[1, 2]`, `some(1)`, `(1, 2)`, `["a": 1]`, `[1:, 2:]`, and a struct
  as its name with its fields and their labels, `Point(x: 1, y: 2)`,
  as it is made in full, unless the type has a `toText` of its own, which is
  then what writes it: a `Date` is `2026-01-01T00:00:00Z`. A
  [`BigInt`](BigInt.md) is a `.record` of `core.BigInt`, and shows as its
  number.
  A [link](Link.md) shows as what makes one, `Link(5)`. One that holds
  a `Text`, `Bytes` or a `Grapheme` is quoted in a collection, as they
  are: `ok("a b")` and `["a b"]`, where on its own it is `a b`.
- It is `Equatable`, element by element and field by field; a function is
  equal only to itself.
- A `U64` is an `.int` as every integer is, unless it is past the greatest
  `I64`: `U64(5)` is `.int(5)` and `U64::max` is
  `.uint(18446744073709551615)`.

## Errors

What would stop the compiler is an `.err` with the compiler's message, the
line and column in front: `1:8: argument 1 of ...`. What would trap in a
compiled program is an `.err` with what happened, the line and column of
what trapped in front.

```typescript
let main() {
  var w = World()
  say("0: ", w.eval("nope"))
  say("1: ", w.eval("[1, 2][2]"))
  say("2: ", w.eval("1 / (2 - 2)"))
  say("3: ", w.eval("I8(300)"))
  say("4: ", w.eval("let half(n:I64):I64 { n / 2.0 }"))
  say("5: ", w.eval("let half(n:I64):I64 { n / 2 }"))
  say("6: ", w.eval("half(9)"))
  say("7: ", w.eval("let pick(xs:[I64], i:I64):I64 {\n  xs[i]\n}"))
  say("8: ", w.eval("pick([1, 2], 5)"))
  say("9: ", w.eval(`"ab".repeated(-1)`))
  say("10: ", w.eval("say(1); exit(3); say(2)"))
}
```

```text
0: err("1:1: unknown variable `nope`")
1: err("1:1: index out of range")
2: err("1:3: division by zero")
3: err("1:1: the number does not fit in Int8")
4: err("1:27: operand of `/` must be Int64, found Float64; `F64(n)` makes a Float64 of the other")
5: ok(())
6: ok(4)
7: ok(())
8: err("2:3: index out of range")
9: err("1:1: cannot make an array of -1")
1
10: err("exit(3)")
```

- A trap in a function that an earlier piece declared has the line and
  column in that piece: `2:3`, where `xs[i]` is in `pick`.
- A trap in the standard library has the line and column of the call
  that led there.
- A piece that does not check leaves nothing behind, so `half` can be
  declared again.
- A piece that checks and then fails while it runs keeps what it declared,
  and what ran before the failure did what it did. A variable whose
  initializer failed has its initializer run again when it is next read.
- `exit(n)` ends the `eval`, not the program: it is an `.err` of
  `exit(n)`, with no place, and what ran before it did what it did. So
  does `die(status: n, message: m)`, after it writes its message, whose
  place is in the file `eval`: `eval line 3: m`.

## Recursion

The interpreter keeps the calls under way in its own memory, not on the
stack of the machine it runs on, so evaluated code may recurse as deeply as
compiled code. A recursion that never ends is an `.err`, and the World goes
on.

```typescript
let main() {
  var w = World()
  say(
    "0: ",
    w.eval("let down(n:I64):I64 { if n == 0 { 0 } else { 1 + down(n - 1) } }"),
  )
  say("1: ", w.eval("down(50000)"))
  say("2: ", w.eval("let forever(n:I64):I64 { forever(n + 1) + 1 }"))
  say("3: ", w.eval("forever(0)"))
  say("4: ", w.eval("down(3)"))
}
```

```text
0: ok(())
1: ok(50000)
2: ok(())
3: err("1:26: calls nest too deeply")
4: ok(3)
```

- Up to 100,000 calls may be under way at once, more than compiled code
  has room for in most programs. That many take a few hundred megabytes.
- A value as deeply nested as evaluated code can make comes out of `eval`
  whole. Printing or comparing it is ordinary compiled code, and has the
  stack's room as any program does.

## Evaluating in evaluated code

Evaluated code has `World`, `Value`, `eval` and `global` too. There
`global` is the World the code runs in, so its `eval` sees what that World
has, and adds to it; `World()` makes another. These Worlds are the
evaluating program's own, and it is that program that evaluates in them:
the evaluator is not itself interpreted.

```typescript
let main() {
  var w = World()
  say("0: ", w.eval("let base = 20"))
  say("1: ", w.eval("eval(`base + 1`)"))
  say("2: ", w.eval("eval(`let more = base * 2`)"))
  say("3: ", w.eval("more"))
  say("4: ", w.eval("World().eval(`base`)"))
  say("5: ", w.eval("match eval(`6 * 7`) { .ok(.int(n)) => n + 1, _ => 0 }"))
}
```

```text
0: ok(())
1: ok(ok(21))
2: ok(ok(()))
3: ok(40)
4: ok(err("1:1: unknown variable `base`"))
5: ok(43)
```

- What an `eval` there gives is that program's `Result<Value, Text>`,
  and comes out as the one it is: `ok(ok(21))`.
- An `eval` that fails there is an `.err` there, and what evaluates it
  goes on.
- `eval`s may be under way one inside another 50 deep, in whatever
  Worlds; one more is an `.err`, `evals nest too deeply`. Each takes some
  of the stack.

## Modules

`use name` in the source loads `name.tsugi`, and the modules it uses, from
the current directory, as the compiler loads them from beside the file it
compiles. What a module declares with `export` is written with its name,
`name.x`, and a later piece may write it so without `use` again. The rest
is the module's own, as it is to a file. Here the program writes
its module itself; a program that reads modules needs the directory, as in
`wasmtime run --dir . program.wasm`.

`use name from './lib/shapes.tsugi'` loads the file at that path, as it
does [in a file](module.md#the-path), and
`use { area, Rect as R } from './shapes.tsugi'` gives the piece, and those
after it, some of the module's names to write bare. In a piece the path is from the
current directory, and in a module from where the module's own file is.

```typescript
let main() {
  writeFile('shapes.tsugi', 'export struct Rect { .w:I64, .h:I64 }\nexport let area(r:Rect):I64 { r.w * r.h }\n').value!
  var w = World()
  say("0: ", w.eval("use shapes"))
  say("1: ", w.eval("shapes.area(shapes.Rect(3, 4))"))
  say("2: ", w.eval("let big = shapes.Rect(10, 10)"))
  say("3: ", w.eval("use nowhere"))
}
```

```text
0: ok(())
1: ok(12)
2: ok(())
3: err("1:5: cannot find module `nowhere` at nowhere.tsugi")
```

- A World loads a module once. One that does not check is not kept, and
  its error names its file: `broken.tsugi:2:7: ...`. So does a trap in
  it.
- A module that a used module uses is loaded, but a piece names it only
  if it uses it too, as a file of a compiled program does.
- `use core` is an error, as it is in a file.

### Modules by URL

A piece may use a module [by its URL](reference.md#modules-by-url), as a
file may, and a World finds it as the compiler does: in `.tsugi/`, here in
the current directory, where `https://example.com/lib/shapes.tsugi` is
`.tsugi/https/example.com/lib/shapes.tsugi`. `eval` reaches no network.
What does is `w.fetch(source)`, which fetches the modules that the piece
`source` uses by URL and are not there, and what those use in turn, and
puts them there: the run-time twin of `bin/tsugi fetch`. It is a
[Promise](Promise.md), of the URLs it fetched.

```ts
async let main() {
  var w = World()
  let piece = "use { area } from 'https://example.com/lib/shapes.tsugi'; area(3, 4)"
  say(w.eval(piece))
  say(await w.fetch(piece))
  say(w.eval(piece))
  say(await w.fetch(piece))
}
```

Built with `--js` and run where it may reach `example.com`, that prints

```text
err(1:5: `https://example.com/lib/shapes.tsugi` has not been fetched to .tsugi/https/example.com/lib/shapes.tsugi: `fetch` of the World does that)
ok([https://example.com/lib/shapes.tsugi])
ok(12)
ok([])
```

and the next time, under wasmtime too, `ok(12)` at once: the module is in
`.tsugi/`, and nothing is missing.

- Only a JavaScript engine has anything to fetch with, as for
  [`fetch(url)`](Promise.md#in-a-javascript-engine---js-and-fetch).
  Anywhere else `w.fetch` is `ok([])` if nothing is missing, and if
  something is, the `.err` that says so:
  ``cannot fetch `https://...`: fetch needs a JavaScript engine: build with --js``.
- It is an `.err` too if a server does not answer with a status of the
  200s, `` cannot fetch `https://...`: status 404 ``, if the file cannot
  be written, or if the piece is not even tokens. It fetches nothing for a
  URL that is not written as a module's is: `eval` says what is wrong
  with that.
- `w.fetch` does not change the World, and `eval` does not wait for it:
  it is the program that waits, with `await`, before it evaluates.
- A World holds a module to `tsugi.lock` in the current directory, as the
  compiler does to the one beside the main file: `eval` writes the line of
  a module that has none, and one that is no longer what its line says is
  an `.err`. A program run in the directory of its main file shares both
  the modules and the lock with `bin/tsugi`.
- A World has a module once. If the file changes after that, the World
  goes on with what it has, and another World reads it anew.
- The directories are made as [`makeDirectory`](Toplevel.md#files) makes
  them, and under WASI the program must have been let into the current
  directory to write there: `wasmtime run --dir . program.wasm`.
- Evaluated code has no `fetch` of a World: its Worlds are the program's,
  and it is the program that fetches for them.

## Waiting

A piece can declare `async` functions, and it can `await` at its top as a
[file can](Promise.md#at-the-top-of-a-file). `eval` returns when nothing
the World has put off is left to run, timers too, so the value of a piece
that waits is still that of its last statement.

```typescript
let main() {
  var w = World()
  say("0: ", w.eval("async let twice(n:I64):I64 { await sleep(0.01); n * 2 }"))
  say("1: ", w.eval("await twice(21)"))
  say("2: ", w.eval("let x = await twice(2); x + 1"))
  say("3: ", w.eval("var got = 0; twice(5).then { got = $0 }; got"))
  say("4: ", w.eval("got"))
  say("5: ", w.eval("let p = Promise<I64>(); await p"))
}
```

```text
0: ok(())
1: ok(42)
2: ok(5)
3: ok(0)
4: ok(10)
5: err("1:25: what this waits for has not come, and nothing is left to run")
```

- What a piece puts off without waiting for it, as `then` does above, runs
  before `eval` returns but after the piece's own statements: `got` is
  still `0` in the piece that sets it going, and `10` in the next.
- A piece that waits for what nothing resolves is an `.err`, when the
  World has nothing left to run. What it declares stays, without a value
  from the `await` on; if a later piece resolves what it waited for, the
  rest of it runs then.
- A module that waits at its top is waited for by the piece that uses it.
- The World of evaluated code is not the program's: what the program
  itself has put off does not run during an `eval`, nor the other way
  round.

## What it costs

A program has `World`, `Value`, `eval` and `global` when one of its files
names `World`, `eval` or `global`, and does not declare its own. Such a
program carries the compiler's lexer, parser and checker, an interpreter,
and the source of the standard library: about two and a half megabytes more.
Every other program is as it would be without them. The `eval` of a
[`JSWorld` or of `JSValue`](JavaScript.md#evaluating-javascript), which
evaluates JavaScript, is the engine's work and needs none of this.

The first `eval` in a World reads the standard library's declarations,
which takes about forty milliseconds, and about ten in each World after
the first; the body of each of its functions is parsed and checked the
first time evaluated code calls it. Evaluated code runs in an
interpreter, several hundred times slower than compiled code.

- The interpreter keeps its own copies of the standard library's variables.
  Evaluated code and the program read the same standard input, but each
  into a buffer of its own: what one has read ahead, the other never sees.
