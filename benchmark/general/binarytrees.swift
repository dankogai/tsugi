// binary-trees: complete binary trees made and walked and thrown away, to
// a depth of 16: allocation, and here reference counting in place of a
// garbage collector.
let depthWanted = 16

final class Node {
  let left: Node?
  let right: Node?

  init(_ left: Node?, _ right: Node?) {
    self.left = left
    self.right = right
  }
}

func make(_ depth: Int) -> Node {
  depth > 0 ? Node(make(depth - 1), make(depth - 1)) : Node(nil, nil)
}

func check(_ n: Node) -> Int {
  if let left = n.left, let right = n.right {
    return 1 + check(left) + check(right)
  }
  return 1
}

let maxDepth = depthWanted
do {
  let stretch = make(maxDepth + 1)
  print("stretch tree of depth \(maxDepth + 1)\t check: \(check(stretch))")
}
let longLived = make(maxDepth)
for depth in stride(from: 4, through: maxDepth, by: 2) {
  let iterations = 1 << (maxDepth - depth + 4)
  var sum = 0
  for _ in 0..<iterations { sum += check(make(depth)) }
  print("\(iterations)\t trees of depth \(depth)\t check: \(sum)")
}
print("long lived tree of depth \(maxDepth)\t check: \(check(longLived))")
