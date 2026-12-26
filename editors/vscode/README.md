# tsugi for VS Code

Syntax coloring for tsugi: a TextMate grammar, `source.tsugi`, for files
that end in `.tsugi`. It colors and nothing else: no completion, no
errors.

## What it colors

- Comments, `//` to the end of the line.
- Keywords: `let`, `var`, `struct`, `union`, `enum`, `trait`, `extend`,
  `typealias`, `use`, `if`, `else`, `match`, `for`, `in`, `while`,
  `return`, `break`, `continue`, `try`; `true`, `false`, `nil`, `self`.
  After a `.` or `::`, and before a label's `:`, they are names.
- Numbers: `42`, `0xff`, `0o17`, `0b101`, `1_000`, `1.5`, `2.5e-3`, the
  hex float `0x1.8p3`, and a BigInt, `42n`.
- Text: `'Bytes'` and `'''...'''` with their escapes, `"String"` and
  `"""..."""` with theirs, and templates between backticks, with the code
  in `${...}` colored as code. An escape the literal does not have is
  marked as an error.
- Regular expressions, `/a+b?/i`, where the lexer reads one and not a
  division.
- Types: any name that begins with an upper-case letter, `Name<A, B>`,
  `T?` and `T^`.
- Declarations: the name after `let` and `var`; of a function,
  `let name(...)`, `let .name(...)`, `let ::name(...)`,
  `let Type.name(...)`; of a property after `get` and `set`,
  `get .name:T { ... }`; of an operator's function, `let ::(infix +)(...)`;
  of a type after `struct`, `union`, `enum`, `trait` and `typealias`; the
  choices of a `union` and an `enum`; `precedencegroup` and
  `infix operator`.
- Calls, `.name` and `::name`, labels and parameters, `name: value`,
  the parameters of a closure, `{ x in ... }`, and `$0`.
- Operators, each run of operator characters as one: `&+`, `&<<`, `..<`,
  `...`, `=>`, `??`, `^`, and those a program declares, `±` among them.
- The functions every program has: `say`, `print`, `readFile`, `sqrt` and
  the rest.

It is a grammar of regular expressions, read a line at a time, so it
guesses where the compiler knows: `.name` may be a field of `self` or a
choice of a union, and both get one color.

## Install

To try it without installing, start VS Code with this folder as an
extension:

```sh
code --extensionDevelopmentPath=/path/to/tsugi/editors/vscode
```

To install it, package it with `vsce` and hand the package to VS Code:

```sh
cd editors/vscode
vsce package
code --install-extension tsugi-0.6.2.vsix
```

- `vsce` is `npm install -g @vscode/vsce`. It may ask about the missing
  licence; answer yes.
- Without `code`: in VS Code, run "Shell Command: Install 'code' command
  in PATH", or use "Install from VSIX..." of the Extensions view.
- Then reload VS Code, with "Developer: Reload Window".

## The grammar

`syntaxes/tsugi.tmLanguage.json` follows the lexer, `stage0/lexer.ts`
and `compiler/lexer.tsugi`: when the lexer changes its keywords, literals
or operator characters, change the grammar with it. It is not written by
hand but by `grammar.ts`, which has a name for each piece the patterns
share, so change that and write the grammar anew:

```sh
deno run --allow-write grammar.ts syntaxes/tsugi.tmLanguage.json
```

It has been checked with the engine VS Code colors with, against
stage0's lexer on every tsugi file of the repository: each token has a
scope that fits its kind, and every literal ends where the lexer ends it.
