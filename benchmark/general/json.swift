// json: a document of 100000 items made from a generator, written as JSON,
// read back by Foundation's JSONSerialization, walked all the way down, and
// written again. Then the lengths of the two texts, and what the walk
// counted: objects, arrays, keys, strings and their characters, numbers
// and their sum.
import Foundation

let items = 100000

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

func item(_ i: Int) -> [String: Any] {
  let a = next()
  let name = syllables[Int(a >> 28)] + syllables[Int((a >> 24) & 15)]
    + syllables[Int((a >> 20) & 15)]
  let b = next()
  var tags: [String] = []
  for k in 0..<Int(b >> 30) {
    tags.append(syllables[Int((b >> UInt32(16 + 4 * k)) & 15)])
  }
  let score = Int(next() >> 22)
  let d = next()
  let pos = ["x": Int(d >> 22), "y": Int((d >> 12) & 1023)]
  return ["id": i, "name": name, "tags": tags, "score": score, "pos": pos]
}

struct Walk {
  var objects = 0, arrays = 0, keys = 0, strings = 0, chars = 0
  var numbers = 0, sum = 0

  mutating func visit(_ v: Any) {
    if let s = v as? String {
      strings += 1
      chars += s.utf16.count
    } else if let n = v as? NSNumber {
      numbers += 1
      sum += n.intValue
    } else if let a = v as? [Any] {
      arrays += 1
      for x in a { visit(x) }
    } else if let d = v as? [String: Any] {
      objects += 1
      keys += d.count
      for x in d.values { visit(x) }
    }
  }
}

let doc: [String: Any] = [
  "count": items, "items": (0..<items).map { item($0) },
]
let text = try! JSONSerialization.data(withJSONObject: doc)
let parsed = try! JSONSerialization.jsonObject(with: text)
var walk = Walk()
walk.visit(parsed)
let back = try! JSONSerialization.data(withJSONObject: parsed)
print("\(text.count) \(back.count)")
print(
  "\(walk.objects) \(walk.arrays) \(walk.keys) \(walk.strings) "
    + "\(walk.chars) \(walk.numbers) \(walk.sum)")
