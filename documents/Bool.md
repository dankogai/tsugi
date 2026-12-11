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
  say('asked')
  true
}

let main() {
  let a = 3 < 5
  say(a)
  say(!a)
  say(a && 1 == 2)
  say(a || loud())
  say(false && loud())
  say(describe(a))
  say(true == false)
  say(false < true)
  say(a.text().bytes ++ '!')
}
```

```text
true
false
false
true
false
yes
false
true
true!
```

- `!` is not, `&&` is and, `||` is or. `&&` and `||` work out their right
  side only when the left has not settled the answer, which is why `loud`
  is never called above.
- The condition of an `if` or a `while` is a `Bool` and nothing else. A
  number, an optional or an array is not one: write `n != 0`,
  `x != nil` or `xs.count > 0`.
- `true` and `false` are patterns, and the two together cover a `match`.
- A `Bool` is `Equatable`, `Comparable` with `false < true`, `Printable`
  as `true` or `false`, and `Hashable`, so it can be the key of a
  [map](Map.md). `===` on it is the same as `==`.
- There is no conversion between `Bool` and numbers. `if b { 1 } else { 0 }`
  says which number is meant.
