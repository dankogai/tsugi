<!-- layout: title -->
# tsugi

Pet peeves, fixed one at a time.

Statically typed, garbage-collected, compiled to WebAssembly.

<!-- notes: tsugi is a small language that grew out of things that bug programmers in the languages they already use. Each slide is one such pet peeve, what tsugi does about it, and the code that shows it. Every tsugi block here compiles, and prints what the slide says. -->

---

<!-- layout: mark -->
# The mark is the name

- **次**: tsugi, "next", which the two halves of the mark read together
- **継ぎ**: tsugi too, "a join", the gap where the halves meet
- **Rectilinear**: no diagonal line anywhere, like a seal

<!-- notes: The mark is a filled square, like a seal. The vermilion left part suggests the radical 冫, its two bars split as that radical's strokes are; the indigo right part suggests 欠. Together they read 次, tsugi, and the seam between them is a 継ぎ, tsugi again, a join. assets/README.md describes it. -->

---

<!-- layout: code -->
# What it looks like

```tsugi title="fizzbuzz.tsugi"
let fizzbuzz(n:I64):Text {
  var fb = "" // type is inferred as Text
  if n % 3 == 0 { fb = fb ++ "fizz" }
  if n % 5 == 0 { fb ++=     "buzz" }
  fb.count != 0 ? fb : n.toText()
}

for s in (1...15).map(fizzbuzz) { say(s) }
```

- **Swift's** shape: `let`, `var`, types after the name
- **OCaml's** heart: unions, `match`, inference
- **JavaScript's** words: `push`, `shift`, `${}`

<!-- notes: Curly braces, and blocks, if and match are expressions. Types are written on function signatures and declarations, and inferred everywhere else. The names of things come from JavaScript and Perl, because that is what most people already know. -->

---

<!-- layout: peeve -->
# Peeve: an emoji is four long

```js title="JavaScript"
"👍🏽".length  // 4
```

```python title="Python"
len("👍🏽")  # 2
```

```tsugi title="tsugi"
let s = "👍🏽"
say(s.count)              // as a reader counts
say(s.codepoints.count)
say(s.bytes.count)
```

```text
1
2
8
```

A `Text` counts what a reader counts. Code points and UTF-8 are views, asked for by name.

<!-- notes: JavaScript counts UTF-16 code units, Python code points; neither is what a person sees. tsugi's Text answers as Swift's String does: an element is a grapheme cluster, a Grapheme. There is no UTF-16 view at all. And Bytes is a type of its own, in single quotes, so text and bytes never mix by accident. -->

---

<!-- layout: peeve -->
# Peeve: a regex that cuts a grapheme in half

```js title="JavaScript"
"👍🏽!".replace(/./u, "X")
// "X🏽!"
```

```python title="Python"
re.sub(".", "X", "👍🏽!", count=1)
# 'X🏽!'
```

```tsugi title="tsugi"
let s = "👍🏽!"
say(/./.replace(s, with: "X"))
say(/^.$/.test("e\u{301}"))
```

```text
X!
true
```

A regular expression matches graphemes as `Text` counts them, never part of one.

<!-- notes: JavaScript's /./u and Python's . match a code point, so a thumb with a skin tone, or an e with an accent written after it, comes apart. In tsugi the unit of matching is a grapheme cluster, the same Grapheme that Text counts: . is a whole grapheme, and /e/ does not match the first half of e with an accent. Bytes mode, /.../b, matches byte by byte when that is what is wanted. -->

---

<!-- layout: peeve -->
# Peeve: Unicode, but only in quotes

```perl title="Perl, without use utf8"
my $値段 = 300;
# Unrecognized character \x80
```

```python title="Python"
値段 = 300  # fine
🍣 = 300
# SyntaxError: invalid character
```

```tsugi title="tsugi"
let 値段 = ["寿司": 300]
let 🍣 = 値段["寿司"]!
let 円(額:I64):Text { `${額}円` }
say(円(額: 🍣 * 2))
```

```text
600円
```

A name is in any script, as text is: `値段`, `café`, `π` and `🍣`.

<!-- notes: tsugi is named after a Japanese word, and its source is UTF-8, so why should only what is in quotation marks be? Letters are Swift's: those of every script, and emoji. A variable, a function, a parameter and its label, a field and a choice may all be so named. A type's name begins with a capital, as Δ does; in a script without capitals one goes before it, T犬. Perl reads such names after use utf8, and Python has read letters since version 3, but no emoji; nor does JavaScript. documents/names.md has the rest, and what _ is for. -->

---

<!-- layout: peeve -->
# Peeve: sort puts 10 before 9

```js title="JavaScript"
[10, 9, 1].sort()        // [1, 10, 9]
"5" - 1                  // 4
"5" + 1                  // "51"
```

```tsugi title="tsugi"
say([10, 9, 1].sorted())
```

```text
[1, 9, 10]
```

```tsugi-error
say("5" ++ 1)
```

```text
operand of `++` must be Text, found Int64
```

<!-- notes: JavaScript sorts as text unless told otherwise, and converts as it pleases. tsugi is statically typed, so a number sorts as a number, and nothing is converted unless the program writes the conversion. ++ joins two of one kind; + is for numbers. -->

---

<!-- layout: errors -->
# Peeve: numbers that change type on their own

```tsugi-error
say(1 + 1.5)
```

```text
operand of `+` must be Int64, found Float64
```

```tsugi-error
say('a' ++ "b")
```

```text
operand of `++` must be Bytes, found Text
```

- **Sizes are in the name**: `I64`, `F64`, `U8`; no `Int` whose size is a matter of taste
- **A conversion is written**: `F64(n)`, wherever precision can change

<!-- notes: Integers and floats never mix implicitly. Every place a value can lose precision is visible in the source, as F64(n) or I64(x). The same goes for the two kinds of text: 'a' is Bytes and "a" is Text, and going from one to the other is written. -->

---

<!-- layout: peeve -->
# Peeve: undefined is not a function

```js title="JavaScript"
const ages = { ann: 31 }
ages.cat + 1   // NaN
```

```tsugi title="tsugi"
let ages = ["ann": 31, "bob": 42]
say(ages["ann"])
say(ages["cat"])
say(ages["cat"] ?? 0)
```

```text
some(31)
nil
0
```

```tsugi-error
let m = ["a": 1]
say(m["a"] + 1)
```

```text
`Int64?` has no function `plus`
```

<!-- notes: A missing key is not a mistake, so it does not trap; but it cannot be ignored either. m[k] is an Int64?, an optional, and it must be unwrapped: with ??, if let or match. There is no null that every type secretly allows. -->

---

<!-- layout: peeve -->
# Peeve: I changed b, and a changed

```python title="Python"
a = [1, 2, 3]
b = a
b.append(4)
print(a)                 # [1, 2, 3, 4]
```

```tsugi title="tsugi"
let main() {
  let a = [1, 2, 3]
  var b = a          // a copy: values do not alias
  b.push(4)
  let r = b^         // a link: this is how to share
  r^.push(5)
  say(a, " ", b)
}
```

```text
[1, 2, 3] [1, 2, 3, 4, 5]
```

Arrays, maps and structs are values, copied on write as in Swift. Sharing is written: `b^`.

<!-- notes: In most garbage-collected languages, another name for a list is the same list. In tsugi it is a copy, made only when one of them changes, so it costs nothing until then. What is meant to be shared is held through a link, T^, and every copy of a link reaches the same var. And let means it: a let is neither assigned nor changed through. -->

---

<!-- layout: quote -->
# Peeve: what do we call a pointer?

> **Dan**: C called it 'a pointer', Perl called it 'a reference' but 'pointers' is too abhorred and 'reference' refer too many things.
> So we decided to call it 'a link'.

`T^` is a link to a `T`: no arithmetic, never dangling, never `nil` unless it is `T^?`.

<!-- notes: This one is a pet peeve about words. The documents already had a reference.md, the language reference, beside Ref.md, the page about references. So the thing was renamed: a link. It is short for Link<T>, written T^, made with x^ and followed with r^. Dialogue.md has the request in Dan's words. -->

---

<!-- layout: peeve -->
# Peeve: overflow wraps around in silence

```c title="C; Java and Go wrap too"
INT64_MAX + 1  // INT64_MIN, or worse
```

```tsugi title="tsugi"
say(I64::max &+ 1)
say(I64::max.plusChecked(1))
```

```text
-9223372036854775808
err(overflow)
```

```tsugi-error
say(I64::max + 1)
```

```text
p.tsugi line 1: integer overflow
```

<!-- notes: An integer sum that does not fit stops the program on the spot, as does an index out of range. tsugi has no exceptions; a mistake in the program traps. Where wrapping is meant, as in a hash, it is written &+ and &*, as in Swift. Where bad input is ordinary, the operation returns a Result instead, like plusChecked. The trap says what was wrong and at which line. -->

---

<!-- layout: code -->
# Peeve: exceptions nobody declared

```tsugi title="read.tsugi"
match readFile('/no/such/file') {
  .ok(text) => say(text.count),
  .err(why) => say("cannot read: ", why),
}

union Shape { .circle(r:F64), .rect(w:F64, h:F64) }

let area(s:Shape):F64 {
  match s {
    .circle(r) => F64::pi * r * r,
    .rect(w, h) => w * h,
  }
}

say([Shape.circle(r: 1.0), .rect(w: 2.0, h: 3.0)].map(area))
```

```text title="prints"
cannot read: no such file or directory
[3.141592653589793, 6.0]
```

- **What can fail** says so in its type: `Result<Text, FileError>`
- **`match`** must cover every choice
- **A bug traps**; bad input is a value

<!-- notes: A file that cannot be read is not a bug in the program, so readFile returns a Result, and the program has to say what happens on .err. The reason is a FileError, a union of the reasons a program might act on. Unions and match are the same machinery the program uses for its own data. -->

---

<!-- layout: peeve -->
# Peeve: function, func, fn

```js title="JavaScript"
function square(x) { return x * x }
const speak = dog.bark
speak()  // this is undefined
```

```go title="Go"
func square(x int) int { return x * x }
```

```rust title="Rust"
fn square(x: i64) -> i64 { x * x }
```

```tsugi title="tsugi"
let square(x:I64):I64 { x * x }
var op = square    // a value
op = { $0 + 1 }    // so is this
say(op(5))

struct Dog { .name:Text }
let Dog.bark():Text { .name ++ ": woof" }
let speak = Dog(name: "Pochi").bark
say(speak())
```

```text
6
Pochi: woof
```

A function is a value, so `let` names it as any other. `{ return x * x }` is fine too.

<!-- notes: There is no fn. let add(a:I64, b:I64):I64 { a + b } is the short way to write let add:(I64, I64):I64 = { a, b in a + b }, and var instead of let means the name can be given another function later. A method is declared the same way, with the dot it is called with: let Dog.bark(). Taken without its parentheses, dog.bark is the function with the dog already in hand, where JavaScript's obj.method forgets obj unless bound by hand. -->

---

<!-- layout: peeve -->
# Peeve: generics that forget their types

```java title="Java"
<T> T zero() {
    return new T();  // error
}
List<int> xs;        // error
// T is erased, and boxed
```

```tsugi title="tsugi"
let sum<T:Integer>(xs:[T]):T {
  var total = T::fromI64(0)
  for x in xs { total += x }
  total
}
say(sum([1, 2, 3]))
say(sum([U8(200), U8(55)]))
say(sum([10n ** 30, 1n]))
```

```text
6
255
1000000000000000000000000000001n
```

Compiled for each type: nothing boxed, and `T::fromI64` is a direct call.

<!-- notes: Java erases a type parameter when the program runs, so new T() cannot be written, and an int has to be boxed to go in a List. tsugi copies a generic function for each type it is used at: sum at U8 is a function of its own, adding bytes, with nothing boxed and nothing looked up. A trait is a set of functions a type promises, static ones included, and a bound like T:Integer is how generic code may use them. Traits are not types, so there is nothing to dispatch at run time. -->

---

<!-- layout: peeve -->
<!-- left: 3.6 -->
# Peeve: compiled means no eval

```go title="Go, Rust, C"
// no eval at all:
// write an interpreter
```

```js title="JavaScript"
const double = n => n * 2
eval("double(1.5)")  // 3
// and nothing checked
```

```tsugi title="tsugi"
var w = World()
say(w.eval("let double(n:I64):I64 { n * 2 }"))
say(w.eval("double(21)"))
say(w.eval("double(1.5)"))
say(w.eval("[1, 2][2]"))
```

```text
ok(())
ok(42)
err("1:8: argument 1 of `double` must be Int64, found Float64")
err("1:1: index out of range")
```

Compiled, and still `eval`: checked as strictly, a mistake comes back as a value.

<!-- notes: A World carries the compiler's own lexer, parser and checker, and an interpreter. What eval declares stays in the World for the next eval, so a program can grow a language of its own at run time, or be a REPL. A type error and a trap are both an .err, with line and column, and the program goes on. Only a program that names World, eval or global carries it, about a megabyte more; every other program is as it would be without it. Evaluated code is interpreted, several hundred times slower than compiled code. -->

---

<!-- layout: peeve -->
# Peeve: an array that is a map in disguise

```js title="JavaScript"
const a = [10, 20, 30]
a[1.5] = "in between"
a.length        // 3
Object.keys(a)  // [..., "2", "1.5"]
```

```php title="PHP"
$a = [10, 20, 30];
$a[1.5] = "in between";
// 1.5 is cut to 1: 20 is gone
```

```tsugi title="tsugi"
var a = [10, 20, 30]
a[1] = 25
say(a, " ", a.count)
```

```text
[10, 25, 30] 3
```

```tsugi-error
var a = [10, 20, 30]
a[1.5] = 40
```

```text
index must be Int64, found Float64
```

An array is an array: its index is an `Int64`, from 0 to `count - 1`.

<!-- notes: In JavaScript an array is an object, and an index is a key that is a string: a[1.5] is a property that length does not count, and a["1"] is a[1]. In PHP an array is an ordered hash table, and a float key is cut to an integer, so a[1.5] writes over a[1]. In tsugi an index of another type is an error, and one out of range traps, with the file and line, and ends the program with the status 70. A map is a map, written [K:V]. -->

---

<!-- layout: peeve -->
# Peeve: keys that must be strings

```js title="JavaScript"
const o = {}
o[[192, 168, 0, 1]] = "router"
Object.keys(o)  // ["192,168,0,1"]
const m = new Map()
m.set([192, 168, 0, 1], "router")
m.get([192, 168, 0, 1])  // undefined
```

```python title="Python"
{[192, 168, 0, 1]: "router"}
# TypeError: unhashable type: 'list'
```

```tsugi title="tsugi"
var hosts:Hash<[U8], Text> = [
  [192, 168, 0, 1]: "router",
  [10, 0, 0, 1]: "gateway"
]
say(hosts[[10,0,0,1]])
say(hosts)
```

```text
some("gateway")
[[192, 168, 0, 1]: "router", [10, 0, 0, 1]: "gateway"]
```

A key is anything `Hashable`: a number, a text, an array, a set, a tuple.

<!-- notes: An object's key is a string, so an array as a key becomes "192,168,0,1", and two arrays that are not the same object are two keys of a Map. Python asks for a tuple instead of a list. In tsugi a key is any value of a type that is Hashable, compared by what it holds: integers and floats, Text and Bytes, arrays, sets, tuples and maps of those, and a type of your own with a hashValue. Map is its name; Dictionary and Hash are other names of it, for those who know it by Swift's or by Perl's and Ruby's. -->

---

<!-- layout: peeve -->
# Peeve: a map in a different order every run

```go title="Go"
m := map[string]int{
    "pear": 1, "apple": 2, "fig": 1,
}
for k, v := range m {
    fmt.Println(k, v)
}
// a new order each run, on purpose
```

```tsugi title="tsugi"
var seen:[Text:I64] = [:]
for w in ["pear", "apple", "fig", "apple"] {
  seen[w] = (seen[w] ?? 0) + 1
}
say(seen)
```

```text
["pear": 1, "apple": 2, "fig": 1]
```

A map keeps its keys in the order they were set.

<!-- notes: Output that depends on a hash function's whim makes programs hard to test, and compilers above all: tsugi's compiler is tested by comparing its output byte for byte. So a map remembers the order its keys came in, as JavaScript's Map and Python's dict do. It is written in tsugi itself, in core, on arrays and the Hashable trait. -->

---

<!-- layout: peeve -->
# Peeve: a set spelled as an array

```python title="Python"
{3, 1, 4, 5}
{}            # a dict, not a set
set([3, 1, 4, 5])
# reads as a set of one list
```

```swift title="Swift"
let s: Set = [3, 1, 4, 5]
// an array, without ": Set"
```

```js title="JavaScript"
new Set([3, 1, 4, 5])
```

```tsugi title="tsugi"
let primes = [2:, 3:, 5:, 7:]
var seen:[I64:] = [:]
seen.push(3)
seen.push(4)
say(primes & seen)
```

```text
[3:]
```

```tsugi-error
say(Set([3, 1, 4, 5]))
```

```text
`Set(xs)` of an array is not the set of its elements: that is `Set(...xs)`
```

A set is a map with no values: `[3:, 1:]`, of type `[I64:]`. Any language with map literals could have it.

<!-- notes: Every other language borrows the array's brackets and then has to be told that it is a set: Swift by a type annotation, JavaScript and Python by a constructor that takes an array. Python's set([3, 1, 4, 5]) even reads like a set with one element, the list. Python does have {3, 1, 4, 5}, but {} is an empty dict, so the empty set has no literal. tsugi writes a set as a map whose values are left out, [3:, 1:], its type as [I64:], and the empty one as [:]. It needs nothing that a map literal does not already have, so it could be adopted anywhere, as JSON was. Set(a, b) is the set of those values, and Set(...xs) that of an array's elements. -->

---

<!-- layout: code -->
# Peeve: node_modules

```tsugi title="tools.tsugi"
use { CSV } from './modules/csv.tsugi'

let main() {
  let text = "lang,year\ntsugi,2026\nC,1972\n"
  match CSV::records(text) {
    .ok(rows) => for r in rows {
      say(r["lang"] ?? "", " ", r["year"] ?? "")
    },
    .err(why) => say(why),
  }
}
```

```text title="prints"
tsugi 2026
C 1972
```

- **A module is a file**, by path or by URL: no registry, no manifest
- **Fetched once** into `.tsugi/`, and `tsugi.lock` holds it to its bytes
- **No `use *`**: a bare name is the file's own, or one it lists

<!-- notes: From anywhere, use { CSV } from 'https://raw.githubusercontent.com/dankogai/tsugi/main/modules/csv.tsugi' works the same way. bin/tsugi fetch gets it once, and the build needs no network after that. The compiler itself does no fetching: it is a WASI program with no network to reach. modules/ holds CSV and SemanticVersion, small examples of how a module is written. -->

---

<!-- layout: cards -->
# Peeve: it works on my machine

- **wasmtime**: `bin/tsugi run hello.tsugi`, the default, WASI
- **Deno, Node, Bun**: `bin/tsugi run --js`, with the engine's `BigInt` and `Promise`
- **A browser**: the same module, by `host/tsugi.js`
- **JavaScript**: `use { now():Float64 } from './clock.js'`, typed where it is used
- **`Sys`**: what the program can learn of where it runs
- **Native code**: `bin/tsugi build --native`, by [tsugi-native](https://github.com/dankogai/tsugi-native)

One backend, WebAssembly, so one compiled module runs on all of them.

<!-- notes: There is one code generator, and it writes WebAssembly with GC. wasmtime makes native code of that as it runs it, and tsugi-native, a project of its own, makes a program that needs no wasmtime. With --js, the program may also use JavaScript's BigInt, which is several times faster than tsugi's own, its Promise and fetch, and the functions of a JavaScript module, declared with their types where they are used. -->

---

<!-- layout: stats -->
# Peeve: a compiler you cannot rebuild

- **2** compilers: stage0 in TypeScript, and tsugi in tsugi
- **0** bytes of difference between the wasm they write
- **1** wasm file to start from: `bootstrap/tsugi.wasm`

The compiler builds itself, and that build builds itself again, the same to the byte, in CI.

- **bootstrap/test.sh** needs wasmtime alone
- **stage0** keeps the grammar free to change

<!-- notes: stage0 is about 20,000 lines of TypeScript, and the compiler in tsugi about 25,000 lines of tsugi. Both must write byte-identical WebAssembly, the same tokens, trees and errors, for every program in the repository. Anyone with wasmtime can build the compiler from bootstrap/tsugi.wasm and check that it builds itself. stage0 stays, because the grammar may still change and something must compile the change first. -->

---

<!-- layout: stats -->
# Made in a dialogue

- **11** days, from 2026-12-05
- **232** commits, most of them one request each
- **1,085** golden tests, with wasmtime and three JavaScript engines

> "Dan asks and decides; Claude builds."

Dialogue.md tells every request in order, in the words it was asked in. design.md says what the decisions came to.

<!-- notes: tsugi was designed by Dan Kogai and written with Claude Code, a request at a time. Kelvin, a quieter alternative to C, is grown the same way by another instance. The 1,085 are bootstrap/test.sh's, run with wasmtime, Deno, Node and Bun; stage0's own suite runs 1,073 more checks that compare the two compilers. -->

---

<!-- layout: steal -->
# Stolen, on purpose

> **[Pablo Picasso](https://www.google.com/search?kgmid=%2Fm%2F060_7&q=picasso+great+artist+steal+meaning+pablo+picasso)**: Good artists copy; great artists steal.

- **Swift**: `let`, `var`, `T?`, `if let`, `$0`, a closure after the call, `&+`, `Grapheme`
- **OCaml**: unions, a `match` that covers every choice, types inferred
- **Rust**: `trait`, `Result`, generics compiled for each type
- **JavaScript**: `push` and `shift`, `${}`, `42n`, `/regexp/`, a map in the order it was set
- **Perl**: regular expressions as PCRE has them, `(*SKIP)` and callouts included
- **Next**: whatever a great language does better tomorrow

So we stole as much as we could from great languages, and will go on stealing.

<!-- notes: The line is usually attributed to Picasso; T. S. Eliot wrote a close cousin, "Immature poets imitate; mature poets steal". tsugi invents as little as it can. Where a great language already found the answer, tsugi takes it, names and all, so that what a reader already knows carries over. design.md says, decision by decision, where each one came from. -->

---

<!-- layout: try -->
# Try it

```sh
git clone https://github.com/dankogai/tsugi
cd tsugi
bin/tsugi run examples/quine.tsugi
bin/tsugi --version
sh bootstrap/test.sh
```

- **Needs**: wasmtime; Deno, Node or Bun for `--js`
- **Status**: 0.7.15, so anything may still change
- **To read first**: `documents/tour.md`
- **In VS Code**: `editors/vscode`, syntax coloring
- **License**: MIT

<!-- notes: The compiler is itself a WASI program, kept built in the repository, so wasmtime is all it takes. documents/ has a tour, a reference, and a page for each type, and every example in them is compiled and checked. -->

---

<!-- layout: closing -->
# Bring your pet peeves

github.com/dankogai/tsugi

MIT License

<!-- notes: Thank you. Questions, and pet peeves, welcome. -->
