# A tour of tsugi

tsugi is a statically typed, garbage-collected language with algebraic data
types, pattern matching and type inference, compiled to WebAssembly. This
tour walks through it by example. For the exact rules see
[reference.md](reference.md).

To run a program, save it as `hello.tsugi` and, from the `stage0` directory:

```bash
deno task tsugi0 run hello.tsugi
```

## Hello

```tsugi
fn main() {
  print("hello, world");
}
```

```text
hello, world
```

A program starts at `main`, which takes nothing and returns nothing. `print`
writes one value and a newline. Comments run from `//` to the end of the line.

## Values and variables

```tsugi
fn main() {
  let answer = 42;            // Int64, inferred
  let ratio: F64 = 1.5;       // an annotation is allowed, rarely needed
  let ok = answer > 40 && ratio < 2.0;
  let name = "tsugi";

  var count = 0;              // `var` can be assigned to, `let` cannot
  count = count + 1;

  print(answer);
  print(ratio);
  print(ok);
  print(name);
  print(count);
}
```

```text
42
1.5
true
tsugi
1
```

The basic types are `Int64`, `Float64`, `Bool` and `Bytes`. `I64` and `F64`
are shorter names for the two number types. Integers and floats never mix in
one operation; [numbers.md](numbers.md) has the details.

`let` and `var` can also stand outside any function. Such a variable is made
once, before `main` runs, and every function in the file can use it:

```tsugi
let keywords = ["fn", "let", "var"];
var errors = 0;

fn complain(what: Bytes) {
  errors = errors + 1;
  eprint(what);
}

fn main() {
  print(len(keywords));
  complain("oops");
  print(errors);
}
```

```text
3
1
```

They are made from top to bottom, so one can be built from those above it,
but not from those below.

## Functions

```tsugi
fn square(n: I64): I64 {
  n * n
}

fn describe(n: I64): Bytes {
  if n < 0 {
    return "negative";
  }
  if n == 0 { "zero" } else { "positive" }
}

fn main() {
  print(square(7));
  print(describe(-3));
  print(describe(0));
}
```

```text
49
negative
zero
```

Parameter types are always written. The return type follows the parameter
list; leave it off for a function that returns nothing. The value of a
function is the value of its body's last expression, written without a
semicolon, or whatever a `return` hands back earlier.

## Everything is an expression

Blocks, `if` and `match` all produce values, so they can go anywhere a value
can.

```tsugi
fn main() {
  let n = 7;
  let size = if n < 10 { "small" } else { "large" };
  let cube = {
    let sq = n * n;
    sq * n
  };
  print(size);
  print(cube);
}
```

```text
small
343
```

A semicolon turns an expression into a statement and discards its value. That
is the whole rule: `{ a; b }` has the value of `b`, and `{ a; b; }` has none.

## Loops

```tsugi
fn main() {
  var i = 0;
  var total = 0;
  while true {
    i = i + 1;
    if i > 10 { break; }
    if i % 2 == 1 { continue; }
    total = total + i;
  }
  print(total);
}
```

```text
30
```

`while` is the only loop so far.

## Algebraic data types and `match`

A `type` with capitalized alternatives is an algebraic data type. Each
alternative is a constructor, with or without fields.

```tsugi
type Shape {
  Circle(I64),
  Rect(I64, I64),
  Empty,
}

fn area(s: Shape): I64 {
  match s {
    Circle(r) => 3 * r * r,
    Rect(w, h) => w * h,
    Empty => 0,
  }
}

fn main() {
  print(area(Circle(2)));
  print(area(Rect(3, 4)));
  print(area(Empty));
}
```

```text
12
12
0
```

`match` must cover every case, and the compiler says which one is missing.
Patterns nest, and can hold literals, names to bind, and `_` for "anything":

```tsugi
type Expr {
  Num(I64),
  Add(Expr, Expr),
  Mul(Expr, Expr),
}

fn simplify(e: Expr): Expr {
  match e {
    Add(Num(0), x) => simplify(x),
    Mul(Num(1), x) => simplify(x),
    Mul(Num(0), _) => Num(0),
    other => other,
  }
}

fn eval(e: Expr): I64 {
  match e {
    Num(n) => n,
    Add(a, b) => eval(a) + eval(b),
    Mul(a, b) => eval(a) * eval(b),
  }
}

fn main() {
  print(eval(simplify(Add(Num(0), Mul(Num(1), Num(9))))));
  print(eval(Mul(Add(Num(1), Num(2)), Num(5))));
}
```

```text
9
15
```

## Records

A `type` with lower-case fields is a record.

```tsugi
type Point { x: I64, y: I64 }

fn add(a: Point, b: Point): Point {
  Point { x: a.x + b.x, y: a.y + b.y }
}

fn main() {
  let p = Point { x: 1, y: 2 };
  let q = add(p, Point { y: 20, x: 10 });   // any order, all fields
  print(q.x);
  print(q.y);

  q.x = 0;                                  // fields can be assigned
  print(q.x);
}
```

```text
11
22
0
```

## Generics

Types and functions can take type parameters. You never write the type
arguments at a use; they are inferred.

```tsugi
type Option<T> { None, Some(T) }

type Pair<A, B> { first: A, second: B }

fn swap<A, B>(p: Pair<A, B>): Pair<B, A> {
  Pair { first: p.second, second: p.first }
}

fn or_else<T>(o: Option<T>, fallback: T): T {
  match o {
    Some(x) => x,
    None => fallback,
  }
}

fn main() {
  let p = swap(Pair { first: 1, second: "one" });
  print(p.first);
  print(p.second);
  print(or_else(Some(5), 0));
  print(or_else(None, "nothing"));
}
```

```text
one
1
5
nothing
```

## Traits

A trait names functions that a type may promise to have. `impl` keeps the
promise for one type, and a bound such as `T: Show` lets a generic function
rely on it.

```tsugi
type Point { x: I64, y: I64 }
type List<T> { Nil, Cons(T, List<T>) }

trait Show {
  fn show(x: Self): Bytes;
}

impl Show for Bool {
  fn show(b: Bool): Bytes { if b { "yes" } else { "no" } }
}

impl Show for Point {
  fn show(p: Point): Bytes {
    if p.x == 0 && p.y == 0 { "origin" } else { "a point" }
  }
}

impl<T: Show> Show for List<T> {
  fn show(l: List<T>): Bytes {
    match l {
      Nil => "nil",
      Cons(head, tail) => show(head) ++ ", " ++ show(tail),
    }
  }
}

fn loud<T: Show>(x: T): Bytes {
  show(x) ++ "!"
}

fn main() {
  print(show(true));
  print(loud(Point { x: 0, y: 0 }));
  print(show(Cons(true, Cons(false, Nil))));
}
```

```text
yes
origin!
yes, no, nil
```

`show` is an ordinary function, called as `show(x)`; which impl runs is
settled by the type of `x` when the program is compiled. The impl for
`List<T>` covers every list whose elements can be shown, and asking for
`show` of a list of something else is a compile error.

### The standard traits

Three traits come with the language, and three familiar things are written
in terms of them:

| Trait  | Its function                  | Behind                    |
| ------ | ----------------------------- | ------------------------- |
| `Eq`   | `eq(a: Self, b: Self): Bool`  | `==` and `!=`             |
| `Ord`  | `lt(a: Self, b: Self): Bool`  | `<`, `>`, `<=` and `>=`   |
| `Show` | `show(x: Self): Bytes`        | `print`                   |

Numbers, `Bool`, `Bytes` and arrays of them already implement all three.
Implement them for a type of your own and the operators and `print` work on
it, and on arrays of it.

```tsugi
type Version { major: I64, minor: I64 }

impl Eq for Version {
  fn eq(a: Version, b: Version): Bool {
    a.major == b.major && a.minor == b.minor
  }
}

impl Ord for Version {
  fn lt(a: Version, b: Version): Bool {
    if a.major != b.major { a.major < b.major } else { a.minor < b.minor }
  }
}

impl Show for Version {
  fn show(v: Version): Bytes { show(v.major) ++ "." ++ show(v.minor) }
}

fn largest<T: Ord>(xs: Array<T>): T {
  var best = xs[0];
  var i = 1;
  while i < len(xs) {
    if xs[i] > best { best = xs[i]; }
    i = i + 1;
  }
  best
}

fn main() {
  let old = Version { major: 1, minor: 9 };
  let new = Version { major: 1, minor: 10 };
  print(new);
  print(old < new);
  print([old, new] == [old, new]);
  print(largest([old, new]));
  print(largest(["fig", "pear", "apple"]));
  print("v" ++ show(new));
}
```

```text
1.10
true
true
1.10
pear
v1.10
```

`show` is also how a number becomes text: `show(42)` is `"42"`.

## Functions as values

Functions can be passed, returned and stored. A lambda is written with `fn`
and no name, and usually needs no types because they come from where it is
used. A lambda can use the `let` variables and parameters around it.

```tsugi
fn twice(f: fn(I64): I64): fn(I64): I64 {
  fn(x) { f(f(x)) }
}

fn adder(n: I64): fn(I64): I64 {
  fn(x) { x + n }
}

fn double(x: I64): I64 { x * 2 }

fn main() {
  let add10 = adder(10);
  print(add10(5));
  print(twice(double)(3));          // a named function is a value too
  print(twice(fn(x) { x - 1 })(0));
}
```

```text
15
12
-2
```

## Bytes and arrays

Text is `Bytes`: a sequence of bytes, not of characters. There is no Unicode
`String` type yet, and the name is reserved for one. `Array<T>` holds any
number of values of one type. Both share the same handful of operations.

```tsugi
fn sum(xs: Array<I64>): I64 {
  var total = 0;
  var i = 0;
  while i < len(xs) {
    total = total + xs[i];
    i = i + 1;
  }
  total
}

fn main() {
  let xs = [3, 1, 4, 1, 5];
  print(len(xs));
  print(xs[2]);
  print(sum(xs ++ [9, 2, 6]));
  print(sum(slice(xs, 1, 3)));

  let squares = array(5, fn(i) { i * i });
  print(squares[4]);

  xs[0] = 100;                 // arrays can be stored into
  print(sum(xs));

  let s = "hello, world";
  print(len(s));
  print(s[0]);                 // a byte: an Int64 from 0 to 255
  print(slice(s, 7, 12) ++ "!");
  print(len("次"));            // three bytes of UTF-8
  print(s == "hello, " ++ "world");
}
```

```text
5
4
31
5
16
111
12
104
world!
3
true
```

Arrays, `Bytes` and records are references: assigning one to another name
does not copy it, and a change made through one name is visible through the
other.

## Growing arrays, and maps

`push` adds to the end of an array and `pop` takes from it. A `Map<K, V>`
takes keys to values; it is written like an array with a `:` in each entry,
and read and written with `[ ]`.

```tsugi
fn main() {
  // An array grows at its end.
  let words: Array<Bytes> = [];
  push(words, "one");
  push(words, "two");
  push(words, "one");
  print(words);
  print(pop(words));
  print(len(words));

  // A map takes keys to values.
  let ages = ["ann": 31, "bob": 27];
  ages["cy"] = 5;
  ages["ann"] = 32;
  print(ages);
  print(ages["bob"]);
  print(ages["zed"]);
  match ages["ann"] {
    Some(age) => print(age + 1),
    None => print("who?"),
  }
  remove(ages, "bob");
  print(keys(ages));
  print(len(ages));

  // An empty map needs its type said.
  let seen: Map<I64, Bool> = [:];
  seen[42] = true;
  print(has(seen, 42));
}
```

```text
[one, two, one]
one
2
[ann: 32, bob: 27, cy: 5]
Some(27)
None
33
[ann, cy]
2
true
```

Reading a map gives an `Option`, because the key may not be there. A map
remembers the order in which its keys were first set. Keys can be integers,
`Bool`, `Bytes`, arrays of those, or any type that implements the standard
traits `Hash` and `Eq`.

## Input

A program reads three things: standard input, its command line, and files.

```tsugi
fn count_lines(text: Bytes): I64 {
  var n = 0;
  var i = 0;
  while i < len(text) {
    if text[i] == 10 { n = n + 1; }
    i = i + 1;
  }
  n
}

fn main() {
  let names = args();
  if len(names) == 0 {
    print(count_lines(input()));
    return;
  }
  var i = 0;
  while i < len(names) {
    match read_file(names[i]) {
      Some(text) => print(names[i] ++ ": " ++ show(count_lines(text))),
      None => print(names[i] ++ ": cannot read"),
    }
    i = i + 1;
  }
}
```

```bash
printf 'a\nb\n' | deno task tsugi0 run count.tsugi
```

```text
2
```

```bash
deno task tsugi0 run count.tsugi main.ts nothing.txt
```

```text
main.ts: 64
nothing.txt: cannot read
```

- `input()` is everything left on standard input, as `Bytes`.
- `args()` is the command line as an `Array<Bytes>`, without the program's
  own name.
- `read_file(path)` is an `Option<Bytes>`: `Some(contents)`, or `None` if
  the file cannot be read. `Option<T>` is a standard type, declared as
  `type Option<T> { None, Some(T) }`.

## Output

`print` writes to standard output. `eprint` does the same to standard error,
`write_file` writes a whole file, and `exit` ends the program with a status
for whoever ran it.

```tsugi
fn main() {
  let names = args();
  if len(names) != 2 {
    eprint("usage: copy FROM TO");
    exit(2);
  }
  let text = match read_file(names[0]) {
    Some(t) => t,
    None => {
      eprint("cannot read " ++ names[0]);
      exit(1)
    }
  };
  if !write_file(names[1], text) {
    eprint("cannot write " ++ names[1]);
    exit(1);
  }
}
```

`exit` never returns, which is why the `None` arm above can end in it where
`Bytes` is expected. `write_file` replaces the file if it exists and returns
whether it worked.

`write` and `ewrite` are `print` and `eprint` without the newline, for
output that is put together a piece at a time.

## Text

Text is `Bytes`, and a handful of standard functions take it apart and put
it together:

```tsugi
fn main() {
  let config = "name = tsugi\nstage = 0\n";
  let rows = lines(config);
  var i = 0;
  while i < len(rows) {
    let pair = split(rows[i], "=");
    let key = trim(pair[0]);
    let value = trim(pair[1]);
    match parse_int(value) {
      Some(n) => { write(key ++ " is the number "); print(n + 1); }
      None => { print(key ++ " is the text " ++ value); }
    }
    i = i + 1;
  }
  print(find(config, "stage"));
  print(starts_with(config, "name"));
  print(join(["a", "b", "c"], "-"));
}
```

```text
name is the text tsugi
stage is the number 1
Some(13)
true
a-b-c
```

`find` and `parse_int` answer with an `Option`, since the part may not be
there and the text may not be a number.

## Modules

Every file is a module. `import` brings in another file from the same
directory, and its contents are then written with the module's name in front.

`geometry.tsugi`:

```tsugi
type Point { x: I64, y: I64 }

type Shape {
  Dot(Point),
  Rect(Point, Point),
}

fn area(s: Shape): I64 {
  match s {
    Dot(_) => 0,
    Rect(a, b) => (b.x - a.x) * (b.y - a.y),
  }
}
```

`main.tsugi`:

```tsugi
import geometry;

fn main() {
  let origin = geometry.Point { x: 0, y: 0 };
  let r = geometry.Rect(origin, geometry.Point { x: 3, y: 4 });
  print(geometry.area(r));
  match r {
    geometry.Rect(_, far) => print(far.x),
    geometry.Dot(_) => print("a dot"),
  }
}
```

```text
12
3
```

## Where next

- [reference.md](reference.md) states every rule.
- [numbers.md](numbers.md) covers integers, floats and how floats are
  written and read as text.
- [roadmap.md](roadmap.md) lists what tsugi does not have yet. The big ones
  are `for` loops over a common notion of sequence, and a Unicode `String`.
