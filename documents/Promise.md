# Promise, `async` and `await`

A `Promise<T>` is a value of type `T` that may not be there yet: the end of
a timer, the answer of a server, what another function is still working
out. An `async` function is one that can wait for such values, with
`await`, and a call of it is a Promise itself.

```typescript
async let twice(n:I64):I64 {
  await sleep(0.01)
  n * 2
}

async let main() {
  say("0: ", await twice(21))
  let a = twice(1)
  let b = twice(2)
  say("1: ", await a + await b)
}
```

```text
0: 42
1: 6
```

- `async let name(...):T { ... }` declares one. The type written is what
  `await` gives; the call itself is a `Promise<T>`.
- A call runs the function at once, as far as its first `await`, and
  returns the Promise. So `a` and `b` above wait at the same time, and the
  two take one hundredth of a second, not two.
- `await p` is the value of the Promise `p`, when it is there. It is
  written in an `async` function, or [at the top of the
  file](#at-the-top-of-a-file), and goes where `try` goes: before what it
  applies to, and binding as tightly, so `await a + await b` adds two
  values.
- `async` goes before the `let` of any function that has a body: one at
  the top of a file, one of a type (`async let .name()`, `async let
  ::name()`), one inside another function. A closure is `async { x in
  ... }`. `main` can be `async`.
- `sleep(seconds)` is a `Promise<()>` that is resolved that much later.
  It takes a `Float64` of seconds, or a [`Duration`](Duration.md):
  `sleep(Duration(minutes: 1))`.

## One thing at a time

Nothing is interrupted. A function runs until it returns or reaches an
`await`; what waits is run later, each in the order its value came, and a
timer when its time has come. So what is between two `await`s runs whole,
as in JavaScript, and no two parts of a program run at once.

```typescript
async let count(name:Text, pause:F64) {
  for i in 1 ... 3 {
    await sleep(pause)
    say("0: ", (name, i))
  }
}

let main() {
  count("fast", 0.1)
  count("slow", 0.25)
  say("1: ", "main ends")
}
```

```text
1: main ends
0: ("fast", 1)
0: ("fast", 2)
0: ("slow", 1)
0: ("fast", 3)
0: ("slow", 2)
0: ("slow", 3)
```

The program ends when nothing waits any more: here after `main` has
returned, since nobody has to `await` a Promise for its function to go on.
A file of statements is the same: what they put off runs when the last of
them has ended.

`await` stands anywhere an expression does, and the function goes on from
there: in a branch, in a loop with `break` and `continue`, on the right of
`&&`, `||` and `??`, in the arguments of a call. What is written before it
is worked out before it, as everywhere.

What a line changes is found before it waits: `xs[k].push(await f())` and
`xs[k] = await f()` change the element that `k` said then, whatever `f` or
others do to `k` meanwhile, and `xs[-1]` is the one that was last.

```typescript
async let twice(n:I64):I64 {
  await sleep(0.001)
  n * 2
}

async let sum(n:I64):I64 {
  var total = 0
  for i in 0 ..< n {
    if i % 2 == 1 { continue }
    total += await twice(i)
  }
  total
}

async let main() {
  say("0: ", await sum(10))
  say("1: ", await twice(await twice(1)) > 3 && await twice(0) == 0)
}
```

```text
0: 40
1: true
```

## At the top of a file

The file being compiled can wait among its own statements, with no
function around them.

```typescript
async let twice(n:I64):I64 {
  await sleep(0.01)
  n * 2
}

say("0: ", "start")
let a = await twice(1)
var total = a
for i in 1 ... 3 { total += await twice(i) }
let show() { say("1: ", (a, total)) }
show()
```

```text
0: start
1: (2, 14)
```

- From the first `await` on, what the file has at its top waits its turn:
  each variable is made and each statement run when the value before it
  has come.
- A variable declared there is the file's own all the same, known to
  every function, as `a` and `total` are to `show`. A function that runs
  before the variable is made finds it without a value, as it would one
  declared further down in any file.
- A file without statements runs its `main`, and still does: once its
  variables are made, awaited ones too. So `let settings = await load()`
  can stand above `async let main()`.
- `return` has no function to leave there, as in any statement
  at the top of a file.

A module has no statements at its top, but it can wait in what its
variables are made of, and the files that use it then wait for it.

`settings.tsugi`:

```typescript
async let load(name:Text):I64 {
  await sleep(0.01)
  name.count
}

export let width = await load("width")
```

`main.tsugi`:

```typescript
use settings

let twice = settings.width * 2
say((settings.width, twice))
```

```text
(5, 10)
```

- Files take turns, in the order a program makes its variables in: a
  module before the files that use it, and the file being compiled last.
  From the first file that waits, each one makes its variables and runs
  its statements when the one before it is through, whether it waits
  itself or not. So `twice` above is made when `settings.width` is there.
- Variables that come before the first `await` of the whole program are
  made as ever, before anything waits.
- `main` runs last of all, after the awaited variables of every module.

The source that a [`World`](World.md) evaluates can wait at its top too,
and use modules that do: `w.eval("await twice(21)")` is `ok(42)`.
[World.md](World.md#waiting) has what `eval` does then.

## One that may fail

A Promise is only ever resolved: there is no rejecting one, and nothing is
thrown. What may fail is the Promise of a [`Result`](Result.md), and
`try await p` is the `.ok` of it, or else the `.err` is what the function's
own Promise is resolved with, as `try` returns it from a function that
does not wait.

```typescript
enum Problem { .negative, .tooBig }

async let checked(n:I64):Result<I64, Problem> {
  await sleep(0.001)
  if n < 0 { return .err(.negative) }
  if n > 100 { return .err(.tooBig) }
  .ok(n)
}

async let sum(a:I64, b:I64):Result<I64, Problem> {
  let x = try await checked(a)
  let y = try await checked(b)
  .ok(x + y)
}

async let main() {
  say("0: ", await sum(40, 2))
  say("1: ", await sum(40, -2))
  say("2: ", await sum(400, -2))
}
```

```text
0: ok(42)
1: err(negative)
2: err(tooBig)
```

## Promises as values

A Promise is a value like any other: it is kept in a variable, put in an
array, handed to a function. These are its functions.

- `Promise<T>()` is one that has no value yet, and `p.resolve(v)` gives it
  one. Only the first `resolve` counts.
- `Promise::resolved(v)` is one that has its value already.
- `p.isResolved` says whether it has. `say(p)` writes that and not the value:
  `Promise(waiting)` or `Promise(resolved)`.
- `p.then { v in ... }` is the Promise of what the function makes of the
  value: it needs no `async` function around it.
- `Promise::all(ps)` is the Promise of every value of an array of
  Promises, in their order, there when all of them are.
- `Promise::race(ps)` is the Promise of the value that comes first.

```typescript
async let after(seconds:F64, name:Text):Text {
  await sleep(seconds)
  name
}

async let main() {
  let p = Promise<I64>()
  let q = p.then { $0 + 1 }
  say("0: ", (p.isResolved, q.isResolved))
  p.resolve(41)
  p.resolve(0)
  say("1: ", await q)
  say("2: ", await Promise::all([after(0.02, "a"), after(0.01, "b")]))
  say("3: ", await Promise::race([after(0.02, "a"), after(0.01, "b")]))
}
```

```text
0: (false, false)
1: 42
2: ["a", "b"]
3: b
```

What waits for a Promise never runs before the function that resolved it
has returned or come to an `await` of its own, even when the Promise had
its value already.

## In a JavaScript engine: `--js` and `fetch`

A program runs under wasmtime, where the Promises, the timers and what
runs them are tsugi's own, written in tsugi. Built with `--js`, as for
[`BigInt`](BigInt.md), a Promise is the engine's own: `await` is its
`then`, `sleep` its `setTimeout`, and what waits is run by the engine's own
loop, in a browser's page among everything else the page does. The program
is the same and prints the same.

`fetch(url)` asks a server, and is the Promise of what it answers: a
`Response`, with its `status`, its `body` in [`Bytes`](Bytes.md) and
`isOk` for a status of the 200s; or of a `FetchError` that says why there
was no answer.

```typescript
let url = "https://raw.githubusercontent.com/dankogai/tsugi/main/LICENSE"
match await fetch(url) {
  .ok(answer) => say((answer.status, answer.body.count)),
  .err(why) => say(why),
}
```

It needs no function around it, as a file can [wait at its
top](#at-the-top-of-a-file).

It asks with `GET`, and nothing more than the URL, unless it is told
otherwise. A method, headers and a body to send are what JavaScript's
`fetch` takes in an object, and here are arguments, given by name:

```typescript
async let main() {
  let answer = await fetch(
    "https://example.com/notes",
    method: "POST",
    headers: ["Content-Type": "application/json"],
    body: JSON::stringify(["text": "hello"]),
  )
  match answer {
    .ok(made) => say((made.status, made.isOk)),
    .err(why) => say(why),
  }
}
```

| Parameter | Left out | Is                                         |
| --------- | -------- | ------------------------------------------ |
| `url`     |          | where to ask                               |
| `method`  | `"GET"`  | how: `"POST"`, `"PUT"`, `"DELETE"`...      |
| `headers` | `[:]`    | a [map](Dict.md), of each name to its value |
| `body`    | `""`     | what to send, if it is not empty           |

- Each is a [`Text`](Text.md) or [`Bytes`](Bytes.md), whichever the others
  are, and so are the names and the values of the headers. A `Text` is sent
  as its UTF-8.
- They are arguments like any others, so they may be given in order too:
  `fetch(url, "DELETE")`.
- A method is written as a server reads it, in capitals.
- A header's name is in any case, and its value is sent as the bytes it
  is.
- An empty body is no body.
- `answer.toJSON()` is the body read as [`JSON`](JSON.md), and
  `JSON::stringify(value)` a body to send.
- An answer with a status that is not of the 200s is an answer still:
  `.ok` of a `Response` whose `isOk` is false. `.err` is for no answer.
- What an engine will not ask at all is an `.err` too, `.failed` with
  what the engine says of it, which differs from one engine to the next:
  a body with `GET` or `HEAD`, a header's name that is none.
- In a browser, a page may read what another site answers only if that
  site allows it, by a header `Access-Control-Allow-Origin` (CORS), as the
  one above does. If not, it is an `.err` that says no more than
  `Load failed` or `Failed to fetch`, though the same program runs from the
  command line.
- Not there yet: the headers of the answer, and a body that comes in
  parts. The whole body comes with the answer.

There too, a function of a [JavaScript module](JavaScript.md#a-promise)
that gives a Promise of the engine's is declared to give a `Promise<T>`,
and gives one of these.

Only a JavaScript engine has anything to fetch with. Anywhere else, and in
a program built without `--js`, it is the Promise of `.err(.unsupported)`,
which prints as `fetch needs a JavaScript engine: build with --js`.

```
bin/tsugi run --js page.tsugi
```

Under Deno a program is asked before it reaches a server, as Deno asks of
anything; [the hosts](../host/README.md) say how to allow it beforehand.

## What it is made of

The compiler takes an `async` function apart at each `await`: what follows
one becomes a function handed to the Promise awaited, which calls it with
the value. Nothing after the parser knows of `async` or `await`, so they
need nothing of WebAssembly that is not everywhere, and cost nothing where
they are not used. [`compiler/awaits.tsugi`](../compiler/awaits.tsugi) is
that, and Promise itself is in `core`:
[`promise.tsugi`](../stage0/promise.tsugi) for tsugi's own and
[`promise_js.tsugi`](../stage0/promise_js.tsugi) for the engine's.

Not there yet:

- A parameter declared `var` in an `async` function: the caller's variable
  is not there to change once the call has returned. Nor is what a function of
  a type is called on, so there is no `async var .name()`.
- `await` in one of several things assigned to, `(xs[await i], y) = t`: name
  what is awaited first, with `let`. `xs[await i] = v` is taken.
- `await` in the `if` of an arm of a `match`: name what is awaited before
  the `match`.
- A choice `.name(x)` that an `if` or a `match` gives before an `await` in the
  same expression: it wants its union's name,
  `area(if q { Shape.circle(2) } else { Shape.none }, await n)`.
- A side that waits itself and then chooses between numbers by a name of its
  own, as `{ await g(); let q = h(); q > 3 ? 1 : 2 }` beside `await f()`: say
  what one of them is, `I32(1)`.
