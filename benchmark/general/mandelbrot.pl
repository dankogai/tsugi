# mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
# 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
# Computer Language Benchmarks Game: float arithmetic and branches. How
# many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
# eight points to a byte, the first the highest bit.
use strict;
use warnings;

use constant SIZE => 1000;
use constant MASK => 0xFFFFFFFF;

my ($inside, $h) = (0, 0);
for my $y (0 .. SIZE - 1) {
    my $ci = 2.0 * $y / SIZE - 1.0;
    my ($bits, $n) = (0, 0);
    for my $x (0 .. SIZE - 1) {
        my $cr = 2.0 * $x / SIZE - 1.5;
        my ($zr, $zi, $tr, $ti) = (0.0, 0.0, 0.0, 0.0);
        my $k = 0;
        while ($k < 50 && $tr + $ti <= 4.0) {
            my $p = $zr * $zi;
            $zi = $p + $p + $ci;
            $zr = $tr - $ti + $cr;
            $tr = $zr * $zr;
            $ti = $zi * $zi;
            $k++;
        }
        my $is_in = $k == 50 ? 1 : 0;
        $bits = $bits << 1 | $is_in;
        $inside += $is_in;
        $n++;
        if ($n == 8 || $x == SIZE - 1) {
            $h = ($h * 31 + ($bits << (8 - $n))) & MASK;
            ($bits, $n) = (0, 0);
        }
    }
}
print "$inside $h\n";
