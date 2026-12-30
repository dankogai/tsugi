// Hand-written WAT that every tsugi module starts with.
//
// Bytes values are WasmGC byte arrays. WASI preview1 only speaks
// linear memory, so output is copied through one page of scratch memory:
//   0..8   iovec { ptr, len }
//   8..12  nwritten, nread, or the file descriptor path_open made
//   16..   byte buffer, 32768 bytes of it for reading and for paths
//   32784..  the name of a directory the host has opened, while a path is
//          being looked up
// Command-line arguments are fetched once into pages of their own.
// Names containing `%` cannot clash with anything a program declares.

export const RUNTIME_TYPES = `
  (type $Bytes (array (mut i8)))`;

// (local.set $p ...) storing one byte at $p and stepping past it.
function putv(byte: string): string {
  return "(local.set $p (call $%rt.put (local.get $p) " + byte + "))";
}
function put(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    out += putv("(i32.const " + text.charCodeAt(i) + ")");
  }
  return out;
}

// Float64 -> hex float text, much like C's printf("%+a"). The value always
// has its sign, and so does the exponent unless it is zero:
//   +0x1.8p+1  -0x1p-3  +0x1p0  -0x0p0  +0x0.0000000000001p-1022
//   +inf  -inf  nan
// The hex digits are the bits of the number, so nothing is lost.
// Text is assembled in scratch memory from offset 64.
const FLOAT_FUNCS = `
  (func $%rt.put (param $p i32) (param $c i32) (result i32)
    (i32.store8 (local.get $p) (local.get $c))
    (i32.add (local.get $p) (i32.const 1)))

  (func $%rt.floatHex (param $x f64) (result (ref $Bytes))
    (local $bits i64) (local $exp i32) (local $frac i64) (local $p i32)
    (local $e i32) (local $d i32) (local $n i32) (local $i i32)
    (local $r (ref null $Bytes))
    (local.set $bits (i64.reinterpret_f64 (local.get $x)))
    (local.set $exp (i32.wrap_i64 (i64.and
      (i64.shr_u (local.get $bits) (i64.const 52)) (i64.const 0x7ff))))
    (local.set $frac
      (i64.and (local.get $bits) (i64.const 0xfffffffffffff)))
    (local.set $p (i32.const 64))
    (block $done
      (if (i32.and (i32.eq (local.get $exp) (i32.const 0x7ff))
                   (i64.ne (local.get $frac) (i64.const 0)))
        (then ${put("nan")} (br $done)))
      ;; Always a sign, except on nan.
      (if (i64.lt_s (local.get $bits) (i64.const 0))
        (then ${put("-")})
        (else ${put("+")}))
      (if (i32.eq (local.get $exp) (i32.const 0x7ff))
        (then ${put("inf")} (br $done)))
      ${put("0x")}
      ;; The digit before the point is 1, or 0 for zero and subnormals.
      ${
  putv("(i32.add (i32.const 48) (i32.ne (local.get $exp) (i32.const 0)))")
}
      (local.set $e (i32.sub (local.get $exp) (i32.const 1023)))
      (if (i32.eqz (local.get $exp))
        (then (local.set $e (select (i32.const 0) (i32.const -1022)
          (i64.eqz (local.get $frac))))))
      ;; Up to 13 hex digits of fraction, without trailing zeros.
      (if (i64.ne (local.get $frac) (i64.const 0))
        (then
          ${put(".")}
          (loop $digit
            (local.set $d (i32.wrap_i64
              (i64.shr_u (local.get $frac) (i64.const 48))))
            (local.set $frac (i64.and
              (i64.shl (local.get $frac) (i64.const 4))
              (i64.const 0xfffffffffffff)))
            ${
  putv(
    "(i32.add (local.get $d) (select (i32.const 87) (i32.const 48) (i32.gt_u (local.get $d) (i32.const 9))))",
  )
}
            (br_if $digit (i64.ne (local.get $frac) (i64.const 0))))))
      ;; The exponent has a sign too, unless it is zero: p+1, p-3, p0.
      ${put("p")}
      (if (i32.lt_s (local.get $e) (i32.const 0))
        (then
          ${put("-")}
          (local.set $e (i32.sub (i32.const 0) (local.get $e))))
        (else (if (local.get $e) (then ${put("+")}))))
      (if (i32.ge_u (local.get $e) (i32.const 1000))
        (then ${
  putv("(i32.add (i32.const 48) (i32.div_u (local.get $e) (i32.const 1000)))")
}))
      (if (i32.ge_u (local.get $e) (i32.const 100))
        (then ${
  putv(
    "(i32.add (i32.const 48) (i32.rem_u (i32.div_u (local.get $e) (i32.const 100)) (i32.const 10)))",
  )
}))
      (if (i32.ge_u (local.get $e) (i32.const 10))
        (then ${
  putv(
    "(i32.add (i32.const 48) (i32.rem_u (i32.div_u (local.get $e) (i32.const 10)) (i32.const 10)))",
  )
}))
      ${
  putv("(i32.add (i32.const 48) (i32.rem_u (local.get $e) (i32.const 10)))")
})
    (local.set $n (i32.sub (local.get $p) (i32.const 64)))
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $copied
      (loop $copy
        (br_if $copied (i32.ge_u (local.get $i) (local.get $n)))
        (array.set $Bytes (local.get $r) (local.get $i)
          (i32.load8_u (i32.add (i32.const 64) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
    (ref.as_non_null (local.get $r)))`;

// How a trap ends a program, and how it ends a call of a library's: which of
// the two `$%rt.stop` is depends on what is built.
export const RUNTIME_RUN_FUNCS = `
  (func $%rt.stop (param $s (ref $Bytes))
    (drop (call $%rt.writeFd (i64.const 2) (call $%rt.join (local.get $s)
      (array.new_fixed $Bytes 1 (i32.const 10)))))
    (call $%rt.exit (i64.const 70)))`;

export const RUNTIME_LIB_FUNCS = `
  ;; Whoever calls a library is told by an error of the engine's. What was
  ;; wrong is left in the memory at 64, and how long it is in \`_error\`.
  (global $%rt.error (export "_error") (mut i32) (i32.const 0))
  (func $%rt.stop (param $s (ref $Bytes))
    (local $i i32) (local $n i32)
    (local.set $n (array.len (local.get $s)))
    (if (i32.gt_u (local.get $n) (i32.const 65000))
      (then (local.set $n (i32.const 65000))))
    (block $done
      (loop $copy
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (i32.store8 (i32.add (i32.const 64) (local.get $i))
          (array.get_u $Bytes (local.get $s) (local.get $i)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
    (global.set $%rt.error (local.get $n))
    (unreachable))

  ;; A number of JavaScript's as an integer from $low to $high, or a trap.
  (func $%rt.given (param $x f64) (param $low f64) (param $high f64)
    (param $why i32) (param $at i32) (result i64)
    (if (i32.eqz (i32.and (f64.eq (local.get $x) (f64.trunc (local.get $x)))
        (i32.and (f64.ge (local.get $x) (local.get $low))
          (f64.le (local.get $x) (local.get $high)))))
      (then (call $%rt.trap (local.get $why) (local.get $at))))
    (i64.trunc_f64_s (local.get $x)))`;

export const RUNTIME_FUNCS = `
  (import "wasi_snapshot_preview1" "fd_write"
    (func $%wasi.fd_write (param i32 i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_read"
    (func $%wasi.fd_read (param i32 i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_pread"
    (func $%wasi.fd_pread (param i32 i32 i32 i64 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_pwrite"
    (func $%wasi.fd_pwrite (param i32 i32 i32 i64 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_filestat_get"
    (func $%wasi.fd_filestat_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_close"
    (func $%wasi.fd_close (param i32) (result i32)))
  (import "wasi_snapshot_preview1" "path_open"
    (func $%wasi.path_open
      (param i32 i32 i32 i32 i32 i64 i64 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "path_create_directory"
    (func $%wasi.path_create_directory (param i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "path_unlink_file"
    (func $%wasi.path_unlink_file (param i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "path_remove_directory"
    (func $%wasi.path_remove_directory (param i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "path_filestat_get"
    (func $%wasi.path_filestat_get (param i32 i32 i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_readdir"
    (func $%wasi.fd_readdir (param i32 i32 i32 i64 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_fdstat_get"
    (func $%wasi.fd_fdstat_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_prestat_get"
    (func $%wasi.fd_prestat_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "fd_prestat_dir_name"
    (func $%wasi.fd_prestat_dir_name (param i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "proc_exit"
    (func $%wasi.proc_exit (param i32)))
  (import "wasi_snapshot_preview1" "args_sizes_get"
    (func $%wasi.args_sizes_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "args_get"
    (func $%wasi.args_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "random_get"
    (func $%wasi.random_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "clock_time_get"
    (func $%wasi.clock_time_get (param i32 i64 i32) (result i32)))
  (import "wasi_snapshot_preview1" "poll_oneoff"
    (func $%wasi.poll_oneoff (param i32 i32 i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "environ_sizes_get"
    (func $%wasi.environ_sizes_get (param i32 i32) (result i32)))
  (import "wasi_snapshot_preview1" "environ_get"
    (func $%wasi.environ_get (param i32 i32) (result i32)))
  (memory (export "memory") 1)
  (global $%rt.failed (mut i32) (i32.const 0))
  (global $%rt.argc (mut i32) (i32.const -1))
  ;; Where the program called core last: see \`$%rt.trap\`.
  (global $%rt.at (mut i32) (i32.const 0))
  (global $%rt.argv (mut i32) (i32.const 0))

  ;; Everything that can still be read from a file descriptor. If the
  ;; reading went wrong, the host's number for how is kept for
  ;; $%rt.readError.
  (func $%rt.readFd (param $fd i64) (result (ref $Bytes))
    (local $buf (ref null $Bytes)) (local $next (ref null $Bytes))
    (local $len i32) (local $k i32) (local $i i32)
    (global.set $%rt.failed (i32.const 0))
    (local.set $buf (array.new_default $Bytes (i32.const 4096)))
    (block $done
      (loop $chunk
        (i32.store (i32.const 0) (i32.const 16))
        (i32.store (i32.const 4) (i32.const 32768))
        (global.set $%rt.failed
          (call $%wasi.fd_read (i32.wrap_i64 (local.get $fd))
            (i32.const 0) (i32.const 1) (i32.const 8)))
        (br_if $done (global.get $%rt.failed))
        (local.set $k (i32.load (i32.const 8)))
        (br_if $done (i32.eqz (local.get $k)))
        (if (i32.gt_u (i32.add (local.get $len) (local.get $k))
              (array.len (local.get $buf)))
          (then
            (local.set $next (array.new_default $Bytes (i32.mul
              (i32.add (local.get $len) (local.get $k)) (i32.const 2))))
            (array.copy $Bytes $Bytes (local.get $next) (i32.const 0)
              (local.get $buf) (i32.const 0) (local.get $len))
            (local.set $buf (local.get $next))))
        (local.set $i (i32.const 0))
        (loop $copy
          (array.set $Bytes (local.get $buf)
            (i32.add (local.get $len) (local.get $i))
            (i32.load8_u (i32.add (i32.const 16) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $copy (i32.lt_u (local.get $i) (local.get $k))))
        (local.set $len (i32.add (local.get $len) (local.get $k)))
        (br $chunk)))
    (local.set $next (array.new_default $Bytes (local.get $len)))
    (array.copy $Bytes $Bytes (local.get $next) (i32.const 0)
      (local.get $buf) (i32.const 0) (local.get $len))
    (ref.as_non_null (local.get $next)))

  ;; One read from a descriptor: what the host has ready, 32768 bytes at
  ;; most. That is nothing at the end of input, or if reading failed.
  (func $%rt.readSome (param $fd i64) (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $k i32) (local $i i32)
    (i32.store (i32.const 0) (i32.const 16))
    (i32.store (i32.const 4) (i32.const 32768))
    (if (i32.eqz (call $%wasi.fd_read (i32.wrap_i64 (local.get $fd))
          (i32.const 0) (i32.const 1) (i32.const 8)))
      (then (local.set $k (i32.load (i32.const 8)))))
    (local.set $r (array.new_default $Bytes (local.get $k)))
    (block $copied
      (loop $copy
        (br_if $copied (i32.ge_u (local.get $i) (local.get $k)))
        (array.set $Bytes (local.get $r) (local.get $i)
          (i32.load8_u (i32.add (i32.const 16) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
    (ref.as_non_null (local.get $r)))

  ;; 0 if the last $%rt.readFd read all there was.
  (func $%rt.readError (result i64)
    (i64.extend_i32_u (global.get $%rt.failed)))

  ;; Finds the directory that a path belongs to. A program has none of its
  ;; own: the host opens some for it, descriptors 3 and up, each under a
  ;; name such as '.', '..' or '/tmp'. A path belongs to the directory whose
  ;; name it begins with, the longest such name if there are several, and is
  ;; looked up there by what is left of it. '.' is the directory of every
  ;; path that does not begin with '/'.
  ;;
  ;; Gives the descriptor of that directory, or the host's number for why
  ;; there is none, negated, and leaves where in scratch memory the rest of
  ;; the path is at 0 and its length at 4.
  (func $%rt.place (param $path (ref $Bytes)) (result i32)
    (local $n i32) (local $i i32) (local $fd i32) (local $p i32) (local $m i32)
    (local $dir i32) (local $skip i32)
    (local.set $n (array.len (local.get $path)))
    ;; 37 is the number for a name that is too long.
    (if (i32.gt_u (local.get $n) (i32.const 32768))
      (then (return (i32.const -37))))
    (block $copied
      (loop $copy
        (br_if $copied (i32.ge_u (local.get $i) (local.get $n)))
        (i32.store8 (i32.add (i32.const 16) (local.get $i))
          (array.get_u $Bytes (local.get $path) (local.get $i)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
    (local.set $dir (i32.const -1))
    (local.set $skip (i32.const -1))
    (local.set $fd (i32.const 3))
    (block $known
      (loop $each
        ;; What the host says of a descriptor it opened: its kind at 0, which
        ;; is 0 for a directory, and the length of its name at 4. The first
        ;; descriptor it did not open ends the list.
        (br_if $known
          (call $%wasi.fd_prestat_get (local.get $fd) (i32.const 0)))
        (block $no
          (br_if $no (i32.load8_u (i32.const 0)))
          (local.set $m (i32.load (i32.const 4)))
          (br_if $no (i32.gt_u (local.get $m) (i32.const 32000)))
          (br_if $no (call $%wasi.fd_prestat_dir_name
            (local.get $fd) (i32.const 32784) (local.get $m)))
          (local.set $p (i32.const 32784))
          ;; './name' is 'name', and '.' is the empty name.
          (block $bare
            (loop $dot
              (br_if $bare (i32.lt_u (local.get $m) (i32.const 2)))
              (br_if $bare
                (i32.ne (i32.load8_u (local.get $p)) (i32.const 46)))
              (br_if $bare (i32.ne
                (i32.load8_u (i32.add (local.get $p) (i32.const 1)))
                (i32.const 47)))
              (local.set $p (i32.add (local.get $p) (i32.const 2)))
              (local.set $m (i32.sub (local.get $m) (i32.const 2)))
              (br $dot)))
          (if (i32.eq (local.get $m) (i32.const 1))
            (then (if (i32.eq (i32.load8_u (local.get $p)) (i32.const 46))
              (then (local.set $m (i32.const 0))))))
          ;; 'name/' is 'name', but '/' stays.
          (block $trimmed
            (loop $trim
              (br_if $trimmed (i32.lt_u (local.get $m) (i32.const 2)))
              (br_if $trimmed (i32.ne
                (i32.load8_u (i32.add (local.get $p)
                  (i32.sub (local.get $m) (i32.const 1))))
                (i32.const 47)))
              (local.set $m (i32.sub (local.get $m) (i32.const 1)))
              (br $trim)))
          ;; Only a longer name than the one found so far is of use.
          (br_if $no (i32.le_s (local.get $m) (local.get $skip)))
          (if (i32.eqz (local.get $m))
            (then
              (if (local.get $n)
                (then (br_if $no
                  (i32.eq (i32.load8_u (i32.const 16)) (i32.const 47))))))
            (else
              (br_if $no (i32.lt_u (local.get $n) (local.get $m)))
              (local.set $i (i32.const 0))
              (block $same
                (loop $compare
                  (br_if $same (i32.ge_u (local.get $i) (local.get $m)))
                  (br_if $no (i32.ne
                    (i32.load8_u (i32.add (i32.const 16) (local.get $i)))
                    (i32.load8_u (i32.add (local.get $p) (local.get $i)))))
                  (local.set $i (i32.add (local.get $i) (i32.const 1)))
                  (br $compare)))
              ;; The name must end where a part of the path does: at the
              ;; path's end, before a '/', or with one, as '/' itself does.
              (if (i32.lt_u (local.get $m) (local.get $n))
                (then
                  (if (i32.ne
                        (i32.load8_u (i32.add (i32.const 16) (local.get $m)))
                        (i32.const 47))
                    (then (br_if $no (i32.ne
                      (i32.load8_u (i32.add (i32.const 15) (local.get $m)))
                      (i32.const 47)))))))))
          (local.set $dir (local.get $fd))
          (local.set $skip (local.get $m)))
        (local.set $fd (i32.add (local.get $fd) (i32.const 1)))
        (br $each)))
    ;; 76 is the number for what the program has not been let into.
    (if (i32.lt_s (local.get $dir) (i32.const 0))
      (then (return (i32.const -76))))
    ;; What is left of the path, without the '/' it may begin with. If that
    ;; is nothing, the path is the directory, which is '.' there.
    (local.set $i (local.get $skip))
    (block $rest
      (loop $slash
        (br_if $rest (i32.ge_u (local.get $i) (local.get $n)))
        (br_if $rest (i32.ne
          (i32.load8_u (i32.add (i32.const 16) (local.get $i)))
          (i32.const 47)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $slash)))
    (if (i32.eq (local.get $i) (local.get $n))
      (then
        (i32.store8 (i32.const 16) (i32.const 46))
        (local.set $i (i32.const 0))
        (local.set $n (i32.const 1))))
    (i32.store (i32.const 0) (i32.add (i32.const 16) (local.get $i)))
    (i32.store (i32.const 4) (i32.sub (local.get $n) (local.get $i)))
    (local.get $dir))

  ;; The descriptor of the file at $path, opened with those flags and rights,
  ;; or the host's number for why not, negated.
  (func $%rt.open_with (param $path (ref $Bytes))
      (param $oflags i32) (param $rights i64) (result i64)
    (local $dir i32) (local $e i32)
    (local.set $dir (call $%rt.place (local.get $path)))
    (if (i32.lt_s (local.get $dir) (i32.const 0))
      (then (return (i64.extend_i32_s (local.get $dir)))))
    ;; Symbolic links are followed.
    (if (local.tee $e (call $%wasi.path_open (local.get $dir) (i32.const 1)
          (i32.load (i32.const 0)) (i32.load (i32.const 4))
          (local.get $oflags) (local.get $rights) (i64.const 0) (i32.const 0)
          (i32.const 8)))
      (then (return
        (i64.sub (i64.const 0) (i64.extend_i32_u (local.get $e))))))
    (i64.extend_i32_u (i32.load (i32.const 8))))

  ;; For reading: no flags, and the right to read (bit 1). A host may open
  ;; a directory this way and only refuse to read it, without saying why,
  ;; so what was opened is asked for its kind, the first byte of what
  ;; fd_fdstat_get writes, which is 3 for a directory. 31 is the number for
  ;; that.
  (func $%rt.open (param $path (ref $Bytes)) (result i64)
    (local $fd i64)
    (local.set $fd
      (call $%rt.open_with (local.get $path) (i32.const 0) (i64.const 2)))
    (if (i64.lt_s (local.get $fd) (i64.const 0))
      (then (return (local.get $fd))))
    (if (call $%wasi.fd_fdstat_get
          (i32.wrap_i64 (local.get $fd)) (i32.const 16))
      (then (return (local.get $fd))))
    (if (i32.ne (i32.load8_u (i32.const 16)) (i32.const 3))
      (then (return (local.get $fd))))
    (drop (call $%wasi.fd_close (i32.wrap_i64 (local.get $fd))))
    (i64.const -31))

  ;; For writing: created if missing (flag 1) and emptied if not (flag 8),
  ;; with the right to write (bit 6).
  (func $%rt.create (param $path (ref $Bytes)) (result i64)
    (call $%rt.open_with (local.get $path) (i32.const 9) (i64.const 64)))

  ;; Opens a file to be read, and written if $how is not 0, in pieces: 1 as
  ;; it is, and 2 created or emptied. The rights are to read (bit 1), to say
  ;; where (bits 2 and 5), to ask how large the file is (bit 21) and to write
  ;; (bit 6). Again a directory is not one.
  (func $%rt.openFile (param $path (ref $Bytes)) (param $how i64) (result i64)
    (local $fd i64)
    (local.set $fd (call $%rt.open_with (local.get $path)
      (if (result i32) (i64.eq (local.get $how) (i64.const 2))
        (then (i32.const 9)) (else (i32.const 0)))
      (if (result i64) (i64.eqz (local.get $how))
        (then (i64.const 2097190)) (else (i64.const 2097254)))))
    (if (i64.lt_s (local.get $fd) (i64.const 0))
      (then (return (local.get $fd))))
    (if (call $%wasi.fd_fdstat_get
          (i32.wrap_i64 (local.get $fd)) (i32.const 16))
      (then (return (local.get $fd))))
    (if (i32.ne (i32.load8_u (i32.const 16)) (i32.const 3))
      (then (return (local.get $fd))))
    (drop (call $%wasi.fd_close (i32.wrap_i64 (local.get $fd))))
    (i64.const -31))

  ;; How many bytes an open file has now, or the host's number for why it
  ;; does not say, negated. It is at 32 in what fd_filestat_get writes.
  (func $%rt.fileSize (param $fd i64) (result i64)
    (local $e i32)
    (if (local.tee $e (call $%wasi.fd_filestat_get
          (i32.wrap_i64 (local.get $fd)) (i32.const 16)))
      (then (return
        (i64.sub (i64.const 0) (i64.extend_i32_u (local.get $e))))))
    (i64.load (i32.const 48)))

  ;; $n bytes of an open file from the place $at, or fewer if it ends before
  ;; that. If the reading went wrong, $%rt.readError says how.
  (func $%rt.readAt (param $fd i64) (param $at i64) (param $n i64)
      (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $s (ref null $Bytes))
    (local $len i32) (local $k i32) (local $i i32) (local $all i32)
    (local.set $all (i32.wrap_i64 (local.get $n)))
    (local.set $r (array.new_default $Bytes (local.get $all)))
    (global.set $%rt.failed (i32.const 0))
    (block $done
      (loop $chunk
        (local.set $k (i32.sub (local.get $all) (local.get $len)))
        (br_if $done (i32.eqz (local.get $k)))
        (if (i32.gt_u (local.get $k) (i32.const 32768))
          (then (local.set $k (i32.const 32768))))
        (i32.store (i32.const 0) (i32.const 16))
        (i32.store (i32.const 4) (local.get $k))
        (global.set $%rt.failed
          (call $%wasi.fd_pread (i32.wrap_i64 (local.get $fd))
            (i32.const 0) (i32.const 1)
            (i64.add (local.get $at) (i64.extend_i32_u (local.get $len)))
            (i32.const 8)))
        (br_if $done (global.get $%rt.failed))
        (local.set $k (i32.load (i32.const 8)))
        (br_if $done (i32.eqz (local.get $k)))
        (local.set $i (i32.const 0))
        (loop $copy
          (array.set $Bytes (local.get $r)
            (i32.add (local.get $len) (local.get $i))
            (i32.load8_u (i32.add (i32.const 16) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $copy (i32.lt_u (local.get $i) (local.get $k))))
        (local.set $len (i32.add (local.get $len) (local.get $k)))
        (br $chunk)))
    (if (i32.eq (local.get $len) (local.get $all))
      (then (return (ref.as_non_null (local.get $r)))))
    (local.set $s (array.new_default $Bytes (local.get $len)))
    (array.copy $Bytes $Bytes (local.get $s) (i32.const 0)
      (local.get $r) (i32.const 0) (local.get $len))
    (ref.as_non_null (local.get $s)))

  ;; Writes all of $s into an open file from the place $at: 0, or the host's
  ;; number for what went wrong.
  (func $%rt.writeAt (param $fd i64) (param $at i64) (param $s (ref $Bytes))
      (result i64)
    (local $i i32) (local $n i32) (local $k i32) (local $e i32)
    (local.set $n (array.len (local.get $s)))
    (block $end
      (loop $chunk
        (br_if $end (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (i32.add (local.get $i) (local.get $k))
              (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s)
                (i32.add (local.get $i) (local.get $k))))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        (i32.store (i32.const 0) (i32.const 16))
        (i32.store (i32.const 4) (local.get $k))
        (if (local.tee $e
              (call $%wasi.fd_pwrite (i32.wrap_i64 (local.get $fd))
                (i32.const 0) (i32.const 1)
                (i64.add (local.get $at) (i64.extend_i32_u (local.get $i)))
                (i32.const 8)))
          (then (return (i64.extend_i32_u (local.get $e)))))
        ;; The host may take less than it is offered: the next piece begins
        ;; there. One that takes nothing and says nothing is an error, 29.
        (if (i32.eqz (i32.load (i32.const 8)))
          (then (return (i64.const 29))))
        (local.set $i (i32.add (local.get $i) (i32.load (i32.const 8))))
        (br $chunk)))
    (i64.const 0))

  ;; Reads $n bytes of an open file from the place $at into memory at $to, or
  ;; fewer if it ends before that: how many, or the host's number for what
  ;; went wrong, negated. A megabyte at a time is what is fast.
  (func $%rt.readMem (param $fd i64) (param $at i64) (param $to i64)
      (param $n i64) (result i64)
    (local $done i64) (local $k i64) (local $e i32)
    (block $end
      (loop $chunk
        (local.set $k (i64.sub (local.get $n) (local.get $done)))
        (br_if $end (i64.eqz (local.get $k)))
        (if (i64.gt_s (local.get $k) (i64.const 1048576))
          (then (local.set $k (i64.const 1048576))))
        (i32.store (i32.const 0)
          (i32.wrap_i64 (i64.add (local.get $to) (local.get $done))))
        (i32.store (i32.const 4) (i32.wrap_i64 (local.get $k)))
        (if (local.tee $e
              (call $%wasi.fd_pread (i32.wrap_i64 (local.get $fd))
                (i32.const 0) (i32.const 1)
                (i64.add (local.get $at) (local.get $done)) (i32.const 8)))
          (then (return
            (i64.sub (i64.const 0) (i64.extend_i32_u (local.get $e))))))
        (br_if $end (i32.eqz (i32.load (i32.const 8))))
        (local.set $done (i64.add (local.get $done)
          (i64.extend_i32_u (i32.load (i32.const 8)))))
        (br $chunk)))
    (local.get $done))

  ;; Writes $n bytes of memory from $from into an open file from the place
  ;; $at: 0, or the host's number for what went wrong.
  (func $%rt.writeMem (param $fd i64) (param $at i64) (param $from i64)
      (param $n i64) (result i64)
    (local $done i64) (local $k i64) (local $e i32)
    (block $end
      (loop $chunk
        (local.set $k (i64.sub (local.get $n) (local.get $done)))
        (br_if $end (i64.eqz (local.get $k)))
        (if (i64.gt_s (local.get $k) (i64.const 1048576))
          (then (local.set $k (i64.const 1048576))))
        (i32.store (i32.const 0)
          (i32.wrap_i64 (i64.add (local.get $from) (local.get $done))))
        (i32.store (i32.const 4) (i32.wrap_i64 (local.get $k)))
        (if (local.tee $e
              (call $%wasi.fd_pwrite (i32.wrap_i64 (local.get $fd))
                (i32.const 0) (i32.const 1)
                (i64.add (local.get $at) (local.get $done)) (i32.const 8)))
          (then (return (i64.extend_i32_u (local.get $e)))))
        (if (i32.eqz (i32.load (i32.const 8)))
          (then (return (i64.const 29))))
        (local.set $done (i64.add (local.get $done)
          (i64.extend_i32_u (i32.load (i32.const 8)))))
        (br $chunk)))
    (i64.const 0))

  ;; How many pages of 64 KiB the memory has; $n more of them, zeros, which
  ;; is where they begin, in pages, or -1 where there is no room; $n bytes of
  ;; it from $at all set to $x; and copied from $from to $to.
  (func $%rt.memPages (result i64) (i64.extend_i32_u (memory.size)))
  (func $%rt.memGrow (param $n i64) (result i64)
    (i64.extend_i32_s (memory.grow (i32.wrap_i64 (local.get $n)))))
  (func $%rt.memFill (param $at i64) (param $x i64) (param $n i64)
    (memory.fill (i32.wrap_i64 (local.get $at)) (i32.wrap_i64 (local.get $x))
      (i32.wrap_i64 (local.get $n))))
  (func $%rt.memCopy (param $to i64) (param $from i64) (param $n i64)
    (memory.copy (i32.wrap_i64 (local.get $to))
      (i32.wrap_i64 (local.get $from)) (i32.wrap_i64 (local.get $n))))

  ;; Makes a directory, in the one that is to hold it: 0, or the host's
  ;; number for why it could not, which is 20 if something is there.
  (func $%rt.makeDir (param $path (ref $Bytes)) (result i64)
    (local $dir i32)
    (local.set $dir (call $%rt.place (local.get $path)))
    (if (i32.lt_s (local.get $dir) (i32.const 0))
      (then (return
        (i64.extend_i32_s (i32.sub (i32.const 0) (local.get $dir))))))
    (i64.extend_i32_u (call $%wasi.path_create_directory (local.get $dir)
      (i32.load (i32.const 0)) (i32.load (i32.const 4)))))

  ;; Removes the file at $path, or the empty directory if $how is not 0: 0,
  ;; or the host's number for why it could not.
  (func $%rt.removeAt (param $path (ref $Bytes)) (param $how i64) (result i64)
    (local $dir i32)
    (local.set $dir (call $%rt.place (local.get $path)))
    (if (i32.lt_s (local.get $dir) (i32.const 0))
      (then (return
        (i64.extend_i32_s (i32.sub (i32.const 0) (local.get $dir))))))
    (i64.extend_i32_u (if (result i32) (i64.eqz (local.get $how))
      (then (call $%wasi.path_unlink_file (local.get $dir)
        (i32.load (i32.const 0)) (i32.load (i32.const 4))))
      (else (call $%wasi.path_remove_directory (local.get $dir)
        (i32.load (i32.const 0)) (i32.load (i32.const 4)))))))

  ;; The $n bytes of scratch memory at $at.
  (func $%rt.scratch (param $at i32) (param $n i32) (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $i i32)
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $end
      (loop $copy
        (br_if $end (i32.ge_u (local.get $i) (local.get $n)))
        (array.set $Bytes (local.get $r) (local.get $i)
          (i32.load8_u (i32.add (local.get $at) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
    (ref.as_non_null (local.get $r)))

  ;; What path_filestat_get writes of what is at $path, symbolic links
  ;; followed: 64 bytes, or none, and then $%rt.readError says why.
  (func $%rt.infoAt (param $path (ref $Bytes)) (result (ref $Bytes))
    (local $dir i32)
    (local.set $dir (call $%rt.place (local.get $path)))
    (global.set $%rt.failed
      (if (result i32) (i32.lt_s (local.get $dir) (i32.const 0))
        (then (i32.sub (i32.const 0) (local.get $dir)))
        (else (call $%wasi.path_filestat_get (local.get $dir) (i32.const 1)
          (i32.load (i32.const 0)) (i32.load (i32.const 4))
          (i32.const 32784)))))
    (call $%rt.scratch (i32.const 32784)
      (if (result i32) (global.get $%rt.failed)
        (then (i32.const 0)) (else (i32.const 64)))))

  ;; Opens the directory at $path to be listed (flag 2, and bit 14 of the
  ;; rights), as $%rt.open does a file.
  (func $%rt.openDir (param $path (ref $Bytes)) (result i64)
    (call $%rt.open_with
      (local.get $path) (i32.const 2) (i64.const 16384)))

  ;; What fd_readdir writes of an open directory from the place $from, 32768
  ;; bytes or fewer if that is all; if it went wrong, $%rt.readError says how.
  (func $%rt.readDir (param $fd i64) (param $from i64) (result (ref $Bytes))
    (i32.store (i32.const 8) (i32.const 0))
    (global.set $%rt.failed
      (call $%wasi.fd_readdir (i32.wrap_i64 (local.get $fd)) (i32.const 16)
        (i32.const 32768) (local.get $from) (i32.const 8)))
    (call $%rt.scratch (i32.const 16) (i32.load (i32.const 8))))

  ;; 0 if closing went well, or the host's number for what went wrong; for
  ;; a file being written that is when the host may find it cannot keep the
  ;; data.
  (func $%rt.close (param $fd i64) (result i64)
    (i64.extend_i32_u (call $%wasi.fd_close (i32.wrap_i64 (local.get $fd)))))

  ;; Writes all of $s to a descriptor, through the buffer in pieces. The
  ;; result is 0 if every byte went out, or the host's number for what went
  ;; wrong.
  (func $%rt.writeFd (param $fd i64) (param $s (ref $Bytes)) (result i64)
    (local $i i32) (local $n i32) (local $k i32) (local $done i32)
    (local $e i32)
    (local.set $n (array.len (local.get $s)))
    (block $end
      (loop $chunk
        (br_if $end (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (local.get $i) (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s) (local.get $i)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        ;; The host may take less than it is offered.
        (local.set $done (i32.const 0))
        (loop $out
          (i32.store (i32.const 0) (i32.add (i32.const 16) (local.get $done)))
          (i32.store (i32.const 4) (i32.sub (local.get $k) (local.get $done)))
          (if (local.tee $e
                (call $%wasi.fd_write (i32.wrap_i64 (local.get $fd))
                  (i32.const 0) (i32.const 1) (i32.const 8)))
            (then (return (i64.extend_i32_u (local.get $e)))))
          ;; A host that takes nothing and says nothing: 29, an error of
          ;; input and output.
          (if (i32.eqz (i32.load (i32.const 8)))
            (then (return (i64.const 29))))
          (local.set $done (i32.add (local.get $done) (i32.load (i32.const 8))))
          (br_if $out (i32.lt_u (local.get $done) (local.get $k))))
        (br $chunk)))
    (i64.const 0))

  ;; 64 random bits from the host, which WASI asks to be fit for a
  ;; cryptographic key.
  (func $%rt.randomBits (result i64)
    (drop (call $%wasi.random_get (i32.const 0) (i32.const 8)))
    (i64.load (i32.const 0)))

  ;; Nanoseconds on WASI's clock 1, which only goes forward, from a time
  ;; of the host's choosing.
  (func $%rt.clockNow (result i64)
    (drop (call $%wasi.clock_time_get
      (i32.const 1) (i64.const 1000) (i32.const 0)))
    (i64.load (i32.const 0)))

  ;; Nanoseconds since the start of 1970 on WASI's clock 0, the one that
  ;; tells the time of day, and that the host may set back.
  (func $%rt.clockTime (result i64)
    (drop (call $%wasi.clock_time_get
      (i32.const 0) (i64.const 1000) (i32.const 0)))
    (i64.load (i32.const 0)))

  ;; Waits for so many nanoseconds: one subscription of WASI's poll_oneoff,
  ;; to that clock, written at 16, with the event it gives back at 64.
  (func $%rt.clockSleep (param $ns i64)
    (i64.store (i32.const 16) (i64.const 0))
    (i64.store (i32.const 24) (i64.const 0))
    (i64.store (i32.const 32) (i64.const 1))
    (i64.store (i32.const 40) (local.get $ns))
    (i64.store (i32.const 48) (i64.const 1000))
    (i64.store (i32.const 56) (i64.const 0))
    (drop (call $%wasi.poll_oneoff
      (i32.const 16) (i32.const 64) (i32.const 1) (i32.const 96))))

  ;; Bytes of $n zeros, which core alone fills in, with $%rt.bytesCopy,
  ;; before anything else sees them: what joined is made in at once.
  (func $%rt.bytesNew (param $n i64) (result (ref $Bytes))
    (array.new_default $Bytes (i32.wrap_i64 (local.get $n))))

  ;; Bytes of $n, each $b: what joined is made in when its separator is a
  ;; single byte, which is then in place already.
  (func $%rt.bytesFill (param $n i64) (param $b i64) (result (ref $Bytes))
    (array.new $Bytes (i32.wrap_i64 (local.get $b))
      (i32.wrap_i64 (local.get $n))))

  ;; The decimal digits of -$m, where $m is not positive: so that the
  ;; most negative Int64 has its own. They are counted first, and then
  ;; written from the last.
  (func $%rt.decimalBelow (param $m i64) (result (ref $Bytes))
    (local $n i64) (local $k i32) (local $r (ref null $Bytes))
    (local.set $n (local.get $m))
    (loop $count
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $n (i64.div_s (local.get $n) (i64.const 10)))
      (br_if $count (i64.ne (local.get $n) (i64.const 0))))
    (local.set $r (array.new_default $Bytes (local.get $k)))
    (local.set $n (local.get $m))
    (loop $write
      (local.set $k (i32.sub (local.get $k) (i32.const 1)))
      (array.set $Bytes (local.get $r) (local.get $k)
        (i32.wrap_i64 (i64.sub (i64.const 48)
          (i64.rem_s (local.get $n) (i64.const 10)))))
      (local.set $n (i64.div_s (local.get $n) (i64.const 10)))
      (br_if $write (i32.gt_s (local.get $k) (i32.const 0))))
    (ref.as_non_null (local.get $r)))

  ;; All of $src copied into $dst from place $at on.
  (func $%rt.bytesCopy (param $dst (ref $Bytes)) (param $at i64)
      (param $src (ref $Bytes))
    (array.copy $Bytes $Bytes (local.get $dst) (i32.wrap_i64 (local.get $at))
      (local.get $src) (i32.const 0) (array.len (local.get $src))))

  ;; Ends the program with a status, of which the host sees the low bits.
  (func $%rt.exit (param $status i64)
    (call $%wasi.proc_exit (i32.wrap_i64 (local.get $status))))

  ;; How many command-line arguments there are, the program's name included.
  ;; The first call fetches them: pointers to each at $%rt.argv, then the
  ;; arguments themselves, each ending in a zero byte.
  (func $%rt.argCount (result i64)
    (local $base i32)
    (if (i32.lt_s (global.get $%rt.argc) (i32.const 0))
      (then
        (global.set $%rt.argc (i32.const 0))
        (if (call $%wasi.args_sizes_get (i32.const 0) (i32.const 4))
          (then (return (i64.const 0))))
        (local.set $base (memory.grow (i32.shr_u
          (i32.add (i32.const 65535) (i32.add (i32.load (i32.const 4))
            (i32.mul (i32.load (i32.const 0)) (i32.const 4))))
          (i32.const 16))))
        (if (i32.eq (local.get $base) (i32.const -1))
          (then (return (i64.const 0))))
        (local.set $base (i32.shl (local.get $base) (i32.const 16)))
        (global.set $%rt.argv (local.get $base))
        (if (call $%wasi.args_get (local.get $base)
              (i32.add (local.get $base)
                (i32.mul (i32.load (i32.const 0)) (i32.const 4))))
          (then (return (i64.const 0))))
        (global.set $%rt.argc (i32.load (i32.const 0)))))
    (i64.extend_i32_u (global.get $%rt.argc)))

  ;; Argument $i, which must be below the count.
  (func $%rt.arg (param $i i64) (result (ref $Bytes))
    (local $p i32) (local $n i32) (local $j i32) (local $r (ref null $Bytes))
    (local.set $p (i32.load (i32.add (global.get $%rt.argv)
      (i32.mul (i32.wrap_i64 (local.get $i)) (i32.const 4)))))
    (block $end
      (loop $scan
        (br_if $end (i32.eqz
          (i32.load8_u (i32.add (local.get $p) (local.get $n)))))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $scan)))
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $copied
      (loop $copy
        (br_if $copied (i32.ge_u (local.get $j) (local.get $n)))
        (array.set $Bytes (local.get $r) (local.get $j)
          (i32.load8_u (i32.add (local.get $p) (local.get $j))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $copy)))
    (ref.as_non_null (local.get $r)))

  ;; $n bytes of memory from $p, as Bytes.
  (func $%rt.fromMemory (param $p i32) (param $n i32) (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $j i32)
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $copied
      (loop $copy
        (br_if $copied (i32.ge_u (local.get $j) (local.get $n)))
        (array.set $Bytes (local.get $r) (local.get $j)
          (i32.load8_u (i32.add (local.get $p) (local.get $j))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $copy)))
    (ref.as_non_null (local.get $r)))

  ;; The environment as WASI gives it: each variable, \`NAME=value\`, and a
  ;; zero byte after it. Every call grows memory to hold the pointers to
  ;; them and them, so only one should be made; nothing if it fails.
  (func $%rt.environ (result (ref $Bytes))
    (local $base i32) (local $at i32)
    (if (call $%wasi.environ_sizes_get (i32.const 0) (i32.const 4))
      (then (return (array.new_default $Bytes (i32.const 0)))))
    (local.set $base (memory.grow (i32.shr_u
      (i32.add (i32.const 65535) (i32.add (i32.load (i32.const 4))
        (i32.mul (i32.load (i32.const 0)) (i32.const 4))))
      (i32.const 16))))
    (if (i32.eq (local.get $base) (i32.const -1))
      (then (return (array.new_default $Bytes (i32.const 0)))))
    (local.set $base (i32.shl (local.get $base) (i32.const 16)))
    (local.set $at (i32.add (local.get $base)
      (i32.mul (i32.load (i32.const 0)) (i32.const 4))))
    (if (call $%wasi.environ_get (local.get $base) (local.get $at))
      (then (return (array.new_default $Bytes (i32.const 0)))))
    (call $%rt.fromMemory (local.get $at) (i32.load (i32.const 4))))

  ;; The names of the directories the host opened for the program, in the
  ;; order of their descriptors, each with a zero byte after it: counted
  ;; once, and then copied into Bytes of that length.
  (func $%rt.preopens (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $fd i32) (local $m i32)
    (local $at i32) (local $i i32) (local $copying i32)
    (local.set $r (array.new_default $Bytes (i32.const 0)))
    (block $both
      (loop $pass
        (local.set $fd (i32.const 3))
        (local.set $at (i32.const 0))
        (block $known
          (loop $each
            ;; Its kind at 0, 0 for a directory, and the length of its name
            ;; at 4; the first descriptor the host did not open ends them.
            (br_if $known
              (call $%wasi.fd_prestat_get (local.get $fd) (i32.const 0)))
            (block $no
              (br_if $no (i32.load8_u (i32.const 0)))
              (local.set $m (i32.load (i32.const 4)))
              (br_if $no (i32.gt_u (local.get $m) (i32.const 32000)))
              (br_if $no (call $%wasi.fd_prestat_dir_name
                (local.get $fd) (i32.const 32784) (local.get $m)))
              (if (local.get $copying)
                (then
                  (local.set $i (i32.const 0))
                  (block $copied
                    (loop $copy
                      (br_if $copied (i32.ge_u (local.get $i) (local.get $m)))
                      (array.set $Bytes (local.get $r)
                        (i32.add (local.get $at) (local.get $i))
                        (i32.load8_u
                          (i32.add (i32.const 32784) (local.get $i))))
                      (local.set $i (i32.add (local.get $i) (i32.const 1)))
                      (br $copy)))))
              (local.set $at (i32.add (local.get $at)
                (i32.add (local.get $m) (i32.const 1)))))
            (local.set $fd (i32.add (local.get $fd) (i32.const 1)))
            (br $each)))
        (br_if $both (local.get $copying))
        (local.set $copying (i32.const 1))
        (local.set $r (array.new_default $Bytes (local.get $at)))
        (br $pass)))
    (ref.as_non_null (local.get $r)))

  ;; What the descriptor $fd is, as the first byte of what fd_fdstat_get
  ;; writes says: 2 for a character device, a terminal among them, 4 for
  ;; a file, 0 for what the host does not say. Less than 0, the host's
  ;; number for why it cannot say, made negative.
  (func $%rt.fdKind (param $fd i64) (result i64)
    (local $e i32)
    (local.set $e (call $%wasi.fd_fdstat_get
      (i32.wrap_i64 (local.get $fd)) (i32.const 0)))
    (if (local.get $e)
      (then (return (i64.sub (i64.const 0) (i64.extend_i32_u (local.get $e))))))
    (i64.extend_i32_u (i32.load8_u (i32.const 0))))

  (func $%rt.write (param $ptr i32) (param $len i32)
    (i32.store (i32.const 0) (local.get $ptr))
    (i32.store (i32.const 4) (local.get $len))
    (drop (call $%wasi.fd_write
      (i32.const 1) (i32.const 0) (i32.const 1) (i32.const 8))))

  (func $%rt.print_bytes (param $s (ref $Bytes))
    (local $i i32) (local $n i32) (local $k i32)
    (local.set $n (array.len (local.get $s)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (local.get $i) (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s) (local.get $i)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        (call $%rt.write (i32.const 16) (local.get $k))
        (br $chunk)))
    (i32.store8 (i32.const 16) (i32.const 10))
    (call $%rt.write (i32.const 16) (i32.const 1)))

  ;; What stops a program that went wrong writes to standard error where
  ;; that was and why, \`door.tsugi line 42: index out of range\`, and ends
  ;; the program with the status 70. The emitter writes \`$%rt.texts\`, the
  ;; texts that a trap is written with, and \`$%rt.files\`, the files of the
  ;; program, each one after the other with a zero byte after each, and
  ;; names one by its place: of the texts, the first few are those that
  ;; this prelude uses.
  ;;
  ;; Where it was is a number, \`$at\`: the line, and in the lowest 10 bits
  ;; the file. In core it is 0, as a line of core says nothing to whom the
  ;; program is: then it is the line that called core last, which the
  ;; program leaves in \`$%rt.at\`; and if that is 0 too, nobody knows.
  (func $%rt.trap (param $why i32) (param $at i32)
    (call $%rt.trapWith
      (call $%rt.nth (call $%rt.texts) (local.get $why)) (local.get $at)))

  (func $%rt.overflow (param $at i32)
    (call $%rt.trap (i32.const 2) (local.get $at)))

  (func $%rt.byZero (param $at i32)
    (call $%rt.trap (i32.const 3) (local.get $at)))

  (func $%rt.trapWith (param $why (ref $Bytes)) (param $at i32)
    (local $s (ref null $Bytes))
    (local.set $s (array.new_default $Bytes (i32.const 0)))
    (if (i32.eqz (local.get $at))
      (then (local.set $at (global.get $%rt.at))))
    (if (local.get $at)
      (then
        (local.set $s (call $%rt.join
          (call $%rt.nth (call $%rt.files)
            (i32.and (local.get $at) (i32.const 1023)))
          (call $%rt.nth (call $%rt.texts) (i32.const 0))))
        (local.set $s (call $%rt.join (ref.as_non_null (local.get $s))
          (call $%rt.digits (i32.shr_u (local.get $at) (i32.const 10)))))
        (local.set $s (call $%rt.join (ref.as_non_null (local.get $s))
          (call $%rt.nth (call $%rt.texts) (i32.const 1))))))
    (local.set $s (call $%rt.join (ref.as_non_null (local.get $s))
      (local.get $why)))
    (call $%rt.stop (ref.as_non_null (local.get $s))))

  ;; The text at place $n of those in $s.
  (func $%rt.nth (param $s (ref $Bytes)) (param $n i32) (result (ref $Bytes))
    (local $i i32) (local $from i32) (local $r (ref null $Bytes))
    (block $found
      (loop $next
        (if (i32.eqz (array.get_u $Bytes (local.get $s) (local.get $i)))
          (then
            (br_if $found (i32.eqz (local.get $n)))
            (local.set $n (i32.sub (local.get $n) (i32.const 1)))
            (local.set $from (i32.add (local.get $i) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.set $n (i32.sub (local.get $i) (local.get $from)))
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (array.copy $Bytes $Bytes (local.get $r) (i32.const 0)
      (local.get $s) (local.get $from) (local.get $n))
    (ref.as_non_null (local.get $r)))

  (func $%rt.join (param $a (ref $Bytes)) (param $b (ref $Bytes))
    (result (ref $Bytes))
    (local $n i32) (local $m i32) (local $r (ref null $Bytes))
    (local.set $n (array.len (local.get $a)))
    (local.set $m (array.len (local.get $b)))
    (local.set $r
      (array.new_default $Bytes (i32.add (local.get $n) (local.get $m))))
    (array.copy $Bytes $Bytes (local.get $r) (i32.const 0)
      (local.get $a) (i32.const 0) (local.get $n))
    (array.copy $Bytes $Bytes (local.get $r) (local.get $n)
      (local.get $b) (i32.const 0) (local.get $m))
    (ref.as_non_null (local.get $r)))

  (func $%rt.digits (param $n i32) (result (ref $Bytes))
    (local $s (ref null $Bytes))
    (local.set $s (array.new_default $Bytes (i32.const 0)))
    (loop $next
      (local.set $s (call $%rt.join
        (array.new_fixed $Bytes 1
          (i32.add (i32.const 48)
            (i32.rem_u (local.get $n) (i32.const 10))))
        (ref.as_non_null (local.get $s))))
      (local.set $n (i32.div_u (local.get $n) (i32.const 10)))
      (br_if $next (local.get $n)))
    (ref.as_non_null (local.get $s)))

  ;; $n, if it is from $low to $high; $why says what it is if not.
  (func $%rt.fit (param $n i64) (param $low i64) (param $high i64)
    (param $why i32) (param $at i32) (result i64)
    (if (i32.or (i64.lt_s (local.get $n) (local.get $low))
          (i64.gt_s (local.get $n) (local.get $high)))
      (then (call $%rt.trap (local.get $why) (local.get $at))
        (unreachable)))
    (local.get $n))

  (func $%rt.fitu (param $n i64) (param $high i64) (param $why i32)
    (param $at i32) (result i64)
    (if (i64.gt_u (local.get $n) (local.get $high))
      (then (call $%rt.trap (local.get $why) (local.get $at))
        (unreachable)))
    (local.get $n))

  ;; The Int64 or the UInt64 of a float, without its fraction. 2 to the
  ;; 63rd and to the 64th are floats, and the ones before them fit.
  (func $%rt.whole (param $x f64) (param $why i32) (param $at i32)
    (result i64)
    (if (f64.ne (local.get $x) (local.get $x))
      (then (call $%rt.trap (i32.const 4) (local.get $at))
        (unreachable)))
    (if (i32.or
          (f64.lt (local.get $x)
            (f64.reinterpret_i64 (i64.const 0xc3e0000000000000)))
          (f64.ge (local.get $x)
            (f64.reinterpret_i64 (i64.const 0x43e0000000000000))))
      (then (call $%rt.trap (local.get $why) (local.get $at))
        (unreachable)))
    (i64.trunc_f64_s (local.get $x)))

  (func $%rt.wholeu (param $x f64) (param $why i32) (param $at i32)
    (result i64)
    (if (f64.ne (local.get $x) (local.get $x))
      (then (call $%rt.trap (i32.const 4) (local.get $at))
        (unreachable)))
    (if (i32.or
          (f64.le (local.get $x)
            (f64.reinterpret_i64 (i64.const 0xbff0000000000000)))
          (f64.ge (local.get $x)
            (f64.reinterpret_i64 (i64.const 0x43f0000000000000))))
      (then (call $%rt.trap (local.get $why) (local.get $at))
        (unreachable)))
    (i64.trunc_f64_u (local.get $x)))

  ;; Integer arithmetic that traps where the exact result does not fit, as
  ;; Swift's does: of Int64, and of UInt64 with a u. The smaller types are
  ;; worked out exactly in an i64 and then brought to fit.
  (func $%rt.add (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (local $r i64)
    (local.set $r (i64.add (local.get $a) (local.get $b)))
    (if (i64.lt_s
          (i64.and (i64.xor (local.get $a) (local.get $r))
            (i64.xor (local.get $b) (local.get $r)))
          (i64.const 0))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (local.get $r))

  (func $%rt.sub (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (local $r i64)
    (local.set $r (i64.sub (local.get $a) (local.get $b)))
    (if (i64.lt_s
          (i64.and (i64.xor (local.get $a) (local.get $b))
            (i64.xor (local.get $a) (local.get $r)))
          (i64.const 0))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (local.get $r))

  (func $%rt.mul (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (local $r i64)
    (local.set $r (i64.mul (local.get $a) (local.get $b)))
    (if (i64.eq (local.get $a) (i64.const -1))
      (then
        (if (i64.eq (local.get $b) (i64.const 0x8000000000000000))
          (then (call $%rt.overflow (local.get $at)) (unreachable)))
        (return (local.get $r))))
    (if (i64.eqz (local.get $a)) (then (return (i64.const 0))))
    (if (i64.ne (i64.div_s (local.get $r) (local.get $a)) (local.get $b))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (local.get $r))

  (func $%rt.neg (param $a i64) (param $at i32) (result i64)
    (if (i64.eq (local.get $a) (i64.const 0x8000000000000000))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (i64.sub (i64.const 0) (local.get $a)))

  ;; The remainder of a signed integer whose least value is $low: of that
  ;; by -1 the quotient does not fit, and so it traps as the quotient would.
  (func $%rt.rem (param $a i64) (param $b i64) (param $low i64)
    (param $at i32) (result i64)
    (if (i64.eqz (local.get $b))
      (then (call $%rt.byZero (local.get $at)) (unreachable)))
    (if (i32.and (i64.eq (local.get $b) (i64.const -1))
          (i64.eq (local.get $a) (local.get $low)))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (i64.rem_s (local.get $a) (local.get $b)))

  ;; The quotients, which trap where there is none.
  (func $%rt.div (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (if (i64.eqz (local.get $b))
      (then (call $%rt.byZero (local.get $at)) (unreachable)))
    (if (i32.and (i64.eq (local.get $b) (i64.const -1))
          (i64.eq (local.get $a) (i64.const 0x8000000000000000)))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (i64.div_s (local.get $a) (local.get $b)))

  (func $%rt.divu (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (if (i64.eqz (local.get $b))
      (then (call $%rt.byZero (local.get $at)) (unreachable)))
    (i64.div_u (local.get $a) (local.get $b)))

  (func $%rt.remu (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (if (i64.eqz (local.get $b))
      (then (call $%rt.byZero (local.get $at)) (unreachable)))
    (i64.rem_u (local.get $a) (local.get $b)))

  ;; &/ of Int64: the least by -1 wraps around to itself.
  (func $%rt.divw (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (if (i64.eqz (local.get $b))
      (then (call $%rt.byZero (local.get $at)) (unreachable)))
    (if (result i64) (i64.eq (local.get $b) (i64.const -1))
      (then (i64.sub (i64.const 0) (local.get $a)))
      (else (i64.div_s (local.get $a) (local.get $b)))))

  (func $%rt.addu (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (local $r i64)
    (local.set $r (i64.add (local.get $a) (local.get $b)))
    (if (i64.lt_u (local.get $r) (local.get $a))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (local.get $r))

  (func $%rt.subu (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (if (i64.lt_u (local.get $a) (local.get $b))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (i64.sub (local.get $a) (local.get $b)))

  (func $%rt.mulu (param $a i64) (param $b i64) (param $at i32)
    (result i64)
    (local $r i64)
    (local.set $r (i64.mul (local.get $a) (local.get $b)))
    (if (i64.eqz (local.get $a)) (then (return (i64.const 0))))
    (if (i64.ne (i64.div_u (local.get $r) (local.get $a)) (local.get $b))
      (then (call $%rt.overflow (local.get $at)) (unreachable)))
    (local.get $r))

  ;; Swift's smart shifts of an integer of $bits bits, held in an i64 as
  ;; the number it is: a count past the width shifts every bit out, leaving
  ;; 0, or the sign of a signed value shifted right, and a negative count
  ;; shifts the other way. A shift to the left is not yet brought back to
  ;; the width.
  (func $%rt.shl (param $x i64) (param $n i64) (param $bits i64) (result i64)
    (if (i64.lt_s (local.get $n) (i64.const 0))
      (then
        (return (call $%rt.sar (local.get $x)
          (i64.sub (i64.const 0) (local.get $n))))))
    (if (i64.ge_s (local.get $n) (local.get $bits))
      (then (return (i64.const 0))))
    (i64.shl (local.get $x) (local.get $n)))

  (func $%rt.shr (param $x i64) (param $n i64) (param $bits i64) (result i64)
    (if (i64.lt_s (local.get $n) (i64.const 0))
      (then
        (return (call $%rt.shlu (local.get $x)
          (i64.sub (i64.const 0) (local.get $n)) (local.get $bits)))))
    (call $%rt.sar (local.get $x) (local.get $n)))

  ;; A shift to the right of a signed value by a count taken as unsigned,
  ;; one past 63 being 63.
  (func $%rt.sar (param $x i64) (param $n i64) (result i64)
    (i64.shr_s (local.get $x)
      (select (local.get $n) (i64.const 63)
        (i64.lt_u (local.get $n) (i64.const 64)))))

  (func $%rt.shlu (param $x i64) (param $n i64) (param $bits i64)
    (result i64)
    (if (result i64) (i64.lt_u (local.get $n) (local.get $bits))
      (then (i64.shl (local.get $x) (local.get $n)))
      (else (i64.const 0))))

  (func $%rt.shru (param $x i64) (param $n i64) (param $bits i64)
    (result i64)
    (if (result i64) (i64.lt_u (local.get $n) (local.get $bits))
      (then (i64.shr_u (local.get $x) (local.get $n)))
      (else (i64.const 0))))

  ;; The same of a UInt64 by a signed count: a negative one shifts the other
  ;; way.
  (func $%rt.shlby (param $x i64) (param $n i64) (param $bits i64)
    (result i64)
    (if (result i64) (i64.lt_s (local.get $n) (i64.const 0))
      (then (call $%rt.shru (local.get $x)
        (i64.sub (i64.const 0) (local.get $n)) (local.get $bits)))
      (else (call $%rt.shlu (local.get $x) (local.get $n) (local.get $bits)))))

  (func $%rt.shrby (param $x i64) (param $n i64) (param $bits i64)
    (result i64)
    (if (result i64) (i64.lt_s (local.get $n) (i64.const 0))
      (then (call $%rt.shlu (local.get $x)
        (i64.sub (i64.const 0) (local.get $n)) (local.get $bits)))
      (else (call $%rt.shru (local.get $x) (local.get $n) (local.get $bits)))))

  ;; Digits are produced from a non-positive value so that the most negative
  ;; Int needs no special case.
  (func $%rt.print_int (param $n i64)
    (local $p i32) (local $neg i32)
    (local.set $p (i32.const 47))
    (i32.store8 (local.get $p) (i32.const 10))
    (local.set $neg (i64.lt_s (local.get $n) (i64.const 0)))
    (if (i32.eqz (local.get $neg))
      (then (local.set $n (i64.sub (i64.const 0) (local.get $n)))))
    (loop $digits
      (local.set $p (i32.sub (local.get $p) (i32.const 1)))
      (i32.store8 (local.get $p)
        (i32.sub (i32.const 48)
          (i32.wrap_i64 (i64.rem_s (local.get $n) (i64.const 10)))))
      (local.set $n (i64.div_s (local.get $n) (i64.const 10)))
      (br_if $digits (i64.ne (local.get $n) (i64.const 0))))
    (if (local.get $neg)
      (then
        (local.set $p (i32.sub (local.get $p) (i32.const 1)))
        (i32.store8 (local.get $p) (i32.const 45))))
    (call $%rt.write (local.get $p) (i32.sub (i32.const 48) (local.get $p))))
` + FLOAT_FUNCS;

// What a program built for a JavaScript engine has besides, if it uses a
// BigInt: the engine's own, a value of the host's that only these make and
// take, and that bigint_js.tsugi calls. An Int64 crosses as a BigInt of
// the engine's.
const E = "(ref extern)";
const JS_IMPORTS: [string, string[], string][] = [
  ["fromI64", ["i64"], E],
  ["toI64", [E], "i64"],
  ["toF64", [E], "f64"],
  ["add", [E, E], E],
  ["sub", [E, E], E],
  ["mul", [E, E], E],
  ["neg", [E], E],
  ["abs", [E], E],
  ["equals", [E, E], "i32"],
  ["less", [E, E], "i32"],
  ["sign", [E], "i64"],
  ["and", [E, E], E],
  ["or", [E, E], E],
  ["xor", [E, E], E],
  ["not", [E], E],
  ["shiftLeft", [E, "i64"], E],
  ["shiftRight", [E, "i64"], E],
  ["pow", [E, "i64"], E],
  ["powModulo", [E, E, E], E],
  ["bits", [E], "i64"],
  ["hash", [E], "i64"],
];
const jsName = (name: string) =>
  "$%rt.js" + name[0].toUpperCase() + name.slice(1);

// Text crosses through the scratch memory, 32768 bytes at a time: the
// host keeps the digits of `text` for `textCopy` to hand over, and
// gathers what `parsePart` gives it for `parseEnd` to read. `div` and
// `rem` give null for a division by zero, which the host is the one to
// see: asking it first would be a call more for every division.
//
// The module `value` is what value_js.tsugi calls, and what the functions
// of a JavaScript module are called through: a `JSValue` is any value of
// the engine's, and these make one of bytes or a Bool, and say what one
// is. The host throws where one is not what was declared.
export const RUNTIME_JS_IMPORTS = "\n" +
  JS_IMPORTS.map(([name, params, result]) =>
    '  (import "bigint" "' + name + '"\n    (func ' + jsName(name) +
    " (param " + params.join(" ") + ") (result " + result + ")))"
  ).join("\n") + `
  (import "bigint" "div"
    (func $%js.div (param (ref extern) (ref extern))
      (result (ref null extern))))
  (import "bigint" "rem"
    (func $%js.rem (param (ref extern) (ref extern))
      (result (ref null extern))))
  (import "bigint" "text"
    (func $%js.text (param (ref extern) i32) (result i32)))
  (import "bigint" "textCopy" (func $%js.textCopy (param i32 i32 i32)))
  (import "bigint" "parsePart" (func $%js.parsePart (param i32 i32)))
  (import "bigint" "parseEnd" (func $%js.parseEnd (result (ref extern))))
  (import "promise" "make" (func $%rt.jsPromise (result (ref extern))))
  (import "promise" "resolve" (func $%rt.jsResolve (param (ref extern))))
  (import "promise" "then" (func $%rt.jsThen (param (ref extern) i64)))
  (import "promise" "later" (func $%rt.jsLater (param i64)))
  (import "promise" "after" (func $%rt.jsAfter (param f64 i64)))
  (import "promise" "fetchPart" (func $%js.fetchPart (param i32 i32)))
  (import "promise" "fetchSet" (func $%js.fetchSet (param i32)))
  (import "promise" "fetch" (func $%js.fetch (result (ref extern))))
  (import "promise" "fetchStatus"
    (func $%rt.jsFetchStatus (param (ref extern)) (result i64)))
  (import "promise" "fetchText"
    (func $%js.fetchText (param (ref extern) i32) (result i32)))
  (import "promise" "fetchCopy" (func $%js.fetchCopy (param i32 i32 i32)))
  (import "promise" "adopt"
    (func $%rt.jsAdopt (param (ref extern)) (result (ref extern))))
  (import "promise" "value"
    (func $%rt.jsSettled (param (ref extern)) (result (ref extern))))
  (import "promise" "wait"
    (func $%rt.jsWait (param (ref extern)) (result (ref extern))))
  (import "promise" "reached"
    (func $%rt.jsReached (param (ref extern)) (result i32)))
  (import "promise" "give"
    (func $%rt.jsGiven (param (ref extern)) (result (ref extern))))
  (import "promise" "fill"
    (func $%rt.jsFill (param (ref extern) (ref extern))))
  (import "value" "about" (func $%rt.jsAbout (param i64) (result (ref extern))))
  (import "value" "part" (func $%jv.part (param i32 i32)))
  (import "value" "string" (func $%jv.string (result (ref extern))))
  (import "value" "bytes" (func $%jv.bytes (result (ref extern))))
  (import "value" "text" (func $%jv.text (param (ref extern)) (result i32)))
  (import "value" "data" (func $%jv.data (param (ref extern)) (result i32)))
  (import "value" "show" (func $%jv.show (param (ref extern)) (result i32)))
  (import "value" "kind" (func $%jv.kind (param (ref extern)) (result i32)))
  (import "value" "copy" (func $%jv.copy (param i32 i32 i32)))
  (import "value" "null" (func $%jv.null (result (ref extern))))
  (import "value" "out"
    (func $%rt.jsOut (param (ref extern)) (result (ref null extern))))
  (import "value" "bool" (func $%rt.jsBool (param i32) (result (ref extern))))
  (import "value" "truth"
    (func $%rt.jsTruth (param (ref extern)) (result i32)))
  (import "value" "float"
    (func $%rt.jsFloat (param (ref extern)) (result f64)))
  (import "value" "int" (func $%rt.jsInt (param (ref extern)) (result i64)))
  (import "value" "natural"
    (func $%rt.jsNatural (param (ref extern)) (result i64)))
  (import "value" "whole"
    (func $%rt.jsWhole (param (ref extern) i64 i64) (result i64)))
  (import "value" "big"
    (func $%rt.jsBig (param (ref extern)) (result (ref extern))))
  (import "value" "unsigned"
    (func $%rt.jsUnsigned (param i64) (result (ref extern))))
  (import "value" "same"
    (func $%rt.jsSame (param (ref extern) (ref extern)) (result i32)))
  (import "value" "number"
    (func $%rt.jsNumber (param f64) (result (ref extern))))
  (import "value" "isBytes"
    (func $%rt.jsIsBytes (param (ref extern)) (result i32)))
  (import "value" "world" (func $%rt.jsWorld (result (ref extern))))
  (import "value" "evaluate"
    (func $%rt.jsEvaluate (param (ref extern) (ref extern)) (result i32)))
  (import "value" "give" (func $%rt.jsGive (param (ref extern))))
  (import "value" "call"
    (func $%rt.jsCall (param (ref extern)) (result i32)))
  (import "value" "outcome" (func $%rt.jsOutcome (result (ref extern))))`;

export const RUNTIME_JS_FUNCS = `
  ;; The quotient and the remainder of two BigInts. A division by zero
  ;; traps as one of two Int64s does.
  (func $%rt.jsDiv (param $x (ref extern)) (param $y (ref extern))
    (result (ref extern))
    (local $r (ref null extern))
    (local.set $r (call $%js.div (local.get $x) (local.get $y)))
    (if (ref.is_null (local.get $r))
      (then (call $%rt.byZero (i32.const 0))))
    (ref.as_non_null (local.get $r)))

  (func $%rt.jsRem (param $x (ref extern)) (param $y (ref extern))
    (result (ref extern))
    (local $r (ref null extern))
    (local.set $r (call $%js.rem (local.get $x) (local.get $y)))
    (if (ref.is_null (local.get $r))
      (then (call $%rt.byZero (i32.const 0))))
    (ref.as_non_null (local.get $r)))

  ;; The digits of a BigInt that is not negative, in a radix.
  (func $%rt.jsText (param $x (ref extern)) (param $radix i64)
    (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $n i32) (local $i i32) (local $k i32)
    (local $j i32)
    (local.set $n
      (call $%js.text (local.get $x) (i32.wrap_i64 (local.get $radix))))
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.sub (local.get $n) (local.get $i)))
        (if (i32.gt_u (local.get $k) (i32.const 32768))
          (then (local.set $k (i32.const 32768))))
        (call $%js.textCopy (local.get $i) (i32.const 16) (local.get $k))
        (local.set $j (i32.const 0))
        (block $copied
          (loop $copy
            (br_if $copied (i32.ge_u (local.get $j) (local.get $k)))
            (array.set $Bytes (local.get $r)
              (i32.add (local.get $i) (local.get $j))
              (i32.load8_u (i32.add (i32.const 16) (local.get $j))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $copy)))
        (local.set $i (i32.add (local.get $i) (local.get $k)))
        (br $chunk)))
    (ref.as_non_null (local.get $r)))

  ;; The BigInt that digits are: decimal, or hex after \`0x\`.
  (func $%rt.jsParse (param $s (ref $Bytes)) (result (ref extern))
    (local $n i32) (local $i i32) (local $k i32)
    (local.set $n (array.len (local.get $s)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (local.get $i) (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s) (local.get $i)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        (call $%js.parsePart (i32.const 16) (local.get $k))
        (br $chunk)))
    (call $%js.parseEnd))

  ;; The engine's Promise of what the server at a URL answers. The URL
  ;; crosses as digits do, and so does what comes back: the body of the
  ;; answer for 0, and for 1 what the engine says of having none.
  (func $%rt.jsFetch (param $s (ref $Bytes)) (result (ref extern))
    (call $%rt.jsFetchSend (local.get $s))
    (call $%js.fetch))

  ;; What the next jsFetch asks with, besides its URL, each crossing as
  ;; the URL does: the method for 1, the name of a header for 2 and its
  ;; value for 3, and the body to send for 4.
  (func $%rt.jsFetchSet (param $kind i64) (param $s (ref $Bytes))
    (call $%rt.jsFetchSend (local.get $s))
    (call $%js.fetchSet (i32.wrap_i64 (local.get $kind))))

  (func $%rt.jsFetchSend (param $s (ref $Bytes))
    (local $n i32) (local $i i32) (local $k i32)
    (local.set $n (array.len (local.get $s)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (local.get $i) (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s) (local.get $i)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        (call $%js.fetchPart (i32.const 16) (local.get $k))
        (br $chunk))))

  (func $%rt.jsFetchText (param $x (ref extern)) (param $which i64)
    (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $n i32) (local $i i32) (local $k i32)
    (local $j i32)
    (local.set $n
      (call $%js.fetchText (local.get $x) (i32.wrap_i64 (local.get $which))))
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.sub (local.get $n) (local.get $i)))
        (if (i32.gt_u (local.get $k) (i32.const 32768))
          (then (local.set $k (i32.const 32768))))
        (call $%js.fetchCopy (local.get $i) (i32.const 16) (local.get $k))
        (local.set $j (i32.const 0))
        (block $copied
          (loop $copy
            (br_if $copied (i32.ge_u (local.get $j) (local.get $k)))
            (array.set $Bytes (local.get $r)
              (i32.add (local.get $i) (local.get $j))
              (i32.load8_u (i32.add (i32.const 16) (local.get $j))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $copy)))
        (local.set $i (i32.add (local.get $i) (local.get $k)))
        (br $chunk)))
    (ref.as_non_null (local.get $r)))

  ;; What a function of a JavaScript module gave, as a JSValue: JavaScript's
  ;; null is no value of the host's to WebAssembly, so the host has a
  ;; value of its own that stands for it, which \`jsOut\` makes null again.
  (func $%rt.jsValue (param $x (ref null extern)) (result (ref extern))
    (if (result (ref extern)) (ref.is_null (local.get $x))
      (then (call $%jv.null))
      (else (ref.as_non_null (local.get $x)))))

  ;; Bytes cross to the host as digits do, a part at a time, and it makes
  ;; a string of them all, which they are the UTF-8 of, or a Uint8Array.
  (func $%rt.jsSend (param $s (ref $Bytes))
    (local $n i32) (local $i i32) (local $k i32)
    (local.set $n (array.len (local.get $s)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.const 0))
        (block $full
          (loop $copy
            (br_if $full (i32.ge_u (local.get $i) (local.get $n)))
            (br_if $full (i32.ge_u (local.get $k) (i32.const 32768)))
            (i32.store8
              (i32.add (i32.const 16) (local.get $k))
              (array.get_u $Bytes (local.get $s) (local.get $i)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br $copy)))
        (call $%jv.part (i32.const 16) (local.get $k))
        (br $chunk))))

  (func $%rt.jsString (param $s (ref $Bytes)) (result (ref extern))
    (call $%rt.jsSend (local.get $s))
    (call $%jv.string))

  (func $%rt.jsBytes (param $s (ref $Bytes)) (result (ref extern))
    (call $%rt.jsSend (local.get $s))
    (call $%jv.bytes))

  ;; And back: the host keeps the bytes of what it was asked for, \`$n\` of
  ;; them, and hands them over a part at a time.
  (func $%rt.jsTake (param $n i32) (result (ref $Bytes))
    (local $r (ref null $Bytes)) (local $i i32) (local $k i32) (local $j i32)
    (local.set $r (array.new_default $Bytes (local.get $n)))
    (block $done
      (loop $chunk
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.sub (local.get $n) (local.get $i)))
        (if (i32.gt_u (local.get $k) (i32.const 32768))
          (then (local.set $k (i32.const 32768))))
        (call $%jv.copy (local.get $i) (i32.const 16) (local.get $k))
        (local.set $j (i32.const 0))
        (block $copied
          (loop $copy
            (br_if $copied (i32.ge_u (local.get $j) (local.get $k)))
            (array.set $Bytes (local.get $r)
              (i32.add (local.get $i) (local.get $j))
              (i32.load8_u (i32.add (i32.const 16) (local.get $j))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $copy)))
        (local.set $i (i32.add (local.get $i) (local.get $k)))
        (br $chunk)))
    (ref.as_non_null (local.get $r)))

  ;; The UTF-8 of a string, the bytes of a Uint8Array, what \`String\` of
  ;; JavaScript makes of any value, and what \`typeof\` says of it.
  (func $%rt.jsUTF8 (param $x (ref extern)) (result (ref $Bytes))
    (call $%rt.jsTake (call $%jv.text (local.get $x))))

  (func $%rt.jsData (param $x (ref extern)) (result (ref $Bytes))
    (call $%rt.jsTake (call $%jv.data (local.get $x))))

  (func $%rt.jsShow (param $x (ref extern)) (result (ref $Bytes))
    (call $%rt.jsTake (call $%jv.show (local.get $x))))

  (func $%rt.jsKind (param $x (ref extern)) (result (ref $Bytes))
    (call $%rt.jsTake (call $%jv.kind (local.get $x))))

  ;; A BigInt is a value of the engine's already.
  (func $%rt.jsOfBig (param $x (ref extern)) (result (ref extern))
    (local.get $x))`;
