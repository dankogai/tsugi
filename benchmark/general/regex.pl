# regex: a text of 2 * 10^5 words, made as wordcount's is, searched by
# Perl's regular expressions: how many matches three patterns have, and
# the text with each `(su|me)(no|ha)` written as its second group, a `-`
# and its first: its length and first 40 bytes. The matches are counted
# by m//g in list context, and the text rewritten by s///gr.
use strict;
use warnings;

use constant WORDS => 200000;
use constant MASK => 0xFFFFFFFF;

my @SYLLABLES = qw(
    ka ri to su me no ha yu
    ze po la mi do ne fu wo
);

my $seed = 42;

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
sub next_number { return $seed = ($seed * 1664525 + 1013904223) & MASK }

# The text.
my @made;
for (1 .. WORDS) {
    my $n = 1 + (next_number() >> 16) % 3;
    push @made, join "", map { $SYLLABLES[next_number() >> 28] } 1 .. $n;
}
my $text = join " ", @made;

print scalar(() = $text =~ /ka(?:ri|to)+su/g), "\n";
print scalar(() = $text =~ /[mn][eo] [mn][eo]/g), "\n";
print scalar(() = $text =~ /(?:ze|po)[a-z]*la/g), "\n";
my $swapped = $text =~ s/(su|me)(no|ha)/$2-$1/gr;
print length($swapped), " ", substr($swapped, 0, 40), "\n";
