// fannkuch: every permutation of 1 to 10, in the order of the Computer
// Language Benchmarks Game's fannkuch-redux, each flipped, its first n
// reversed while its first is n, until it is 1: small arrays. The
// checksum, the flips of each added and taken away in turn, and the most
// flips of any.
const N: usize = 10;

fn fannkuch() -> (i32, i32) {
    let mut perm1: [usize; N] = std::array::from_fn(|i| i);
    let mut count = [0usize; N];
    let mut max_flips = 0;
    let mut checksum = 0;
    let mut sign = 1;
    let mut r = N;
    loop {
        while r != 1 {
            count[r - 1] = r;
            r -= 1;
        }
        let mut perm = perm1;
        let mut flips = 0;
        while perm[0] != 0 {
            let k = perm[0];
            perm[..=k].reverse();
            flips += 1;
        }
        max_flips = max_flips.max(flips);
        checksum += sign * flips;
        sign = -sign;
        // The next permutation.
        loop {
            if r == N {
                return (checksum, max_flips);
            }
            perm1[..=r].rotate_left(1);
            count[r] -= 1;
            if count[r] > 0 {
                break;
            }
            r += 1;
        }
    }
}

fn main() {
    let (checksum, max_flips) = fannkuch();
    println!("{checksum} {max_flips}");
}
