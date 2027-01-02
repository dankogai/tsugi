# Inside stage0

stage0 is the bootstrap compiler: about 3,300 lines of TypeScript that turn
tsugi source into WebAssembly. It runs on [Deno](https://deno.com) and uses
[watr](https://github.com/dy/watr) to assemble WebAssembly text into a
binary. This document is for people changing it.

## Ground rules

- **It is temporary.** Once tsugi compiles itself, stage0 is deleted. Do not
  build anything into it that the tsugi-written compiler would not want.
- **Plain functions over tagged unions.** No classes (one exception, the
  error type), no generics trickery, no decorators. Each file should
  translate into tsugi nearly line for line.
- **No optimization.** The output is as direct as possible.
- **Stop at the first error.** A `CompileError` carries a position and a
  message; nothing tries to recover.

## The pipeline

```text
source files
   |  lexer.ts      text -> tokens
   |  parser.ts     tokens -> AST, one module at a time
   |  compile.ts    follows imports, joins all modules into one Program
   |  check.ts      resolves names, infers types, annotates the AST in place
   |  emit.ts       AST -> WebAssembly text, starting from main
   v  assemble.ts   text -> .wasm, by watr
```

| File         | Role                                                          |
| ------------ | ------------------------------------------------------------- |
| `ast.ts`     | the AST and type definitions shared by every stage            |
| `lexer.ts`   | tokens; number and string literals                            |
| `float.ts`   | float literals to exact bit patterns                          |
| `parser.ts`  | recursive descent                                             |
| `awaits.ts`  | an `async` function rewritten into functions without `await`  |
| `keeps.ts`   | which closures may be left when a function has ended          |
| `check.ts`   | name resolution, type inference, exhaustiveness               |
| `emit.ts`    | monomorphization and code generation                          |
| `reach.ts`   | what of the module is reached, and so is in it                |
| `runtime.ts` | the part of the runtime written in WebAssembly text           |
| `core.tsugi` | the part of the runtime written in tsugi                      |
| `regexp.ts`  | checks the pattern of a RegExp literal, as `core.tsugi` would |
| `unicode.ts` | the Unicode tables of `core.tsugi`, from the UCD's files      |
| `bigint.tsugi`, `bigint_js.tsugi` | more of `core`: what a `BigInt` is made of, by tsugi or by a JavaScript engine |
| `promise.tsugi`, `promise_js.tsugi` | more of `core`: what a `Promise` is made of, likewise |
| `value_js.tsugi` | more of `core` with `--js`: `JSValue`, and what crosses to a JavaScript module |
| `assemble.ts` | watr, with one mistake of its put right                       |
| `sha256.ts`  | SHA-256, for the modules `tsugi.lock` pins                    |
| `compile.ts` | module loading and the pipeline                               |
| `main.ts`    | the command line                                              |
| `test.ts`    | the golden-test runner                                        |

## The translation

`compiler/` holds the same compiler in tsugi, one file for each of stage0's.
`compiler_test.ts` compiles it with stage0 and checks each finished part
against its original: that `lexer.tsugi` gives the tokens and the
errors of `lexer.ts`, `parser.tsugi` the syntax tree and the errors of
`parser.ts`, `check.tsugi` the checked program and the errors of
`check.ts`, and `emit.tsugi` the WAT and the errors of `emit.ts`, for every
source in the repository. Trees are compared as text, which `dump.ts` and
`dump.tsugi` each print from their own: for a checked program that is
every expression's type, every name the checker resolved, and what it
learned of each declaration. WAT is compared byte for byte. The compiler's
own source is among the programs, so the WAT it writes of itself is the
WAT stage0 runs it from.

Some things differ by necessity:

- tsugi text is bytes, so the lexer counts a column the way JavaScript
  does, in UTF-16 units, to agree.
- There is no `float.ts`, because `F64(text)` already reads a float exactly.
- stage0's parser is one function whose inner functions share its
  variables. A tsugi function value cannot change a variable outside it, so
  the parser is a struct, `Parser`, and its functions belong to that.
- stage0 tells the nodes of a tree apart by a tag, and reuses a tag such as
  `int` for an expression and a pattern. In tsugi they are the choices
  `.intExpr` of `Node` and `.intPat` of `PatternNode`.
- An expression is a struct holding its position and its node, a union, so
  that the checker can put another node in the same place, as stage0 does
  when it rewrites one.
- What stage0 leaves out of an object is an `Option`, an empty array or an
  empty name.
- The checker fills in a node's fields in place. A union's fields cannot be
  assigned, so the tsugi checker puts a new node there, with the fields it
  found; the fields have defaults, so the parser does not mention them.
- stage0's checker is one function per function checked, whose inner
  functions share its variables. In tsugi that state is a struct,
  `Checker`.
- `fail` never returns, which TypeScript knows. In tsugi it is `fail` where
  a statement is wanted and `failAs` where a value is: a generic function
  that ends in `exit`, and so has whatever type the place wants.
- An inference variable is a struct, so that solving it is seen wherever
  it is used; two are the same variable when their numbers are equal.
- The path of the main file is kept in `ast.mainFile`, for the errors that
  have no place of their own.
- stage0's emitter is one function whose inner functions share its work
  lists, and one more per wasm function written. In tsugi those are two
  structs, `Emitter` and `Code`.
- What the emitter writes depends on the order in which it first meets each
  type, function and string, and so on the order in which JavaScript works
  out the parts of an expression. `emit.tsugi` takes every step in that
  order, by name where the order would not otherwise show.
- `runtime.tsugi` holds the prelude as one `'''` literal, which the
  module keeps as one segment of data. `embed.ts` writes that file from
  `runtime.ts`, escaping each `'` and backslash, and cutting a long line
  with a backslash at its end.
- stage0 reads `core.tsugi` from where it is itself. A wasm module is not
  anywhere in particular, so the compiler carries the text of `core.tsugi`
  in `corelib.tsugi`, which `embed.ts` also writes, as one literal too,
  with `bigint.tsugi`, `bigint_js.tsugi` and the other files of core as
  more, and those of `compiler/core`, which only that compiler has:
  [`Sys`](Sys.md) and `typenameOf`.
  The JavaScript for a library is in `runtime.tsugi` too.
  It writes `library.tsugi` as well, the sources of the
  [eval library](#the-eval-library), a literal each. A test checks that
  the three files are what `embed.ts` would write now.

One file is not a translation. stage0 gives its WAT to a library, watr, to
make a wasm module of; `assemble.tsugi` does that itself. It reads only the
WAT that the emitter and the prelude are written in: every instruction
folded, everything known by a `$name`, types before imports before
functions. It reads the text into lists, numbers the types, functions,
globals and data segments by name, and then writes the sections, each
instruction after the instructions it works on. `compiler_test.ts` checks
that `tsugi build` writes the module watr makes, byte for byte, for every
program. For that, the assembler makes the choices watr makes where the
format leaves one: a function type that is not named is a type of its own
after the named ones, one for each shape; and locals of one number type
that follow one another are written as a group, but references each alone.
The last test has the compiler build itself, and the result build itself
again, and expects the same module both times.

watr 5.13.8 makes a mistake in one place: it writes the number of a supertype
as a single byte, which breaks a module of more than 128 unions and function
types. `assemble.ts` writes those numbers anew in the module that watr has
made. It stops if it does not find them as watr 5.13.8 writes them; if a later
watr has them right, `assemble.ts` can go.

## Lexer and parser

The lexer produces seven kinds of token: integers, floats, strings,
lower-case names, upper-case names, keywords, and operators. Two things are
resolved there rather than later:

- A string token already holds one UTF-16 unit per **byte** of the literal:
  text is UTF-8 encoded and `\xNN` escapes are applied.
- A float token holds the bit pattern of the value. `float.ts` converts hex
  floats itself, with exact rounding, using big integers.

There is no token for the end of a line. Each token carries its position,
and the parser asks whether a token starts a line only where that matters: a
statement ends there, and a line beginning with `+`, `-`, `(`, `[` or `.`
is not taken as more of the expression before it. A counter of open
parentheses and brackets, reset by each block, switches the question off
inside them. The checker completes the rule: `expr` takes a `drop` flag
where no value is wanted, under which a call's result is discarded and an
expression that only computes a value is an error.

The parser is recursive descent with a small precedence table for binary
operators. `<<` and `>>` are not tokens: `>>` also ends two lists of type
arguments, as in `Option<Option<I64>>`, so the lexer gives two `>` either
way and the parser reads two that touch, where an operator can be, as a
shift. It needs no symbol table, because the case of a name's first
letter says whether it is a type or a value. Three points of lookahead keep
the grammar unambiguous:

- `Name {` starts a struct only when followed by `field :`.
- `module.Name` is a qualified type; `value.name` is a field. A name after
  a dot with nothing before it, `.name`, is marked as such: it is
  `self.name` or a choice of a union, which only the checker can tell.
- `struct`, `union` and `enum` say what kind of type follows. For an `enum`
  the parser writes the four standard extensions as source text, lexes it
  and puts the tokens next in line, so nothing later knows the difference.

## Names and modules

`compile.ts` parses the main file, then every file it imports, directly or
not, and joins them into one `Program`. Each declaration gets a **full name**:
bare for the main file, `module.name` for the others. From then on the
checker and emitter work in a single global namespace of full names, and a
module is just a prefix plus the list of modules its file imported.

The prefix says which file the module is, so that two paths to one file
are one module and two files of one name are two. It is the module's name
alone for a file beside the main file that is named as a module is,
`geometry`, and else its path from the main file with `.` and `..` worked
out and no `.tsugi`: `./lib/geometry`, `../shared/util`. `moduleAt` of
`ast.ts` makes it from the prefix of the file that says `use` and what
that `use` names, without looking at the file system, so the parser can
do it: each file's `Module` has, beside the names it uses modules by, the
prefix each of them stands for, and the checker reads the one for the
other. A path is kept to letters, digits, `_`, `-`, `.` and `/`, which
may all be in an identifier in the text format of wasm.

A module used by its URL is known by the URL, less its `.tsugi`, and
`moduleAt` resolves what it uses in turn against that. `moduleFile` is
where its text is: under `.tsugi/` beside the main file, the scheme and
the host as directories. The loader reads it from there and nowhere else,
checks it against `tsugi.lock` with `sha256.ts`, and writes the lock anew
when it met a module the lock did not have. stage0's own command line
fetches nothing: `bin/tsugi` does, by the compiler's `needs`, which lists
what is missing by lexing the files and looking for `use`, with no
parsing, so that it works on a program that does not compile yet.

A bare name is the file's own, `module.name` with the file's module, or
one that `use { name } from 'path'` gave it. The parser keeps those in the
file's `Module`, each with the full name it stands for, and `bare` of the
syntax tree is the one place that turns a bare name into a full one. The
checker looks at each such `use` before anything else: that the module
declares the name at its top and exports it, and that the file does not
declare it too. After that a name used so is in no way different from one
written with its module.

`export` is the checker's alone. The parser marks each declaration as
exported or as its file's own, and the checker keeps the full names of the
latter with the module each belongs to. A name of another module that is
written is refused where it is resolved, `standard` for types and traits;
a function or a variable is refused once a body is checked, from what each
call and each name in it turned out to be, since a function of a type is
found by the type of a value and not by a written name. Before the
variables are checked, every exported declaration's type is walked for a
name the file keeps. Nothing after the checker knows of `export`: the
emitter gives a module's functions no other names for it.

`core.tsugi` is added to every program as the module `core`. No file can
`use` it; a program writes its names as `STD::name`, which the parser
reads as it reads `module.name` and the checker as `core.name`, and the
emitter calls into it by full name.

One more file is added as more of `core`: what a
[`BigInt`](BigInt.md) is made of. It is `bigint.tsugi`, where the
arithmetic is tsugi's own, or for a program built with `--js`,
`bigint_js.tsugi`, where it is a JavaScript engine's. Each has the struct
and what works on its insides, under the same names; `core.tsugi` has
what is made of those, the same for both. See
[BigInt by a JavaScript engine](#bigint-by-a-javascript-engine).
A [`Promise`](Promise.md) is the same: `promise.tsugi` or, with `--js`,
`promise_js.tsugi`. See [async and await](#async-and-await). And with
`--js` there is `value_js.tsugi` besides, for
[the functions of JavaScript modules](#functions-of-javascript-modules) and
for `JSWorld`, which evaluates JavaScript.

Top-level variables are kept in the order they are made: core's first, then
each module's after those of the modules it imports. The checker turns each
initializer into the body of a hidden function `name%init` and checks it like
any other, in that order, before the real functions, so that every variable's
type is known by then. The emitter declares a wasm global per variable
(nullable if a wasm reference) and has `_start` set each from its function before
calling `main`.

A statement at the top of the file being compiled is kept among those
variables, as a hidden one named `%stmt0`, `%stmt1` and so on whose
function returns nothing: `_start` calls it in its place and sets no
global. When there is any, `_start` does not call `main`; when there is
none, it calls `main` if the file has one. A `main` that says what it returns is
called by such a statement, `try main()`, which `gatherTop` of `awaits.ts`
adds. A `try` there, where there is no function to return from, becomes a
`match` whose other arm is a `die`. The parser refuses a statement
at the top of any other file.

A function declared in a body with `let` carries its name on its lambda.
The checker declares that name inside the lambda, before its parameters,
and the emitter sets the local from the closure the function was called
through, so that closures further in capture it like any other local.

### The eval library

`World`, `Value`, `eval` and `global` are tsugi, in `compiler/world.tsugi`
and `compiler/value.tsugi`, and need the compiler's own lexer, parser and checker and an interpreter,
`interp.tsugi`. A program gets them only if it asks for them.
`wantsLibrary` looks through the tokens of every file for an identifier
`World`, `eval` or `global` that is not after `.`, `let` or `var`, not
before `:`, and not a name the file declares itself. If one is found,
`world.tsugi` and `value.tsugi` are added as more of module `core`, and
the modules they use
are loaded from the compiler's sources, `library.tsugi`'s literals in the
compiler. They are **library modules**: a module's `library` flag makes
its full names `eval%name.x`, which no file can write, so a program's own
`check.tsugi` and the library's never meet. Their `use corelib` is not a
file but two globals: `eval%corelib.source`, holding the text of
`core.tsugi` and `bigint.tsugi`, and `eval%corelib.inner`, that of `value.tsugi` and
`inner.tsugi`, which a World's program has as more of its core.

`remote.tsugi` and `sha256.tsugi` are library modules too, and the same
ones the compiler loads a program's URL modules with: a World finds what
a piece lacks with `remote.missing`, holds what it loads to `tsugi.lock`
with `remote.Lock`, and its `fetch` is an `async` function of
`world.tsugi` that waits for core's `fetch`, the program's own, and so the
engine's when the program was built with `--js`.

Two intrinsics, which core and library modules alone may call, carry the
errors. `raise(why)` throws a wasm exception of the tag `$%fail`, whose
payload is the `Bytes`; `catching(f)` calls `f` inside a `try_table` that
catches it, and gives `''` if `f` returned, else the message. The tag is
in the module only if one of them is used. A `World` sets `ast.failHook`
so that a compile error raises instead of exiting, and the interpreter
raises where compiled code would trap, and for `exit`. A third, `trap(why)`,
is how core itself [stops a program](#traps), and in the interpreter raises.

The checker can be run a piece at a time: `checkMore(program, info,
whole)` checks more declarations against the `Info` of those before. A
World checks core once, then each source with it. Before it does, it
notes how many keys each table of the `Info` has, and if the source does
not check, takes the newer ones out again. Core's functions are known by
their signatures, and their bodies are parsed and checked when the
interpreter first calls them: the parser skips each body, leaving a
closure that parses it, and `checkMore(..., later: true)` leaves it in
`info.unchecked` for `checkLater`. The initializers of core's variables
are checked at once, as their types may come from them. The source's last statement,
if any, becomes a hidden variable marked `result`, whose initializer
keeps its value of whatever type. The interpreter works through the
checked tree, dispatching a trait's function on the types it was called
with as the emitter does.

The interpreter does not recurse on the calls it runs. It keeps a list of
tasks and a list of values: a task works out an expression, or goes on
with one from the step it has got to, its `Step`, once the values of its
parts are on the list. The body of every call is a task of its own, so
evaluated code takes none of wasmtime's stack however deeply it recurses,
and the 100,000 calls it may have under way are a guard against recursion
that never ends. `return` drops tasks down to the one that ends its call,
and `break` and `continue` down to their loop's, whose `Loop` is one task
through all its rounds. What can be worked out at once, without a call and
without changing anything, such as `n - 1` or `p.x`, is worked out at
once rather than by way of the lists, and the first part of an expression
is begun at once, recursing only as deeply as the source is nested. A
value that `eval` hands back is made of the interpreter's own without
recursion either.

An array of the program's is a `List`, with the flag that a compiled one has
and, for the calls it is lent to, a count of its own. A task takes the count
back when the call has ended. A struct is a value, and changing it makes
another, which is put where it was. So `self` of a function that changes it is
a `Part` where anything else may reach the variable: which variable, and the
way into it from there, by which every read and every change goes. The machine
keeps the parts being changed in `Machine.working`: when a place is given
another value, or an array loses an element, the parts of what was there go on
with that as their own. What a parameter declared `var` is given is such a part
too. Where nothing else can reach the variable, `self` is a value of the
call's, put back at the end. A closure that may be left has what it shares
flagged when the call ends, as in a compiled program.

The interpreter keeps what it has looked up. A call finds the function it
names, its declaration and the extensions it may dispatch to once, in
`Machine.callees`; a struct's field, once, the place it is at, in the
`place` of the expression that reads it; and a frame binds a function's
type parameters as two arrays, which a call with none leaves empty. Small
integers, `true`, `false` and `()` are values made once. The first `eval`
of a program makes the heap larger with `makeRoom`, by making values of
sixteen megabytes, kept at once and then thrown away: wasmtime grows its
heap only as far as it must, and a heap that the values in use almost
fill is collected again and again, which made reading core and the
interpreter several times slower. Core's tokens are read once, for every
World; each World parses and checks them itself.

A World's own program has `World`, `eval` and `global` from
`inner.tsugi`, where a World is a struct holding a handle, and the
interpreter carries out its `World.eval` itself: by the Worlds of the
program that evaluates, kept in the `Machine`, the first of them the World
it is. So evaluated code that evaluates does not interpret the evaluator.
For that `World.eval` must work while it is under way in the same World:
the `Machine` runs a piece's tasks only down to where they began, and an
`eval` that fails takes the machine back to how it found it with `mark`
and `restore`. The `Value` that comes back is made into the program's own
`Value`, and when the program hands that out it is made the `Value` it
stands for again. How many `eval`s are under way, one inside another, is
counted, as each takes some of the stack.

`use name` in a piece loads `name.tsugi` from the current directory as
the compiler's loader does, with the modules it uses that the World has
not, and checks them with the piece. The parser takes the modules that
earlier pieces used as ones the new piece uses without saying so, with
the prefix of each.

## The checker

`check.ts` first collects every type, constructor and function signature,
then checks each function body. It annotates the AST in place: every
expression gets its type, every binding a name unique within its function,
and every use of a generic function its type arguments.

**Inference** is unification over inference variables ("metas"), scoped to
one function. A use of a generic function or constructor gets fresh
variables; unification fills them in; anything still unsolved at the end of
the function is an error asking for an annotation. Type parameters of the
enclosing function are rigid: they unify only with themselves.

**Hints** make closures pleasant. Checking an expression takes an optional
expected type, which is passed down to closures and array literals so that
`map(xs, { x in x + 1 })` knows the type of `x` before looking at the body.

**Diverging expressions.** `return`, `break` and `continue` get a special
inference variable that unifies with anything and, if nothing claims it,
quietly becomes `()`. A block that ends in one takes that type, which is
how `if c { return 1 } else { 2 }` type-checks.

**Aliases and the names of types.** A `typealias` is gone once types
are resolved: `resolveType` gives the type it stands for, worked out once
all types have their names and parameters, with the arguments it is given
put in place of its own parameters, and nothing after the checker
knows the alias was there. `Type.name` is written as a field of a value,
and for a bare name, `[T]`, `[K:V]` and `[T:]` the parser sees nothing but a
constructor, an array, a map and a set. It knows two forms as types: a name
followed by `<`, if looking ahead finds types up to the `>` and then a
token that cannot follow a comparison, which it reads with the parser for
types into a `type` node; and a `?` after any expression, an `optional`
node. The checker looks at what stands before `.name`, and if that is one
of these, or the name of a type, or `[T]`, `[K:V]` or `[T:]` of such, it reads
it as a type and leaves a `typename` node holding it. The parser marks the
constructor node of a name with no parentheses after it as `bare`, for `C`
is a type where `C()` is a value. A `type` or `optional` node met anywhere
else is an error, and so is a `bare` one that names a type. The emitter
writes the name out as a string literal for each copy of a generic function,
after putting the copy's types in place of its parameters.

**Tuples.** A tuple of n members is a value of the generic struct
`Tuple`n that core declares, for n from 2 to 8, with the fields `_0`,
`_1` and so on, and core's extensions make it `Textable`, `Equatable`,
`Comparable` and `Hashable`. So nothing after the checker knows of
tuples. The parser reads `(A, B)` as the type `Tuple2<A, B>` marked as
the standard one, `(a, b)` as a constructor of that name, and `t.0` as
the field `_0`; the lexer reads the digits after a dot as an integer, so
that `t.0.1` is not a float. A member is so assigned to as a field is. Names of
members ride on the type, where
unification does not look, and `t.name` is turned into the field at
that place. `let (a, b) = e` and `(a, b) = e` are written out by the
parser as a hidden variable for `e` and a `let` or an assignment for
each member; the hidden `let` is marked with the number of members,
which the checker holds the value to. `for (a, b) in xs` is a `for` over
a hidden variable whose body begins with that `let`. A tuple pattern is
a node of its own, which the emitter matches by reading each member that
is looked at into a local and matching that.

**Making a struct.** `Point(3, 4)` reaches the checker as what the parser
makes of any upper-case name with arguments, a constructor node, which
also holds the type arguments if any were `written`. When the name
is a struct's or an alias of one, the checker pairs the arguments with
the fields, by position or by label, and puts a record literal in the
node's place, which it then checks as any other: defaults, missing
fields and inference are the literal's.

**Making a choice.** `Shape.rect(1, 2)` is parsed as a call of the field
`rect` of `Shape`, and `.rect(1, 2)` as one of `self.rect`. Before it
looks at any field or call, the checker asks whether this is a choice: for
`Type.name`, whether `Type` is a union; for `.name`, whether the type that
is wanted here is a union with a choice `name`. If so it puts a
constructor node in the same place, holding the union it is `of`, and
checks that. In a pattern `.name` is always a choice, looked up in the
type of what is matched. A choice's full name is `Type.name`, so two
unions can share a name. `nil` is a choice like any other, of the union
that is wanted or else of core's `Nil`.

The default value of a parameter is a hidden function, which the checker calls
where the argument is left out. It takes the parameters before its own that the
expression names, and where there are any, a call that needs it becomes a block:
hidden `let`s hold what comes before, in order, so that each is worked out once.
For a closure in a
body it is a closure too, that a hidden `let` before it names, so that it may
use what is there. What a call may ask of a closure, its names, defaults and
mark, is kept with the `let` that names it, and not in its type.

A variadic parameter is likewise a parameter of `[T]` with a mark, and
the checker makes one array literal of the arguments left for it where
the function is called by name; an extension's function must carry the
mark exactly when the trait's does. A variadic field is, from the parser on, a field of
`[T]` with a mark; the checker gathers the values left for it into an
array literal, or an empty one. The checker leaves a literal's
values in the order the fields are declared, so that is the order they
are worked out in. Nothing after the checker knows
which way a struct was written.

**Float literals.** The lexer works out both floats a literal may be, the
64 bits and the 32, each rounded once from the text. The checker settles
which: a `Float32` where the type wanted of the expression is one, a
`Float64` otherwise. What is wanted is handed down from a declared type, a
parameter, a field, a function's result and the type arguments of a value
being made, through `if`, `match`, blocks, unary minus and arithmetic; a
comparison or arithmetic whose left side is all literals looks at its
right side first. The emitter writes the bits of the type it finds.

**Captures.** Each binding records how many closures deep it was made. Looking
up a variable from deeper inside records it as a capture of every closure in
between. A `var` captured so is added to `boxed` of the function, which tells
the emitter to keep it in a box.

**`let` and `var`.** A binding knows whether it can be assigned to, `mut`, and
whether what it holds can be changed through it, `through`: `self` is never
assigned to, but is `through` in a function declared `var .name`, which its
signature marks `changes`. Each change, an assignment to an element or a field,
`push`, `pop` and a call of a function that `changes`, follows its target
down to the variable it begins with and refuses one that is not `through`.
What the compiler names for itself, beginning with `%`, is never refused.

**Functions of types.** `let Type.name` is parsed as an `extend Type` that
holds that one thing. Every function of a type is an ordinary
function under the full name `Type::name`, generic in the extension's type
parameters followed by its own; one declared with a dot gets `self` as a
first parameter of type `Self`. A `let` or `var` there is a top-level variable named the same way.
`value.name(args)` is rewritten into a call of `Type::name` with the value
as first argument, once the value's type is known, and `Type::name` into a
reference to that function or variable. `sliced`, `push`, `pop` and `shift`
of arrays are the exception: they go to the emitter's helpers, and
so does `value.count`, which is read like a field.

A constructor, `let ::(x:T, y:U):Self`, is such a function named by its
parameters, `Type::(x:y:)`, or `$Type::x:y:` in wasm's text. `info.makers` lists
those of each type, `makersApart` stops where a call could be of two, and
`makerOf` picks one by the labels of `Type(x: a, y: b)`, which becomes a call of
it. A parameter written `_` keeps that name, and its `place`, `$0`, is what the
body knows it by; `makerOf` counts the values given with no name against how
many of those there are. `AdtInfo.instead` is the one that takes the place of a
struct's fields. One that a trait asks for is `Trait::(x:y:)`, and `makersOf`
finds it by the bounds of a type parameter. Where the fields of a struct keep
the promise, the checker writes a hidden function that fills them,
`Type%Trait::(x:y:)`.

A property, `get .name:Type { body }`, is a function of `self` marked as one,
and reading `value.name` is rewritten into a call of it. Its `set` is a second
function, `name=`, of `self` and what it names the value, and
`value.name = x` is rewritten into a call of that. `paired` of the parser
stops at a `set` with no `get` beside it; those written outside an `extend`
are put into one extension by `pairOutside`, and the checker compares their
types.

**Subscripts.** `get ([i:Int64]):T { body }` is a function of `self` and
`i` under the name `[Int64]`, the type as it is written between the
brackets (with `<`, `>` and `|` for the parentheses and commas of a tuple
or a function, which the assembler would not take in a name). `value[i]`
of a type that is not a `Text`, an array or a map is looked up
among the subscripts its type has: the only one, or the one whose
parameter has the type of `i`, compared by its head alone; and the index
is rewritten into a call of it. The `set` of a subscript is a
second function, `[Int64]=`, which is not one of `self`: it belongs to
the type and takes the value as a first parameter declared `var`, named
`self`, then `i` and the new value. So `self` can be assigned to in it,
which a function called on a value does not allow, and `value[i] = x` is
rewritten into `Type::[Int64]=(var value, i, x)`, as `m[k] = v` of a map
is into `mapSet(var m, k, v)`. Where `value` is itself a field, an
element or `other[j]`, the call is given a hidden `var` that is assigned
back afterwards, which is what a `var` argument that is not a local
variable always gets; that assignment is how the `set` of the outer
subscript comes to run.

**JSON and SION.** Both are written in tsugi, at the end of `core.tsugi`,
and nothing of the compiler knows them: each is a `recursive union` with
subscripts, and one `DataReader` reads the text of either from its
bytes. A program that names neither carries none of it.

**Date.** A `Date` is a struct in `core.tsugi` too, and its calendar is
arithmetic on days counted from 1970, with no table of months. The one
thing it asks of the runtime is `clockTime`, WASI's clock 0, which
tells the time of day; `clockNow`, which timers go by, is clock 1, which
only goes forward. The host for JavaScript's engines answers the first
from `Date.now()` and the second from `performance.now()`.

**Short forms.** Several things are rewritten before the emitter sees them.
`try e` has to wait for the checker, which knows whether `e` is a `Result`
or an `Option`: once it has the type of `e`, it puts a `match` in the
place of the `try`, whose failing arm is a `return`, and checks that. The
choices it writes there are marked as the standard ones, `Result`'s and
`Option`'s.

The parser turns `if let` and `??` into a `match`, `cond ? a : b` into an
`if` that stands where its `?` is (the checker, which knows the types,
puts a side in `.some(...)` when the other is a `nil` that is written
out), `x += y` into an
assignment (reading the target from the tokens a second time, so the two
uses are separate nodes), and a field's default into a hidden function
`Owner%default.field` with the type's parameters. Of functions declared in a body
one after another, one that is named by an earlier one is declared ahead of them
all, in a box, and given its value where it is written. The checker puts named
arguments and patterns of a choice into declared order, filling a missing
argument with a call of its default and a missing pattern with `_`.

**Loops.** `for` is rewritten by the checker into a block holding a hidden
counter and a `while`, whose body binds the loop's variable and moves the
counter on before the written body runs, so `continue` needs no care. A
loop's name travels on the `while` node; the emitter keeps the names beside
its stack of wasm labels.

**Traits.** A trait's function is entered among the functions as
`Trait::name`, generic in `Self`, bound by the trait, and without a body. It
is what `x.name()` and `T::name()` mean when the type is a type parameter. Using a function with bounds records a duty,
"this type must implement that trait", for each one; when the function has
been checked and the types are known, each duty is settled: a type parameter
needs the bound declared, any other type needs an extension, whose own bounds
become duties on the type's arguments.

A trait's own type parameters follow `Self` among the type parameters of
its functions, and every bound carries the types its trait is given. A
duty carries them as well. As soon as the type of a duty is known, the
trait's arguments are unified with what that type makes them: from the
function's own bounds for a type parameter, from the extension for any
other type. That is done after each argument of a call is checked, so
that in `xs.map { $0 * 2 }` the closure already knows `$0` is an element
of `xs`. A trait that refines one with parameters keeps what it gives them,
in terms of its own; a bound by the first carries both, each with its types.

An extension of a trait enters each of its functions as `Trait::name`
too, generic in `Self`, the trait's parameters and its own, with a body.
`value.name()` on a type with no function `name` of its own finds it
through the traits the type implements. The emitter treats it as any
generic function; the calls inside it to what the trait asks for are
resolved for each instance, as above.

A `for` over a sequence that is not an array is rewritten
into `let w = s.iterator()` and a `while true` around
`match w.next() { .some(x) => body, nil => break }`.

`Set(...xs)` is rewritten by the checker to a call of `setOf` in
`core.tsugi`, and `Dict(...ps)` to one of `dictOf`: the two constructors that
are not a struct's fields. The parser reads `[a:, b:]` as the first.

`xs[r] = ys`, where `r` is a range, is a call of `sliceSet`, `xs[r]` one of
`arraySlice`, and `a ++ b` of anything but an array one of its `concat`.

An array written out is one `array.new_fixed` of its elements. If there are more
than 32, and they are not all numbers, each is put in its place by an
`array.set`: wasmtime takes a time to compile the former that grows as the
square of how many there are, since all are held at once.

**The spread** `...xs` is a unary node, `spread`, which the parser makes only
among arguments and in brackets, and which the checker takes away:
`[a, ...xs, b]` becomes `[a] ++ xs ++ [b]` in a block, and `xs.toArray()` stands
for a sequence that is no array. A variadic call is such an array already. A
map that is spread into a map becomes a call of `mapSetAll`.

**Operators and `print`** are duties too: `a == b` records that the operands'
type must implement `core.Equatable`, an ordering `core.Comparable`, `say(x)`
`core.Textable`. The emitter, which sees concrete types, emits an instruction
for numbers, `Bool` and `Bytes` and a call to the extension for everything else.
A bare name that the module does not define itself falls back to a standard
trait, type or function.

**A struct's pattern** is made a tuple's, with a pattern for every field in the
order declared, so that the emitter has nothing new to do.
`let Point(x, y) = p` is written out by the parser, as a hidden variable for
`p` and a `let` for each name, whose value is a `match` on it with a pattern
that binds that name alone: the parser does not know the fields.

**Exhaustiveness**, as described in [reference.md](reference.md#patterns), is
checked by looking for a value that no arm fits (`missing`). The arms are rows
of patterns, at first of one column. The column is split by what its patterns
ask, by choice, by `Bool`, by the spans of integers, and the rows left for
each part are looked at again, with what is inside the choice as columns in
its place. A row of nothing but names ends the search there. It ends as well,
asking for a catch-all arm, after 100,000 rows. An arm with a guard is no row.

An arm that is never reached is found in the same way: it is one for which
there is no value that its pattern fits and none of the rows before it does.
What `missing` looks for is so always a value that one row fits, `_` for the
first of the two. Only the arms that a program writes in a `match` are asked,
and not those that the compiler makes of an `if let` or an `a?.b`.

## The emitter

`emit.ts` starts at `main` and emits every function it reaches, keeping a
work list. Nothing unreachable is emitted.

### How values are represented

| tsugi type    | WebAssembly                                                       |
| ------------- | ----------------------------------------------------------------- |
| `Int64`       | `i64`                                                             |
| `Float64`     | `f64`                                                             |
| `Float32`     | `f32`                                                             |
| `VI32x4` and every vector | `v128`; a lane of fewer than 64 bits goes in and out as an `i32` |
| `Bool`        | `i32`, 0 or 1                                                     |
| `[T]`    | a GC struct of a GC array of `T`'s representation, the number of its elements in use, and its shared flag; that of `Bytes`, which is `[Byte]`, is of `i8` and named `$Bytes` |
| struct        | a GC struct with one mutable field per field, and its shared flag |
| union           | a GC struct type per choice, each a subtype of the union's          |
| function      | a GC struct whose first field is a reference to the code          |
| nothing       | no value at all                                                   |

- **Copy on write.** An array, and a struct other than `Link`, is a value
  that is changed in place only while nothing else holds it. Its last
  field, an `i32`, says whether something may. The lowest bit is set once a
  second variable, field or element may hold it, and is never cleared:
  `$T.share` sets it on what is stored, returned or bound from a place, and
  `$T.unique` gives what is about to be changed, copying it first if it is
  set. Each part of a place that is changed, `a.b[i].c = v`, is made unique
  on the way in and put back.

  The rest of the field counts calls under way, and goes back to what it was
  when they end. A function declared `var .name` is given a unique `self`, which
  it changes where it is, and 2 is added to the field meanwhile: `$T.share` then
  gives a copy, so that what the function keeps of `self` stays as it was. Where
  `self` is part of something, as in `a.b[i].f()`, each of what holds it, `a`,
  `a.b` and the array, has 2 added too, by `watching`: a copy of `a` made
  meanwhile is then one of its parts as well, down to `self`. So it is with what
  holds a place that a parameter declared `var` is given; it is put back only if
  the function has made another value of it. A parameter that only reads is
  given the value itself. If something else could change it before the call
  ends, as where it is at the top level or in a closure's variable, it is lent,
  and 65536 is added meanwhile: `$T.unique` then copies. A call that is left by
  a `return` or a `raise` in an argument leaves its count behind, which costs a
  copy later and no more.

  A closure that captures such a `self` has it in a box, which holds the same
  value, so that what either changes is changed for both. When the function ends
  the box is given a copy, for the value is the caller's again and the closure
  goes on without the 2. That is done only where a closure may be left:
  `keeps.ts` follows each through the calls it is given to, and finds that `map`
  leaves none. What a parameter declared `var` holds is flagged then, by
  `$T.leave`, as it may be put back in a field. If something is changing it,
  that is not enough: once it is put back the caller sees the flag, gives the
  box a copy, by `$T.part`, and clears it, by `$T.keep`.

  What an argument may do to one before it, or to what a function is about to
  change, is seen by `quiet`: `f(xs, xs.pop())` is given `xs` as it was. The
  one that cannot be lent is `self` in a function that changes it, so
  `.f(.xs.pop())` there copies `self`, and `.xs` with it. In a loop over a long
  array it is better written in two: `let x = .xs.pop()`, then `.f(x)`.

  An optional of such a type is one too: its flag is the first field of both
  its choices, and what `.some` holds can be put in another's place. `a!` is
  the field `%some` of `a`, so `a!.n = 1` is changed as `a.b.n = 1` is. An
  optional of anything else is made anew, and put where it was. `m[k]!` is
  neither, but the element of the array of the map's values that `mapSure`
  finds.

  `a?.b` is a `match` of which `.some(%maybe)` is the first arm. Where `b`
  changes `%maybe`, the checker writes `a!` in its place, after giving names
  to what finding `a` takes, so that `xs[f()]?.n = 1` calls `f` once.

  A place is found before the value that is put there is worked out. Where that
  value may change something, which `harmless` of the checker rules out for
  what calls no function of the program's, `settle` makes a block of the
  assignment or the call: `xs[k].n = f()` is `{ let %v0 = k; xs[%v0].n = f()
  }`, and an index below zero is put in its variable counted from the start, by
  `placeFrom` of core. `x[i] += v` has had its variables from the parser since
  it was read, named `%to` where the checker is to count them so.

  What a property or a subscript with a `set` gives is taken out, changed and
  put back, which `trip` of the checker writes. Where the two only name a place,
  `{ .a.b }` and `{ .a.b = v }`, `placeOf` has kept the way there with the
  function's type, as `['a', 'b']`, and the call is made that place.
- **Vectors.** `VI32x4(a, b, c, d)` is a `splat` of `a` and a
  `replace_lane` of each lane after it, and `v.2` an `extract_lane`. The
  operators that WebAssembly has for the shape are its instructions,
  `&+` an `i32x4.add` and `==` an `i32x4.eq` under `i32x4.all_true`.
  `*` and `&*` of bytes, which it lacks, are the products in lanes of
  sixteen bits, `i16x8.extmul_low_i8x16_s` and `_high_`, and an
  `i8x16.shuffle` of their low bytes; `*` compares that with
  `i8x16.narrow_i16x8_s` of them, which saturates. `*` of Int16s is
  the same in lanes of 32 bits, `i32x4.extmul_low_i16x8_s` and the
  rest, beside an `i16x8.mul`. `*` of Int32s has products in lanes of
  64 bits and an `i32x4.mul`, and with no narrowing there compares the
  products with `i64x2.extend_low_i32x4_s` and `_high_` of the wrapped
  lanes, under a `v128.and` of the two `i64x2.eq`. The checker makes
  the others calls of the vector's functions in core.tsugi, `a + b`
  being `a.plus(b)`, as it does for a struct.
- **Unions.** `union T { .a, .b(I64) }` becomes an empty struct type `$T` and
  final subtypes `$T.a` and `$T.b`. Constructing is `struct.new`; matching is
  `ref.test` and `ref.cast`. Comparing with a choice that holds nothing,
  `x === .a`, and `x == .a` of an `enum`, is a `ref.test` too, without
  making a `.a` to compare with.
- **Closures.** A function type `(A):R` becomes a struct type holding a
  code reference, and the code takes the closure itself as an extra first
  parameter. A closure that captures variables allocates a subtype with one
  more field per capture; its code casts the closure back to that subtype and
  copies the fields into locals. A captured `var` is kept in a box,
  `$%box<T>`, a struct of one mutable field: the function declares the local
  as a box, a parameter comes in as `$x%arg` and is put in one, and the
  closure's field holds the box. A top-level function used as a value gets a
  small wrapper that adapts it to this convention.
- **Locals.** Reference-typed locals are declared nullable, because
  WebAssembly wants a default value, and read back through `ref.as_non_null`.
- All types go into one recursion group so they can refer to one another.
  The types that others extend, which are unions and function types, come
  first in it, for a type has to come after the one it extends.

### Monomorphization

Each function instance is a function name plus concrete type arguments. The
first reference to an instance queues it; emitting its body substitutes the
type arguments for the type parameters throughout. Type instances are
collected the same way. A depth limit on type arguments catches polymorphic
recursion, which would otherwise never finish.

A reference to a trait's function never becomes an instance itself. By then
`Self` is a concrete type, so the emitter looks up the extension for it and refers
to that extension's function instead.

### Names in the output

| Thing                              | Name                                     |
| ---------------------------------- | ---------------------------------------- |
| function `f`                       | `$f`                                     |
| function `f` of module `m`         | `$m.f`                                   |
| `length` at `Int64`                | `$length<Int64>`                         |
| union, and its choice `.c`         | `$T`, `$T.c`                             |
| function type                      | `$fn<A\|B:R>`, code type `$fn<A\|B:R>.code` |
| `toText` of `Point`, of a `List<Bool>` | `$Point::toText`, `$List::toText<Bool>` |
| closure number 0 inside `$f`       | `$f%fn0`, and `$f%fn0.env` if it captures |
| wrapper making `$f` a value        | `$f%clo`                                 |
| constructor `::(x:y:)` of `Point`  | `$Point::x:y:`                           |
| top-level variable `x`             | global `$x`, initializer `$x%init`       |
| array helpers                      | `$[Int64].get`, `.set`, `.sliced`, ...   |
| runtime functions                  | `$%rt.print_int`, ...                    |

`%` cannot appear in a tsugi name, so the compiler's own names never collide
with a program's.

### Array and bytes helpers

Indexing, slicing, concatenation and the like are small WebAssembly
functions generated per array type on first use, with the bounds checks
inside them. The runtime knows only the GC array of `Bytes`: the helper `raw`
gives it that, cut to its length, and `wrap` makes `Bytes` of what it gives.
`xs ++= ys` of a variable is the helper `append`, which puts `ys` in the room
at the end, as `push` does; and `s ++= t` of a `Text` is that of the Bytes in
it. A literal of `Bytes` is made once, and marked as
held by more than one, so that what changes it changes a copy.

`array(n, f)`, where `f` takes no notice of its argument and gives a
constant (a number, a Bool, `+`, `-` and `*` of them, or a small integer
converted, as `Byte(0)` is), is a call to the helper `fill`, which makes
the array with that value in every element at once.

An array's storage doubles when `push` finds it full; the spare elements hold
copies of the pushed value until they are used, since WebAssembly has no
default for a wasm reference that cannot be null.

A map literal becomes calls to `core.mapNew` and `core.mapWith`, `m[k]` a
call to `core.mapGet` and `m[k] = v` to `core.mapSet`. The checker records that the key type must implement `Hashable`
and `Equatable` at each of them.

## The runtime

The runtime is whatever every program needs that is not the program. It has
two parts.

**`runtime.ts`** holds hand-written WebAssembly text: the `$Bytes` array, the
WASI imports, the hex text of floats, and reading
from a file descriptor, opening a file and fetching the command line. WASI
preview 1 speaks only linear memory, so bytes are copied between GC arrays
and the outside through one page of scratch memory:

| Offset   | Use                                           |
| -------- | --------------------------------------------- |
| 0..8     | the iovec `{ pointer, length }` for `fd_write` |
| 8..12    | where WASI reports bytes written or read, or a new descriptor |
| 16..     | the buffer for output, input and paths; `print` of an integer builds its digits here |
| 64..     | where a float's hex text is assembled           |
| 32784..  | the name of a directory the host opened, while a path is looked up |

The command line is fetched once, into pages added for it.

All of it is given to every module, and so is every variable of core's, but
only what is reached is left there. **`reach.ts`** finds it in the text, once
all is emitted: from what the module gives out, `_start` or
[the functions of a library](library.md), by the `$name`s in each form to the
forms of those names. A variable that is reached leads to the function that makes
its value, and one of core's that is not is not set. A variable of the program's
is always set, as making its value may do more.

A [library](library.md) is not run and has no standard error of its own, so
`$%rt.stop`, which is what ends a trap, is another one there: it leaves the
message at offset 64 and its length in `_error`. The functions given out are
made by the emitter around those of the program: an integer of less than 64 bits
goes in and out as an `f64`, which `$%rt.given` holds to its type.

With `--js` those functions take and give what
[crosses](library.md#what-crosses-with---js) as an `externref`, and call
`jsTo...` and `jsFrom...` of `value_js.tsugi` on it, so the conversions are in
the module and what JavaScript there is has none. That JavaScript is written by
**`glue.ts`**, and `glue.tsugi` in the compiler: `embed.ts` cuts
[`host/tsugi.js` and `host/library.js`](../host/README.md) into their
declarations, each with the names of those it needs, and the compiler writes the
ones that the module's imports lead to, and after them the lines that open the
module and give out its functions. Each call of a function has a turn of its
own, which what it puts off belongs to: a trap in that rejects the Promise the
call gave, and no other.

To open a file, the runtime asks the host for the directories it has
opened, descriptors 3 and up, with `fd_prestat_get` and
`fd_prestat_dir_name`, and takes the one whose name the path begins with,
the longest if several do. `.` and `./` at the front of a name count for
nothing, so `.` is the directory of every path that does not begin with
`/`. The rest of the path goes to `path_open` with that descriptor, or
for `makeDirectory` to `path_create_directory`, one directory at a time:
core makes the one above when the host says it is missing. `removeFile`,
`removeDirectory` and `fileInfo` hand it to `path_unlink_file`,
`path_remove_directory` and `path_filestat_get` in the same way, and
`readDirectory` opens the directory and reads its entries with `fd_readdir`,
32768 bytes at a time, which core takes apart. The
host in [`host/`](../host/README.md) has two directories, `.` and `/`, and hands
`readFile` and `writeFile` the path as the program wrote it.

When the host refuses, its number for why comes up with the refusal: `open`
and `create` return it negated where a descriptor would be, `close` and
`writeFd` return it or 0, and `readError` gives that of the last `readFd`.
`fileError` in `core.tsugi` makes a `FileError` of it. A file opened for
reading is asked for its kind with `fd_fdstat_get`, because a host may open
a directory and only then refuse to read it, with a number that does not
say so.

A `File` is opened by `openFile`, which asks for the rights to say where and to
be told the size as well. By that right the host in `host/` knows that the file
is to be opened, and not taken whole. `readAt` and `writeAt` go by `fd_pread`
and `fd_pwrite`, whose places have 64 bits, 32 KiB at a time through the page of
memory that the host is spoken to through.

A `Buffer` is in the memory after that page, which grows for it by
`memory.grow`. `core.tsugi` keeps a list of the parts that were given back, by
their places, and takes the first that is large enough; two that touch are made
one, and what was used before is filled with zeros when it is had again. An
element is read by an intrinsic of its type, `loadI16(at)`, and kept by
`storeI16(at, x)`, which are one instruction each, and the functions of
`Storable` choose among them. The emitter writes `w[i]`, `w[i] = x` and the two
of a vector where they are, as it does those of an array: a call of `core` for
each would take wasmtime several times as long.

`()` is no value at all where it is worked out or returned, and an `i32`
that is always 0 where it is kept: in a local variable, a parameter, a
field or an element, which generic code may ask for at `()`. The emitter
puts the 0 after an expression of type `()` whose value is stored or
passed, and drops it where one is read back.

**`core.tsugi`** holds the parts written in tsugi: the standard traits `Equatable`,
`Comparable` and `Textable` with their extensions for the built-in types, `Option`, `Hashable` and `Dict`,
`Result`, `FileError`,
`input`, `args`, `readFile`, `writeFile`, `print`, `say`, `warn` and `eprint`,
the text functions (`find`, `split`, `Int64::parse` and so on), printing a float
in decimal, and reading one from text. A few functions of the hand-written runtime (`readFd`, `open`, `arg`
and so on) can be called from `core.tsugi` and nowhere else. Both need exact arithmetic on integers of
hundreds of digits, which is far easier to write and to check in tsugi than
in WebAssembly text. It is also the first tsugi code the compiler depends on.

- `decimal(bits)` produces the fewest digits that read back as the float,
  laid out as `%.17g`, to which `pointed` adds the `.0` of a whole number. A float is `m × 2^e`; that is an integer when
  `e >= 0`, and `m × 5^-e` with the decimal point shifted otherwise, so
  its exact digits come from multiplying up one long integer. Those of
  the two midpoints to the floats on either side bound the digits that
  read back, and of each count of digits from one up, the nearest to
  the float and the next are tried against them.
- `parse(text)` returns the bits of the nearest float. Decimal digits become
  one long integer, scaled by powers of five and two into an integer times a
  power of two, whose leading 55 bits are then rounded once.

`host/tsugi.js`, outside stage0, is the smallest WASI host that can run a
program in a JavaScript engine: standard input, output and error, the
command line, reading and writing whole files, each supplied by the caller
as a function, random bytes, and the exit status, which `run` returns. It
is plain JavaScript, so that Deno, Node, Bun and a browser all take it;
`deno.js` and `node.js` beside it have the files and streams of the shell,
and [its README](../host/README.md) the rest.

### Traps

What may trap is checked by code that calls `$%rt.trap(why, at)`, which
writes `FILE line N: REASON` to standard error and exits with 70. `why` is the
number of a text among the module's reasons, and `at` an `i32`: the line times
1024, and the number of the file. The emitter gathers both as it goes, and
writes them last, as the passive data segments that `$%rt.texts` and
`$%rt.files` read, each text ended by a zero. The first five reasons are those
that `runtime.ts` names by number.

Every helper that may trap takes `at` as its last parameter. In core and the
eval library it is 0, which means the global `$%rt.at`: the program sets that,
just before it calls a function of theirs, to its own line, so that a trap
inside is at the line that called. A function of core made a value sets it to
0 when it is called, since who called is not known, and the message then
stands alone. After core has called a closure of the program's, a trap in core
may be at the line of the last call to core in that closure.

`/` and `%` by a literal above 0 cannot trap and are the one instruction.
By anything else, `$%rt.div` and the like look at the divisor first. A float
becomes an integer by `$%rt.whole`, which looks whether it is one of the type.
A plain `unreachable` is left only where nothing gets: after the arms of a
`match` that was checked to be exhaustive, after a call that never returns,
and for an array or `Bytes` grown past what an `i32` can count.

### BigInt by a JavaScript engine

`tsugi0 build --js FILE.tsugi`, and `tsugi build --js` of the compiler in
tsugi, build a program whose [`BigInt`](BigInt.md) is the engine's.

- `bigint_js.tsugi` is added in place of `bigint.tsugi`. Its `BigInt` is
  a struct with no fields, and core's `BigInt` with no fields is, to the
  emitter, the type `extern`: a value of the host's, the engine's number
  itself with nothing around it. So it is `(ref extern)` where a value
  is held, in an array, a field or a choice as much as in a parameter,
  and `(ref null extern)` for a local or a top-level variable. It is not
  copied on write and has no type of its own in the module, and no
  program can make one of fields: the checker says that a `BigInt` is
  made of a number.
- `a === b` of two BigInts is `bigSame` of core, the same number, with
  either file: a host's value is no object of the module's to compare.
- What works on one is a set of intrinsics, `jsAdd`, `jsLess`, `jsText`
  and so on, which the emitter turns into calls of `$%rt.jsAdd` and the
  like, as it does the others. The first that is emitted makes the
  module import them all, from the module name `bigint`, before the
  imports of WASI: `runtime.ts` has them as `RUNTIME_JS_IMPORTS`, and two
  functions of its own as `RUNTIME_JS_FUNCS`, which copy text through
  the scratch memory, 32768 bytes at a time. A program with no `BigInt`
  in it imports none of this.
- A call to the host costs more than the work of a small number, so
  there are as few as can be. A `BigInt` that is written out, a call of
  `BigInt::fromI64`, `fromReal` or `literal` with a literal, is made
  once: the emitter gives each a variable of the module's,
  `$%big.DIGITS`, and a function of that name that makes it the first
  time and reads it after. And a division does not ask whether it is by
  zero: `div` and `rem` of the host give null for that, and `$%rt.jsDiv`
  and `$%rt.jsRem` then divide an `Int64` by zero, which is the trap
  that tsugi's own `BigInt` ends in.
- The host's side is `jsBigInt` in `host/tsugi.js`: a function of JavaScript
  for each import. An `i64` is a `BigInt` there already. `hash` gives
  what `bigint.tsugi` makes of the same number, so that a `Dict` keeps
  its order.
- The assembler in tsugi writes `extern` as the type number WebAssembly
  gives it, and `(ref null extern)` in the short form of one byte, as
  stage0's assembler does; and as that one does, it writes each local of
  that type alone, though the type is one byte as a number's is.

### async and await

[`async` and `await`](Promise.md) are gone before the checker runs. At the
end of each `async` function and closure the parser hands its body to
`awaits.ts`, which gives back one with no `await` in it:

- `async let f(x:A):R { body }` becomes `let f(x:A):Promise<R>`, whose
  body makes the Promise, `%a0`, runs the rewritten body as a closure and
  gives `%a0`. `async let main()` keeps no Promise. The names made are
  `%aN`, counted from 0 in each declared function, which no program can
  write.
- `await e` becomes `e.await({ %aN in rest })`, where `rest` is all that
  followed it in the function. `return v` becomes `%a0.asyncReturn(v)`
  and a bare `return`, and so does the end of the body. A `try` is told
  which Promise it is under, and the checker makes its failure
  `%a0.resolve(failure)`.
- Where the ways part and one of them awaits, in an `if`, a `match`,
  `&&`, `||` or `??`, what follows them all is written once: each way
  sets an `AsyncJoin` of core, and the rest is the function it calls. A
  loop that awaits is `asyncLoop` of core, given a function to call for
  the next time round; `break` and `continue` in it are a `return` after
  setting the loop's `AsyncJoin` or calling that function. The checker looks
  at a way that sets it to a number written out after those that say their
  type, so that `b ? 1 : await f()` is of what `f` gives.
- What is written before an `await` in one expression is worked out
  before it: each such operand gets a `let` of its own, unless nothing
  that runs meanwhile can change it, which is so of a literal, a closure
  and a name the function cannot assign to. `.name(x)` in a function of a
  type may be a call, to be made at once, or a choice, which only the place
  it is written in tells the union of. Its `let` has a name that ends in
  `?`, and the checker puts a choice back where that name stands. What `x`
  calls has a `let` of its own before it, `%a2?name`: if `name` turns out to
  be a function of the type, the checker puts `x` back too, so that it is
  worked out knowing what it is given to. The members of an array are named
  one by one, and the array stays where it is.

An `await` at the top of a file is the same rewriting of what the files
have there, and it is the loader's work, `gatherTop` of `awaits.ts`, since
it takes the whole program: the variables and statements of every file,
in the order they are made in. From the first with an `await` in it, the
rest are gathered a file at a time, each file's into one statement, the
body of a function that returns nothing, which is rewritten. A variable
among them stays a top-level variable, declared `late`, with no
initializer of its own: its `let` in that statement carries its full
name, and to the checker and the emitter such a `let` gives the variable
its value, a `global.set`, where any other declares a local. The checker
counts the variable as made from that `let` on, and takes its type from
it.

One function could not hold what several files have, as each is checked
with its own file's names. So each file's statement hands its body to
core's `asyncTop`, which runs it at once or keeps it until the one before
has ended, and each body ends with `asyncTopNext()`, which starts the
next. Where the file being compiled has no statements, the last body
calls `main` first, since `_start` no longer makes that call itself.

A `World` does the same with each piece that waits, or that uses a module
that does, and then runs core's `asyncRun` itself, interpreted, before
`eval` returns. The last statement of such a piece is made a variable, so
that its value is there to give once it has come.

Nothing after the parser knows of the rest of it, and the emitter has one
line for it: `_start` ends with a call of core's `asyncRun` if the program can
put a function off at all, which runs what was put off and the timers
until none are left. `sleep` there is the intrinsics `clockNow` and
`clockSleep`, WASI's `clock_time_get` and `poll_oneoff`.

With `--js`, `promise_js.tsugi` is added in place of `promise.tsugi`, and
the engine runs what waits:

- A `Promise<T>` holds its value and a `JSPromise`, which to the emitter
  is `extern` as the engine's `BigInt` is: the host's record of an
  engine's Promise and what resolves it. The value itself never leaves
  the module.
- A function that waits is kept in a `Dict` of core under a number, and
  the number is what the host is given: `jsThen(p, id)`, `jsLater(id)`,
  `jsAfter(seconds, id)`. When its time has come the host calls
  `asyncCall(id)`, which the module exports if the program can wait at
  all, and that runs the function and forgets it.
- `fetch` is `jsFetch`, which takes the URL through the scratch memory as
  digits go, and gives a `JSPromise` that `jsFetchStatus` and
  `jsFetchText` are asked about when it has settled.
- What `fetch` asks with besides the URL goes before it, by `jsFetchSet`: a
  number for what it is, the method, a header's name, its value or the
  body, and the bytes, which cross as the URL does. The host keeps them
  for the `jsFetch` that follows, and nothing runs between.
- The imports are of the module name `promise`, in `RUNTIME_JS_IMPORTS`
  with those of `bigint`; the host's side is `jsPromise` in
  `host/tsugi.js`, which also counts the calls still to come, so that
  `runAsync` knows when the program is done.

`host/deno.js` and `host/node.js` run by themselves run a module,
`deno.js FILE.wasm [ARG...]`, with the files and streams of the shell, or
build a program in memory and run it, `deno.js --js FILE.tsugi [ARG...]`;
`bin/tsugi-js` is that, with the engine it finds.

### Functions of JavaScript modules

`use { label(seconds:Float64):Text as stamp } from './clock.js'`, in a
program built with `--js`, is a function of the host's that the module
imports. See [JavaScript.md](JavaScript.md) for what a program sees.

- The parser makes each name a function declaration of the file's own,
  with the parameters and the result as written and no body, marked with
  where it is from: `js`, the module and the function's name there. The
  module is known as a tsugi module is, by its path from the main file,
  `./lib/clock.js`. It is not loaded, nor read: the compiler never sees
  JavaScript.
- The checker gives it its signature like any function's, sees that each
  type is one that crosses, and skips the body. A call is then a call,
  with labels, and the function is a value, with nothing new. Without
  `--js` there is no `JSValue` in core, which is how the checker knows to
  refuse the program.
- The emitter writes two things the first time one is called: an import,
  `(import "./clock.js" "label" (func $stamp%js (param f64) (result (ref
  null extern))))`, after those of `RUNTIME_JS_IMPORTS`, and the function
  `$stamp` itself, which calls it. A `Float64`, a `Float32`, an `Int64`
  and a `UInt64` that comes back cross as they are; an integer of fewer
  bits goes as an `f64`; and the rest are `extern`, a value of the
  host's: a `Bool` by `$%rt.jsBool`, `Bytes` by `$%rt.jsBytes`, a
  `Text` by `jsFromText` of `value_js.tsugi`, a `UInt64` going out by
  `$%rt.jsUnsigned`, and a `BigInt` as the `extern` it already is.
- What comes back as `extern` may be null, which to WebAssembly is no
  value of the host's. `$%rt.jsValue` makes of it the value the host
  keeps for null, and `$%rt.jsOut` makes that null again on the way out,
  so a `JSValue` is never null inside the module. Then `jsToText`,
  `jsToBool`, `jsToInt32` and the rest of `value_js.tsugi`, by the name
  of the type, ask the host for what it is, and the host throws if it is
  not that.
- Text and bytes cross through the scratch memory as a BigInt's digits
  do: `$%rt.jsSend` hands the host parts, which it joins into a string
  or a `Uint8Array`, and `$%rt.jsTake` copies back what the host keeps.
- A function that gives a `Promise<T>` is `jsAwait<T>` of what came
  back, with `jsToT` as a function value: the host adopts the engine's
  Promise, `jsAdopt`, as it makes one for `fetch`, and when it has
  settled `jsSettled` is its value, which `jsToT` makes a `T` of.
- The imports of the module name `value` are the host's `jsValue` in
  `host/tsugi.js`. `runAsync` there reads what else the module imports,
  loads each JavaScript module by `host.load`, and hands the functions
  to WebAssembly as they are.
- A `JSValue` is `extern` to the emitter as a `JSPromise` is, and
  `a === b` of two is `jsSameValue` of core.
- `JSValue(x)` is `JSValue::from(x)`, whose `x` is `JSConvertible`: the one
  struct without fields that the checker lets a value alone make. What is
  written out goes by `fromIntegerLiteral` and the like, as for a `JSON`.
- `eval` and `call` cannot have two answers from the host, so `jsEvaluate`
  and `jsCall` say whether it got there, and `jsOutcome` then hands over the
  value, or the text of what was thrown. `jsGive` gives the host each
  argument of a `call` before it.
- `v.promise()` is `jsWait(v)`, which is as `jsAdopt` but for a Promise that
  is rejected: `jsReached` says that it was, and `jsSettled` is then the text
  of what with.
- A `JSWorld` holds an object of the host's with a function in it, which
  evaluates source by an `eval` of its own, in the scope it was made in.
  What it is given begins with making the next such function, so that one is
  made in the scope of the piece, where its `let` and `const` are. The first
  is made by an `eval` of the global scope, and sees nothing of the host's.
  A piece with none of the words that declare, `DECLARES` in
  `host/tsugi.js`, is evaluated in the scope that is there: the engine looks
  names up through every scope, so that 20,000 of `n += 1` took minutes.
- A file has the eval library if it names `eval`, but not by `JSValue::eval`
  or a method: `wantsLibrary` in `compile.ts` tells them apart.

### Unicode tables

What `core.tsugi` knows of Unicode is in tables that `unicode.ts` writes
into it, from the files of the Unicode Character Database:

```sh
deno task unicode path/to/ucd
```

It rewrites `graphemeTable`, for where graphemes end, and the tables
between `// ---- Unicode tables ----` and the end of them: for `\p`,
script runs and case folding in a RegExp, and for the section
`// ---- Unicode data ----`, the simple case mappings, the canonical
combining classes, the decompositions and the names of the code points;
and the names of properties in `regexp.ts`, so that stage0 knows them too. Each table is a function
giving a `Bytes`, not a value, so that a program that never asks for one
does not carry it. The properties with values, such as Line_Break, are
each read from a file of their own, `DerivedBidiClass.txt`,
`LineBreak.txt` and so on, which `unicode.ts` lists; a code point a file
does not list takes the value of its `@missing` lines.
The numbers in them are in base 32, read by `rxNumbers`. To move to a
newer Unicode, run it on the new files, then `deno task embed` and
`deno task bootstrap`, and check `GraphemeBreakTest.txt` against what a
Text makes of it and `NormalizationTest.txt` against `normalize`.

## Tests

`deno task test` runs the golden tests in `tests/`, and compares the two
compilers on every source in the repository. That is most of the work, and
is shared by as many processes as the machine has processors. They are not
workers of one process: V8 has one lock for the WebAssembly of all of them,
and eight together take longer than one alone. Several runs can share them
too: with `TSUGI_SHARD=K/N` in the environment a run is the Kth of N and
takes every Nth of the tests, and the first takes as well those that are not
shared out. The `stage0` workflow has eight machines share them so.

| Files                                | Meaning                                         |
| ------------------------------------ | ----------------------------------------------- |
| `NAME.tsugi` and `NAME.out`          | must compile, run, and print exactly `NAME.out` |
| `NAME.tsugi` and `NAME.err`          | must fail to compile with exactly that message  |
| `NAME/main.tsugi` and `NAME.out` or `.err` | the same, for a program of several modules |
| `NAME.in`, `NAME.args`               | optional: standard input, and arguments one per line |
| `NAME.stderr`, `NAME.status`         | optional: what it must write to standard error, and its exit status; otherwise nothing and 0 |

`trap/main.tsugi` is run once for each of its ways to stop, whose number it is
given, and `trap.cases` has what they all write.

A test program's `readFile` reads from `tests/`. What it writes with
`writeFile` is kept in memory, where it can read it back, and a path
containing `forbidden` cannot be written: that is `.denied`. Under
`bootstrap/test.sh` the files are real, and `forbidden` is a directory
that may not be written to.

To add a test, write the program and the expected output or error. Tests of
errors are named `err_*`. `deno task check` type-checks the compiler itself.

A test whose name begins with `bigint` is run twice: as it is, and built
with `--js`, and must print the same both times. `bootstrap/test.sh` does
the second where it finds Deno.

These tests run programs inside Deno's own WebAssembly engine, with the
small WASI host in `host/tsugi.js`. `bootstrap/test.sh` puts the same golden
tests through the compiler in tsugi under wasmtime, a standalone WASI
runtime: there a program's files are real ones, in a copy of `tests/` that
is thrown away afterwards. It takes `TSUGI_SHARD=K/N` as `deno task test`
does: a run has every Nth of the golden tests and of those built with
`--js`, and the first has as well the checks that are not shared out. The
`CI (Ubuntu)` workflow has eight machines share them so.
