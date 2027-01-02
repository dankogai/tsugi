# Sys

`Sys` says what a program can learn of where it runs: the version of the
compiler that built it, the system and the machine, the environment and
the directories it is let into. It is a type with no values, a namespace
as [`Random`](Random.md) is, so all of it is written `Sys::name`. Beside
it, at the top level, `typenameOf(x)` is the name of the type of a value.

```typescript
let main() {
  say("0: ", Sys::version, " ", Sys::target)
  say("1: ", Sys::platform, " ", Sys::arch)
  say("2: ", Sys::host, " ", Sys::pid)
  say("3: ", Sys::directories)
  say("4: ", Sys::env("HOME") ?? "no home")
  say("5: ", Sys::isTerminal(1))
  say("6: ", typenameOf(42), " ", typenameOf([1.5]), " ", typenameOf("text"))
}
```

```text
0: 0.8.1 wasi
1: wasi wasm32
2: nil nil
3: ["."]
4: no home
5: false
6: Int64 [Float64] Text
```

That is what it says run by `wasmtime run --dir . program.wasm`, which
gives a program no environment and with its output going to a file.
`bin/tsugi run` gives it the environment, and in a JavaScript engine it is
told more.

## What it says

| Written                | Type          | Is                                                          |
| ---------------------- | ------------- | ----------------------------------------------------------- |
| `Sys::version`         | `Text`        | the version of the compiler that built the program          |
| `Sys::target`          | `Text`        | `"wasi"`, or `"js"` for a program built with `--js`         |
| `Sys::platform`        | `Text`        | the system: `"darwin"`, `"linux"`, `"win32"`, else `"wasi"` |
| `Sys::arch`            | `Text`        | the machine: `"arm64"`, `"x64"`, else `"wasm32"`            |
| `Sys::environment`     | `[Text:Text]` | the environment variables, by name                          |
| `Sys::env(name)`       | `Text?`       | one of them, `nil` where it is not set                      |
| `Sys::directories`     | `[Text]`      | the directories the program is let into, as the host names them |
| `Sys::isTerminal(fd)`  | `Bool`        | whether the file descriptor, 0, 1 or 2, is a terminal       |
| `Sys::host`            | `Text?`       | the JavaScript engine and its version, as `"deno 2.9.8"`    |
| `Sys::pid`             | `I64?`        | the number of the process                                   |
| `Sys::cwd`             | `Text?`       | the working directory                                       |
| `Sys::cpus`            | `I64?`        | how many logical processors there are                       |

- `Sys::version` is what `tsugi --version` says, without the commit,
  which a module cannot hold.
- What is known when the program is compiled, `version` and `target`, is
  the same wherever it runs. The rest is asked of the host, once, when the
  program starts.

## Under WASI and in a JavaScript engine

WASI does not tell a program what system or machine it runs on, so under
wasmtime `Sys::platform` is `"wasi"`, as CPython's is there, and
`Sys::arch` is `"wasm32"`. Nor does it have a working directory, a
process number or the count of processors: those, and `Sys::host`, are
`nil` under WASI.

A program built with `--js` and run by Deno, Node or Bun, as
`bin/tsugi run --js` does, is told all of them, with Node's names for the
system and the machine: `"darwin"`, `"linux"` or `"win32"`, and `"arm64"`
or `"x64"`. A page tells it none, and it says what WASI does.

## The environment

`Sys::environment` is what the host gives the program, which is nothing
unless it is asked to.

- `bin/tsugi run` gives it all of its own.
- `wasmtime run` gives none, but `wasmtime run -S inherit-env` all, and
  `--env NAME=value` one.
- In a JavaScript engine, Node and Bun give all; Deno all if it was let
  read them, `--allow-env`, which `bin/tsugi-js` does, and none if not.

A variable whose name or value is not UTF-8, and a directory whose name is
not, is left out: a Text holds only UTF-8.

## Terminals

`Sys::isTerminal(fd)` is true where the host says that the descriptor is a
character device, which under wasmtime and in a JavaScript engine is a
terminal: so a program can color what it writes only when someone sees
it.

```typescript
let main() {
  let red = if Sys::isTerminal(1) { "\u{1b}[31m" } else { "" }
  let plain = if red == "" { "" } else { "\u{1b}[0m" }
  say("0: ", red, "warning", plain)
}
```

```text
0: warning
```

## `typenameOf`

`typenameOf(value)` is the name of the type of `value`, as a Text: what
[`T.name`](reference.md#the-name-of-a-type) is for a type, for a value.

| Written                                   | Is                     |
| ----------------------------------------- | ---------------------- |
| `typenameOf(1)`, `typenameOf(1.5)`        | `Int64`, `Float64`     |
| `typenameOf("text")`, `typenameOf('b')`   | `Text`, `Bytes`        |
| `typenameOf([1: "a"])`                    | `[Int64:Text]`         |
| `typenameOf(3^)`                          | `Int64^`               |
| `typenameOf({ (x:I64) in x > 0 })`        | `(Int64):Bool`         |
| `typenameOf((1, true))`                   | `(Int64, Bool)`        |
| `typenameOf(s)` of a `let s:Shape`        | `Shape`                |

It is the type that the compiler sees, decided when the program is
compiled: of a union, the name of the union and not that of the choice it
holds, which `match` tells, and of a value of a
[trait](trait.md#a-trait-as-a-type), the name of the trait.

## Only in the compiler in tsugi

`Sys` and `typenameOf` are of the compiler in tsugi, `bin/tsugi`, and not
of stage0. A program has them when one of its files names `Sys` or
`typenameOf` without declaring its own; one that declares its own has
that, and is built by both compilers into the same module. Nor has the
World of [`eval`](World.md) either.

## Not in it

- Which compiler built the program: both make the same module of it.
- What has a name already: `args()`, `exit()` and `input()`
  ([Toplevel.md](Toplevel.md)), [`Date`](Date.md), [`Random`](Random.md)
  and `sleep`.
- What cannot differ: the byte order, as WebAssembly's is little-endian,
  the separator of a path, `/`, and the end of a line, `\n`.
