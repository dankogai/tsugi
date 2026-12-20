# sort: a million numbers of 32 bits from a linear congruential generator,
# sorted by the standard library's sort, Array#sort; then the least, the
# middle and the greatest of them, and a checksum of them all in order.
N = 1_000_000
MASK = 0xFFFFFFFF

$seed = 42

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
def next_number
  $seed = ($seed * 1664525 + 1013904223) & MASK
end

xs = Array.new(N) { next_number }
xs.sort!
total = 0
xs.each { |x| total = (total * 31 + x) & MASK }
puts "#{xs[0]} #{xs[N / 2]} #{xs[N - 1]} #{total}"
