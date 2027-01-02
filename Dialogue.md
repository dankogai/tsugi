# Dialogue

The past of tsugi, told as what it was: a dialogue. Dan asks and decides;
Claude builds. Everything in this repository was made in conversations with
Claude Code, a request at a time, and most requests became one commit. This
file goes through them in order: what was asked, what was decided where there
was a choice, and what came of it. Commits are named by their short hashes, and
the dates are theirs.

What the decisions came to is in [documents/design.md](documents/design.md),
and what is still to come in [TODO.md](TODO.md).

## Before the repository (around 2026-12-04)

tsugi began in a chat on claude.ai, just before the first commit: three turns
about the toolchain, and nothing yet about the language. Dan asked the
questions. What Claude recommended there:

- One backend, written by ourselves: wasm with WASI. Native code comes from
  running the wasm through an ahead-of-time runtime. If speed or a foreign
  library ever demands a second backend, it emits C or goes through LLVM or
  Cranelift; nobody writes arm64 and amd64 by hand.
- A bootstrap compiler, stage0, in TypeScript: it emits WAT as text, optimizes
  nothing, covers only what the compiler itself needs, and is written so that
  it translates into tsugi nearly line for line.
- Self-hosting early, and after it a self-compiled `.wasm` kept in the
  repository to bootstrap from, as Zig does.

## The first day: stage0 (2026-12-05)

Dan made the directory and said that it takes the chat over. Claude asked what
kind of language tsugi was to be, and the answer was two words: "Static, GC'd".
Three more choices followed, each picked by Dan from options Claude set out:
unions with pattern matching, generics and local inference; curly braces, with
blocks as expressions; and no C FFI, only what the host imports. From these it
followed that memory is WasmGC's and that wasm stays the only backend.

Claude sketched a first syntax and Dan said to scaffold it. c247092 is the
result: a lexer, a parser, a checker and a WAT emitter in TypeScript on Deno,
for integers, booleans, strings, functions, `let`, `if`, `match` and unions
without type parameters.

The rest of the day went a request at a time, Dan naming the next piece and
Claude building it: generics (a2b65d4), first-class functions and closures
(a6b26d8), loops, mutation and early return (385e2e9), records and modules
(29af5c1). Four requests came with conditions or a question:

- **Text** (db3cd39). Dan asked for string operations and arrays on one
  condition: "As of now string is just a collection of bytes and its type name
  is Bytes, not String." Claude made `String` a reserved name, kept for the
  Unicode type to come.
- **Floats** (97355ce, 50dfeaa). Dan asked for hex float literals and `%a` text
  from the start, then corrected what came back: a float prints as `%.17g`,
  lossless yet decimal; its hex text always shows the sign; `F64(text)` reads
  what C's `strtod` reads; numbers state their size, `Int64` and `Float64`,
  with `I64` and `F64` for short; and a type's name begins with a capital.
- **Documents** (e0ddbf2). Dan asked for a `documents/` folder. The tour, the
  reference and the design notes date from here.
- **Traits** (9b79b65). Dan asked which word is better, `trait` or `protocol`.
  Claude chose `trait`: tsugi picks the function at compile time and boxes
  nothing, while `protocol` suggests values whose type is the protocol,
  dispatched at run time.

## What a compiler needs (2026-12-06)

The aim was a language just large enough to write its own compiler in. The
standard traits went behind `==`, `<` and `print` (9fa40d5); programs learned
to read input, with `Option` for what may be missing (118cfe2), and to write
files, write to standard error and exit with a status (4cb8782). For the last
Dan asked whether a WASI runtime can be assumed to have such things, and to
park them if not. It has them, and nothing was parked.

Claude proposed a map type next. Dan agreed, and set the order of work:
finishing stage0 comes first, because without it there cannot even be a
`String`. Growable arrays and `Map` are 38aa91d. From here Dan asked one
question again and again, what is left before stage0 can compile itself, and
each answer was a shorter list: top-level `let` and `var` (971790f), text
functions and output without a newline (28d56b8), and an assembler, which could
wait until the end.

## The style turn (2026-12-06)

With the language minimally sufficient, Dan stopped to look at it and found it
too procedural: `split(s, sep)` ought to be `s.split(sep)`. It could be done
later; should it be done now? Claude said now, since the compiler in tsugi
would become the model of how tsugi is written, and proposed `x.f(a)` as sugar
for `f(x, a)`. Dan wanted more than sugar. Dan's rules from that hour:

- No `impl`. `extend X { }` adds to a type and `extend X:Trait { }` implements
  a trait, as capable as Swift's `extension`.
- A trait is named for what a type becomes: `Equatable`, `Comparable`,
  `Printable`, not `Eq`, `Ord` and `Show`.
- Functions belong to their types, and the top level stays tidy.
- `T::name` is of the type; `.x` is `self.x`; `Self` is the type.

802b0d3 did all of it. Then, a commit each: names in camel case (e7791b8); the
short types `T?`, `[T]` and `[K:V]` (bf50f13); a name is the function and
parentheses the call, as in JavaScript, except that a function taken from a
value keeps the value (0eba400); a statement ends with its line, a list may end
with a comma, and `count` is a property (627b213).

The words for types were settled in three turns. One word, `type`, declared
sums and products alike, and Dan asked for a suggestion. Claude proposed
`struct` and `enum`. Dan took `struct` and refused `enum`: such a type
enumerates nothing. Claude offered `union`, `variant`, `choice` and `oneof`,
and preferred the first; so did Dan, who kept `enum` for the case that does
enumerate, a list of names (1994578).

After `for` loops, ranges and loop names (87da3b7), Dan turned the question
round and asked what Claude wanted before the port. Claude named four things:
default values for fields, `if let` with `??`, named fields in a union's
choices, and `+=`. The answer was to add all four (63bb796). Dan also asked
whether `Result` should come now. Claude said it could wait, since a compiler
that stops at its first error does not need one, and it waited.

## The compiler in tsugi (2026-12-06)

The port went file by file, Dan starting each: the lexer (d894094), the parser
(f7dd02c), the checker (5d639ec) and the emitter (55511d7). Each is a
translation of stage0's file, and a test holds the two compilers to the same
answer on every tsugi source in the repository: tokens, trees, errors, and WAT
to the byte.

What remained was to stop borrowing an assembler written in JavaScript. Bitwise
operators and shifts came first, because an assembler needs them (4c6ec3b);
then the assembler itself (a7ce77a). With it the compiler makes the same wasm
module as stage0, byte for byte, and builds itself into the module it was run
from. It then took the standard library's source inside itself (8796b4f) and
moved under wasmtime (8caea18): `bootstrap/tsugi.wasm` is a built compiler kept
in the repository, as the founding chat had recommended and Dan now confirmed,
and `bootstrap/test.sh` has it build the compiler, and the result build itself,
until nothing changes.

Claude then proposed the step the plan had ended on, removing stage0. Dan said
not yet, and when it was offered again, said why: "I may change core grammar
and we may still need it later." So stage0 stays. A change to the language goes
into both compilers, and the comparisons between them stay.

## Swift's surface, tsugi's rules (2026-12-06)

The same day, with both compilers working, Dan shaped the surface. Swift was
the model, but not the rule:

- **Errors.** `Result<T, E>` and `try expr`, chosen by Dan from the ways Claude
  listed to pass a failure up (ba3998e); `readFile` and `writeFile` return one
  (28823ed).
- **Output.** `print` writes no newline and `say` does, as in Perl; `warn`
  writes to standard error (40621b2).
- **Aliases.** `typealias Name = Type`, not `type Name = Type`, because
  `Type.name` is to give the name of the type itself (dd38837).
- **Making values.** Claude asked whether to allow `Pair<I64, I64>::new()`. Dan
  declined: "We DO NOT USE `new`." A type's name is its constructor. Labels are
  optional, and with labels the values may come in any order (0748bc5). A last
  field or parameter may be variadic (e17781c, a44a12f).
- **Tuples**, a type of their own, with patterns (ddb937f, b6ae70f).
- **Floats.** A float made of its sign, exponent and significand, and read as
  them; the constants of JavaScript's `Math`; `===`, tsugi's `Object.is`; and
  `Float32` (7e97325 to e552274).
- **Properties.** `let .name` computes a value and `var .name` has `get` and
  `set`, as in Swift (6649fc4, d3fb240). `nil` and its type `Nil` (a26d259).
- **Members with a dot.** A union's choices are lower case and written
  `.some(T)`, and a struct's fields are declared the same way (20f8822).
- **Functions.** A function is a value like any other, Dan said, so `fn` went.
  A function is declared by `let f(x:T):R { }`, a closure is written in braces
  with `$0` for a parameter it does not name, and a type is given members
  without `extend`, by `let T.name`. The tight `x:T` is the style from here on
  (ebc24fa).
- **Programs.** The statements at the top of a file run, and no `main` is
  needed (bdf0c2a). A closure that is the last argument follows the call
  (aecbba8).
- **Sequences.** A `Sequence<Element>` trait, and extensions of a trait that
  give every sequence `map`, `filter` and `reduce`, as Swift's protocol
  extensions do. Dan asked that `Set` conform; there was no `Set`, so it was
  written too (cefd5d2). `for` loops over any sequence (7971eaa).
- **Operators and numbers.** `|`, `&` and `~` work on sets. The exclusive or
  became binary `~`, which freed `^` for later use. Integers of every size,
  `Byte`, and traits for numbers. Single quotes are for `Bytes`; double quotes
  were set aside for `String` (1ed4164).

Dan also asked along the way for a document for each standard type (e369985),
for `Toplevel.md`, and for the first examples: a quine, the lambda calculus,
the SKI combinators and Brainf*ck (106644a, cc5d533).

## Sequences, String and Range (2026-12-07)

Dan asked for lazy `map` and `filter`, and whether `.lazy` as in Swift or some
other way. Claude set out three ways and recommended Swift's, because laziness
then shows at the call; Dan agreed (c6f932c). When Claude then suggested
`dropFirst`, Dan gave a rule that outlasted the request: names on a sequence
follow JavaScript, which took some from Perl. It is `shift` (fe6d278), and
Swift's name stays only where Dan asked for it by that name. Default values for
parameters (9924653) and arguments by name in any order (e143e33) followed.

Then `String`, which the first day had put off. Dan's terms: its elements are
graphemes, as in Swift, not code points; it has views of its code points and
its bytes; `"..."` is the literal, `"""` the one of many lines, and backticks a
template with `${expr}`, as in JavaScript. And stage0 does not have to support
it: "It is an ascii world." So the type lives in the shared core, written
without String literals, and only the compiler in tsugi reads the literals
(fa5e341). Claude asked what one element is called; Dan chose `Character`.

Before indexing a String, Dan had ranges put right: `a..<b` and `a...b` are
values of a type of their own, sequences, and slices when used as an index
(f19223c). Then `s[n]` and slices of a String (643b4a0), one-sided ranges
(0fe8a65), `stride(by:)` (2b5c211), ranges as patterns in `match` (720867a),
and `_` between digits (ae60afb).

## RegExp (2026-12-07)

Dan's request was large and exact: as capable as PCRE, with an engine of
tsugi's own, since JavaScript's RegExp is weaker; over both `Bytes` and
`String`, with Unicode the default mode and `/b` for bytes; `.` matching a
grapheme, like `\X`; and literals checked when the program is compiled. Claude
asked three things first. Dan chose to move the Unicode tables to 18.0, to land
the work in two steps, and to have both compilers read the literals, so stage0
got a validator of its own in TypeScript.

Two steps became seven. Step 1 is a backtracking engine with the usual groups,
back references and lookaround (8e2f644). Then came `\p{...}`, full case
folding, calls and conditions (9ffed94); verbs and branch reset (dd4d85e);
callouts and more properties (b786840). Step 5 brought the syntax to that of
PCRE2 10.43 (2a309a3). Dan asked there how many more steps to expect, and
Claude said two: what PCRE2 added up to 10.49 (5b3a51f), and the remaining
Unicode properties with `replaceWith` (0f4746b).

Two days later Dan asked whether RegExp could be split out of core and loaded
only when used, like `World`, and how much smaller the compiler would get.
Claude measured and answered: hardly at all, because the compiler calls RegExp
itself to check literals, and the source would be carried in either place. Dan
left it as it was, and declined to strip comments from the embedded source as
well: tsugi is still young, Dan said, and may still need them.

## Modules, Math and Unicode data (2026-12-08)

`import` became `use`, as in Rust and Perl, with the old word kept for a while.
The functions of JavaScript's `Math` became functions of `F64` and `F32` and
generic functions at the top, ported from fdlibm. Dan also wanted a way to
reach a built-in after a program takes its name, and asked what to call it.
From Claude's list Dan picked `std` (65520e0), and a commit later made it `STD`,
a namespace and nothing more: `STD::log(STD::exp(1.0))`. With that came
`random()`, from WASI as Claude had suggested, `normalize(form:)` and a code
point's Unicode data (6d0cc78); then the full case mappings (7f4639f), and
title case, trimming and padding (8cf4c60).

## eval and World (2026-12-08)

Dan asked for `eval()` with a design: code is evaluated in a `World`, the
result is a `Result`, and the top-level `eval` is that of a World called
`global`. The example was `42 + .195`. Claude pointed out that this is
JavaScript, not tsugi, and asked which language `eval` reads: tsugi. The other
answers set the build. A wasm program cannot load new wasm under WASI, so
`eval` is an interpreter over the compiler's own front end; a value comes back
as a `Value` union; errors come back by way of wasm exceptions; and only a
program that names `World`, `eval` or `global` carries any of it (d4f9a74).

The rest of the stretch was Dan asking for one more thing each time: deeper
recursion, by a stackless interpreter (bd6fda1); modules, and `eval` within
`eval` (08497d3); the place of a trap (42756b5); an `exit` that ends only the
eval (28772c3); and speed, four times over (0018ac5, 597b1c2, d33a94c,
fcf112e). The first of those took the first eval in a World from about 0.7 s to
0.1 s.

## let, var, values and references (2026-12-08)

It began with names. Dan wanted `reversed()` and `sorted(by:)` to make a new
value, and `reverse()` and `sort(by:)` to change the one they are called on, or
be an error if that one is a `let`. No such error existed: a `let` array could
be pushed to. Claude asked how far the rule should go. Every function that
changes its value refuses a `let`, Dan said, and a function that changes `self`
is declared `var .name()`. Closures were to capture a `var` by reference
(2037424), and the rule itself went in last, as a commit of its own, with core,
the compiler, the tests and the examples declaring `var` whatever they change
(c5d4224).

Dan's next message went to the bottom of it. Collections are values, as in
Swift, copied on write. Where sharing is wanted, as in a linked list, there is
a reference, and `^`, freed two days before, is its mark. A union that holds
itself is declared `recursive union`. Claude asked whether structs are values
too (yes), what a `var` parameter means now (the caller's variable, marked
`var` at the call), and how a reference is made. Dan was firm that it is
postfix, `value^`, with no prefix `*`: "with this respect, Pascal was right."

Five commits carried it: `recursive union` (c18e516), references (fc70564),
`var` parameters (bd7e068), `Bytes`, and values copied on write (ee537ee).
`Bytes` needed a decision, since a bare wasm array has no room for the flag
that copy on write keeps. Claude offered an immutable `Bytes` or a wrapped one;
Dan chose immutable (4a30741). The compiler, written in tsugi, had relied on
shared structs, and now keeps what its passes fill in through references. One
cost showed at once and was fixed: map inserts in evaluated code had become
slow, 39 s for 32,000, and went back to 0.8 s (76c4108).

## Encodings and text (2026-12-08 to 2026-12-09)

Smaller requests, each modelled on the one before: base64 (09581f9), hex
(dbbaeee) and percent-encoding (b5100ca, 803b948) for `Bytes`; `escape`,
`unescape` and the URI component functions for `String` (ee113e4). Then a
change that reached everywhere: `text()` returns a `String`, not `Bytes`, and
numbers take `radix:`, `sign:` and `prefix:`, with `hex`, `oct` and `bin` for
short (62dd453, c3d9019). Claude asked what the text of `Bytes` that are not
UTF-8 should be. Dan's answer was stricter than the question: only ASCII
prints, and anything else traps; escape it first.

## Complex numbers and operators (2026-12-09)

Dan asked for `Complex<F>` with what C11 has, and `GaussianInt<I>`, written
with `.i`: `1.0 + 2.0.i`. The types asked more of the language than it had, and
Dan chose each addition from Claude's questions: `+` on a type is its `plus`
function, a number beside such a type is made one of it, and a trait may refine
other traits, so that `sin` at the top takes a float or a complex number
(8772b2b). One limit was Dan's own: `z == 1.0` stays an error, because both
sides of `==` are of one type (6560d97).

That opened operators as a whole. Dan set the plan, mostly Swift's: integer
arithmetic traps on overflow, and `&+`, `&-`, `&*` and `&/` wrap (e5763f8);
operators and names are lexed as Swift lexes them, Unicode included, and the
spaces around an operator say whether it is infix, prefix or postfix (92be118);
a program declares operators and precedence groups of its own, and gives them
functions as `let T::(infix ±)(lhs:Self, rhs:Self)` (aa6dca9). Traits may ask
for operators (db8d575) and their extensions give them, which is how every
integer got `**` (5ffa236).

Dan then asked why there was no `**=`. Claude answered that it had treated `**`
as a declared operator, which gets no assignment form, and that this was a
mistake, since `**` is now part of the language. Dan first asked whether `<<=`
and `>>=` existed; they did, and `**=` joined them (9d9bff0). `pow` with a
modulus, as in Python, and `quotRem`, as C's `div`, closed the day (675693a).

## BigInt and the JavaScript engine (2026-12-10)

Dan asked for `BigInt` in every program, written `42n` as in JavaScript, and
wanted to borrow the engines' own, which is fast. Dan did not want it built yet,
only to be shown what it takes. Claude listed that, and named the decision that
shapes the rest: a program that imports its BigInt from a JavaScript host has
nothing to import under wasmtime, so it either fails there or falls back on a
BigInt written in tsugi. Dan: "Fall back in tsugi".

That turned the order round. Phase 1 is a whole `BigInt` in tsugi, a sign and
limbs of 32 bits, with a `benchmark/` folder that Dan asked for to time it
against the engine's (ad78683). Phase 2 is `--js`: a program built with it has
the engine's BigInt, runs in a JavaScript engine and not under WASI alone, and
on large numbers is 4 to 20 times faster than with tsugi's own (6e5f184). Every
BigInt test runs on both and must print the same.

Two more turns took out what stood between the program and the engine. The
BigInt of a `--js` build became the engine's value itself, with no struct of
tsugi's around it (b843655). Then Claude proposed cutting the calls to the host
that small numbers pay for, and Dan agreed: small numbers went from 2.9 times
the engine's own time to 1.8 (0713308).

## Hosts, `run`, an editor and this file (2026-12-10)

Dan asked for four things in one message: a host for Node and for a browser;
a `run` command for `bin/tsugi`, which might build a module and then run it,
"Or can we run the in-memory wasm?"; an extension for VS Code that colors
tsugi; and `Dialogue.md` and `TODO.md` at the top of the repository, for the
past and the future of the development, with a shorter README.

The host had been one TypeScript file inside stage0, for Deno. It became a
folder of its own, `host/`, in plain JavaScript: `tsugi.js` asks nothing of
where it runs, `deno.js` and `node.js` add the files and streams of a shell,
and `index.html` is a page with a box for a program. Node was not at hand, so
`node.js` was run by Bun and by Deno, and the file says so.

The answer to the question was yes and no. A JavaScript engine takes a module
from memory, and the compiler is a module itself: there the host has it build
the program, keeps what it wrote and runs that, with no file between. This is
`bin/tsugi run --js`, and what the page does. wasmtime's command takes a
module from a file, so `bin/tsugi run` without `--js` writes one where
temporary files go and removes it when the program ends.

The extension is a TextMate grammar, written by a script that names the
pieces its patterns share. A second Claude wrote it from the two lexers and
checked it against stage0's on every tsugi file in the repository. On the
way it found that both lexers read the `/` of `r^ / 2` as the start of a
regular expression; that went to `TODO.md`, and Dan had it fixed in the
next turn: after the `^` of a reference a `/` divides.

A third Claude drafted this file up to here, from the commits and from what
was said in the sessions, and the roadmap in `documents/` became `TODO.md`.
The README kept what a newcomer needs, and its long list of what the language
has moved to `documents/features.md`.

## Promise, `async` and `await` (2026-12-10)

First Dan found that `reduce(0) { (var a, v) in a += v; a }` no
longer worked, since a `var` parameter had become the caller's variable.
Claude offered a second `reduce` and Dan chose how to tell them apart:
"Overload by label". `reduce(into:)` takes a function that changes what it is
given (134d75e).

Then: "Now let's add `Promise`, `async` and `await`". Claude asked four
things first, and Dan answered each.

How `await` suspends: WebAssembly has no way yet that every engine and
wasmtime share, so the compiler takes an `async` function apart at each
`await`, in the parser, and nothing after it knows. Dan wanted that and the
engine's own Promise for `--js` builds, "Both in this stretch", as BigInt has
both. What a failure is: a Promise is only ever resolved, and one that may
fail is the Promise of a `Result`, so `try await p` reads as it should and
nothing is thrown. How it is written: `async let f():T`, with the type that
`await` gives. And what there is to wait for: timers everywhere, and `fetch`
in a JavaScript engine.

The rewriting was written twice, as everything is, in `awaits.ts` and
`awaits.tsugi`, and the two compilers still make the same module of every
program. The work in it was order: what is written before an `await` must
be worked out before it, and a first version was too generous about what
could safely be left where it stood: a variable that another function
changes while this one waits would have been read too late. The rule
became that only what the function cannot assign to stays.

Under wasmtime a Promise, the queue of what waits and the timers are
written in tsugi, and `sleep` is WASI's `poll_oneoff`. With `--js` a Promise
holds one of the engine's, `sleep` is `setTimeout`, the engine's loop calls
back into the module by number, and `fetch(url)` gives a `Response` or a
`FetchError`. The tests of both run both ways and must print the same.

Dan asked for the one thing that page listed first as missing: "Now let's
add top-level `await`". The file being compiled can now wait among its own
statements. From the first `await` on, the rest of what the file has at its
top is rewritten as the body of an `async` function is, with one
difference: a variable declared there stays the file's own, which every
function knows, and the statement that waits gives it its value. A file
without statements still runs its `main`, once those variables are made. A
module does not wait at its top yet, nor the source a `World` evaluates.

Both followed at once: "Now let's add top-level `await` to modules and
`World`". A module can now wait in what its variables are made of, and the
files that use it wait for it. Gathering the rest of a file into one
function, as the parser did, no longer worked: several files cannot share
one function, each being checked with its own names. So the gathering
moved to where the whole program is known, each file got a statement of
its own, and the files take turns through a short queue in core.

A `World` does the same with each piece it is given, and no longer leaves
what was put off to the source: every `eval` runs it before returning, so
`w.eval("await twice(21)")` is `ok(42)`. A piece still waiting when nothing
is left to run is an `.err`. Porting the gathering to tsugi turned up one
thing by the way: `if let _ = x` takes its branch for a `nil` too, in both
compilers, and the port had leaned on it the other way.

"Now let's fix `if let _ = x`" came next. In `if let name = x` a bare name
stands for `.some(name)`, but `_` was read as the pattern that fits
anything, so the rule passed it by and the branch was taken whatever `x`
held. A bare `_` there now stands for `.some(_)`, as in Swift: it asks
whether a value is there and names nothing. One function of the standard
library had been written as if it already did, `shift` of a lazy sequence,
which gave the right answer all the same but never stopped early.

Then `use`, beginning with questions: what does `use mod` use, and where
is it found; and Dan's own leanings, the `import` of JavaScript as the
model, `export` as the only access control ("other languages add too much
levels"), some of a module's names used bare, modules from a URL, modules
of JavaScript, and `await use(url)`. The answers were that a module was
only ever a tsugi source file beside the file being compiled, that the
whole program is one wasm module, and that functions nothing calls are
already left out; and an order to do the rest in.

"Now let's add `from 'path'` and importer-relative `use`" took the first
step of it. `use name` is now the file beside the file that says so, and
`use name from './lib/shapes.tsugi'` the file at that path from it. What
had to change underneath was what a module is known by: no longer the
name it is used by, but where its file is, so that two paths to one file
are one module and two files of one name are two. A path begins with `./`
or `../` and names its file whole, which leaves a bare name and a URL free
for what comes next.

"Now let's add `export`" was the second. What a file declares is now its
own unless it is declared `export`, and that is all the access control
there is: no `private`, nothing between. A type's fields and choices go
where the type does. `export extend Type { ... }` exports the functions in
it, or one function says so for itself, so the ones a file keeps are an
`extend` apart or simply not marked; what a type has by a trait is not for
a file to export, since it is there wherever the type and the trait are.
One rule keeps the rest honest: what is exported has nothing in its type
that is not, so a value of a file's own type never reaches another file,
not even through a result nobody wrote the type of. It broke every module
there was, the compiler's own files first: stage0 was made to list what
each file used of another, and 141 declarations in the compiler took the
word, most of them in the file that describes the syntax tree.

"Now let's add partial `use` with `{ }` and `as`" was the third.
`use { area, Point as P } from './geometry.tsugi'` gives a file some of
what a module exports to write bare, each under its own name or another
of the same kind, lower case for a function or a variable and a capital
for a type or a trait. It names things and not the module, which is still
`use geometry`; a name that is used is the module's own thing, so a `var`
used bare is the one variable; and a file cannot both use a name and
declare it. Underneath it was small, because every bare name already
became a full one in a handful of places: they now ask the file's list
first. Nothing had to be done for tree shaking, since a function nothing
calls was never compiled in.

"Now let's add `use` from a URL, with cache and lock file" was the fourth.
Two answers settled where things go: the modules are kept beside the main
file, in `.tsugi/`, with `tsugi.lock` next to it, and building or running
a program fetches what is missing. `use geometry from
'https://example.com/lib/geometry.tsugi'` is a module like any other, in
whole or in part; what it uses in turn is from its URL, as a link in a
page is. The lock has a line for each module, its SHA-256 and its URL. The
compiler writes the line of a module it has not seen and refuses one that
is no longer what its line says, so the first build trusts the server and
no later one has to. Who fetches was decided by what the compiler is: a
WASI program has no network, so it only reads `.tsugi/` and can say what
is missing, `tsugi needs`, and the `bin/tsugi` script fetches that with
curl and compiles again. Both compilers got SHA-256, one in TypeScript and
one in tsugi. On the way a difference between them turned up: a `use`
written after the declaration that needed it worked in stage0 and not in
the compiler, where each declaration had its own copy of the file's list
of modules. They now share one.

"Now let's add `use` from a URL in a `World`" was the fifth, and it began
by finding that the answer given at the start, a small step, was wrong:
`eval` is synchronous and a World's code has tsugi's own Promises, so a
World cannot go out to a server while it evaluates. Only the program can,
with the engine's `fetch`. So the two answers this time were that fetching
is a function of its own, `await w.fetch(source)`, the run-time twin of
`tsugi fetch FILE`, and that a World keeps to the compiler's arrangement:
`.tsugi/` and `tsugi.lock`, here in the current directory. `eval` then
reads a URL module as it reads any file, and holds it to the lock; a
program run where its main file is shares both with the compiler, and
what was fetched once in Deno is there under wasmtime afterwards. The
code that says what is missing and keeps the lock moved out of the
compiler's loader into a module that the World has too. One thing was
missing altogether: nothing in tsugi could make a directory. So there is
`makeDirectory` now, and the hosts learned `path_create_directory`.

"Now let's add JS externs" was the sixth and last of the order. Three
questions came first, and Dan took the recommendation on one. The syntax
is the `use` with braces that was already there, each name with its type
after it, `use { now():Float64, label(seconds:Float64):String as stamp }
from './clock.js'`, so that using JavaScript reads as using a module
does. An `Int64` crosses as a BigInt, "as WebAssembly does it", where the
recommendation had been a number checked for exactness: what JavaScript
has as a number is declared `Float64` or `Int32`. And the first step was
to be the widest offered, with `JSValue`, any value of JavaScript's, and
functions that give a Promise. The compiler never reads the JavaScript.
A used function is a declaration without a body, which the emitter turns
into an import and a small function around it, and the host loads the
module when the program starts and holds what comes back to the type
that was declared. JavaScript's null is no value of the host's to
WebAssembly, so the host keeps a value of its own to stand for it. On the
way, the compiler turned out to sit right at a limit of the assembler
that stage0 borrows, 128 union and function types, and the new fields
were written so as to add none.

Dan then asked where it was all written down, and for one thing that was
missing: "We need a distinct document for an ordinary `use`". Modules had
a section of the reference and a part of the tour, and no page of their
own as `struct`, `union` and `trait` have. `documents/module.md` is that
page.

"Now let is add `async fetch` like JS. you `await` the result and the
result is in `Result`." It was there already, from the Promise work:
`await fetch(url)` gave a `Result<Response, FetchError>`. What it could
not do was ask in any way but `GET`. So the question back was what to add
of JavaScript's, and the answer was the request: a method, headers and a
body to send, as arguments with defaults and names, `fetch(url, method:
'POST', headers: ['Content-Type': 'text/plain'], body: text)`, where
JavaScript has an object. The tests reach no server. The three engines
are tried on `data:` URLs, which no engine sends anything to, and what is
sent is checked by a host that answers with what it was asked: a `Host`
may now bring a `fetch` of its own.

"Let's add `SION` and `JSON`." They had been meant for a module of their
own, and `fetch` changed Dan's mind: what it brings back is so often JSON
that the two "deserve to be included in `STD`", with the semantics of
swift-sion. That library leans on Swift's subscripts, `json["a"][0] = x`,
and tsugi had `[]` for four types of its own and no more. Asked whether
the two types should get brackets as a special case, Dan answered with
the general thing: "Make subscript available for any type." It is "a
special operator like getter/setter properties", declared like them and,
like an operator's function, in parentheses: `var ([idx:I64]):T { get {
... } set { ... } }` and `var ([key:String]):T { ... }` side by side on
one type. So subscripts came first. Two things had to be settled on the
way. A type with several is asked which one by the type of what is
between the brackets. And a `set` must be able to replace the value it is
run on, since a union has no fields to change and SION is a union: a
function called on a value may not assign to `self`, so the `set` of a
subscript is not one. It takes the variable itself, as a `var` parameter
does, by the name `self`; and `tree[1][0] = x` then works by the rule
that `var` arguments already had, the inner value changed in a hidden
variable and assigned back, which runs the outer `set`.

Then the two types themselves, in the library and not a module, written
in tsugi with those subscripts. Two more questions had been put with the
first. How a value is written in a program: by its choices,
`.array([.bool(true), nil])`, and by parsing; no conversion from a
literal. And what a number of JSON's is: "One kind, Float64", as in
JavaScript, with `.int` for a whole one. Reading takes `JSON(string:)`
and writing `.text()`, and Dan asked for JavaScript's names as well, "for
the sake of cosmetics": `JSON::parse` and `JSON::stringify`. From
swift-sion comes the rule that nothing fails. Text that cannot be read is
a value, an `.error`, and so is what a subscript does not find, which the
next subscript hands on, so that `json["a"][0]["b"]` is checked once, at
the end. Assigning needed a rule of its own, so that it would not be the
one thing here that stops the program: what is `nil` or was not there is
made, an array or an object as the subscript asks, as Perl would; and a
number or a string that is in the way is left alone. Two things of
swift-sion's were not carried over: a property that is assigned to change
the value, `json.int = 1`, and a function that changes it, since only a
subscript's `set` may give a union a new value. That was first noted as
something missing, `self = value` in a function declared `var`, and Dan
struck it off: "We do not have to allow `self = value` in `var`
functions. Just discard the old value of the variable and reassign the
new one." A value of another kind is not a change to the old one. It is
another value, and the variable is assigned it: `json = .number(1.0)`,
as `a = Point(0, 0)`.

"Now let's add MessagePack to SION. but before that, can we add CBOR to
SION as well? Can SION handle all the data types CBOR can?" It cannot.
Everything a SION holds has a place in CBOR, but CBOR has integers of 64
bits without a sign and as many below zero, tags of any number around
any item, and `undefined`, and none of those is a kind of SION's.
MessagePack has two such things itself, its largest integers and its
exts. The choice was to give SION new kinds, which would make it another
format than Dan's, or to keep what it has, and the answer was four words:
"Keep kinds, use .ext". So an `.ext` is the bytes of one item that a SION
has no kind for, just as they came, which is what swift-sion already did
with an ext of MessagePack's; and it is written back as it was to the
format it came from, and as plain bytes to the other. CBOR was checked
against the examples at the end of its RFC, every one of them.

"Now let's add a Date type". Two things were asked before any of it was
written: what a date holds, and how much of the calendar comes with it.
Dan took the first of each: seconds since 1970 in a Float64, which is
what a SION's date already was, and the calendar in UTC with ISO 8601
written and read, and no local time, since WASI has no time zone to
tell. So `Date` is a struct of one field, `.epoch`, the name Perl has
for it; the months and the leap years are arithmetic on days, with no
table; and what is past the second is written in the fewest digits that
read back as the same Float64. tsugi had no clock that tells the time of
day, only the one timers go by, so `Date::now()` brought one. A SION's
`.date` now holds a `Date`, and CBOR's tag 0, a date as text, which was
kept as an `.ext` the day before for want of anything to read it, is a
date now.

"Now let's add a Duration type" came while Date's tests were still
running, so the two questions were asked and answered before anything
could be written. It holds seconds in a Float64, as a Date does, and it
takes the place of the plain seconds a Date was added to an hour
before: `date + duration`, `date - duration`, and `a.since(b)` is a
Duration. There the language's own rule decided the shape: a type has
one function for an operator, so `-` after a Date takes a Duration or a
Date, not both, and the difference of two dates stays `since`. Its text
is ISO 8601's, `PT1H30M`; a day is 24 hours, and the years and the
months, which are of no one length, are neither written nor read. Its
`.hours` and `.days` are all of it in that unit, as Perl's Time::Seconds
has them.

"Now let sleep and the timers take a Duration". `sleep` is the one timer
a program can call, and it was called with plain seconds in ninety-six
places of the tests and the documents; a function has one signature. So
the question was whether seconds were still to be taken, and Dan's
answer was "Both, by a trait". `sleep` is now generic over `Elapsing`,
which a Float64 and a Duration each are, and nothing that was written
before had to change. Node's timers turned out to fire up to a
millisecond early by its own clock, which a test that measured a sleep
with `Date::now()` found at once.

"Now let's add the parts of a Duration". Its `.hours` was already all of
it in hours, so the hours left over of its days needed another name, and
the choice was of three: a struct at `d.parts`, names in the singular as
a Date has them, `.hour` beside `.hours`, or a tuple. Dan took the
struct, and for a duration that goes back, every part below zero, as
JavaScript's Temporal has it: the parts are then always the duration
when added up, and `Duration(parts:)` does the adding.

"Now let's add the week and the day of the year AFTER fixing
`Date::parse("20251231T230000Z")` returning `nil`. It is supposed to be
`some(2025-12-31T23:00:00Z)`. Also make it accept `20251231t230000z`,
case-insensitive". The page had said that ISO 8601's basic format was
not read, and Dan's word for that was a bug, which is the better
reading: the format with nothing between its parts is the one in file
names and in iCalendar. So the day and the time are each read with
their `-` and `:` or without; and since the week and the day of the
year have texts of their own in the same standard, `2026-W50-5` and
`2026-345`, those are read too. The properties took JavaScript's
Temporal's names, `dayOfYear`, `weekOfYear`, `yearOfWeek` and
`dayOfWeek`; the test walks every day of four centuries, writes each as
a week date and reads it back.

"Have `SION` support YAML, both encoding and decoding. And propertylist
but only support XML format and call it `xml` (`propertylist` is fine as
an alias but xml is canonical). binary formats are just for Apple. And
Toml". swift-sion, where SION began, was no guide this time: it writes a
loose YAML and reads none, hands property lists to Foundation, and has
no TOML. So each was written from its own standard: YAML 1.2 with its
core schema, where `yes` is a string and not a truth; Apple's nine
elements and no more of XML; TOML 1.0. The names are `toYAML`, `toXML`,
`toTOML` and `SION(yaml:)`, `SION(xml:)`, `SION(toml:)`, with
`toPropertyList` and `SION(propertyList:)` as the other name. What a
format has no place for decided the rest: YAML keeps every kind of a
SION, with `!!binary` for bytes and a tag of its own, `!ext`, for an
ext; the other two have no `nil`, so an entry that is `nil` is left
out, and TOML is of a dictionary only. The checks were the readers that
were already on the machine: Ruby read the YAML that was written and
wrote YAML to be read, `plutil` did the same for property lists, which
is how a date with a fraction of a second turned out to be one that
Apple does not read, and Bun read the TOML. A test makes values at
random and takes each through all three and back.

"let's make `Text` an alias of `String`. Better yet, `Text` is canonical
and `String` is alias. That is also consistent with `.text()` method for
any `Printable`." The language had the means already, `typealias`, so
the type was renamed where it is made and `typealias String = Text` put
after it; both compilers knew the type by name in a handful of places,
and their messages now say `Text` whichever name was written. The
compiler's own source and the documents went over to `Text`; the tests
were left saying `String`, which makes every one of them a test of the
alias. One place kept `String` on purpose: the text that an `enum` gets
written for it, since a program's own type is likelier to be called
`Text`, and a program's type hides the library's.

"let's sort keys on the way out. default is `{ k0, k1 in k0 < k1 }` but
you can optionally add the custom comparator." The question back was
where the sorting should be: in every writer always, in every writer
when asked, or on the value. Dan took the value: `sion.sorted()` and
`json.sorted()` give the same value with the keys of every dictionary
in it in order, so each writer, text, YAML or CBOR, stays as it was and
a file that was read is still written back in its own order. The
default wants `<` between any two keys of a SION, which may be of any
kind, so a SION became `Comparable`: by kind first, and an integer and
a float in one order as the numbers they are.

"Now let's walk a JSON or SION as a sequence". swift-sion had the
answer this time: its SION is a sequence of a key and a value, where an
array's key is the place of the item as an integer, and anything that
is neither an array nor a dictionary is empty. tsugi's does the same,
and its JSON too, with a `.number` and a `.string` for keys where
swift-json has a type of its own for them. Being a sequence brings
`map` and `filter` and the rest; what a SION had under the same names
already, `count`, `array` and the day-old `sorted`, stays its own. The
walk is of one level, so going deeper is a function that calls itself;
swift-sion's `walk`, which does that for you, is in the list of what
is still to do.

"Now let's add the deep walk, as swift-sion's `walk` is". swift-sion has
three functions of that one name, told apart by their arguments, and
tsugi gives a name one meaning. So there are two: `walk`, which makes a
value of any type and so needs both of its functions, what to make of a
value at the bottom and what to make of an array or a dictionary once
its values are done; and `walked`, which makes a SION again, where
either function may be left out, since a value can stay as it is and an
array can be rebuilt of what was made of its items. That rebuilding is
a function of its own, `rebuilt`, because a `collect` that drops or
changes a few pairs wants it for the rest. swift-sion's `pick` is then
one line, and was left as one.

"GitHub thinks this repo is 90% TypeScript. Taking advantage of that,
let's add `typescript` before ``` so sample codes are syntax-colored.
also add `.gitattributes` so .tsugi and .tsg are typescript." GitHub
has no grammar for tsugi, and TypeScript's is near enough to color the
words and the texts and the comments. So every sample in the documents
that is a whole program is marked `typescript`, and `.gitattributes`
tells GitHub to read a `.tsugi` or a `.tsg` file as TypeScript. The
pieces that are not whole programs, a lone `struct` or a line of
`use`, are marked `ts`, which colors the same: the two marks are how
the check of the documents tells what to build and run from what only
to show.

"Now let's have values from literals, `let j:JSON = ["a": 1]`". Swift
does this with a protocol for each kind of literal, and tsugi already
had the two halves of a plainer way: `Type(label: x)` is
`Type::fromLabel(x)`, and a number beside a `Complex` is made one by
its `::fromReal`. So where a type is wanted and a literal is written,
the literal is given to the function the type has for it,
`::fromIntegerLiteral` and its six fellows, and no trait is declared.
`JSON` and `SION` have them, and so may a type of the program's own.
The compilers know none of the three by name. What stays strict is
what was strict: only what is written out is made, not a variable that
holds a number, and a `JSON?` wants its `.some`.

"Now let BigInt and Complex take literals the same way". Each got one
function: `BigInt::fromIntegerLiteral` and `Complex::fromFloatLiteral`,
and `GaussianInt`, the complex number of integers, the one for an
integer. A type with parameters needed one more step in the checkers,
so that `1.5` where a `Complex<F32>` is wanted is a Float32. One rule
gave way. `z == 1.0` had been an error, on purpose, since both sides of
`==` are of one type; but a `JSON` already took `json == 1`, the other
side of `==` being a place where a type is wanted, and the same way
means the same there. What is still an error is the float in a
variable, `z == x`. An integer is still no float: `let z:Complex<F64> =
1` is as wrong as `let x:F64 = 1`.

"Let a `var` closure name itself, and fix `[(T):R]`". Both came out of
a memoizing function that Dan asked to have fixed. A closure could
already call itself, by `$`, and a function declared in a body by its
name; what could not was `var again = { ... again ... }`, which the
documents said on purpose. Now the closure written after the `=` has
the variable's name for itself, as the declared one has its own: it is
the closure and not the variable, so it goes on calling itself when the
variable is given another. A name that was something already is left
as it was, so no program that compiled means anything new. As for the
brackets, `[(A, B):R]` was, and by Dan's choice stays, a map with a
tuple for its key; but one type in parentheses was never a key anyone
wrote, so `[(T):R]` is the array of functions it looks like.

"Let's introduce the ternary operator `cond ? a : b`. I thought we had
it from the beginning." It was the first thing wrong with the memoizing
function above: `n < 2 ? 1 : ...` did not parse, and had to be written
as an `if`. Now it is an `if`: the parser makes one of it, with a block
on each side, so nothing after the parser knows of a new form, and only
the side that is taken is worked out. It is in Swift's
`TernaryPrecedence`, which was in the table with no operator in it,
below every operator but assignment and grouping to the right. The one
thing to settle was the `?` itself, which already marks an optional
type, as in `I64?.some(2)`; so, as in Swift, the one with a space before
it is the operator and the one that touches what is before it is the
mark, and `n > 3? a : b` has an error of its own that says which is
which.

"Now let `c ? 1 : nil` make an optional". It did not: the two sides had
to be of one type, as the blocks of an `if` do, so one wrote
`c ? .some(1) : nil`. Now a `nil` that is written out on one side puts
the other in `.some(...)`, unless it is an optional already. Since
`cond ? a : b` is an `if`, an `if` does the same, and a row of them with
a `nil` anywhere in it. It is the written `nil` that does this and
nothing else: `c ? 1 : o` with an optional `o` is an error still, and so
is `let n:I64? = 1`. In an `async` function a side that waits goes its
own way to what follows before any type is known, so there the sides
are marked and the checker decides each when it comes to it.

"Now let's fix `BigInt.text()`. IT MUST END with an 'n' !!. The whole
point of `N.text()` is `N(nv.text())` round-trips where `nv` is a
numerical value including BigInt." It did not: `42n` was written `42`,
which read back is an `Int64`. Now the text ends in the `n` of the
literal, in decimal and after `0x`, `0o` and `0b`; the digits of
another base alone, `x.text(radix: 36)`, have none, since `n` is a
digit there. `BigInt::parse` reads the `n` or does without, so
`BigInt::parse(x.text().bytes)` is the number again. "After that, let
`match` arms make an optional beside `nil`, too." So they do, by the
rule of `cond ? a : b`, which was two sides and is now any number of
them; `if let` with an `else` is a `match` and follows, and `e ?? nil`,
a `match` too, is kept out. The compiler's own source showed what the
first cut had missed: an arm that ends in an `if` whose blocks say
`.some(...)` is an optional already, and has to be seen as one before
it is checked.

"Now let `N(nv.text())` compile for every number type". It did for
none: a float was read from `Bytes` only, and no other number from text
at all. Now `I64(text)`, `U8(text)` and the other integers,
`BigInt(text)`, `Complex(text)` and `GaussianInt(text)` are there, and
all of them and `F64(text)` take a `Text` or `Bytes`. What to do with
text that is no number was the question, since only a float has a `nan`
to be. An integer traps, as `U8(300)` does: it reads what
`Int64::parse` reads, all of the text, and `parse` stays for text that
may not be a number. A float is as lenient as it was, and a complex
number is `nan` in both parts unless it is written `(x+y.i)`. With no
type wanted, the parts of a complex number are `Float64` and those of a
Gaussian integer `Int64`, as a number written out is. Making the float
read a `Text` showed that the two compilers had disagreed all along on
`F64(bytes)` of anything that calls a function: one noted the reader
before its argument and one after, which no test had done.

"Now let `parse` read `0o` and `0b`, too", and then: "Let `0o17` and
`0b101` be literals, too". `x.oct` and `x.bin` had written what nothing
read. Now `Int64::parse`, `BigInt::parse` and with them `I64(text)` and
the rest read `0o` and `0b` as they read `0x`, so all three short forms
go there and back; and both lexers read `0o17` and `0b101`, with `_`
between digits and `n` for a BigInt, and hand them on in decimal as
they do a hex integer, so nothing after the lexer had to learn of them.
The letter may be a capital, as the `X` of `0X2a` may. A digit the base
does not have is an error that says so, and so is a fraction: only hex
has a float.

"Now add `parse` to every integer type. Also add `.bits` view", which
"is a sequence of bools", where "each bit can be get AND set via
`.bits[i]`" and "`.bits[i]` has `.flip()` that flips the bit at `i`";
"`Bool` is an synonym of `Bit` which is a 1-bit arithmetic. `0` is
`false` and `1` is `true`. But `n` which `n != 0` is not exactly `true`
like C. `Bool(2)` fails. Only `Bool(0)` or `Bool(1)` are acceptable.
1bit is 1bit", and "don't forget `.bits` view applies to `BigInt`".
`parse` was the short part: each type reads what `Int64::parse` reads
and gives `nil` for a number outside itself. A Bit took decisions. `0`
and `1` written out are the two Bools wherever one is wanted, a
condition too, and `2` is an error there; an integer in a variable
still needs `Bool(n)`, which traps on anything but 0 and 1 as `U8(256)`
traps. Its arithmetic is a `U8`'s with one bit: `true + true` traps,
and `&+` wraps, so it is the exclusive or; `&`, `|` and `~` came with
it. The view is a value that holds the number, with bit 0 the lowest.
Writing through it needed no way for a function to replace `self`,
which the language does not have: `n.bits[i] = true` changes a copy of
the view and then assigns `n.bits`, and assigning `n.bits` is defined
as putting the view's number in `n`. `flip` is given the place as a
`var` argument, so it works on any Bool, not only on a bit. An integer
has as many bits as its type and traps past them. A BigInt has
`bitWidth` of them to go through, but no last one: past them every bit
is that of its sign, and setting one makes the number longer.

"Now add `.bits` to `Byte`, too". A Byte is not a number, and stays
none: it has no arithmetic. But it has a number, and its eight bits are
that number's, so it is a `BinaryInteger` as the integers and BigInt
are, and the view needed nothing new. A Byte in a `var` or in a
`[Byte]` is changed bit by bit; one in a `Bytes` is only read, because
Bytes are not changed, and the error that already said so says so here.

"Rename the label `modulus` of `pow(b, e, modulus:m)` to `mod`. We are
already familiar with `a ≡ b mod m`". So it is `pow(2, 10, mod: 1000)`,
of the integers and of BigInt, in `T::pow` and in the trait. The old
name is gone, not kept beside the new: a label is one name.

"Now add `%` to `Float64` and `Float32`". WebAssembly has no
instruction for it, so it is a function of core that the checker calls
where `%` meets two floats. Which remainder was the question, and the
answer was already in the language: the `%` of integers has the sign of
its left side, so this one is C's `fmod` and JavaScript's `%`, not the
one of IEEE 754 that rounds the quotient to the nearest. It is worked
out on the two significands as integers, a place at a time, so it is
exact however far apart the numbers are; and a `Float32`'s is the
`Float64`'s, which is exact and so fits. Twelve hundred random pairs
agree with a JavaScript engine to the bit. The wrapping operators stay
out: `1.5 &+ 2.0` is still an error.

"Before adding a literal for one `Byte`, how's that expressed? Like
'a', '\t', and '\x9f' like C or Tsugi's Bytes which `.count` is 1?"
Both, as it turned out: it is written as C writes it, and it is the
Bytes literal the language has. `'a'` could not be made a new kind of
literal, since it is a Bytes already; but a literal is the type that is
wanted of it, as `200` is a `U8` and `1` a `Bool`, so one of a single
byte is a `Byte` where a `Byte` is wanted, and the Bytes it always was
anywhere else. Any other count is an error there. "Yes, implement it":
it is a pattern of `match` too, kept as the byte's number, and a
comparison looks at the other side first when the literal is on the
left, so `'a' <= b` works as `b >= 'a'` does. A range of them,
`'a'...'z'`, waits.

"Now add a range of `Byte`s, `'a'...'z'`." A range was of integers
because walking and counting one asks for `advanced(by:)` and
`distance(to:)`, which only an `Integer` had. Those, with `max` and
`min`, became a trait of their own, `Strideable`, which `Integer`
refines and `Byte` is, so the same `Range<I>` holds either. An end
written as a literal makes the range one of Bytes, there being no range
of `Bytes`, and as a pattern `'a'...'z'` matches a `Byte`: a `match`
whose ranges leave no `Byte` out needs no catch-all arm.

"Explain \"now add Bytes of any length as a pattern\"", and then "Yes,
implement it". A literal in a pattern had been a `Byte` and nothing
else, so `match s { 'yes' => ... }` on a `Bytes` was refused before it
was looked at. Now the parser keeps the literal and the type matched
says what it is, as it does for the literal as a value: on a `Byte` the
one `Byte`, and on `Bytes` the Bytes equal to it, of any length. No list
of literals has every `Bytes` in it, so such a `match` keeps its
catch-all arm. A `Text` literal as a pattern waits.

"Now add a `Text` literal as a pattern." A Text keeps its UTF-8 as
Bytes and is equal to another when those are, so `"yes"` in a pattern is
the Bytes pattern again, looking at what the Text keeps. It is in the
tsugi compiler only, as the literal itself is: stage0 reads no `"..."`.
A `match` on a Text needs its catch-all arm, which the check for a
struct, having no choices to go through, would have let it do without.

"Would you explain \"Now make a one-byte literal a `Byte` in generic
arguments\"?" A literal took its type the moment it was looked at, and
arguments are looked at from the left, so `span('a', b)` failed where
`span(b, 'z')` worked; and integers did the same, `span(1, U8(5))`.
Three ways were put: let a literal wait for the arguments after it, let
the bounds of the type parameter choose, or write `Byte('a')`. "1 and
3": a literal now waits for an argument after it of the same type
parameter, as one beside an operator does, and `Byte('a')` says what
nothing else does. The bounds do not choose, so `after('a')` is still of
`Bytes`: what `'a'` is does not turn on which traits `Bytes` has.

"Please explain \"Now add `plus` and the rest on the number types\"." The
entry was half done already: the numbers had `plus` and the rest, from
`Numeric`, but `Numeric` asks for an `abs` of the type itself and a
complex number's is a float, so no one trait had both; and a trait of the
program's could not take a number's own `plus`. Two ways were put: split
the arithmetic out of `Numeric`, or let an extension count the functions
a type already has. "Yes, implement 1": `Arithmetic` asks for `plus`,
`minus`, `times`, `div` and `unaryPlus`, `Numeric` refines it and keeps
`abs`, and `Complex<F>` implements it, so a `T:Arithmetic` adds numbers
and complex numbers alike. The other way stays in the list.

"Leave this one TODO: \"Now add comparing a complex number with a float,
`z == 1.0`\". It's even mathematically right but it sort of breaks the
type equality rule." It stays in the list: `==` is between two values of
one type. "Is there any way a `Hashable` value is NOT `Equatable`? Should
we not make every `Hashable` `Equatable`?" There was a way and no use for
it: a type could be `Hashable` alone, and failed only when it became a
key. A hash is the same number for equal values, which says nothing
without `==`. "Yes, implement it": `Hashable` refines `Equatable`, as in
Swift, so `K:Hashable` is all a key needs to be, and a type made
`Hashable` before it is `Equatable` is told so where it is extended.

"Please explain \"Now let an extension count the functions a type already
has\"." An extension for a trait had to hold everything the trait asks
for, and a type that had a function already could neither leave it out,
"this extension lacks `plus`", nor write it again, "`Int64` already has a
function `plus`": so no trait of the program's took a number's own
arithmetic. "Yes, implement it": an extension now leaves out what the
type has, a function from another extension or, for a property, a field
of a struct, so `extend Int64:Plus {}` is enough. It is still written, so
a type is of a trait only where the program says so, and what the type
has must be just what the trait asks for. What is built into the compiler
waits, `count` of `Bytes` and the like. On the way a property named as a
field was found to be let through and then hidden by the field wherever
the type was known: it is refused now.

"Please explain \"Now let an extension count what is built in\"." Two
kinds of thing were left out. A few names are no functions at all but the
compiler's own work, `count`, `slice`, `push` and `pop` of Bytes and
arrays and the parts of a float; and what an extension of a trait gives,
`plusChecked` of the integers, belongs to the trait and not to the type.
"Yes, both parts": for either, the compiler writes the trait a small
function that does the same, under a name no program writes, so
`extend Bytes:Counted {}` and `extend Array<T>:Stack<T> {}` are enough.
`[i]` waits, as does a given function with type parameters of its own.

"I want you to explain \"Now let an extension count the built-in `[i]`\"
AFTER adding a mermaid graph of trait dependencies a la" the README of
swift-pons. There traits are rounded and types square, an arrow runs
from what is refined to what refines or implements it, and colour says
where a thing is declared. The tree in trait.md is drawn the same way,
left to right so that it fits a page: every trait that comes with the
language, and of the types only the numbers. The arrows from
`Equatable`, `Comparable`, `Hashable` and `Printable` to the types were
drawn first and taken out again, sixteen of them crossing everything
else; one sentence under the graph says what they said.

"Before moving forward, let's fix our current trait hierarchy." The tree,
once drawn, showed what was wrong with it. "`Comparable` must be
`Equatable`": it refines it now, as `Hashable` does. "`SignedInteger`,
`UnsignedInteger` and other Integers all must inherit `Integer`": they
do, and since a BigInt is a signed integer with no greatest, `Integer`
was split as Swift splits it. `Integer` is what every integer has, BigInt
too, `%`, `i64`, `fromI64` and `parse`; a new `FixedWidthInteger` refines
it and `Strideable` and takes the rest, `T::max`, `&+` and `plusChecked`.
`BinaryInteger`, what has `bits`, is under `Integer` as well, which a
Byte is not, so a Byte lost its `bits`: `b.u8.bits` has them. "DO NOT
OMIT `Range`, `Array`, `Map` and `Set` which all inherit `Sequence`.
Where is `Text`? and `Bytes`?" The tree had drawn only the numbers; it
draws every type of a trait beyond the four standard ones now, all
thirteen sequences among them, and a table under it says which type is
`Equatable`, `Comparable`, `Hashable` and `Printable`, where arrows had
been left out for a sentence.

"Please explain \"one that a trait asks for\"." A trait could not ask
for a subscript at all: `trait Indexed<E> { let ([i:I64]):E }` stopped at
the parenthesis, so no generic function could write `xs[i]` on a value
it knew only by a trait, short of a trait's extension giving one. "Yes,
implement it, starting with read-only `let` subscripts." A trait asks
for one now as an extension declares one, without the body. A subscript
has no name of its own, only the type it takes, so the type's meets the
trait's by that: `[i:I64]` in the trait and `[at:Int64]` in the type are
one. A type's `var` subscript meets it too and keeps its `set`, which is
how `JSON` and `SION` come under one trait with two empty extensions.
What a trait cannot ask for yet is the `set`: `xs[i] = x` on a bounded
`T` waits, with the `[i]` built into arrays and the rest.

"Now let a trait ask for a `var` subscript." `var ([i:I64]):E` in a
trait asks for the `set` as well, and `xs[i] = x`, `xs[i] += x` and
`f(var xs[i])` are written on a value known only by its trait. Under
the name the `set` was already a function of the type, given the
variable to change; the trait asks for that function beside the one
that reads, and a bounded `T` finds it through its bound. An extension
for a trait declares a `var` subscript now, where until then only
`let` was let in, and a `set` the trait did not ask for is kept as a
property's is. `JSON` and `SION` are assigned to through one trait.

"Now let an extension count the built-in `[i]`." The entry had waited in
the list since extensions learned to count `count` and `push`: it could
not be built while no trait asked for a subscript. `extend
Array<T>:Indexed<T> {}` is enough now. An array's `[i]` is read and
assigned to, so it meets `let` and `var`; those of `Bytes` and a `Text`
are only read; a map's gives a `V?` and is given a `V`, so it is read
through a trait and not assigned to. A range of places counts as one
more subscript. What it cost was a function of the trait's that does
`self[i]`, as `count` got one that does `self.count`.

"Now let an extension of a trait give a `var` subscript." It gave only
the kind that is read: the `set` of a subscript is a function of the
type, not of a value, and an extension of a trait held none of those
but an operator's. It holds a subscript's `set` now, and nothing else
had to change, since assigning to `value[i]` already looked for a `set`
among what the type's traits give. A trait's extension is refused a
second subscript for a type between the brackets, whether the first was
asked for or given. One rule was tried and taken back: a type's own
subscript winning over its trait's when the two are spelled
differently, `[I64]` and `[Int64]`, which an older test says is an
error, two subscripts for one type.

"Before letting an extension count a subscript another trait's extension
gives, please improve the documents by adding line numbers to the result
of examples like: before: `say((1...10).filter { $0 % 3 == 0 })`, after:
`say("0: ", (1...10).filter { $0 % 3 == 0 })`." `say` took one value, so
the line after did not compile, and three things were Dan's to choose.
"Several values, nothing between": `say(a, b, c)` writes the texts of
its values one after another and then the newline, as Perl's does, and
`print`, `warn` and `eprint` do the same; the compilers write it as
`say` of the texts joined, so each value is `Printable` as before.
"Order of the `say`, from 0": the label is the place of the `say` in
its example, not the line it is on, which every edit above it would
change. "Examples with two or more `say`": one line of output has
nothing to be told apart from. Then a correction that was owed: a
template between backticks, `` say(`0: ${x}`) ``, had been able to write
a label all along, so the change to `say` was not needed for the
labels, and Dan was asked which form the examples should take. "Option
A. Just make `say(...)` simply a variadic function. Nothing fancier":
the form as first written, and `say` with several values stays. A
variadic function of tsugi takes values of one type, which a label and
an array are not, so the compilers join the texts instead and nothing
else of the language moved. 1,605 `say`s in 322 examples have a label
now. Four kinds do not: the only `say` of an example, a `say` that
only ends a line `print` began, a `say` inside source handed to
`World.eval`, and the example of `lazy`, where the lines begin with
what `print` wrote from inside the walk.

"Yes, start", to letting an extension count a subscript that another
trait's extension gives. `extend Row:Cells<F64> {}` is now enough where
`Cells` asks for `var ([i:Int64]):E` and `Row` is `Stored<F64>`, whose
extension gives `var ([i:I64]):E`: the checker looks through the
type's traits for a subscript that takes the same type once that
trait's own parameters are settled, as it already looked for a
function by its name, and makes the same hidden function that passes
the call on. A type's own subscript is still the one counted first,
one given with `let` meets no trait that asks with `var`, and what a
module keeps to itself counts only there. The test that had said this
was an error, `err_trait_gives_subscript_other`, went away with it.
Two tests of mine had taken the names of older ones,
`err_adopt_given_bound` and `err_adopt_given_type`; the older ones
were put back from git and mine have `subscript` in their names.

Dan asked what "Now let one `extend` be for several traits" would
mean, and was told: `extend Money:Plus + Named {}` for two extensions,
a shorthand that lets nothing new be written, and so the least of the
list; generic functions inside a trait, bounds on a trait's parameters
and a trait that refines one with parameters each do. "I got it. Go as
you suggested. Now let a trait hold generic functions."
`trait Mapped<E> { let .map<U>(f:(E):U):[U] }` is now read: the
function's own type parameters come after `Self` and the trait's, and
a call settles them as it does any function's. The function that keeps
the promise has as many, told apart by their places and named as it
likes, and may ask of each for less than the trait does, never more;
that was mine to decide, since what is called through the trait is
then always given a type the function takes. What the type already has
counts by the same rule, so `extend Array<T>:Mapped<T> {}` is enough,
`map` being what the extension of `Sequence` gives every Array: the
hidden function that passes the call on has the type parameters too.
The error "a trait's function cannot be generic" is gone, and a
property, a subscript and the function of an operator still have none.

Dan then asked about "Now let a trait's parameters have bounds", and
was told that a bound on the trait itself is a promise every type of
the trait keeps, so `trait Container<Item:Printable>` would leave no
Container of anything else; that a `Sequence` should not need
`Comparable` elements for `sorted()` to exist; and that the more
useful thing is a bound on an extension of the trait, which was on no
list. "Now let an extension of a trait carry a bound".
`extend Container<Item:Printable> { ... }` names the trait's
parameters again, by the trait's names or its own, and what it gives
is there only for the types of the trait that make them so: a call on
any other is refused where it is written, and a generic function has
it where its own type parameter is asked for the same. The parser
already read it, as it reads `extend Box<T:Printable>`; the checker
had refused it with "an extension of a trait has the trait's own type
parameters", which is gone. A trait still has each name once, whatever
its extensions ask, and an extension that counts such a function for
another trait must ask for the same. Core is as it was: nothing there
uses the new form yet.

"Now let core use the new form for `Sequence`". What the Sequence
document said was missing for want of it is `joined` and `splitted` of
a sequence that is not an array, `Bytes` or a `Text`. They are now
written in `extend Sequence<Element:Joinable>` and `extend
Sequence<Element:Equatable>`, so a set of texts joins and a range
splits. Moving the array's own two there made `splitted` of an array
four times slower and `joined` slower by two fifths, since a walk asks
the iterator for each element where the array's own counts along it;
so the array keeps its own as well, which is called in place of the
trait's, as `Bytes` and `Text` keep their own `sorted` and `splitted`.
Nothing else was added: `sorted()` of `Comparable` elements, `min`,
`max` and the like would be new functions, not the new form put to use.

"Now give sequences of Comparable elements `sorted()`, `min` and
`max`". They are in `extend Sequence<Element:Comparable>`, with `sort()`
for arrays and a `Text` beside them. A trait has each name once, and
`sorted(by:)` was already `sorted`; so it is now the function
`sortedBy`, which `xs.sorted(by: f)` finds by the name of its argument
as `xs.prefix(while: f)` finds `prefixWhile`, and `sorted` takes a
`by` that is `{ $0 < $1 }` if left out, as `sion.sorted()` did. So
`sorted()`, `sorted(by: f)` and `sorted { ... }` all work, the last only
of `Comparable` elements, since a closure after the call has no name;
`sort` is the same. `Bytes`, `Text`, `SION` and `JSON` had `sorted(by:)`
of their own, and each now has its own `sortedBy` too, or the trait's
would be found first. `min` and `max` are properties, as `first` is,
and give the first of the least or the greatest, or `nil`. A message
about such a call used to show the longer name, "which `sortBy`
changes": it now shows the name as written. The documents said that
`Bytes` has `reverse()` and `sort(by:)`, which it never had; they no
longer do.

"make `warn()` as informative as Perl's, prints information AND
location. and its fatal version `die(status:I32,message:Text).`", with
the place first, `door.tsugi line 42: check the fridge door!`, where Perl
puts it last, and `eprint` and `exit` left as the plainer two. Only the
compiler knows where a call is, so it writes the place in: a call of the
standard `warn` by its name becomes `warn('door.tsugi line 42: ', x)`,
and `die(status: s, message: m)` becomes `exit(_die(s, m, 'door.tsugi
line 42: '))` of core, where `_die` writes and gives back the status.
`die` is built in, as `exit` is, because a function of core cannot
return nothing in a match arm beside `say` and something in one beside
a number. `warn` stays a function and a value, but a call through a
value cannot know its place and writes the message alone. The file is
named as the compiler was given it, so `tsugi run src/door.tsugi` says
`src/door.tsugi`, a module by its path from there, and code that `eval`
runs is `eval`. The compiler wrote its own errors with `warn`, and
core one message of RegExp; those, and the two Brainfuck examples, now
use `eprint`, so that none of them says which line of the compiler it
came from. The message of `die` is `Text`, as asked, so a literal in
single quotes, which is `Bytes`, has to be converted.

"Let `die` take a Bytes message too", and "`die()`'s default `status`
value is `-1`. so you can `die()` with just `message` or you can even
omit it in which case `message` defaults to `"died"`, like Perl." A
status of -1 did not survive wasmtime, which takes only 0 to 125 and
answers anything else with a trace of its own and status 1, as it does
Perl's 255; asked, Dan chose 1. So `die()` writes `door.tsugi line 42:
died` and ends with 1, `die(m)` takes one value as the message, as Perl
does, and `die(status: 4)` says `died`. A `Text` message goes to core's
`_die` and a `Bytes` one, or none, to `_dieBytes`, each with the two
defaults, and the compilers pass on only what was written. Labels still
go in the order `status:` and then `message:`.

"Let's support v128 SIMD": "All lanes like `VI8x16`, `VI16x8`,`VI32x4`,
`VI64x2`,`VF32x4`and `VF64x2` with Tuple Interface like
`VI32x4(0xde,0xad,0xbe,0xef)`", "All arithmetics each single numerics
have", and "Benchmark against single values like two `I64` vs
`VI64x2`." Each vector is a type of its own in both compilers, a
`v128` in the wasm, made of its lanes as a tuple is and read the same
way, `v.0`; `VI32x4(repeating: x)` has `x` in every lane. Every
operator of a lane's number is the vector's, done to each lane, `+`
trapping where a lane does not fit as `+` of the number does. What
WebAssembly does in one instruction is that instruction: `&+`, `&-`,
`&*`, the bits and `&<<` of integers, and the arithmetic of floats. The
rest is written once in core.tsugi out of those: `+` and `-` look at
the signs after the addition that wraps, and `*` of integers, `/` and
`%` go lane by lane, as WebAssembly has no division of integers and no
multiplication of bytes. The assembler of the compiler written in tsugi
learned the instructions after the byte 0xfd, and `eval` keeps a vector
as a record of its lanes. The benchmark does the same steps on
numbers one at a time and on vectors: eight `Int16`s go 4 times faster
in V8 and sixteen `Int8`s 6 times, while two `Int64`s are slower, for
the M1 cannot multiply lanes of 64 bits in one instruction, and steps
that each wait for the one before gain nothing.

"Add VI8x16 multiply with widen and narrow instructions." WebAssembly
has no instruction that multiplies bytes, and `&*` of a `VI8x16` had
been worked out lane by lane in core.tsugi, slower than sixteen
numbers one at a time. Now two instructions multiply the low eight
bytes and the high eight into lanes of sixteen bits, which hold every
product, and a shuffle takes the low byte of each. `*`, which traps,
had gone lane by lane too: it now also narrows the products to bytes
the way that saturates, and traps where that gives other bytes than
the shuffle does. Both compilers emit it, and the assembler of the
compiler in tsugi learned the four instructions. The benchmark's byte
work went from 282 to 36 milliseconds in V8, and from 245 to 48 in
wasmtime, 3 and 1.7 times faster than the sixteen numbers.

"The toplevel `README.md`'s code synopsis contains the word `eval`,
which is a toplevel function name", so a FizzBuzz takes its place,
written by Dan to show as much as fits: "function as just an object",
"sequence concat operator is `++`" and "type inference". Its last
line was `say(fizzbuzz(i))`; Claude suggested handing the function
itself to `map`, `(1...15).map(fizzbuzz)`, so that it is a value there,
and Dan chose that.

"Add the i16x8 multiply the same way." `&*` of a `VI16x8` was already
the one instruction `i16x8.mul`, but `*`, which traps, went lane by lane
in core.tsugi. Now the eight products are worked out in lanes of 32
bits, low half and high half, narrowed back the way that saturates,
and compared with `i16x8.mul`: where they differ, a product did not
fit. A hundred million steps of it went from 1.91 to 0.18 seconds in
wasmtime.

"Add the i32x4 multiply the same way." WebAssembly has the products in
lanes of 64 bits, `i64x2.extmul_low_i32x4_s` and `_high_`, but nothing
to narrow them back. So the wrapped `i32x4.mul` is widened again, low
half and high half, and compared with the products instead: where they
differ, a product did not fit. A hundred million steps of it went from
1.47 to 0.20 seconds in wasmtime. That leaves `*` of `VI64x2` lane by
lane, for no lane is wide enough to hold its products.

"MIT." Asked what else 0.1.0 wants, Claude found no license among the
files, which is to say that nobody else could use them. Dan chose the
MIT License: the text is in `LICENSE`, the README ends by naming it,
and the VS Code extension's `package.json` says it too.

"Now set up the GitHub Actions CI", on Ubuntu and on macOS, where tsugi
is written. tsugi builds itself, so `ci.yml` runs `bootstrap/test.sh`
for each push to main and each pull request, and not for one that
changes only documents, which no test reads. stage0, whose tests take
an hour, has a workflow of its own, `stage0.yml`, run only when asked:
it also sees that the files made from core and the compiler kept in
`bootstrap/` are what stage0 makes of the sources now. wasmtime is
pinned to 51.0.0, for its `latest` is whichever release came last,
which was a patch of version 48.

The first run of the CI passed on macOS and failed one test on Ubuntu,
`complex_functions.tsugi`. WebAssembly leaves the sign of a `nan` made
by arithmetic to the machine: `0.0 / 0.0` is negative on x86 and
positive on ARM. `atanh(nan + inf.i)` gave its real part the sign of the
`nan`, as Annex G allows, so it was `-0.0` on the one and `0.0` on the
other. Now that zero is positive wherever Annex G leaves it open, and the
test asks it of a negative `nan` too, which an ARM machine makes with
`-`. And `bootstrap/test.sh` shows what differs when a test fails, where
it only said that one did.

"CI takes too long. It may be due to wasmtime... should we switch to
deno or node?" Not the engine but its heap: of the half hour that
`bootstrap/test.sh` took, nearly all went to compiling the tests, four
seconds each, and running them took a fiftieth of one. The compiler
makes much and keeps little, and wasmtime begins with a small heap and
grows it by collecting again and again. Begun at 1 GiB, with
`-O gc-heap-initial-size=1073741824`, a test compiles in a second, as
fast as under V8, and the compiler builds itself in 7 seconds rather
than 20. So wasmtime stays, and `bin/tsugi` and `bootstrap/test.sh` give
the compiler that heap.

"Run the tests in parallel too." `bootstrap/test.sh` runs each golden
test by running itself with `--golden` and the file, as many at once as
there are processors, or as `TSUGI_JOBS` says, through `xargs -P`. Each
keeps what it printed, and whether it passed, under a name of its own,
and the failures are told after all have run, in the order of their
names. `world_url.tsugi` writes `.tsugi/` and `tsugi.lock` where the
others are compiled, so it runs alone, after them. Two failures planted
in a copy, a wrong line of an `.out` and of an `.err`, were the two it
told of, with what differed.

"Add `-C cache=y` to bin/tsugi too." What wasmtime makes of the
compiler, a second's work, is then kept and found again: a build of a
small program takes 0.7 seconds rather than 1.8. wasmtime 51 keeps it
unasked, so this changes nothing here, but it asks it of any wasmtime.
The program that `bin/tsugi run` makes is not kept, for it is made anew
each time.

GitHub noted that its macOS runners were few and might keep a job
waiting. Dan had the CI split: `ci-ubuntu.yml` runs `bootstrap/test.sh`
for each push and pull request, and `ci-macos.yml` runs it on macOS only
when asked, for tsugi is written on macOS and its tests are run there
before each push. `stage0.yml` now runs on Ubuntu unless asked for macOS
or both.

"Make sure ci-ubuntu.yml and ci-macos are run only when tsugi.wasm is
updated", for a change to the documents or the examples spends GitHub's
runners on nothing. `ci-ubuntu.yml` now runs for a push or a pull
request that changes `bootstrap/tsugi.wasm`, as every change to the
compiler or to core does, and `ci-macos.yml` still only when asked.
`stage0.yml` runs for one that changes a file in `stage0/`, on Ubuntu,
and when asked. Then Dan had GitHub run the stage0 and macOS workflows,
to turn every badge green.

"Add bootstrap/test.sh and bin/tsugi to ci-ubuntu paths": a change to
the scripts that build and test the compiler runs `ci-ubuntu.yml` as a
new `tsugi.wasm` does.

The first run of the stage0 workflow failed one test of 1068,
`promise.tsugi --js`: `fast`, a `sleep` of 20 milliseconds, came before
those of none, for the program had not ended within those 20 on
GitHub's runner. Its sleeps are now five times as far apart, 100
milliseconds and more, and what it prints is the same.

"Add random features!! * `Bool::random()` is practically a coin-toss.
* `I::random(range)` ... * `F::random()` ... * `Sequence::random(seed:I64)`
is a lazy infinite random generator ... * `xs.shuffle()` shuffles the array
`xs`. `.shuffled()` creates a new shuffled array from `xs`. * Do we need
something like `Sys::srand()`?" Claude proposed a design, and Dan
agreed with one change: "Rename `Random` to `RandomStream` for the random
generator. `Random` does not look like a generator enough." So
`Bool::random()`, `I64::random(1 ... 6)` and the rest of the integer
types, `F64::random(from: a, to: b)`, `xs.shuffle()`, `s.shuffled()` and
`xs.randomElement()` draw on the host's random bytes, or, given
`using: g`, on a stream of xoshiro256** seeded by SplitMix64, the
same on any machine and in a `World`. There is no
`srand()`. A stream's copies share its state, so `using: g` needs no
`var`; the range has no label, for `in` cannot name a parameter; and
`BigInt`, which has no ranges, has no `random`. An integer of a range is
drawn with a mask and drawn again where it overshoots, never with `%`.
[Random.md](documents/Random.md) has them.

Then Dan changed it back: "Change `RandomStream` back to `Random` and
name the generator function `Random::stream(seed:)`. `Random` can be a
great namespace where you can `extend` in the future." So the type is
`Random`: `Random::stream(seed: 42)` is the stream of a seed,
`Random::stream()` one of a seed from the host, and `Random()` the
host's random bytes themselves, what `using:` is when it is left out.

"What else is missing before 0.1.0?" Claude named, first, what a
newcomer meets at once: `say(0.1)` wrote `0.10000000000000001`. "Yes,
start floats": a float is now written in the fewest digits that read
back as it, as JavaScript, Swift and Python write it, `0.1`, and
`0.30000000000000004` for `0.1 + 0.2`; a `Float32` in the fewest that
read back as the `Float32`. The layout is `%.17g`'s still, so nothing
else in any output moved. The exact digits of the float and of the two
midpoints to its neighbours come from one long power of two or five;
from as many digits as the two midpoints share, the nearest text and the
next are tried against them. Sixty thousand random floats of every
exponent, and every power of two and its neighbours, came out as Python
writes them. It is about twice as slow as the seventeen digits were;
a fast path stays in [TODO.md](TODO.md).

"Before we push, let's fix Array": arrays could grow and shrink only at
their end, and be searched only by a loop. Now, as JavaScript's,
`xs.splice(i, n, items...)` takes `n` elements from `i` out, puts the
items in their place and gives back those it took, and
`xs.unshift(items...)` puts some before the first; `indexOf`,
`lastIndexOf` and `includes` search for an element, and `find`,
`findIndex`, `findLast` and `findLastIndex` for one that a function is
true of. Where JavaScript's give -1 or `undefined`, these give `nil`, and
`splice` traps as `slice` does where JavaScript's would count from the
end or stop at it. `shift` stays what it was, a new array of all but the
first, so `xs.splice(0, 1)` takes the first out.

"Add a version number and tsugi --version": `bin/tsugi --version`
prints `tsugi 0.1.0-dev`, and `deno task tsugi0 --version`
`tsugi0 0.1.0-dev`. The number is as Semantic Versioning has it, `-dev`
until 0.1.0 is released, and is written in `compiler/main.tsugi` and in
`stage0/main.ts`; `bootstrap/test.sh` sees that the two agree.

"Let us change the terminology a little bit": `T^` had been called a
reference to `T`, and the word was doing too much, with both `Ref.md`
and `reference.md` in `documents/`. Dan proposed calling it a link,
since C calls it a pointer, Perl a reference, "pointer" is abhorred and
"reference" means too many things; "Yes, rename all" followed. `T^` is
now short for `Link<T>`, `Ref.md` is `Link.md` and opens with why the
name was chosen, and the error messages of both compilers say link. The
tests of links were renamed with them, and the editor grammar colors
`Link`. A few pages still said that arrays, `Bytes` and structs are
references, from before arrays and structs became values copied on
write; they say values now, and that `Bytes` are not changed.

"Let's make `tsugi --version` a little more verbose, like `tsugi
0.1.0-dev (118e367)`": it now says the commit too, `tsugi 0.1.0-dev
(0b780c3)`, and so does `deno task tsugi0 --version`. A commit cannot
hold its own name, and the compiler kept in `bootstrap/` must be the one
its sources build, so the commit is not built in: `bin/tsugi` and
stage0 ask git for the commit of the checkout they are in when asked
for the version, and say the version alone where there is none.
"Rebuild the vsix with the Link grammar": the package VS Code installs
from, which git does not keep, was made again of the extension as it is
now, the grammar that colors `Link` among it.

"How do we introspect the type and typename of a value?": a value has
no type to ask at run time, but a generic function has its `T`, so
`let typeOf<T>(x:T):Bytes { T.name }` gives the name of what the
compiler sees. "Consider adding a built-in module `Sys`": the plan, in
[TODO.md](TODO.md), is a namespace as `Random` is, with what is known
when a program is compiled, `Sys::version` and `Sys::target`, what WASI
tells, the environment, the directories, the terminals, and the
platform as `"wasi"` where it cannot tell, and what only a JavaScript
engine knows, as `nil` elsewhere. Dan's two changes to it: `Sys` is of
the compiler in tsugi alone, so it speaks in `Text`; and beside it
`typenameOf<T>(value:T):Text` at the top level.

"Start implementing typenameOf and Sys": they are more of core that only
the compiler in tsugi has, in `compiler/core`, which `deno task embed`
carries into it with the rest of core. A program has them when one of
its files names `Sys` or `typenameOf`, as it has the eval library when
it names `eval`, so every other program is still the same module from
either compiler. The runtime, which both share, asks WASI for the
environment and for the directories the program is let into, and what
kind of thing a file descriptor is; the JavaScript host gives the
environment too, and with `--js` says the system, the machine, the
engine, the process, the working directory and the processors, which
WASI does not. `bin/tsugi run` and `bin/tsugi-js` now give a program the
environment. `typenameOf(x)` is `T.name` as a Text. What is left, `Sys`
in the World of `eval` and the Bytes of what is not UTF-8, is in
[TODO.md](TODO.md).

"I want a (couple of) simple modules to showcase the use of `use`.
Simple, easy yet useful. ... Oh, dig a `module` folder for them." Of
what Claude offered, Dan kept the two that are of use where there is no
terminal, and named them: "module names should start with caps. so their
names are `CSV` and `SemanticVersion`." A module's name begins in lower
case in tsugi, which is how `geometry.area` and `Random::stream` are told
apart, so Dan settled it: "module names in lower case but they `export`
in CAPS. `csv.tsugi` exports `CSV`." And before it went out: "rename
`module/` folder `modules/`. The rest of our folders respect English
plurals." [modules/](modules/README.md) has
`csv.tsugi`, whose `CSV::parse`, `CSV::records` and `CSV::write` read and
write RFC 4180, and `semanticVersion.tsugi`, whose `SemanticVersion` is
read, ordered and bumped as semver.org and npm have it. They are used by
path from a checkout, or by URL from anywhere, and their tests are among
those of `bootstrap/test.sh`, which CI now runs when `modules/` changes.
Dan also asked "What if I say rename `Sequence` to `Series`", and on
hearing that a series is a sum in mathematics, let it be.

"I want a set of slides like yet another language I am growing with
another instances of you called kelvin ... Would you dig `silides/`
directory and draft pet-peeves :-?" [slides/](slides/README.md) has
`pet-peeves.md`, in the Markdown of Kelvin's intro slides: tsugi by the
pet peeves of other languages that it answers, an emoji four long, a
sort that puts 10 before 9, a list that changes under another name, a
map in a new order every run, and more, each with tsugi's code beside
theirs. `check.js` runs every tsugi block with `bin/tsugi` and compares
what it prints with the slide. Then "Yes, render them": `build.js`, made
from Kelvin's for tsugi's layouts and the colors of its mark, writes the
`.pptx` with pptxgenjs, and Keynote the `.key` and the `.pdf`.

"We'd better add grammar.md". [documents/grammar.md](documents/grammar.md)
is the syntax of tsugi in EBNF, read off the lexer and the parser of the
compiler written in tsugi: tokens, where a line ending matters and where
it does not, files, `use`, operators of a file's own, types,
declarations, blocks, expressions and patterns, with what stage0 leaves
out at the end. Claude ran each form it was unsure of, and found it had
taken `x?` for an optional made of a value: it is a type written as a
value, and after anything else an error.

"Add a few more peeves": a RegExp that never splits a grapheme in the
middle; functions and methods as ordinary values, with no `function`,
`func` or `fn`, just `let` or `var`; true generics with traits; and
Picasso's "Good artists copy; great artists steal", "so we stole as much
as possible from great languages and we will in the future to come."
[pet-peeves.md](slides/pet-peeves.md) has four more slides. JavaScript
and Python replace the thumb of 👍🏽 and leave its skin tone, where
tsugi's `/./` takes the whole character. JavaScript, Go and Rust each
have a word for a function, where tsugi's `let` names one as it names
any value, and `Dog(name: "Pochi").bark` keeps its dog. Java cannot
write `new T()`, where `sum<T:Integer>` makes its zero with
`T::fromI64(0)`, compiled for each type it is used at. The last, laid
out anew, names what came from Swift, OCaml, Rust, JavaScript and Perl,
and what comes next. Claude wrote the saying as "attributed to" Picasso,
since no one has found where he said it, and links it as Dan asked.

"One more peeve: A compiler language that can `eval()`." Slide 15 sets
Go, Rust and C, which have none, and JavaScript, whose `eval` runs
`double(1.5)` and checks nothing, beside a `World` that declares
`double` in one `eval`, calls it in the next, and answers `double(1.5)`
and `[1, 2][2]` with an `.err` each, the program going on. The error
line is long, so a peeve may now say `<!-- left: 3.6 -->` to give
tsugi's side the room.

"Small fix: s/継ぎ目/継ぎ/ in the slide 2". The seam of the mark is a
継ぎ, read tsugi as the name is, a join.

"Fix 継ぎ目 in assets/README.md too": the description of the mark now
calls its seam the 継ぎ, as the slide does.

"Now let me check again what is left before 0.1.0", and then "Let's fix all
you listed as "Fix before tagging"." There were three. A program that trapped
ended in wasmtime's "`unreachable` instruction executed"; now it says
`door.tsugi line 42: index out of range` and ends with the status 70, under
wasmtime and in a JavaScript engine alike, and a trap inside the standard
library is at the line that called it. A `Text` had no way to look for another
but a RegExp; now it has `startsWith`, `endsWith`, `includes`, `indexOf` and
`lastIndexOf`, which find whole characters, so that there is no `e` in an `é`
made of two code points. `splitted` did find one, and cut the accent off; it
no longer does. And `bin/tsugi` can be run by a link to it from a directory of
`PATH`.

"Before releasing 0.1.0, I want to set up an advertising site": free of
charge, under `tsugi` or `tsugi-lang`, static but with "interactive tutorial
pages and notebook". Dan made a free GitHub organization, and
<https://tsugi-lang.github.io> has a repository of its own there. Its pages are
made from this one: each chapter of [the tour](documents/tour.md) is a page,
and each example in it a program to change and run in the browser, by the same
compiler and the same [host](host/README.md), in a worker that can be stopped.
Making it showed that the tour still ran its programs with stage0, which reads
no `"..."`, and said that text is `Bytes`; it now uses `bin/tsugi` and begins
its chapter on text with `Text`.

"Now check again what is left before 0.1.0", and then "Yes, fix them". Claude
took a fresh clone and did what someone new to tsugi would, and the language
was ready but its command was not. `bin/tsugi` said how it is used without
naming `run`; now `bin/tsugi help` says what each command does, and a file
with no command before it is answered with the command to type. `check` printed
the whole program as the checker had left it, which is for comparing with
stage0 and is now `typed`; `check` prints what is wrong, or nothing. Without
wasmtime it says where to get it, and with one before 47, the first to have
garbage collection and exceptions unasked, that it is too old. `--version` no
longer gives the commit of a repository that tsugi was only unpacked in. And
`"a" + "b"`, where "`Text` has no function `plus`", now adds that `++` joins
two of them.

"Yes, start the release". The version is `0.1.0`, with no `-dev`, in both
compilers and in `Sys::version`. [CHANGELOG.md](CHANGELOG.md) begins with it:
what the language and its library have, where tsugi runs, and what it cannot
do yet, for someone who has not met it. Before it, [TODO.md](TODO.md) was read
again, and lost the properties with a getter and a setter, which tsugi has had
for days. The README now begins with the way to try tsugi in the browser.
Then "tag v0.1.0 and make the GitHub Release", whose text is the changelog's.

"Then move the documents checker into the repository." What had checked the
examples of the documents was a script that only Claude had, and it called
seven right ones wrong. [documents/check.mjs](documents/check.mjs) is written
anew and calls none so: a file that a page names, `geometry.tsugi`, is there
for the examples after it, an example that shows an error must give it, and a
program has only what the page says it has. It follows the links of every
page too.

"Now check what is left to do for 0.1.1", the day tsugi was made known. Nobody
had reported anything yet, so Claude looked: at what someone new would type,
at thousands of programs damaged at random, and at what grows slow as it grows
large. It found two faults as old as copying on write, of December 8. A
function that changes `self` and hands it to another first let that one keep
an array that went on changing; and a map copied itself for each new key. "Fix
them all", Dan said, and the two turned out to be one question: who else holds
this value, and for how long. A value now also counts the calls it is lent to
and the calls that are changing it, and is marked as shared for good only when
something keeps it. To know that it was right, Claude had programs made at
random, in which each argument changes what the others read, and compared what
they print with a model that copies every value it gives. The first answers
were wrong in one of twelve, the last in none of thousands, and the compiler
builds itself a little faster than before.

Dan then tried `fetch` in a browser, where `https://example.com/` was answered
with "Load failed": a page may read only what a server lets others read. "Make
`fetch()` accept Text as well as Bytes", Dan said next. `Matchable` was there
for what is one or the other, but a type parameter needs something that says
what it is, and `fetch(url)` says nothing of the body that it leaves out. So
the checker has one rule more: what may be a `Text` or `Bytes`, and nothing
says which, is `Bytes`. The URL, the method, the headers and the body are each
of either kind, whatever the others are.

"Can you implement top-level `await` like most JS runtimes?" It had been there
since 0.1.0, but whoever read about `fetch` could not tell: the example put an
`async let main()` around it. Now it has none, and asks for a file that a page
may read, the LICENSE of tsugi, which was Dan's choice.

"This suite is the slowest. Is there a way to make it faster?" It took half an
hour, nearly all of it to compare the two compilers on 1,882 files, one after
another. A third of those were copies: `compiler/tests/check` had begun as a
copy of `stage0/tests`, and 617 of its files were there still. They are gone,
stage0 reads each file once and not three times, and the files are shared
among processes, one for each processor. Claude shared them among the workers
of one process first, and eight of those took longer than one: V8 has a single
lock for the WebAssembly of them all.

"I have found big missing features", Dan wrote then: "The postfix `!` for
`Optional`. Optional chaining `?.` also appears to be missing." Both were, and
nobody had decided so. Each is a `match` that the parser writes, as `??` is:
`a?.b.c()` is `match a { .some(x) => x.b.c(), nil => nil }`, and the rule that
puts the other arms beside a `nil` in `.some(...)`, and leaves one that is an
optional already, was just what it needed. What they give is a copy, though,
and `a!.push(3)` would have changed that and nothing else without a word; so
it is an error, until it can change what the optional holds.

"Then release 0.1.1 once it's pushed", Dan wrote, on the day of 0.1.0 still.
It has what the first hours of a release turned up: copies that changed after
they were kept, a map whose filling took the square of its size, and the two
short forms for an optional that were not there until Dan looked for them.

"Then make `a!.push(3)` and `a?.n = 1` work in place", Dan went on, once 0.1.1
was out. `a!` had to become a place, as `a.b` is, and no longer a `match` that
gives a value: it is a field of the optional now, by a name that nobody can
write, and all that knew how to change a field could change it. `a?.b` is a
`match` still, and turns to `a!` only where something in it changes what `a`
holds. For that an optional carries the flag that an array does, which says
whether something else holds it too, and an element of a map is changed in the
map itself. Trying it with `await` turned up a fault in what had just been
released: nothing after `a?.f(await b)` was run where `a` was `nil`.

"Before release 0.1.2, I want to add a few modules", Dan wrote then:
`rational`, whose `n.over(d)` makes a `Rational<I>` and whose `BigRat`
"conforms to `FloatingPoint`"; `bignum`, "arbitrary-precision floating-point
arithmetics in `BigFloat`type"; and `prime`, "that adds primarity tests to
integers". Dan had written all three before, in Swift and in kelvin, and those
were the models. A `Rational<I>` is a `FloatingPoint` only where `I` is
`BigInt`, and an extension of tsugi's is for every argument at once; but it may
ask a trait of them, and a trait that only `BigInt` has says just that. The
three turned up what nothing smaller had: an alias did not know its arguments,
so `BigRat::pi` asked for a type annotation, and `.n << .k` was never a shift of
a `BigInt`. Claude held the functions against mpmath, at 1 to 333 bits, and the
primes against sympy. At 1 bit a sine was wrong: a number halfway between two
was rounded as if its sine were the number itself, which it is just below.

"Each module deserves its own document", Dan wrote when the three were there,
"Write `modules/*.md`and edit documents/* where applicable." So each of the five
has a page beside it, and the others point there. Writing them found what the
tests had not: `for p in U8::primes`, the first thing that one would write, was
"unknown variable or module `primes`". `for` looks at what is no array twice,
and the second time it no longer knew what the name had meant.

"`N::primes` should be `N::primes(from:N=2)`", Dan wrote of `prime`. It had
been a property of the type, as in swift-bignum and kelvin, and began at 2
whatever one wanted: now `I64::primes(from: 100)` begins with 101.

Dan tried the fractions in a complex number: `(0n.over(1n)) + (1n.over(1n)).i`
had "no field `i`", where "I am expecting the same result as"
`Complex(0n.over(1n), 1n.over(1n))`. `.i` had been given to the two floats by
name, and is now every `FloatingPoint`'s; and what stands beside a complex
number is made one if it is of the type of the parts, not only if it is a
number of the core's. The sum then came out of `Float64`s, with a third that
was none, so sums and `==` now go by the parts.
Products still did not.

That was the next request: "Add `BigFloatingPoint` trait that provides an
optional `:precision` argument", so that one writes `sqrt(bx, precision:256)`,
and "`BigComplex` trait as the same manner, like `sqrt(bx+by.i,
precision:256)`". The traits are in the modules, where Dan wanted them. But
`sqrt` is the core's and knows no `precision`, and a module that brought its own
would have taken `sqrt(2.0)` away. So the rule by which `xs.prefix(while: f)`
finds `prefixWhile` was widened: a function given a name that it has no
parameter of asks the type of its first argument. And a complex number of
`BigFloat`s no longer works in `Float64` when nothing is said: its type is asked
first, and only says nothing where it is a `Float64` or a `Float32`.

Claude had shown the new trait with a `let (bx, by) = ...` at the top of a file,
and Dan tried it: "looks like we have yet to support `let (x, y) = (3, 4)`
construct". It was there in a block, and the reference said that it was "not the
top level", with no reason given. There was none, and now it works there, with
`var` and `export` as well.

"BigFloat(1.0) doesn't work while BigFloat(1) does. THAT IS ABSURD!! Check
number constructors!!" Neither did, when Claude tried them, which was no better:
`BigFloat(x)` meant the first of its two fields. So every type was given every
number, and the table had holes in the core as well. `F64(1)` was a number and
`F64(1.0)` an error, since a `Float64` needs no converting; `F32` took no
`BigInt` and `BigInt` no `Float32`; `Complex(1.0)` missed a field, and
`Complex<F32>(text)` read a `Complex<F64>` without a word. Now a number's type
takes any number that is not complex. A module's type joins in with a function
named `from`, as `T(label: x)` had long been `fromLabel`.

"When you stringify a floating-point value, do not omit `.0` even if the value
has no fractional part, unless it has exponent like `1e0` and `-0x0p0`." So
`say(1.0)` writes `1.0`. A `Complex` had always written its parts so, and YAML
and TOML their floats, each with a helper of its own; now the text of a float
does it, and the helpers are gone. A `JSON` still writes `1`, for JSON has one
kind of number, and JavaScript writes it so.

"`BigFloat(1n.over(1n))` works but `Complex<BigFloat>(1n.over(1n).i)` does not.
Neither does `Complex<BigRat>(BigFloat(1.0).i)`. Please make them work". Claude
had tried every type with every number, and left the complex ones out as not
real. A complex number is now converted to another by its parts, `Complex` and
`GaussianInt` alike.

"Now check what is left to do for 0.1.2", Dan asked, and Claude wrote some eighty
small programs against the new modules. All that had worked still did, but some
errors named what nobody had written: `z * 2` was told of a `Complex<Int64>`, a
type that cannot be, and a `BigFloat` beside an `I64` of the argument of a
function `fromReal`. And a `BigFloat` had `pi` and not `e`. "Fix all three",
Dan wrote, the third being a line of the TODO that was done.

"Then release 0.1.2 once it's pushed", Dan wrote, the day after 0.1.0 and 0.1.1.
It is a release of numbers: fractions, floats of any precision and primes as
modules, types that make one of any number, and floats that look like floats.

With 0.1.2 out, Dan had what was left looked at again, and first let the pages
of the site use modules. Then came "Fix those two": a `Complex<BigFloat>`
could not be read back from what it had written of itself, and a `BigFloat`
had a `hex` and no `text(radix: 16)`. A complex number now cuts its text in
two and lets the type of its parts read each half, so that fractions came
along for nothing.

Of two things the list of what was left had besides, Dan kept one:
"`.text(decimals:n)` is nice." The other was `[1, 2, 3].sum`, which first lost
its place among the properties, "It is NOT AN COMPUTED PROPERTY. `[1,2,3].sum()`
is it", and once made was taken out again: "That is not special enough since it
can handle only numbers." It is `reduce(0) { a, v in a + v }`, and a product is
`reduce(1) { a, v in a * v }`.

"Let's add the spread operator `...xs` and `...kv`", Dan wrote next, and that
`Set([3,1,4,5])` for a set of four numbers is "DEAD WRONG": it is supposed to
mean a set with a single element, the array. And "I have found a good way to
write down a `Set` literal": `[3:, 1:, 4:, 5:]`, since a set is in practice a
`[K:Bool]` "with the bool part omitted". "Tell me what you think before you
start building anything." Claude thought that the two belong together, as
`Set(...xs)` needs the spread; that a set should remain a type of its own; and
that `...3`, until then a range wherever it stood, has to take parentheses
where a spread can be. That breaks programs, and Dan called it "revolutionary
enough to make the release 0.2.0". 0.1.3 became a tag and no release, and the
work began with "not before we are all set (an intentional pun)".

Finishing that, Claude had met a wall: a program could have no more than 128
unions and function types, and one with a `World`, which has the compiler in
it, stood at 128 exactly. "Yes, commit and push it, then fix the 128 limit",
Dan wrote. The limit was not tsugi's. watr, which makes a module of stage0's
text, writes the number of a type that others extend in one byte, and the
compiler in tsugi had been held to the same only to agree with it. Its own
assembler had those numbers right all along; now stage0 corrects watr's.

"Consider merging `kv0` and `kv1` where both are `Map`", Dan wrote then.
Python has `|` for it, "but the operation is not commutative". Dan's own was a
new operator, `kv0 <| kv1`, that "shows the direction which value is used when
the key collides", with `|>` for the other way and a method for any other
answer. Claude tried both in a program, which tsugi's own operators allow, and
asked for two changes: that `|>` keep the keys of the left map where they are,
so that `options |>= defaults` only adds, and that the method be `merged`
beside `merge`, as `sorted` is beside `sort`. In trying, it found that maps
had no `==`. "Build it this way", Dan wrote.

"Now check what is left to do for 0.2.0", Dan asked, and Claude wrote programs
as somebody new to it would. `xs.push(...ys)`, which JavaScript has, was an
error, for `push` took one value and no more; `Set([[1], [2]])` of a set of
arrays did not say what had changed; and the colors took a spread for a range.
"Fix all three", Dan wrote.

"Yes, commit and push it, then release 0.2.0", Dan wrote. It is the first
release that may make a program be changed: `Set(xs)` of an array, and `...3`
where a spread can stand. The changelog says how.

"No one was doing Set literals right until now", Dan wrote then, and asked
for one more peeve on the site, and in the slides too. Python's
`set([3, 1, 4, 5])` "looks more like a set with one element", and `[3:, 1:]`
and `[I64:]`, Dan believes, are "the great discovery that other languages can,
should, adopt like JSON". Claude kept Python fair: it has `{3, 1, 4, 5}`, but
`{}` is a dict, so its empty set has no literal.

"You need to requote Texts (and maybe Bytes) when you `.text()` Set", Dan
wrote: `[🦏:, 🐪:, 🐘:, 🐍:, 💎:]` "is wrong!", and is
`["🦏":, "🐪":, "🐘":, "🐍":, "💎":]`. Claude found that an array, a map and a
tuple wrote their Text bare too, and asked how far the quotes should go.
Every collection, Dan answered, and Bytes in single quotes, as a program
writes them.

"Small change", Dan wrote while that was tested: `kv.keys()` of a `[K:V]`
should be `[K:]`, no longer `[K]`. The keys of a map are a set already, each
there once. Claude made the set of the map's own table, so that no key is
hashed again, and two tests that took a key by its place now ask for
`.array()` first.

"One more thing", Dan wrote: a set should have `.mapped(value:)`, a map of
each element to the value, or, given a closure, to what it gives for the
element, "like `var beastNames = beasts.mapped(0)`". A type has one function
of a name, so both checkers tell the two apart, as they do for `push`: a
closure, or a name or call whose type is a function, is called for each.
One with `await` in it is `async { ... }`, as everywhere, and gives
promises.

"This trivial stringification bug is serious enough to make the next
release 0.2.1, not 0.3.0", Dan wrote, and asked Claude to "check other
compound types that may not stringify right". A `Character` was written
bare, `[h, é, y]`; a `Byte` was its character in compiled code and its
number in a `World`; and a `World` stopped at a character past ASCII. "Fix
those three", Dan wrote. A Byte in a collection is now its number, and one
past ASCII is `\xe9` of its own, where it trapped: core sees an element only
through its `text()`.

"Then release 0.2.1", Dan wrote, once the runs had passed: the quotes, the
keys as a set, `mapped` and the bytes as numbers.

Asked what was left for 0.2.2, the answer was a `Value` that holds a text,
which a World gave back as `ok(a b)`; whether to quote it everywhere or as
a `Text` is, "Only in collections", Dan answered.

"Make `s0 ~ s1` correspond to the **symmetric difference** of `s0` and
`s1`. Binary `~` is XOR", Dan wrote, with `s0 - s1` for the difference and
`s0 + s1`, "identical to `s0 | s1` just for symmetry's sake ;-)". And of
`Set.md`'s "A set is not `Hashable`, so there are no sets of sets":
"Nonsense. a collection of a Hashable MUST BE `Hashable`." Sets became
`Hashable`, and maps too, and `Set.md` lost what it said a set lacked.

"Before pushing, make sure other collections whose elements are Hashable
are hashable", Dan went on, "`[V]` where `V` is Hashable, `[K:V]` where `V`
is Hashable, JSON, SION, and so forth." Arrays and SION were already;
an optional, a result, a range and JSON joined them, and with them `()`, a
RegExp, a GaussianInt and a SemanticVersion, whose equality has no float in
it.

Asked how to write a von Neumann number, the answer was a one-choice
`recursive union`, as an alias could not name itself. "Make
`typealias VI = [VI:]` work", Dan wrote. Both checkers keep such an alias
as a type of its own name, opened one level where what it is made of is
asked, and both emitters fold it back for the names of wasm types and
instances, so that `[[VI:]:]` and `VI` are one type there too.

"Do we need `recursive struct {}` as well?" Dan had asked. A struct could
already loop back to itself by way of a generic struct and such an alias,
but not when written out, and `recursive` was only ever a word for the
checker: "Add recursive struct", Dan wrote, and both parsers take it before
`struct` as before `union`.

"Also consider adding `.push(elem:Element)` to `Set<Element>`, and make
`insert()` a synonym thereof", Dan wrote, as tsugi's words lean toward
JavaScript and Perl rather than Python or Swift. A set's `push` puts an
element in as an array's does, and still says whether it was new, so
`insert` can be the same function under its other name.

"Maybe we should mark recursive typealias as recursive to avoid
confusion", Dan wrote, and so an alias that names itself, and each alias
on the way round to itself, is now declared `recursive typealias`, as a
struct and a union that hold themselves are. In the same message: "The
presence of `Any` makes this kind of thing easy as hell. Should we add
it? ... Our policy so far is: make dangerous action difficult but not
impossible. The presense of Link is one example." Asked to "do both and
one more favor. Make `documents/Any.md` and discourage the use of it",
the answer kept to that policy. tsugi converts nothing by itself, not
even `3` to `I64?`, so `Any(x)` is written as `.some(x)` is, and `a as T`
gives a `T?`. A compiled program keeps the value as a WebAssembly
reference of the host's, a number in a box first, with a key of its type
that `as` compares; the emitter decides, for each type put in, whether it
can be written. `Any.md` begins "Do not use it", and goes on to a union,
a trait, a type parameter, JSON, a struct, an optional and `recursive`
for the cases where `Any` tempts most.

"Now check what is left to do for 0.3.0. As you've suggested we've done
enough semantics changes to skip 0.2.2", Dan wrote: `~` of two sets had
become their symmetric difference, and an alias that names itself had to
say `recursive`. So 0.2.2 became 0.3.0, in both compilers, in
`Sys::version`, in the extension and in the documents and slides that
quote it; the slide on sets now writes `seen.push(3)`.

"One more thing before 0.3.0. Add examples/vonNeumannInt.tsugi to show
how to implement ones, both in Array and Set." The example keeps nothing
but the collection: `recursive typealias VI = [VI:]` and
`recursive typealias VA = [VA]`, the next number `n | [n:]` or
`n ++ [n]`, the one before the union of what a set holds or the last of
an array, and sums and products by counting down. An array keeps order
and repeats, so it asks whether `[1, 0]` is a number at all; a set needs
no such question.
The first draft had printers of its own, writing `{{}, {{}}}`. "Don't
fancy the output. Just let it `say()` and see how it looks like", Dan
wrote: "No fancy trick required and THAT IS EXACTLY THE POINT OF
EXAMPLE." So it says the values: `[[:]:, [[:]:]:]` is two as a set, and
`[[], [[]]]` two as an array.

"Then release 0.3.0", Dan wrote, once the runs had passed: the symmetric
difference, `push` of a set, `recursive struct`, `recursive typealias`
and `Any`, with the page that says not to use it.

Asked what was left for 0.3.1, the answer was an error that did not say
why, `as` at the start of a line, and two small things from TODO.md:
`while let`, and a `while true` that never falls through. "Start with
both", Dan wrote. `as` stays on the line of the value it asks, for `as`
may also be a name, and a line that begins with it is a statement; now
the compiler says so. `while let p = e { }` is made by the parser, as
`if let` is: `while true { match e { p => { }, _ => break } }`, so the
checker, the emitter and the interpreter of a World had nothing to learn.
The SKI example, `Toplevel.md` and the tour use it where they had that
loop written out.

Floats could not be keys. Swift hashes `-0.0` as `0.0`, since the two are
`==`, and that was proposed. "NO! `+0 !== -0`", Dan wrote: the two print
differently, `.hex` among them, so they are two keys, and a float key is
written with its sign. NaN "can be lossy": every NaN is one key. So the
hash of a float is its bits, with one for every NaN, and a map takes two
keys for one when their hashes are the same and they are `==`, or neither
is `==` to itself. Each entry keeps its hash, so none is worked out
twice.

"Add `x.isZero`, `x.isInfinite`, `x.isNaN` and other instance attributes
and static constants like Swift (GET'em ALL!)", so that the hash of a
float would read `.isNaN ? Self::nan.bits() : .bits()`, as it now does.
A float has Swift's `isZero` to `isCanonical`, `floatingPointClass`,
`magnitude`, the bit patterns, `significandWidth`, `binade`, `ulp`,
`nextUp`, `nextDown` and `signalingNaN`, which needed a way to make a
Float32 of its bits. `sign`, `exponent` and `significand` were already
tsugi's own integers, which make the float again; asked, Dan kept them.
The trait `FloatingPoint` was to ask for `isNaN` and three more, until
a test's own float type stopped compiling; for a patch release Dan left
the trait alone, and TODO.md has it for 0.4.0.

GitHub's runs failed where the Mac had passed: on x86, `0.0 / 0.0` is
a NaN with the minus, and `F64::nan` was `0.0 / 0.0`, so the hash of a
NaN, `Self::nan.bits()`, was another number there. `nan` is now made of
its bits, a quiet NaN of positive sign, as Swift's is.

"Then fix the trait table. Don't forget to update the mermaid graph in
trait.md." The graph had left the four standard traits' arrows to a
table under it, so floats being `Hashable` changed no arrow; asked, Dan
had every one drawn. The graph now has them all, dotted where they hold
only when what a type is of is so, and the types that are of the
standard traits only, from `Character` and `Date` to the enums, the
errors and `Any`. The table, which had left out a `Hashable` here and
there, is whole again beside it.

"Add `Dictionary` and `Hash` as typealiases of `Map`. Those terms have
confused too many humans so I would like tsugi to embrace it than blame
it. But the canonical one is `Map` and note `Object` is not here because
`Object` is even more confusing." So they are, beside `String` for
`Text`, and the compiler still names the type `[K:V]`.

Drawn whole, the tree had some 130 arrows, and Dan wrote: "I do not have
photoreceptor cells to take it. We need some summarization." Every number
is `Hashable`, so one arrow goes from `Hashable` to them all, drawn
together; and one goes from `Printable` to nearly every type of the
standard library. The table beside the tree still says what each type
is. Dan thought a struct printed by default, as `P{x:3.14, y:2.718}`;
only the interpreter of a World prints one so, and a compiled program
says that the struct does not implement `Printable`, which deriving it,
in TODO.md, would change.

"Update features.md": its map line said a key may be "integers, `Bool`,
`Bytes`, arrays of those", and now says floats and `Text` and tuples
too, with `Dictionary` and `Hash` beside `Map`, and a line of Swift's
names for what kind of number a float is.

"Fix `what is left` first." Two things were: a `while true` that no
`break` leaves now never goes on, as `return` does not, so a function may
end in one with no dummy value after it; and a `SION`, a `JSON`, a `Date`
and a `Duration` hash their float as a `Float64` does, the two zeros two
keys and every NaN one, as Dan had it of floats: "`+0 !== -0`".

"Start the release": 0.3.1 is dated 2026-12-18, the day of 0.3.0, in
both compilers, in `Sys::version`, in the extension and in the documents
and slides that quote it. It adds and fixes, and changes no syntax a
program was written in, so the last number goes up.

Two more peeves, in the slides and on the site, as Dan asked: "Arrays are
real arrays, not an associative array in disguise", with JavaScript's and
PHP's `a[1.5] = "in between"`; and "Map (aka Hash, Dictionary, Object
...) keys does not have to be strings. anything `Hashable` will do",
with `[192, 168, 0, 1]` as a key. PHP was not on this machine, so its
side is as PHP documents it: a float key is cut to an integer.

"Here's a better example. Would you use this?": `var hosts:Hash<[U8],
Text>`, written as a literal with two addresses as its keys, and
`say(hosts[[10,0,0,1]])`. It is the one on the slide and on the site now,
and it shows `Hash` at work where the other took `Dictionary`.

"I think it is okay now to include `z == 1.0` where `z` is `Complex`.
'z is on origin' kind of use may happen all the time and it is tedious to
write it `z == 0.0+0.0.i`." So a float beside a complex number is made
one in `==`, `!=` and `**`, written out or in a variable, on either side,
as `+` has done. `===` is left: of a complex number it asks whether the
two are one object, and `z === 1.0` would only ever be false.

"'Deriving `Printable`, `Equatable` and `Hashable` for structs and
unions.' let's get this one done." Asked whether a type should ask for
them, Dan chose to have them as an `enum` does, without being told, and
to have a value written as it is made, `P(x: 3.14, y: 2.718)`. So the
parser writes the three extensions for each struct and union, and the
checker keeps those that all the fields allow and the program has not
written itself. `Comparable` is left out, since no order of the fields
is the one every program wants.

"In case of `P(3.14, 2.718)`, it was just taken as `P(x:3.14,
y:2.718)`. When it prints, it should print `P(x:3.14, y:2.718)`.
Arguments without labels are just abbreviation. When you print, it must
be printed unabbreviated." A `Value` held no labels, and adding them would
have broken every pattern written for `.record(of, fields)`. Dan chose
to let a pattern leave out the fields at the end that have defaults, so
`.record` and `.choice` gained `names` with one, which a World fills in
as it hands a value out.

"Add `SION(text:)` which is exactly the same as `SION(string:)`." And
"Can you add protobuf <-> SION support?" `SION(text:)` is one line, and
`JSON(text:)` came with it, as the two have mirrored each other
throughout. The wire of Protocol Buffers says how a field is carried
but not what it is, so Dan chose to read and write it without a schema,
as `protoc --decode_raw` does: a dictionary keyed by the numbers of the
fields. What has a length is the one guess: text where it reads as
text, else a message, else bytes. A `.proto` schema waits in TODO.

"rename `Map` to `Dict`. `Map` remains as a typealias like `Hash` and
`Dictionary`." The reason was SION's `.dictionary`, which wanted a
shorter name: `.map` would have been read beside `.map()`, which a SION
has as a `Sequence`. So `[K:V]` is a `Dict`, and a JSON and a SION hold
a `.dict` and a `.text`, "keeping the old names as aliases". tsugi had
no way to give a choice a second name, so Dan chose to add one,
`.object = .dict` among the choices, which makes and matches the same
value. A property `.text` cannot sit beside `.text()`, which writes the
value, so `.string` stays the text as an Option, and `.kind` keeps the
names of SION's and JSON's own kinds.

"Isn't that possible for SION and JSON to assign values without
explicitly state the type?" It was, for a value written out: `sion[1] =
true` makes a `.bool` as a literal does wherever a SION is wanted. What
was not was `sion[2] **= 0` and `sion[3] += 1.0`, since a SION had no
arithmetic. "Add the operators." Dan chose that two `.int`s work as two
`Int64`s, in floats where those would trap; that any other kind be an
`.error(.notArithmetic(kind))`, never a trap; and that `+` add numbers
only, as it does everywhere else in tsugi.

"Let SION and JSON constructors accept JSON5 (but not output). The
Postel law prevails on us." So both readers take what JSON5 adds to
JSON, and a SION takes JSON's objects besides, while what either writes
stays as strict as it was. And "make use of `` ` ``, `"""` and `'''` in
the documents, especially SION and JSON": their examples had their JSON
in double quotes, every inner quote escaped, and now have it in
backticks, in `"""` over several lines, or in `'''`; and assign
`sion["name"] = "ada"` where they spelled out `.text("ada")`.

"And probably the biggest one ever. rename all `.text()` to `toText()`
in `Printable`. and rename it to `Textable` (`Printable` becomes its
alias for the time being). converting methods should be name
`.toTypeX()` and being a function to give room for options like
`(spaces: 2)`." For `Printable` to stay a name of the trait, a
`typealias` may now name a trait as it does a type. Dan chose the hard
rename: `text()` itself is gone, so a type that gave it gives `toText()`.
Of the other conversions Dan said that "anything that stays (computed)
values stay so .hex, .oct, and .bin stay because they are NOT EXACTLY
METHODS. They are ATTRIBUTES which take no arguments. Also unchanged is
T::doSomething(). it is just about methods, no business with
functions." So `n.text(radix: 16)` became `n.toText(radix: 16)`, and the
methods that turned a value into another type, `.array()`, a float's
`.bits()` and a response's `.json()`, became `.toArray()`, `.toBits()`
and `.toJSON()`. With `text()` gone, `sion.text` and `json.text` can be
the Text that they hold, matching the choice `.text`, with `.string`
kept as its old name.

"Check what is left to do for 0.3.2, I mean, 0.4.0 since we've done some
major renamings." With `text()` gone, a program has to change, and a
release that may ask that raises the middle number. Of what Claude found
left, Dan said "Do 1–4, 6 and 7": the names said to be in use "until
0.3.2" are those until 0.3.1, as there is no 0.3.2; the changelog of
0.4.0 begins with what a program may have to be changed for, as 0.2.0's
did; `features.md` has the renamings, JSON5, the operators of a JSON and
a SION and the aliases of traits; where a program asks for `text`,
`array`, `bits` or `json`, the compiler says what it is now; and
`json.toText(space: 2)` writes as `JSON::stringify(json, space: 2)`.
The version is 0.4.0 wherever 0.3.1 was.

"Fix the sentence": the tour still said that `text` is how a number
becomes text, and that a trait cannot ask `Int64` for another `text`.
It says `toText` now, and so do seven other places in the documents
that named the method by its name until 0.3.1.

"Do 1, 3, 4 then 5": Sequence.md and reference.md said that `array` ends
a lazy chain; they say `toArray`. A trait alias may name another, as
`typealias Viewed = Seen` after `typealias Seen = Shown`, which said
"unknown type `Seen`". And a module that exports a trait alias of a
trait it keeps is told so at the alias, not later, in the file that used
it, with an error about a function of the trait. Then 0.4.1.

"Fix only, no release": `5.text`, a method by its name before 0.4.0
taken as a value, says that `text` is `toText`, as `5.text()` does. A
trait where a type is asked for, `let x:Textable`, says that it is a
trait, not a type, where it said "unknown type". And the grammar for
Visual Studio Code colors `Text`, the rest of core's types and its traits
as it does `Int64`. No release.

"Apply the patch another instance of you have come up with during the
chat": the one that shares stage0's tests among eight machines, as
`TSUGI_SHARD=K/N` tells a run which part is its own, and reads the files
of core into tokens once a run. The tests were some twenty minutes on one
machine.

"Fix and release": `documents/stage0.md` tells of `TSUGI_SHARD`, and the
README that `stage0.yml` runs for a change in `compiler/core/` too. Then
0.4.2.

"Split CI (Ubuntu) like stage0": `bootstrap/test.sh` takes
`TSUGI_SHARD=K/N` as stage0's tests do, every Nth of the golden tests
and of those built with `--js`, and the first run has as well the checks
that are not shared out. `ci-ubuntu.yml` has eight machines run it. The
run was some eight and a half minutes; the golden tests were most of it,
and the three JavaScript engines two minutes more.

"Add the sentence": `documents/stage0.md`, where it tells of
`bootstrap/test.sh`, says that it takes `TSUGI_SHARD` too, and that the
CI on Ubuntu has eight machines share it.

"I want to see the benchmark of general tasks": `benchmark/general.ts`
builds and runs six tasks, `fib`, `nbody`, `binarytrees`, `sort`,
`wordcount` and `json`, each in `benchmark/general/` in tsugi, C, Swift,
JavaScript and Python, with tsugi run in wasmtime and in V8; checks that
all print the same bytes; and prints the table that
`benchmark/general.md` has, with what it says. In V8 tsugi is within 2
times of C at calls and sorting, faster at making trees, and 6 to 11
times at the rest; wasmtime takes 2 to 5 times as long. Writing the tsugi
versions found three things slow in the standard library, `splitted`,
`joined` and a float written as text, and they were left as they are.

"Fix the slow splitted and joined": `joined` of Bytes, and of Text, which
is made of them, put the parts together by halves, each a `++` of its
own, so that two million parts were four million small Bytes made and
thrown away. It now makes Bytes of the whole length once and copies each
part into them, with two functions of the runtime that core alone may
call, `bytesNew` and `bytesCopy`: five times as fast. `splitted` looked
for each separator with `findFrom`, which gave an optional each time and
compared through a function at every byte; it now walks the text once,
comparing the rest of the separator only where its first byte is, and
takes as long as a loop written by hand, four times faster than it did.

"Fix the slow float to text": a Float64 was written by the long way of
exact decimal digits each time, 2^e made of nine-digit limbs, and the
value and the halfways on either side multiplied out in them, some 3
microseconds even for `1.0`. Now a float that 15 digits or fewer write,
with 22 or fewer of them after the point, as `0.1`, `2.5` and `1500.0`
are, takes a quicker way: x times 10^s, rounded, for s from 0, until the
integer divided by 10^s is x again, the division being exact but for
one rounding, as the reader's is. Each 2^e of the long way is kept once
made. A float as text takes a ninth of the time it did, `JSON::stringify`
of numbers a tenth; one of 17 digits, as 1/3, still takes the long way.

"Add `JSON::parse(strict:Bool)` to toggle which and if `strict` is
`true`, we can shamelessly use host's `JSON`": with `--js`, the engine's
`JSON.parse` read the text, and handed its value back on a tape of bytes
that tsugi made its own of. It was no faster: of a third of a second for
ten megabytes, `JSON.parse` took a twenty-fifth, and the rest was making
tsugi's arrays, dictionaries and texts, which either way must be made.
A BigInt of the engine's stays the engine's, where a JSON is matched
on. "Strict checking only": so `strict: true` is JSON alone, read by
tsugi's own reader in every build, and JSON5's comments, commas, keys,
quotes, numbers and escapes are syntax errors there.

"Make the 17-digit float to text fast": a Float64 that the quick way
could not write, as 1/3, took the long way of exact decimal digits, now
it takes Grisu3, Florian Loitsch's, as V8 and Google's double-conversion
have it: the value and the halfways on either side multiplied by a power
of ten in integers of 64 bits, the digits taken off the top, and nil for
the one in two hundred or so of which it cannot be sure, which take the
long way still. Its 87 powers of ten are in core. And the digits are put
in one array of bytes, not in small Bytes put together with `++`. 1/3
and the like take a fifth of the time they did, a float near 1e-200 a
fortieth, and 5,600,000 floats of every sort, Float32s too, are written
as they were.

"There are too many columns in benchmark/general.md": its table had a
time and a multiple of C's for each way. It has C's time and, of each
other way, the multiple alone, which is what a reader compares.

"Make wasmtime faster at nbody": wasmtime calls each small function that
V8 would put in place, and `bodies[i].vx -= dx * mj * mag` was six such
calls: the array made unique, the Body got, made unique and set back,
got again, and got once more for the old value. Both compilers now make
an element of an array as a place with one call, `$Array<T>.uniqueAt`,
make `unique` a test of the flag where it is, with a call only to copy,
and read `a[i]` where it is, its bounds checked as before, rather than
by a call of `$Array<T>.get`. wasmtime's own inlining, `-C inlining=y`,
was tried first and made `nbody` take twice as long. `nbody` takes 0.49
s in wasmtime for 1.09, `sort` 0.71 for 0.79.

"Run the remaining tasks and add it to general.md. Just tasks, keep the
choice of languages": the tasks the first round left for later, `sieve`,
`spectralnorm`, `mandelbrot`, `fannkuch`, `stringbuild` and `regex`, are
written in the same five languages and run the same six ways. Writing
them found two things slow in tsugi: `for j in r.stride(by: i)` makes
`sieve` take 6 s in wasmtime where a `while` loop takes 0.85, and `s ++=
part` copies the whole of `s`, so `stringbuild` joins its parts once.

"Fix stride": `for i in r.stride(by: n)` walked the stride with its
iterator, a closure called for each integer. Both compilers now count
through a stride of Int64 as they count through an array: its `count`
once, a hidden counter up to it, and the integer moved on by the step
each time from the stride's first, `_first`, which its iterator now
starts from too. `sieve` takes 0.86 s in wasmtime for 6.06.

"Fix the slow ++= on Bytes": Bytes are a WebAssembly array as long as
they are, so `s ++= x` made a new one of the whole and copied both into
it, and Bytes built a piece at a time took the square of their length:
400,000 numbers 24 s. A variable declared with `var` and given more by
`++=`, a local or a top-level one, now keeps room at the end of its
array, and beside it how many bytes at the end are not its own. `++=`
writes into that room, or, when there is none or working out what is
put after changed the variable, into a new array of twice the length;
reading the variable makes its array as long as its value, if it is
not, and keeps that. Both checkers mark such variables and both
emitters give them the room. The 400,000 take 0.10 s, and `stringbuild`
uses `++=` again, as Swift and JS use `+=`.

"Fix the stride trap on I64::min": `Stride.count` took the size of a
step as `0 - step`, which traps for the least Int64, and counted from
`Range.count`, which stops at the greatest Int64, so that
`(0...I64::max).stride(by: I64::max)` came to one integer rather than
two. It counts now in UInt64s, from how far the last of the range is
from the first and how far a step goes, 2^63 for the least Int64:
`(I64::min..<0).stride(by: I64::min)` is `[-1]`, and
`(I64::min...I64::max).stride(by: I64::min)` is `[I64::max, -1]`.

"Rerun the whole benchmark and update general.md": the twelve tasks were
run again at once, with the stride and `++=` made faster, so that every
row of the table is of one run. The multiples moved by a tenth or less.

"Make wasmtime faster at spectralnorm": its loop calls `a(i, j)`, which
works out an element of the matrix with five `+` and a `*` of Int64s,
and each was a call of the runtime's, which checks that the result fits.
wasmtime does not put a function in place where it is called, so the
calls took most of the time. Both emitters now work out `+`, `-` and `*`
of Int64s where they are written, and check them there: a sum with a
number written out by comparing the result alone, others by the signs,
and a product by calling the runtime only where one of the two is not
an Int32. `spectralnorm` went from 9.2 times C's time in wasmtime to
3.7, `fib` from 3.6 to 2.3 and `mandelbrot` from 2.5 to 1.1; in V8 `fib`
from 2.2 to 1.0, as fast as C.

"Add go and rust to the benchmark. Reuse the existing data for the rest
of the languages. The width of the task table is now pretty tight so
remove `what` column and describe them in the list": every task was
written in Go and in Rust, each with its own standard library; Rust has
no JSON and no regular expressions there, so it reads and writes JSON
itself as C does, and calls C's `regex.h`. They were timed in a run of
their own with C, and their columns put in the table beside the others'
of the run before. The table lost its column of what each task is, and
the table of the tasks became a list that tells it.

"Make wasmtime faster at json": its time was mostly wasmtime's
collector's. Every object read made a map of five keys, which made a
table of 16 slots and grew it, and `for (k, v) in m` called a closure
for each entry and made a tuple of it. A map of eight entries or fewer
has no table now, and one written out with its keys, or read by
`JSON::parse`, is made at once; `for` counts through a map's entries
where they are, a `Text` written out is made once, and a whole number is
written by its digits. Then wasmtime still collected again and again,
each time for little, with the 256 MiB that `tsugi run` gave a program,
and Dan chose to give it 1 GiB, as the compiler has: `json` went from
16 times C's time to 4.8, and in V8 from 3.5 to 2.1.

"Let's add ruby and perl to the benchmark. Reuse the existing data for
the rest of the languages as before": every task was written in Ruby
and in Perl, with what each comes with alone, Perl's JSON in Perl. They
were timed in a run with C and tsugi, whose columns were made new by
the same run, and the others' columns kept. Where the work is a library
written in C they are near C, Ruby's JSON at 1.7 times its time; where
it is loops, calls and arithmetic, Ruby takes 25 to 133 times and Perl
63 to 175.

"Make wasmtime faster at wordcount": half of its time was counting the
words, `counts[w] = (counts[w] ?? 0) + 1`, which looked for `w` twice,
hashing it and comparing its bytes each time, and made an optional to
take apart. Both checkers now make an assignment to `m[k]` whose value
reads `m[k]` and calls nothing look for `k` once, and `m[k] ?? 0` there
make no optional; and both emitters make a shift by a count written out
one instruction, not a call of the runtime's. `wordcount` went from 10
times C's time in wasmtime to 7.9, and in V8 from 8.8 to 7.6. What is
left is mostly making two million words of Bytes and splitting them out
again: a copy in a loop rather than by `array.copy`, and room for more
in a word when it first grows, gave nothing.

"Make wasmtime faster at fannkuch": each `a[i] = v` was a call of the
runtime's, which wasmtime does not put in place, and before it a test
of whether anything else held `a`, which made wasmtime read the array
again after it. Both emitters now put the element in place, and before
a loop that does nothing with a local Array but read and change its
elements, they make it one that nothing else holds once, so that the
loop asks no more. `-x` of an Int64 is checked in place too.
`fannkuch` took 0.84 s in wasmtime and takes 0.37.

"Make wasmtime faster at nbody": `bodies[i].vx -= dx * mj * mag` still
asked twice whether anything else held what it changed: the Array, a
top-level variable, which was then set again, and the element, by a
call of `$Array<Body>.uniqueAt`. Both emitters now ask that of a
top-level Array once, before a loop that runs no code of the program's,
and of `bodies[i]` once, before a loop that does not change `i`; ask it
of `bodies[j]` once for three statements in a row that change it; work
out `uniqueAt` where it is; and make `.sqrt()`, which is core's
`sqrt64(self)`, the instruction it is. `nbody` took 0.46 s in wasmtime
and takes 0.18. Making every element one that nothing else holds
before the loop would take it to 0.10, but could take as long as the
Array is for each loop, in a loop around it.

"Make wasmtime faster at sort": the merge sort of core called `by`, the
default `{ $0 < $1 }`, through its closure 2 * 10^7 times, and those
calls took 0.37 s of the 0.65 in wasmtime. A call by name takes no
longer than the comparison put in place. Both
emitters now give a call of a function of core's that is given a lambda
which captures nothing, written there or the default of a parameter,
an instance of the function of its own, in which a call of that
parameter is a call of the lambda's function by name; `sortValues`,
given `by` in turn, has one too. `sort` took 0.65 s in wasmtime and
takes 0.27, and the compiler, which has 16 such instances, builds
itself 6% faster.

"Make wasmtime faster at wordcount": this time no one thing cost much
more than another. Timed phase by phase, making the words took 121 ms,
joining them 60, splitting them 71 and counting them 123. Neither the
checks, nor calls, nor `array.copy`, nor the collector was the cost;
making a small array was, some 5 ns each, of which a word needs four.
Three fixes came to about 5%, and "take the 5% fixes" had them made: a
count found again is put where it is, and only a new word goes to
`mapPut`, so `counts` is no longer put in a box for each word; `mapFind`
and `mapValueOr` are no longer lent `counts`; and `joined` with a
separator of one byte makes Bytes full of it, with a new function of
the runtime's, `bytesFill`, and copies only the words. wordcount took
0.37 s in wasmtime and takes 0.34.

"I am tempted to implement CritBitTree and CHAMP for Tsugi", after
`binarytrees` showed how little a small node costs: two modules, as
`rational` and `bignum` are, since nothing in the compilers needs to
change for them. A crit-bit tree comes in "two flavors, the real tree
and tree stored in array. I want both": `CBTDict` and `CBTSet` are
`recursive union` nodes, which nothing changes once they are made, so a
change makes the nodes down to its key anew and a copy shares the rest;
`CBADict` and `CBASet` keep the tree in arrays, with the keys in the
order they came in. `HashTrieDict` and `HashTrieSet` are CHAMP tries of
nodes of 32 places, whose shape is that of their keys alone. A key of
a crit-bit tree is a `CritBitKey`, which says what its bits are: Bytes
and Text have nine a byte, so that `'a'` comes before `'a\0'`. What the
modules cannot have is `t[k] = v`: their subscript gives a `V?`, and is
assigned one, `t[k] = .some(v)`, where a `[K:V]` takes a `V`.

"Ask them to fix": `module_crit_bit_tree` failed on Ubuntu, where its
`0.0 / 0.0` came first among the float keys and last on the Mac. A NaN
that is worked out takes its sign from the machine, x86 one and Arm the
other, and wasm leaves it so; IEEE 754's total order puts a NaN with the
sign before every number and one without after them. A float key of a
crit-bit tree now has one set of bits for every NaN, the greatest, so
that every NaN is one key and the last, as every NaN is one key of a
`[K:V]`, and the test puts in `-nan` beside `nan` to say so.

"Make wasmtime faster at regex": core's RegExp is a backtracking engine,
and for each of the four patterns it tried every one of the million
places in the text, each time setting up anew, though each pattern can
only begin with one of a few letters. Before that, it made a table of
where each of the million characters begins, though each was a byte.
Now a pattern, as it is compiled, gets the bytes that a match can begin
with, when every way from its start takes a literal or a set first, and
a search skips the rest; text that is ASCII with no CR before a LF is
read a byte a character, with no table; and a place tried makes no new
arrays. It is all in core, which both compilers take as it is. regex
took 8.2 times C's time in wasmtime and takes 1.5, and 0.7 in V8, less
than C's `regex.h`.

Then, from the session that started this one, Dan asked that stage0's
formatting be fixed: GitHub's check of it had failed on every push since
the wordcount change. `deno fmt` changed only how 25 lines of `check.ts`
and `emit.ts` are laid out, and the check is now run before each push.

"Proposing a little big change for the Optional. currently `let
maybeInt:Int64? = 42` is an error (you have to say .some(42)). while `var
kv = ["zero":0]; kv["one"] = 1` is not. This is inconsistent and
invconvenient. Let's make `let maybeInt:Int64? = 42` valid like Swift. And
add one more trick. `var meybeInt? = 42` makes maybeInt Optional<Int42>."
That undoes the rule that tsugi converts nothing by itself, which had kept
`let n:I64? = 1` an error, and which an earlier answer that day had kept
too, letting only an assignment, `t[k] = v` on the crit-bit and hash-trie
maps among them, put its value in `.some(...)`. Now a `T` is put in
`.some(...)` wherever a `T?` is wanted, in two where a `T??` is, and a
`T` beside a `T?`, on the other side of an `if` or of `==` or in another
arm of a `match`, is put in one too. A value written `.name` where a
`Color?` is wanted was left a choice of the optional, as `.name(...)` may
as well be a function of `self`, which core's regular expressions had
meant by `return .verb()`; asked whether `.red` should look through the
optional, Dan answered "Make the choice always win, like Swift", and so it
does, and those three are `self.verb()` and the like. `var x? = 42` is
read only where a variable is declared, as `x?` in a pattern of Swift's
means the other way round, and `var x? = nil` is an error, as `nil` says
nothing of what it would be an optional of.

"Make wasmtime faster at stringbuild": nine tenths of the time went to
writing each number in decimal. Core pushed its digits one by one into
an array of bytes, each after a call of the runtime that divides and
checks, then reversed the array, made Bytes of it and copied those
again to put nothing before them. The runtime now has `decimalBelow`,
which counts the digits and writes them into Bytes of that length, and
core uses it for every decimal Int64, and for a UInt64 an Int64 can
hold; digits with no sign or prefix are no longer copied again. A
`s ++= x ++ ','` that wrote `x` and `','` in turn, rather than making
Bytes of the two first, saved 3%, and was left out. stringbuild took
5.9 times C's time in wasmtime and takes 1.7, and 1.4 in V8.

"Make wasmtime faster at json": profiles put the time in small functions
that do little, as `peek`, and making those smaller changed nothing; the
time was the collector's. With a heap of 2 GiB the run took half as long
as with the 1 GiB that `bin/tsugi run` gives, as it made some 1.4 GiB,
and one collection took 0.4 s. Of that, an array of Byte kept each byte
in an i64, eight bytes, and writing the 8 MB document made some 130 MB
of arrays as it grew. Core's reader was mended first: a number of 15
digits or fewer is read at once, which turned up that `0.0 - x` reads
`-0` as 0, and `true`, `false`, `null`, `Infinity` and `NaN` are made to
be compared with only after the first byte matches. That took json from
4.8 to about 3.8 times C's time in wasmtime. Asked whether to stop
there, raise the heap to 2 GiB, or pack small arrays in both compilers,
Dan chose "Pack small arrays": an Array of Bool, Byte or an integer of
fewer than 64 bits keeps each in as many bytes as it has, read with
`array.get_s` or `array.get_u` and widened. The run makes 0.9 GiB and
needs no collection: json takes 2.1 times C's time in wasmtime and 1.2
in V8, rather than 4.8 and 2.1, and sieve, of 5 * 10^7 Bools, 2.3 and
1.7 rather than 3.5 and 2.6.

"make Optional \"auto-wrap\" on returns ... In other words, exactly like
Swift. Check if Option and Result are monadic. Add missing features if
needed." The first, `if n % 2 == 0 { n / 2 } else { nil }` in a function
that returns an `I64?`, compiled already, though the first example of
Optional.md still said `.some(n / 2)`; it no longer does. Trying each way
a function can return turned up one that did not: beside a `nil` that is
written out, a value was put in one `.some(...)` and no more, so that
`if n > 0 { half(n) } else { nil }` was an error where an `I64??` is
returned. Now it goes in as many as are wanted. As for the second, both
had what makes a monad's values, `.some` and `.ok`, and `try`, which is
its do-notation, but nothing to bind with: `flatMap` was a sequence's
alone. Both have `map` and `flatMap` now, and a `Result` `mapError` and
`flatMapError`, all four by Swift's names; a test holds both to the three
laws.

"benchmark the memory footprint as well", and put "just the relative
results" on `dictandset.md`: timing the crit-bit and hash-trie sets had
shown that the built-in `[K:]` walked its elements 8 to 19 times as long
as a `[K:V]` its entries. Both checkers made a `for` over a map a loop
over its arrays, and left one over a set, which is a struct around a map,
to a closure called for each element. Now a set is walked as its map is,
and takes as long as the map's keys do. With `Text` keys it still takes
longer than the `[K:V]` of the benchmark, whose walk reads the values and
no key. As the built-in set is what the others are measured by, their
walks went from some 2 to 4 times its time in wasmtime to 37 to 66,
though they are no slower. Memory is measured in V8 alone, which can be
made to collect and then asked what is left, where `wasmtime run` cannot:
`CBADict` and `CBASet` take 0.7 times what the built-in ones do, and
those that share their nodes 1.3 to 1.7. The page had both times beside
each ratio; "You can omit" them "so long as `42x` is there", Dan wrote,
as `general.md` does, and it has the ratios alone.

"Check what is left to do for 0.4.3", and "fix the changelog and
documents": the changelog told of the newest speedups and not of the
first, those of floats as text, `++=`, `splitted` and `joined`, Int64's
`+ - *`, strides and arrays, nor of two mistakes mended, a stride by the
least Int64 and long output on Deno. It says now, too, that a program
with a `map` of its own on `Option` no longer compiles, which was tried
on both versions. The tour and features.md had nothing of a value put in
`.some(...)` where an optional is wanted, of `var n? = 1`, or of `map`
and `flatMap`.

"Release 0.4.3": the number Dan had for it, though a program with a `map`
of its own on `Option` or `Result` has to be changed, as the changelog
says at its head. The slides were made again, and the tour in Japanese
has the new example of optionals.

"Write words as Text in the tour, and keep Bytes for bytes" was the work of
the session that looks after the site, in the tour and then in the other
documents: `'...'` had been written for words since before tsugi had `Text`
literals.

"What's left for the next version?" Nothing was owed, so it was a choice, and
Dan took the one offered: "Write the plan", for `match` to know when it is
complete and for patterns of structs, and then "Start". The check had been
shallow since the first day, and said so: an arm counted only if there was
nothing but names inside its choice. Now it looks for a value that no arm
fits, splitting the arms by what their patterns ask, as Rust and OCaml do. It
was first tried in a copy of stage0, which showed that a tuple of 32 Bools
could keep it busy for half a minute; so it gives up after 100,000 rows and
asks for a catch-all arm, and a row of names alone ends the search, by which
all that was accepted still is. Both compilers were given 3,000 matches made
at random on small types, with every value tried against the arms, and were
right about each, and about each value they named.

"Go on to struct patterns", the second half of the plan. `Point(x: 0, y: y)`
had been an error, since a capital in a pattern could only be a choice written
wrongly, so it was free to mean what it does where a `Point` is made. The
checker turns it into a tuple's pattern, and neither the emitter nor the
interpreter of `eval` had anything to learn. The library's own structs are
left out: their fields are not for programs, and a `BigInt` built with `--js`
has none.

"Start on floats", the third step: `F64(text)` read 15 digits or fewer at
once, and any more by long arithmetic. It is now Grisu3 backwards, with the
powers of ten that writing a float already had: the first 19 digits times one
of them, in 64 bits, and a bound on how far off that is. If both ends of the
bound round to one float, that is the answer, and if not, as for some one text
in two hundred, the long way decides. 600,000 texts, half of them beside the
middle of two floats, were read as exact fractions have them, as `Float64`
and as `Float32`.

"Release 0.4.4": a release that asks no program to change, of the three
things the plan had, a `match` covered however deep its patterns, a struct
taken apart as it is made, and a long float read fast. The slides were made
again, and the tour in each language has the new paragraph on struct
patterns.

"Check what is left to do for 0.4.5", and then "Start on 0.4.5". Nothing had
to be done, so Claude tried what `TODO.md` said was missing, and found that a
float out of place was quoted by its bits. Its report of the `async` fault was
wrong, though: it had written `f().await`, which is no `await` in tsugi, and
the program it called refused was right once written `await f()`. The fault
was there, only narrower: a choice written before an `await`, not around it.
`let Point(x, y) = p` is a `match` for each name, so that it has the rules and
the messages of the patterns of 0.4.4.

"Release 0.4.5", on the same day as 0.4.4: small, and asking no program to
change. The slides were made again, and the tour is as it was.

"Remove .key since keynote can open .pptx and it is a waste of time for you to
fiddle with keynote just for that. No more .key from next release on." It had
hung while the release was made. The slides are a `.pptx` and a `.pdf` now.

Asked what was left for 0.4.6, Claude had a list, and Dan "One more feature
request": that `let f = { (x:F64, y:F64):F64 in sqrt(x*x+y*y) }` "work like an
ordinary functions", with `f(y:4.0, x:3.0)`. The names went to the variable
and not to the type of the function, so that two closures whose parameters are
called differently are still of one type. A `var` has none, since it may be
given another function. Functions declared in a body had been refused as well,
with a message that said a declared function was not: they take them now.

"Let's also accept `{ (x:F64, y:F64 = 4.0) in ... }` as well. The only case
unaccepted is declaration with generics like `let id<T>(x:T):T{ x }` and the
reason is simple: It is not instantiated until you feed the value. It is also
hard to read and write". So a variadic closure is accepted too, which Dan had
not named, and functions declared in a body with either. A default in a body
is a closure of its own, so that it may use the variables there. Where nothing
would ever use them, for a `var` or an argument, they are an error rather than
left unsaid.

"Let's get the remaining task you've listed for 0.4.6": a guard for an arm of a
`match`, `Self(x, y)` to make a value, and what was left of the fault with
choices before an `await`. "I forgot to say "done" but you got me righter than
me 😉". A guard is after `if`, as in Rust, and an arm that has one covers
nothing, which the message for a `match` that is not covered now says. The
fault had more to it than the list said: outside of a type's functions,
`.none` with nothing given to it was refused as well. What is left wants the
union's name: a choice that an `if` gives before an `await`, whose type nobody
knows yet when it is worked out.

"How do you define a custom constructor beyond the derive ones, like
`Point(x:F64,y:F64)`? Have we discussed on this issue?" Only in pieces, was the
answer: no `new`, then `Bytes(base64: s)`, then `from`. Trying each of them out
turned up two faults: a `from` that returned a `T?` was taken to return a `T`,
and `fromText` was not looked for where there was no `from`. "Fix both bugs".
Two more came to light on the way: `Box<I8>(many: xs)` had dropped its `I8`,
and `x.max` had two messages.

"and I have an idea": a constructor is `var ::(arg:F64, abs:F64):Self { ... }`,
"`::` followed immediately by `(` and returns `Self` (or `Self?` for failable
constructors. That is more consistent than Swift's `init(...)`." A subscript was
already a declaration without a name, so this was the second. Claude proposed
`let`, since there is no value yet to change; that the names of the parameters
tell constructors apart and a call that could be of two is an error; and that
one with the names of all the fields takes their place, after which the braces
are for the file of the type alone. "Build it". That was to keep an odd number
out of an `Even`, and it did not: another file could still write `e.n = 3`.
"Restrict the fields", and now the file of the type is the only one that changes
them too.

"You've make too many remarks on `Unit`, which is okay and correct but we have
an alternate notation `()` and you can even omit it as a return value. Use
symbolical notations over English name". The compiler had shown `[T]`, `[K:V]`
and `T?` for as long as it has had them, and `Unit` for `()`; now it says `()`,
and the documents do.

"Release 0.4.6", the third release of the day. The tour is as it was but for
its `Unit`s, and three things that constructors do not do went to
[TODO.md](TODO.md).

"Prefer `()` over `Unit`", "emphasize functions more. especially
`{ (x:T, y:U):R in ... }` form", "and the constructors which are just
functions": that was for the tour, which got a chapter on constructors.
"`::` matters because `T` is a type and not just function. `T()` is always a
constructor but `T` itself is not." Trying that out before the tour said so
showed that the compiler did not hold to it: of a struct whose fields all have
defaults, `let f = C` made a `C`. "Fix the bare type name bug in the compiler".
The parser had made one tree of `C` and `C()`, so the checker could not tell;
now it can, and `C().name` is no longer the name of the type.

"Check what is left to do for 0.4.7" found four small things, and "Fix all
four" was the answer. The new message told of `Array(...)`, which makes
nothing; it now says `[a, b]`, and `[k: v]` of `Dict`. [TODO.md](TODO.md) had
still wished for `xs.map(Point)`, which `T` not being a constructor rules out,
and the changelog had not named `Self`. And the examples of the documents,
which had been checked only by hand, are checked on GitHub too.

"Release 0.4.7": a small one, a day after the last, that holds the compiler to
what the tour says of `T` and `T()`.

"Check what is left to do for 0.4.8" found nothing that had to be done, and
some ninety small programs run through both compilers found nothing wrong but
in what they were told: `Link(...)` for `x^`, a hidden field of `Promise`, and
of `Bytes(3)` the choices of a union. "Fix the messages".

"Should we consider deleting stale releases?" No, was the answer: they cost
nothing, and a program may need an old one. And then, of everything that had
been put off for being larger or for asking programs to change: "Let's get all
the issues you listed fixed, including **Larger:** and **Better kept for
0.5.0**. Yes. we are going for 0.5.0!!" So a trait asks for a constructor, a
closure takes a tuple apart, `3n` is a pattern, and an arm that is never reached
is an error. The last found four such arms in tsugi's own tests. `FloatingPoint`
was to ask for `isNaN` and the three beside it, at the price of every type that
implements it; but they follow from what it asks for already, by the sign of `x`
and of `x - x`, so it gives them, and nobody pays. On the way it came out that
in `eval` two equal `BigInt`s were not `===`, and that a `300` could wait
forever for a `U8`.

"Release 0.5.0": the middle number goes up for the first time since 0.4.0,
because a program with an arm that is never reached has to be changed. The
general benchmark, run again before it, found tsugi as fast as it was.

"Make the code below work as expected. It does not memoize well": a `memoized`
that took a closure and gave one with a map before it, and `fib(32)` as slow
as ever. The closure called itself by `$`, which is the closure and not what
had been made of it, so only the first call was looked up. A `memoized` that
hands the function to call to the closure works, and
[Function.md](documents/Function.md#a-function-that-remembers) has it now.

"Check what is left to do for 0.5.1" found seven small things: a map whose
insides could be read, messages that spoke of them, the smallest integer, a
`;` that could not follow a `}`. "Fix all seven plus type inference problem.
`{ x in x*x }(2)` correctly yields 4 but `{x in x*x}(2.5)`is error." The
closure had been looked at before what it was given, and an unknown `x * x` is
of `Int64`. Now what it is given is looked at first. A number written out only
leans to its type, though, so that `{ x in x * z }(2.5)` still makes the `2.5`
a `Float32` where `z` is one.

"Write `examples/memoized.tsugi` based upon your examples above. Include both
examples, with and without `var`." It counts the calls too: `fib(25)` takes
242,785 as it is and 26 with a memory, whichever way.

"Release 0.5.1", on the day of 0.5.0: no program has to be changed for it
unless it read the insides of a map.

"But do we have a simple way to `eval` JS? If no, how do you implement it?"
There was none, but for a line of JavaScript in a file of its own. The first
answer was `JSValue::eval`, and it kept nothing: "I want to preserve the
context. Something like `var jsctx = JSWorld()`". Then "Which looks better?
`JSWorld()` or `World(lang:.javascript)`?", and the second does look better.
But a `World` gives a `Value`, where JavaScript has a `JSValue`, and it brings
two and a half megabytes of compiler along. "You win. after all we are in JS
engine so it is always there for the future to come. Let's build JSWorld AND
JSValue::eval() for casual evaluation. Maybe `inline JS { ... }` is too much."

JavaScript's own `eval` forgets a `let` at once. So each piece of a `JSWorld`
leaves behind a function that evaluates the next one inside its scope, and
nothing more is needed than what every engine has.

"Check what is left to do for 0.5.2" went through what had just been made: a
`3n` was not a `JSValue` where a `3` was, a `World` asked for a `--js` that
the program had, and a `JSWorld` of twenty thousand pieces did not finish.
"Fix and add await." A piece that declares nothing now leaves no scope behind,
and twenty thousand of them are done in a moment. The await is
`await v.promise()`, and not `await v`: a Promise of JavaScript's may be
rejected and one of tsugi's may not, so what it gives is a `Result`.

"Release 0.5.2", in the small hours of Christmas Eve: no program has to be
changed for it.

"Check what is left to do for 0.5.3" was the first time that programs were
broken on purpose, by the thousand, to see whether the two compilers still
said the same. They did, but for one thing: a file that ends after a `(` or a
`,` stopped the one in tsugi, and had since a spread was given to it a week
before. "Fix all four", then: that; a declared type that did not reach a `3` or
a `nil` given to a generic function; three documents that still said an
optional wants its `.some`; and a message that said `Type.some` to someone who
does not know that the type is `Option`.

"Any more missing feature before 0.5.3?" So ninety small programs were written
as someone new to the language would write them, and what they stumbled over
was kept: an arm for two choices had to be written twice, an `enum` could not
say what its choices are, `last` and `isEmpty` were there for some sequences
and not for others, the oldest of some people took a `reduce`, and digits in
base 16 could be written but not read. "Build all five", and while that was
being done: "Give `.isEmpty` and `.last` for all `Sequence`" and "`xs[-1]` is
`xs[xs.count - 1]`".

The index from the end was the smallest to say and the dearest to have. It is
looked at only when the ordinary check has failed, and still the first way of
doing it made a program that does nothing but index two fifths slower: the
function that worked out the place was a call that comes back, and every loop
had to keep its things out of its way. The sum is written where it is needed
now, and costs about one part in twenty-five.

"Release 0.5.3", later on the same Christmas Eve: no program has to be changed
for it, unless it counted on `xs[-1]` to trap.

"Check what is left to do for 0.5.4" turned up a slice that would not count
from the end though an index did. "Slice `xs[...-2]` should work as well as
`xs[2...-2]`", and "die if not" where there are too few. Only the end counts
so: "`b` must be positive and `e` must be negative".

Claude first made `...-` two tokens to save the space. "Make space mandatory
between `...` and `-e`", said Dan, "or, of course, `xs[b ...(-e)]`": the
longest run is one operator, with no exception for a slice.

And Claude had proposed more of what 0.5.3 began, `people.map(Person::name)`.
"`P::prop` is a property of type P while `P.prop` is that of its instance.
That's how we removed `static` in `extend {}`, which is not static at all. You
are very wrong to breach this principle", and "`[P(1), P(4)].map { $0.twice()
}` is much more elegant". It was taken out, and what `::` had been missing put
in: a property of the type that is worked out, with a `get` and a `set`.

One thing older than 0.5.3 was at odds with it still: `Point::norm`, of a
function that a value has, was the function that takes a point. "Make it an
error", said Dan. Now what is declared with `::` is found by `::`, what is
declared with a dot by a dot, and nothing by both.

"Rename `xs.randomElement()` to `xs.picked()`, immutable, and `xs.pick()`,
mutating", said Dan, "and give immutable versions of methods, like
`xs.pushed()` against `xs.push()`. Some methods that look ambiguous should get
both, like `xs.sliced()` and `xs.slice()`. That naming convention goes all the
way. Just like Swift." `sort` and `sorted` had been so for long, and beside
them `s.trim()` read as a command and was none. Three things were asked before
it was done: whether `popped` should be, and it should not, `xs.last` and
`xs[..< -1]` being that already; whether `map` and `filter` should change, and
they stay, as in Swift; and whether it goes for Text, and it does.

"Fix all four", said Dan of what was left, and went further: "Mutating
functions like `xs.sort()` returns just `()` except for `.pop()` and `.shift()`
which returns `Element`." And of `pick`: "Of course it does. And `.pick()` even
removes the element from the array." Then the two kinds of text, which had
grown alike. "Remove array manipulation functions from `Text` because we want
to treat it like a 'primitive' in JS. On the other hand, `Bytes` must be 100%
`[Byte]`."

`Bytes` had been a type of its own from the first day, and could not be changed.
Now it is another name of an array, and what every program did to get round it,
to work out a `[Byte]` and call `bytes(xs)`, is gone, from the compiler too. On
the way an old fault came to light that had nothing to do with bytes: the
arrays inside an array joined to another were still shared with it.

"Check what is left to do for 0.5.4" found no fault and five things to finish,
and "fix all five", said Dan. `[Byte]` could be written wherever `Bytes` could
but after `extend`; a filtered array could still be thrown away unseen; and a
Text could be replaced in only by asking the `RegExp`. The fifth was the price
of a Text that never changes: every `s ++= t` in a loop copied all of `s`. It
is one value still, and no program can tell, but where nobody else has the old
one the new is written after it.
"The point is that Text must behave like a primitive like String of JS even
though it is Sequence", said Dan. "How it is handled internally does not
matter."

"Release 0.5.4", on Christmas Day itself. This one asks for changes: a program
that trims, slices or sorts says now whether it changes a thing or makes a new
one, and is told so where it does not.

"Check what is left to do for 0.5.5" found one slip of the release, a message
that named a function by its old name, and four things that programs written to
try it had asked for in vain. "Fix all five", said Dan, "and add `Collection`
trait which is a randomly accessible `Sequence`. `Array` and `Dict` conforms,
`Iterator` does not." What is random about a map could be its keys or its
places, and it is its places, as in Swift: `m.at(0)` is a pair, and `m[k]` is
what it was. The library had half of it already, a trait of its own for what
knows where it ends, and that is gone. A trait could not refine one with type
parameters until then, and now it can.

"I think I have found a better way to define a getter and a setter", said Dan,
who had peeves with Swift's: "getter changes nothing inside but why `var`?",
"where the hell that `newValue` come from?", and that `{ get set }` "is plain
ugly and against the rest of the grammar". So `get .prop:R { .whatever }` and
`set .prop=rhs:R { .whatever = rhs }`. Claude liked the `set`, and would have
kept `let` for the getter, which was one already. Dan would not: "computed
properties are NOT FUNCTIONS grammatically since it computes=invokes without
`()` on its butt. To keep it that way we need to somehow mark it as "not quite a
function" and the simplest way is to declare it as `get`ter." And it "stands
out to the eyes of meat proxies". That made the line a clean one: `let` and
`var` are for what is kept or called, `get` and `set` for what is worked out.
Some 900 declarations were rewritten by a script, and `let ::max = 127` in an
extension for a trait, which had looked kept and was worked out at every read,
had to say so too.

"Check what is left to do for 0.6.0", and Claude had a confession to make first:
it had told Dan that the example of the proposal ran as it was written, and it
had not. `.real *= nv/.abs; .imag *= nv/.abs` works out `.abs` again when half
of the number has changed already. Trying more such programs turned up one bug and
four things missing, and "Fix all five", said Dan. `o.near! += 1` was refused of
a property, and the reason was wider than that: nothing that a property gave
could be changed in its place. Now it is taken by the `get`, changed, and given
to the `set`, as in Swift, once each. `m[k] = nil` takes a key out of a map, and
`x ??= y` came from JavaScript.

"Release 0.6.0", the second release of that Christmas Day. What is worked out is
declared by `get` and `set` from here on, and `let` and `var` are left with what
is stored or called.

"Check what is left to do for 0.6.1", and there were four things. The first had
been in the reference from the start as a rule: the target of `+=` is "written
once but worked out twice". So `xs[f()] ++= "z"`, with an `f` that counts, read
one element and wrote another, and gave `["bz", "b"]` without a word. A rule
that spoils data is a bug that has been written down. The second was a day old:
the property that can be changed in its place, new in 0.6.0, copied all of its
array each time, and 80,000 pushes took 5 seconds. The third was a dot forgotten
in `get p:I64`, which made it a property of the type, against Dan's principle
that `P::prop` and `P.prop` are never to be confused; and the fourth a message
that called a property a function. "Fix all four", said Dan. The error for the
third found its first offenders at home: thirty constants of core's own,
`let zero = 0.0` and the like, and the reference, which said that the `::` may
be left out.

"Release 0.6.1", on the morning after, and Claude stopped before the tag. A
suite was slow, and the slow test was its own, the one that was to show that
nothing is copied any more: 54 seconds, which had passed and which nobody had
looked at. `b.list.push(i)` copied nothing, but `b.list[0]` handed out the whole
array, so that the next `push` copied it after all. "Fix it first", said Dan.
Now what only names a field is that field, read or changed, and the test takes
half a second. On the way there `get .p:[I64] { .p }`, a property made of
itself, turned out to crash the compiler that had been about to be released.

"Check what is left to do for 0.6.2", and Claude came back with five things.
The first was about time. `xs[-1] += grow()` pushed to `xs` on its right side,
and so the last element was not the last any more when the sum was put back: it
went over the new one. "Fix them", said Dan, and looking closer showed that this
was no matter of `-1`. In `g[k][0] = v` the `k` was read after `v`, too, and
compiled code and `eval` did not even agree. So there is one rule now: first
find the place, then work out what goes there. The members of a tuple can be
assigned to now, as the fields of a struct always could, and an `extend` takes
the `;` that a trait takes. The new tests found one more: a property that its
module keeps to itself could be changed from outside, by the very shortcut that
had made 0.6.1 fast. And asking the rule of a line that waits,
`g[k].push(await f())`, showed the worst of them all, as old as `await`: it
pushed to a copy, and the value was gone.

"Release 0.6.2", on the same day as 0.6.1. Nobody who writes `await` should stay
with a compiler that loses what is pushed.

"Let's stop using the word 'Character' since It has caused too many
confusions. Is it a byte? a UTF-16 like Java(Script)?, a codepoint? Let's call
it 'Grapheme'", said Dan, asking also what was left for 0.6.3. Some three
hundred lines said "character", and each had to say what it meant, which was the
point. Most meant a grapheme. But a class in a RegExp looks at a code point,
base64 is of bytes, and an operator is made of signs. What is left are names
that others gave: a control character, a character device and the Unicode
Character Database. And
`Text::fromCodePoints([U32(0x6b21), U32(0x1f600)])` "should also be written as
`Text::fromCodePoints(0x6b21, 0x1f600)`", as in JavaScript. The brackets alone
would not have been enough: the numbers in them did not see that a
`Sequence<U32>` was wanted, there or in anyone's own function. Now they do.

There was a list of five more, all found by using the new name for a while, and
"Fix all five", said Dan. A `Grapheme` could be taken out of a `Text` and then
hardly be used: `s[0] == "a"` was an error, and so was `"x" ++ s[0]`. Bytes had
the answer already, where `'a'` is a `Byte` if a `Byte` is wanted. Now `"a"` is
a `Grapheme` in the same way, and in the other direction, where nothing can be
lost, any `Grapheme` will do for a `Text`. The compiler written in TypeScript,
which reads no `"` at all, learned only the second half. The rest was about
numbers again: in `let xs:[U8] = [1, 2].reversed()` they now see past the
`.reversed()`.

"Release 0.6.3", the third on one day. A program that says `Character` has to
say `Grapheme` now, and the fewer there are that say it, the better.

"rename some Text methods", said Dan, looking over what was left for 0.6.4:
"`.uppered()` -> `.uppercased()` and `.lowered()` -> `.lowercased()`." The rule
that a command changes a thing and its past tense makes a new one had made both
names, and nobody has ever said "uppered". Swift's words do the same and are
English.

And the survey came back with five things more, the first of them about those
very names: with `uppercased` beside it, `s.upper()` was no longer the command
that it is the past tense of. "Fix all five", said Dan, so it is
`s.uppercase()`. `[1, nil, 3]` was an error, though an `if` had long known what
to make of a `nil` on one side, and `[x, 2]` was good where `[2, x]` was not. A
list has sides too, only more of them. `"a"..."z"` is a range now, of which one
can ask what is in it but not what comes next, for who could say what comes
after `"a"`? In `let xs:[U8] = [1, 2].map { $0 + 1 }`, which the documents of
0.6.3 had called out of reach, the way from the result back to the numbers goes
through the closure, and it is enough to read that far where the closure does
nothing but arithmetic. The last was the messages: `println` is unknown to
tsugi, but not to anyone who types it.

"Add `LinkedList<T>` as a module", said Dan next, one that "works like `[T]`
just like CBT, CBA, and HashTree work like `[K:V]` and `[K:]`", and wrote it
down: `{ element:T, next:Self^ }`, "NOT recursive thanks to `Self^`". Two things
stood in the way of that line. `Self` meant nothing in a struct's fields, and
now it does. And where every cell has a next one no list ends, and none is
empty, as a `[T]` may be; so Dan's struct, with a `?` after the link, became the
cell, and the list what holds the first of them, the last and the count. A list
of links is a list of shared things, and a `[T]` is a value. Both can be had if
no cell is ever changed but for its `next`, once: then two lists may go on from
one cell, and neither is told. The first to push goes on from the last cell for
nothing, and only the second has to pay.

Then Dan wanted it measured against the built-in array. A list wins at the
front, by 50 times with a hundred elements and by 440,000 with a million, and
nearly nowhere else. The measuring paid for itself before it was done, as it
showed that the list made its cells anew three times as slowly as it had to.

"Release 0.6.4", with the list in it. A program that says `uppered` has to say
`uppercased` from now on, and an error tells it so.

What was left for 0.6.5 came to five things, and Dan added one: "Fix all five
plus `xs[1 ..< 3] = ys` since we already have `xs.splice()`". That was the
argument in full, and it is a good one: a slice that can be read by its places
and taken out by them was the only thing with brackets that could not be
assigned to. It needs no new idea, as `ys` may be longer or shorter than what it
replaces just as in a `splice`. The five were odds and ends of what 0.6.4 had
shown up. The linked list had to do without `++`, because `++` was for what is
built in, and now any type may have it. Measured against that list, the array
had turned out to walk itself through an `Iterator`, as if it did not know its
own places; it does now, and is 4 to 10 times as fast at it. A map can be made
of pairs, `Dict(...pairs)`, with the three dots that a `Set` has. An array of
4,000 tuples written out no longer keeps wasmtime thinking for four seconds. And
`x++` is told that it is written `x += 1`.

"Release 0.6.5", said Dan, as it stood. No program has to be changed for it.

What was left for 0.6.6 came to six things, found by writing small programs as
someone new to tsugi would and noting each place where it said no. "Fix all
six", said Dan. `xs[1 ..< 3] = ys` had left a gap behind it: what can be
assigned to ought to be changed too, and `xs[0 ..< 2].sort()` was refused. It
now takes the slice out, sorts it and puts it back, which is what a property
with a `set` did already. `if let a = x, let b = y` is Swift's, and takes the
place of one `if` inside another. `flatMap` over a function that may find
nothing leaves the nothings out, and `joined()` needs no `separator: ""`. The
sixth was what the compiler says when it says no. `max(1, 2)` was told that
`Int64` does not implement `ElementaryFunctions`, which is true and of no use to
anyone; now it is 2. And `cuont` is asked whether it meant `count`.

"I think we need `flowcontrol.md`", Dan said next, one that explains `if`,
`match`, `for` and `while`, "not just in `tour.md`". Each type had a page of its
own by then, and each operator a row in one, but whoever wanted to know how to
leave two loops at once had to have read the tour. Writing it paid at once, as
writing for a reader does: its example of an `if` that lacks an `else` got the
old message, because the branch ended in a Text, and the new one had been taught
of numbers alone.

"Release 0.6.6", said Dan, with the page and the six in it.

What was left for 0.6.7 came to seven things, and Dan took six. The seventh was a
list of habits from other languages that the compiler could be kinder about, and
at its head stood two ways to write a closure. "`(x) => x + 1 and |x| x + 1` is
absurd while we already have `{ x in x + 1 }`", said Dan. The bars are "the
ugliest", and Matz has been told so. The arrow tempts a little, "but we are very,
very consistent that `{}` means only block. That's the best thing Swift has
done." So there is no word about either. Of the six the smallest to write is the
most used: `xs.reduce(0, +)` has its `+` alone, and nobody misses a `sum()`.

"I reckon `_` needs a little more documentation", Dan went on. Most learn it
without any, "but it has a special role and it deserves to be explained." The
page was half written when it met the compiler. `_` names nothing, it said, and
after `let _ = 3` the compiler printed 3; it may be written as often as wanted,
and `{ _, _ in 0 }` had a parameter that was defined twice. The page stayed as it
was, and the compiler was changed.

And there was something "taken too granted since we co-develop Tsugi. We can use
Unicode identifiers, not just within quotation marks!" There was a test with a
`let 次(...)` in it, and one line in the reference. It has a page now,
[names.md](documents/names.md), which it shares with `_`, and a pet peeve of its
own, in which a piece of sushi costs 300.

One thing had been missing in plain sight. "Our code samples have so few
`return`s, so few that users almost mistake Tsugi does not support it", said Dan.
"Though I love `return`-free style other users may not. Show them they can use it
if they want." The README had none at all. Now its `fizzbuzz` is there twice, the
tour and flowcontrol.md have pairs of functions that do the same, and
[return.tsugi](examples/return.tsugi) is a whole program of them. Nothing had to
be built: `return` had worked everywhere all along, and nobody had said so.

"Release 0.6.7", said Dan, and all of it went out on the same day as 0.6.6.

What was left for 0.6.8 was again seven things, found by writing small programs
as someone new to tsugi would. "Fix all seven", said Dan. The first had been
caused by the release before. [names.md](documents/names.md) had just told
everyone that a type may be called `T犬`, and `T犬.name` stopped the program: the
name of a type had been Bytes since before there was a Text, and nobody had asked
one for a name past ASCII. It is a Text now. The second had been caused by the
same release as well. Its samples say that `return` may be written, and whoever
writes `let area(w:F64, h:F64) { return w * h }` has forgotten the `:F64`; the
compiler said that the value "must be ()", which is true and no help. It says
what to write now. So a page or a sample is a test of its own: it sends people
where none had been.

While the suites ran, Dan asked a question that went back to the beginning: "Can
the Tsugi compiler compile "an ordinary" wasm that provides library for JS
(That's what wasm was originally for)?" It could not. Every file came out as a
program, even one with nothing in it but an `export let`, and brought sixteen
imports for a host to fill. One of those programs, cut down by hand to a single
function on floats, was 534 bytes, imported nothing, and told JavaScript that 3
by 4 is 12. "Write the plan", said Dan, and it is in [TODO.md](TODO.md), for
0.7.0. It left one thing open: what to do with an exported function that
JavaScript cannot call, a generic one or one that takes a closure. "Make it an
error", said Dan.

"Release 0.6.8 first then start working on 0.7.0 with --lib", Dan went on, and so
it was done.

The first step was to leave out what a program does not reach, and the second
`tsugi build --lib`, which turns each `export let` into a function that
JavaScript calls: a library of one function on floats came to 55 bytes, and
imports nothing.

"Using `+` to join traits is illogical", said Dan next. "`+` is rather
associated with logical OR than logical AND", and `trait Shape: Named + Textable`
should be `trait Shape: Named & Textable`. So it is, wherever traits are joined:
a type has to be both. An old `+` is an error that says to write `&`.

"Start on `--lib --js`", said Dan. It writes two files more: `shapes.js`, which
JavaScript imports as if there were no wasm, and `shapes.d.ts`, its types. What
converts a `Text` or a `BigInt` is in the module, so the JavaScript is short: for
one function on floats it is a few lines, which open the file, and what it holds
beyond that is cut out of the host, only as much as the library asks for. An
`async let` gives a Promise, and one that goes wrong rejects its own and leaves
the library as it was. The example is the Mandelbrot set: tsugi works out the
pixels, and a page of sixty lines shows them.

"Release 0.7.0", said Dan. The question that led to it, whether tsugi could make
"an ordinary" wasm, was asked while the suites of 0.6.8 ran.

What was left for 0.7.1 was seven things, most of them in the libraries that
0.7.0 had brought the same day. "Fix all seven", said Dan. A BigInt too large
for an `I64` came in as another number, since WebAssembly takes the lowest 64
bits and says nothing; now it is a `TypeError`, as a `Text` that is a number is.
An `export let pi = 3.14` had been left out without a word, though Dan had said
"Make it an error" of functions that JavaScript can't call: a value is given out
now, a function in a variable as well, and what can't be is an error. Default
values work from JavaScript, and `&`, which joins traits since 0.7.0, joins them
in an `extend` too. An eighth turned up in a library made to test the seven. The
tool that cuts out of the host what a library needs took the name in
`...bytes(at, n)` for a field, after a dot, and left `bytes` behind.

One thing more had come up: a library that goes wrong while it is being opened
said "unreachable" and nothing else. "Fix the message first", said Dan. Such a
module was stopped before it was made, with its message inside and nobody to ask
for it. The JavaScript file runs the top of the files itself now, once the module
is there.

Dan asked: "Detach the BigInt benchmarks from README.md to bigint.md. Add ruby
and python to the benchmark. Keep the table concise like general.md. just put
the relative scores." Claude moved them to
[bigint.md](benchmark/bigint.md), wrote the same work in Python and Ruby, and
made the table one of ratios to the JavaScript engine's time. The old runner had
stopped working, since a `BigInt` as text now ends in `n`, and its products and
quotients of 2000 bits were too few to time; both were put right. Built with
`--js`, tsugi is faster than Python and Ruby at all of the work. With its own
`BigInt`, in V8, it is slower than they are at most of it.

"Release 0.7.1", said Dan, on the day of 0.7.0. It is mostly about the libraries
that 0.7.0 brought: what they give out, what they take, and what they say when
it goes wrong.

Six things were left for 0.7.2, found by trying some fifty small programs. "Fix
all six", said Dan. `tsugi run` had one explanation for every program that
wasmtime stops with the status 134, calls that nest too deeply, and an array of
a thousand million numbers got it as well. Claude let the program look before it
makes an array, so that it says itself what is wrong and at which line, in a
JavaScript engine too, whose limit is a quarter of wasmtime's. Text in a program
for wasmtime goes without the look: joining Texts is in nearly every program,
`say("hello")` had grown by more than half, and there the memory ends first. A
library built into another directory finds its JavaScript modules, a path may
stand in double quotes, and the tour tells of libraries.

"Release 0.7.2", said Dan. It mends what 0.7.1 got wrong or said badly, and it
is the first whose tour tells of libraries for JavaScript.

Two hundred small programs later there were eight things for 0.7.3, and "Fix all
eight", said Dan. One was of 0.7.2 itself: it took the path of a module in
double quotes, but the part of the compiler that looks for URLs to fetch had not
been told. Another had been there for long: `I64(hex: "12")` was 12, the name
dropped in silence, and the two compilers did not even agree on it. The rest
were messages that said what was wrong and not what to do. While they were being
mended, one of them found a mistake that Claude had just made in the compiler.

"Release 0.7.3", said Dan. It fetches a module whose URL is in double quotes,
and its messages say what to write, and not only what is wrong.

Nine things were left for 0.7.4. "Fix all nine", said Dan, and asked for one
more: "Add `fn(_:T):R { body }` form of function declaration which means the
argument is accessible only positionally." The reason was a hole that the
constructors had: "some functions especially constructors need `fn(_:T)`,
`fn(formA:T)`, and `fn(formB:T)` can't tell the difference from the type
signatures alone." So a parameter written `_` is given by its place and is `$0`
in the body, and one constructor of a type may do without a name.

Four of the nine were of `eval`. One had looked small, a closure that a function
gives back and that no longer changed its variable; behind it was a larger one,
that a closure in a function declared `var` lost what it changed of `self` even
while the function ran.

Dan also asked: "Why not use `Complex` in `examples/mandelbrot`?" There was a
reason, though nobody had written it down: it was ten times slower. Most of that
was in `Complex` itself, whose product made five values to give back one. Now it
makes one, and the example says `z = z * z + c`.

The closures had one more thing to show. In a program, not in `eval`, one that
a function declared `var` gave back could change a copy of the variable, though
the copy was a `let`. "Fix it", said Dan. The copy is only made when something
changes, and the closure went on changing in place long after the function that
allowed it had ended. Now the two part when it ends: the variable is its
caller's and the closure has its own. The compiler looks first at whether any
closure can be left, so `xs.map { .n += $0 }` costs what it did.

"Release 0.7.4", said Dan. It has the parameter with no name, and a closure that
outlives its function no longer reaches into a variable that is not its own.

One thing was left of that in `eval`: what a closure changed of a top-level
variable, or of a field, while a function ran on it. "Fix it", said Dan again.
To know what `eval` should do, Claude asked compiled programs, and one of the
answers was wrong. A copy of the whole, taken while a part of it was being
changed, went on changing with the part. The function had marked the part, and
nobody had marked what it was in. Then Claude had programs written at random,
calls inside of calls, and compared the two. They found a second mistake of that
kind, and a third, after Claude had written here that there were no more. A
fourth was among the differences that Claude had put down to a rule in the
documents without looking at each.

"Release 0.7.5", said Dan. It has nothing new to write: a copy stays as it was
when it was taken, and `eval` keeps what a closure changes.

Asked what was left for 0.7.6, Claude wrote some 360 small programs of the kind
that a newcomer might, and counted what went wrong. The two compilers never
disagreed, but six things were not as they should be. "Fix all six", said Dan.
Most were places where one rule had not met another: a function may end in a
command, but not an `async` one; a field may have a default, but not an empty
map if its key was a type parameter; `if let` takes any pattern, but a tuple in
an optional had to be written `.some((a, b))`, though a bare name had
not. The one thing that was missing outright was `F64::parse`.

"Release 0.7.6", said Dan. A tuple in an optional is taken apart where it is
found, a text is read as a float or is `nil`, and an error says more of what to
write.

Asked what was left for 0.7.7, Claude found six things again, and "Fix all six",
said Dan again. Two were places where tsugi was stricter than it had to be. A
default could not name the parameter before it, so `h:F64 = w` was an error, and
of two functions in a body the first could not call the second. Now it can, and
a value that a default uses is still worked out once, and in its turn. Two were
gaps: `find` and `includes` were an array's and not a set's, and some
messages said what was wrong and not what to write. One was a comma that the two
compilers complained of in different words. The last was time: the standard
library had grown past what fits in the heap that the compiler begins with, and
so the smallest program paid for a collection of garbage.

"Do we support Memory64?", asked Dan, now that Safari has it. tsugi did not, and
it would have gained nothing: its values are in the engine's own heap, and the
memory is where bytes wait for the host. "Write the plan. We will use it
conservatively. We will use it only when we need it", said Dan, for movies in
the browser and, outside of it, for "large files like *.iso and llm weights".
Measuring moved the plan. An `.iso` needs a file that is read in pieces, and no
large memory at all. A memory of 32 bits, which every engine has, goes to 4 GiB,
four times as far as an array in a browser. So the 64 bits come third, as an
option, for what does not fit in that. It is in [TODO.md](TODO.md).

"Release 0.7.7", said Dan. A default sees what comes before it, functions in a
body see each other, and `find` and `includes` are every sequence's.

"Start on File", said Dan, of the first step of that plan. A `File` is opened,
and each piece of it is asked for by its place, `f.read(at: 32768, count: 2048)`.
It has no position that moves along, so two parts of a program can read one file
and not disturb each other. Its size is an `I64`, as every count in tsugi is, and
so 4 GiB is a place like any other. The hosts in JavaScript had held every file
whole, and now open it. The test is a file of 5 GiB with nothing in it but at
three places, which wasmtime, Deno, Node and Bun each write and read, and which
takes next to no room.

Did it have something like `.chunk(size:)`, asked Dan, to read it chunk by chunk
in a `for`? It had not, and a file that is read in order is what most programs
want. "Add chunks", said Dan. The name is a plural, since `chunk` would be a
command, and commands change what they are called on. Each chunk is a `Result`,
for a disk may fail halfway through a file, and an end that is not the end should
not look like one.

"Start on Buffer", said Dan next, and so the second step: a `Buffer<F32>` of a
thousand million numbers, in the memory that had been a place to hand bytes to
the host. It is the first thing in tsugi that has to be given back, so what
could go wrong was thought of before what could go fast. A Buffer that was freed
has no elements, in any copy of it, and the check of an index that is there
anyway finds the mistake. It is changed through a `let`, as what a link links to
is, since its copies are one block. The first version called a function for each
element, and a `for` over one took wasmtime more than ten times as long as one
over an array. Now the compiler writes the instruction where it is used. A file
of half a gigabyte is read into a Buffer in about a tenth of a second.

Testing a `Buffer` in `eval` had turned up something older: `eval("U64::max")`
showed `-1`. The interpreter holds every integer in 64 bits, and a `Value` had
one choice for them all, an `I64`. The document of `World` even said so, as if
that made it right. "Fix the `U64::max` bug in eval", said Dan, and a `Value`
has a `.uint` now, for the numbers that no `I64` holds.

"Release 0.7.8", said Dan. A `File` is read in pieces, a `Buffer` holds up to
4 GiB of numbers, and `eval` knows how large a `U64` is.

What was left to do after that came from trying the new types on real work. The
first four bytes of nearly every file say what it is, and the next four how
long, and there was no way to read those four as a number. A log too large for
memory could be had in pieces of a million bytes, but not by its lines. "Fix all
seven", said Dan of the list. `U32(bytes: b, at: 4)` is written as
`Bytes(hex: s)` is, and `f.lines()` and `xs.chunks(size: n)` have names that
were there already, for Bytes and for files.

"Release 0.7.9", said Dan. `Bytes` have numbers in them, a `File` has lines, and
a `Buffer` can be printed.

What came next was small again: a hint that was lost when the body of a closure
needed a type, functions of a `Buffer` that walked where an array's count, and
names that an array had and a range had not. "Fix all five", said Dan. The words
of a text by their length are `words.grouped { $0.count }`, and how many there
are of each is that with `.mapValues { $0.count }`.

While that was being done, Dan had found `wasm2go`, which makes Go of
WebAssembly, and asked: "Can we use it to make Tsugi a native compiler that
compiles .tsugi to native codes including Tsugi itself?" Not as it is: it knows
no garbage collection, and there is hardly a type in a module of tsugi's without
it. But wasmtime makes native code of the same module already, and the compiler
compiled so gives the same bytes. "Mark this ambition to TODO.md", said Dan,
"but *.wasm is already doing good jobs as a 'universal binary'."

"Release 0.7.10", said Dan. Sequences come apart in groups, and what an array
could be asked for its places, a `Buffer`, a range, a map and a set can too.

After that some hundred and thirty small programs were written, of the kind that
people write in an afternoon, and none gave a wrong answer. Some were slow. A map
used as a cache was, since its first key was looked for among all that had been
removed, and so was a `Text` asked for its graphemes one by one. Others could not
be said: a function that adds up numbers of any kind had to be given a zero. "Fix
all seven", said Dan. `T(0)` is a zero of any kind now, `try m[k].ok(or: .missing)`
says why there is nothing, and a map forgets what was removed.

"Release 0.7.11", said Dan. A function of numbers makes its own, a text keeps
its place, and an optional can say why it is empty.

Once more small programs were written, a tokenizer, a tally, a header to skip,
and once more they were right where they could be said at all. What could not be
said was small and in the way: `while let .num(x) = tokens.at(i)`, since what
`at` gives may be missing; `1 | flags`, where `flags | 1` was fine;
`"+" => sum += n` without braces. "Fix all eight", said Dan. A pattern reaches into an optional by
itself now, and `lines.next()!` says in one sign that there has to be one.

"Release 0.7.12", said Dan. A pattern looks into what may be missing, a number
takes its type from either side, and any integer gives up its bits.

A hundred and fifty more small programs gave no wrong answer either, and what
was left was a list of six: a `U32` that would not be shifted by an `Int64`, a
queue that moved all of itself for each that left it, calls that nested ten
thousand deep and no deeper, `.ok(_)` where there was nothing to look at, a `reduce` that
had to be told where to begin, and a message that called `struct 点` a mistake
and did not say which. "Fix all six", said Dan. An array that is shifted keeps
where it begins now, and is a quicker queue than the linked list that was made
for the front.

"Release 0.7.13", said Dan. An array is a queue, and a function may call itself
a million times.

Two hundred and sixty small programs later there were wrong answers again,
though few: a loop up to the greatest integer that never reached it, a range too
wide to be counted, and a ball whose own area was passed over for that of any
solid. The rest was missing: `try` where no function was there to return from, a
way to remove a file, a range from 18.5 to 25. "Fix all seven", said Dan. A
trait may answer its own question now and a type may answer otherwise, and a
`main` that fails can say why.

The benchmarks of the native programs had one number that did not fit: `nbody`
took wasmtime half as long again as it had a week before. "Run the comparison",
said Dan, and it was neither wasmtime nor the weather but `xs[-1]`, which had
made every index one that might count from the end. "Build the fix." The planets
are where they were, and get there in 186 milliseconds again.

"Release 0.7.14", said Dan. A loop reaches the greatest integer, a trait answers
for those that do not, and what fails says so.

Another two hundred and twenty programs found a trait whose own `toText` nobody
heard, since every struct has one already, and two traits that both had an
answer and let the first in line give it. "Fix all five", said Dan. What was
written goes before what nobody wrote, two that disagree are asked to settle it,
and a path may be a `Text`.

"Release 0.7.15", said Dan. What a trait says is heard, and two that say
different things are asked which.

Some two hundred more programs found six things: a build that wrote the module
over the second source it was given, a function in a tuple that would not come
when called by its name, two messages without their hint. "Fix all six", said
Dan. "And start integrating tsugi-native: Remain separate projects." Five are
fixed. The sixth, memory that runs out, ends with the same status as a program
that ends itself, so tsugi can only write that down. And `tsugi build --native`
gives the module to its neighbor, if there is one.

"Release 0.7.16", said Dan. A program may go out on its own now, with the help of
the neighbor, and no source is written over on the way.

Another round of small programs found six things, among them a sum of small
numbers that `reduce` would not begin, and a killed program that went on as if
nothing had happened. "Fix all six AND start on 0.8.0", said Dan; "now that we
have tsugi-native, time is high to go beyond 0.7.x." So what had waited for a
release that may break programs begins here: a `Result` that nobody looks at is
an error, `codepoints` has the capital that the rest of the language has, and
`import`, kept "for now" since the early days, has been thanked and let go.

"How come `/expr/g` or global match is missing in RegExp?" asked Dan in the
middle of it. It is not missing but asked for by name, `matchAll` and
`replacedAll`, since how many matches are wanted is nothing that a pattern
knows. "Understood but mentioning that in the document is even more welcome."
It is mentioned.

What is left for 0.8.0 begins with the largest: an array that holds a `Circle`
beside a `Square`, `[Shape]`. "Write the plan", said Dan. It was made by hand
first, with a table of closures and an `Any`, to see that it works and what a
call costs, and then written down, with two things for Dan to decide.

"Start on step 1", said Dan, and with it both were decided: the type is written
`[Shape]`, with no word before it, and a `Circle` becomes a `Shape` where one is
wanted. The first try gave the right answers and was slow, since each change of
what is held made a copy of it first; the second was quick and forgot what a
closure did meanwhile; the third does as a plain struct does. On the way an
`Any` turned up that held another `Any`, which the document had always said
there is none of. Now there is none.

"Start on step 2", said Dan: traits with parameters, `Sequence<I64>`. It was the
smaller step, as what holds a `Shape` could simply be given the parameters that
the trait has. An array written out had to be told what it is wanted for, or
`[1, 2]` would never be a `Sequence<U8>`; and `Sequence<U8>([1, 2])` took no
notice of its `U8`, nor had `I64<Bytes>(1)` ever minded its `Bytes`. Both do
now.

"Start on step 3", said Dan: `Shape & Named`. A hidden trait that refines both
does it, so what was built for one trait serves for several. Trying first what a
trait that refines two does today showed one more thing: where each asks for an
`x` of another type, using it as a type compiled to a module that no engine
would load. Now it is an error that names the two.

"Start on step 4", said Dan, "BTW how many more steps do we have?" None: with it
an array of shapes knows whether it has a square of 2 in it, and a map has `1`,
`true` and `"x"` for keys. Two values are of one type if they have one table, so
most of the work is to compare two addresses. Where they differ it is still not
settled, as a `Shape` may have been a `Solid` first, and then an `Any` is asked.

"Check what is left to do for 0.8.0", said Dan, and then "Fix all six". The
first came of a calculator written with trait values: `.peek == "+"` was refused
where `self.peek == "+"` was not, as it had been before any of this. A `.name`
may be a choice of the union on the other side, so the checker asked that side
first, and then held `self`'s to its type. Now a choice still wins, and what
`self` has is compared as any value is. The one worth an error was
`extend [Shape]`, which gave its functions to every array there is.

"Release 0.8.0", said Dan, on the first day of the year. An array holds shapes of
any kind now, and a failure is not dropped without a word.

"Check what is left to do for the next version", said Dan, and then "Fix all
four". 0.8.0 tells whoever drops a `Result` to write `.value!`, and that then
said "`!` found nil" of a full disk; now it says that the disk is full. The
other find was older than that: `[x, 1]` compiled and `[1, x]` did not, as the
first element was settled before the second was looked at. A number has no type
of its own, so it now waits for the first thing beside it that has one.

"Release 0.8.1", said Dan, still on the first day of the year. `[1, x]` is what
`[x, 1]` is, and a full disk says that it is full.

"Check what is left to do for the next version", said Dan, and "Fix all six".
The oldest of them asked the least: whether there is a match, `re.exec(s) ==
nil`. That was refused, as two matches could not be compared, though nobody
wanted to compare two. Now `== nil` looks no further than whether there is a
value. The one that took the most was `b ? 1 : await f()`. By the time `f` has
answered, the `1` was long an `I64`, so it now waits for the answer as well.

"Release 0.8.2", said Dan, on the second day of the year. Whether there is a
value may be asked of every `T?`, and a number waits for what an `await` gives.
