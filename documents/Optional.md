# Optional

`T?`, or `Option<T>`, is a `T` that may be missing: `.some(x)` with an `x`
of type `T`, or `nil`. It is an ordinary [union](union.md), declared for
every program:

```ts
union Option<T> { .some(T), nil }
```

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let main() {
  say("0: ", half(10))
  say("1: ", half(7))
  say("2: ", half(7) ?? -1)
  if let h = half(10) { say("3: ", "half is " ++ h.toText()) }
  if let .some(h) = half(7) { say("4: ", h) } else { say("5: ", "odd") }
  let words = match half(4) {
    .some(2) => "two",
    .some(n) => n.toText(),
    nil => "nothing",
  }
  say("6: ", words)
  say("7: ", half(4) == .some(2))
  say("8: ", half(3) == nil)
  say("9: ", half(3) === nil)
}
```

```text
0: some(5)
1: nil
2: -1
3: half is 5
5: odd
6: two
7: true
8: true
9: true
```

| Written                         | Does                                                   |
| ------------------------------- | ------------------------------------------------------ |
| `.some(x)` `nil`                | makes one, where a `T?` is wanted                      |
| `Option.some(x)` `Option.nil`   | makes one anywhere                                     |
| `c ? x : nil`                   | [makes one](#one-or-nil): `.some(x)` if `c`, or else `nil` |
| `match e { p => x, _ => nil }`  | [makes one](#one-or-nil) likewise                      |
| `x` where a `T?` is wanted      | [is](#where-one-is-wanted) `.some(x)`                  |
| `var name? = x`                 | [declares](#where-one-is-wanted) an optional of what `x` is |
| `e ?? other`                    | the `x` of `.some(x)`, or else `other`                 |
| `e!`                            | the `x` of `.some(x)`; a `nil` [stops the program](#the-value-for-certain-e) |
| `e?.name` `e?.f(a)` `e?[i]`     | [asks it](#asking-for-more-e) of the `x` of `.some(x)`, as an optional; `nil` if `e` is |
| `e!.name = v` `e?.name = v` `e! = v` | [changes](#changing-what-is-in-it) what is in it, where it is |
| `if let name = e { ... }`       | runs with `name` as the `x` of `.some(x)`              |
| `if let .some(p) = e { ... } else { ... }` | the same with any pattern `p`, and an `else` |
| `if let (a, b) = e { ... }`     | [takes apart](#taking-apart-what-is-in-it) the `x` of `.some(x)`, a tuple or a struct |
| `if var name = e { ... }`       | the same, with `name` a `var`                          |
| `if let _ = e { ... }`          | runs if `e` is a `.some`, whose `x` gets no name       |
| `if let name { ... }`           | is `if let name = name { ... }`                        |
| `if let a = x, let b = y { ... }` | runs if [both are](#more-than-one-condition)         |
| `while let name = e { ... }`    | runs again and again while `e` is a `.some`            |
| `match e { .some(p) => ..., nil => ... }` | one arm or the other                         |
| `try e`                         | the `x` of `.some(x)`; a `nil` is returned from the function instead |
| `e.ok(or: x)`                   | [a `Result`](#with-a-reason-okor): `.ok` of the value, or `.err(x)` |
| `e.map(f)` `e.flatMap(f)`       | [what `f` makes](#map-and-flatmap) of the `x` of `.some(x)`, as an optional; `nil` if `e` is |

- `??` works out its right side only when the left is `nil`, and groups
  right to left: `a ?? b ?? 0`. As in Swift, it binds tighter than a
  comparison, so `x ?? 0 == 0` is `(x ?? 0) == 0`.
- `x ??= y` gives `x` the value `y` where `x` is `nil`, and otherwise leaves it
  as it is and does not work out `y`. `m[k] ??= []` makes sure that the key is
  there.
- An optional is never used as its value without one of these: `half(10) + 1`
  is an error. Nor is it a condition: write `x != nil`.
- `T?` is `Equatable` when `T` is, `Hashable` likewise, so that `[I64?:]`
  is a set, and `Textable`, as `nil` or `some(x)`.
- `?` applies to the type just before it, so `(A):R?` returns an
  optional `R`, and `[T]?` is an optional array where `[T?]` is an array
  of optionals.
- `x == nil` and `x != nil` ask only whether there is a value, and so are for
  every `T?`: that of a closure, an [`Any`](Any.md), a value of a
  [trait](trait.md#a-trait-as-a-type) or a `T` of which nothing is known too.
  With anything but `nil` beside it, `==` takes a `T` that is `Equatable`.

## `nil`

`nil` is the empty choice of `Option`: wherever a `T?` is wanted, as a
declared type, a parameter, a returned value, the other side of `==` or a
pattern for an optional, `nil` is the empty optional of that type.

```typescript
let find(xs:[I64], x:I64):I64? {
  for i in 0 ..< xs.count {
    if xs[i] == x { return i }
  }
  nil
}

let show(x:I64?):Text {
  match x {
    .some(v) => "at " ++ v.toText(),
    nil => "nowhere",
  }
}

let main() {
  say("0: ", show(find([5, 6], 6)))
  say("1: ", show(find([5, 6], 7)))
  var x:I64? = nil
  say("2: ", x == nil)
  x = .some(1)
  say("3: ", x != nil)
  let n = nil
  say("4: ", n)
  say("5: ", Nil.name)
  let f:((I64):I64)? = { $0 + 1 }
  say("6: ", f == nil)
}
```

```text
0: at 1
1: nowhere
2: true
3: true
4: nil
5: Nil
6: false
```

Where nothing asks for an optional, `nil` is the one value of the standard
type `Nil`, as `nil` is of Python's `NoneType`. `let n = nil` therefore
makes a `Nil`, which is not an optional and does not become one later:
give the variable its type, `let n:I64? = nil`, or say whose `nil` it
is, `let n = Option.nil`.

- `Nil` is `Equatable`, `Comparable`, `Hashable` and `Textable`: `nil`
  equals `nil`, and prints as `nil`.
- A union of your own may have a `nil` among its choices too; `nil` is
  then that choice wherever the union is wanted. See [union.md](union.md).
- `nil` is a keyword, so it cannot name a variable.

## `try`

In a function that itself returns an optional, `try e` is the value of
`e` if there is one, and otherwise returns `nil` at once.

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let quarter(n:I64):I64? {
  let h = try half(n)
  half(h)
}

let main() {
  say("0: ", quarter(12))
  say("1: ", quarter(6))
  say("2: ", quarter(5))
}
```

```text
0: some(3)
1: nil
2: nil
```

`try` on an optional needs a function that returns an optional; it does
not turn a `nil` into the `.err` of a [`Result`](Result.md).

## Asking for more: `e?.`

`e?.name` is the `name` of the value `e` holds, if it holds one, and `nil`
otherwise. It is an optional, whatever `name` is.

```typescript
struct City { .name:Text, .twin:City^? }
struct Person { .name:Text, .city:City?, .scores:[I64] }

let main() {
  let pisa = City("Pisa", nil)^
  let ann:Person? = .some(Person("Ann", .some(City("Jena", .some(pisa))), [3, 5]))
  let bob:Person? = .some(Person("Bob", nil, []))
  let nobody:Person? = nil
  say("0: ", (ann?.name, nobody?.name))
  say("1: ", (ann?.city?.name, bob?.city?.name, nobody?.city?.name))
  say("2: ", ann?.city?.twin?^.name.count)
  say("3: ", (ann?.scores[1], ann?.scores.map { $0 * 2 }))
  say("4: ", bob?.city?.name ?? "nowhere")
  let shout:((Text):())? = .some { say("5: ", $0 ++ "!") }
  shout?("hey")
  let hush:((Text):())? = nil
  hush?("never")
}
```

```text
0: (some("Ann"), nil)
1: (some("Jena"), nil, nil)
2: some(4)
3: (some(5), some([6, 10]))
4: nowhere
5: hey!
```

- The first `nil` ends it: nothing that follows is asked, nor are the
  arguments of a call worked out. So `ann?.name.count` needs one `?` and not
  two: `.count` is asked of the name, only if there is one.
- What is an optional already is not put in another: `ann?.city` is a
  `City?`, as `.city` is.
- `e?.f()` of an `f` that gives nothing gives nothing, and can be a
  statement. So can one that gives a value, as `e.f()` can.
- `e?[i]` asks for an element, `e?(a)` calls a function, and `e?^` follows a
  [link](Link.md). The `?` touches what is before it and what is after it:
  with a space before it, it is the one of `cond ? a : b`.
- Parentheses end it: `(ann?.city)?.name`. So does an operator, as in
  `ann?.city?.name ?? "nowhere"`.

## More than one condition

An `if` and a `while` take conditions one after another, with a comma
between them, and go on only if all of them hold. Each is a `Bool`, or a
`let` or `var` with a pattern, whose names are there for the conditions after
it and in the block. One that does not hold is the last to be worked out.

```typescript
let half(n:I64):I64? { if n % 2 == 0 { n / 2 } else { nil } }

let main() {
  let ages = ["ann": 31, "bob": 27]
  if let a = ages["ann"], let b = ages["bob"] { say("0: ", a + b) }
  if let a = ages["ann"], a > 40 { say(a) } else { say("1: ", "not yet") }
  let n = half(10)
  if let n, let m = half(n) { say(m) } else { say("2: ", "odd") }
  var rest:I64? = 12
  while let r = rest, r > 3 {
    say("3: ", r)
    rest = half(r)
  }
}
```

```text
0: 58
1: not yet
2: odd
3: 12
3: 6
```

- The `else` belongs to all of them, and has none of their names.
- `if let n { ... }` is short for `if let n = n { ... }`, where `n` is a
  variable. `self.n` has to be given a name: `if let n = .n { ... }`.
- `a && b` is one condition and `a, b` two, which come to the same; only a
  comma can have a `let` after it.
- Only what is worked out first can [`await`](Promise.md): `if let a = await
  f(), a > 0`, and not `if ok, let a = await f()`.

## Taking apart what is in it

A tuple in an optional is taken apart as one that is in none, and so is a
struct: after `if let`, `if var` and `while let` the `.some( )` around the
pattern goes without saying.

```typescript
struct Point { .x:I64, .y:I64 }

let find(n:I64):(I64, Text)? { if n > 0 { (n, "found") } else { nil } }

let main() {
  if let (n, s) = find(7) { say("0: ", s, " ", n) }
  if let (n, _) = find(0) { say(n) } else { say("1: ", "nothing") }
  let p:Point? = Point(4, 5)
  if let Point(x: a) = p { say("2: ", a) }
  if let Point(x: 0) = p { say("on it") } else { say("3: ", "off the axis") }
  var pairs = [(1, 2), (3, 4)].iterator()
  while let (a, b) = pairs.next() { say("4: ", a * b) }
}
```

```text
0: found 7
1: nothing
2: 4
3: off the axis
4: 2
4: 12
```

- The `else` is for a `nil` and for a value that does not fit alike.
- So it is in a `match`, where one arm has to be for `nil`, and with every
  pattern but a name and `_`: a number, a range, a Text, a choice.

  ```typescript
  enum Light { .red, .green }

  let word(n:I64?):Text {
    match n { 0 => "zero", 1...9 => "a digit", nil => "none", _ => "more" }
  }

  let main() {
    say("0: ", [word(0), word(7), word(nil), word(42)])
    let lights:[Light] = [.green, .green, .red]
    var i = 0
    while let .green = lights.at(i) { i += 1 }
    say("1: ", i)
    match "tsugi".first {
      "a"..."m" => say("2: ", "the first half")
      "n"..."z" => say("2: ", "the second half")
      _ => say("2: ", "no letter")
    }
  }
  ```

  ```text
  0: ["zero", "a digit", "none", "more"]
  1: 2
  2: the second half
  ```

- A name takes the whole optional in a `match`, `nil` too: `.some(n)` is for the
  value alone. After `if let` and `while let` a name is for the value.
- A pattern inside of another looks into an optional as well:
  `if let (1, b) = pair` of an `(I64?, I64)`. There a name is again for the
  whole: `(.some(a), b)` has the value. So `if let (a, b) = pair` would always
  hold, and is an error.

## `map` and `flatMap`

`e.map(f)` is `f` of the value, as an optional, or `nil` if there is none.
Where `f` gives an optional itself, `e.flatMap(f)` gives that and not an
optional of it, so that one step that may have no answer follows another:

```typescript
let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let main() {
  let n:I64? = 12
  let none:I64? = nil
  say("0: ", (n.map({ $0 + 1 }), none.map({ $0 + 1 })))
  say("1: ", n.map { "n is " ++ $0.toText() })
  say("2: ", (n.map(half), n.flatMap(half)))
  say("3: ", n.flatMap(half).flatMap(half).flatMap(half))
  say("4: ", n.flatMap({ $0 > 20 ? $0 : nil }) ?? 0)
}
```

```text
0: (some(13), nil)
1: some("n is 12")
2: (some(some(6)), some(6))
3: nil
4: 0
```

- `f` is not called if `e` is `nil`.
- With `.some` and `flatMap` an optional is a monad: `.some(x)` given to
  `f` is `f(x)`, `e.flatMap({ .some($0) })` is `e`, and
  `e.flatMap(f).flatMap(g)` is `e.flatMap({ f($0).flatMap(g) })`.
- `e?.name` is `e.map({ $0.name })`, or `e.flatMap({ $0.name })` where
  the `name` is an optional, and `try e` is a `flatMap` whose `f` is the
  rest of the function.
- A [`Result`](Result.md#map-and-flatmap) has both too.

## With a reason: `ok(or:)`

`e.ok(or: x)` is the value of `e` as a [`Result`](Result.md), `.ok` of it, or
`.err(x)` if it is `nil`. With `try` it takes a value that may not be there into
a function that says why it failed:

```typescript
enum Problem { .noSuchName, .tooYoung }

let ages = ["ada": 36, "bob": 12]

let age(name:Text):Result<I64, Problem> {
  let n = try ages[name].ok(or: .noSuchName)
  if n < 18 { return .err(.tooYoung) }
  .ok(n)
}

let main() {
  say("0: ", age("ada"))
  say("1: ", age("bob"))
  say("2: ", age("eve"))
}
```

```text
0: ok(36)
1: err(tooYoung)
2: err(noSuchName)
```

- `x` is worked out whether it is needed or not, as any argument is.
- The way back is [`r.value`](Result.md#as-an-optional).

## The value for certain: `e!`

`e!` is the value that `e` holds. If it holds none the program
[traps](reference.md#traps), so it is for where you know better than the
compiler.

```typescript
let main() {
  let ages = ["ann": 31, "bob": 27]
  say("0: ", ages["ann"]! + 1)
  let words:[Text]? = .some(["a", "bc"])
  say("1: ", (words!.count, words![1]))
  say("2: ", ages["zoe"]!)
}
```

ends with

```text
main.tsugi line 6: `!` found nil
```

- It binds as `.name` does, so `-ages["ann"]!` is `-(ages["ann"]!)`, and it
  can stand in a `?.`: `ann?.city!.name`.
- After a call it can be a statement, for what has to be there and is not
  looked at: `lines.next()!` of an iterator passes over one, and stops the
  program where there is none.
- It is for a `T?`. The value of a [`Result`](Result.md#as-an-optional) for
  certain is `r.value!`.
- It touches what is before it. An operator after it has a space before it,
  as after any operator: `n! + 1`, since `!+` would be an operator of its own.
- `x != y` is not equal, as ever.
- It is for an optional alone. `try` is for a [`Result`](Result.md) too.

## Where one is wanted

A value given where an optional is wanted is put in `.some(...)`:
`let n:I64? = 1` is `let n:I64? = .some(1)`. And `var n? = 1` declares
an optional of what its value is.

```typescript
struct Person { .name:Text, .nick:Text? }

let half(n:I64):I64? {
  if n % 2 == 0 { return n / 2 }
  nil
}

let show(n:I64?):Text { n == nil ? "none" : "some" }

let main() {
  let a:I64? = 1
  var b? = 2
  b = 3
  say("0: ", (a, b, half(4), show(5)))
  var ann = Person("Ann", nil)
  ann.nick = "annie"
  var ages:[Text:I64?] = [:]
  ages["ann"] = 31
  ages["bob"] = nil
  say("1: ", (ann.nick, ages))
  let o:I64? = .some(6)
  say("2: ", (true ? 7 : o, o == 6, 6 == o))
  let deep:I64?? = 8
  let held? = o
  say("3: ", (deep, held))
}
```

```text
0: (some(1), some(3), some(2), "some")
1: (some("annie"), ["ann": some(31), "bob": nil])
2: (some(7), true, true)
3: (some(some(8)), some(6))
```

- It is so wherever a `T?` is wanted and a `T` is given: a variable
  declared with its type, an assignment, an argument, a returned value or
  what a function ends in, a field, an element of an array or a map, what
  a [link](Link.md) links to, and the `set` of a property or of a
  [subscript](reference.md#subscripts). So a type with a
  `set ([k:K])=v:V?` takes `t[k] = x` and `t[k] = nil` as a map does,
  and its `set` is given the `nil`.
- Where a `T??` is wanted a `T` is put in two, and a `T?` in one, beside a
  `nil` too: `if n > 0 { half(n) } else { nil }` is an `I64??` where one is
  returned.
- `nil`, a choice of the optional written out, `.some(v)`, and a value
  that is as deep an optional already are given as they are.
- Of a function such as `let f<T>(x:T?)`, `f(1)` has `T` an `Int64`.
- Two sides of an `if` or of `cond ? a : b`, the arms of a `match`, and
  the two sides of `==`, `!=` and `===` are one type: where one is a `T`
  and another a `T?`, the `T` is put in `.some(...)`.
- A value written `.name` or `.name(...)` is a choice of `T` where `T`
  has one of that name, as it is where a `T` is wanted:
  `let c:Color? = .red` is `.some(Color.red)`. A function or a property
  of `self` of that name is written `self.name()` there.
- Where nothing wants an optional, none is made: `let n = 1` is an
  `Int64`.
- `var name? = v`, and `let`, declares a `T?` where `v` is a `T`, and a
  variable of what `v` is where it is an optional already. It is written
  for a name alone, with no type: `var x?:I64 = 1` and `var x? = nil` are
  errors, the second as `nil` says nothing of what it is an optional of.
  In a pattern, `.some(x)` is written out, but for the
  [whole one](#taking-apart-what-is-in-it) of an `if let` or a `while let`.

## Changing what is in it

What an optional in a `var` holds is changed where it is, by `!` and by `?`:

```typescript
struct Person { .name:Text, .age:I64 }

let main() {
  var xs:[I64]? = .some([1])
  xs!.push(2)
  xs?.push(3)
  xs![0] = 10
  say("0: ", xs)
  var ann:Person? = .some(Person("Ann", 31))
  let before = ann
  ann?.age += 1
  say("1: ", (ann!.age, before!.age))
  var bob:Person? = nil
  bob?.age += 1
  say("2: ", bob?.age)
  var lists = ["a": [1]]
  lists["a"]!.push(2)
  lists["b"]?.push(2)
  say("3: ", lists)
  var counts = ["x": 1]
  counts["x"]! += 1
  say("4: ", counts)
  counts["x"] ??= 10
  counts["y"] ??= 10
  say("5: ", counts)
  counts["x"] = nil
  say("6: ", counts)
}
```

```text
0: some([10, 2, 3])
1: (32, 31)
2: nil
3: ["a": [1, 2]]
4: ["x": 2]
5: ["x": 2, "y": 10]
6: ["y": 10]
```

- `e?.age = v` does nothing if `e` is `nil`, and then `v` is not worked out;
  `e!.age = v` [traps](reference.md#traps) if it is.
- `e! = v` gives `e` another value in place of the one that it holds, and traps
  if it holds none. `e = v` is for either. There is no `e? = v`.
- `m[k]!` and `m[k]?` are the value of the key `k` itself, which is changed in
  the map without a copy of it. `m[k] = v` is for a key that may be new, and
  with a `v` that may be missing it [takes the key out](Dict.md) where it is.
- What is asked may be a property or a subscript that gives an optional, if it
  has a `set`: `o.near! += 1` gives `o.near` what it was and one.
- It goes as deep as you like, `a!.b?.c[0]! += 1`, and `f(var e!)` gives the
  value to a parameter declared [`var`](Function.md).
- An optional is a value like any other, so a copy of it made before, `before`
  above, stays as it was; and one in a `let` is not changed, `!` or no `!`.
- In a function that a type declares with `var`, `self!` is not assigned to,
  as `self` is not. What it holds can be changed.
- After an `await` in what it is given, `e?.f(await g())` asks `e` again, which
  may be `nil` by then.

## One or `nil`

```typescript
let grade(n:I64):Text? { n > 89 ? "a" : n > 79 ? "b" : nil }

let half(n:I64):I64? {
  if n % 2 == 0 { n / 2 } else { nil }
}

let word(n:I64):Text? {
  match n { 1 => "one", 2 => "two", _ => nil }
}

let main() {
  let n = 7
  let big = n > 5 ? n : nil
  let small:U8? = n < 5 ? 255 : nil
  say("0: ", (big, small, I64?.name))
  say("1: ", (grade(95), grade(85), grade(5)))
  say("2: ", (half(10), half(3), word(2), word(7)))
  let known:I64? = .some(1)
  say("3: ", n > 5 ? known : nil)
}
```

```text
0: (some(7), nil, "Int64?")
1: (some("a"), some("b"), nil)
2: (some(5), nil, some("two"), nil)
3: some(1)
```

- Where one side of `cond ? a : b` is `nil` as it is written, the other
  is put in `.some(...)` and the whole is an optional: `n > 5 ? n : nil`
  is `n > 5 ? .some(n) : nil`. The `nil` may be on either side.
- An `if` with an `else` is the same thing, and so does the same: what
  the other block ends in is put in `.some(...)`.
- So does a `match`: beside an arm that is `nil`, the other arms are put
  in `.some(...)`. `if let x = e { ... } else { nil }` is a `match`, and
  does it too.
- A row of them with a `nil` anywhere in it is an optional,
  `a ? x : b ? y : nil`, and so is one of these in another.
- A side that is an optional already is left as it is, `known` above,
  and so is one of a [union](union.md) with a `nil` of its own, unless
  an optional of it is wanted.
- What is wanted of the whole is wanted of each side: `255` above is a
  `U8`.
- So it is with the elements of an array or a set and the values of a map:
  `[1, nil, 3]` is an `[I64?]` and `["a": 1, "b": nil]` a `[Text:I64?]`. So is
  `[2, known]`, wherever `known` stands in it.
- Only a `nil` that is written out makes an optional where none is
  wanted. `c ? 1 : known` is one because `known` is, as
  [above](#where-one-is-wanted). `e ?? nil` makes none.
- In an [`async` function](Promise.md) a side or an arm may `await`:
  `c ? await f() : nil`.

## Where optionals come from

| Written               | Is       | `nil` when                 |
| --------------------- | -------- | -------------------------- |
| `m[k]` on a map       | `V?`     | `m` has no key `k`         |
| `s.indexOf(part)`     | `I64?`   | `part` is not in `s`       |
| `Int64::parse(s)`     | `I64?`   | `s` is not an integer      |
| `readLine()`          | `Bytes?` | there is no more input     |
