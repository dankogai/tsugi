// binary-trees: complete binary trees made and walked and thrown away, to
// a depth of 16: allocation and the garbage collector.
package main

import "fmt"

const maxDepth = 16

type Node struct {
	left, right *Node
}

func newTree(depth int) *Node {
	if depth > 0 {
		return &Node{newTree(depth - 1), newTree(depth - 1)}
	}
	return &Node{}
}

func (n *Node) check() int {
	if n.left != nil {
		return 1 + n.left.check() + n.right.check()
	}
	return 1
}

func main() {
	stretch := newTree(maxDepth + 1)
	fmt.Printf("stretch tree of depth %d\t check: %d\n", maxDepth+1,
		stretch.check())
	longLived := newTree(maxDepth)
	for depth := 4; depth <= maxDepth; depth += 2 {
		iterations := 1 << (maxDepth - depth + 4)
		sum := 0
		for range iterations {
			sum += newTree(depth).check()
		}
		fmt.Printf("%d\t trees of depth %d\t check: %d\n", iterations,
			depth, sum)
	}
	fmt.Printf("long lived tree of depth %d\t check: %d\n", maxDepth,
		longLived.check())
}
