// fannkuch: every permutation of 1 to 10, in the order of the Computer
// Language Benchmarks Game's fannkuch-redux, each flipped, its first n
// reversed while its first is n, until it is 1: small arrays. The
// checksum, the flips of each added and taken away in turn, and the most
// flips of any.
func fannkuch(_ n: Int) -> (Int, Int) {
  var perm = [Int](repeating: 0, count: n)
  var perm1 = Array(0..<n)
  var count = [Int](repeating: 0, count: n)
  var maxFlips = 0
  var checksum = 0
  var sign = 1
  var r = n
  while true {
    while r != 1 {
      count[r - 1] = r
      r -= 1
    }
    for i in 0..<n { perm[i] = perm1[i] }
    var flips = 0
    var k = perm[0]
    while k != 0 {
      var i = 0
      var j = k
      while i < j {
        perm.swapAt(i, j)
        i += 1
        j -= 1
      }
      flips += 1
      k = perm[0]
    }
    maxFlips = max(maxFlips, flips)
    checksum += sign * flips
    sign = -sign
    // The next permutation.
    while true {
      if r == n { return (checksum, maxFlips) }
      let first = perm1[0]
      for i in 0..<r { perm1[i] = perm1[i + 1] }
      perm1[r] = first
      count[r] -= 1
      if count[r] > 0 { break }
      r += 1
    }
  }
}

let (checksum, maxFlips) = fannkuch(10)
print("\(checksum) \(maxFlips)")
