// word-count: a text of two million words, each of one to three syllables
// from a generator, split at its spaces and counted in a HashMap. Then the
// number of words, of different words, and the ten most frequent, the more
// frequent first and those as frequent in the order of their bytes.
use std::collections::HashMap;

const WORDS: usize = 2000000;

const SYLLABLES: [&str; 16] = [
    "ka", "ri", "to", "su", "me", "no", "ha", "yu", //
    "ze", "po", "la", "mi", "do", "ne", "fu", "wo",
];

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
    // The text.
    let mut generator = Generator { seed: 42 };
    let mut text = String::new();
    for i in 0..WORDS {
        let n = 1 + (generator.next() >> 16) % 3;
        if i > 0 {
            text.push(' ');
        }
        for _ in 0..n {
            text.push_str(SYLLABLES[(generator.next() >> 28) as usize]);
        }
    }

    // Its words, counted.
    let mut words = 0;
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for w in text.split(' ') {
        *counts.entry(w).or_insert(0) += 1;
        words += 1;
    }

    // The most frequent.
    let mut entries: Vec<(&str, usize)> = counts.into_iter().collect();
    entries.sort_unstable_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(b.0)));
    println!("{} {}", words, entries.len());
    for (w, n) in entries.iter().take(10) {
        println!("{w} {n}");
    }
}
