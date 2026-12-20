# fib: the 38th Fibonacci number, by two calls for each: function calls.
use strict;
use warnings;

sub fib {
    my ($n) = @_;
    return $n < 2 ? $n : fib($n - 1) + fib($n - 2);
}

print fib(38), "\n";
