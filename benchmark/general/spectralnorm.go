// spectralnorm: the spectral norm of an infinite matrix cut to 1000 by
// 1000, by ten steps of the power method, as in the Computer Language
// Benchmarks Game: float arithmetic in loops over arrays.
package main

import (
	"fmt"
	"math"
)

const n = 1000

// The element of the matrix at i, j.
func a(i, j int) float64 {
	return 1 / float64((i+j)*(i+j+1)/2+i+1)
}

// v = A u.
func times(u, v []float64) {
	for i := range v {
		sum := 0.0
		for j, x := range u {
			sum += a(i, j) * x
		}
		v[i] = sum
	}
}

// v = A^T u.
func timesTransposed(u, v []float64) {
	for i := range v {
		sum := 0.0
		for j, x := range u {
			sum += a(j, i) * x
		}
		v[i] = sum
	}
}

// v = A^T A u, through w.
func timesBoth(u, v, w []float64) {
	times(u, w)
	timesTransposed(w, v)
}

func main() {
	u := make([]float64, n)
	v := make([]float64, n)
	w := make([]float64, n)
	for i := range u {
		u[i] = 1
	}
	for range 10 {
		timesBoth(u, v, w)
		timesBoth(v, u, w)
	}
	var vbv, vv float64
	for i := range u {
		vbv += u[i] * v[i]
		vv += v[i] * v[i]
	}
	fmt.Printf("%.9f\n", math.Sqrt(vbv/vv))
}
