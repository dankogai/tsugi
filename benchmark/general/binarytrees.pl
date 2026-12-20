# binary-trees: complete binary trees made and walked and thrown away, to
# a depth of 16: allocation and Perl's reference counting. A node is an
# array of its two children, empty for a leaf.
use strict;
use warnings;

use constant DEPTH => 16;

sub make {
    my ($depth) = @_;
    return $depth > 0 ? [make($depth - 1), make($depth - 1)] : [];
}

sub check {
    my ($n) = @_;
    return @$n ? 1 + check($n->[0]) + check($n->[1]) : 1;
}

my $max_depth = DEPTH;
my $stretch = make($max_depth + 1);
printf "stretch tree of depth %d\t check: %d\n", $max_depth + 1,
    check($stretch);
undef $stretch;
my $long_lived = make($max_depth);
for (my $depth = 4; $depth <= $max_depth; $depth += 2) {
    my $iterations = 1 << ($max_depth - $depth + 4);
    my $total = 0;
    $total += check(make($depth)) for 1 .. $iterations;
    printf "%d\t trees of depth %d\t check: %d\n", $iterations, $depth,
        $total;
}
printf "long lived tree of depth %d\t check: %d\n", $max_depth,
    check($long_lived);
