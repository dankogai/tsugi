// mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
// 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
// Computer Language Benchmarks Game: float arithmetic and branches. How
// many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
// eight points to a byte, the first the highest bit.
const SIZE: usize = 1000;

fn main() {
    let mut inside = 0;
    let mut h: u32 = 0;
    for y in 0..SIZE {
        let ci = 2.0 * y as f64 / SIZE as f64 - 1.0;
        let mut bits: u32 = 0;
        let mut n = 0;
        for x in 0..SIZE {
            let cr = 2.0 * x as f64 / SIZE as f64 - 1.5;
            let (mut zr, mut zi, mut tr, mut ti) = (0.0, 0.0, 0.0, 0.0);
            let mut k = 0;
            // The same steps as C's, a product to each. Rust does not fuse
            // a multiplication and an addition unless told to by mul_add.
            while k < 50 && tr + ti <= 4.0 {
                let p = zr * zi;
                zi = p + p + ci;
                zr = tr - ti + cr;
                tr = zr * zr;
                ti = zi * zi;
                k += 1;
            }
            let set = (k == 50) as u32;
            bits = bits << 1 | set;
            inside += set;
            n += 1;
            if n == 8 || x == SIZE - 1 {
                h = h.wrapping_mul(31).wrapping_add(bits << (8 - n));
                bits = 0;
                n = 0;
            }
        }
    }
    println!("{inside} {h}");
}
