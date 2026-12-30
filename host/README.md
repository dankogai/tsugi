# host

What runs a tsugi program in a JavaScript engine. A program is a wasm
module that asks its host for WASI, and one built with `--js` asks for the
engine's [`BigInt`](../documents/BigInt.md) and
[`Promise`](../documents/Promise.md) too, and may use the functions of
[JavaScript modules](../documents/JavaScript.md). These files are that
host.

| File                         | Is                                       |
| ---------------------------- | ---------------------------------------- |
| [tsugi.js](tsugi.js)         | the host itself, for any engine          |
| [deno.js](deno.js)           | the shell's files and streams on Deno    |
| [node.js](node.js)           | the same on Node, and on Bun             |
| [index.html](index.html)     | a page that builds a program and runs it |
| [package.json](package.json) | what tells Node these files are modules  |
| [library.js](library.js)     | what the file beside a library is made of |

`tsugi.js` is plain JavaScript that asks nothing of where it runs;
`deno.js` and `node.js` are command lines too. `library.js` is not run: the
file that [`tsugi build --lib --js`](../documents/library.md) writes is cut out
of it and of `tsugi.js`, and needs neither. After a change to one of the two,
`deno task embed` in `stage0` puts it in the compiler.

## From the shell

[`bin/tsugi-js`](../bin/tsugi-js) runs `deno.js` or `node.js` with
whichever of Deno, Node and Bun it finds first, or the one that `TSUGI_JS`
names.

```sh
bin/tsugi build --js program.tsugi   # write program.wasm
bin/tsugi-js program.wasm one two    # run it

bin/tsugi-js --js program.tsugi one two   # or build it in memory and run it
bin/tsugi run --js program.tsugi one two  # which this is too
```

Given a `.tsugi` file, the host runs the compiler, `bootstrap/tsugi.wasm`
or the module that `TSUGI_WASM` names, keeps the module it makes in memory,
and runs that: nothing is written. `--js` builds it for the engine's
`BigInt` and `Promise`; without it the program has tsugi's own, and runs
all the same, but for `fetch`, which only the engine has.

A program that [uses modules by URL](../documents/reference.md#modules-by-url)
is built from what is in `.tsugi/` beside it: the host fetches none of
them. `bin/tsugi run --js` and `bin/tsugi fetch` do, beforehand. The one
file a build may write is the `tsugi.lock` there, when it meets a module
the lock does not have. A program's own [`World`](../documents/World.md#modules-by-url)
can fetch as it runs, into `.tsugi/` in the current directory, which
takes `--js` and, under Deno, leave to reach the server.

Deno asks before a program reaches a server. `bin/tsugi-js` does not
allow it beforehand; to do so, run the host with what it may reach:

```sh
deno run --allow-read --allow-write --allow-env \
  --allow-net=example.com host/deno.js --js program.tsugi
```

The engine has to know the garbage collector of WebAssembly, and for a
program that uses `eval`, its exceptions as `try_table` has them. It is
tested on Deno 2.9, on Node 26 and on Bun 1.4.

## In a page

`index.html` has a box for a program, one for its standard input and one
for its arguments. It fetches the compiler, builds the program with it in
the page and runs what it built: nothing leaves the browser. A page opened
as a file may not fetch, so serve the repository and open `/host/`:

```sh
python3 -m http.server 8000   # then http://localhost:8000/host/
```

A program there has no files but the ones it writes itself, and it runs
to its end before the page shows what it printed: what it put off too,
if it was built with `--js`.

## In a program of your own

```js
import { build, memoryHost, run } from "./tsugi.js";

const files = new Map([["main.tsugi", new TextEncoder().encode(source)]]);
const wasm = build(compiler, "main.tsugi", memoryHost({ files }), true);
const status = run(wasm, memoryHost({
  args: ["main", "one"],
  write: (bytes) => out.push(bytes),
}));
```

- `run(wasm, host)` runs a module and gives its exit status.
  `runAsync` is the same for a page, where a module of any size has to be
  compiled off the main thread; it takes a `WebAssembly.Module` too.
  And it is the one that waits: a program built with `--js` leaves what
  it [put off](../documents/Promise.md) to the engine, which runs it
  after `run` has returned, and `runAsync` gives the status when none of
  that is left.
- `library(wasm, host)` gives a Promise of what a
  [library](../documents/library.md) gives out, a module built with `--lib`:
  its functions by their names, ready to be called. A trap in one is an
  `Error` that says what was wrong, and the library can be called again.
  `host` is for a library that prints or reads: without it, one in memory.
  One built with `--js` too is not for this, and is a `LoadError`: import the
  `.js` file beside it.
- `build(compiler, file, host, js)` gives the module the compiler makes
  of a source file, or undefined if it does not compile, with the reason
  sent to `host.error`. `buildAsync` is the same for a page.
- A `Host` is what a program sees of the world: `write` and `error` take
  what it prints, `args` is its command line, `stdin` fills a buffer,
  and `readFile`, `writeFile` and `makeDirectory` are its files and
  directories. `open`, if it has one, opens a file to be read and written in
  pieces, for [`File`](../documents/File.md); without it, the whole file is
  asked for at each piece. `remove`, `list` and `info` are for `removeFile`,
  `removeDirectory`, `readDirectory` and `fileInfo`, which give an `.err` in a
  host without them; `inMemory(files)` makes the three for files in a map, as
  those of `memoryHost` are. `env`, `terminal` and `about`, if it has them, are
  its environment, which of its standard streams are terminals, and what
  [`Sys`](../documents/Sys.md) says of where it runs. `memoryHost` makes
  one that is all in memory; `shellHost` of `deno.js` and of `node.js` is
  the shell's.
- `load(name)`, if a `Host` has it, gives the
  [JavaScript module](../documents/JavaScript.md) that a program uses by
  that name, its path from the program's main file: what `import()`
  gives. `runAsync` loads each before the program starts, and throws a
  `LoadError` if one is not there or has not a function the program
  calls; `run` cannot wait for a module, and throws one for any. The
  command lines load a module from where the program's file is, and the
  page from where the page is.
- `fetch(url, init)`, if a `Host` has it, is what a program's
  [`fetch`](../documents/Promise.md#in-a-javascript-engine---js-and-fetch)
  asks a server with, in place of the engine's own and called as that
  is: to say which servers a program may reach, or to answer it without
  one.
- A [trap](../documents/reference.md#traps), such as a division by zero, is
  written by way of `host.error`, and the status is 70. What the engine stops
  by itself, as calls nested too deep, is thrown as it throws it.
