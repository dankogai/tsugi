# Slides

Talks about tsugi. Each is a Markdown source, of the form that
[Kelvin's intro slides](https://github.com/dankogai/kelvin/tree/main/intro)
use; the `.pptx`, `.key` and `.pdf` beside it are made from it.

| Source | Is |
| --- | --- |
| [pet-peeves.md](pet-peeves.md) | tsugi by the pet peeves of other languages that it fixes, 23 slides: [PDF](pet-peeves.pdf) |

## Render

```sh
cd slides
npm install
npm run render      # checks the code, then writes the .pptx, .key and .pdf
```

- `npm run check`, or `node check.js`, runs each ```` ```tsugi ```` block
  with `../bin/tsugi` and compares what it prints with the
  ```` ```text ```` block after it. A ```` ```tsugi-error ```` block must
  fail, saying what the block after it says. Blocks in other languages show
  what those languages do, and are not run.
- `npm run pptx` writes only the `.pptx`, with no need for Keynote.
- `npm run render` needs Keynote, on macOS. The first run may ask to let
  your terminal control Keynote: allow it.

## Edit

- Slides are split by a line of `---`.
- `<!-- layout: name -->` picks the layout, one of `build.js`'s `layouts`:
  `title`, `mark`, `code`, `peeve`, `errors`, `quote`, `cards`, `steal`,
  `stats`, `try` and `closing`.
- `peeve` puts the blocks of other languages on the left and tsugi's on
  the right, each with what it prints or the error it gives.
  `<!-- left: 3.6 -->` makes the left column narrower than its 4.9 inches,
  where tsugi's side needs the room.
- `steal` has a saying, `> **[Who](url)**: words`, above cards of what was
  taken from whom.
- `<!-- notes: ... -->` holds the speaker notes.
- `tsugi-icon.png` and `tsugi-icon-dark.png` are `../assets/tsugi-icon.svg`
  made into pictures, the second on the dark slides' color.

## Known limits

- Code is set in Menlo, which PowerPoint on Windows replaces.
- The overflow on slide 11 traps with wasmtime's own words, which do not
  say "overflow".
