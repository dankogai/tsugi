# binary-trees: complete binary trees made and walked and thrown away, to
# a depth of 16: allocation and the garbage collector.
DEPTH = 16

class Node
  attr_reader :left, :right

  def initialize(left, right)
    @left = left
    @right = right
  end
end

def make(depth)
  return Node.new(nil, nil) if depth == 0
  Node.new(make(depth - 1), make(depth - 1))
end

def check(n)
  n.left ? 1 + check(n.left) + check(n.right) : 1
end

max_depth = DEPTH
stretch = make(max_depth + 1)
puts "stretch tree of depth #{max_depth + 1}\t check: #{check(stretch)}"
stretch = nil
long_lived = make(max_depth)
4.step(max_depth, 2) do |depth|
  iterations = 1 << (max_depth - depth + 4)
  total = 0
  iterations.times { total += check(make(depth)) }
  puts "#{iterations}\t trees of depth #{depth}\t check: #{total}"
end
puts "long lived tree of depth #{max_depth}\t check: #{check(long_lived)}"
