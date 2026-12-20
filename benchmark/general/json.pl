# json: a document of 100000 items made from a generator, written as JSON,
# read back by JSON::PP, the JSON module that comes with Perl, walked all
# the way down, and written again. Then the lengths of the two texts, and
# what the walk counted: objects, arrays, keys, strings and their
# characters, numbers and their sum. JSON::PP writes the keys of an object
# in the order of Perl's hash, which is not that of the others; the
# lengths are the same in any order. The walk tells a number from a string
# by builtin::created_as_number, as JSON::PP's own writer does by the
# flags of the scalar.
use strict;
use warnings;
use JSON::PP;
use builtin qw(created_as_number);
no warnings 'experimental::builtin';

use constant ITEMS => 100000;
use constant MASK => 0xFFFFFFFF;

my @SYLLABLES = qw(
    ka ri to su me no ha yu
    ze po la mi do ne fu wo
);

my $seed = 42;

# The next number of the generator: x * 1664525 + 1013904223, mod 2^32.
sub next_number { return $seed = ($seed * 1664525 + 1013904223) & MASK }

sub item {
    my ($i) = @_;
    my $a = next_number();
    my $name = $SYLLABLES[$a >> 28] . $SYLLABLES[($a >> 24) & 15];
    $name .= $SYLLABLES[($a >> 20) & 15];
    my $b = next_number();
    my @tags = map { $SYLLABLES[($b >> (16 + 4 * $_)) & 15] }
        0 .. ($b >> 30) - 1;
    my $score = next_number() >> 22;
    my $d = next_number();
    my $pos = { x => $d >> 22, y => ($d >> 12) & 1023 };
    return {
        id => $i, name => $name, tags => \@tags, score => $score,
        pos => $pos,
    };
}

my %walk = map { $_ => 0 }
    qw(objects arrays keys strings chars numbers sum);

sub visit {
    my ($v) = @_;
    my $ref = ref $v;
    if ($ref eq 'HASH') {
        $walk{objects}++;
        $walk{keys} += keys %$v;
        visit($_) for values %$v;
    } elsif ($ref eq 'ARRAY') {
        $walk{arrays}++;
        visit($_) for @$v;
    } elsif (created_as_number($v)) {
        $walk{numbers}++;
        $walk{sum} += int $v;
    } elsif (defined $v) {
        $walk{strings}++;
        $walk{chars} += length $v;
    }
}

my $json = JSON::PP->new;
my $doc = { count => ITEMS, items => [map { item($_) } 0 .. ITEMS - 1] };
my $text = $json->encode($doc);
my $parsed = $json->decode($text);
visit($parsed);
my $back = $json->encode($parsed);
print length($text), " ", length($back), "\n";
print join(" ", @walk{qw(objects arrays keys strings chars numbers sum)}),
    "\n";
