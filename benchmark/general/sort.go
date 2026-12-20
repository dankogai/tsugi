// sort: a million numbers of 32 bits from a linear congruential generator,
// sorted by the standard library's sort, slices.Sort; then the least, the
// middle and the greatest of them, and a checksum of them all in order.
package main

import (
	"fmt"
	"slices"
)

const n = 1000000

var seed uint32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() uint32 {
	seed = seed*1664525 + 1013904223
	return seed
}

func main() {
	xs := make([]uint32, n)
	for i := range xs {
		xs[i] = next()
	}
	slices.Sort(xs)
	var sum uint32
	for _, x := range xs {
		sum = sum*31 + x
	}
	fmt.Println(xs[0], xs[n/2], xs[n-1], sum)
}
