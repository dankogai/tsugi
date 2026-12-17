# Link

`T^` is a link to a `T`: a way to a `var` that every copy of the link
shares. It is short for `Link<T>`. `x^` makes one, and `r^` follows one
to what it links to.

C calls such a thing a pointer, and Perl a reference. "Pointer" brings
C's dangers to mind, and "reference" already means too many things, this
language's [reference](reference.md) among them. So tsugi calls it a
link. Unlike a pointer of C, a link has no arithmetic, never dangles, and
is never `nil` unless its type is optional, `T^?`.

```typescript
let bump(r:I64^) { r^ += 1 }

let main() {
  var n = 1
  let r = n^
  r^ = 5
  say("0: ", n)
  bump(n^)
  say("1: ", n)
}
```

```text
0: 5
1: 6
```

`^` is written after what it applies to, as `.name` is, and binds as
tightly: `p^.x` is the field `x` of what `p` links to.

## Making one

`x^`, where `x` is not a link, makes one:

- to `x` itself when `x` is a local `var`, a parameter declared `var`
  among them. The two are then one variable: what is assigned through
  either is seen through the other, and a closure that captures `x`
  shares it too;
- to a new `var` that holds the value of `x` for anything else: a `let`,
  a literal, what a call returns. `10^` is a link to a new `var` that
  holds `10`.

`Name^(args)` makes a value of the struct `Name` and a link to it, as
`Name(args)^` does:

```typescript
struct Point { .x:I64, .y:I64 }

let main() {
  let p = Point^(1, 2)
  p^.x = 3
  say(p^.x + p^.y)
}
```

```text
5
```

A link is not made to a top-level `var`; that is an error.

## Following one

`r^`, where `r` is a link, is what it links to. It is always a `var`: it
can be assigned to, `r^ = v`, its fields and elements changed, `r^.x = v`
and `r^.push(v)`, and a function declared `var` called on it, even when
`r` itself is a `let`. The link is a value like any other: a `let` one
cannot be assigned another, and there is no arithmetic on one.

## Sharing a value

A struct, an array, a map and a set are values: another name for one is a
copy of it, which changes apart. A link is how two parts of a program
share one instead. Every copy of the link links to the same `var`; what
that `var` holds is a value as any other, and a copy of it, `r^` given
another name, changes apart again.

```typescript
struct Counter { .n:I64 }

let main() {
  let shared = Counter^(0)
  let a = shared
  let b = shared
  a^.n += 1
  b^.n += 1
  say("0: ", shared^.n)
  var copy = shared^
  copy.n = 100
  say("1: ", shared^.n)
}
```

```text
0: 2
1: 2
```

## Equality

Two links are equal, `==`, when they link to the same `var`. A link is
`Equatable` whatever it links to, so `r != nil` can be asked of a `T^?`.

## Holding its own type

A struct holds values of its own type only when it is declared
[`recursive struct`](struct.md#holding-its-own-type), and then as values,
each a copy. A link holds none, so a struct may hold a link to one of its
own type without the word, and the one it links to is shared. A list
linked through links:

```typescript
struct Node { .value:I64, .next:Node^? }

let total(head:Node^):I64 {
  var sum = 0
  var at:Node^? = .some(head)
  while at != nil {
    if let node = at {
      sum += node^.value
      at = node^.next
    }
  }
  sum
}

let main() {
  let list = Node^(1, .some(Node^(2, .some(Node^(3, nil)))))
  say("0: ", total(list))
  list^.value = 10
  say("1: ", total(list))
}
```

```text
0: 6
1: 15
```

`struct Tree { .kids:[Tree] }` is an error, `` `Tree` holds a value of its
own type: declare it `recursive struct Tree` ``; `.kids:[Tree^]` is not.
