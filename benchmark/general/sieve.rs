// sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
// array of flags: loops over memory. How many there are, and the greatest.
const N: usize = 50000000;

fn main() {
    let mut composite = vec![false; N];
    let mut i = 2;
    while i * i < N {
        if !composite[i] {
            for j in (i * i..N).step_by(i) {
                composite[j] = true;
            }
        }
        i += 1;
    }
    let mut count = 0;
    let mut last = 0;
    for (k, &crossed) in composite.iter().enumerate().skip(2) {
        if !crossed {
            count += 1;
            last = k;
        }
    }
    println!("{count} {last}");
}
