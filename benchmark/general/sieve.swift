// sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
// array of flags: loops over memory. How many there are, and the greatest.
let n = 50_000_000

var composite = [Bool](repeating: false, count: n)
var i = 2
while i * i < n {
  if !composite[i] {
    for j in stride(from: i * i, to: n, by: i) { composite[j] = true }
  }
  i += 1
}
var count = 0
var last = 0
for k in 2..<n where !composite[k] {
  count += 1
  last = k
}
print("\(count) \(last)")
