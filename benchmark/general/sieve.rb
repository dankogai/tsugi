# sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
# array of flags: loops over memory. How many there are, and the greatest.
# The flags are the bytes of a binary String, set one at a time by
# setbyte, as Ruby has no store into every i-th element at once.
N = 50_000_000

composite = "\0".b * N
composite.setbyte(0, 1)
composite.setbyte(1, 1)
i = 2
while i * i < N
  if composite.getbyte(i) == 0
    j = i * i
    while j < N
      composite.setbyte(j, 1)
      j += i
    end
  end
  i += 1
end
puts "#{composite.count("\0")} #{composite.rindex("\0")}"
