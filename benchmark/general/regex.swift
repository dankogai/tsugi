// regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
// Swift's Regex: how many matches three patterns have, and the text with
// each `(su|me)(no|ha)` written as its second group, a `-` and its first:
// its length and first 40 bytes.
let words = 200_000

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
for _ in 0..<words {
  let n = 1 + Int(next() >> 16) % 3
  var word = ""
  for _ in 0..<n { word += syllables[Int(next() >> 28)] }
  made.append(word)
}
let text = made.joined(separator: " ")

print(text.matches(of: try! Regex("ka(ri|to)+su")).count)
print(text.matches(of: try! Regex("[mn][eo] [mn][eo]")).count)
print(text.matches(of: try! Regex("(ze|po)[a-z]*la")).count)
let pair = try! Regex(
  "(su|me)(no|ha)", as: (Substring, Substring, Substring).self)
let swapped = text.replacing(pair) { m in m.2 + "-" + m.1 }
print("\(swapped.utf8.count) \(swapped.prefix(40))")
