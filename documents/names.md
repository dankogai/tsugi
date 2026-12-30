# Names

What a name may be made of, what its first letter says, and the one name that
names nothing, `_`.

## In any script

A name is not only of the letters of English. The letters are Swift's: those of
every script, and emoji too.

```typescript
let 面積(幅:F64, 高さ:F64):F64 { 幅 * 高さ }

let main() {
  let café = 3
  let π = F64::pi
  let 値段 = ["寿司": 300, "お茶": 0]
  let 🍣 = 値段["寿司"]!
  say("0: ", café * 2)
  say("1: ", π * 2.0)
  say("2: ", 面積(高さ: 2.0, 幅: 3.0))
  for (品, 円) in 値段 { say("3: ", `${品}は${円}円`) }
  say("4: ", 🍣 * 2)
}
```

```text
0: 6
1: 6.283185307179586
2: 6.0
3: 寿司は300円
3: お茶は0円
4: 600
```

So may be the name of anything a program declares: a variable, a function, a
parameter, and with it the label of an argument, a field, a choice or a type.
An [operator of your own](operators.md#your-own-operators) may be a sign past
ASCII too, `±` or `√`.

- A name begins with a letter or `_`, and goes on with letters, digits, `_`
  and marks that combine with what is before them. `x1`, `x₁` and `x²` are
  names, and `1x` is not.
- Names are the same if their code points are. `é` may be one code point or
  an `e` and a combining accent: they look alike, and are two names. Keyboards
  give the first.
- The words of the language, `let`, `if` and the others, are in English, and
  so are the names of the standard library.
- The path of a [module](module.md) is in ASCII; the names it exports need not
  be.
- [stage0](stage0.md), the compiler that the first one was made with, reads
  names in ASCII alone.

## Capitals

What a name begins with says what it can be the name of.

| Begins with                              | Names                             |
| ---------------------------------------- | --------------------------------- |
| a capital: `A`, `É`, `Δ`, `Я`            | a type, a type parameter, a trait |
| any other letter, or `_`: `a`, `é`, `δ`, `次` | a variable, a function, a parameter, a field, a choice, a module |

Many scripts have no capitals, so that all their names are of the second kind.
A type named in one has a capital before it, as the compiler says of
`struct 犬`, and its `.name` is a `Text` like
any other:

```typescript
struct T犬 { .名前:Text, .歳:I64 = 0 }

extend T犬 {
  let .鳴く():Text { `${.名前}「ワン」` }
}

enum Color { .赤, .青 }

let main() {
  let ポチ = T犬(名前: "ポチ", 歳: 3)
  say("0: ", ポチ)
  say("1: ", ポチ.鳴く())
  say("2: ", Color::all)
  say("3: ", T犬.name)
}
```

```text
0: T犬(名前: "ポチ", 歳: 3)
1: ポチ「ワン」
2: [赤, 青]
3: T犬
```

## `_`

`_` stands where a name would, and says that no name is wanted. There is a
value there, and it is let go.

```typescript
struct Point { .x:I64, .y:I64 }

let main() {
  var stack = [1, 2, 3]
  let _ = stack.pop()                        // called for what it does
  say("0: ", stack)

  for _ in 0 ..< 2 { say("1: ", "again") }   // so many times

  let (quotient, _) = (17 / 5, 17 % 5)       // a member not asked for
  say("2: ", quotient)

  for (_, name) in [(1, "one"), (2, "two")] { say("3: ", name) }

  let second = { _, x in x }(1, 2)           // a parameter not used
  say("4: ", second)

  let where = match Point(0, 5) {
    Point(0, 0) => "at the origin",
    Point(0, _) => "on the y axis",          // any y
    _ => "elsewhere",                        // any other point
  }
  say("5: ", where)

  let found:I64? = 42
  if let _ = found { say("6: ", "there is one") }
}
```

```text
0: [1, 2]
1: again
1: again
2: 3
3: one
3: two
4: 2
5: on the y axis
6: there is one
```

| Written                        | What `_` stands for                          |
| ------------------------------ | -------------------------------------------- |
| `let _ = f()`                  | what `f` gives, which is not wanted          |
| `for _ in xs`                  | each element, where only their number counts |
| `let (a, _) = pair`            | the member that is not wanted, and so in `(a, _) = pair` and `for (_, b) in ps` |
| `{ _, x in ... }`              | a parameter that the closure does not use    |
| `let f(_:I64)`                 | a parameter given by its place alone, which the body calls [`$0`](Function.md#a-parameter-with-no-name) |
| `_ => ...`                     | anything: the arm for all that is left       |
| `.some(_)`, `(0, _)`, `Point(0, _)` | anything, there                         |
| `if let _ = x`                 | a value, if `x` has one                      |

- It is not a variable. Nothing is kept in it, and it cannot be read or
  assigned to: `say(_)` is an error, `` `_` names nothing ``.
- So it may be written any number of times where a name may be only once:
  `{ _, _ in 0 }`, `(_, _, z)`.
- What is on the right of `let _ =` is still worked out, once. Only what it
  gives is let go.
- `let _ =` is not needed: `stack.pop()` alone on a line does the same. It
  says to who reads it that the value is left on purpose.
- In a [`match`](flowcontrol.md#match) an arm `_` takes all that the arms before
  it do not, so that nothing is left out. That is needed of numbers and `Text`s,
  which are too many to name. Of an `enum` or a union it is better to name
  each choice: with a `_`, the compiler can no longer say which `match` lacks
  a choice that is added later.
- A closure that uses none of its parameters may leave them out as well:
  `xs.map { 0 }` is `xs.map { _ in 0 }`.
- A name that only begins with it, `_x`, is a name like any other, and so is
  `__`.
- Between two digits a `_` is no name, but groups them: `1_000_000`.

`$0` and `$1`, the parameters of a closure that names none and those of a
function that are written `_`, and `$`, the function it is written in, are the
only names with a sign in them. They are given, never declared: see
[Function.md](Function.md#0-1-and-).
