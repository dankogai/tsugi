// sieve: the primes below 5 * 10^7 by the sieve of Eratosthenes, over an
// array of flags: loops over memory. How many there are, and the greatest.
package main

import "fmt"

const n = 50000000

func main() {
	composite := make([]bool, n)
	for i := 2; i*i < n; i++ {
		if !composite[i] {
			for j := i * i; j < n; j += i {
				composite[j] = true
			}
		}
	}
	count, last := 0, 0
	for i := 2; i < n; i++ {
		if !composite[i] {
			count++
			last = i
		}
	}
	fmt.Println(count, last)
}
