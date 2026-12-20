# fannkuch: every permutation of 1 to 10, in the order of the Computer
# Language Benchmarks Game's fannkuch-redux, each flipped, its first n
# reversed while its first is n, until it is 1: small arrays. The
# checksum, the flips of each added and taken away in turn, and the most
# flips of any.

def fannkuch(n)
  perm1 = (0...n).to_a
  count = Array.new(n, 0)
  max_flips = 0
  checksum = 0
  sign = 1
  r = n
  loop do
    while r != 1
      count[r - 1] = r
      r -= 1
    end
    perm = perm1.dup
    flips = 0
    k = perm[0]
    while k != 0
      perm[0, k + 1] = perm[0, k + 1].reverse
      flips += 1
      k = perm[0]
    end
    max_flips = flips if flips > max_flips
    checksum += sign * flips
    sign = -sign
    # The next permutation.
    loop do
      return checksum, max_flips if r == n
      perm1.insert(r, perm1.shift)
      count[r] -= 1
      break if count[r] > 0
      r += 1
    end
  end
end

checksum, max_flips = fannkuch(10)
puts "#{checksum} #{max_flips}"
