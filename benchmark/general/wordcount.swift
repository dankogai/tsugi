// word-count: a text of two million words, each of one to three syllables
// from a generator, split at its spaces and counted in a Dictionary. Then
// the number of words, of different words, and the ten most frequent, the
// more frequent first and those as frequent in the order of their
// characters.
let words = 2000000

let syllables = [
  "ka", "ri", "to", "su", "me", "no", "ha", "yu",
  "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
]

var seed: UInt32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() -> UInt32 {
  seed = seed &* 1664525 &+ 1013904223
  return seed
}

// The text.
var made: [String] = []
made.reserveCapacity(words)
for _ in 0..<words {
  let n = 1 + Int(next() >> 16) % 3
  var word = ""
  for _ in 0..<n { word += syllables[Int(next() >> 28)] }
  made.append(word)
}
let text = made.joined(separator: " ")

// Its words, counted.
let split = text.split(separator: " ", omittingEmptySubsequences: false)
var counts: [Substring: Int] = [:]
for w in split { counts[w, default: 0] += 1 }

// The most frequent.
let entries = counts.sorted { a, b in
  a.value != b.value ? a.value > b.value : a.key < b.key
}
print("\(split.count) \(counts.count)")
for (w, n) in entries.prefix(10) { print("\(w) \(n)") }
