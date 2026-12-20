# nbody: the Sun and the four outer planets, 1000000 steps of 0.01 days:
# float arithmetic and the fields of objects. The energy is printed before
# and after. A body is a hash of its fields.
use strict;
use warnings;

use constant PI => 3.141592653589793;
use constant SOLAR_MASS => 4 * PI * PI;
use constant DAYS_PER_YEAR => 365.24;
use constant STEPS => 1000000;

sub body {
    my ($x, $y, $z, $vx, $vy, $vz, $mass) = @_;
    return {
        x => $x, y => $y, z => $z,
        vx => $vx * DAYS_PER_YEAR,
        vy => $vy * DAYS_PER_YEAR,
        vz => $vz * DAYS_PER_YEAR,
        mass => $mass * SOLAR_MASS,
    };
}

my @bodies = (
    body(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0),
    body(
        4.84143144246472090e00, -1.16032004402742839e00,
        -1.03622044471123109e-01, 1.66007664274403694e-03,
        7.69901118419740425e-03, -6.90460016972063023e-05,
        9.54791938424326609e-04,
    ),
    body(
        8.34336671824457987e00, 4.12479856412430479e00,
        -4.03523417114321381e-01, -2.76742510726862411e-03,
        4.99852801234917238e-03, 2.30417297573763929e-05,
        2.85885980666130812e-04,
    ),
    body(
        1.28943695621391310e01, -1.51111514016986312e01,
        -2.23307578892655734e-01, 2.96460137564761618e-03,
        2.37847173959480950e-03, -2.96589568540237556e-05,
        4.36624404335156298e-05,
    ),
    body(
        1.53796971148509165e01, -2.59193146099879641e01,
        1.79258772950371181e-01, 2.68067772490389322e-03,
        1.62824170038242295e-03, -9.51592254519715870e-05,
        5.15138902046611451e-05,
    ),
);

sub offset_momentum {
    my ($px, $py, $pz) = (0.0, 0.0, 0.0);
    for my $bi (@bodies) {
        $px += $bi->{vx} * $bi->{mass};
        $py += $bi->{vy} * $bi->{mass};
        $pz += $bi->{vz} * $bi->{mass};
    }
    $bodies[0]{vx} = -$px / SOLAR_MASS;
    $bodies[0]{vy} = -$py / SOLAR_MASS;
    $bodies[0]{vz} = -$pz / SOLAR_MASS;
}

sub energy {
    my $e = 0.0;
    for my $i (0 .. $#bodies) {
        my $bi = $bodies[$i];
        $e += 0.5 * $bi->{mass}
            * ($bi->{vx} * $bi->{vx} + $bi->{vy} * $bi->{vy}
                + $bi->{vz} * $bi->{vz});
        for my $j ($i + 1 .. $#bodies) {
            my $bj = $bodies[$j];
            my $dx = $bi->{x} - $bj->{x};
            my $dy = $bi->{y} - $bj->{y};
            my $dz = $bi->{z} - $bj->{z};
            $e -= $bi->{mass} * $bj->{mass}
                / sqrt($dx * $dx + $dy * $dy + $dz * $dz);
        }
    }
    return $e;
}

sub advance {
    my ($dt) = @_;
    for my $i (0 .. $#bodies) {
        my $bi = $bodies[$i];
        for my $j ($i + 1 .. $#bodies) {
            my $bj = $bodies[$j];
            my $dx = $bi->{x} - $bj->{x};
            my $dy = $bi->{y} - $bj->{y};
            my $dz = $bi->{z} - $bj->{z};
            my $d2 = $dx * $dx + $dy * $dy + $dz * $dz;
            my $mag = $dt / ($d2 * sqrt($d2));
            $bi->{vx} -= $dx * $bj->{mass} * $mag;
            $bi->{vy} -= $dy * $bj->{mass} * $mag;
            $bi->{vz} -= $dz * $bj->{mass} * $mag;
            $bj->{vx} += $dx * $bi->{mass} * $mag;
            $bj->{vy} += $dy * $bi->{mass} * $mag;
            $bj->{vz} += $dz * $bi->{mass} * $mag;
        }
    }
    for my $bi (@bodies) {
        $bi->{x} += $dt * $bi->{vx};
        $bi->{y} += $dt * $bi->{vy};
        $bi->{z} += $dt * $bi->{vz};
    }
}

offset_momentum();
printf "%.9f\n", energy();
advance(0.01) for 1 .. STEPS;
printf "%.9f\n", energy();
