# regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
# Ruby's Regexp: how many matches three patterns have, and the text with
# each `(su|me)(no|ha)` written as its second group, a `-` and its first:
# its length and first 40 bytes. The matches are counted by String#scan,
# the groups not kept, and the swap is done by String#gsub.
WORDS = 200_000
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

puts text.scan(/ka(?:ri|to)+su/).size
puts text.scan(/[mn][eo] [mn][eo]/).size
puts text.scan(/(?:ze|po)[a-z]*la/).size
swapped = text.gsub(/(su|me)(no|ha)/, '\2-\1')
puts "#{swapped.size} #{swapped[0, 40]}"
