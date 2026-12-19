// stringbuild: 10^6 numbers from a linear congruential generator, each
// written in decimal and a comma after it, put one after another into
// one string: numbers as text and a string that grows. Its length and
// its last 32 bytes.
let n = 1_000_000

var seed: UInt32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() -> UInt32 {
  seed = seed &* 1664525 &+ 1013904223
  return seed
}

var s = ""
for _ in 0..<n { s += "\(next())," }
print("\(s.utf8.count) \(s.suffix(32))")
