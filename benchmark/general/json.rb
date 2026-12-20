# json: a document of 100000 items made from a generator, written as JSON
# by the json library that comes with Ruby, read back into Hashes and
# Arrays, walked all the way down, and written again. Then the lengths of
# the two texts, and what the walk counted: objects, arrays, keys, strings
# and their characters, numbers and their sum.
#
# Ruby does not look for `require`d files beside the script, so its name,
# the name of the library, does not get in the way.
require "json"

ITEMS = 100_000
MASK = 0xFFFFFFFF

SYLLABLES = %w[
  ka ri to su me no ha yu
  ze po la mi do ne fu wo
].freeze

$seed = 42

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
def next_number
  $seed = ($seed * 1664525 + 1013904223) & MASK
end

def item(i)
  a = next_number
  name = SYLLABLES[a >> 28] + SYLLABLES[(a >> 24) & 15] +
    SYLLABLES[(a >> 20) & 15]
  b = next_number
  tags = Array.new(b >> 30) { |k| SYLLABLES[(b >> (16 + 4 * k)) & 15] }
  score = next_number >> 22
  d = next_number
  pos = { "x" => d >> 22, "y" => (d >> 12) & 1023 }
  { "id" => i, "name" => name, "tags" => tags, "score" => score,
    "pos" => pos }
end

class Walk
  attr_reader :objects, :arrays, :keys, :strings, :chars, :numbers, :sum

  def initialize
    @objects = @arrays = @keys = 0
    @strings = @chars = @numbers = @sum = 0
  end

  def visit(v)
    case v
    when Hash
      @objects += 1
      @keys += v.size
      v.each_value { |x| visit(x) }
    when Array
      @arrays += 1
      v.each { |x| visit(x) }
    when String
      @strings += 1
      @chars += v.size
    when Integer, Float
      @numbers += 1
      @sum += v.to_i
    end
  end
end

doc = { "count" => ITEMS, "items" => Array.new(ITEMS) { |i| item(i) } }
text = JSON.generate(doc)
parsed = JSON.parse(text)
walk = Walk.new
walk.visit(parsed)
back = JSON.generate(parsed)
puts "#{text.size} #{back.size}"
puts [walk.objects, walk.arrays, walk.keys, walk.strings, walk.chars,
      walk.numbers, walk.sum].join(" ")
