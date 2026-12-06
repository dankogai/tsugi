// Float literals -> IEEE 754 binary64 bit patterns, at compile time.
//
// A hex float such as `0x1.8p3` is exact by construction, so it is converted
// by hand with correct rounding (to nearest, ties to even) rather than
// trusted to a library.

// `text` is `0x`, hex digits with an optional `.`, then an optional
// `p` exponent in decimal. Returns Infinity when the value is too large.
function hexValue(text: string): number {
  const body = text.slice(2).toLowerCase();
  const p = body.indexOf("p");
  const mant = p < 0 ? body : body.slice(0, p);
  const dot = mant.indexOf(".");
  const whole = dot < 0 ? mant : mant.slice(0, dot);
  const frac = dot < 0 ? "" : mant.slice(dot + 1);
  // The value is m * 2^e with m an integer.
  const m = BigInt("0x0" + whole + frac);
  const e = (p < 0 ? 0 : parseInt(body.slice(p + 1), 10)) - 4 * frac.length;
  if (m === 0n) return 0;
  // 2^top <= value < 2^(top+1)
  const top = m.toString(2).length - 1 + e;
  if (top > 1023) return Infinity;
  if (top < -1080) return 0;
  // The result is q * 2^unit: 53 bits of q for a normal number, fewer once
  // the exponent bottoms out and the number goes subnormal.
  const unit = Math.max(top - 52, -1074);
  const shift = unit - e;
  let q: bigint;
  if (shift <= 0) {
    q = m << BigInt(-shift);
  } else {
    const s = BigInt(shift);
    q = m >> s;
    const rem = m & ((1n << s) - 1n);
    const half = 1n << (s - 1n);
    if (rem > half || (rem === half && (q & 1n) === 1n)) q += 1n;
  }
  return Number(q) * 2 ** unit;
}

// The bits of the float literal `text` (decimal or hex), as a signed 64-bit
// integer; undefined if the value is too large for a Float.
export function floatBits(text: string): bigint | undefined {
  const hex = text.startsWith("0x") || text.startsWith("0X");
  const v = hex ? hexValue(text) : Number(text);
  if (!Number.isFinite(v)) return undefined;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, v);
  return view.getBigInt64(0);
}

// The bits of the float literal `text` as a Float32, rounded once from
// what was written, a tie going to the even one. Too large is infinity.
export function floatBits32(text: string): bigint {
  const INF = 0x7f800000n;
  const t = text.toLowerCase();
  // The value is n / d exactly.
  let n: bigint;
  let d = 1n;
  if (t.startsWith("0x")) {
    const body = t.slice(2);
    const p = body.indexOf("p");
    const mant = p < 0 ? body : body.slice(0, p);
    const dot = mant.indexOf(".");
    const frac = dot < 0 ? "" : mant.slice(dot + 1);
    n = BigInt("0x0" + (dot < 0 ? mant : mant.slice(0, dot)) + frac);
    const e = (p < 0 ? 0 : parseInt(body.slice(p + 1), 10)) - 4 * frac.length;
    if (e >= 0) n <<= BigInt(e);
    else d <<= BigInt(-e);
  } else {
    const at = t.indexOf("e");
    const mant = at < 0 ? t : t.slice(0, at);
    const dot = mant.indexOf(".");
    const places = dot < 0 ? 0 : mant.length - dot - 1;
    n = BigInt(mant.replace(".", "") || "0");
    const e = (at < 0 ? 0 : parseInt(t.slice(at + 1), 10)) - places;
    if (e >= 0) n *= 10n ** BigInt(e);
    else d = 10n ** BigInt(-e);
  }
  if (n === 0n) return 0n;
  // 2^top <= n / d < 2^(top + 1)
  let top = n.toString(2).length - d.toString(2).length;
  const below = top >= 0 ? n < d << BigInt(top) : n << BigInt(-top) < d;
  if (below) top--;
  if (top > 127) return INF;
  // The answer is q * 2^unit: 24 bits of q for a normal number, fewer once
  // the exponent bottoms out and the number goes subnormal.
  let unit = Math.max(top - 23, -149);
  const num = unit >= 0 ? n : n << BigInt(-unit);
  const den = unit >= 0 ? d << BigInt(unit) : d;
  let q = num / den;
  const twice = (num % den) * 2n;
  if (twice > den || (twice === den && (q & 1n) === 1n)) q++;
  // Rounding up may have carried into a 25th bit.
  if (q === 1n << 24n) {
    q >>= 1n;
    unit++;
  }
  if (q < 1n << 23n) return q;
  if (unit > 104) return INF;
  return BigInt(unit + 150) << 23n | (q - (1n << 23n));
}
