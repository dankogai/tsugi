# Grammar

This is the syntax of tsugi, from the text of a file to the
declarations it makes. It is taken from the parser of the compiler written
in tsugi, [`compiler/lexer.tsugi`](../compiler/lexer.tsugi) and
[`compiler/parser.tsugi`](../compiler/parser.tsugi). stage0 reads the same
grammar, less what [the last section](#stage0) lists. What the parts mean is
in the [reference](reference.md) and the pages it links to.

The grammar is written in a plain EBNF:

| Written            | Means                                                 |
| ------------------ | ----------------------------------------------------- |
| `a b`              | `a`, then `b`                                         |
| `a \| b`           | `a` or `b`                                            |
| `[ a ]`            | `a` or nothing                                        |
| `{ a }`            | `a` any number of times, none included                |
| `( a )`            | `a`, grouped                                          |
| `"if"`             | the token written so                                  |
| `lowerName`        | a token of that kind, as [Tokens](#tokens) says       |
| `commas(a)`        | `[ a { "," a } [ "," ] ]`: any number, a comma between each two, and one after the last if you like |
| `commas1(a)`       | `a { "," a }`: one or more, and no comma after the last |

A rule says what the parser accepts. Some of what it accepts the checker
turns down, as a `break` outside a loop; and some limits are stated beside
the rules instead of in them, as that a variadic parameter is the last.

## Tokens

A file is UTF-8. Space, tab, carriage return and line feed separate tokens,
and a comment runs from `//` to the end of its line. The longest token that
fits is taken each time.

### Names

```ebnf
name       = nameHead { nameHead | digit | nameMark } ;
nameHead   = "a" ... "z" | "A" ... "Z" | "_" | (Swift's letters past ASCII) ;
lowerName  = name                (* not beginning with a capital *)
           | "$" { digit } ;     (* $, $0, $1 ... *)
upperName  = name ;              (* beginning with A to Z, or with a letter
                                    of category Lu or Lt *)
```

- What a name begins with makes it one kind of token or the other: an
  `upperName` names a type, a type parameter or a trait, and a `lowerName`
  anything else. The grammar needs no table of what has been declared.
- `nameMark` is a combining mark, as U+0301 is, which may follow a letter
  but not begin a name.
- `_` alone is a `lowerName`. Where a name is declared or bound it names
  nothing, and in a pattern it fits anything. It is no `expr`.

These are keywords, and are not names:

```text
async   await   break   continue  else    enum     export   extend
false   fn      for     if        import  in       let      match
nil     return  self    struct    trait   true     try      type
typealias       union   use       var     while
```

`fn` and `type` mean nothing: the parser stops at each with a message that
says what to write instead. `import` is `use`.

These are names that mean something in one place only, and are names
anywhere else:

| Word                                                | Means something                         |
| --------------------------------------------------- | --------------------------------------- |
| `recursive`                                         | before `struct`, `union` or `typealias` |
| `as`, `from`                                        | in `use`; `as` also in `a as T`         |
| `get`, `set`                                        | before a property or a subscript that is declared |
| `precedencegroup`, `infix`, `prefix`, `postfix`, `operator` | at the start of a line at the top of a file |
| `higherThan`, `lowerThan`, `associativity`, `assignment`, `left`, `right`, `none` | in a `precedencegroup` |
| `STD`                                               | before `::`, for the standard library   |
| `Self`                                              | as a type or a struct's name, in a trait or an extension |

After `.` or `::` a keyword can be a name, all but `nil`: `a.union(b)`,
`let .in(other:Self):Bool`. So can a label: `xs.prefix(while: f)`.

### Numbers

```ebnf
intLit     = digits | "0x" hexDigits | "0o" octDigits | "0b" binDigits ;
bigLit     = intLit "n" ;
floatLit   = digits "." digits [ exponent ] | digits exponent
           | "0x" hexDigits [ "." [ hexDigits ] ] "p" [ "+" | "-" ] digits ;
exponent   = "e" [ "+" | "-" ] digits ;
digits     = digit { [ { "_" } ] digit } ;
```

- `x`, `o`, `b`, `e` and `p` may be capitals; `n` may not. A run of digits
  of each kind may have `_` between two of its digits: `1_000_000`.
- A dot is part of a number only if a digit follows it, so `1.name` is the
  member `name` of `1`. A hex float has its `p` exponent always, and may
  have no digit after the dot: `0x1.p3`.
- Digits right after a `.` are the number of a tuple's member, and end at
  the next dot: `t.0.1` is two members, not a float.
- A letter right after a number is an error, as in `12ab`.
- A number has no sign. `-1` is `-` before `1`.

### Bytes and Text

```ebnf
bytesLit   = "'" { byteChar } "'" | "'''" { byteChar | newline } "'''" ;
textLit    = '"' { textChar } '"' | '"""' { textChar | newline } '"""'
           | "`" { textChar | newline } "`" ;
template   = "`" { textChar | newline } "${" expr "}"
             { { textChar | newline } "${" expr "}" }
             { textChar | newline } "`" ;
```

- A `byteChar` is printable ASCII but `\` and `'`, or an escape: `\n`,
  `\t`, `\r`, `\0`, `\\`, `\"`, `\'`, or `\x` and two hex digits for any
  byte.
- A `textChar` is any code point but a control character, `\` and the
  closing quote, or an escape: `\n`, `\t`, `\r`, `\0`, `\\`, `\"`, `\'`,
  `` \` ``, `\$`, or `\u{` one to six hex digits `}` for a code point.
- A `Bytes` literal has no `\u`, and a `Text` literal no `\x`.
- In a literal of several lines, a `\` at the end of a line joins it to the
  next, and a line ends with one byte, line feed, however the file ends
  its lines.
- A template, between backticks, may run over several lines. One with no
  `${` in it is a `Text` literal. Inside `${ }` is an expression, which may
  hold braces and other templates.

### Regular expressions

```ebnf
regexpLit  = "/" regexpChar { regexpChar } "/" { lowerLetter } ;
```

A `/` begins a regular expression rather than dividing where no value can
end before it: at the start of the file, after an operator or a
punctuation mark but `)`, `]`, `}` and `^`, at the start of a template's
`${`, and after a keyword but `self`, `true`, `false` and `nil`. It ends at
the next `/` on its line that is neither escaped by `\` nor in a class,
`[...]`. The letters right after it are its switches. A `/` before a `)`, or
before a `]`, a `,` or the end of a line with no other `/` on it, begins none:
it is the [operator alone](Function.md#an-operator-as-a-function). See
[RegExp.md](RegExp.md).

### Operators and punctuation

```ebnf
operator   = opChar { opChar }
           | ".." { "." | opChar } ;
opChar     = "/" | "=" | "-" | "+" | "!" | "*" | "%" | "<" | ">"
           | "&" | "|" | "~" | (Swift's operator signs past ASCII) ;
punct      = "??" | "::" | "(" | ")" | "{" | "}" | "." | "[" | "]"
           | "," | ":" | "?" | ";" | "^" ;
```

- The longest run is one operator, as in Swift: `a+-b` is `a`, `+-` and
  `b`. A run stops before `//`, which begins a comment.
- A run of `>` is a token each, the last with an `=` after it if one is
  there: `>>` closes two lists of type arguments, `Option<Option<I64>>`.
  Two `<` or two `>` that touch, where an operator can be, are read as one
  shift: `<<`, `>>`, `<<=` and `>>=`. So are `??` and `=`, as `??=`.
- `=`, `=>` and `...` are operators by this rule, and do what the rules
  below say they do.

Where an operator stands is decided by the spaces around it, as in Swift:

| Space                         | The operator is        | As in    |
| ----------------------------- | ---------------------- | -------- |
| on both sides, or on neither  | between two values     | `a + b`, `a+b` |
| before it only                | before a value         | `-x`     |
| after it only                 | after a value          | `a...`   |

- An operator between two values may have the dot of a `.name` right after
  it: `a/.b` is `a / .b`.
- An opening bracket, `,`, `;` and `:` before an operator count as space,
  and so does the start of the file.
- A closing bracket, `,`, `;`, `:`, a comment and the end of the file after
  it count as space. A `.` after it counts as space if there is none
  before it.
- So `a +b` and `- x` are errors, and so is `a+ b`.

`?` is the `?` of `cond ? a : b` when there is space before it, and marks an
optional when it touches what is before it: `x > 3 ? a : b`, but `T?`.
`x > 3? a : b` is an error.

### Lines

A line ending matters in these places, and nowhere else:

- It ends a declaration or a statement, as `;` does. Within parentheses or
  square brackets it does not, until a brace opens a block inside them.
- At the start of a line, where it would go on with an expression, each of
  these begins a new statement instead: `+`, `-`, `~`, `...`, `..<` and any
  other operator before a value; and `(`, `[`, `.`, `?` and `^`. Any
  other operator between two values goes on with the line before:
  ```text
  let fits = xs.count == 3
    && xs[0] == 6
  ```
  A line that begins with `+ 2` is a statement of its own, and the compiler
  says its value is not used.
- The `{` of a closure after a call is on the line of the call.
- The name after `break` or `continue`, and the value after `return`, are on
  the line of the word.
- In `use name from 'path'`, `from` and the path are on the line of `use`.
- A `precedencegroup` and an operator declaration begin a line.
- An arm of a `match` ends at a comma, at the end of its line, or with its
  block.

## Files

```ebnf
file        = { topItem } ;
topItem     = [ "export" ] declaration [ ";" ]
            | use
            | operatorDecl end
            | statement ;
declaration = typeDecl | aliasDecl | traitDecl | extendDecl
            | functionDecl | variableDecl | memberDecl ;
end         = ";" | (a new line) | (before "}") | (the end of the file) ;
```

- `export` goes before a declaration: `struct`, `union`, `recursive struct`,
  `recursive union`, `enum`, `typealias`, `recursive typealias`, `trait`,
  `extend`, `let`, `var` and `async let`.
  `export extend` exports each function in the extension, and so does
  `export` before one of them. An extension that gives a trait has no
  `export`, outside or in.
- Only the file being compiled has statements at its top. They run in
  order, among its variables, before `main`.

### `use`

```ebnf
use         = ( "use" | "import" ) lowerName [ "from" bytesLit ] end
            | ( "use" | "import" ) "{" commas(useName) "}" "from" bytesLit end ;
useName     = ( lowerName | upperName ) [ params [ ":" type ] ]
              [ "as" ( lowerName | upperName ) ] ;
```

- `use name` is the file `name.tsugi` beside this one, and `from` says
  where another is: a path, or a URL.
- In braces are some of what a module exports, by bare names. A name after
  `as` begins as the name before it does, in lower case or with a capital.
- A function of a JavaScript module, whose path ends in `.js` or `.mjs`,
  has its type here: `use { now():Float64 } from './clock.js'`. Nothing
  else has.

See [module.md](module.md) and [JavaScript.md](JavaScript.md).

### Operators of a file's own

```ebnf
operatorDecl = "precedencegroup" upperName "{" { groupItem } "}"
             | "infix" "operator" operator [ ":" upperName ]
             | ( "prefix" | "postfix" ) "operator" operator ;
groupItem    = ( "higherThan" | "lowerThan" ) ":" upperName { "," upperName }
             | "associativity" ":" ( "left" | "right" | "none" )
             | "assignment" ":" ( "true" | "false" ) ;
```

Each item of a group is said once at most. An infix operator with no group
is in `DefaultPrecedence`. See
[operators.md](operators.md#your-own-operators).

## Types

```ebnf
type        = typeAtom { "?" | "??" | "^" } ;
typeAtom    = [ qualifier ] upperName [ typeArgs ]
            | "[" type "]"
            | "[" type ":" type "]"
            | "[" type ":" "]"
            | "(" ")"
            | "(" type ")"
            | "(" commas(member) ")"
            | "(" commas( [ "var" ] type ) ")" ":" type ;
member      = [ label ":" ] type ;
typeArgs    = "<" commas(type) ">" ;
qualifier   = lowerName "." | "STD" "::" ;
label       = lowerName | (a keyword but "nil") ;
```

| Written           | Is                                              |
| ----------------- | ----------------------------------------------- |
| `T?`              | `Option<T>`, and `T??` is `Option<Option<T>>`   |
| `T^`              | `Link<T>`                                       |
| `[T]`             | `Array<T>`                                      |
| `[K:V]`           | `Dict<K, V>`                                     |
| `[T:]`            | `Set<T>`                                        |
| `()`              | nothing, by its name `Unit`                     |
| `(T)`             | `T`                                             |
| `(A, B)`          | a tuple; `(x:A, y:B)` one with names             |
| `(A, B):R`        | a function; `(var A):R` one that changes its argument |
| `module.Name`     | the type `Name` of the module `module`          |
| `STD::Name`       | the type `Name` of the standard library         |

- A tuple has two members or more, and names every member or none.
- The parameters of a function type have no names.
- As the key of a map, `[(A, B):V]` is a map from a tuple, not an array of
  functions; `[(A):R]` and `[():R]` are arrays of functions.

```ebnf
typeParams  = "<" commas(typeParam) ">" ;
typeParam   = upperName [ ":" traitRef { "+" traitRef } ] ;
traitRef    = [ qualifier ] upperName [ typeArgs ] ;
```

## Declarations

### Types

```ebnf
typeDecl    = [ "recursive" ] "struct" upperName [ typeParams ]
              "{" commas(field) "}"
            | [ "recursive" ] "union" upperName [ typeParams ]
              "{" commas(choice | choiceAlias) "}"
            | "enum" upperName "{" commas(choiceName | choiceAlias) "}" ;
field       = "." label ":" type [ "=" expr | "..." ] ;
choice      = choiceName [ "(" commas(choiceField) ")" ] ;
choiceAlias = "." lowerName "=" "." lowerName ;
choiceName  = "." lowerName | "nil" ;
choiceField = lowerName ":" type [ "=" expr ]
            | type ;
aliasDecl   = [ "recursive" ] "typealias" upperName [ typeParams ] "="
              type end ;
```

- A field and a choice are declared with a dot, as they are read and
  matched: `.x: I64`, `.some(T)`.
- `= expr` after a field gives it a default. `...` after the last makes it
  variadic, a `[T]` of the values that follow the others.
- The fields of a choice are all named or none. A named one may have a
  default. No choice is called `name`.
- `.other = .choice` is another name for a choice of the same union, for
  making it and matching it.
- An `enum` has a choice or more, and its choices hold nothing. The parser
  gives it four extensions, `Equatable`, `Comparable`, `Hashable` and
  `Textable`.

See [struct.md](struct.md), [union.md](union.md) and [type.md](type.md).

### Functions and variables

```ebnf
functionDecl = [ "async" ] "let" lowerName [ typeParams ] params
               [ ":" type ] block
             | "var" lowerName params [ ":" type ] block ;
variableDecl = ( "let" | "var" ) ( names [ ":" type ] | lowerName "?" )
               "=" expr end ;
names        = lowerName | "(" names "," names { "," names } [ "," ] ")"
             | [ qualifier ] upperName "(" commas( [ label ":" ] names ) ")" ;
params       = "(" commas(param) ")" ;
param        = [ "var" | "let" ] lowerName ":" type [ "=" expr | "..." ] ;
```

- `var name(...) { ... }` is a variable that holds a function, and can be
  given another.
- `let (a, (b, _)) = value` names the members of a tuple, and
  `let Point(x, y) = value` the fields of a struct, all by name or none; each
  declares a variable for each name but `_`. With a `[` after the `(`,
  `get Point([i:I64]):T { ... }`, it is a [subscript](#extensions), of `get`
  and `set` only.
- `var name? = value` declares an optional of what `value` is; the `?`
  touches the name. See [Optional.md](Optional.md#where-one-is-wanted).
- A parameter declared `var` is the caller's variable, which the function
  may change; one written `let` is what it is anyway.
- The parameters with defaults are the last ones, and a variadic
  parameter, `name:T...`, is the very last. A parameter declared `var` has
  no default and is not variadic, and an `async` function has none.

See [Function.md](Function.md).

### Traits

```ebnf
traitDecl   = "trait" upperName [ typeParams ]
              [ ":" traitRef { "+" traitRef } ] "{" { requirement } "}" ;
requirement = ( "let" | "var" ) "." label [ typeParams ] params
              [ ":" type ] end
            | "let" "::" label [ typeParams ] params [ ":" type ] end
            | "let" "::" operatorName params [ ":" type ] end
            | "let" "::" [ typeParams ] params ":" type end
            | "get" ( "." | "::" ) label ":" type end
            | "set" "." label "=" lowerName ":" type end
            | "get" subscript ":" type end
            | "set" subscript "=" lowerName ":" type end ;
operatorName = "(" ( "infix" | "prefix" | "postfix" ) operator ")" ;
subscript   = "(" "[" lowerName ":" type "]" ")" ;
```

- A requirement has no body, and its parameters no defaults.
- `var .name(...)` asks for a function that changes the value it is called
  on. `get` asks for a property or a subscript, and `set` beside it for one
  that can be assigned to as well.

See [trait.md](trait.md).

### Extensions

```ebnf
extendDecl  = "extend" extended [ ":" traitRef ]
              "{" { [ "export" ] typeMember [ ";" ] } "}" ;
memberDecl  = ( "let" | "var" ) extended memberRest
            | "get" extended getRest
            | "set" extended setRest ;
extended    = [ qualifier ] upperName [ typeParams ]
            | "[" upperName [ ":" ] "]" ;
typeMember  = [ "async" ] ( "let" | "var" ) memberRest
            | "get" getRest
            | "set" setRest ;
memberRest  = "." label [ typeParams ] params [ ":" type ] block
            | "::" lowerName [ typeParams ] params [ ":" type ] block
            | "::" operatorName params [ ":" type ] block
            | "::" [ typeParams ] params ":" type block
            | "::" lowerName [ ":" type ] "=" expr end ;
getRest     = ( "." | "::" ) label ":" type block
            | "::" label block
            | subscript ":" type block ;
setRest     = ( "." | "::" ) label "=" lowerName ":" type block
            | subscript "=" lowerName ":" type block ;
```

| Written                             | Is                                         |
| ----------------------------------- | ------------------------------------------ |
| `let .name(...) { }`                | a function called on a value, which is `self` |
| `var .name(...) { }`                | one that changes the value                 |
| `let ::name(...) { }`               | a function of the type, `Type::name(...)` |
| `let ::(...):Self { }`              | a [constructor](struct.md#constructors), `Type(label: value)` |
| `let ::(infix ±)(a:Self, b:Self) { }` | the function of an operator              |
| `let ::name = e`                    | a variable of the type, which a generic type has none of |
| `get .name:T { }`                   | a property, worked out each time it is read |
| `set .name=v:T { }`                 | what `value.name = x` does, with `x` as `v` |
| `get ::name:T { }`                  | a property of the type, `Type::name`       |
| `set ::name=v:T { }`                | what `Type::name = x` does                 |
| `get ([i:I]):T { }`                 | a subscript, `value[i]`                    |
| `set ([i:I])=v:T { }`               | what `value[i] = x` does                   |

- `let` and `var` declare what is kept or called, and `get` and `set` what is
  worked out as it is read or assigned to.
- The `=` of a `set` may have spaces around it or none.
- A `set` goes with a `get` of the same name and type in the same extension or
  trait. Outside one, each is written with the type, in the same file.
- `get ::name { }`, with no type, is for an extension that a trait is named
  in: it has the type the trait says.
- Of the built-in operators, only `+`, `-`, `*`, `/`, `%`, `&+`, `&-`, `&*`,
  `&/` and `++`, and `-` and `+` before a value, are given functions:
  `let ::(infix +)(a:Self, b:Self):Self`. Any other is declared first.
- `memberDecl` is an extension that holds one thing, written at the top of a
  file: `let Point.norm():F64 { ... }`, `let Point::origin = Point(0, 0)`.

## Blocks and statements

```ebnf
block       = "{" { item } "}" ;
item        = ( "let" | "var" ) ( names [ ":" type ] | lowerName "?" )
              "=" expr end
            | [ "async" ] ( "let" | "var" ) lowerName params [ ":" type ] block
            | statement ;
statement   = expr [ assignOp expr ] ( end | (after a "}") ) ;
assignOp    = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "++=" | "&="
            | "|=" | "~=" | "<<=" | ">>=" | "&+=" | "&-=" | "&*="
            | "&/=" | "&<<=" | "&>>=" | "**=" | "&**="
            | "<|=" | "|>=" | "??=" ;
```

- The last statement of a block, with nothing after it but `}`, is the
  block's value. A block with none has the value `()`.
- `let (a, (b, _)) = value` names the members of a tuple, and
  `(a, b) = value` assigns them: `(x, y) = (y, x)` swaps two.
- A function in a block takes no type parameters, and a `var` one no
  defaults or variadic parameter. A `let` one can call itself by its name.
- Assignment is a statement, not an expression. What is assigned to is a
  variable, an element, a field, a member of a tuple, `x^`, `x!` or
  `Type::name`.
  An element or a field may be one that is asked for, `x?.name = v`.
- A statement that ends with `}`, as an `if` or a `for` does, may have
  another after it on the same line.

## Expressions

```ebnf
expr        = operand { binaryOp operand }
            | expr "as" type
            | expr "?" expr ":" expr
            | expr "..." ;
operand     = ( "..." | "..<" ) operand
            | unary ;
unary       = "try" unary
            | "await" unary
            | prefixOp unary
            | postfix ;
prefixOp    = "-" | "+" | "!" | "~" | (an operator declared prefix) ;
```

- The operators between two values group by their precedence groups, as
  the table in [operators.md](operators.md) lists them, loosest first. In a
  group of `associativity: none`, as comparison is, two do not chain:
  `a < b < c` is an error. Two operators of groups that nothing orders
  need parentheses.
- `a as T` is in `CastingPrecedence`, between `??` and the ranges, and
  does not chain. The `as` is on the line of `a`. A `?` after `T` with
  space on both sides is the operator `??` or `? :`, not `T`'s.
- `cond ? a : b` is below every operator, and groups to the right:
  `a ? b : c ? d : e` is `a ? b : (c ? d : e)`.
- `a...` is a range with no end of its own, and `...b` and `..<b` ones with
  no start. The operand of `...b` is what binds tighter than a range.
- `await` is in an `async` function or closure only. `try` passes an error
  up, as [Result.md](Result.md) says.

```ebnf
postfix     = primary { suffix } ;
suffix      = "(" commas(argument) ")"
            | "[" expr "]"
            | "." ( label | intLit | "nil" )
            | "?"
            | "!"
            | "^"
            | (an operator declared postfix)
            | closure ;
argument    = [ label ":" ] [ "var" ] expr | spread ;
spread      = "..." expr ;
operator    = binaryOp ;
```

- An `operator` may be an `expr` where it is alone between `(`, `[`, `,` or `:`
  and `)`, `]` or `,`: `xs.reduce(0, +)`; and where it is all there is after a
  `=`. It is the closure `{ $0 + $1 }`. `...` and `..<` are not. `...` alone
  is only for between the brackets of `xs[...]`, all of `xs`.

- A `?` after a type is an optional of it, as in `Int64?.name`. After a value,
  `.`, `[`, `(` or `^` comes right after it, and it asks that of the value an
  optional holds, with all the suffixes that follow but an operator declared
  postfix. `!` is the value itself.
- `t.0` is the first member of a tuple, and `Type.nil` the choice `nil` of a
  union.
- `x^` follows a link. `?` follows only a type written as a value, below.
- `var x` as an argument hands a parameter declared `var` the variable
  itself.
- `...` at the beginning of an argument with no label, or of what is between
  the commas of brackets, is a `spread`. A range with no start is in
  parentheses there, `(...b)`. `...` with nothing after it is a range.
- A closure after a call is the call's last argument: `array(5) { $0 * 2 }`,
  and `xs.map { $0 * 2 }` when there are no others. Only one is, and only
  after a call, a name, a member, `$` or a type, `Iterator<I64> { ... }`, where
  `{ name:` begins the fields of a struct instead. After the head of an `if`, `while`,
  `for` or `match` a `{` begins the body, so a closure there is put in
  parentheses.
- An `if`, `match`, `while`, `for` or block takes no suffix unless it is in
  parentheses: `(if a { b } else { c }).toText()`.

### Primary expressions

```ebnf
primary     = intLit | bigLit | floatLit | bytesLit | textLit | template
            | regexpLit | "true" | "false" | "nil" | "self"
            | lowerName
            | "STD" "::" lowerName
            | typed
            | "::" staticName
            | "." label
            | "(" ")"
            | "(" expr ")"
            | "(" commas( [ label ":" ] expr ) ")"
            | "[" commas(expr | spread) "]"
            | "[" commas(expr ":" expr | spread) "]"
            | "[" commas( ( expr | spread ) ":" ) "]"
            | "[" ":" "]"
            | [ "async" ] closure
            | if | [ lowerName ":" ] while | [ lowerName ":" ] for | match
            | "break" [ lowerName ] | "continue" [ lowerName ]
            | "return" [ expr ] ;
typed       = [ qualifier ] upperName [ typeArgs ]
              ( "::" staticName
              | "{" commas(lowerName ":" expr) "}"
              | [ "^" ] [ "(" commas(argument) ")" ] ) ;
staticName  = label | operatorName ;
```

- `.name` is `self.name`, or the choice `name` of the union that is wanted
  there; the checker tells which. `::name` is `Self::name`.
- `$` is the function it is written in, and `$0`, `$1` and so on the
  parameters of a closure that names none.
- `()` is the value of the type `()`. `(a)` is `a`. With two values or more,
  parentheses make a tuple, whose members are named all or none.
- `[a, b]` is an array, `[k: v]` a map, `[a:, b:]` a set, and `[:]` an empty
  map, or an empty set where one is wanted. With nothing but spreads of maps
  in it, `[...m, ...n]` is a map.
- `Name(...)` makes a value of a type or a choice, `Name { field: value }`
  a struct by its fields, and `Name^(...)` a value and a link to it.
- A type may be written where a value is, for its `.name` alone:
  `Int64?.name`, `[Int64].name`, `[Text:Int64].name`, and `Name<A>.name`
  with its arguments.
- A loop's name, `outer: for ...`, is what `break outer` and
  `continue outer` say.

```ebnf
closure     = "{" [ closureHead "in" ] { item } "}" ;
closureHead = commas1( [ "var" | "let" ] lowerName )
            | "(" commas( [ "var" | "let" ] lowerName | param | apart ) ")"
              [ ":" type ] ;
apart       = names [ ":" type ] ;    (* of more than one name *)
if          = "if" conditions block [ "else" ( if | block ) ] ;
while       = "while" conditions block ;
conditions  = condition { "," condition } ;
condition   = ( "let" | "var" ) ( pattern "=" expr | lowerName ) | expr ;
for         = "for" [ "var" ] names "in" expr block ;
match       = "match" expr "{" { arm [ "," ] } "}" ;
arm         = pattern [ "if" expr ] "=>" ( block | expr [ assignOp expr ] ) ;
```

- All the [conditions](Optional.md#more-than-one-condition) have to hold, and
  each has the names of those before it. `let name` is `let name = name`.
- In `if let` and `while let`, a bare name stands for `.some(name)`, and
  so does `_`, which asks only whether a value is there. `while let p = e`
  is `while true { match e { p => ..., _ => break } }`.
- After `=>`, braces are a block, unless they name parameters: then they
  are a closure.
- Only a closure that a `let` names has a parameter with a default, or a
  variadic one.

## Patterns

```ebnf
pattern     = onePattern { "|" onePattern } ;
onePattern  = "_"
            | lowerName
            | "var" lowerName
            | "." lowerName [ "(" commas( [ label ":" ] pattern ) ")" ]
            | [ qualifier ] upperName "(" commas( [ label ":" ] pattern ) ")"
            | "nil" | "true" | "false"
            | int [ ( "..." | "..<" ) int | "..." ]
            | [ "-" ] bigLit
            | ( "..." | "..<" ) ( int | bytesLit | textLit )
            | bytesLit [ ( "..." | "..<" ) bytesLit | "..." ]
            | textLit [ ( "..." | "..<" ) textLit | "..." ]
            | "(" pattern ")"
            | "(" pattern "," commas(pattern) ")" ;
int         = [ "-" ] intLit ;
```

- `p | q` fits what either does, and each binds the same names.
- A name binds what it matches, and `var name` binds it as a `var`.
- A choice is written with a dot, `.some(x)`, and a struct as it is made,
  `Point(x: 0)`. The fields of either are named all or none.
- `1...9`, `..<0` and `10...` are ranges of integers, and `'a'...'z'` one of
  bytes, whose `Bytes` literals are one byte each. `"a"..."z"` is one of
  Graphemes, whose `Text` literals are one grapheme each.
- `3n` matches a `BigInt`, and so does `3` where one is matched.
- `'yes'` matches `Bytes`, or the one `Byte` it is, and `"yes"` a `Text`.

See [union.md](union.md#taking-one-apart) and the
[reference](reference.md#patterns).

## An example

```typescript
let main() {
  let xs = [3, 1, 2]
  let doubled = xs.map { $0 * 2 }
  let fits = doubled.count == 3
    && doubled[0] == 6
  say("0: ", fits ? "yes" : "no")
  let n:Int64? = nil
  say("1: ", n ?? -1)
  outer: for i in 1 ... 3 {
    for j in 1 ... 3 {
      if i * j == 4 { break outer }
      say("2: ", i, " ", j)
    }
  }
}
```

```text
0: yes
1: -1
2: 1 1
2: 1 2
2: 1 3
2: 2 1
```

## stage0

stage0, the compiler written in TypeScript, reads this grammar but for:

- `Text` literals and templates: it stops at the first `"` or backtick.
  See [Text.md](Text.md#stage0).
- What is past ASCII: its names, operators and regular expressions are of
  ASCII only.

A program that both compilers read is compiled by both to the same bytes.
