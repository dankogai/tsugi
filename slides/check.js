// Runs every tsugi block of a deck with ../bin/tsugi and compares what it
// prints, or the error it gives, with the ```text block after it:
//   node check.js [pet-peeves.md]      (or: deno run -A check.js)
// A ```tsugi block must build and run; a ```tsugi-error block must fail,
// with the text after it in what it says on standard error. The programs run
// in a fresh directory beside a copy of ../modules, as at the root of a
// checkout.
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const tsugi = path.join(root, "bin", "tsugi");
const deck = path.join(__dirname, process.argv[2] || "pet-peeves.md");

// A slide's fenced blocks, in order: { lang, title, code }.
const fences = (text) => {
  const found = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^```(\S*)\s*(.*)$/);
    if (!m) continue;
    const code = [];
    for (i++; i < lines.length && !lines[i].startsWith("```"); i++) {
      code.push(lines[i]);
    }
    const title = (m[2].match(/title="([^"]*)"/) || [])[1] || "";
    found.push({ lang: m[1], title, code: code.join("\n") });
  }
  return found;
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tsugi-slides-"));
fs.cpSync(path.join(root, "modules"), path.join(tmp, "modules"), {
  recursive: true,
});
const run = (source) => {
  fs.writeFileSync(path.join(tmp, "p.tsugi"), source + "\n");
  const r = spawnSync(tsugi, ["run", "p.tsugi"], {
    cwd: tmp,
    encoding: "utf8",
    input: "",
  });
  return { ok: r.status === 0, out: r.stdout || "", err: r.stderr || "" };
};

let checks = 0, failures = 0;
const report = (n, what, ok, detail) => {
  checks++;
  if (!ok) {
    failures++;
    console.log(`FAIL slide ${n} ${what}: ${detail.trim()}`);
  }
};

fs.readFileSync(deck, "utf8").split(/^---$/m).forEach((slide, i) => {
  const n = i + 1, f = fences(slide);
  f.forEach((b, k) => {
    const next = f[k + 1] && f[k + 1].lang === "text" ? f[k + 1] : null;
    const name = b.title || JSON.stringify(b.code.split("\n")[0]);
    if (b.lang === "tsugi") {
      const r = run(b.code);
      report(n, `run ${name}`, r.ok, r.err.split("\n")[0]);
      if (r.ok && next) {
        report(
          n,
          `output of ${name}`,
          r.out.trim() === next.code.trim(),
          r.out,
        );
      }
    } else if (b.lang === "tsugi-error") {
      const r = run(b.code);
      const want = next ? next.code.trim() : "";
      report(
        n,
        `error of ${name}`,
        !r.ok && want !== "" && r.err.includes(want),
        r.ok ? "it ran" : r.err.split("\n")[0],
      );
    }
  });
});
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${checks - failures} of ${checks} checks pass`);
process.exit(failures ? 1 : 0);
