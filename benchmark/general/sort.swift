// sort: a million numbers of 32 bits from a linear congruential generator,
// sorted by the standard library's sort; then the least, the middle and the
// greatest of them, and a checksum of them all in order.
let n = 1000000

var seed: UInt32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() -> UInt32 {
  seed = seed &* 1664525 &+ 1013904223
  return seed
}

var xs: [UInt32] = []
xs.reserveCapacity(n)
for _ in 0..<n { xs.append(next()) }
xs.sort()
var sum: UInt32 = 0
for x in xs { sum = sum &* 31 &+ x }
print("\(xs[0]) \(xs[n / 2]) \(xs[n - 1]) \(sum)")
