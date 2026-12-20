// spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
// 1000, by ten steps of the power method, as in the Computer Language
// Benchmarks Game: float arithmetic in loops over arrays.
const N: usize = 1000;

// The element of the matrix at i, j.
fn a(i: usize, j: usize) -> f64 {
    1.0 / ((i + j) * (i + j + 1) / 2 + i + 1) as f64
}

// v = A u.
fn times(u: &[f64], v: &mut [f64]) {
    for (i, vi) in v.iter_mut().enumerate() {
        *vi = u.iter().enumerate().map(|(j, &uj)| a(i, j) * uj).sum();
    }
}

// v = A^T u.
fn times_transposed(u: &[f64], v: &mut [f64]) {
    for (i, vi) in v.iter_mut().enumerate() {
        *vi = u.iter().enumerate().map(|(j, &uj)| a(j, i) * uj).sum();
    }
}

// v = A^T A u, through w.
fn times_both(u: &[f64], v: &mut [f64], w: &mut [f64]) {
    times(u, w);
    times_transposed(w, v);
}

fn main() {
    let mut u = vec![1.0; N];
    let mut v = vec![0.0; N];
    let mut w = vec![0.0; N];
    for _ in 0..10 {
        times_both(&u, &mut v, &mut w);
        times_both(&v, &mut u, &mut w);
    }
    let vbv: f64 = u.iter().zip(&v).map(|(ui, vi)| ui * vi).sum();
    let vv: f64 = v.iter().map(|vi| vi * vi).sum();
    println!("{:.9}", (vbv / vv).sqrt());
}
