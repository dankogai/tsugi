// spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
// 1000, by ten steps of the power method, as in the Computer Language
// Benchmarks Game: float arithmetic in loops over arrays.
import Foundation

let n = 1000

// The element of the matrix at i, j.
func a(_ i: Int, _ j: Int) -> Double {
  1.0 / Double((i + j) * (i + j + 1) / 2 + i + 1)
}

// A u.
func times(_ u: [Double]) -> [Double] {
  (0..<n).map { i in
    var sum = 0.0
    for j in 0..<n { sum += a(i, j) * u[j] }
    return sum
  }
}

// A^T u.
func timesTransposed(_ u: [Double]) -> [Double] {
  (0..<n).map { i in
    var sum = 0.0
    for j in 0..<n { sum += a(j, i) * u[j] }
    return sum
  }
}

// A^T A u.
func timesBoth(_ u: [Double]) -> [Double] { timesTransposed(times(u)) }

var u = [Double](repeating: 1, count: n)
var v = u
for _ in 0..<10 {
  v = timesBoth(u)
  u = timesBoth(v)
}
var vbv = 0.0
var vv = 0.0
for i in 0..<n {
  vbv += u[i] * v[i]
  vv += v[i] * v[i]
}
print(String(format: "%.9f", (vbv / vv).squareRoot()))
