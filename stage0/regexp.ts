// Checks a RegExp literal, `/source/switches`, as the RegExp of
// core.tsugi reads one: `rxParse` there and `checkRegExp` here go through a
// pattern in the same order and find the same first mistake, worded the
// same. Nothing here matches anything; core.tsugi compiles the pattern
// when the program runs.

type Node =
  | { k: "unit" }
  | { k: "seq"; xs: Node[] }
  | { k: "alt"; xs: Node[] }
  | { k: "group"; x: Node }
  | { k: "repeat"; x: Node; low: number; high: number }
  | { k: "zero" } // an assertion or a lookaround
  | { k: "ref" }; // a back reference

// How many units `n` always matches, or -1 if that is not fixed.
function length(n: Node): number {
  switch (n.k) {
    case "unit":
      return 1;
    case "zero":
      return 0;
    case "ref":
      return -1;
    case "group":
      return length(n.x);
    case "seq": {
      let total = 0;
      for (const x of n.xs) {
        const k = length(x);
        if (k < 0) return -1;
        total += k;
      }
      return total;
    }
    case "alt": {
      const k = length(n.xs[0]);
      return n.xs.every((x) => length(x) === k) ? k : -1;
    }
    case "repeat": {
      const k = length(n.x);
      if (k <= 0) return k;
      return n.low !== n.high ? -1 : k * n.low;
    }
  }
}

const POSIX = [
  "alnum",
  "alpha",
  "ascii",
  "blank",
  "cntrl",
  "digit",
  "graph",
  "lower",
  "print",
  "punct",
  "space",
  "upper",
  "word",
  "xdigit",
];

const isDigit = (c: number) => c >= 48 && c <= 57;
const isHex = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
const isWord = (c: number) =>
  isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const show = (c: number) => String.fromCodePoint(c);

// Characters, as core.tsugi's `graphemeEnd` makes them; Intl.Segmenter
// does the same work.
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Why `source` with `switches` is not a pattern, or undefined if it is.
export function checkRegExp(
  source: string,
  switches: string,
): string | undefined {
  const sw = { i: false, m: false, s: false, x: false, n: false };
  let bytesMode = false;
  let unicode = false;
  for (const s of switches) {
    if (s === "i" || s === "m" || s === "s" || s === "x" || s === "n") {
      sw[s] = true;
    } else if (s === "b") bytesMode = true;
    else if (s === "u") unicode = true;
    else return "unknown switch `" + s + "`";
  }
  if (bytesMode && unicode) {
    return "the switches `b` and `u` cannot both be on";
  }
  const cps = [...source].map((c) => c.codePointAt(0)!);
  let i = 0;
  let error: string | undefined;
  let groups = 0;
  const names = new Set<string>();
  const refs: number[] = [];
  const namedRefs: string[] = [];
  let flags = { ...sw };

  const failed = (why: string) => {
    if (error === undefined) error = why;
    i = cps.length;
  };
  const more = () => i < cps.length;
  const peek = (k: number) => i + k < cps.length ? cps[i + k] : -1;
  const eat = (c: number) => {
    if (peek(0) !== c) return false;
    i++;
    return true;
  };
  const skip = () => {
    if (!flags.x) return;
    while (more()) {
      const c = cps[i];
      if (c === 35) { while (more() && cps[i] !== 10) i++; }
      else if (c === 32 || (c >= 9 && c <= 13)) i++;
      else return;
    }
  };
  const text = (from: number, to: number) =>
    String.fromCodePoint(...cps.slice(from, to));

  // The units of literal code points: characters, or bytes.
  const units = (pending: number[]): Node[] => {
    if (error !== undefined) return [];
    if (bytesMode) return pending.map(() => ({ k: "unit" }));
    const s = String.fromCodePoint(...pending);
    return [...segmenter.segment(s)].map(() => ({ k: "unit" }));
  };

  const number = (from: number): [number, number] => {
    let j = from;
    let n = 0;
    while (j < cps.length && isDigit(cps[j])) {
      if (n <= 1000000) n = n * 10 + cps[j] - 48;
      j++;
    }
    return [n, j];
  };

  const quantifier = (): [number, number] | undefined => {
    const c = peek(0);
    let low = 0;
    let high = -1;
    if (c === 42) i++;
    else if (c === 43) {
      low = 1;
      i++;
    } else if (c === 63) {
      high = 1;
      i++;
    } else if (c === 123) {
      const [a, j] = number(i + 1);
      const first = j > i + 1;
      let k = j;
      let b = 0;
      let second = false;
      let comma = false;
      if (k < cps.length && cps[k] === 44) {
        comma = true;
        const [m, l] = number(k + 1);
        second = l > k + 1;
        b = m;
        k = l;
      }
      if (k >= cps.length || cps[k] !== 125 || (!first && !second)) {
        return undefined;
      }
      const written = text(i, k + 1);
      i = k + 1;
      low = first ? a : 0;
      high = !comma ? a : second ? b : -1;
      if (low > 65535 || high > 65535) {
        failed("a count is at most 65535");
        return undefined;
      }
      if (high >= 0 && high < low) {
        failed("the counts of `" + written + "` are out of order");
        return undefined;
      }
    } else return undefined;
    if (!eat(63)) eat(43);
    return [low, high];
  };

  const name = (close: number): string => {
    const start = i;
    while (more() && isWord(cps[i])) i++;
    const end = i;
    if (end === start || isDigit(cps[start]) || !eat(close)) {
      failed(
        "a group name is letters, digits and `_`, not first a digit, " +
          "and then `" + show(close) + "`",
      );
      return "";
    }
    return text(start, end);
  };

  const codePoint = (n: number) => {
    if (bytesMode && n > 255) {
      failed("in bytes mode, a byte is at most `\\xff`");
    } else if (n > 0x10ffff) failed("a code point is at most `\\x{10ffff}`");
    else if (!bytesMode && n >= 0xd800 && n <= 0xdfff) {
      failed("a surrogate is not a character");
    }
  };

  const octalFrom = (n: number, more_: number): number => {
    let k = 0;
    while (k < more_ && more() && cps[i] >= 48 && cps[i] <= 55) {
      n = n * 8 + cps[i] - 48;
      i++;
      k++;
    }
    codePoint(n);
    return n;
  };

  // After `\`: a code point, "set" for a set, or a node.
  const escape = (inClass: boolean): number | "set" | Node => {
    if (!more()) {
      failed("`\\` ends the pattern");
      return 0;
    }
    const c = cps[i++];
    if ("dDwWsShHvV".includes(show(c))) return "set";
    const simple = "tnrfea".indexOf(show(c));
    if (simple >= 0) return [9, 10, 13, 12, 27, 7][simple];
    if (c === 120) {
      let n = 0;
      if (eat(123)) {
        const start = i;
        while (more() && isHex(cps[i])) {
          if (n <= 0x10ffff) n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
        }
        if (i === start || !eat(125)) {
          failed("`\\x{` is followed by hex digits and `}`");
          return 0;
        }
      } else {
        let k = 0;
        while (k < 2 && more() && isHex(cps[i])) {
          n = n * 16 + parseInt(show(cps[i]), 16);
          i++;
          k++;
        }
      }
      codePoint(n);
      return n;
    }
    if (c === 111) {
      if (!eat(123)) {
        failed("`\\o` is followed by `{` and octal digits");
        return 0;
      }
      const start = i;
      let n = 0;
      while (more() && cps[i] >= 48 && cps[i] <= 55) {
        if (n <= 0x10ffff) n = n * 8 + cps[i] - 48;
        i++;
      }
      if (i === start || !eat(125)) {
        failed("`\\o{` is followed by octal digits and `}`");
        return 0;
      }
      codePoint(n);
      return n;
    }
    if (c === 99) {
      const x = peek(0);
      if (x < 32 || x > 126) {
        failed("`\\c` needs a character after it");
        return 0;
      }
      i++;
      return (x >= 97 && x <= 122 ? x - 32 : x) ^ 64;
    }
    if (c === 48) return octalFrom(0, 2);
    if (c === 112 || c === 80) {
      failed("`\\" + show(c) + "` is not supported yet");
      return 0;
    }
    if (inClass) {
      if (c === 98) return 8;
      if (c >= 49 && c <= 55) return octalFrom(c - 48, 2);
      if (c < 128 && isWord(c)) {
        failed("`\\" + show(c) + "` is not an escape in a class");
        return 0;
      }
      return c;
    }
    if (c === 78 || c === 88) return { k: "unit" };
    if (c === 82) {
      return bytesMode
        ? {
          k: "alt",
          xs: [{ k: "seq", xs: [{ k: "unit" }, { k: "unit" }] }, { k: "unit" }],
        }
        : { k: "unit" };
    }
    if ("bBAzZGK".includes(show(c))) return { k: "zero" };
    if (c === 69) return { k: "seq", xs: [] };
    if (c >= 49 && c <= 57) {
      const [n, j] = number(i - 1);
      i = j;
      refs.push(n);
      return { k: "ref" };
    }
    if (c === 103) {
      if (peek(0) === 60 || peek(0) === 39) {
        failed("recursion is not supported yet");
        return 0;
      }
      const braced = eat(123);
      const minus = eat(45);
      const [n, j] = number(i);
      if (j > i) {
        i = j;
        if (braced && !eat(125)) {
          failed("`\\g{` is not closed");
          return 0;
        }
        let group = n;
        if (minus) {
          group = groups - n + 1;
          if (n === 0 || group < 1) {
            failed("a relative reference goes back past the first group");
            return 0;
          }
        }
        refs.push(group);
        return { k: "ref" };
      }
      if (braced && !minus) {
        namedRefs.push(name(125));
        return { k: "ref" };
      }
      failed("`\\g` is followed by a group number or `{name}`");
      return 0;
    }
    if (c === 107) {
      const open = peek(0);
      const close = open === 60
        ? 62
        : open === 39
        ? 39
        : open === 123
        ? 125
        : -1;
      if (close < 0) {
        failed("`\\k` is followed by `<name>`, `'name'` or `{name}`");
        return 0;
      }
      i++;
      namedRefs.push(name(close));
      return { k: "ref" };
    }
    if (c < 128 && isWord(c)) {
      failed("`\\" + show(c) + "` is not an escape");
      return 0;
    }
    return c;
  };

  const klass = (): Node => {
    eat(94);
    let first = true;
    while (true) {
      if (!more()) {
        failed("`[` is not closed");
        return { k: "seq", xs: [] };
      }
      const c = cps[i];
      if (c === 93 && !first) {
        i++;
        break;
      }
      first = false;
      if (c === 91 && peek(1) === 58) {
        let j = i + 2;
        if (j < cps.length && cps[j] === 94) j++;
        const start = j;
        while (j < cps.length && cps[j] >= 97 && cps[j] <= 122) j++;
        if (j + 1 < cps.length && cps[j] === 58 && cps[j + 1] === 93) {
          const n = text(start, j);
          if (POSIX.includes(n)) {
            i = j + 2;
            continue;
          }
          failed("`[:" + n + ":]` is not a class");
          return { k: "seq", xs: [] };
        }
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) i++;
        if (more()) i += 2;
        continue;
      }
      let lo = -1;
      if (c === 92) {
        i++;
        const e = escape(true);
        if (typeof e === "number") lo = e;
        if (lo < 0) continue;
      } else {
        lo = c;
        i++;
      }
      if (peek(0) === 45 && peek(1) >= 0 && peek(1) !== 93) {
        i++;
        let hi = -1;
        const d = cps[i];
        if (d === 92) {
          i++;
          const e = escape(true);
          if (typeof e === "number") hi = e;
        } else if (!(d === 91 && peek(1) === 58)) {
          hi = d;
          i++;
        }
        if (error !== undefined) return { k: "seq", xs: [] };
        if (hi < 0) {
          failed("a range in a class must end in a character");
          return { k: "seq", xs: [] };
        }
        if (hi < lo) {
          failed(
            "the range `" + show(lo) + "-" + show(hi) + "` is out of order",
          );
          return { k: "seq", xs: [] };
        }
      }
    }
    return { k: "unit" };
  };

  const repeatable = (n: Node) =>
    n.k !== "zero" && !(n.k === "seq" && n.xs.length === 0);

  const body = (): Node => {
    const was = { ...flags };
    const n = alternation();
    flags = was;
    if (!eat(41)) failed("`(` is not closed");
    return n;
  };

  const named = (close: number): Node => {
    const n = name(close);
    if (error !== undefined) return { k: "seq", xs: [] };
    if (names.has(n)) {
      failed("the group name `" + n + "` is used twice");
      return { k: "seq", xs: [] };
    }
    groups++;
    names.add(n);
    return { k: "group", x: body() };
  };

  const behind = (n: Node): Node => {
    const alts = n.k === "alt" ? n.xs : [n];
    for (const a of alts) {
      if (length(a) < 0) failed("a lookbehind must be of a fixed length");
    }
    return { k: "zero" };
  };

  const group = (): Node | undefined => {
    if (peek(0) === 42) {
      failed("`(*` is not supported yet");
      return undefined;
    }
    if (!eat(63)) {
      if (flags.n) return body();
      groups++;
      return { k: "group", x: body() };
    }
    const c = peek(0);
    const d = peek(1);
    if (c === 58) {
      i++;
      return body();
    }
    if (c === 62) {
      i++;
      return { k: "group", x: body() };
    }
    if (c === 61 || c === 33) {
      i++;
      body();
      return { k: "zero" };
    }
    if (c === 60 && (d === 61 || d === 33)) {
      i += 2;
      return behind(body());
    }
    if (c === 60 || c === 39) {
      i++;
      return named(c === 60 ? 62 : 39);
    }
    if (c === 80 && d === 60) {
      i += 2;
      return named(62);
    }
    if (c === 80 && d === 61) {
      i += 2;
      namedRefs.push(name(41));
      return { k: "ref" };
    }
    if (c === 35) {
      while (more() && cps[i] !== 41) i++;
      if (!eat(41)) failed("`(?#` is not closed");
      return undefined;
    }
    if (c === 124) {
      failed("`(?|` is not supported yet");
      return undefined;
    }
    if (
      c === 82 || c === 38 || (c === 80 && d === 62) || isDigit(c) ||
      ((c === 43 || c === 45) && isDigit(d))
    ) {
      failed("recursion is not supported yet");
      return undefined;
    }
    if (c === 40) {
      failed("conditions are not supported yet");
      return undefined;
    }
    let on = true;
    const set = { ...flags };
    const start = i;
    while (more() && cps[i] !== 41 && cps[i] !== 58) {
      const s = show(cps[i]);
      if (s === "-") on = false;
      else if (s === "i" || s === "m" || s === "s" || s === "x" || s === "n") {
        set[s] = on;
      } else if (s === "b" || s === "u") {
        failed("`" + s + "` cannot be switched inside a pattern");
        return undefined;
      } else if (i === start) {
        failed("`(?" + s + "` is not a kind of group");
        return undefined;
      } else {
        failed("unknown switch `" + s + "`");
        return undefined;
      }
      i++;
    }
    if (!more()) {
      failed("`(` is not closed");
      return undefined;
    }
    const colon = cps[i] === 58;
    i++;
    const was = { ...flags };
    flags = set;
    if (!colon) return undefined;
    const n = body();
    flags = was;
    return n;
  };

  const sequence = (): Node => {
    const items: Node[] = [];
    let pending: number[] = [];
    let canRepeat = false;
    const flush = () => {
      if (pending.length === 0) return;
      items.push(...units(pending));
      pending = [];
    };
    while (true) {
      skip();
      if (!more()) break;
      const c = cps[i];
      if (c === 124 || c === 41) break;
      const q = quantifier();
      if (q !== undefined) {
        const [low, high] = q;
        if (pending.length > 0) {
          const us = units(pending);
          pending = [];
          const last = us.pop()!;
          items.push(...us, { k: "repeat", x: last, low, high });
        } else if (canRepeat) {
          const last = items.pop()!;
          items.push({ k: "repeat", x: last, low, high });
        } else {
          failed("`" + show(c) + "` follows nothing to repeat");
          break;
        }
        canRepeat = false;
        continue;
      }
      if (c === 92 && peek(1) === 81) {
        i += 2;
        while (more() && !(cps[i] === 92 && peek(1) === 69)) {
          pending.push(cps[i]);
          i++;
        }
        if (more()) i += 2;
        continue;
      }
      if (c === 92) {
        i++;
        const e = escape(false);
        if (typeof e === "number") pending.push(e);
        else if (e === "set") {
          flush();
          items.push({ k: "unit" });
          canRepeat = true;
        } else {
          flush();
          items.push(e);
          canRepeat = repeatable(e);
        }
        continue;
      }
      if (c === 40 || c === 91 || c === 46 || c === 94 || c === 36) {
        flush();
        i++;
        canRepeat = true;
        if (c === 40) {
          const g = group();
          if (g !== undefined) {
            items.push(g);
            canRepeat = repeatable(g);
          } else canRepeat = false;
        } else if (c === 91) items.push(klass());
        else if (c === 46) items.push({ k: "unit" });
        else {
          items.push({ k: "zero" });
          canRepeat = false;
        }
        continue;
      }
      pending.push(c);
      i++;
    }
    flush();
    return items.length === 1 ? items[0] : { k: "seq", xs: items };
  };

  function alternation(): Node {
    const alts = [sequence()];
    while (eat(124)) alts.push(sequence());
    return alts.length === 1 ? alts[0] : { k: "alt", xs: alts };
  }

  alternation();
  if (more()) failed("`)` closes nothing");
  for (const n of refs) {
    if (n > groups) failed("group " + n + " does not exist");
  }
  for (const n of namedRefs) {
    if (!names.has(n)) failed("there is no group named `" + n + "`");
  }
  return error;
}
