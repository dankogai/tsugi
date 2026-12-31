#!/bin/sh
# Builds and tests the compiler with wasmtime alone, without stage0:
#
#   1. bootstrap/tsugi.wasm builds the compiler from compiler/main.tsugi;
#   2. what it built builds the compiler again, twice, and the last two
#      must be the same module;
#   3. that compiler is put through the golden tests in stage0/tests, which
#      stage0/test.ts describes, the examples, and the tests of `String`
#      literals in compiler/tests/string;
#   4. where there is Deno, Node or Bun, the tests of BigInt and of Promise
#      are built with `--js` and run by bin/tsugi-js, a JavaScript engine's
#      BigInt and Promise in place of tsugi's own, and must print the same;
#      and `fetch`, which only such an engine has, what fetch.js.out says,
#      and `Sys`, what sys.js.out says; and the tests whose names begin
#      with `js`, which use the functions of JavaScript modules and are
#      built no other way;
#      and there the tests whose names begin with `lib`, which are built
#      with `--lib`, are called by the JavaScript beside each, and those
#      that begin with `libjs`, built with `--js` too, by way of the file
#      that is made beside the module;
#   5. a program reads files by paths that begin with `..` and with `/`, and
#      lists, asks about and removes what is in a directory, by each engine;
#   6. each of the mistakes that stop a program says why and where;
#      `bin/tsugi run` builds a program and runs it, with the environment,
#      also by a link to it,
#      `--version` says the version that stage0 does and the commit of the
#      checkout, and `Sys::version` says the same version; and it says how
#      it is used, and what to do where there is no wasmtime, and what
#      stopped a program whose calls nest too deeply.
#
# Run it from anywhere: sh bootstrap/test.sh
#
# The golden tests run side by side, as many at once as the machine has
# processors, or as TSUGI_JOBS says. Several runs can share the tests, as
# stage0's do: with TSUGI_SHARD=K/N in the environment a run is the Kth of
# N, counted from 1, and takes every Nth of the golden tests and of those
# built with `--js`, and the first takes as well those that are not shared
# out. Without it a run takes them all. Each builds the compiler.
set -eu

# The compiler makes much and keeps little. wasmtime begins with a small
# heap for that, and grows it by collecting again and again: begun at 1 GiB,
# it compiles three or four times as fast. A module compiled ahead of time
# must be run with the heap it was compiled for.
heap="-O gc-heap-initial-size=1073741824"

tsugi() {
  # shellcheck disable=SC2086
  wasmtime run $heap --allow-precompiled --dir . "$work/tsugi.cwasm" "$@"
}

# The golden test of the file $1, in the directory of the tests: it passes
# if it fails to compile with the error of NAME.err, or compiles and prints
# NAME.out, and NAME.stderr if there is one, and ends with NAME.status or 0.
# What it comes to is kept in $work/results: NAME.pass, or NAME.fail, which
# says why.
golden() {
  source=$1
  base=${source%.tsugi}
  base=${base%/main}
  out=$work/results/$base.out
  err=$work/results/$base.err
  fail=$work/results/$base.fail
  status=0
  tsugi build "$source" "$base.wasm" >"$out" 2>"$err" || status=$?
  if [ -f "$base.err" ]; then
    # It must not compile, and say why.
    if [ "$status" -eq 1 ] && cmp -s "$err" "$base.err"; then
      : >"$work/results/$base.pass"
    else
      echo "FAIL $source: the error differs" >"$fail"
      diff "$base.err" "$err" | head -20 >>"$fail" || true
    fi
    return 0
  fi
  if [ "$status" -ne 0 ]; then
    echo "FAIL $source: does not compile" >"$fail"
    head -20 "$err" >>"$fail"
    return 0
  fi
  # Its arguments are the lines of NAME.args.
  set --
  if [ -f "$base.args" ]; then
    while IFS= read -r arg; do set -- "$@" "$arg"; done <"$base.args"
  fi
  input=/dev/null
  if [ -f "$base.in" ]; then input=$base.in; fi
  status=0
  wasmtime run --dir . "$base.wasm" "$@" \
    <"$input" >"$out" 2>"$err" || status=$?
  want=0
  if [ -f "$base.status" ]; then want=$(cat "$base.status"); fi
  wanted=/dev/null
  if [ -f "$base.stderr" ]; then wanted=$base.stderr; fi
  if cmp -s "$out" "$base.out" && cmp -s "$err" "$wanted" &&
    [ "$status" -eq "$want" ]; then
    : >"$work/results/$base.pass"
  else
    echo "FAIL $source: status $status" >"$fail"
    # What it printed that it should not have, and what it did not.
    diff "$base.out" "$out" | head -20 >>"$fail" || true
    diff "$wanted" "$err" | head -20 >>"$fail" || true
  fi
}

# This script runs itself so for each golden test, below.
if [ "${1:-}" = --golden ]; then
  work=$TSUGI_TEST_WORK
  cd "$work/tests"
  golden "$2"
  exit 0
fi

shard=${TSUGI_SHARD:-1/1}
k=${shard%%/*}
n=${shard#*/}
case $shard in
*[!0-9/]* | */*/* | /* | */) k=0 ;;
*/*) ;;
*) k=0 ;;
esac
if [ "$k" -lt 1 ] || [ "$k" -gt "$n" ]; then
  echo "TSUGI_SHARD is \`$shard\`: expected K/N, K from 1 to N" >&2
  exit 2
fi
# Whether the test at $1, counted from 1 in its list, is this run's.
mine() {
  [ $((($1 - 1) % n)) -eq $((k - 1)) ]
}

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cd "$root"
mkdir -p "$work/build"
cp -R compiler "$work/compiler"
cd "$work"
# shellcheck disable=SC2086
wasmtime run $heap --dir . "$root/bootstrap/tsugi.wasm" \
  build compiler/main.tsugi build/1.wasm
# shellcheck disable=SC2086
wasmtime run $heap --dir . build/1.wasm build compiler/main.tsugi build/2.wasm
# shellcheck disable=SC2086
wasmtime run $heap --dir . build/2.wasm build compiler/main.tsugi build/3.wasm
if ! cmp -s build/2.wasm build/3.wasm; then
  echo "the compiler does not build itself into itself" >&2
  exit 1
fi
echo "ok   the compiler builds itself"

# Compiled once for the machine, so that each test starts at once.
# shellcheck disable=SC2086
wasmtime compile $heap -o "$work/tsugi.cwasm" build/3.wasm

cp -R "$root/stage0/tests" "$work/tests"
# The examples are tested with them, each against the NAME.out beside it.
cp "$root"/examples/*.tsugi "$root"/examples/*.out "$work/tests/"
# And so are the tests of `String` literals, which stage0 does not read.
cp "$root"/compiler/tests/string/* "$work/tests/"
# Those of the modules in modules/ use them from ./modules, as a program would:
# into the folder of the test of that name, whose files are named otherwise.
cp "$root"/modules/*.tsugi "$work/tests/modules/"
cd "$work/tests"
# Where output.tsugi must find that it may not write.
mkdir forbidden
chmod 555 forbidden
mkdir "$work/results"
# One that uses a JavaScript module is for a JavaScript engine, below.
# world_url.tsugi writes .tsugi/ and tsugi.lock where the others are
# compiled, so it runs alone, after them.
at=0
for source in *.tsugi */main.tsugi; do
  case $source in js* | lib* | world_url.tsugi) continue ;; esac
  at=$((at + 1))
  if mine "$at"; then echo "$source"; fi
done >"$work/golden"
jobs=${TSUGI_JOBS:-$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 2)}
# One that ends otherwise than by a result is counted below as without one.
TSUGI_TEST_WORK=$work xargs -n 1 -P "$jobs" \
  sh "$root/bootstrap/test.sh" --golden <"$work/golden" || true
if [ "$k" -eq 1 ]; then
  echo world_url.tsugi >>"$work/golden"
  golden world_url.tsugi
fi
passed=0
failed=0
while IFS= read -r source; do
  base=${source%.tsugi}
  base=${base%/main}
  if [ -f "$work/results/$base.pass" ]; then
    passed=$((passed + 1))
  else
    failed=$((failed + 1))
    if [ -f "$work/results/$base.fail" ]; then
      cat "$work/results/$base.fail" >&2
    else
      echo "FAIL $source: no result" >&2
    fi
  fi
done <"$work/golden"
part=
if [ "$n" -gt 1 ]; then part=" ($k/$n)"; fi
echo "$passed passed, $failed failed$part"
[ "$failed" -eq 0 ]

# A program built with `--js` has the BigInt and the Promise of a
# JavaScript engine, and prints what it does with tsugi's own; with a
# NAME.js.out, it prints that instead. It needs such an engine to run: each
# that is here is tried, by way of bin/tsugi-js, with the module that
# `tsugi build --js` wrote and with the program built in memory.
#
# A test whose name begins with `js` uses the functions of a JavaScript
# module, a file it names by its path from its own, so its module is
# written beside its source. With a NAME.err, it must not compile.
ran=0
for engine in deno node bun; do
  command -v "$engine" >/dev/null 2>&1 || continue
  ran=$((ran + 1))
  at=0
  for source in bigint*.tsugi async*.tsugi promise*.tsugi fetch.tsugi \
    sys.tsugi file.tsugi buffer*.tsugi js*.tsugi js*/main.tsugi; do
    at=$((at + 1))
    if ! mine "$at"; then continue; fi
    base=${source%.tsugi}
    name=${base%/main}
    if [ -f "$name.err" ]; then
      status=0
      tsugi build --js "$source" "$base.js.wasm" 2>"$work/err" || status=$?
      if [ "$status" -ne 1 ] || ! cmp -s "$work/err" "$name.err"; then
        echo "FAIL $source: built with --js, the error differs" >&2
        exit 1
      fi
      continue
    fi
    want=$name.out
    if [ -f "$name.js.out" ]; then want=$name.js.out; fi
    tsugi build --js "$source" "$base.js.wasm"
    for program in "$base.js.wasm" "--js $source"; do
      # shellcheck disable=SC2086
      TSUGI_JS=$engine TSUGI_WASM="$work/build/3.wasm" \
        "$root/bin/tsugi-js" $program >"$work/out" 2>"$work/err" || true
      if ! cmp -s "$work/out" "$want" || [ -s "$work/err" ]; then
        echo "FAIL $source: built with --js, $engine prints something else" >&2
        diff "$want" "$work/out" | head -20 >&2 || true
        head -20 "$work/err" >&2
        exit 1
      fi
    done
  done
  echo "ok   BigInt, Promise and modules of a JavaScript engine: $engine"
  # Without permissions deno would ask to read the module.
  if [ "$engine" = deno ]; then run="deno run --allow-read"; else run=$engine; fi
  at=0
  for source in lib*.tsugi; do
    at=$((at + 1))
    if ! mine "$at"; then continue; fi
    name=${source%.tsugi}
    status=0
    case $source in libjs*) flags="--lib --js" ;; *) flags=--lib ;; esac
    if [ -f "$name.d.ts" ]; then mv "$name.d.ts" "$name.types"; fi
    # shellcheck disable=SC2086
    tsugi build $flags "$source" "$name.wasm" 2>"$work/err" || status=$?
    if [ -f "$name.err" ]; then
      if [ "$status" -eq 1 ] && cmp -s "$work/err" "$name.err"; then continue; fi
      echo "FAIL $source: built with $flags, the error differs" >&2
      exit 1
    fi
    if [ -f "$name.types" ] && ! cmp -s "$name.d.ts" "$name.types"; then
      echo "FAIL $source: the types beside it differ" >&2
      diff "$name.types" "$name.d.ts" | head -20 >&2 || true
      exit 1
    fi
    # shellcheck disable=SC2086
    $run "$root/bootstrap/lib.mjs" "$PWD/$name" >"$work/out" 2>"$work/err" ||
      true
    if ! cmp -s "$work/out" "$name.out" || [ -s "$work/err" ]; then
      echo "FAIL $source: called by $engine, it gives something else" >&2
      diff "$name.out" "$work/out" | head -20 >&2 || true
      head -20 "$work/err" >&2
      exit 1
    fi
  done
  echo "ok   libraries, called by a JavaScript engine: $engine"
done
if [ "$ran" -eq 0 ]; then
  echo "skip what needs a JavaScript engine: no deno, node or bun"
fi

# The rest is not shared out: the first run has it.
if [ "$k" -ne 1 ]; then exit 0; fi

# A program is given directories by name, and finds a file in the one whose
# name its path begins with: here `.`, `..` and the whole path of $work.
# The golden tests built paths.wasm and trap.wasm, where this run had them.
if [ ! -f paths.wasm ]; then tsugi build paths.tsugi paths.wasm; fi
if [ ! -f trap.wasm ]; then tsugi build trap/main.tsugi trap.wasm; fi
mkdir "$work/tests/inner"
cd "$work/tests/inner"
got=$(wasmtime run --dir . --dir .. --dir "$work" ../paths.wasm \
  ../paths.args "$work/tests/paths.args" ../../build/1.wasm /etc/hosts |
  sed 's/: [0-9]* bytes$/: read/')
want="../paths.args: read
$work/tests/paths.args: read
../../build/1.wasm: permission denied
/etc/hosts: permission denied"
if [ "$got" != "$want" ]; then
  echo "FAIL paths out of the directory: $got" >&2
  exit 1
fi
echo "ok   paths out of the directory"

# What stops a program says why and at which line, and ends it with the
# status 70: each of the cases of trap/main.tsugi, as trap.cases has them.
cd "$work/tests"
cases=$(wasmtime run trap.wasm)
case=0
while [ "$case" -lt "$cases" ]; do
  status=0
  wasmtime run trap.wasm "$case" 2>&1 || status=$?
  if [ "$status" -ne 70 ]; then echo "case $case: status $status"; fi
  case=$((case + 1))
done >"$work/out"
if [ "$cases" -eq 0 ] || ! cmp -s "$work/out" trap.cases; then
  echo "FAIL traps" >&2
  diff trap.cases "$work/out" | head -20 >&2 || true
  exit 1
fi
echo "ok   $cases traps say why and where"

# What an engine prints of $1.wasm, which may read and write here.
printed() {
  if [ "$engine" = wasmtime ]; then
    wasmtime run --dir . "$1.wasm" || true
  else
    TSUGI_JS=$engine "$root/bin/tsugi-js" "$1.wasm" || true
  fi
}

# A file larger than a memory of 32 bits is read and written at its places.
# It is empty but for those, and takes next to no room on the disk.
mkdir "$work/large"
cat >"$work/large/large.tsugi" <<'END'
let gib = 1 << 30
let work():Result<(), FileError> {
  let f = try File::create('large.bin')
  try f.write('begin')
  try f.write('middle', at: 4 * gib - 3)
  try f.write('end', at: 5 * gib - 3)
  say(f.count == 5 * gib, f.read(count: 5), f.read(at: 4 * gib - 3, count: 6))
  try f.write('more')
  say(f.read(at: 5 * gib - 3), f.count - 5 * gib)
  f.close()
}
let main() { say(work()) }
END
cd "$work/large"
tsugi build large.tsugi large.wasm
want="trueok('begin')ok('middle')
ok('endmore')4
ok(())"
for engine in wasmtime deno node bun; do
  command -v "$engine" >/dev/null 2>&1 || continue
  got=$(printed large)
  rm -f large.bin
  if [ "$got" != "$want" ]; then
    echo "FAIL a file of 5 GiB, by $engine: $got" >&2
    exit 1
  fi
done
echo "ok   a file of 5 GiB"

# What is in a directory, what is at a path, and removing it: more names than
# are read at once, one that is not ASCII, and what is told of each mistake.
mkdir "$work/directory"
cat >"$work/directory/directory.tsugi" <<'END'
let work():Result<(), FileError> {
  try makeDirectory('t/a/b')
  try writeFile('t/one.txt', '1')
  try writeFile("t/日本.txt".bytes, '123')
  say((try readDirectory('t')).map { Text::fromUTF8($0) ?? "?" })
  let info = try fileInfo("t/日本.txt".bytes)
  let age = Date::now().since(info.modified).seconds
  say(info.isFile, " ", info.count, " ", (-60.0 ... 60.0).has(age))
  let inner = try fileInfo('t/a')
  say(inner.isDirectory, " ", inner.count, " ", fileInfo('t/one.txt/x'))
  say(removeFile('t/a'), removeDirectory('t'), removeDirectory('t/one.txt'))
  say(readDirectory('t/none'), readDirectory('t/one.txt'))
  try removeDirectory('t/a/b')
  try removeDirectory('t/a')
  for name in try readDirectory('t') { try removeFile('t/' ++ name) }
  say(try readDirectory('t'))
  try removeDirectory('t')
  for i in 0 ..< 1000 {
    try makeDirectory(`many/a name so long that few fit ${i}`.bytes)
  }
  let many = try readDirectory('many')
  say(many.count, many == many.sorted(), Set(...many).count)
  for name in many { try removeDirectory('many/' ++ name) }
  removeDirectory('many')
}
say(work())
END
cd "$work/directory"
tsugi build directory.tsugi directory.wasm
want='["a", "one.txt", "日本.txt"]
true 3 true
true 0 err(no such file or directory)
err(is a directory)err(directory not empty)err(no such file or directory)
err(no such file or directory)err(no such file or directory)
[]
1000true1000
ok(())'
for engine in wasmtime deno node bun; do
  command -v "$engine" >/dev/null 2>&1 || continue
  got=$(printed directory)
  if [ "$got" != "$want" ]; then
    echo "FAIL what is in a directory, by $engine: $got" >&2
    exit 1
  fi
done
echo "ok   what is in a directory"
cd "$work/large"

# A Buffer of nearly all that a memory of 32 bits has, and a part of such a
# file read into its end. It is touched here and there, and takes no room for
# the rest.
cat >"$work/large/buffer.tsugi" <<'END'
let gib = 1 << 30
let work():Result<(), FileError> {
  let w = Buffer<F32>(1_000_000_000)
  w[-1] = 0.5
  w[10] = 1.0
  w[600_000_000] = 1.5
  say(w.count, ' ', w[0], w[600_000_000], w[999_999_999])
  let f = try File::create('large.bin')
  try f.write(from: w, part: 999_999_998..., at: 5 * gib)
  try f.write(from: w, part: 600_000_000 ..< 600_000_002)
  w[-1] = 7.0
  say(try f.read(at: 5 * gib, into: w, part: 999_999_994...))
  say(w[999_999_994...])
  // There is no room for another, until it is given back.
  say(Buffer<Byte>::of(gib).map { $0.count })
  w.free()
  let next = Buffer<F32>(1000)
  say(next.count, ' ', next[10])
  f.close()
}
let main() { say(work()) }
END
tsugi build buffer.tsugi buffer.wasm
want="1000000000 0.01.50.5
16
[0.0, 0.5, 1.5, 0.0, 0.0, 7.0]
nil
1000 0.0
ok(())"
for engine in wasmtime deno node bun; do
  command -v "$engine" >/dev/null 2>&1 || continue
  got=$(printed buffer)
  rm -f large.bin
  if [ "$got" != "$want" ]; then
    echo "FAIL a Buffer of 3.7 GiB, by $engine: $got" >&2
    exit 1
  fi
done
cd "$work/tests"
echo "ok   a Buffer of 3.7 GiB"

# `bin/tsugi run` builds a program and runs it at once, with the compiler
# just built.
set --
while IFS= read -r arg; do set -- "$@" "$arg"; done <input.args
TSUGI_WASM="$work/build/3.wasm" "$root/bin/tsugi" run input.tsugi "$@" \
  <input.in >"$work/out"
if ! cmp -s "$work/out" input.out; then
  echo "FAIL tsugi run" >&2
  exit 1
fi
echo "ok   tsugi run"

# What is several directories up is read by a program and by the compiler, and
# written to, by the way up to it.
mkdir -p "$work/up/a/b/c"
echo 'export let two = 2' >"$work/up/two.tsugi"
cat >"$work/up/a/b/c/x.tsugi" <<'END'
use { two } from '../../../two.tsugi'
let main() {
  say(two, readFile('../../../two.tsugi').value!)
  say(writeFile('../../../out.txt', 'a'))
}
END
got=$(cd "$work/up/a/b/c" && "$root/bin/tsugi" run x.tsugi) || true
(cd "$work/up/a/b/c" && "$root/bin/tsugi" build x.tsugi ../../../x.wasm) || true
if [ "$got" != "2export let two = 2

ok(())" ] || [ ! -s "$work/up/x.wasm" ] || [ ! -s "$work/up/out.txt" ]; then
  echo "FAIL tsugi and directories above: $got" >&2
  exit 1
fi
echo "ok   tsugi reaches the directories above"

# It and bin/tsugi-js find what is beside them when run by a link, or by a
# link to one, as from a directory of PATH.
mkdir "$work/bin" "$work/links"
ln -s "$root/bin/tsugi" "$work/links/tsugi"
ln -s ../links/tsugi "$work/bin/tsugi"
got=$(PATH="$work/bin:$PATH" env tsugi --version) || true
want=$("$root/bin/tsugi" --version)
if [ "$got" != "$want" ]; then
  echo "FAIL tsugi by a link: $got, not $want" >&2
  exit 1
fi
echo "ok   tsugi by a link"

# What a program uses by URL and has not got, and where it is fetched to.
got=$(tsugi needs err_use_url_unfetched.tsugi; tsugi needs use_url/main.tsugi)
want="https://tsugi.example/lib/far.tsugi .tsugi/https/tsugi.example/lib/far.tsugi"
if [ "$got" != "$want" ]; then
  echo "FAIL tsugi needs: $got" >&2
  exit 1
fi
got=$(tsugi needs err_use_url_double.tsugi)
if [ "$got" != "$want
https://tsugi.example/lib/near.tsugi .tsugi/https/tsugi.example/lib/near.tsugi" ]; then
  echo "FAIL tsugi needs, of a URL in double quotes: $got" >&2
  exit 1
fi
echo "ok   tsugi needs"

# `bin/tsugi --version` says the version that stage0 says it is, and the
# commit of the checkout where there is one.
got=$(TSUGI_WASM="$work/build/3.wasm" "$root/bin/tsugi" --version)
want=$(sed -n 's/^const VERSION = "\(.*\)";$/tsugi \1/p' \
  "$root/stage0/main.ts")
commit=$(git -C "$root" rev-parse --short HEAD 2>/dev/null) || commit=
if [ -n "$commit" ]; then want="$want ($commit)"; fi
if [ -z "$want" ] || [ "$got" != "$want" ]; then
  echo "FAIL tsugi --version: $got, where stage0 says $want" >&2
  exit 1
fi
echo "ok   tsugi --version: $got"

# But not the commit of a checkout that tsugi is only a part of.
mkdir -p "$work/other/tsugi/bin" "$work/other/tsugi/bootstrap"
cp "$root/bin/tsugi" "$work/other/tsugi/bin/"
cp "$work/build/3.wasm" "$work/other/tsugi/bootstrap/tsugi.wasm"
if git -C "$work/other" init -q 2>/dev/null; then
  git -C "$work/other" -c user.name=test -c user.email=test@example.com \
    commit -q --allow-empty --no-gpg-sign -m test
  got=$("$work/other/tsugi/bin/tsugi" --version)
  if [ "$got" != "${want% (*}" ]; then
    echo "FAIL tsugi --version in another checkout: $got" >&2
    exit 1
  fi
  echo "ok   tsugi --version in another checkout: $got"
fi

# What `bin/tsugi` says to who does not know it: the last of what it says,
# and its status, for each command line.
says() {
  want=$1
  shift
  status=0
  said=$(TSUGI_WASM="$work/build/3.wasm" "$@" 2>&1) || status=$?
  got="$status $(printf '%s\n' "$said" | tail -1)"
  if [ "$got" != "$want" ]; then
    echo "FAIL $*: $got, not $want" >&2
    exit 1
  fi
}
site="The language by example: https://tsugi-lang.github.io"
says "0 $site" "$root/bin/tsugi" help
says "0 $site" "$root/bin/tsugi" --help
says "2 $site" "$root/bin/tsugi"
says "2 tsugi: to run a program: tsugi run a.tsugi" "$root/bin/tsugi" a.tsugi
says '2 tsugi: there is no command `walk`; see tsugi help' \
  "$root/bin/tsugi" walk a.tsugi
says "2 usage: tsugi run [--js | --native] FILE.tsugi [ARG...]" \
  "$root/bin/tsugi" run
says "2 usage: tsugi build [--js] [--lib] FILE.tsugi [OUT.wasm]" \
  "$root/bin/tsugi" build --js
says "2 usage: tsugi build [--js] [--lib] FILE.tsugi [OUT.wasm]" \
  "$root/bin/tsugi" build --lib
says "2 tsugi: a library is not run: build it with tsugi build --lib" \
  "$root/bin/tsugi" run --lib input.tsugi
says "2 usage: tsugi check [--js] [--lib] FILE.tsugi" \
  "$root/bin/tsugi" check input.tsugi input.tsugi
says "0 " "$root/bin/tsugi" check input.tsugi
says "0 " "$root/bin/tsugi" check --js js_use.tsugi
says "0 " "$root/bin/tsugi" check --lib lib_numbers.tsugi
says "0 " "$root/bin/tsugi" check --lib --js \
  "$root/examples/mandelbrot/mandelbrot.tsugi"
says "1 $(cat err_method_none.err)" "$root/bin/tsugi" check err_method_none.tsugi
# An option goes before the file, and one that there is not is told of.
says '2 tsugi: there is no option `--lb`; see tsugi help' \
  "$root/bin/tsugi" build --lb input.tsugi
says '2 tsugi: there is no option `--lb`; see tsugi help' \
  "$root/bin/tsugi" build input.tsugi --lb
says '2 tsugi: `--js` goes before the file: tsugi build --js input.tsugi' \
  "$root/bin/tsugi" build input.tsugi --js
# A directory is no program, and a source is not written over.
says "1 .:1:1: error: cannot read this file" "$root/bin/tsugi" check .
says "1 .:1:1: error: cannot read this file" "$root/bin/tsugi" run .
echo "say(1)" >one.tsugi
cp one.tsugi two.tsugi
wrong="cannot write: that is the name of a source, and \`build\` takes one"
for of in "" --js --lib "--lib --js" --native; do
  for out in one.tsugi two.tsugi; do
    # shellcheck disable=SC2086
    says "1 $out: $wrong" "$root/bin/tsugi" build $of one.tsugi $out
    cmp one.tsugi two.tsugi
  done
done
# The files of a library have one name, whichever of them it is given by, and
# one that someone wrote stays.
mkdir named
for out in a.wasm b.js c.d.ts d; do
  says "0 " "$root/bin/tsugi" build --lib --js libjs_plain.tsugi "named/$out"
done
echo "export {};" >named/e.js
says "1 named/e.js: cannot write: it is there, and was not made by this" \
  "$root/bin/tsugi" build --lib --js libjs_plain.tsugi named/e.js
got=$(echo $(ls named))
want="a.d.ts a.js a.wasm b.d.ts b.js b.wasm c.d.ts c.js c.wasm d.d.ts d.js d.wasm"
if [ "$got" != "$want e.js" ]; then
  echo "FAIL tsugi build --lib --js: it wrote $got" >&2
  exit 1
fi
# A library in another directory than its source finds the JavaScript module
# that it uses, from wherever it is built.
finds() {
  says "0 " "$root/bin/tsugi" build --lib --js "$1" "$2"
  if ! grep -q "^import .* from \"$3\";" "$2"; then
    echo "FAIL $2, made of $1, does not import $3" >&2
    grep "^import " "$2" >&2 || true
    exit 1
  fi
}
mkdir "named/of js"
cp libjs_use.tsugi libjs_use_from.js "named/of js"
finds libjs_use.tsugi named/f.js ../libjs_use_from.js
finds "$PWD/libjs_use.tsugi" named/f.js ../libjs_use_from.js
finds "named/of js/libjs_use.tsugi" g.js ./named/of%20js/libjs_use_from.js
cd named
finds "of js/libjs_use.tsugi" ../g.js ./named/of%20js/libjs_use_from.js
finds ../libjs_use.tsugi h.js ../libjs_use_from.js
cd ..
# Without wasmtime, and with one that is too old.
mkdir "$work/without" "$work/old"
for tool in sh dirname readlink; do
  ln -s "$(command -v $tool)" "$work/without/$tool"
done
printf '#!/bin/sh\necho "wasmtime 46.0.1 (0123abc 2026-06-22)"\n' \
  >"$work/old/wasmtime"
chmod +x "$work/old/wasmtime"
says "127 Install it from https://wasmtime.dev, version 47 or later." \
  env PATH="$work/without" "$root/bin/tsugi" run input.tsugi
says "1 tsugi: this is wasmtime 46, and it takes 47 or later: https://wasmtime.dev" \
  env PATH="$work/old:$PATH" "$root/bin/tsugi" run input.tsugi
echo "ok   tsugi says how it is used, and what it lacks"

# A `tsugi run` that is killed ends its program, which gets its input.
cat >naps.tsugi <<'END'
say('begun')
await sleep(2.0)
writeFile('went_on', '').value!
END
"$root/bin/tsugi" run naps.tsugi >naps.txt &
naps=$!
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25; do
  if [ -s naps.txt ]; then break; fi
  sleep 1
done
kill "$naps"
status=0
wait "$naps" || status=$?
sleep 3
if [ "$status" -ne 143 ] || [ "$(cat naps.txt)" != begun ] || [ -e went_on ]
then
  echo "FAIL tsugi run, killed: status $status, $(cat naps.txt)"
  exit 1
fi
echo "say(readLine() ?? 'none')" >reads.tsugi
if [ "$(echo typed | "$root/bin/tsugi" run reads.tsugi)" != typed ]; then
  echo "FAIL tsugi run gives its program its input"
  exit 1
fi
echo "ok   tsugi run ends its program when it is killed"

# `--native` gives the module to tsugi-native, a project of its own. Here one
# that only looks at what it is given stands for it.
says "127 Install it from https://github.com/dankogai/tsugi-native" \
  env PATH="$work/without" "$root/bin/tsugi" build --native one.tsugi
says "127 Install it from https://github.com/dankogai/tsugi-native" \
  env PATH="$work/without" "$root/bin/tsugi" run --native one.tsugi
mkdir "$work/native"
cat >"$work/native/tsugi-native" <<'END'
#!/bin/sh
if [ $# -ne 2 ] || [ "$(head -c 4 "$1" | tail -c 3)" != asm ]; then
  echo "tsugi-native: not a module and a name: $*" >&2
  exit 9
fi
printf '#!/bin/sh\necho "native: $# $*"\nexit 3\n' >"$2"
chmod +x "$2"
END
chmod +x "$work/native/tsugi-native"
natively() {
  want=$1
  shift
  says "$want" env PATH="$work/native:$PATH" "$@"
}
natively "3 native: 2 a b c" "$root/bin/tsugi" run --native one.tsugi a "b c"
natively "0 " "$root/bin/tsugi" build --native one.tsugi
natively "3 native: 1 x" ./one x
natively "0 " "$root/bin/tsugi" build --native one.tsugi "named/a program"
natively "3 native: 0 " "./named/a program"
natively "1 named: cannot write: it is a directory" \
  "$root/bin/tsugi" build --native one.tsugi named
natively "1 $(cat err_method_none.err)" \
  "$root/bin/tsugi" run --native err_method_none.tsugi
natively "2 usage: tsugi build --native FILE.tsugi [OUT]" \
  "$root/bin/tsugi" build --native
natively '2 tsugi: `--native` is for tsugi build and tsugi run' \
  "$root/bin/tsugi" check --native one.tsugi
natively "2 tsugi: \`--js\` and \`--lib\` are for JavaScript, and a native \
program takes neither" "$root/bin/tsugi" build --native --js one.tsugi
echo "ok   tsugi --native gives the module to tsugi-native"

# A program that names `Sys` is told the version the compiler says, and
# `bin/tsugi run` gives it the environment.
echo 'say(Sys::version, " ", Sys::env("TSUGI_TEST_SYS"))' >"$work/sys.tsugi"
got=$(TSUGI_TEST_SYS=given TSUGI_WASM="$work/build/3.wasm" \
  "$root/bin/tsugi" run "$work/sys.tsugi")
want=$(sed -n 's/^const VERSION = "\(.*\)";$/\1 some("given")/p' \
  "$root/stage0/main.ts")
if [ "$got" != "$want" ]; then
  echo "FAIL Sys::version and the environment: $got, not $want" >&2
  exit 1
fi
echo "ok   Sys::version and the environment: $got"

# A small function calls itself a million times under wasmtime.
echo 'let deep(n:I64):I64 { n == 0 ? 0 : 1 + deep(n - 1) }
say(deep(1000000))' >million.tsugi
says "0 1000000" "$root/bin/tsugi" run million.tsugi
echo "ok   a million nested calls"

# Calls that nest deeper than the stack: what stops them says no more than
# that, and tsugi what it comes to, with the same status in either host.
echo 'let deep(n:I64):I64 { 1 + deep(n + 1) }
say(deep(0))' >deep.tsugi
says "134 tsugi: deep.tsugi: calls nest too deeply: does a function call \
itself without end?" "$root/bin/tsugi" run deep.tsugi
for engine in deno node bun; do
  command -v "$engine" >/dev/null 2>&1 || continue
  says "134 calls nest too deeply" \
    env TSUGI_JS="$engine" "$root/bin/tsugi" run --js deep.tsugi
done
echo "ok   calls that nest too deeply"
