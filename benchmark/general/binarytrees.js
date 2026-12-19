// binary-trees: complete binary trees made and walked and thrown away, to
// a depth of 16: allocation and the garbage collector.
const DEPTH = 16;

class Node {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
}

const make = (depth) =>
  depth > 0 ? new Node(make(depth - 1), make(depth - 1)) : new Node(null, null);

const check = (n) => n.left ? 1 + check(n.left) + check(n.right) : 1;

const maxDepth = DEPTH;
const stretch = make(maxDepth + 1);
console.log(`stretch tree of depth ${maxDepth + 1}\t check: ${check(stretch)}`);
const longLived = make(maxDepth);
for (let depth = 4; depth <= maxDepth; depth += 2) {
  const iterations = 1 << (maxDepth - depth + 4);
  let sum = 0;
  for (let i = 0; i < iterations; i++) sum += check(make(depth));
  console.log(`${iterations}\t trees of depth ${depth}\t check: ${sum}`);
}
console.log(
  `long lived tree of depth ${maxDepth}\t check: ${check(longLived)}`,
);
