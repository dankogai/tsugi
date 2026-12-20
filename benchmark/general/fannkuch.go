// fannkuch: every permutation of 1 to 10, in the order of the Computer
// Language Benchmarks Game's fannkuch-redux, each flipped, its first n
// reversed while its first is n, until it is 1: small arrays. The
// checksum, the flips of each added and taken away in turn, and the most
// flips of any.
package main

import "fmt"

func fannkuch(n int) (checksum, maxFlips int) {
	perm := make([]int, n)
	perm1 := make([]int, n)
	count := make([]int, n)
	for i := range perm1 {
		perm1[i] = i
	}
	sign := 1
	r := n
	for {
		for ; r != 1; r-- {
			count[r-1] = r
		}
		copy(perm, perm1)
		flips := 0
		for k := perm[0]; k != 0; k = perm[0] {
			for i, j := 0, k; i < j; i, j = i+1, j-1 {
				perm[i], perm[j] = perm[j], perm[i]
			}
			flips++
		}
		maxFlips = max(maxFlips, flips)
		checksum += sign * flips
		sign = -sign
		// The next permutation.
		for {
			if r == n {
				return checksum, maxFlips
			}
			first := perm1[0]
			copy(perm1[:r], perm1[1:r+1])
			perm1[r] = first
			count[r]--
			if count[r] > 0 {
				break
			}
			r++
		}
	}
}

func main() {
	checksum, maxFlips := fannkuch(10)
	fmt.Println(checksum, maxFlips)
}
