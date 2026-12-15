// Runs the examples of the documents and follows their links:
//
//   node documents/check.mjs [FILE.md...]     (or: deno run -A ...)
//
// An example is a ```typescript or ```ts block with a ```text block right
// after it. It is built by bin/tsugi and run by `wasmtime run --dir .`, in a
// directory of its own beside a copy of modules/, and must print the text. If
// the text is an error of the compiler, `x.tsugi:1:18: error: ...`, it must
// not build, and say that. A block after a line that names a file and ends
// with a colon, "`geometry.tsugi`:", is that file to the examples further
// down the page. What has no text after it is not run.
//
// A link to a file of the repository must lead to one, and to a heading of
// it if it says `#heading`. What is elsewhere is not asked for.
//
// With no FILE.md, it is every one that git has, but for the slides, which
// slides/check.js runs, and Dialogue.md, which tells of tsugi as it was: of
// those two only the links are followed.
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsugi = path.join(root, "bin", "tsugi");

// The fenced blocks of a page, in order: { lang, code, line, before, near },
// where `before` is the last line of words above it, and `near` whether
// nothing but empty lines is between it and the block before.
function fences(text) {
  const found = [];
  const lines = text.split("\n");
  let before = "", near = false;
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(/^( *)```(\S*)/);
    if (!open) {
      if (lines[i].trim() !== "") [before, near] = [lines[i], false];
      continue;
    }
    const line = i + 1, code = [];
    for (i++; i < lines.length && !/^ *```\s*$/.test(lines[i]); i++) {
      code.push(lines[i].slice(open[1].length));
    }
    found.push({ lang: open[2], code: code.join("\n"), line, before, near });
    near = true;
  }
  return found;
}

// The examples of a page: { page, line, code, want, files }.
function examples(page, text) {
  const found = [], files = {}, blocks = fences(text);
  blocks.forEach((b, i) => {
    if (b.lang !== "typescript" && b.lang !== "ts") return;
    const next = blocks[i + 1];
    const named = !b.near && b.before.match(/^`([\w/]+\.tsugi)`.*:$/);
    if (next?.lang === "text" && next.near) {
      found.push({
        page,
        line: b.line,
        code: b.code,
        want: next.code,
        files: { ...files },
      });
    }
    if (named) files[named[1]] = b.code;
  });
  return found;
}

// What a program says, its `\r\n`s as the `\n`s that a page has for them.
const run = (command, args, cwd) =>
  new Promise((done) => {
    const options = { cwd, timeout: 120000, maxBuffer: 1 << 26 };
    const child = execFile(command, args, options, (error, out, err) => {
      const said = err || (error ? error.message : "");
      done({ ok: !error, out: out.replace(/\r\n/g, "\n"), err: said });
    });
    child.stdin.end();
  });

// What is wrong with an example, or "".
async function wrong(example, dir) {
  const error = example.want.match(/^([\w/]+)\.tsugi:\d+:\d+: error: /);
  const name = error ? error[1] : "main";
  fs.cpSync(path.join(root, "modules"), path.join(dir, "modules"), {
    recursive: true,
  });
  const files = { ...example.files, [name + ".tsugi"]: example.code };
  for (const [file, code] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), code + "\n");
  }
  const want = example.want.trim();
  const built = await run(tsugi, ["build", name + ".tsugi"], dir);
  if (error) {
    if (built.ok) return "it builds, and should not";
    return built.err.trim() === want ? "" : `it says\n${built.err.trim()}`;
  }
  if (!built.ok) return built.err.trim();
  const ran = await run("wasmtime", ["run", "--dir", ".", "main.wasm"], dir);
  if (ran.out.trim() === want) return "";
  return `it prints\n${ran.out.trim()}\n${ran.err.trim()}`.trim();
}

// The anchors of a page's headings, as GitHub makes them.
const anchors = (text) => {
  const seen = new Map();
  return new Set(
    words(text).split("\n").filter((l) => /^#+ /.test(l)).map((l) => {
      const name = l.replace(/^#+ /, "").trim()
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, "").replace(/ /g, "-");
      const n = seen.get(name) ?? 0;
      seen.set(name, n + 1);
      return n === 0 ? name : `${name}-${n}`;
    }),
  );
};
// A page without its blocks of code.
const words = (text) => text.replace(/^ *```[^]*?^ *```\s*$/gm, "");

// The links of a page that lead nowhere, and how many it has.
function links(page, text) {
  const bad = [];
  let count = 0;
  const plain = words(text).replace(
    /(`+)[^`][^]*?\1/g,
    (code) => code.replace(/[[\]()]/g, "."),
  );
  for (const [, link] of plain.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/.test(link)) continue;
    count++;
    const [file, anchor] = link.split("#");
    const to = file
      ? path.resolve(root, path.dirname(page), decodeURIComponent(file))
      : path.resolve(root, page);
    if (!fs.existsSync(to)) bad.push(link);
    else if (
      anchor && to.endsWith(".md") &&
      !anchors(fs.readFileSync(to, "utf8")).has(decodeURIComponent(anchor))
    ) bad.push(link);
  }
  return { bad, count };
}

const told = process.argv.slice(2).map((f) =>
  path.relative(root, path.resolve(f))
);
const git = ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"];
const pages = told.length > 0
  ? told
  : execFileSync("git", git, { cwd: root, encoding: "utf8" }).trim().split(
    "\n",
  );

let failures = 0, linked = 0;
const all = [];
for (const page of pages) {
  const text = fs.readFileSync(path.join(root, page), "utf8");
  const { bad, count } = links(page, text);
  linked += count;
  failures += bad.length;
  for (const link of bad) console.log(`FAIL ${page}: no such link: ${link}`);
  if (page !== "Dialogue.md" && !page.startsWith("slides")) {
    all.push(...examples(page, text));
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tsugi-documents-"));
let next = 0;
await Promise.all(
  Array.from({ length: os.availableParallelism() }, async () => {
    while (next < all.length) {
      const n = next++, example = all[n];
      const dir = path.join(tmp, String(n));
      fs.mkdirSync(dir);
      const why = await wrong(example, dir);
      if (why) {
        failures++;
        console.log(`FAIL ${example.page}:${example.line}: ${why}`);
      }
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }),
);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(
  `${all.length} examples and ${linked} links in ${pages.length} pages, ${failures} wrong`,
);
process.exit(failures ? 1 : 0);
