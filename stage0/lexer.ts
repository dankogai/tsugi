import { fail, type Pos } from "./ast.ts";
import { floatBits, floatBits32 } from "./float.ts";

export type TokKind =
  | "int"
  | "float"
  | "str"
  | "lower"
  | "upper"
  | "kw"
  | "op"
  | "regexp"
  | "eof";
export type Tok = { k: TokKind; text: string; pos: Pos };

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
];

// Longest first, so "=>" wins over "=". The shifts `<<` and `>>` are not
// here: `>>` also ends two lists of type arguments, so the parser makes a
// shift of two tokens that touch.
// Double quotes and backticks are for a `String`, text that knows about
// Unicode. stage0 has the type, which core.tsugi gives, but reads no
// literal of it: its world is ASCII.
const NO_STRING = (quote: string) =>
  (quote === "`" ? "a backtick" : "`" + quote + "`") +
  " begins a `String` literal, which stage0 does not " +
  "read: use the compiler written in tsugi, or `String('...')`";
const NO_UNICODE = "there is no `\\u` in a `Bytes` literal: write the " +
  "bytes, as in `\\xe6\\xac\\xa1`";
const OPS = [
  "&+=",
  "&-=",
  "&*=",
  "&/=",
  "&<<",
  "&>>",
  "&+",
  "&-",
  "&*",
  "&/",
  "++=",
  "&=",
  "|=",
  "~=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "??",
  "..<",
  "...",
  "=>",
  "::",
  "===",
  "!==",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "++",
  "||",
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
  "=",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "!",
  "&",
  "|",
  "^",
  "~",
];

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
// nothing, after an operator but `)`, `]` and `}`, and after a keyword
// but those that are values.
function opens(last: Tok | undefined): boolean {
  if (last === undefined) return true;
  if (last.k === "op") return ![")", "]", "}"].includes(last.text);
  if (last.k === "kw") {
    return !["self", "true", "false", "nil"].includes(last.text);
  }
  return false;
}

// `file` is recorded in every position, for error messages.
export function lex(src: string, file?: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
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
    if (c === "/" && opens(last)) {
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
      if (isIdent(at(j))) {
        fail(pos, "identifier cannot start with a digit");
      }
      const text = src.slice(i, j).replaceAll("_", "");
      if (float) {
        const bits = floatBits(text);
        if (bits === undefined) fail(pos, "float literal is out of range");
        // Both of what it may be: a Float64, and a Float32.
        toks.push({
          k: "float",
          text: bits.toString() + " " + floatBits32(text).toString(),
          pos,
        });
      } else {
        // Hex integers are handed on in decimal.
        toks.push({
          k: "int",
          text: hex ? BigInt(text).toString() : text,
          pos,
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
    let matched = false;
    for (const op of OPS) {
      if (src.startsWith(op, i)) {
        toks.push({ k: "op", text: op, pos });
        advance(op.length);
        matched = true;
        break;
      }
    }
    if (!matched) fail(pos, "unexpected character `" + c + "`");
  }
  toks.push({ k: "eof", text: "", pos: { line, col, file } });
  return toks;
}
