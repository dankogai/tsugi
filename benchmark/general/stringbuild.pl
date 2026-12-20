# stringbuild: 10^6 numbers from a linear congruential generator, each
# written in decimal and a comma after it, put one after another into
# one string: numbers as text and a string that grows. Its length and
# its last 32 bytes. Perl's way is to append to the string with .=.
use strict;
use warnings;

use constant N => 1000000;
use constant MASK => 0xFFFFFFFF;

my $seed = 42;

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
sub next_number { return $seed = ($seed * 1664525 + 1013904223) & MASK }

my $s = "";
$s .= next_number() . "," for 1 .. N;
print length($s), " ", substr($s, -32), "\n";
