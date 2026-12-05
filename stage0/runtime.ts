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

const INF = "(i64.const 0x7ff0000000000000)";
const NAN = "(f64.reinterpret_i64 (i64.const 0x7ff8000000000000))";

// Float <-> hex float text, in the format of C's printf("%a"):
//   0x1.8p+1  -0x1p-3  0x0p+0  0x0.0000000000001p-1022  inf  -inf  nan
// The hex digits are the bits of the number, so both directions are exact.
// Text is assembled in scratch memory from offset 64.
const FLOAT_FUNCS = `
  (func $%rt.put (param $p i32) (param $c i32) (result i32)
    (i32.store8 (local.get $p) (local.get $c))
    (i32.add (local.get $p) (i32.const 1)))

  (func $%rt.float_hex (param $x f64) (result (ref $Bytes))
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
      (if (i64.lt_s (local.get $bits) (i64.const 0)) (then ${put("-")}))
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
      ${put("p")}
      (if (i32.lt_s (local.get $e) (i32.const 0))
        (then
          ${put("-")}
          (local.set $e (i32.sub (i32.const 0) (local.get $e))))
        (else ${put("+")}))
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
    (ref.as_non_null (local.get $r)))

  ;; The byte at $i, or -1 past the end.
  (func $%rt.at (param $s (ref $Bytes)) (param $i i32) (result i32)
    (if (result i32) (i32.lt_u (local.get $i) (array.len (local.get $s)))
      (then (array.get_u $Bytes (local.get $s) (local.get $i)))
      (else (i32.const -1))))

  ;; The value of a hex digit, or -1.
  (func $%rt.hexval (param $c i32) (result i32)
    (if (i32.lt_u (i32.sub (local.get $c) (i32.const 48)) (i32.const 10))
      (then (return (i32.sub (local.get $c) (i32.const 48)))))
    (local.set $c (i32.or (local.get $c) (i32.const 32)))
    (if (i32.lt_u (i32.sub (local.get $c) (i32.const 97)) (i32.const 6))
      (then (return (i32.sub (local.get $c) (i32.const 87)))))
    (i32.const -1))

  ;; The float with bit pattern $bits, negated if $neg.
  (func $%rt.signed (param $bits i64) (param $neg i32) (result f64)
    (f64.reinterpret_i64 (i64.or (local.get $bits)
      (i64.shl (i64.extend_i32_u (local.get $neg)) (i64.const 63)))))

  ;; Reads what float_hex writes, and anything else of that shape: an
  ;; optional sign, then inf, nan, or 0x with hex digits, an optional point
  ;; and an optional p exponent. Rounds to nearest, ties to even; too large
  ;; is inf. Anything else, or anything left over, gives nan.
  (func $%rt.float_parse (param $s (ref $Bytes)) (result f64)
    (local $n i32) (local $i i32) (local $neg i32) (local $c i32) (local $d i32)
    (local $m i64) (local $e i64) (local $sticky i32) (local $digits i32)
    (local $dot i32) (local $pe i64) (local $pneg i32) (local $pdigits i32)
    (local $u i64) (local $sh i64) (local $q i64) (local $rem i64)
    (local $half i64)
    (local.set $n (array.len (local.get $s)))
    (local.set $c (call $%rt.at (local.get $s) (i32.const 0)))
    (local.set $neg (i32.eq (local.get $c) (i32.const 45)))
    (if (i32.or (local.get $neg) (i32.eq (local.get $c) (i32.const 43)))
      (then (local.set $i (i32.const 1))))
    (if (i32.eq (i32.add (local.get $i) (i32.const 3)) (local.get $n))
      (then
        (if (i32.and (i32.and
              (i32.eq (call $%rt.at (local.get $s) (local.get $i)) (i32.const 105))
              (i32.eq (call $%rt.at (local.get $s) (i32.add (local.get $i) (i32.const 1))) (i32.const 110)))
              (i32.eq (call $%rt.at (local.get $s) (i32.add (local.get $i) (i32.const 2))) (i32.const 102)))
          (then (return (call $%rt.signed ${INF} (local.get $neg)))))))
    (if (i32.or
          (i32.ne (call $%rt.at (local.get $s) (local.get $i)) (i32.const 48))
          (i32.ne (i32.or (call $%rt.at (local.get $s) (i32.add (local.get $i) (i32.const 1))) (i32.const 32)) (i32.const 120)))
      (then (return ${NAN})))
    (local.set $i (i32.add (local.get $i) (i32.const 2)))
    ;; The digits become an integer $m and a power of two $e. Once $m is
    ;; full, further digits only count toward $e and, if nonzero, $sticky.
    (block $end
      (loop $next
        (local.set $c (call $%rt.at (local.get $s) (local.get $i)))
        (if (i32.and (i32.eq (local.get $c) (i32.const 46)) (i32.eqz (local.get $dot)))
          (then
            (local.set $dot (i32.const 1))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))
        (local.set $d (call $%rt.hexval (local.get $c)))
        (br_if $end (i32.lt_s (local.get $d) (i32.const 0)))
        (local.set $digits (i32.add (local.get $digits) (i32.const 1)))
        (if (i64.lt_u (local.get $m) (i64.const 0x1000000000000000))
          (then
            (local.set $m (i64.add (i64.shl (local.get $m) (i64.const 4))
              (i64.extend_i32_u (local.get $d))))
            (if (local.get $dot)
              (then (local.set $e (i64.sub (local.get $e) (i64.const 4))))))
          (else
            (if (local.get $d) (then (local.set $sticky (i32.const 1))))
            (if (i32.eqz (local.get $dot))
              (then (local.set $e (i64.add (local.get $e) (i64.const 4)))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.eqz (local.get $digits)) (then (return ${NAN})))
    (if (i32.eq (i32.or (call $%rt.at (local.get $s) (local.get $i)) (i32.const 32)) (i32.const 112))
      (then
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (local.set $c (call $%rt.at (local.get $s) (local.get $i)))
        (local.set $pneg (i32.eq (local.get $c) (i32.const 45)))
        (if (i32.or (local.get $pneg) (i32.eq (local.get $c) (i32.const 43)))
          (then (local.set $i (i32.add (local.get $i) (i32.const 1)))))
        (block $pend
          (loop $pnext
            (local.set $d (i32.sub (call $%rt.at (local.get $s) (local.get $i)) (i32.const 48)))
            (br_if $pend (i32.ge_u (local.get $d) (i32.const 10)))
            (local.set $pdigits (i32.add (local.get $pdigits) (i32.const 1)))
            ;; Far beyond any exponent that matters; stop it from overflowing.
            (if (i64.lt_s (local.get $pe) (i64.const 100000))
              (then (local.set $pe (i64.add (i64.mul (local.get $pe) (i64.const 10))
                (i64.extend_i32_u (local.get $d))))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $pnext)))
        (if (i32.eqz (local.get $pdigits)) (then (return ${NAN})))
        (if (local.get $pneg)
          (then (local.set $e (i64.sub (local.get $e) (local.get $pe))))
          (else (local.set $e (i64.add (local.get $e) (local.get $pe)))))))
    (if (i32.ne (local.get $i) (local.get $n)) (then (return ${NAN})))
    (if (i64.eqz (local.get $m))
      (then (return (call $%rt.signed (i64.const 0) (local.get $neg)))))
    ;; The result is $q * 2^$u, where $u is the weight of the last bit that
    ;; a Float this size can hold: 52 below the top bit, but never below
    ;; -1074, where numbers go subnormal.
    (local.set $u (i64.add (local.get $e)
      (i64.sub (i64.const 11) (i64.clz (local.get $m)))))
    (if (i64.lt_s (local.get $u) (i64.const -1074))
      (then (local.set $u (i64.const -1074))))
    (if (i64.gt_s (local.get $u) (i64.const 971))
      (then (return (call $%rt.signed ${INF} (local.get $neg)))))
    (local.set $sh (i64.sub (local.get $u) (local.get $e)))
    (if (i64.le_s (local.get $sh) (i64.const 0))
      (then (local.set $q
        (i64.shl (local.get $m) (i64.sub (i64.const 0) (local.get $sh)))))
      (else
        (if (i64.ge_s (local.get $sh) (i64.const 64))
          (then
            ;; Everything is below the last bit: 1 if more than half of it.
            (local.set $half (i64.shl (i64.const 1) (i64.const 63)))
            (local.set $q (i64.extend_i32_u (i32.and
              (i64.eq (local.get $sh) (i64.const 64))
              (i32.or (i64.gt_u (local.get $m) (local.get $half))
                (i32.and (i64.eq (local.get $m) (local.get $half))
                  (local.get $sticky)))))))
          (else
            (local.set $q (i64.shr_u (local.get $m) (local.get $sh)))
            (local.set $rem (i64.and (local.get $m)
              (i64.sub (i64.shl (i64.const 1) (local.get $sh)) (i64.const 1))))
            (local.set $half (i64.shl (i64.const 1)
              (i64.sub (local.get $sh) (i64.const 1))))
            (if (i32.or (i64.gt_u (local.get $rem) (local.get $half))
                  (i32.and (i64.eq (local.get $rem) (local.get $half))
                    (i32.or (local.get $sticky)
                      (i32.wrap_i64 (i64.and (local.get $q) (i64.const 1))))))
              (then (local.set $q (i64.add (local.get $q) (i64.const 1)))))))))
    ;; $q has at most 54 bits and 2^$u is a Float, so the product is exact
    ;; (or overflows to inf, which is then the right answer).
    (call $%rt.signed
      (i64.reinterpret_f64 (f64.mul
        (f64.convert_i64_u (local.get $q))
        (f64.reinterpret_i64 (if (result i64)
          (i64.ge_s (local.get $u) (i64.const -1022))
          (then (i64.shl (i64.add (local.get $u) (i64.const 1023)) (i64.const 52)))
          (else (i64.shl (i64.const 1) (i64.add (local.get $u) (i64.const 1074))))))))
      (local.get $neg)))`;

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
    (call $%rt.write (local.get $p) (i32.sub (i32.const 48) (local.get $p))))
` + FLOAT_FUNCS;
