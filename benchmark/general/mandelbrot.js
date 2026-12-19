// mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
// 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
// Computer Language Benchmarks Game: float arithmetic and branches. How
// many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
// eight points to a byte, the first the highest bit.
const SIZE = 1000;

let inside = 0;
let h = 0;
for (let y = 0; y < SIZE; y++) {
  const ci = (2 * y) / SIZE - 1;
  let bits = 0;
  let n = 0;
  for (let x = 0; x < SIZE; x++) {
    const cr = (2 * x) / SIZE - 1.5;
    let zr = 0, zi = 0, tr = 0, ti = 0;
    let k = 0;
    for (; k < 50 && tr + ti <= 4; k++) {
      const p = zr * zi;
      zi = p + p + ci;
      zr = tr - ti + cr;
      tr = zr * zr;
      ti = zi * zi;
    }
    const set = k === 50 ? 1 : 0;
    bits = (bits << 1) | set;
    inside += set;
    if (++n === 8 || x === SIZE - 1) {
      h = (Math.imul(h, 31) + (bits << (8 - n))) >>> 0;
      bits = 0;
      n = 0;
    }
  }
}
console.log(`${inside} ${h}`);
