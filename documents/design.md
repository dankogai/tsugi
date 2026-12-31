# Design

The decisions that shape tsugi, with the reasoning behind each. Some were
settled before any code was written; the rest were made as the bootstrap
compiler grew.

## The shape of the language

**Statically typed and garbage-collected.** Types are checked before the
program runs, and memory is reclaimed automatically. There is no ownership or
lifetime system to learn, and no manual freeing.

**Unions, pattern matching and inference.** tsugi sits in the
family of OCaml, Swift and Rust: data is modelled with sum types and structs,
taken apart with `match`, and the compiler works out most types itself.
Annotations are required only on function signatures and type declarations,
where they double as documentation.

**Curly braces and expressions.** The syntax is the familiar kind with
braces, but blocks, `if` and `match` are expressions, and a block's value is
its last expression. This keeps one rule in place of a distinction between
statements and expressions.

**A line is a statement.** As in Swift and Ruby, the end of a line ends a
statement, and `;` is kept only for putting two on one line. A line break
inside parentheses or brackets, or after an operator, does not count. The
one place a reader could be fooled is a second line beginning with `+`, `-`,
`(`, `[` or `.`, which starts a statement of its own instead of continuing
the line above; so an expression that merely computes a value where no value
is wanted is an error, and the mistake cannot pass quietly. For the same
reason nothing has to be written to throw a value away: where none is wanted,
what a call returns is simply dropped.

**A list may end with a comma.** Arguments, parameters, fields, array and
map entries, patterns: each may have a comma after its last item, so adding
a line to a list changes one line.

**Three words for three kinds of type.** A `struct` has all of its fields,
a `union` is one of its alternatives, and an `enum` is one of a list of
names. One word for all three (`type`) left the reader to work out which by
looking inside the braces. `union` is used rather than `enum` for
alternatives that carry values, because such a type does not enumerate
anything; `enum` is kept for the case where it does, as in
`enum Signal { .red, .yellow, .green }`, and that case gets `==`, an order, a
hash and a printed name for free. Naming an existing type is
`typealias Name = Type`, as in Swift, which says what it is: the type gets
no new name of its own, and `Name.name` is that of the type it stands for.

**Type names are capitalized; everything else is not.** A name's first letter
tells the parser and the reader what kind of thing it is, which is what makes
`Name { x: 1 }` and `Name(1)` unambiguous without declarations in scope.
A type name makes only a struct; the choices of a union are lower case,
like the fields of a struct.
Names of several words are camel case by convention, `startsWith` and
`HashTable`, so that the first letter is the only thing case is used for.

**A member is written with a dot.** `.x` inside a type's function is
`self.x`, so a struct declares its fields the same way, `.x:I64`, and a
union its choices, `.some(T)`. A choice is then matched as `.some(x)` and
made as `.some(1)` wherever its union is already wanted, as in Swift, or
as `Option.some(1)` where it is not. Because a choice belongs to its
union, two unions can use the same word, a pattern never needs the union's
name or its module's, and a lower-case name in a pattern is always a binding: the dot,
not the case of a letter, tells the two apart. `nil` is the one choice
without a dot, the empty one, and `T?` is `union Option<T> { .some(T),
nil }`.

**Short forms for what is written most.** A value that may be missing is
everywhere, so it has `if let`, `??`, `?.` and `!` beside `match`. A field that usually
starts the same way can say so once, with a default. A choice with more
than two or three fields can name them, so that two of the same type cannot
be swapped unnoticed. Each is defined by what it is short for, and adds no
new rule to the language underneath.

## One backend: WebAssembly

tsugi compiles to WebAssembly and to nothing else. Native code comes from the
wasm: a runtime compiles it, or
[tsugi-native](reference.md#native-programs), a project of its own, makes a
program of the finished module. There are no hand-written arm64 and amd64 code
generators.

- One backend is one thing to get right, test and keep working.
- WebAssembly's garbage collection proposal supplies structs, arrays and a
  collector, so tsugi's runtime contains no allocator, no collector and no
  shadow stack. A tsugi value is a WasmGC value.
- The cost is a floor on performance set by the wasm runtime, and a
  dependency on runtimes that implement WasmGC. For a young language that
  trade is easy to accept.

**No C FFI.** The outside world is reached through WASI and host imports.
Calling C would drag in C's memory model, which is exactly what compiling to
WasmGC avoids.

## Self-hosting early

The plan is to write the tsugi compiler in tsugi as soon as the language can
bear it.

- `stage0` is a bootstrap compiler in TypeScript. It emits WebAssembly text
  and does no optimization. It exists to be thrown away.
- stage0 is written as plain functions over tagged unions, with no classes
  and nothing clever, so that each file can be translated into tsugi almost
  line for line.
- Once the tsugi-written compiler can compile itself, the `.wasm` it
  produces is committed as the bootstrap, and stage0 is deleted.

Self-hosting early keeps the language honest: features are added because the
compiler needs them, and the compiler is the first large program to complain
when something is awkward.

## Generics by monomorphization

Each use of a generic function or type at a new type is compiled as a
separate copy. `length<Int64>` and `length<Text>` are two functions.

- No value is ever boxed to make it fit a generic slot, and generic code is
  as fast as code written out by hand.
- It needs nothing from the runtime: no type descriptors, no dictionaries.
- The price is code size, and one restriction: a function that calls itself
  at an ever-growing type (polymorphic recursion) would need infinitely many
  copies, so it is rejected.

Type arguments are not written at a use. Leaving them to inference removes
a syntax problem (`f<T>(x)` against `a < b`) along with the noise. They may be
written after the name of a type, which begins with a capital: before `::`,
`Complex<F32>::origin`, and where a value is made, `Set<I64>()`, as nothing else
may tell them there.

## Functions belong to types

What can be done with a value is a function of its type: `text.splitted(",")`,
`xs.push(x)`, `Int64::parse('42')`. The top level of a module is left for what
belongs to no one type, such as `print` and `main`.

- `extend` adds to any type, built-in ones included, as often as wanted, so
  a type is never closed and there is no difference between what came with
  it and what a program gave it.
- A function says whether it is called on a value by the mark before its
  name, the one it is used with: `let Point.norm()` is called as `p.norm()`
  and has `self`, `let Point::origin()` as `Point::origin()` and has none.
  There is no `static`, and `self` is never written as a parameter.
- One thing is given to a type in one line, `let Point.norm():I64 { ... }`,
  with no block around it. `extend` remains for giving several at once and
  for keeping a trait's promise, where the trait has to be named.
- The two are written differently where they are used: `.` after a value,
  `::` after a type. A reader never has to know which a name is to see which
  kind of thing is being asked for.
- Inside a function, `.x` is `self.x`. Leaving `self` out entirely would make
  a field look like a local variable; writing it in full every time is
  noise. The leading dot keeps the difference visible at the cost of one
  keystroke.
- A type has one function of each name. That keeps `x.name()` free of
  lookup rules, at the price that two traits cannot both give a type the
  same name.

## A function is a value, declared like one

There is no `fn`. `let` declares a function because a function is a value,
and a language needs one way to give a value a name:
`let add(a:I64, b:I64):I64 { a + b }` is the short way to write
`let add:(I64, I64):I64 = { a, b in a + b }`.

- A function without a name is the ordinary case, not the special one, so
  it is the light form: braces. `{ x in x + 1 }` names its parameter and
  `{ $0 + 1 }` does not bother, as in Swift.
- Braces are therefore always a function. A few statements used as a value
  are a function called on the spot, `{ ... }()`, and need no rule of
  their own.
- `$` is the function it is written in, as `arguments.callee` was in
  JavaScript. A function with no name can call itself, `$(n - 1)`, and
  recursion does not depend on what the function happens to be called.
  A function declared with a name can still use it, at the top of a file
  or in a body.
- A closure that is the last argument follows its call, as in Swift:
  `array(5) { i in i * i }`. A function that takes a function then reads
  like a statement of the language, `xs.each { ... }`. The price is that
  a `{` after a condition has to mean the body, so there the closure
  stays in parentheses.
- Parameters are `let`s. Assigning to one is nearly always a slip, and
  where it is meant, `var n:I64` says so in the one place a reader looks.
  It is a variable of the function and not a way to hand a value back.
- A program needs no `main`, as in Swift and most scripting languages: the
  statements at the top of the file being compiled are the program. A
  file that only declares starts at its `main`, which is how a program of
  several files reads best, and only the file that is run has statements,
  so importing a module never runs anything but its initializers.
- A function's type is written the way its declaration reads, parameters
  and then `:` and the result: `(I64, I64):I64`.
- The one thing only a declaration can do is take type parameters, since
  they have to be written somewhere: `let id<T>(x:T):T { x }`.
- `var` in place of `let` means what it always means: the name can be
  given another function later.

Style: no space between a name and its type, `x:I64`, which keeps a
function's type in one piece, `(I64):I64`. A space does follow the colon
after a label, a key or the name of a loop: `Point(x: 1)`, `["a": 1]`,
`outer: for ...`.

## A name is the function, parentheses call it

`f` is a function and `f()` is what it returns, for every function there
is: `print`, `Int64::parse`, `counter.bump`. A number's text takes work
to make, so it is `n.toText(radix: 16)`.

What a value simply has is a property, read without parentheses. How many
items a `Bytes`, an array or a map holds is `x.count`: the number is kept,
not counted. A property that runs code, `get Point.norm:I64 { ... }`, is
read the same way, and so is a fixed way of looking at a value:
`n.hex` is short for `n.toText(radix: 16, sign: true, prefix: true)`.

A property that runs code is no function to whoever writes `p.norm`, so it is
not declared as one. `let` and `var` declare what is kept or called, and `get`
and `set` what is worked out. A `set` looks as its use does, `set
Point.norm=n:I64 { ... }` and `p.norm = 5`, and names what it is given
itself: tsugi had Swift's `var .norm:I64 { get { ... } set { ... } }` at
first, where a getter is a `var` though it changes nothing, and `newValue`
comes from nowhere.

- A reader can tell work from a stored value at a glance: `p.x` reads a
  field, `p.norm()` runs code.
- `value.name` without the call is useful in its own right. It is the
  function with the value already in hand, ready to be passed along.
- It keeps the value. JavaScript's `obj.method` forgets `obj` unless bound
  by hand, which is a well-known trap; here the function that comes back
  always belongs to the value it was taken from.

## Traits, resolved at compile time

A trait is a set of functions a type promises to have; a bound on a type
parameter is the only way generic code can do anything with a value it knows
nothing else about.

- The word is `trait`, not `protocol`. In the languages that say `protocol`,
  a protocol is first a type whose values carry their functions with them at
  run time. tsugi's traits first constrain type parameters, and every such call
  is resolved while compiling.
- A trait can be a type too, since 0.8.0, where a program says so: `[Shape]`. A
  value of it has a table of functions beside it, made once for each type, and
  is what `Any` is with something it can do. It is written `Shape` and not
  `any Shape`, since a trait that can't be one is refused, and `T:Shape` and
  `x:Shape` are told apart by where they stand.
- A type takes on a trait with `extend Point:Textable { ... }`, which
  reads as what it does: the type gains something. The type's own parameters
  carry the bounds, `extend List<T:Textable>:Textable`, so there is no
  second parameter list to keep in step.
- The standard traits are named for what a type becomes: `Equatable`,
  `Comparable`, `Textable`, `Hashable`. The short names of other languages
  (`Eq`, `Ord`, `Show`) save letters at the cost of having to be learned.
- That fits monomorphization exactly. A generic function is already copied
  for each type it is used at, so in each copy a trait's function is just a
  direct call to that type's extension. Nothing is passed along and nothing is
  looked up.
- A trait's function becomes a function of each type that implements it,
  called like any other of the type's functions, `x.toText()`.
- A trait is extended as a type is: `extend Sequence { ... }` gives every
  sequence `map` and `filter`, written once, as Swift's protocol
  extensions do. What it gives is a generic function over `Self`, copied
  for each type like any other, so it costs nothing that a function
  written out for the type would not.
- A type's own function of the same name wins on a value of that type.
  Through a type parameter the trait's is called, since nothing there
  says the type has another. That is Swift's rule for what an extension
  adds, and it keeps every call settled where it is written.
- A trait's parameters, `Sequence<Element>`, are settled by each type and
  so follow from it, which is what Swift's associated types say. Written
  as parameters they need no new syntax: `S:Sequence<I64>` reads like any
  other type with arguments.
- A sequence hands out an iterator, and the iterator has the position.
  An array with a position of its own would let one loop disturb
  another over the same array.
- One extension per trait and type, program-wide, and extensions for generic types
  cover all their arguments. So which extension applies never depends on where
  the question is asked, and the compiler never has to choose between two.

## Operators are trait functions

`==` is `equals` of the trait `Equatable`, `<` is `less` of `Comparable`,
and `print` writes what `toText` of `Textable` returns.

- One rule covers built-in and declared types, and generic code says what it
  needs in the usual way: `T:Comparable`.
- Each trait has a single function, because traits have no default bodies
  yet. `Comparable` asks only for `less` and the other three orderings follow from it.
- Nothing is derived for a struct or a union. Two structs are equal when the
  program says so, not when their fields happen to be; an extension is a few
  lines and leaves no doubt. An `enum` is the exception, since for a list of
  names there is only one thing each trait could mean.
- It costs nothing on the types the machine compares itself: where the type
  is a number, `Bool` or `Bytes`, the compiler emits the instruction, in each
  copy of a generic function as well.

## Input comes whole

`input()` is all of standard input and `readFile(path)` all of a file.

- It is what a compiler, a filter or a test wants, and it needs no notion of
  an open file, a buffer or a position in the language.
- What is too large to come whole is a [`File`](File.md), read and written in
  pieces. It has no position either: each piece says where it is, so that two
  parts of a program that read one file do not move it under each other, and a
  piece can be asked for again.
- A piece larger than an array may be goes into a [`Buffer`](Buffer.md), the one
  thing in the language that has to be given back, by `free()`: it is outside of
  what the engine collects, and WebAssembly does not say when a value is gone.
  It is made for few large blocks and is no array, so that arrays stay values.
  Its uses are checked as an array's are, and one that was freed has no
  elements, so to forget that costs an error and never a wrong number.
- The one exception is `readLine()`, for a program that answers what it
  is told and so cannot wait for input to end. It still needs none of
  those notions: what it has read ahead is kept in `core`, out of sight,
  and `input()` gives it back with the rest.
- A file that cannot be read is not a mistake in the program, so it does not
  trap: `readFile` returns a `Result`, and the program must say what
  happens when it is an `.err`. The reason in it is a `FileError`, a union
  of the few reasons a program might act on, with the host's own number
  for the rest.
- `Option<T>`, written `T?`, is declared in tsugi like any other type. The standard names
  are ordinary declarations that every file can see, not keywords.

## Closures copy a `let` and share a `var`

A function value is a small GC struct: a reference to its code, and each
variable the body uses.

A `let` or a parameter cannot change, so a copy of it can never differ from
the original, and copying is simple and fast. A `var` can change, so a copy
could go stale: the closure shares it instead. The checker marks each `var`
that a closure uses, and such a `var` alone is kept in a box, a GC struct of
one field. The function it belongs to and every closure that uses it reach
it through the box. A `var` no closure uses stays a plain local, as fast as
before. A `var` declared in a loop gets a new box each turn, so closures
made in different turns do not share it.

Top-level variables are not captured. There is exactly one of each, so a
function value reaches it directly, and a top-level `var` is the way to share
state that changes.

## Two kinds of text

`Bytes` is an array of bytes, `[Byte]`, and a literal in single quotes is exactly
the bytes written: printable ASCII as it is, anything else as an escape.
`Text` is text that knows about Unicode, in double quotes.

For a long time there was only `Bytes`, and that was deliberate. A proper
string type has to answer hard questions about Unicode: what an element
is, what length means, what is valid. Calling a byte array `Text` would
have answered them all wrongly by accident, so the name was reserved until
there was a type that deserved it.

The answers `Text` gives are Swift's. An element is a `Grapheme`, a
grapheme cluster, because that is what a reader counts; so `count` is the
number of those, and costs a walk. Code points and UTF-8 are views, asked
for by name, and there is no UTF-16. What is in a Text is valid always:
making one of Bytes repairs or refuses. `s[n]` is the grapheme at
place `n`, found by walking there: a number is not where a grapheme is,
and the cost is stated instead of hidden behind an index type.

A `Text` is one value, as a string is in JavaScript, and nothing changes it:
it has no `push`, `sort` or `splice`. `Bytes` is `[Byte]` and nothing else,
with all of those. It was a type of its own that could not be changed until
0.5.4, and every program that worked out bytes one at a time had to go
through an array and `bytes(xs)`.

The two do not mix by accident. `'a'` is never a Text and `"a"` never
Bytes, `++` joins two of one kind, and going from one to the other is
written: `Text(bytes)`, `s.bytes`.

A template is JavaScript's, backticks and `${}`, since a language whose
functions are braces has no better use for `\(`. Only stage0 is left
behind: it has the type, which is written in tsugi, but reads no literal
of it. Its world stays ASCII, and so does the compiler's own source.

## Numbers say their size

The number types are `Int64`, `Float64` and `Float32`, with `I64`, `F64`
and `F32` as shorter aliases, and the integers of other sizes, `Int8` to
`Int32` and `UInt8` to `UInt64`, or `I8` to `U64`. There is no `Int` or
`Float` whose size depends on taste or platform.

Integers and floats never mix implicitly. A conversion is written as the
target type applied to the value, `F64(n)`, so that every place precision can
change is visible.

## Floats as text are exact

A float can be written as text and read back without changing, in either of
two forms:

- `print` writes the fewest decimal digits that read back as the same
  float, laid out as C's `%.17g`: lossless, and `0.1` for `0.1`. A whole
  number keeps its `.0`, so that `1.0` is not taken for the integer `1`.
- `.hex` writes a hex float, which is the bits themselves.

`F64(text)` reads both, as flexibly as C's `strtod`, and always produces the
nearest float. Correct rounding is not optional here: a language that cannot
round-trip its own numbers cannot be trusted with them. See
[FloatingPoint.md](FloatingPoint.md).

## One array, one map

- `[T]` grows. A language with a fixed array needs a second, growable
  type beside it at once, and then every function has to choose between
  them. Growth is at the end only, by `push` and `pop`, which is what costs
  nothing extra.
- `[K:V]` is the other collection: what JavaScript calls an object,
  Python and Swift a dictionary. It is written with brackets and colons,
  `["a": 1]`, so that the two collections read as relatives.
- `m[k]` is an `Option`. A missing key is not a mistake, so it does not trap,
  and it cannot be ignored either.
- The types met most often have short forms that look like their
  values: `[T]` beside `[1, 2]`, `[K:V]` beside `["a": 1]`, `[T:]` beside
  `[1:, 2:]`, and `T?` for a `T` that may be missing. They are spellings and
  nothing more: the types are still `Array`, `Dict`, `Set` and `Option`,
  declared and extended by name.
- A set is in practice a `[T:Bool]` whose values say nothing, so they are left
  out: `[1:, 2:]`. It is a type of its own all the same, since `s[x]` and
  `s[x] = false` would only be other ways to say `has` and `remove`.
- `Set(xs)` is not the set of the elements of `xs`, as it is in Python and
  JavaScript. `Set(3, 1)` is the set of 3 and 1, so `Set(xs)` can only be the
  set of `xs`. The elements are `Set(...xs)`, and the `...` is there to see.
- Two maps are merged by `a <| b` or `a |> b`, and not by `a | b`, as in
  Python. A key of both can have only one of the two values, so the sides are
  not alike, and the operator shows which one gives it.
- A map keeps its keys in the order they were set. Output that depends on a
  hash function's whim makes programs, and compilers above all, hard to test.
- `Dict` is written in tsugi, in `core.tsugi`, on top of arrays and the trait
  `Hashable`, which refines `Equatable`. Only its literal and its brackets are known to the compiler.
- There is no shared notion of sequence yet. `Bytes`, arrays and maps each
  answer `count` and brackets because the compiler knows the three of them;
  a trait that says what they have in common comes after self-hosting.
  Until then `for` knows arrays, `Bytes` and ranges of integers itself.
  (That trait is `Sequence` now, and a range is a value: a `Range`, which
  is one. `for` still counts through a range written in it.)

## Mutation is explicit and local

- `let` is immutable; `var` must be asked for. A `let` is neither assigned
  to nor changed through: `push`, `xs[i] = v`, `p.x = v` and a function
  declared `var .name` need a `var`. What decides is the variable a
  change goes through, not the value, which a `var` elsewhere may still
  change. The rule is about names, so it costs nothing when the program
  runs.
- Arrays, `Bytes` and structs are mutable references, like their
  counterparts in most garbage-collected languages. Operations that build a
  new sequence (`++`, `slice`) always return a fresh one, so sharing only
  happens where the program shares.
  (Not any more: arrays, structs, maps and sets are values, copied on
  write as in Swift, and `Bytes` is an array like any other; and what is meant to be
  shared is held through a [link](Link.md), `T^`.)
- Numbers, `Bool`, functions and union values cannot be changed at all.
- A top-level `let` or `var` is allowed, because a compiler is full of
  tables and counters and threading them through every function helps
  nobody. They are initialized in the order written rather than on first
  use, which keeps the order of side effects obvious. The cost is that a
  function called too early can see a variable that is not there yet.

## Modules are files

Every file is a module, and a name from another one is written with its
module in front, `geometry.area(s)`, unless the file says at its top which
names it uses bare: `use { area } from './geometry.tsugi'`. Either way a
name's origin is readable in the file that uses it, and two modules can
use the same name without any ceremony. There is no `use *`, which would
take that away: a bare name is the file's own or one the file lists.

What a file declares is its own unless it says `export`, as in JavaScript,
and that is all the access control there is. Levels between, `internal`,
`fileprivate`, `protected`, each answer a question that a file and its
`export`s already answer. A struct's fields are not hidden one by one: a
type that should keep its inside to itself is one the file does not
export, behind functions that it does. How one is made can be kept: a
[constructor](struct.md#constructors) in place of the fields is the only way
other files have, and none if it is not exported, and they change none of
the fields. And since what is exported may have only exported types in its
type, a file's own types cannot leak out through an inferred result.

A module may be at a URL, as in a browser or Deno, and no registry or
manifest stands between: the URL in the source is the whole of it. What
a browser does not have is added. The module is fetched once and kept
beside the program, so a build needs no network and does not change under
the builder's feet, and `tsugi.lock` holds each module to the bytes it
first had, so that a server cannot hand a second builder something else.
The compiler does none of the fetching. It is a WASI program with no
network to reach, and that is as it should be: compiling reads files and
writes one, and the one command that goes out says so on standard error.

A program built for a JavaScript engine may call JavaScript, and it does
so as it uses a module: `use { now():Float64 } from './clock.js'`. There
is no second kind of declaration, and no file of types beside the
JavaScript one. JavaScript has no types to check against, so the file
that uses a function says what type it uses it by, and the host holds
what comes back to that: a wrong guess is an error where it happens and
not a wrong value some time later.

- An `Int64` crosses as a BigInt, as WebAssembly itself has it, and not
  as a number: it is exact and costs nothing, and what JavaScript has as
  a number is declared `Float64` or `Int32`, which says what it is.
- A `JSValue` is any value of JavaScript's. tsugi asks whether it is a
  number, a string or another of what crosses, and calls it if it is a
  function. What an object is made of is asked of JavaScript, by a function
  declared with the type of the answer or by one that is evaluated, so the
  language needs no second way to reach into an object.
- JavaScript is evaluated by a type of its own, `JSWorld`, and not by a
  `World(lang: .javascript)`. A `World` gives a `Value`, which has no place
  for an object of JavaScript's, and a function has one type for what it
  gives. A program that evaluates only JavaScript would also have carried
  the tsugi compiler, two and a half megabytes of it, since `lang` is known
  only as it runs.
- Nothing of tsugi's own crosses but values: a `Text` is copied, and
  no array, struct or function is handed over. JavaScript cannot then
  hold a part of the program's memory or call into it when it likes.
- A function that throws, or a Promise that is rejected, ends the
  program, as a trap does. Catching either is for a later type to say.
  What is evaluated, a function that is called by `call`, and a Promise that
  is waited for by `promise()` have said so already: each is a `Result`.

## Mistakes trap

An out-of-range index, a bad slice, a float with no integer value, or an
integer sum that does not fit stops the program on the spot. tsugi has no
exceptions, and silently wrapping an index or a count or truncating a byte
would hide the bug. Where wrapping around is what is meant, as in a hash, it
is written so: `h &* 31`, as in Swift. Where bad input is ordinary rather
than a bug, the operation returns something testable instead: `F64` of
text that is not a number is `nan`, and `a.plusChecked(b)` is a `Result`.

A trap says what was wrong and at which line:
`door.tsugi line 42: index out of range`. WebAssembly's own traps know
neither, so the compiler checks first and writes the message itself; a program
carries its messages and the names of its files, and each operation that may
trap carries its line. The compiler, compiled so, is 1% larger and 4% slower.
The program then ends with the status 70, which is
`EX_SOFTWARE` in BSD's `sysexits.h`, an error inside the program: 134, what a
trap of WebAssembly gives under wasmtime, is more than a program may exit
with there.
