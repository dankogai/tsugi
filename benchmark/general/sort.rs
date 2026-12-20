// sort: a million numbers of 32 bits from a linear congruential generator,
// sorted by the standard library's sort, sort_unstable; then the least, the
// middle and the greatest of them, and a checksum of them all in order.
const N: usize = 1000000;

struct Generator {
    seed: u32,
}

impl Generator {
    // The next number: x * 1664525 + 1013904223, modulo 2^32.
    fn next(&mut self) -> u32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        self.seed
    }
}

fn main() {
    let mut generator = Generator { seed: 42 };
    let mut xs: Vec<u32> = (0..N).map(|_| generator.next()).collect();
    xs.sort_unstable();
    let sum = xs
        .iter()
        .fold(0u32, |h, &x| h.wrapping_mul(31).wrapping_add(x));
    println!("{} {} {} {}", xs[0], xs[N / 2], xs[N - 1], sum);
}
