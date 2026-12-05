// Hand-written WAT that every tsugi module starts with.
//
// Bytes values are WasmGC byte arrays. WASI preview1 only speaks
// linear memory, so output is copied through one page of scratch memory:
//   0..8   iovec { ptr, len }
//   8..12  nwritten
//   16..   byte buffer
// Names containing `%` cannot clash with anything a program declares.

export const RUNTIME_TYPES = `
  (type $Bytes (array (mut i8)))`;

export const RUNTIME_FUNCS = `
  (import "wasi_snapshot_preview1" "fd_write"
    (func $%wasi.fd_write (param i32 i32 i32 i32) (result i32)))
  (memory (export "memory") 1)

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
    (call $%rt.write (local.get $p) (i32.sub (i32.const 48) (local.get $p))))`;
