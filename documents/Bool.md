# Bool

`Bool` has two values, `true` and `false`.

```typescript
let describe(ok:Bool):Bytes {
  match ok {
    true => 'yes',
    false => 'no',
  }
}

let loud():Bool {
  say("0: ", 'asked')
  true
}

let main() {
  let a = 3 < 5
  say("1: ", a)
  say("2: ", !a)
  say("3: ", a && 1 == 2)
  say("4: ", a || loud())
  say("5: ", false && loud())
  say("6: ", describe(a))
  say("7: ", true == false)
  say("8: ", false < true)
  say("9: ", a.toText().bytes ++ '!')
}
```

```text
1: true
2: false
3: false
4: true
5: false
6: yes
7: false
8: true
9: true!
```

- `!` is not, `&&` is and, `||` is or. `&&` and `||` work out their right
  side only when the left has not settled the answer, which is why `loud`
  is never called above.
- The condition of an `if` or a `while` is a `Bool` and nothing else. A
  number, an optional or an array is not one: write `n != 0`,
  `x != nil` or `xs.count > 0`. Only the two integers written out, `0`
  and `1`, are Bools where one is wanted: see [below](#a-bit).
- `true` and `false` are patterns, and the two together cover a `match`.
- A `Bool` is `Equatable`, `Comparable` with `false < true`, `Textable`
  as `true` or `false`, and `Hashable`, so it can be the key of a
  [map](Dict.md). `===` on it is the same as `==`.
- `Bool::random()` is a coin tossed: `true` or `false`, alike. See
  [Random.md](Random.md).

## A Bit

A `Bool` is an integer of one bit, and `Bit` is another name of the same
type: 0 is `false` and 1 is `true`.

```typescript
struct Lamp { .on:Bit = 0 }

let main() {
  let one:Bit = 1
  let zero:Bool = 0
  say("0: ", (one, zero, one == true, zero == 0))
  if 1 { say("1: ", 'always') }
  let n = 1
  say("2: ", (Bool(n), Bit(n - 1), I64(one), U8(zero)))
  say("3: ", (zero + one, one * one, one - one, one / one))
  say("4: ", (one &+ one, zero &- one))
  say("5: ", (one & zero, one | zero, one ~ one, ~one))
  var count = 0
  for bit in [one, zero, one, one] { count += I64(bit) }
  say("6: ", count)
  var lamp = Lamp()
  lamp.on.flip()
  var row = [zero, one]
  row[0].flip()
  say("7: ", (lamp.on, row))
}
```

```text
0: (true, false, true, true)
1: always
2: (true, false, 1, 0)
3: (true, true, false, true)
4: (false, true)
5: (false, true, false, false)
6: 3
7: (true, [true, true])
```

- Where a `Bool` is wanted, `0` is `false` and `1` is `true`: in
  `let on:Bit = 1`, in `on == 1`, as an argument and as a condition. No
  other integer is one: `let on:Bool = 2` is an error, and so is an
  `Int64` in a variable, since nothing converts behind your back. This is
  not C, where every number but 0 is true.
- `Bool(n)` and `Bit(n)` make one of an integer of any type: `false` of
  0, `true` of 1, and a **trap** for anything else, as `U8(256)` traps.
  One bit is one bit. `Bool(2)`, written out, is an error.
- `I64(b)`, `U8(b)` and each other integer type make 0 or 1 of a `Bool`,
  which is how to count them: `count += I64(bit)`.
- Its arithmetic is that of the [other integers](Integers.md#other-sizes),
  with one bit to hold the result: `+`, `-`, `*`, `/` and `%` trap where
  it does not fit, so `true + true` traps as `200 + 100` does in a `U8`,
  and `&+`, `&-` and `&*` wrap around, which makes `&+` and `&-` the
  exclusive or. `/` and `%` by `false` trap. A `Bool` is `Numeric`.
- `&`, `|`, `~` and the unary `~` are of its bit: and, or, exclusive or
  and not. Unlike `&&` and `||` they work out both sides. It has no
  shifts.
- `b.flip()` turns `b` over where it is, a `var`, an element or a field:
  it is `b = !b`, with what `b` is in worked out once.
- The bits of an integer are Bools: [`n.bits`](Integers.md#one-by-one).
