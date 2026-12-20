# spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
# 1000, by ten steps of the power method, as in the Computer Language
# Benchmarks Game: float arithmetic in loops over arrays.
use strict;
use warnings;

use constant N => 1000;

# The element of the matrix at i, j.
sub element {
    my ($i, $j) = @_;
    my $ij = $i + $j;
    return 1.0 / (($ij * ($ij + 1) >> 1) + $i + 1);
}

# A u.
sub times_a {
    my ($u) = @_;
    my @v;
    for my $i (0 .. N - 1) {
        my $sum = 0.0;
        $sum += element($i, $_) * $u->[$_] for 0 .. N - 1;
        push @v, $sum;
    }
    return \@v;
}

# A^T u.
sub times_a_transposed {
    my ($u) = @_;
    my @v;
    for my $i (0 .. N - 1) {
        my $sum = 0.0;
        $sum += element($_, $i) * $u->[$_] for 0 .. N - 1;
        push @v, $sum;
    }
    return \@v;
}

# A^T A u.
sub times_both { return times_a_transposed(times_a($_[0])) }

my $u = [(1.0) x N];
my $v = $u;
for (1 .. 10) {
    $v = times_both($u);
    $u = times_both($v);
}
my ($vbv, $vv) = (0.0, 0.0);
for my $i (0 .. N - 1) {
    $vbv += $u->[$i] * $v->[$i];
    $vv += $v->[$i] * $v->[$i];
}
printf "%.9f\n", sqrt($vbv / $vv);
