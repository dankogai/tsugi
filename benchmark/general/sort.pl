# sort: a million numbers of 32 bits from a linear congruential generator,
# sorted by Perl's sort, numerically ({ $a <=> $b }, which perl sorts
# without calling the block); then the least, the middle and the greatest
# of them, and a checksum of them all in order.
use strict;
use warnings;

use constant N => 1000000;
use constant MASK => 0xFFFFFFFF;

my $seed = 42;

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
sub next_number { return $seed = ($seed * 1664525 + 1013904223) & MASK }

my @xs = map { next_number() } 1 .. N;
@xs = sort { $a <=> $b } @xs;
my $total = 0;
$total = ($total * 31 + $_) & MASK for @xs;
print "$xs[0] $xs[N / 2] $xs[N - 1] $total\n";
