// mandelbrot: which of 1000 by 1000 points of the plane, from -1.5 - i to
// 0.5 + i, stay within 2 of 0 for 50 steps of z * z + c, as in the
// Computer Language Benchmarks Game: float arithmetic and branches. How
// many do, and h = h * 31 + b modulo 2^32 of the bytes of the bitmap,
// eight points to a byte, the first the highest bit.
package main

import "fmt"

const size = 1000

func main() {
	inside := 0
	var h uint32
	for y := range size {
		ci := 2*float64(y)/size - 1
		bits, n := 0, 0
		for x := range size {
			cr := 2*float64(x)/size - 1.5
			var zr, zi, tr, ti float64
			k := 0
			// Go may fuse a multiplication and an addition into one
			// instruction, which rounds once where the others round
			// twice, even across statements. An explicit conversion
			// rounds, as the Go spec says, so each product is one.
			for ; k < 50 && tr+ti <= 4; k++ {
				p := float64(zr * zi)
				zi = p + p + ci
				zr = tr - ti + cr
				tr = float64(zr * zr)
				ti = float64(zi * zi)
			}
			bits <<= 1
			if k == 50 {
				bits |= 1
				inside++
			}
			n++
			if n == 8 || x == size-1 {
				h = h*31 + uint32(bits<<(8-n))
				bits, n = 0, 0
			}
		}
	}
	fmt.Println(inside, h)
}
