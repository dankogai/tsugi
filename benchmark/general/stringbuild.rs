// stringbuild: 10^6 numbers from a linear congruential generator, each
// written in decimal and a comma after it, put one after another into
// one string: numbers as text and a string that grows. Its length and
// its last 32 bytes.
use std::fmt::Write;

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
    let mut s = String::new();
    for _ in 0..N {
        write!(s, "{},", generator.next()).unwrap();
    }
    println!("{} {}", s.len(), &s[s.len() - 32..]);
}
