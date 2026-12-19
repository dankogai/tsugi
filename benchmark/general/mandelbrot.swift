// mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
// 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
// Computer Language Benchmarks Game: float arithmetic and branches. How
// many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
// eight points to a byte, the first the highest bit.
let size = 1000

var inside = 0
var h: UInt32 = 0
for y in 0..<size {
  let ci = 2.0 * Double(y) / Double(size) - 1.0
  var bits = 0
  var n = 0
  for x in 0..<size {
    let cr = 2.0 * Double(x) / Double(size) - 1.5
    var zr = 0.0, zi = 0.0, tr = 0.0, ti = 0.0
    var k = 0
    while k < 50 && tr + ti <= 4.0 {
      let p = zr * zi
      zi = p + p + ci
      zr = tr - ti + cr
      tr = zr * zr
      ti = zi * zi
      k += 1
    }
    let set = k == 50 ? 1 : 0
    bits = bits << 1 | set
    inside += set
    n += 1
    if n == 8 || x == size - 1 {
      h = h &* 31 &+ UInt32(bits << (8 - n))
      bits = 0
      n = 0
    }
  }
}
print("\(inside) \(h)")
