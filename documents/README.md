# tsugi documents

| Document                     | What it covers                                           |
| ---------------------------- | -------------------------------------------------------- |
| [tour.md](tour.md)           | the language by example, start here                      |
| [reference.md](reference.md) | every construct, rule and built-in, stated precisely     |
| [numbers.md](numbers.md)     | `Int64` and `Float64`, and floats as text                |
| [design.md](design.md)       | the decisions behind the language and why they were made |
| [stage0.md](stage0.md)       | how the bootstrap compiler works inside                  |
| [roadmap.md](roadmap.md)     | what is missing, and what self-hosting still needs       |

These describe the language as the stage0 compiler in [`../stage0`](../stage0)
implements it today. tsugi is young and still changing; where a document and
the compiler disagree, the compiler's tests in `stage0/tests` are the
authority, and the document is the bug.

Every complete program in these documents has been compiled and run, and the
output shown beneath it is what it printed.
