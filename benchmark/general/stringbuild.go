// stringbuild: 10^6 numbers from a linear congruential generator, each
// written in decimal and a comma after it, put one after another into
// one string by a strings.Builder: numbers as text and a string that
// grows. Its length and its last 32 bytes.
package main

import (
	"fmt"
	"strconv"
	"strings"
)

const n = 1000000

var seed uint32 = 42

// The next number of the generator: x * 1664525 + 1013904223, modulo 2^32.
func next() uint32 {
	seed = seed*1664525 + 1013904223
	return seed
}

func main() {
	var b strings.Builder
	for range n {
		b.WriteString(strconv.FormatUint(uint64(next()), 10))
		b.WriteByte(',')
	}
	s := b.String()
	fmt.Println(len(s), s[len(s)-32:])
}
