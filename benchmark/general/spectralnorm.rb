# spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
# 1000, by ten steps of the power method, as in the Computer Language
# Benchmarks Game: float arithmetic in loops over arrays. The sums are
# added up one term at a time, as in C: Ruby's Array#sum compensates for
# rounding, and would add differently.
N = 1000

# The element of the matrix at i, j.
def a(i, j)
  1.0 / ((i + j) * (i + j + 1) / 2 + i + 1)
end

# A u.
def times(u)
  Array.new(N) do |i|
    sum = 0.0
    N.times { |j| sum += a(i, j) * u[j] }
    sum
  end
end

# A^T u.
def times_transposed(u)
  Array.new(N) do |i|
    sum = 0.0
    N.times { |j| sum += a(j, i) * u[j] }
    sum
  end
end

# A^T A u.
def times_both(u)
  times_transposed(times(u))
end

u = Array.new(N, 1.0)
v = u
10.times do
  v = times_both(u)
  u = times_both(v)
end
vbv = 0.0
vv = 0.0
N.times do |i|
  vbv += u[i] * v[i]
  vv += v[i] * v[i]
end
puts format("%.9f", Math.sqrt(vbv / vv))
