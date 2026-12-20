# stringbuild: 10^6 numbers from a linear congruential generator, each
# written in decimal and a comma after it, put one after another into
# one string: numbers as text and a string that grows. Its length and
# its last 32 bytes. Ruby's way is to append to a mutable String with <<.
N = 1_000_000
MASK = 0xFFFFFFFF

$seed = 42

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
def next_number
  $seed = ($seed * 1664525 + 1013904223) & MASK
end

s = +""
N.times { s << next_number.to_s << "," }
puts "#{s.bytesize} #{s[-32..]}"
