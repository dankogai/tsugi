# fannkuch: every permutation of 1 to 10, in the order of the Computer
# Language Benchmarks Game's fannkuch-redux, each flipped, its first n
# reversed while its first is n, until it is 1: small arrays. The
# checksum, the flips of each added and taken away in turn, and the most
# flips of any. Perl reverses the first k + 1 with a slice, and turns the
# first r + 1 by taking the first off and putting it back in at r.
use strict;
use warnings;

sub fannkuch {
    my ($n) = @_;
    my @perm1 = (0 .. $n - 1);
    my @count = (0) x $n;
    my ($max_flips, $checksum, $sign, $r) = (0, 0, 1, $n);
    while (1) {
        while ($r != 1) {
            $count[$r - 1] = $r;
            $r--;
        }
        my @perm = @perm1;
        my $flips = 0;
        my $k = $perm[0];
        while ($k != 0) {
            @perm[0 .. $k] = reverse @perm[0 .. $k];
            $flips++;
            $k = $perm[0];
        }
        $max_flips = $flips if $flips > $max_flips;
        $checksum += $sign * $flips;
        $sign = -$sign;
        # The next permutation.
        while (1) {
            return ($checksum, $max_flips) if $r == $n;
            splice @perm1, $r, 0, shift @perm1;
            last if --$count[$r] > 0;
            $r++;
        }
    }
}

my ($checksum, $max_flips) = fannkuch(10);
print "$checksum $max_flips\n";
