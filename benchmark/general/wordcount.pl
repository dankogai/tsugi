# word-count: a text of two million words, each of one to three syllables
# from a generator, split at its spaces and counted in a hash. Then the
# number of words, of different words, and the ten most frequent, the more
# frequent first and those as frequent in the order of their characters.
# The text is split by split / /, a single space, as Python's split(" ").
use strict;
use warnings;

use constant WORDS => 2000000;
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

# Its words, counted.
my @words = split / /, $text, -1;
my %counts;
$counts{$_}++ for @words;

# The most frequent.
my @entries =
    sort { $counts{$b} <=> $counts{$a} || $a cmp $b } keys %counts;
printf "%d %d\n", scalar @words, scalar keys %counts;
print "$_ $counts{$_}\n" for @entries[0 .. 9];
