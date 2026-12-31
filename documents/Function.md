# Function

A function is a value, so `let` declares it, as it declares every other
value. Its type is written `(A, B):R`: what it takes, a colon, and what it
returns.

```typescript
let add(a:I64, b:I64):I64 { a + b }

let greet(name:Text) { say("0: ", "hello, " ++ name) }

let main() {
  say("1: ", add(1, 2))
  greet("tsugi")
  let f = add
  say("2: ", f(3, 4))
  say("3: ", typeOf(add))
}

let typeOf<T>(x:T):Text { T.name }
```

```text
1: 3
0: hello, tsugi
2: 7
3: (Int64, Int64):Int64
```

- Parameters always have types. The result's type follows the parameters;
  without one the function returns nothing, which is the type `()`.
- The value of the body's last expression is the result, or whatever a
  `return` hands back earlier. A `return` may stand at the end too:
  `let add(a:I64, b:I64):I64 { return a + b }` is the same `add`. See
  [flowcontrol.md](flowcontrol.md#with-return-or-without).
- A program is the statements at the top of its file, run in order. A
  file with none starts at `let main() { ... }` instead.

## Closures

A function without a name is written in braces. It is the same thing: the
declaration above is the short way to write a name, a type and a closure.

```typescript
let add(a:I64, b:I64):I64 { a + b }
let plus:(I64, I64):I64 = { a, b in a + b }
let sum = { (a:I64, b:I64):I64 in a + b }
let total:(I64, I64):I64 = { $0 + $1 }

let main() {
  say("0: ", add(1, 2))
  say("1: ", plus(1, 2))
  say("2: ", sum(1, 2))
  say("3: ", total(1, 2))
}
```

```text
0: 3
1: 3
2: 3
3: 3
```

| Written                      | Is a function                                    |
| ---------------------------- | ------------------------------------------------ |
| `{ x, y in body }`           | of `x` and `y`, their types from where it stands |
| `{ (x:T, y:U):R in body }`   | of `x` and `y`, with the types stated            |
| `{ (x, y) in body }`         | the first again: any of the types may be left out |
| `{ ((a, b), c) in body }`    | of a tuple and `c`, the tuple [taken apart](#a-parameter-taken-apart) |
| `{ body }`                   | of `$0`, `$1`... as many as `body` uses         |
| `{ () in body }`             | of nothing, said outright                        |

Types that are not written come from where the closure is used: the type
of the variable it is given to, the parameter it is passed for, or what is
done with it.

```typescript
let apply(f:(I64):I64, x:I64):I64 { f(x) }

let each(xs:[I64], f:(I64):()) {
  for x in xs { f(x) }
}

let main() {
  say("0: ", apply({ x in x * 2 }, 21))
  say("1: ", apply({ $0 + 1 }, 41))
  each([1, 2], { say("2: ", $0 * 10) })
  each([3], { x in
    let y = x * x
    say("3: ", y)
  })
  say("4: ", array(4, { $0 * $0 }))
}
```

```text
0: 42
1: 42
2: 10
2: 20
3: 9
4: [0, 1, 4, 9]
```

A closure called right where it is written has the types of what it is
given. One with a name has one type for good, as any variable does, so its
types are written if they are not to be `Int64`:

```typescript
let main() {
  say("0: ", { x in x * x }(2))
  say("1: ", { x in x * x }(2.5))
  say("2: ", { $0 * $0 }(2n))
  let square = { (x:F64) in x * x }
  say("3: ", square(2.5))
}
```

```text
0: 4
1: 6.25
2: 4n
3: 6.25
```

### A parameter taken apart

A parameter of a closure that is a tuple may name its members, in parentheses
of their own, and one that is a struct its fields, as they are named after
`let`. The parentheses around the parameters are written too: `{ (a, b) in
... }` takes two values, and `{ ((a, b)) in ... }` one tuple of two.

```typescript
struct Point { .x:I64, .y:I64 }

let main() {
  let stock = [("apple", 3), ("pear", 5)]
  say("0: ", stock.map { ((name, n)) in `${n} of ${name}` })
  say("1: ", stock.reduce(0) { (sum, (_, n)) in sum + n })
  say("2: ", [Point(1, 2), Point(3, 4)].map { (Point(x, y)) in x * y })
  let less = { ((a, b):(I64, I64), by:I64):I64 in a - b - by }
  say("3: ", less((9, 2), 3))
}
```

```text
0: ["3 of apple", "5 of pear"]
1: 8
2: [2, 12]
3: 4
```

- `_` in place of a name takes none, and parentheses nest.
- Its type, where it has to be written, comes after the whole.
- It is not a `var`, has no default value and is not variadic.
- A function declared with its name does not take one: write
  `let (a, b) = pair` in its body.

## A closure after the call

When the last argument of a call is a closure, it may be written after
the parentheses instead of inside them. If it is the only argument, the
parentheses may go as well.

```typescript
let each(xs:[I64], f:(I64):()) { for x in xs { f(x) } }
let twice(f:():()) { f(); f() }

let main() {
  let squares = array(5) { i in i * i }
  say("0: ", squares)
  each(squares) { x in
    if x > 3 { say("1: ", x) }
  }
  twice { say("2: ", "hi") }
  say("3: ", array(3) { $0 + 1 }.count)
}
```

```text
0: [0, 1, 4, 9, 16]
1: 4
1: 9
1: 16
2: hi
2: hi
3: 3
```

- `array(5) { i in i * i }` is `array(5, { i in i * i })`, and
  `twice { ... }` is `twice({ ... })`.
- Only one closure follows a call, the last argument. Any other stays
  inside the parentheses: `pick(flag, { "yes" }) { "no" }`.
- The `{` is on the line where the call ends. On a line of its own,
  braces are a statement of their own.
- Where a `{` begins a body, it does that: in the condition of an `if`
  or `while`, and in what a `for` or `match` goes over, the closure
  stays inside the parentheses, `if holds(xs, { $0 > 3 }) { ... }`, or the
  whole call is put in parentheses.
- What is called is a name, `f { }`, a function of a value or of a
  type, `xs.each { }`, `Box::of(3) { }`, or `$`.
- So is a type: `Iterator<I64> { ... }` makes an iterator of the closure, and
  `Button(title: "OK") { ... }` a struct whose last field the closure is. After
  `Point { x: 1, y: 2 }` there are names, and those are the fields.

## An operator as a function

An operator alone, where an argument goes, is the function of its two values:
`+` is `{ $0 + $1 }`. So it is between other brackets and commas, and after a
`=`.

```typescript
let main() {
  let xs = [3, 1, 2]
  say("0: ", xs.reduce(0, +))
  say("1: ", xs.sorted(by: >))
  say("2: ", ["a", "b"].reduce("", ++))
  let ops:[Text:(I64, I64):I64] = ["+": +, "-": -, "*": *]
  say("3: ", ops["-"]!(5, 3))
  let either:(Bool, Bool):Bool = (||)
  say("4: ", either(false, true))
  let add:(I64, I64):I64 = +
  say("5: ", add(1, 2))
}
```

```text
0: 6
1: [3, 2, 1]
2: ab
3: 2
4: true
5: 3
```

- It may be any operator between two values, one of
  [your own](operators.md#your-own-operators) too, but `...` and `..<`.
- Elsewhere it is in parentheses, `(||)` above. The types come from where it is
  wanted, as those of `{ $0 || $1 }` do.
- An operator before or after a value is written as a closure: `{ -$0 }`.
- The number that `reduce` begins with is of the type that the function wants:
  `xs.reduce(0, +)` of a `[U8]` is a `U8`, and
  `xs.reduce(0) { $0 + I64($1) }` an `I64`.
- Floats begin with a float: `[1.5, 2.5].reduce(0.0, +)`. With `0` it is an
  error that says so, for `0` is an integer.

## `$0`, `$1`, and `$`

In a closure that names no parameters they are `$0`, `$1` and so on. It
takes as many as the highest one it uses, or as many as are wanted of it
if that is more, so parameters at the end can simply be ignored.

`$` alone is the function it is written in, and `$(...)` calls it. That
is how a function with no name calls itself, as `arguments.callee` did in
JavaScript, and a declared function may do the same.

```typescript
let fib(n:I64):I64 { if n < 2 { n } else { $(n - 1) + $(n - 2) } }

let main() {
  let second:(I64, I64):I64 = { $1 }
  let seven:(I64, I64):I64 = { 7 }
  say("0: ", second(1, 2))
  say("1: ", seven(1, 2))

  let factorial:(I64):I64 = { if $0 < 2 { 1 } else { $0 * $($0 - 1) } }
  say("2: ", factorial(10))
  say("3: ", fib(20))

  let gcd:(I64, I64):I64 = { a, b in if b == 0 { a } else { $(b, a % b) } }
  say("4: ", gcd(48, 18))
}
```

```text
0: 2
1: 7
2: 3628800
3: 6765
4: 6
```

- `$0` belongs to the innermost closure, which must be one that names no
  parameters. In a declared function it is a parameter
  [written `_`](#a-parameter-with-no-name), and nothing else.
- `$` is the innermost closure, or else the declared function. In a
  function of a type, `$(...)` is called on the same `self`.
- A function declared with `let name(...)` in a body can use its name as
  well, and so can the closures inside it.
- So can a closure that is the value of a variable, `let name = { ... }`
  or `var name`, in a body or at the top of a file: inside it the
  variable's name is the closure. A function declared with
  [`var`](#var), `var name(...) { ... }`, is such a variable.

```typescript
let main() {
  let fact(n:I64):I64 { if n < 2 { 1 } else { n * fact(n - 1) } }
  say("0: ", fact(10))

  let gcd = { a, b in if b == 0 { a } else { gcd(b, a % b) } }
  var down:(I64):I64 = { n in if n == 0 { 100 } else { down(n - 1) } }
  let kept = down
  down = { n in n }
  say("1: ", (gcd(48, 18), kept(3), down(3)))
}
```

```text
0: 3628800
1: (6, 100, 3)
```

### Functions that call each other

Functions at the top of a file see each other wherever they are. So do those
declared with `let` in a body, one right after another:

```typescript
let main() {
  let even(n:I64):Bool { if n == 0 { true } else { odd(n - 1) } }
  let odd(n:I64):Bool { if n == 0 { false } else { even(n - 1) } }
  say("0: ", even(10), " ", odd(10))
}
```

```text
0: true false
```

- Another statement between the two ends that: the first may use a variable, and
  the second one that is not made yet. The message then says that the name is
  declared further down.
- It is so for functions declared with `let`, `async` or not, and not for those
  declared with `var` or closures that a variable holds.

## Function types

| Written          | Is the type of a function                          |
| ---------------- | -------------------------------------------------- |
| `(A, B):R`       | from an `A` and a `B` to an `R`                    |
| `(A):()`       | from an `A`, returning nothing                     |
| `():R`           | from nothing to an `R`                             |
| `(A):(B):R`      | from an `A` to a function from a `B` to an `R`     |
| `(A):R?`         | from an `A` to an optional `R`                     |
| `((A):R)?`       | that may be missing                                |
| `[(A):R]`        | in an array                                        |
| `[((A, B):R)]`   | of two or more, in an array: `[(A, B):R]` is a map |

```typescript
let adder(n:I64):(I64):I64 { { $0 + n } }

let compose(f:(I64):I64, g:(I64):I64):(I64):I64 { { x in g(f(x)) } }

let main() {
  let add2 = adder(2)
  let steps:[(I64):I64] = [add2, { $0 * 10 }, adder(-1)]
  var x = 1
  for step in steps { x = step(x) }
  say("0: ", x)
  say("1: ", compose(add2, add2)(0))
  say("2: ", adder(1)(1))

  let maybe:((I64):I64)? = .some(add2)
  if let f = maybe { say("3: ", f(40)) }
  say("4: ", typeOf(steps))
}

let typeOf<T>(x:T):Text { T.name }
```

```text
0: 29
1: 4
2: 2
3: 42
4: [(Int64):Int64]
```

Inside brackets a colon is a map's, and `[(A, B):R]` is the
[map](Dict.md) whose key is the tuple `(A, B)`. So an array of functions
of two parameters or more takes parentheses of its own, `[((A, B):R)]`.
One type in parentheses, or none, is no key that anyone writes, so
`[(A):R]` and `[():R]` are arrays of functions as they stand. The
parameters of a function type have no names.

## A name is the function

`f` is a function and `f()` is what it returns, for every function there
is. A function of a type is a value under its full name, `Counter::from`
below. After a value, the name of one of its functions is that function with
the value already in hand; one that takes the value is a closure,
`{ $0.trimmed() }`, since `Text::trim` would be of the type, and `trim` is of a
value. The name of a type is not a function, though `Point(1, 2)` calls one of
its [constructors](struct.md#constructors): give `{ Point($0, $1) }` instead.

```typescript
struct Counter { .n:I64 = 0 }

var Counter.bump(by:I64):I64 {
  .n += by
  .n
}

let Counter::from(n:I64):Counter { Counter(n) }

let main() {
  let show:(Text):() = say
  show("say is a value")

  var c = Counter()
  let bump = c.bump                 // the `bump` of this counter
  bump(5)
  say("0: ", bump(1))

  let counters = [7, 8].map(Counter::from)   // of the type
  say("1: ", counters.map { $0.n })
  say("2: ", ["a", "b"].map { $0.uppercased() })  // of each value
}
```

```text
say is a value
0: 6
1: [7, 8]
2: ["A", "B"]
```

## What a closure can use

A closure may use the parameters and variables around it. A `let` and a
parameter cannot change, so the closure keeps a copy of each. A `var` it
shares with the function it is written in: what either assigns to it, the
other sees, even after that function has returned. A `var` made anew each
time round a loop is a new one each time, so a closure made in one turn
keeps its own. A top-level variable is not copied. There is one of it, and a
closure reads and assigns it like any other function.

```typescript
var calls = 0

let counted(f:(I64):I64):(I64):I64 {
  { x in
    calls += 1
    f(x)
  }
}

let main() {
  var base = 10
  let addBase:(I64):I64 = { $0 + base }
  base = 20
  say("0: ", addBase(1))

  var steps = 0
  let step = { steps += 1 }
  step()
  step()
  say("1: ", steps)

  let double = counted({ $0 * 2 })
  say("2: ", double(double(3)))
  say("3: ", calls)
}
```

```text
0: 21
1: 2
2: 12
3: 2
```

`self` of a function declared `var` is shared with the closures in it for as
long as the function runs. It belongs to the variable that the function was
called on, so a closure that is left when the function has ended has a value of
its own from then on. The variable does not change with it, nor does it with
the variable:

```typescript
struct Tally { .n:I64 = 0 }

extend Tally {
  var .addAll(xs:[I64]) { xs.each { .n += $0 } }
  var .counter():():I64 { { .n += 1; .n } }
}

extend Array<T> {
  let .each(f:(T):()) { for x in self { f(x) } }
}

let main() {
  var tally = Tally()
  tally.addAll([1, 2, 3])
  say("0: ", tally.n)

  let next = tally.counter()
  say("1: ", next(), " ", next(), " ", tally.n)

  var count = tally.n
  let shared = { count += 1; count }
  say("2: ", shared(), " ", shared(), " ", count)
}
```

```text
0: 6
1: 7 8 6
2: 7 8 8
```

What else changes the variable while the function runs, as a closure that the
function was given, changes `self` too. A copy taken meanwhile is one, of the
variable or of what it is part of, and does not change any more:

```typescript
struct Point { .x:I64 = 0, .y:I64 = 0 }
struct Shape { .at:Point = Point() }

extend Point {
  var .right(then:():()) {
    .x += 1
    then()
    .x += 1
  }
}

let main() {
  var shape = Shape()
  var copies:[Shape] = []
  shape.at.right({
    copies.push(shape)
    shape.at.y += 5
  })
  say("0: ", shape)
  say("1: ", copies)
}
```

```text
0: Shape(at: Point(x: 2, y: 5))
1: [Shape(at: Point(x: 1, y: 0))]
```

To share one value between a closure and other code, capture a `var`, as
`shared` does, or hold it through a [link](Link.md).

`return` in a closure leaves the closure, not the function around it.

## `var`

`var` in place of `let` makes a variable that holds a function and can be
given another one of the same type later, at the top of a file or in a
body.

```typescript
var report(what:Text) { say("0: ", "note: " ++ what) }

let main() {
  report("starting")
  report = { warn("error: " ++ $0) }
  report("this goes to standard error")

  var step(x:I64):I64 { x + 1 }
  say("1: ", step(1))
  step = { $0 * 100 }
  say("2: ", step(1))
}
```

```text
0: note: starting
1: 2
2: 100
```

## `var` parameters

A parameter is a `let` unless it is declared `var`. One declared `var` is
the caller's variable: the call is given it as `var x`, and what the
function does to it, the caller sees.

```typescript
let plusequal(var n:Int64, m:Int64) { n += m }
let swap(var a:I64, var b:I64) { (a, b) = (b, a) }

let main() {
  var x = 1
  plusequal(var x, 2)
  say("0: ", x)
  var y = 10
  swap(var x, var y)
  say("1: ", [x, y])
  var xs = [1, 2, 3]
  swap(var xs[0], var xs[2])
  say("2: ", xs)
}
```

```text
0: 3
1: [10, 3]
2: [3, 2, 1]
```

- A closure in the function shares the parameter with it while it runs. One
  that is left when the call has ended goes on with a local `var` it was
  given; of an element, a field or a top-level `var` it has a copy of its own,
  as of [`self`](#what-a-closure-can-use).
- `var` is written at the call as well as in the declaration, so that
  what a call may change can be seen where it is made. Leaving it out,
  or writing it for a parameter that is not declared `var`, is an error.
- What is given is a variable: a local `var`, `var x`; what a
  [link](Link.md) links to, `var r^`; or an element or a field of a
  variable, `var xs[i]` or `var p.x`, including a top-level `var`. A
  `let` is not given, nor a literal or what a call returns.
- An element, a field or a top-level `var` is worked on as a copy, which
  is put back when the call returns. Each index in it is worked out once,
  before the call. What reads the variable itself while the call runs may find
  it as it was or as it is by then, and what changes it then may be lost.
- A function that needs to change a value of its own is given a `let`
  and makes a `var` of it: `var x = n`.
- `let n:I64` may be written for a parameter, and means what `n:I64`
  does.
- It is part of the function's type, written as in the declaration:
  `(var I64, I64):()`. A closure given where such a function is wanted
  has its parameters `var` as the type says, and a trait's function and
  the one that implements it agree on it.
- A closure declares one in either form: `{ (var n:I64) in ... }`, or
  `{ var total, x in total += x }` with each name on its own.
- A `var` parameter has no default value, and a variadic parameter is not
  declared `var`.

## Default values

A parameter may have a default value, and a call may then leave it out.

```typescript
let greet(name:Text, greeting:Text = "hello", mark:Text = "!"):Text {
  greeting ++ ", " ++ name ++ mark
}

var served = 0

let ticket():I64 {
  served += 1
  served
}

let queue(number:I64 = ticket()):Text { "number " ++ number.toText() }

let Text.wrap(left:Text = "(", right:Text = ")"):Text {
  left ++ self ++ right
}

let orElse<T>(x:T?, other:T? = nil):T? {
  if let found = x { .some(found) } else { other }
}

let main() {
  say("0: ", greet("tsugi"))
  say("1: ", greet("tsugi", "hi"))
  say("2: ", greet("tsugi", "hi", "?"))
  say("3: ", queue())
  say("4: ", queue(40))
  say("5: ", queue())
  say("6: ", "x".wrap())
  say("7: ", "x".wrap("["))
  say("8: ", orElse(Option.some(1)))
}
```

```text
0: hello, tsugi!
1: hi, tsugi!
2: hi, tsugi?
3: number 1
4: number 40
5: number 2
6: (x)
7: [x)
8: some(1)
```

- The parameters with a default come last, and arguments are left out
  from the end: `greet("tsugi", "hi")` leaves out `mark`. To give `mark`
  without `greeting`, [name it](#arguments-by-name):
  `greet("tsugi", mark: "?")`.
- The value is worked out at each call that leaves the argument out:
  `queue()` takes a new ticket every time, and `queue(40)` takes none.
- It sees what the top of the file sees, and the parameters before its own,
  as [below](#a-default-that-uses-a-parameter).
- Functions of a type have them too, as `wrap` has.
- A closure that a `let` names has them too: see
  [below](#a-closure-with-a-name).
- A function as a value has none: after `let g = greet`, `g` takes all three
  arguments.

### A default that uses a parameter

A default may use the parameters before it.

```typescript
let area(w:F64, h:F64 = w):F64 { w * h }

let slice(xs:[I64], from:I64 = 0, to:I64 = xs.count):[I64] { xs[from ..< to] }

let main() {
  say("0: ", area(3.0), " ", area(3.0, 4.0))
  say("1: ", slice([1, 2, 3]), " ", slice([1, 2, 3], 1), " ", slice([1, 2, 3], to: 2))
}
```

```text
0: 9.0 12.0
1: [1, 2, 3] [2, 3] [1, 2]
```

- It is what the call gives for that parameter, or that one's own default.
  Each is worked out once, in the order of the parameters.
- It does not see the parameters after it: `let f(a:I64 = b, b:I64 = 1)` is an
  error. In a function of a type it does not see `self`.
- A parameter hides a top-level variable of its name from the defaults after it.
- So it is with the fields of a [struct](struct.md#defaults), which have their
  dots there, and with those of a [choice](union.md#named-fields).

## Arguments by name

An argument may be given by the name of its parameter. Named arguments
come in any order, and the ones not given take their defaults.

```typescript
let box(width:I64, height:I64, depth:I64 = 1):Text {
  width.toText() ++ "x" ++ height.toText() ++ "x" ++
    depth.toText()
}

let greet(name:Text, greeting:Text = "hello", mark:Text = "!"):Text {
  greeting ++ ", " ++ name ++ mark
}

let repeat(times:I64 = 2, each:(I64):() = { _ in }) {
  for i in 0 ..< times { each(i) }
}

let main() {
  say("0: ", box(width: 1, height: 2))
  say("1: ", box(depth: 3, height: 2, width: 1))
  say("2: ", box(1, depth: 3, height: 2))
  say("3: ", greet("tsugi", mark: "?"))
  say("4: ", greet(greeting: "hi", name: "tsugi"))
  repeat(times: 3) { print($0) }
  say("")
}
```

```text
0: 1x2x1
1: 1x2x3
2: 1x2x3
3: hello, tsugi?
4: hi, tsugi!
012
```

- Arguments without a name come first and go to the first parameters;
  after the first name, the rest are named. A closure after the call
  goes to the first parameter not yet given: `each`, above.
- A name the function has no parameter of is an error, and so is a
  parameter given twice, or one given nothing that has no default.
- The arguments are worked out in the order of the parameters, whatever
  the order they are written in.
- A variadic function takes none by name.

A closure that a `let` names takes them too, by the names it gives its
parameters: see [below](#a-closure-with-a-name).

### A parameter with no name

A parameter of a declared function that is written `_` is given by its place
and in no other way. The body calls it by its place as well: the first
parameter is `$0`, the second `$1`.

```typescript
let scaled(_:F64, by:F64 = 2.0):F64 { $0 * by }
let between(_:I64, _:I64, step:I64):[I64] {
  ($0 ..< $1).stride(by: step).toArray()
}

struct Angle { .radians:F64 }
extend Angle {
  let ::(_:F64):Self { Self(radians: $0) }
  let ::(degrees:F64):Self { Self(radians: degrees * F64::pi / 180.0) }
  let ::(turns:F64):Self { Self(radians: turns * F64::pi * 2.0) }
}

let main() {
  say("0: ", scaled(1.5), " ", scaled(1.5, by: 10.0))
  say("1: ", between(0, 10, step: 4))
  say("2: ", Angle(1.0) == Angle(degrees: 180.0 / F64::pi))
  say("3: ", Angle(degrees: 180.0) == Angle(turns: 0.5))
}
```

```text
0: 3.0 15.0
1: [0, 4, 8]
2: true
3: true
```

- It is for a value whose name would say nothing, and for
  [constructors](struct.md#constructors), which are told apart by the names of
  their parameters alone: one of them may have none.
- The number counts every parameter, so of `f(x:I64, _:I64)` the second is `$1`.
  One that has a name is called by it: `$0` there is an error that says `x`.
- A closure inside the function has a `$0` of its own. To use the function's
  there, give it a name first: `let x = $0`.
- The body names no parameters, as that of any declared function:
  `let f(_:I64):I64 { x in x }` is an error.
- A function of a type, a subscript, a `set` and an operator may have them too:
  `get ([_:I64]):Text { .rows[$0] }`. `self` is not counted.
- `_` in a closure, `{ _, x in x }`, is a parameter that is not used, and has
  no `$0`.

## Spreading a sequence

The arguments of a variadic parameter may be what a sequence holds. `...xs`
gives each of the elements of `xs` as an argument of its own, as in JavaScript:

```typescript
let sum(xs:I64...):I64 {
  var total = 0
  for x in xs { total += x }
  total
}

let main() {
  let xs = [3, 1, 4]
  say("0: ", sum(...xs))
  say("1: ", sum(1, ...xs, 2, ...xs))
  say("2: ", sum(...1 ... 10))
  say("3: ", [0, ...xs], [...xs:], ["a": 1, ...["b": 2]])
  say("4: ", ...xs)
}
```

```text
0: 8
1: 19
2: 55
3: [0, 3, 1, 4][3:, 1:, 4:]["a": 1, "b": 2]
4: 314
```

- It goes where any number of values may: among the arguments of a variadic
  parameter or field, those of `say` and `Set`, and in the brackets of an
  [array](Array.md#spreading), a [map](Dict.md) or a [set](Set.md). Anywhere
  else it is an error: `f(...xs)` of `let f(a:I64, b:I64)` too, since how many
  there are is known only when the program runs.
- `xs` is any [sequence](Sequence.md). A map spreads into a map alone, and
  `...m.toArray()` is its pairs.
- `...` takes all that follows, up to the comma: `...a ++ b` is `...(a ++ b)`,
  and `...1 ... 3` is 1, 2 and 3.
- `...3` is elsewhere the [range](Range.md#one-end) with no start. In
  those places it takes parentheses: `say((...3))`, `[(...3)]`. `xs[...3]` is
  an index, and needs none.

## A closure with a name

A closure that a `let` names is called as a declared function is. Its
arguments may be given by name, its last parameters may have default values,
and the very last may be variadic:

```typescript
let hypotenuse = { (x:F64, y:F64 = 4.0) in sqrt(x * x + y * y) }

let sum = { (xs:I64...) in xs.reduce(0) { $0 + $1 } }

let main() {
  say("0: ", hypotenuse(3.0), " ", hypotenuse(y: 12.0, x: 5.0))
  say("1: ", sum(), " ", sum(1, 2, 3), " ", sum(...[4, 5], 6))

  let minus = { a, b in a - b }
  say("2: ", minus(b: 1, a: 5))

  var calls = 0
  let tag = { (name:Text, n:I64 = { calls += 1; calls }()) in
    name ++ n.toText()
  }
  say("3: ", tag("a"), " ", tag("b", 9), " ", tag("c"))

  let power(base:I64, times:I64 = 2):I64 {
    if times == 0 { 1 } else { base * power(base, times - 1) }
  }
  say("4: ", power(5), " ", power(times: 10, base: 2))
}
```

```text
0: 5.0 13.0
1: 0 6 15
2: 4
3: a1 b9 c2
4: 25 1024
```

- So is a function declared with `let` in a body, as `power` is.
- A parameter with a default is given its type, `y:F64 = 4.0`.
- In a body a default sees what is there, as the closure does, `calls` above,
  and the parameters before it. It is worked out at each call that leaves the
  argument out.
- All this is the variable's and no part of the function's type: that of
  `hypotenuse` is `(F64, F64):F64`, and that of `sum` `([I64]):I64`. So no
  other value has it, and after `let f = minus` it is `f(5, 1)`.
- A closure that is anything else, a `var`, which may be given another
  function, an argument, a field, or one called where it is written, has
  no default value and is not variadic: writing one there is an error.
- One with `$0` and `$1` has no names to call it by.

## What only a declaration can do

A closure's type has no room for type parameters: which function it is would
not be known until it is given a value. So a generic function is declared, at
the top of a file or for a type.

```typescript
let id<T>(x:T):T { x }

let first<T>(xs:[T], other:T):T {
  if xs.count > 0 { xs[0] } else { other }
}

let main() {
  say("0: ", id(1), " ", id("one"))
  say("1: ", first(["a", "b"], "none"))
  say("2: ", first([], 0))
  let pick:([Text], Text):Text = first
  say("3: ", pick([], "empty"))
}
```

```text
0: 1 one
1: a
2: 0
3: empty
```

A generic function is still a value: where it is used, it is the function
at the types wanted there.

## Functions of a type

A type is given a function by writing the type before the name. With a
dot the function is called on a value, which is `self` in its body; with
`::` it belongs to the type itself. Properties and variables are given
the same way, and `extend` holds several at once.

```typescript
struct Point { .x:I64, .y:I64 }

let Point.plus(other:Point):Point { Point(.x + other.x, .y + other.y) }
let Point::diagonal(n:I64):Point { Point(n, n) }
get Point.norm:I64 { .x * .x + .y * .y }
let Point::origin = Point(0, 0)

let Text.shout():Text { self ++ "!" }
get Int64.isEven:Bool { self % 2 == 0 }

extend Point {
  let .scaled(k:I64):Point { Point(.x * k, .y * k) }
  let ::unit():Point { Point(1, 1) }
}

let main() {
  let p = Point::diagonal(2).plus(Point::unit())
  say("0: ", p.norm)
  say("1: ", p.scaled(2).x)
  say("2: ", Point::origin.norm)
  say("3: ", "hey".shout())
  say("4: ", (4).isEven)
}
```

```text
0: 18
1: 6
2: 0
3: hey!
4: true
```

| Written                              | Gives the type                         |
| ------------------------------------ | -------------------------------------- |
| `let Type.name(a:A):R { ... }`       | a function called on a value           |
| `var Type.name(a:A):R { ... }`       | the same, which changes the value      |
| `let Type::name(a:A):R { ... }`      | a function of the type                 |
| `let Type::(a:A):Type { ... }`       | a [constructor](struct.md#constructors), `Type(a: x)` |
| `let Type::name = value`             | a variable of the type; `var` likewise |
| `get Type.name:R { ... }`            | a property, which is no function: it is read without `()` |
| `set Type.name=value:R { ... }`      | what assigning to that property does   |
| `get Type::name:R { ... }`           | a property of the type; `set` likewise |
| `let Type<T:Bound>.name ...`         | any of them, for a generic type        |

- `self` is never written among the parameters: the dot says it is there.
- A function called on a value that changes it is declared `var .name`.
  In one declared `let`, `self` is a `let`, through which nothing is
  changed, and one declared `var` cannot be called on a `let`. See
  [`let` and `var`](reference.md#let-and-var).
- Any other function of a type is declared with `let`. Which function a
  call means is settled when the program is compiled, so there is no
  `var` one.
- `extend Type:Trait { ... }` is still how a type keeps a
  [trait](trait.md)'s promise.
- The name of an argument can pick among functions of one name:
  `tank.fill(by: 5)` calls `fillBy` if the type has it, as
  `xs.prefix(while: f)` calls `prefixWhile`. Otherwise it is the name of
  a parameter. The [reference](reference.md#functions) has the rule.

See [struct.md](struct.md) for more, and [trait.md](trait.md).

## Braces as a value

Braces are always a function. To use a few statements as a value, call
the function on the spot.

```typescript
let main() {
  let n = 7
  let cube = {
    let square = n * n
    square * n
  }()
  say("0: ", cube)

  let size = match n {
    0 => "none",
    7 => {
      say("1: ", "lucky")
      "seven"
    }
    _ => "some",
  }
  say("2: ", size)
}
```

```text
0: 343
1: lucky
2: seven
```

After the `=>` of a `match`, braces hold the statements of the arm, and
are a function only if they name parameters, `=> { x in ... }`. The
bodies of `if`, `else`, `while` and `for` are not functions either.

- The name is the closure itself, not the variable. `kept` above still
  counts down to 100 after `down` is given another closure, and inside
  the closure the name is not assigned to.
- It is so only for the closure written right after the `=`, and where
  the name is nothing else already. `let twice = { twice($0) + 1 }` calls
  a function `twice` that the file declares, as it did before there was
  this.
- Closures in variables do not see one that is declared after them. Two that
  call each other are written as [functions](#functions-that-call-each-other).

## A function that remembers

`memoized` makes a function that works each result out once and keeps it in a
map. The closure it is given calls itself by its first parameter, `fib`,
which is the function that remembers:

```typescript
let memoized<Q:Hashable, R>(fun:((Q):R, Q):R):(Q):R {
  var memo:[Q:R] = [:]
  { (q:Q):R in
    if let known = memo[q] {
      known
    } else {
      let r = fun($, q)
      memo[q] = r
      r
    }
  }
}

let main() {
  let fib:(I64):I64 = memoized { fib, n in
    n < 2 ? n : fib(n - 2) + fib(n - 1)
  }
  say("0: ", fib(32))
  say("1: ", fib(90))
}
```

```text
0: 2178309
1: 2880067194370816120
```

- A closure that calls itself by `$`, or by its own name, is not helped by
  such a function: both are the closure itself, so only the first call would
  be looked up in the map, and `fib(90)` would take years.
- [memoized.tsugi](../examples/memoized.tsugi) has this, and the way to do it
  with a `var` in place of a first parameter.

## What functions do not have

- No `fn`: `let` declares, braces make.
- No names that a call must write: every argument can be given in
  order, without one.
- No overloading: one function of each name in a module, and one of each
  name on a type.
- No type parameters on a closure, and none written at a call:
  `first(xs, 0)`, never `first<I64>(xs, 0)`.
- No two closures that name each other as they are made: one of them
  is a `var`, assigned once the other is there.

The rules are stated in full in the
[reference](reference.md#function-values).
