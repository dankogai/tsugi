import { fail, type Pos } from "./ast.ts";
import { floatBits, floatBits32 } from "./float.ts";

export type TokKind =
  | "int"
  | "big"
  | "float"
  | "str"
  | "lower"
  | "upper"
  | "kw"
  | "op"
  | "regexp"
  | "eof";
// Where an operator stands, by the spaces around it: between two values,
// before one or after one.
export type Fix = "infix" | "prefix" | "postfix";
// `raw` is a number as it is written, for messages, where `text` is not.
export type Tok = {
  k: TokKind;
  text: string;
  pos: Pos;
  fix?: Fix;
  raw?: string;
};

const KEYWORDS = [
  "fn",
  "let",
  "var",
  "type",
  "typealias",
  "struct",
  "union",
  "enum",
  "trait",
  "extend",
  "self",
  "for",
  "in",
  "use",
  "import",
  "match",
  "if",
  "else",
  "while",
  "return",
  "break",
  "continue",
  "true",
  "false",
  "nil",
  "try",
  "async",
  "await",
  "export",
];

// Operators are runs of these signs, as Swift has them in ASCII:
// `a +- b` is the one operator `+-`. A run that begins with `.` may hold
// dots too, as `...` and `..<` do. `?` and `^` are tokens alone, for an
// optional and a link, and so is `??`.
const OP_CHARS = "/=-+!*%<>&|~";
// The other tokens that are not words, numbers or literals, longest first.
const PUNCTUATION = [
  "??",
  "::",
  "(",
  ")",
  "{",
  "}",
  ".",
  "[",
  "]",
  ",",
  ":",
  "?",
  ";",
  "^",
];

// Double quotes and backticks are for a `Text`, text that knows about
// Unicode. stage0 has the type, which core.tsugi gives, but reads no
// literal of it: its world is ASCII. So are its names and operators.
const NO_STRING = (quote: string) =>
  (quote === "`" ? "a backtick" : "`" + quote + "`") +
  " begins a `Text` literal, which stage0 does not " +
  "read: use the compiler written in tsugi, or `Text('...')`";
const NO_UNICODE = "there is no `\\u` in a `Bytes` literal: write the " +
  "bytes, as in `\\xe6\\xac\\xa1`";
const NOT_ASCII = (ch: string) =>
  "`" + ch + "` is not ASCII, and stage0 reads names and operators of " +
  "ASCII only: use the compiler written in tsugi";

// Swift's ranges of code points past ASCII, first and last of each: those
// that may begin a name or go on with one, and those that may begin an
// operator or go on with one. stage0 reads none of them, but says so.
const NAME_RANGES = [
  0xa8,
  0xa8,
  0xaa,
  0xaa,
  0xad,
  0xad,
  0xaf,
  0xaf,
  0xb2,
  0xb5,
  0xb7,
  0xba,
  0xbc,
  0xbe,
  0xc0,
  0xd6,
  0xd8,
  0xf6,
  0xf8,
  0xff,
  0x100,
  0x2ff,
  0x300,
  0x36f,
  0x370,
  0x167f,
  0x1681,
  0x180d,
  0x180f,
  0x1dbf,
  0x1dc0,
  0x1dff,
  0x1e00,
  0x1fff,
  0x200b,
  0x200d,
  0x202a,
  0x202e,
  0x203f,
  0x2040,
  0x2054,
  0x2054,
  0x2060,
  0x206f,
  0x2070,
  0x20cf,
  0x20d0,
  0x20ff,
  0x2100,
  0x218f,
  0x2460,
  0x24ff,
  0x2776,
  0x2793,
  0x2c00,
  0x2dff,
  0x2e80,
  0x2fff,
  0x3004,
  0x3007,
  0x3021,
  0x302f,
  0x3031,
  0x303f,
  0x3040,
  0xd7ff,
  0xf900,
  0xfd3d,
  0xfd40,
  0xfdcf,
  0xfdf0,
  0xfe1f,
  0xfe20,
  0xfe2f,
  0xfe30,
  0xfe44,
  0xfe47,
  0xfffd,
  0x10000,
  0xefffd,
];
const OPERATOR_RANGES = [
  0xa1,
  0xa7,
  0xa9,
  0xa9,
  0xab,
  0xab,
  0xac,
  0xac,
  0xae,
  0xae,
  0xb0,
  0xb1,
  0xb6,
  0xb6,
  0xbb,
  0xbb,
  0xbf,
  0xbf,
  0xd7,
  0xd7,
  0xf7,
  0xf7,
  0x2016,
  0x2017,
  0x2020,
  0x2027,
  0x2030,
  0x203e,
  0x2041,
  0x2053,
  0x2055,
  0x205e,
  0x2190,
  0x23ff,
  0x2500,
  0x2775,
  0x2794,
  0x2bff,
  0x2e00,
  0x2e7f,
  0x3001,
  0x3003,
  0x3008,
  0x3020,
  0x3030,
  0x3030,
];
function within(ranges: number[], cp: number): boolean {
  for (let k = 0; k < ranges.length; k += 2) {
    if (cp >= ranges[k] && cp <= ranges[k + 1]) return true;
  }
  return false;
}

// What begins a comment in other languages.
export const NO_BLOCK_COMMENT = "there is no `/*`: a comment begins with " +
  "`//`, and the end of the line ends it";

function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}
function isHex(c: string): boolean {
  return isDigit(c) || (c >= "a" && c <= "f") || (c >= "A" && c <= "F");
}
function isLower(c: string): boolean {
  return (c >= "a" && c <= "z") || c === "_";
}
function isUpper(c: string): boolean {
  return c >= "A" && c <= "Z";
}
function isIdent(c: string): boolean {
  return isLower(c) || isUpper(c) || isDigit(c);
}

// Whether a `/` after `last` begins a RegExp rather than dividing: after
// nothing, after an operator but those a value ends with, `)`, `]`, `}`,
// the `^` of a link and the `!` after an optional, and after a keyword but
// those that are values.
function opens(last: Tok | undefined): boolean {
  if (last === undefined) return true;
  if (last.k === "op") {
    return ![")", "]", "}", "^"].includes(last.text) &&
      !(last.text === "!" && last.fix === "postfix");
  }
  if (last.k === "kw") {
    return !["self", "true", "false", "nil"].includes(last.text);
  }
  return false;
}

// `file` is recorded in every position, for error messages.
export function lex(src: string, file?: string): Tok[] {
  const toks: Tok[] = [];
  // A byte order mark, which some editors begin a file with, says nothing.
  let i = src[0] === "\ufeff" ? 1 : 0;
  let line = 1;
  let col = 1;

  function advance(n: number) {
    for (let k = 0; k < n; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  }

  // Whether the `/` before `k`, where a value may begin, is the operator
  // by itself, as in `ns.reduce(720, /)`, and begins no RegExp: a `)` is
  // next, or else a `]`, a `,` or the end of the line, and no other `/` is
  // on the line.
  function divides(k: number): boolean {
    while (src[k] === " " || src[k] === "\t" || src[k] === "\r") k++;
    if (src[k] === ")") return true;
    if (k < src.length && !"],\n".includes(src[k])) return false;
    while (k < src.length && src[k] !== "\n" && src[k] !== "/") k++;
    return src[k] !== "/";
  }

  // Where the operator that begins at `k` ends: `k` if none does. It
  // stops before a `//`, which begins a comment.
  function operatorEnd(k: number): number {
    const dotted = src[k] === "." && src[k + 1] === ".";
    if (!dotted && !OP_CHARS.includes(src[k])) return k;
    let j = k;
    while (
      j < src.length && !src.startsWith("//", j) &&
      (OP_CHARS.includes(src[j]) || (dotted && src[j] === "."))
    ) j++;
    return j;
  }

  // Whether the operator from `k` to `end` is between two values, or
  // before or after one, which its spaces say as in Swift: with space on
  // both sides or on neither it is infix, with space only after it
  // postfix, and with space only before it prefix. An opening bracket,
  // a comma, a `;` or a `:` before it counts as space, and so does a
  // closing one or a comment after it; a `.` after it counts as space if
  // nothing is before it.
  // Whether the `!` from `k` to `end` is after a value, and not between two
  // or before one.
  function afterValue(k: number, end: number): boolean {
    return k > 0 && !" \t\r\n([{,;:".includes(src[k - 1]) &&
      (fixity(k, end) === "postfix" || "([?^".includes(src[end]));
  }

  function fixity(k: number, end: number): Fix {
    const left = k > 0 && !" \t\r\n([{,;:".includes(src[k - 1]);
    const after = src[end];
    const right = after === undefined || src.startsWith("//", end)
      ? false
      : after === "."
      ? !left
      : !" \t\r\n)]},;:".includes(after);
    return left === right ? "infix" : left ? "postfix" : "prefix";
  }

  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      advance(1);
      continue;
    }
    if (src.startsWith("//", i)) {
      while (i < src.length && src[i] !== "\n") advance(1);
      continue;
    }
    const pos: Pos = { line, col, file };
    const last = toks[toks.length - 1];
    if (c === "/" && opens(last) && !divides(i + 1)) {
      if (src[i + 1] === "*") fail(pos, NO_BLOCK_COMMENT);
      // `/source/switches`: a RegExp. It ends at a `/` that is neither
      // escaped nor in a class, on the same line, and the letters right
      // after it are its switches. Its text is the switches, `/` and the
      // source.
      let j = i + 1;
      let inClass = false;
      while (true) {
        const d = j < src.length ? src[j] : "\n";
        if (d === "\n" || (d === "\\" && src[j + 1] === "\n")) {
          fail(pos, "a regular expression ends with `/` on its line");
        }
        if (d.charCodeAt(0) > 126) {
          fail(pos, "stage0 reads only ASCII in a regular expression");
        }
        if (d === "\\") j++;
        else if (d === "[" && !inClass) {
          inClass = true;
          if (src[j + 1] === "^") j++;
          if (src[j + 1] === "]") j++;
        } else if (d === "]") inClass = false;
        else if (d === "/" && !inClass) break;
        j++;
      }
      let k = j + 1;
      while (k < src.length && isLower(src[k])) k++;
      const text = src.slice(j + 1, k) + "/" + src.slice(i + 1, j);
      toks.push({ k: "regexp", text, pos });
      advance(k - i);
      continue;
    }
    if (isDigit(c) && last?.k === "op" && last.text === ".") {
      // After a dot it is a member of a tuple, `t.0`, and the next dot ends
      // it: `t.0.1` is two of them, not a float.
      let j = i;
      while (j < src.length && isDigit(src[j])) j++;
      toks.push({ k: "int", text: src.slice(i, j), pos });
      advance(j - i);
      continue;
    }
    if (isDigit(c)) {
      // Numbers: 42, 0x2a, 1.5, 1e9, 2.5e-3, and hex floats like 0x1.8p3,
      // where the exponent after `p` is a power of two written in decimal.
      // `at(k)` is "" past the end, which is no kind of digit.
      const at = (k: number) => k < src.length ? src[k] : "";
      // Where the digits from `k` end, with `_` between any two of them.
      const run = (k: number, ok: (c: string) => boolean): number => {
        for (;;) {
          if (ok(at(k))) k++;
          else if (at(k) === "_" && ok(at(k - 1))) {
            let m = k;
            while (at(m) === "_") m++;
            if (!ok(at(m))) {
              fail(pos, "a `_` in a number goes between two digits");
            }
            k = m;
          } else return k;
        }
      };
      // `0o17` and `0b101`: an integer in octal or binary, and a BigInt
      // with an `n` after it. It is handed on in decimal, as a hex one is.
      const radix = c !== "0"
        ? undefined
        : at(i + 1).toLowerCase() === "o"
        ? 8
        : at(i + 1).toLowerCase() === "b"
        ? 2
        : undefined;
      if (radix !== undefined) {
        const j = run(i + 2, isDigit);
        const digits = src.slice(i + 2, j).replaceAll("_", "");
        if (radix === 8) {
          if (digits === "") fail(pos, "`0o` needs octal digits after it");
          if (/[89]/.test(digits)) fail(pos, "`0o` takes the digits 0 to 7");
        } else {
          if (digits === "") fail(pos, "`0b` needs binary digits after it");
          if (/[2-9]/.test(digits)) fail(pos, "`0b` takes the digits 0 and 1");
        }
        if (at(j) === "." && isDigit(at(j + 1))) {
          fail(pos, "`0o` and `0b` write integers: there is no fraction");
        }
        const big = at(j) === "n" && !isIdent(at(j + 1));
        if (!big && isIdent(at(j))) {
          fail(pos, "identifier cannot start with a digit");
        }
        const text = BigInt((radix === 8 ? "0o" : "0b") + digits).toString();
        const raw = src.slice(i, j + (big ? 1 : 0));
        toks.push({ k: big ? "big" : "int", text, pos, raw });
        advance(raw.length);
        continue;
      }
      const hex = c === "0" && (at(i + 1) === "x" || at(i + 1) === "X");
      const digit = hex ? isHex : isDigit;
      let float = false;
      let j = hex ? i + 2 : i;
      const start = j;
      j = run(j, digit);
      // A dot belongs to the number only if a digit follows it or, in a hex
      // float, the exponent does: 0x1.p3 and 0x.8p3 are fine, as they are in C.
      const exponent = hex && at(j) === "." && j > start &&
        at(j + 1).toLowerCase() === "p";
      if (at(j) === "." && (digit(at(j + 1)) || exponent)) {
        float = true;
        j = run(j + 1, digit);
      }
      if (j === start) fail(pos, "`0x` needs hex digits after it");
      const mark = hex ? "p" : "e";
      if (at(j).toLowerCase() === mark) {
        const sign = at(j + 1) === "+" || at(j + 1) === "-" ? 1 : 0;
        if (isDigit(at(j + 1 + sign))) {
          float = true;
          j = run(j + 1 + sign, isDigit);
        }
      } else if (hex && float) {
        fail(pos, "a hex float needs an exponent, as in `0x1.8p0`");
      }
      if (!float && at(j) === "n" && !isIdent(at(j + 1))) {
        // `42n` is a BigInt, of as many digits as are written. It is
        // handed on in decimal, as a hex integer is.
        const digits = src.slice(i, j).replaceAll("_", "");
        const raw = src.slice(i, j + 1);
        toks.push({ k: "big", text: BigInt(digits).toString(), pos, raw });
        advance(j + 1 - i);
        continue;
      }
      if (isIdent(at(j))) {
        fail(pos, "identifier cannot start with a digit");
      }
      const raw = src.slice(i, j);
      const text = raw.replaceAll("_", "");
      if (float) {
        const bits = floatBits(text);
        if (bits === undefined) fail(pos, "float literal is out of range");
        // Both of what it may be: a Float64, and a Float32.
        toks.push({
          k: "float",
          text: bits.toString() + " " + floatBits32(text).toString(),
          pos,
          raw,
        });
      } else {
        // Hex integers are handed on in decimal.
        toks.push({
          k: "int",
          text: hex ? BigInt(text).toString() : text,
          pos,
          raw,
        });
      }
      advance(j - i);
      continue;
    }
    if (c === "$") {
      // `$0`, `$1`: the parameters of a closure that names none. `$` alone
      // is the function it is written in.
      let j = i + 1;
      while (j < src.length && isDigit(src[j])) j++;
      toks.push({ k: "lower", text: src.slice(i, j), pos });
      advance(j - i);
      continue;
    }
    if (isLower(c) || isUpper(c)) {
      let j = i;
      while (j < src.length && isIdent(src[j])) j++;
      const text = src.slice(i, j);
      const k: TokKind = KEYWORDS.includes(text)
        ? "kw"
        : isUpper(c)
        ? "upper"
        : "lower";
      toks.push({ k, text, pos });
      advance(j - i);
      continue;
    }
    if (c === '"' || c === "`") fail(pos, NO_STRING(c));
    if (c === "'") {
      // `'...'` on one line, or `'''...'''` over several.
      const close = src.startsWith("'''", i) ? "'''" : "'";
      const many = close.length === 3;
      advance(close.length);
      // One char per byte of the literal, each in 0..255.
      let value = "";
      while (true) {
        if (i >= src.length || (!many && src[i] === "\n")) {
          fail(
            pos,
            "unterminated literal: its closing `" + close + "` is missing",
          );
        }
        if (src.startsWith(close, i)) {
          advance(close.length);
          break;
        }
        const d = src[i];
        // A line ends with one byte, however the file ends its lines.
        if (many && d === "\r" && src[i + 1] === "\n") {
          advance(1);
          continue;
        }
        if (many && d === "\n") {
          value += "\n";
          advance(1);
          continue;
        }
        if (d === "\\") {
          const e = src[i + 1];
          if (e === "n") value += "\n";
          else if (e === "t") value += "\t";
          else if (e === "r") value += "\r";
          else if (e === "0") value += "\0";
          else if (e === "\\") value += "\\";
          else if (e === '"') value += '"';
          else if (e === "'") value += "'";
          else if (e === "x") {
            const hex = src.slice(i + 2, i + 4);
            if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
              fail({ line, col, file }, "`\\x` needs two hex digits");
            }
            value += String.fromCharCode(parseInt(hex, 16));
            advance(4);
            continue;
          } else if (many && e === "\n") {
            // A backslash at the end of a line joins it to the next.
          } else if (many && e === "\r" && src[i + 2] === "\n") {
            advance(1);
          } else if (e === "u") {
            fail({ line, col, file }, NO_UNICODE);
          } else fail({ line, col, file }, "unknown escape in a literal");
          advance(2);
          continue;
        }
        // Only printable ASCII is written as it is.
        const code = src.codePointAt(i)!;
        if (code < 32 || code > 126) {
          const ch = String.fromCodePoint(code);
          let escaped = "";
          for (const b of new TextEncoder().encode(ch)) {
            escaped += "\\x" + b.toString(16).padStart(2, "0");
          }
          const what = code < 32 || code === 127
            ? "a control character"
            : "`" + ch + "`";
          fail(
            { line, col, file },
            what + " is not printable ASCII: in a `Bytes` literal it is " +
              "written `" + escaped + "`",
          );
        }
        value += d;
        advance(1);
      }
      toks.push({ k: "str", text: value, pos });
      continue;
    }
    const run = operatorEnd(i);
    if (run > i) {
      const text = src.slice(i, run);
      const fix = fixity(i, run);
      if (/^!+$/.test(text) && afterValue(i, run)) {
        // `x!` is the value of an optional, and `x!!` of one in another:
        // what follows may touch it, as in `x![0]`.
        for (const one of text) {
          toks.push({
            k: "op",
            text: one,
            pos: { line, col, file },
            fix: "postfix",
          });
          advance(1);
        }
        continue;
      }
      if (/^>+=?$/.test(text)) {
        // `>>` also ends two lists of type arguments, so a run of `>`
        // is a token each, the last with its `=`; the parser makes a
        // shift of two that touch.
        for (let k = 0; k < text.length; k++) {
          if (text[k] === "=") continue;
          const one = text[k + 1] === "=" ? ">=" : ">";
          toks.push({ k: "op", text: one, pos: { line, col, file }, fix });
          advance(one.length);
        }
      } else {
        toks.push({ k: "op", text, pos, fix });
        advance(run - i);
      }
      continue;
    }
    const mark = PUNCTUATION.find((p) => src.startsWith(p, i));
    if (mark !== undefined) {
      // A `?` with space before it is the one of `cond ? a : b`, an
      // operator between values; one that touches what is before it
      // marks an optional, `T?`.
      const spaced = i === 0 || " \t\r\n([{,;:".includes(src[i - 1]);
      const fix: Fix | undefined = mark === "??"
        ? fixity(i, i + 2)
        : mark === "?" && spaced
        ? "infix"
        : undefined;
      toks.push(
        fix ? { k: "op", text: mark, pos, fix } : { k: "op", text: mark, pos },
      );
      advance(mark.length);
      continue;
    }
    const cp = src.codePointAt(i)!;
    if (within(NAME_RANGES, cp) || within(OPERATOR_RANGES, cp)) {
      fail(pos, NOT_ASCII(String.fromCodePoint(cp)));
    }
    if (cp > 127) {
      fail(pos, "unexpected `" + String.fromCodePoint(cp) + "`");
    }
    fail(pos, "unexpected `" + c + "`");
  }
  toks.push({ k: "eof", text: "", pos: { line, col, file } });
  return toks;
}
