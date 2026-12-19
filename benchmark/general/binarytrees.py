# binary-trees: complete binary trees made and walked and thrown away, to
# a depth of 16: allocation and the garbage collector.
DEPTH = 16


class Node:
    __slots__ = ("left", "right")

    def __init__(self, left, right):
        self.left = left
        self.right = right


def make(depth):
    if depth > 0:
        return Node(make(depth - 1), make(depth - 1))
    return Node(None, None)


def check(n):
    return 1 + check(n.left) + check(n.right) if n.left else 1


max_depth = DEPTH
stretch = make(max_depth + 1)
print(f"stretch tree of depth {max_depth + 1}\t check: {check(stretch)}")
del stretch
long_lived = make(max_depth)
for depth in range(4, max_depth + 1, 2):
    iterations = 1 << (max_depth - depth + 4)
    total = 0
    for _ in range(iterations):
        total += check(make(depth))
    print(f"{iterations}\t trees of depth {depth}\t check: {total}")
print(f"long lived tree of depth {max_depth}\t check: {check(long_lived)}")
