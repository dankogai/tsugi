// Renders a deck's Markdown to a .pptx beside it, with editable text:
//   node build.js [pet-peeves.md]
// keynote.applescript makes the .pdf from it. The form of the
// Markdown, and much of this, is that of Kelvin's intro slides.
const fs = require("fs"), path = require("path");
const pptxgen = require("pptxgenjs");

const SOURCE = process.argv[2] || "pet-peeves.md";
const ICON = path.join(__dirname, "tsugi-icon.png");
// the same on the color of the dark slides, around it and in its gaps
const ICON_DARK = path.join(__dirname, "tsugi-icon-dark.png");

// The mark's colors: vermilion, indigo and the ink of the wordmark.
const THEME = {
  name: "tsugi",
  headFontFace: "Georgia",
  bodyFontFace: "Arial",
  colors: {
    dk1: "20242E",
    lt1: "FFFFFF",
    dk2: "5A6070",
    lt2: "F1F0EC",
    accent1: "E4572E",
    accent2: "27407C",
    accent3: "F2B84B",
    accent4: "8C9BC4",
    accent5: "3F9A5B",
    accent6: "C8CBD6",
    // the mark's vermilion, which reads on the light slides and the dark
    hlink: "E4572E",
    folHlink: "E4572E",
  },
};
const CODE_FONT = "Menlo";
const SYNTAX = {
  plain: "F2F3F7",
  comment: "8E94A8",
  keyword: "F2B84B",
  type: "7FB3F0",
  string: "8FDC9B",
  number: "F39B7C",
  error: "FF8A6A",
};
const PANEL = "20242E";
const W = 13.333, H = 7.5, MX = 0.6, TOP = 1.5, BOTTOM = 6.95;

// How many columns a line takes in a fixed-width font: a wide code point
// two, and a mark that joins the one before it none.
const columns = (s) =>
  [...s].reduce((n, c) => {
    const u = c.codePointAt(0);
    if ((u >= 0x1f3fb && u <= 0x1f3ff) || u === 0x200d || u === 0xfe0f) {
      return n;
    }
    return n + (u >= 0x1100 ? 2 : 1);
  }, 0);

// --- The Markdown -----------------------------------------------------------

function parseInfo(rest) {
  const info = {};
  for (const m of rest.matchAll(/(\w+)(?:=(?:"([^"]*)"|(\S+)))?/g)) {
    info[m[1]] = m[2] ?? m[3] ?? "";
  }
  return info;
}

function parseSlide(text) {
  const slide = {
    layout: "code",
    title: "",
    paragraphs: [],
    bullets: [],
    fences: [],
    quotes: [],
    notes: "",
  };
  text = text.replace(
    /<!--\s*layout:\s*(\w+)\s*-->/,
    (_, l) => ((slide.layout = l), ""),
  );
  // "<!-- left: 3.6 -->" narrows the left column of a peeve
  text = text.replace(
    /<!--\s*left:\s*([\d.]+)\s*-->/,
    (_, w) => ((slide.left = Number(w)), ""),
  );
  text = text.replace(
    /<!--\s*notes:\s*([\s\S]*?)\s*-->/,
    (_, n) => ((slide.notes = n.replace(/\s+/g, " ")), ""),
  );
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const fence = l.match(/^```(\S*)\s*(.*)$/);
    if (fence) {
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) {
        code.push(lines[i]);
      }
      slide.fences.push({
        lang: fence[1],
        info: parseInfo(fence[2]),
        code: code.join("\n"),
      });
    } else if (l.startsWith("# ")) slide.title = l.slice(2).trim();
    else if (l.startsWith("- ")) slide.bullets.push(l.slice(2).trim());
    else if (l.startsWith("> ")) {
      // "> **Who**: words" opens a turn; a line without it goes on
      const q = l.slice(2).trim();
      // "**[Who](url)**:" names a source to link to as well
      const turn = q.match(/^\*\*(.+?)\*\*:\s*(.*)$/);
      if (turn) {
        const linked = turn[1].match(/^\[(.+)\]\((.+)\)$/);
        slide.quotes.push({
          who: linked ? linked[1] : turn[1],
          url: linked ? linked[2] : "",
          lines: [turn[2]],
        });
      }
      else if (slide.quotes.length) {
        slide.quotes[slide.quotes.length - 1].lines.push(q);
      } else slide.quotes.push({ who: "", lines: [q] });
    } else if (l.trim()) slide.paragraphs.push(l.trim());
  }
  return slide;
}

const parseDeck = (md) => md.split(/^---$/m).map(parseSlide);

// --- The presentation and its masters -------------------------------------

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "tsugi: pet peeves, fixed one at a time";
pres.author = "Dan Kogai";
pres.theme = {
  headFontFace: THEME.headFontFace,
  bodyFontFace: THEME.bodyFontFace,
};
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  objects: [
    { image: { path: ICON, x: W - MX - 0.5, y: 0.55, w: 0.5, h: 0.5 } },
    {
      placeholder: {
        options: {
          name: "title",
          type: "title",
          x: MX,
          y: 0.4,
          w: W - 2 * MX - 0.8,
          h: 0.8,
          fontFace: THEME.headFontFace,
          fontSize: 34,
          bold: true,
          color: C.text1,
          align: "left",
          valign: "middle",
          margin: 0,
        },
        text: "",
      },
    },
  ],
  slideNumber: {
    x: W - MX - 0.7,
    y: 7.02,
    w: 0.7,
    h: 0.3,
    fontSize: 11,
    color: C.text2,
    align: "right",
  },
});
pres.defineSlideMaster({
  title: "DARK",
  background: { color: C.text1 },
  objects: [
    {
      placeholder: {
        options: {
          name: "title",
          type: "title",
          x: 0.9,
          y: 2.0,
          w: W - 1.8,
          h: 1.6,
          fontFace: THEME.headFontFace,
          fontSize: 60,
          bold: true,
          color: C.background1,
          align: "left",
          valign: "bottom",
          margin: 0,
        },
        text: "",
      },
    },
  ],
});

// --- Text ------------------------------------------------------------------

// **bold** and `code` of a line, as runs of text
function inline(text, base = {}, code = {}) {
  const runs = [];
  for (const part of text.split(/(\*\*.+?\*\*|`[^`]+`)/)) {
    if (!part) continue;
    if (part.startsWith("**")) {
      runs.push(...inline(part.slice(2, -2), { ...base, bold: true }, code));
    } else if (part.startsWith("`")) {
      runs.push({
        text: part.slice(1, -1),
        options: { ...base, fontFace: CODE_FONT, ...code },
      });
    } else runs.push({ text: part, options: { ...base } });
  }
  return runs.length ? runs : [{ text, options: base }];
}

// The words each language keeps, for coloring its code.
const KEYWORDS = {
  tsugi:
    "let var if else for in while return struct union enum extend match use from export trait typealias self true false nil async await break continue",
  js:
    "const let var function return if else for of in new true false null undefined",
  python: "def return if else for in import from True False None print",
  go: "func var for range if else return map package import",
  rust: "fn let mut return if else for in match",
  java: "return new if else for int void class public static",
  c: "int return if else for while",
};
const keywords = (lang) =>
  new Set(
    (KEYWORDS[lang.replace("-error", "")] || KEYWORDS.tsugi).split(" "),
  );

// a line of code as colored tokens, as an editor would show it
function tokens(line, lang) {
  const words = keywords(lang);
  const comment = lang === "python" ? /^#.*$/ : null;
  const out = [];
  const re =
    /(\/\/.*$|#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`)|(\b\d[\dA-Za-z_.]*)|([A-Za-z_]\w*)|(\s+)|(.)/gu;
  for (const m of line.matchAll(re)) {
    if (m[1] && (m[1].startsWith("//") || (comment && comment.test(m[1])))) {
      out.push([m[1], SYNTAX.comment]);
    } else if (m[1]) out.push([m[1], SYNTAX.plain]);
    else if (m[2]) out.push([m[2], SYNTAX.string]);
    else if (m[3]) out.push([m[3], SYNTAX.number]);
    else if (m[4]) {
      const color = words.has(m[4])
        ? SYNTAX.keyword
        : /^[A-Z]/.test(m[4])
        ? SYNTAX.type
        : SYNTAX.plain;
      out.push([m[4], color]);
    } else out.push([m[0], SYNTAX.plain]);
  }
  return out.length ? out : [[" ", SYNTAX.plain]];
}

function codeRuns(code, lang, fontSize, colored) {
  const runs = [];
  const lines = code.split("\n");
  lines.forEach((line, n) => {
    const toks = colored ? tokens(line, lang) : [[line || " ", SYNTAX.plain]];
    toks.forEach(([text, color], k) => {
      runs.push({
        text,
        options: {
          color,
          fontFace: CODE_FONT,
          fontSize,
          breakLine: k === toks.length - 1 && n < lines.length - 1,
        },
      });
    });
  });
  return runs;
}

const CHAR = 0.602, LINE = 1.25; // Menlo's advance and line height
const HEAD = 0.36; // the strip above a panel that names it
// the height of a panel of code at a size
const codeHeight = (code, size, titled) =>
  (code.split("\n").length * size * LINE) / 72 + 0.3 + (titled ? HEAD : 0);
// the largest size at which code fits w by h inches, from 18 down to 11
function fitSize(code, w, h) {
  const lines = code.split("\n");
  const longest = Math.max(...lines.map(columns));
  for (let s = 18; s > 11; s -= 0.5) {
    if (
      (longest * s * CHAR) / 72 <= w - 0.4 &&
      (lines.length * s * LINE) / 72 <= h - 0.3
    ) return s;
  }
  return 11;
}

// a rounded panel of code, its name above it
function panel(slide, fence, x, y, w, h, opts = {}) {
  const titled = !!fence.info.title;
  const head = titled ? HEAD : 0;
  const size = opts.size || fitSize(fence.code, w, h - head);
  const colored = fence.lang !== "text" && opts.colored !== false;
  slide.addShape(pres.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: PANEL },
    line: { color: PANEL },
    objectName: `panel ${fence.info.title || fence.lang}`,
  });
  if (titled) {
    slide.addText(fence.info.title, {
      x: x + 0.2,
      y: y + 0.06,
      w: w - 0.4,
      h: HEAD,
      margin: 0,
      fontFace: CODE_FONT,
      fontSize: 11,
      color: SYNTAX.comment,
      isTextBox: true,
      objectName: `name ${fence.info.title}`,
    });
  }
  slide.addText(codeRuns(fence.code, fence.lang, size, colored), {
    x: x + 0.2,
    y: y + head + (titled ? 0.1 : 0.06),
    w: w - 0.3,
    h: h - head - 0.12,
    margin: 0,
    valign: titled && !opts.middle ? "top" : "middle",
    wrap: false,
    // lines in Japanese, or with an emoji, are of a taller font
    ...(/[\u3000-\uffff]/.test(fence.code)
      ? { lineSpacing: Math.round(size * LINE) }
      : { lineSpacingMultiple: 1.04 }),
    isTextBox: true,
    objectName: `code ${fence.info.title || fence.lang}`,
  });
  return size;
}

// what the compiler says of a tsugi-error block, on a card of its own
const ERROR_SIZE = 14;
const errorHeight = (msg, w) => {
  const per = Math.floor(((w - 0.5) * 72) / (ERROR_SIZE * CHAR));
  return Math.ceil(columns("error: " + msg) / per) * ERROR_SIZE * LINE / 72 +
    0.3;
};
function errorCard(slide, msg, x, y, w, h) {
  slide.addShape(pres.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: C.background2 },
    line: { color: C.background2 },
    objectName: "message card",
  });
  slide.addText(
    [
      { text: "error: ", options: { bold: true, color: C.accent1 } },
      { text: msg, options: { color: C.text1 } },
    ],
    {
      x: x + 0.25,
      y: y + 0.04,
      w: w - 0.4,
      h: h - 0.08,
      margin: 0,
      fontFace: CODE_FONT,
      fontSize: ERROR_SIZE,
      valign: "middle",
      isTextBox: true,
      objectName: "message",
    },
  );
}

// A column of blocks, each code with what it prints or the error it gives,
// laid out from y down to bottom at the one size at which all fit.
function column(slide, fences, x, y, w, bottom, draw = true) {
  const items = [];
  for (let i = 0; i < fences.length; i++) {
    const f = fences[i], next = fences[i + 1];
    if (f.lang === "tsugi-error" && next && next.lang === "text") {
      items.push({ fence: f }, { error: next.code });
      i++;
    } else items.push({ fence: f });
  }
  const gap = 0.14;
  const height = (it, size) =>
    it.error !== undefined
      ? errorHeight(it.error, w)
      : codeHeight(it.fence.code, size, !!it.fence.info.title);
  let size = 22;
  for (; size > 11; size -= 0.5) {
    const total = items.reduce((a, it) => a + height(it, size), 0) +
      gap * (items.length - 1);
    const wide = Math.max(
      ...items.filter((it) => it.fence).map((it) =>
        Math.max(...it.fence.code.split("\n").map(columns))
      ),
    );
    if (total <= bottom - y && (wide * size * CHAR) / 72 <= w - 0.4) break;
  }
  let cy = y;
  for (const it of items) {
    const h = height(it, size);
    if (!draw) {
      cy += h + gap;
      continue;
    }
    if (it.error !== undefined) errorCard(slide, it.error, x, cy, w, h);
    else panel(slide, it.fence, x, cy, w, h, { size, middle: true });
    cy += h + gap;
  }
  return cy - gap - y;
}

function point(slide, text, y, h = 0.6) {
  slide.addText(inline(text, {}, { color: C.accent1 }), {
    x: MX,
    y,
    w: W - 2 * MX - 0.8,
    h,
    margin: 0,
    fontSize: 19,
    color: C.text1,
    valign: "middle",
    isTextBox: true,
    objectName: "point",
  });
}

// cards in a column, one for each bullet
function cards(slide, bullets, x, y, w, h, size = 16) {
  const gap = 0.16, ch = (h - gap * (bullets.length - 1)) / bullets.length;
  bullets.forEach((b, i) => {
    const cy = y + i * (ch + gap);
    slide.addShape(pres.ShapeType.roundRect, {
      x,
      y: cy,
      w,
      h: ch,
      rectRadius: 0.08,
      fill: { color: C.background2 },
      line: { color: C.background2 },
      objectName: "point card",
    });
    slide.addText(inline(b, {}, { fontSize: size - 1, color: C.accent1 }), {
      x: x + 0.2,
      y: cy + 0.06,
      w: w - 0.4,
      h: ch - 0.12,
      margin: 0,
      fontSize: size,
      color: C.text1,
      valign: "middle",
      isTextBox: true,
      objectName: "point",
    });
  });
}

// cards in three columns, each a name and what it stands for; returns where
// the row after them would begin
function namedCards(slide, bullets, y0, h, size, gap = 0.25) {
  const cols = 3;
  const w = (W - 2 * MX - gap * (cols - 1)) / cols;
  const rows = Math.ceil(bullets.length / cols);
  bullets.forEach((b, i) => {
    const [, name, what] = b.match(/^\*\*(.+?)\*\*:\s*(.*)$/);
    const x = MX + (i % cols) * (w + gap);
    const y = y0 + Math.floor(i / cols) * (h + gap);
    slide.addShape(pres.ShapeType.roundRect, {
      x,
      y,
      w,
      h,
      rectRadius: 0.08,
      fill: { color: C.background2 },
      line: { color: C.background2 },
      objectName: `card ${name}`,
    });
    slide.addText(inline(name, {}, {}), {
      x: x + 0.2,
      y: y + 0.12,
      w: w - 0.4,
      h: 0.42,
      margin: 0,
      fontFace: CODE_FONT,
      bold: true,
      fontSize: 17,
      color: C.accent2,
      isTextBox: true,
      objectName: `card name ${name}`,
    });
    slide.addText(inline(what, {}, { fontSize: 13, color: C.accent1 }), {
      x: x + 0.2,
      y: y + 0.58,
      w: w - 0.4,
      h: h - 0.7,
      margin: 0,
      valign: "top",
      fontSize: size,
      color: C.text2,
      isTextBox: true,
      objectName: `card text ${name}`,
    });
  });
  return y0 + rows * (h + gap);
}

// --- Layouts -----------------------------------------------------------------

const layouts = {
  title(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    slide.addImage({
      path: ICON_DARK,
      x: W - 0.9 - 2.6,
      y: 1.1,
      w: 2.6,
      h: 2.6,
    });
    slide.addText(s.paragraphs[0], {
      x: 0.9,
      y: 3.75,
      w: W - 1.8,
      h: 0.8,
      margin: 0,
      fontFace: THEME.headFontFace,
      italic: true,
      fontSize: 30,
      color: C.accent3,
      isTextBox: true,
      objectName: "tagline",
    });
    slide.addText(s.paragraphs[1], {
      x: 0.9,
      y: 4.65,
      w: W - 1.8,
      h: 0.5,
      margin: 0,
      fontSize: 20,
      color: C.accent6,
      isTextBox: true,
      objectName: "subtitle",
    });
  },
  closing(slide, s) {
    slide.addText(s.title, { placeholder: "title", fontSize: 44 });
    slide.addText(s.paragraphs[0], {
      x: 0.9,
      y: 3.85,
      w: W - 1.8,
      h: 0.6,
      margin: 0,
      fontFace: CODE_FONT,
      fontSize: 24,
      color: C.accent3,
      isTextBox: true,
      objectName: "link",
      hyperlink: { url: "https://" + s.paragraphs[0] },
    });
    slide.addText(s.paragraphs[1] || "", {
      x: 0.9,
      y: 4.5,
      w: W - 1.8,
      h: 0.4,
      margin: 0,
      fontSize: 16,
      color: C.accent6,
      isTextBox: true,
      objectName: "license",
    });
  },
  // the mark, large, and what it stands for
  mark(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const side = 4.6, y = TOP + 0.2;
    slide.addImage({ path: ICON, x: MX + 0.3, y, w: side, h: side });
    const x = MX + side + 1.0, w = W - MX - x, gap = 0.25;
    const h = (side - gap * (s.bullets.length - 1)) / s.bullets.length;
    s.bullets.forEach((b, i) => {
      const [, name, what] = b.match(/^\*\*(.+?)\*\*:\s*(.*)$/);
      const cy = y + i * (h + gap);
      slide.addShape(pres.ShapeType.roundRect, {
        x,
        y: cy,
        w,
        h,
        rectRadius: 0.08,
        fill: { color: C.background2 },
        line: { color: C.background2 },
        objectName: `meaning ${name}`,
      });
      const cjk = /[\u3000-\u9fff]/.test(name);
      slide.addText(name, {
        x: x + 0.25,
        y: cy,
        w: 2.3,
        h,
        margin: 0,
        valign: "middle",
        fontFace: cjk ? "Hiragino Mincho ProN" : THEME.headFontFace,
        bold: true,
        fontSize: cjk ? 30 : 21,
        color: i === 1 ? C.accent2 : C.accent1,
        isTextBox: true,
        objectName: `word ${name}`,
      });
      slide.addText(inline(what), {
        x: x + 2.6,
        y: cy,
        w: w - 2.8,
        h,
        margin: 0,
        valign: "middle",
        fontSize: 18,
        color: C.text1,
        isTextBox: true,
        objectName: `what ${name}`,
      });
    });
  },
  // code on the left, what it prints and the points it makes on the right
  code(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const [code, out] = s.fences;
    const leftW = 7.2, gap = 0.35, y = TOP;
    const rightX = MX + leftW + gap, rightW = W - MX - rightX;
    panel(slide, code, MX, y, leftW, BOTTOM - y);
    let outH = 0;
    if (out) {
      const longest = Math.max(...out.code.split("\n").map(columns));
      const size = Math.max(
        11,
        Math.min(16, ((rightW - 0.4) * 72) / longest / CHAR),
      );
      outH = codeHeight(out.code, size, !!out.info.title);
      panel(slide, out, rightX, BOTTOM - outH, rightW, outH, { size });
    }
    const room = BOTTOM - y - (out ? outH + 0.25 : 0);
    const n = s.bullets.length;
    cards(slide, s.bullets, rightX, y, rightW, Math.min(room, n * 1.5));
  },
  // another language's way on the left, tsugi's on the right
  peeve(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const ours = (f) => /^tsugi|^text$/.test(f.lang);
    const theirs = s.fences.filter((f) => !ours(f));
    const tsugi = s.fences.filter(ours);
    const said = s.paragraphs[0];
    const bottom = said ? BOTTOM - 0.8 : BOTTOM, gap = 0.4;
    const leftW = s.left || 4.9, rightX = MX + leftW + gap, rightW = W - MX - rightX;
    // both columns from one line, the pair in the middle of the room
    const tall = Math.max(
      column(slide, theirs, MX, TOP, leftW, bottom, false),
      column(slide, tsugi, rightX, TOP, rightW, bottom, false),
    );
    const y = TOP + Math.max(0, (bottom - TOP - tall) / 2);
    column(slide, theirs, MX, y, leftW, bottom + (y - TOP));
    column(slide, tsugi, rightX, y, rightW, bottom + (y - TOP));
    if (said) point(slide, said, bottom + 0.15, 0.65);
  },
  // what tsugi refuses, each beside what it says, and the points below
  errors(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const pairs = [];
    for (let i = 0; i + 1 < s.fences.length; i += 2) {
      pairs.push([s.fences[i], s.fences[i + 1]]);
    }
    const cardsH = s.bullets.length ? 1.9 : 0;
    const top = TOP, bottom = BOTTOM - (cardsH ? cardsH + 0.25 : 0);
    const gap = 0.16,
      h = (bottom - top - gap * (pairs.length - 1)) /
        pairs.length;
    const leftW = 4.4;
    pairs.forEach(([code, msg], i) => {
      const y = top + i * (h + gap);
      panel(slide, code, MX, y, leftW, h, { size: 17 });
      errorCard(
        slide,
        msg.code,
        MX + leftW + 0.2,
        y,
        W - 2 * MX - leftW - 0.2,
        h,
      );
    });
    if (cardsH) {
      const n = s.bullets.length, cg = 0.25;
      const w = (W - 2 * MX - cg * (n - 1)) / n;
      s.bullets.forEach((b, i) => {
        cards(slide, [b], MX + i * (w + cg), BOTTOM - cardsH, w, cardsH, 17);
      });
    }
  },
  // a turn of the dialogue, as said, and the link it named
  quote(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const q = s.quotes[0], x = MX, y = TOP + 0.1, w = 7.6, h = 3.4;
    slide.addShape(pres.ShapeType.roundRect, {
      x,
      y,
      w,
      h,
      rectRadius: 0.12,
      fill: { color: C.background2 },
      line: { color: C.background2 },
      objectName: `turn ${q.who}`,
    });
    slide.addText(q.who, {
      x: x + 0.35,
      y: y + 0.2,
      w: w - 0.7,
      h: 0.35,
      margin: 0,
      bold: true,
      fontSize: 16,
      color: C.accent1,
      isTextBox: true,
      objectName: `speaker ${q.who}`,
    });
    const runs = [];
    q.lines.forEach((l, i) => {
      runs.push({
        text: l,
        options: {
          breakLine: i < q.lines.length - 1,
          paraSpaceAfter: 10,
        },
      });
    });
    slide.addText(runs, {
      x: x + 0.35,
      y: y + 0.65,
      w: w - 0.7,
      h: h - 0.85,
      margin: 0,
      valign: "top",
      fontFace: THEME.headFontFace,
      italic: true,
      fontSize: 24,
      color: C.text1,
      isTextBox: true,
      objectName: `words ${q.who}`,
    });
    // the link itself, large
    const lx = x + w + 0.5, lw = W - MX - lx;
    slide.addShape(pres.ShapeType.roundRect, {
      x: lx,
      y,
      w: lw,
      h,
      rectRadius: 0.12,
      fill: { color: PANEL },
      line: { color: PANEL },
      objectName: "the link",
    });
    slide.addText(
      [
        { text: "T", options: { color: SYNTAX.type } },
        { text: "^", options: { color: C.accent1 } },
      ],
      {
        x: lx,
        y: y + 0.35,
        w: lw,
        h: 1.9,
        margin: 0,
        align: "center",
        valign: "middle",
        fontFace: CODE_FONT,
        bold: true,
        fontSize: 110,
        isTextBox: true,
        objectName: "T^",
      },
    );
    slide.addText("a link to a T, Link<T>", {
      x: lx,
      y: y + 2.4,
      w: lw,
      h: 0.6,
      margin: 0,
      align: "center",
      fontFace: CODE_FONT,
      fontSize: 16,
      color: SYNTAX.comment,
      isTextBox: true,
      objectName: "Link<T>",
    });
    point(slide, s.paragraphs[0], y + h + 0.45, 0.9);
    slide.addText("Dialogue.md, on the day Ref became Link", {
      x: MX,
      y: y + h + 1.4,
      w: W - 2 * MX,
      h: 0.4,
      margin: 0,
      fontSize: 14,
      color: C.text2,
      isTextBox: true,
      objectName: "source",
    });
  },
  cards(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const end = namedCards(slide, s.bullets, TOP, 1.6, 15);
    point(slide, s.paragraphs[0], end + 0.1, 0.7);
  },
  // a saying, who said it, and what was taken from whom
  steal(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const q = s.quotes[0];
    slide.addText(q.lines.join(" "), {
      x: MX,
      y: TOP - 0.05,
      w: W - 2 * MX,
      h: 0.7,
      margin: 0,
      fontFace: THEME.headFontFace,
      italic: true,
      fontSize: 32,
      color: C.text1,
      isTextBox: true,
      objectName: "saying",
    });
    slide.addText("— attributed to " + q.who, {
      x: MX,
      y: TOP + 0.65,
      w: W - 2 * MX,
      h: 0.35,
      margin: 0,
      fontSize: 15,
      color: C.accent2,
      isTextBox: true,
      objectName: "attribution",
      ...(q.url ? { hyperlink: { url: q.url } } : {}),
    });
    const end = namedCards(slide, s.bullets, TOP + 1.3, 1.45, 14, 0.22);
    point(slide, s.paragraphs[0], end - 0.15, 0.6);
  },
  stats(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const isBig = (b) => /^\*\*[\d,]+\*\*/.test(b);
    const big = s.bullets.filter(isBig),
      docs = s.bullets.filter((b) => !isBig(b));
    const gap = 0.3, w = (W - 2 * MX - gap * 2) / 3, y = TOP, h = 1.9;
    big.forEach((b, i) => {
      const [, num, what] = b.match(/^\*\*(.+?)\*\*\s*(.*)$/);
      const x = MX + i * (w + gap);
      slide.addShape(pres.ShapeType.roundRect, {
        x,
        y,
        w,
        h,
        rectRadius: 0.1,
        fill: { color: C.background2 },
        line: { color: C.background2 },
        objectName: `stat ${num}`,
      });
      slide.addText(num, {
        x: x + 0.2,
        y: y + 0.12,
        w: w - 0.4,
        h: 1.0,
        margin: 0,
        fontFace: THEME.headFontFace,
        bold: true,
        fontSize: 56,
        color: C.accent1,
        isTextBox: true,
        objectName: `number ${num}`,
      });
      slide.addText(inline(what, {}, { fontSize: 14, color: C.accent2 }), {
        x: x + 0.2,
        y: y + 1.12,
        w: w - 0.4,
        h: 0.68,
        margin: 0,
        valign: "top",
        fontSize: 15,
        color: C.text2,
        isTextBox: true,
        objectName: `label ${num}`,
      });
    });
    let qy = y + h + 0.35;
    const leftW = 7.3;
    if (s.quotes.length) {
      slide.addText(s.quotes[0].lines.join(" "), {
        x: MX,
        y: qy,
        w: leftW,
        h: 0.7,
        margin: 0,
        fontFace: THEME.headFontFace,
        italic: true,
        fontSize: 28,
        color: C.text1,
        isTextBox: true,
        objectName: "quote",
      });
    }
    slide.addText(
      inline(s.paragraphs[0], {}, { fontSize: 16, color: C.accent1 }),
      {
        x: MX,
        y: qy + (s.quotes.length ? 0.75 : 0),
        w: leftW,
        h: 1.5,
        margin: 0,
        valign: "top",
        fontSize: 20,
        color: C.text2,
        isTextBox: true,
        objectName: "story",
      },
    );
    const dx = MX + leftW + 0.4, dw = W - MX - dx, dh = 1.0;
    docs.forEach((b, i) => {
      const dy = qy + i * (dh + 0.2);
      slide.addShape(pres.ShapeType.roundRect, {
        x: dx,
        y: dy,
        w: dw,
        h: dh,
        rectRadius: 0.08,
        fill: { color: C.text1 },
        line: { color: C.text1 },
        objectName: "record card",
      });
      slide.addText(inline(b, { color: C.background1 }, { color: C.accent3 }), {
        x: dx + 0.2,
        y: dy + 0.06,
        w: dw - 0.4,
        h: dh - 0.12,
        margin: 0,
        valign: "middle",
        fontSize: 16,
        color: C.background1,
        isTextBox: true,
        objectName: "record",
      });
    });
  },
  try(slide, s) {
    slide.addText(s.title, { placeholder: "title" });
    const y = TOP, panelH = 2.6, cols = 3, gap = 0.22;
    const w = (W - 2 * MX - gap * (cols - 1)) / cols;
    panel(slide, s.fences[0], MX, y, W - 2 * MX, panelH, {
      size: 18,
      colored: false,
    });
    const rows = Math.ceil(s.bullets.length / cols), y0 = y + panelH + gap;
    const h = (BOTTOM - y0 - gap * (rows - 1)) / rows;
    s.bullets.forEach((b, i) => {
      const x = MX + (i % cols) * (w + gap);
      const cy = y0 + Math.floor(i / cols) * (h + gap);
      cards(slide, [b], x, cy, w, h, 16);
    });
  },
};

// --- The file ------------------------------------------------------------------

// the theme's colors, which pptxgenjs cannot write itself; a scheme color in
// an option that takes hex is an error here, as PowerPoint would refuse it
async function applyTheme(file, theme) {
  const JSZip = require(
    require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }),
  );
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slots = [
    "dk1",
    "lt1",
    "dk2",
    "lt2",
    "accent1",
    "accent2",
    "accent3",
    "accent4",
    "accent5",
    "accent6",
    "hlink",
    "folHlink",
  ];
  const scheme = `<a:clrScheme name="${theme.name}">` +
    slots.map((k) => `<a:${k}><a:srgbClr val="${theme.colors[k]}"/></a:${k}>`)
      .join("") +
    "</a:clrScheme>";
  const part = "ppt/theme/theme1.xml";
  const xml = await zip.file(part).async("string");
  zip.file(
    part,
    xml.replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => scheme)
      .replace(
        /(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g,
        (_, head) => `${head}${theme.name}"`,
      ),
  );
  for (const name of Object.keys(zip.files)) {
    if (zip.files[name].dir) {
      delete zip.files[name];
      continue;
    }
    if (!name.endsWith(".xml")) continue;
    const text = await zip.file(name).async("string");
    const bad = text.match(/<a:srgbClr val="((?![0-9A-Fa-f]{6}")[^"]*)"/);
    if (bad) throw new Error(`${name}: '${bad[1]}' is no hex color`);
  }
  fs.writeFileSync(
    file,
    await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }),
  );
}

async function main() {
  const deck = parseDeck(
    fs.readFileSync(path.join(__dirname, SOURCE), "utf8"),
  );
  for (const s of deck) {
    const dark = s.layout === "title" || s.layout === "closing";
    const slide = pres.addSlide({ masterName: dark ? "DARK" : "CONTENT" });
    if (!layouts[s.layout]) {
      throw new Error(`no layout '${s.layout}' for '${s.title}'`);
    }
    layouts[s.layout](slide, s);
    if (s.notes) slide.addNotes(s.notes);
  }
  const file = path.join(__dirname, SOURCE.replace(/\.md$/, ".pptx"));
  await pres.writeFile({ fileName: file });
  await applyTheme(file, THEME);
  console.log(`${deck.length} slides: ${path.basename(file)}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
