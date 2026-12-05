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
