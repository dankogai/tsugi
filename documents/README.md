# tsugi documents

| Document                     | What it covers                                           |
| ---------------------------- | -------------------------------------------------------- |
| [tour.md](tour.md)           | the language by example, start here                      |
| [reference.md](reference.md) | every construct, rule and built-in, stated precisely     |
| [grammar.md](grammar.md)     | the syntax, from tokens to declarations, in EBNF         |
| [design.md](design.md)       | the decisions behind the language and why they were made |
| [stage0.md](stage0.md)       | how the bootstrap compiler works inside                  |
| [features.md](features.md)   | everything the language has, a line or a few each        |
| [TODO.md](../TODO.md)        | what is missing                                          |

An example that writes more than one line labels each `say`,
`say("0: ", x)`, and the lines of its output begin with the same `0: `,
`1: ` and so on, in the order the `say`s are written.

Each standard type has a page of its own:

| Document                             | Type                                         |
| ------------------------------------ | -------------------------------------------- |
| [Integers.md](Integers.md)           | `Int64`                                      |
| [BigInt.md](BigInt.md)               | `BigInt` and `42n`, an integer of any size   |
| [FloatingPoint.md](FloatingPoint.md) | `Float64` and `Float32`, and floats as text  |
| [Complex.md](Complex.md)             | `Complex<F>` and `GaussianInt<I>`            |
| [Bool.md](Bool.md)                   | `Bool`                                       |
| [Bytes.md](Bytes.md)                 | `Bytes`, a sequence of bytes, and `Byte`     |
| [Text.md](Text.md)                   | `Text`, `Grapheme`, literals and templates   |
| [Array.md](Array.md)                 | `[T]`                                        |
| [Dict.md](Dict.md)                     | `[K:V]`                                     |
| [Range.md](Range.md)                 | `Range<I>`, `a ..< b`, `a ... b` and slices  |
| [RegExp.md](RegExp.md)               | `RegExp`, `/pattern/` and `Match<T>`         |
| [Optional.md](Optional.md)           | `T?`                                         |
| [Link.md](Link.md)                   | `T^`, `x^` and `r^`                          |
| [Any.md](Any.md)                     | `Any` and `a as T`, and what to use instead  |
| [Result.md](Result.md)               | `Result<T, E>`                               |
| [File.md](File.md)                   | `File`, an open file, read in pieces         |
| [Buffer.md](Buffer.md)               | `Buffer<T>`, a block of up to 4 GiB          |
| [Promise.md](Promise.md)             | `Promise<T>`, `async`, `await` and `fetch`   |
| [JSON.md](JSON.md)                   | `JSON`: read, reached into and written       |
| [SION.md](SION.md)                   | `SION`, which holds more than JSON           |
| [Date.md](Date.md)                   | `Date`: a moment, its calendar and its text  |
| [Duration.md](Duration.md)           | `Duration`: a length of time                 |
| [Random.md](Random.md)               | `Random`, `random`, `shuffle` and streams    |
| [Sys.md](Sys.md)                     | `Sys`, where a program runs, and `typenameOf` |
| [Tuple.md](Tuple.md)                 | `(A, B)`                                     |
| [Vector.md](Vector.md)               | `VI32x4` and the other vectors of 128 bits   |
| [World.md](World.md)                 | `World`, `Value`, `eval` and `global`        |

And so has each kind of declaration:

| Document               | Covers                                             |
| ---------------------- | -------------------------------------------------- |
| [type.md](type.md)     | the types at a glance, `enum` and `typealias`      |
| [Function.md](Function.md) | functions: `let`, closures, `$0` and `$`, types |
| [module.md](module.md) | modules: `use`, `export`, paths, `STD::` and `modules/` |
| [struct.md](struct.md) | `struct`: fields, constructing, functions          |
| [union.md](union.md)   | `union`: choices, `match`, `nil`                   |
| [trait.md](trait.md)   | `trait`: promises, bounds, standard traits, a tree  |

And six pages cut across the types:

| Document                     | Covers                                         |
| ---------------------------- | ---------------------------------------------- |
| [flowcontrol.md](flowcontrol.md) | `if`, `match`, `for`, `while`, `break`, `return` and the like |
| [names.md](names.md)         | what a name is made of, in any script, and `_` |
| [literals.md](literals.md)   | every way to write a value out                 |
| [operators.md](operators.md) | every operator, its binding and its meaning    |
| [Toplevel.md](Toplevel.md)   | the functions and values known by bare name    |
| [JavaScript.md](JavaScript.md) | the functions of JavaScript modules, `JSValue`, and JavaScript evaluated in a `JSWorld` |
| [library.md](library.md)     | `--lib` and `--lib --js`: a library whose functions JavaScript calls |

The modules in [`../modules`](../modules) are no part of the standard library.
Each has a page beside it:

| Document                                             | Covers                                      |
| ---------------------------------------------------- | ------------------------------------------- |
| [rational.md](../modules/rational.md)                | `Rational<I>`, `BigRat` and `n.over(d)`     |
| [bignum.md](../modules/bignum.md)                    | `BigFloat`, floats of any precision         |
| [prime.md](../modules/prime.md)                      | `n.isPrime`, `n.nextPrime`, `I64::primes()`  |
| [csv.md](../modules/csv.md)                          | `CSV`: rows of fields, read and written     |
| [semanticVersion.md](../modules/semanticVersion.md)  | `SemanticVersion`: versions, in order       |
| [critBitTree.md](../modules/critBitTree.md)          | `CBTDict`, `CBTSet`, `CBADict`, `CBASet`: crit-bit trees, in order |
| [hashTrie.md](../modules/hashTrie.md)                | `HashTrieDict`, `HashTrieSet`: CHAMP tries that share their copies |
| [linkedlist.md](../modules/linkedlist.md)            | `LinkedList`: linked lists that work as a `[T]` |

Structs, unions, enums and functions are types a program declares; the
tour and the reference cover them.

Whole programs, longer than a document has room for, are in
[`../examples`](../examples).

These describe the language as the stage0 compiler in [`../stage0`](../stage0)
implements it today. tsugi is young and still changing; where a document and
the compiler disagree, the compiler's tests in `stage0/tests` are the
authority, and the document is the bug.

Every complete program in these documents has been compiled and run, and the
output shown beneath it is what it printed. [`check.mjs`](check.mjs) sees that
it still is, and that every link in the Markdown of the repository leads
somewhere. It needs wasmtime, and Node or Deno, and takes about a minute.
GitHub runs it too, for each push to `main` that changes a document or the
compiler:

```bash
node documents/check.mjs                     # all of them
node documents/check.mjs documents/Text.md   # or some
```
