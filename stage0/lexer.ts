import { fail, type Pos } from "./ast.ts";

export type TokKind = "int" | "str" | "lower" | "upper" | "kw" | "op" | "eof";
export type Tok = { k: TokKind; text: string; pos: Pos };

const KEYWORDS = [
  "fn",
  "let",
  "var",
  "type",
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
];

// Longest first, so "=>" wins over "=".
const OPS = [
  "=>",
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
];

function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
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
    if (isDigit(c)) {
      let j = i;
      while (j < src.length && isDigit(src[j])) j++;
      if (j < src.length && isIdent(src[j])) {
        fail(pos, "identifier cannot start with a digit");
      }
      toks.push({ k: "int", text: src.slice(i, j), pos });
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
    if (c === '"') {
      advance(1);
      // One char per byte of the literal, each in 0..255.
      let value = "";
      while (true) {
        if (i >= src.length || src[i] === "\n") {
          fail(pos, "unterminated string literal");
        }
        const d = src[i];
        if (d === '"') {
          advance(1);
          break;
        }
        if (d === "\\") {
          const e = src[i + 1];
          if (e === "n") value += "\n";
          else if (e === "t") value += "\t";
          else if (e === "0") value += "\0";
          else if (e === "\\") value += "\\";
          else if (e === '"') value += '"';
          else if (e === "x") {
            const hex = src.slice(i + 2, i + 4);
            if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
              fail({ line, col, file }, "`\\x` needs two hex digits");
            }
            value += String.fromCharCode(parseInt(hex, 16));
            advance(4);
            continue;
          } else fail({ line, col, file }, "unknown escape in string literal");
          advance(2);
          continue;
        }
        // Any other character stands for the bytes of its UTF-8 encoding.
        const ch = String.fromCodePoint(src.codePointAt(i)!);
        for (const b of new TextEncoder().encode(ch)) {
          value += String.fromCharCode(b);
        }
        advance(ch.length);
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
