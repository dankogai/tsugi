# word-count: a text of two million words, each of one to three syllables
# from a generator, split at its spaces and counted in a Hash. Then the
# number of words, of different words, and the ten most frequent, the more
# frequent first and those as frequent in the order of their characters.
# String#split(" ") splits at runs of white space, as awk does, which for
# this text, one space between words, is splitting at each space.
WORDS = 2_000_000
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

# The text.
made = Array.new(WORDS) do
  n = 1 + (next_number >> 16) % 3
  Array.new(n) { SYLLABLES[next_number >> 28] }.join
end
text = made.join(" ")

# Its words, counted.
words = text.split(" ")
counts = Hash.new(0)
words.each { |w| counts[w] += 1 }

# The most frequent.
entries = counts.sort_by { |w, n| [-n, w] }
puts "#{words.size} #{counts.size}"
entries.first(10).each { |w, n| puts "#{w} #{n}" }
