# The work of bigint.tsugi with the Integer of Ruby: each method here does
# what the tsugi of the same name does, and gives the same number.
#
#   ruby bigint.rb NAME N        says what `bigint.wasm NAME N` says
#   ruby bigint.rb NAME N RUNS   does it RUNS times, and says after it the
#                                least of the milliseconds they took

MODULUS = 1_000_000_007

def factorial(n)
  product = 1
  (2..n).each { |i| product *= i }
  product
end

def fibonacci(n)
  a, b = 0, 1
  n.times { a, b = b, a + b }
  a
end

def made(bits, seed)
  x = seed
  x = x * x + seed while x.bit_length < bits
  x >> (x.bit_length - bits)
end

# base ** exponent modulo m, by squaring, as bigint.js does it, and not by
# Ruby's own base.pow(exponent, m).
def powmod(base, exponent, m)
  out = 1 % m
  b = base % m
  e = exponent
  while e > 0
    out = out * b % m if e & 1 == 1
    e >>= 1
    b = b * b % m if e > 0
  end
  out
end

def work(name, n)
  case name
  when "factorial" then factorial(n) % MODULUS
  when "fibonacci" then fibonacci(n) % MODULUS
  when "power" then 3**n % MODULUS
  when "multiply"
    a = made(n, 3)
    b = made(n, 7)
    sum = 0
    (5_000_000 / n).times { |i| sum += (a + i) * b % MODULUS }
    sum % MODULUS
  when "square"
    a = made(n, 3)
    sum = 0
    (5_000_000 / n).times do |i|
      x = a + i
      sum += x * x % MODULUS
    end
    sum % MODULUS
  when "divide"
    a = made(2 * n, 3)
    b = made(n, 7)
    sum = 0
    (2_500_000 / n).times { |i| sum += (a + i) / b % MODULUS }
    sum % MODULUS
  when "modpow"
    m = made(n, 3) | 1
    e = made(n, 5)
    sum = 0
    5.times { |i| sum += powmod(made(n - 1, 7) + i, e, m) }
    sum % MODULUS
  when "text"
    a = made(n, 3)
    count = 0
    5.times { |i| count += (a + i).to_s.length }
    count
  when "parse"
    digits = made(n, 3).to_s
    sum = 0
    5.times { |i| sum += digits.to_i % MODULUS + i }
    sum % MODULUS
  when "small"
    x = 1
    m = 2**127 - 1
    n.times { |i| x = (x * x + i) % m }
    x % MODULUS
  when "collatz"
    x = 2**n - 1
    steps = 0
    while x != 1
      x = x & 1 == 0 ? x >> 1 : 3 * x + 1
      steps += 1
    end
    steps
  else 0
  end
end

if ARGV.length >= 2
  name, n = ARGV[0], ARGV[1].to_i
  if ARGV.length == 2
    puts work(name, n)
  else
    now = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }
    least = Float::INFINITY
    said = nil
    ARGV[2].to_i.times do
      start = now.call
      said = work(name, n)
      least = [least, now.call - start].min
    end
    puts said
    puts least * 1000
  end
end
