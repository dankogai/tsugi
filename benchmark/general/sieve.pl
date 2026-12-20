# sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
# array of flags: loops over memory. How many there are, and the greatest.
# The flags are the bytes of a string, set by vec; tr counts the zeros
# and rindex finds the last.
use strict;
use warnings;

use constant N => 50000000;

my $composite = "\0" x N;
vec($composite, 0, 8) = vec($composite, 1, 8) = 1;
for (my $i = 2; $i * $i < N; $i++) {
    next if vec($composite, $i, 8);
    vec($composite, $_ * $i, 8) = 1 for $i .. int((N - 1) / $i);
}
my $count = ($composite =~ tr/\0//);
print $count, " ", rindex($composite, "\0"), "\n";
